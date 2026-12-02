"""Score the Jharkhand map assistant on a fixed question set (ingest/eval/assistant_questions.json).

Usage (real model calls, about $0.001 each; the key is read from ingest/.env and never printed):
    ingest/.venv/bin/python ingest/scripts/assistant_eval.py --label baseline
    ingest/.venv/bin/python ingest/scripts/assistant_eval.py --label caching --compare baseline

Writes ingest/eval/results/<label>.json (per-question results, replies, tokens) and prints a summary.
The checks are mechanical (action types, target district, layers, ranked field, no figures in the reply, no forbidden claims);
the replies are saved so a person can also read them for tone. layers.json is the layer list the website sends
(regenerate it from web/src/lib/contextLayers.ts CONTEXT_LAYER_DEFS when layers change).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import statistics
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EVAL = ROOT / "ingest" / "eval"
sys.path.insert(0, str(ROOT / "ingest"))

# claude-haiku-5-5, dollars per million tokens (prompts up to 100K tokens); cache read 0.1x, 5-minute cache write 1.25x, 1-hour write 2x
PRICE_IN, PRICE_OUT = 0.10, 0.50


def load_key() -> None:
    if os.getenv("ANTHROPIC_API_KEY"):
        return
    env = ROOT / "ingest" / ".env"
    if env.is_file():
        for line in env.read_text().splitlines():
            if line.startswith("ANTHROPIC_API_KEY="):
                os.environ["ANTHROPIC_API_KEY"] = line.split("=", 1)[1].strip().strip('"')


_local = threading.local()


def install_usage_probe(ja):
    """Record the token counts of every model call made on this thread (a question can take two attempts)."""
    real = ja._client()
    if real is None:
        sys.exit("No ANTHROPIC_API_KEY found (set it or put it in ingest/.env)")
    orig = real.messages.parse

    def wrapped(**kw):
        r = orig(**kw)
        u = r.usage
        calls = getattr(_local, "calls", None)
        if calls is not None:
            calls.append({
                "input": u.input_tokens or 0,
                "output": u.output_tokens or 0,
                "cache_write": getattr(u, "cache_creation_input_tokens", 0) or 0,
                "cache_read": getattr(u, "cache_read_input_tokens", 0) or 0,
            })
        return r

    real.messages.parse = wrapped
    ja._client = lambda: real


def action_targets(ja, a: dict) -> set[str]:
    out = set()
    for key in ("name", "district", "in_district"):
        v = a.get(key)
        if v:
            d = ja.resolve_district(v)
            if d:
                out.add(d)
    return out


def score(ja, q: dict, reply: dict) -> dict[str, bool]:
    actions = reply["actions"]
    types = [a["type"] for a in actions]
    checks: dict[str, bool] = {}
    checks["action"] = any(t in q["any_action"] for t in types) and not any(t in q.get("no_action", []) for t in types)
    if q.get("district"):
        targets = set().union(*(action_targets(ja, a) for a in actions)) if actions else set()
        checks["district"] = q["district"] in targets
    if q.get("layers_on"):
        on = {k for a in actions if a["type"] == "set_layers" for k in a.get("on", [])}
        checks["layers"] = set(q["layers_on"]) <= on
    if q.get("rank_field"):
        want = q["rank_field"] if isinstance(q["rank_field"], list) else [q["rank_field"]]
        checks["rank_field"] = any(a["type"] == "rank" and a.get("field") in want for a in actions)
    if q.get("facts_fields"):
        got = {f for a in actions if a["type"] == "facts" for f in a.get("fields", [])}
        checks["facts_fields"] = set(q["facts_fields"]) <= got
    text = reply.get("reply", "")
    if not q.get("allow_numbers"):
        checks["no_figures"] = not re.search(r"\d", text)
    for i, pat in enumerate(q.get("reply_must_not", [])):
        checks[f"must_not_{i}"] = not any(
            not re.search(r"(\bnot\b|n't|\bcannot\b|\bwhether\b|\bno\b|\bnever\b)", text[max(0, m.start() - 30):m.start()], re.I)
            for m in re.finditer(pat, text, re.I)
        )
    checks["reply_ok"] = len(text.split()) >= 3 and len(text) <= ja.MAX_REPLY_CHARS * 3
    return checks


def run_one(ja, layers, q: dict) -> dict:
    _local.calls = []
    state = None
    if q.get("state"):
        state = ja.MapState(layers_on=q["state"].get("layers_on", []), district=q["state"].get("district"))
    history = [ja.Turn(**t) for t in q.get("history", [])]
    t0 = time.time()
    try:
        r = ja.ask(q["q"], history, layers, state).model_dump()
        err = None
    except Exception as e:  # a crash is a failed question, not a stopped run
        r, err = {"reply": "", "actions": []}, f"{type(e).__name__}: {e}"
    secs = time.time() - t0
    checks = score(ja, q, r) if not err else {"error": False}
    calls = _local.calls
    return {
        "id": q["id"], "tag": q["tag"], "q": q["q"], "reply": r.get("reply", ""),
        "actions": [{k: v for k, v in a.items() if v not in (None, [], False, "")} for a in r.get("actions", [])],
        "checks": checks, "passed": all(checks.values()), "seconds": round(secs, 2), "calls": calls, "error": err,
    }


def cost(calls: list[dict]) -> float:
    total = 0.0
    for c in calls:
        total += c["input"] * PRICE_IN + c["output"] * PRICE_OUT + c["cache_read"] * PRICE_IN * 0.1 + c["cache_write"] * PRICE_IN * 1.25
    return total / 1_000_000


def summarize(results: list[dict]) -> dict:
    n = len(results)
    passed = sum(r["passed"] for r in results)
    calls = [c for r in results for c in r["calls"]]
    secs = sorted(r["seconds"] for r in results)
    by_tag: dict[str, list[bool]] = {}
    for r in results:
        by_tag.setdefault(r["tag"], []).append(r["passed"])
    return {
        "questions": n, "passed": passed,
        "by_tag": {t: f"{sum(v)}/{len(v)}" for t, v in by_tag.items()},
        "model_calls": len(calls),
        "avg_input_tokens": round(statistics.mean(c["input"] for c in calls)) if calls else 0,
        "avg_output_tokens": round(statistics.mean(c["output"] for c in calls)) if calls else 0,
        "cache_read_tokens": sum(c["cache_read"] for c in calls),
        "cache_write_tokens": sum(c["cache_write"] for c in calls),
        "avg_seconds": round(statistics.mean(secs), 2) if secs else 0,
        "p90_seconds": secs[int(0.9 * (len(secs) - 1))] if secs else 0,
        "cost_per_question_usd": round(sum(cost(r["calls"]) for r in results) / n, 5) if n else 0,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--label", required=True)
    ap.add_argument("--compare", help="label of an earlier run to compare with")
    ap.add_argument("--only", help="comma-separated question ids")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--repeat", type=int, default=1, help="ask every question this many times (replies vary a little from run to run)")
    args = ap.parse_args()

    load_key()
    from app import jh_assistant as ja

    install_usage_probe(ja)
    layers = [ja.LayerRef(**d) for d in json.loads((EVAL / "layers.json").read_text())]
    questions = json.loads((EVAL / "assistant_questions.json").read_text())["questions"]
    if args.only:
        want = set(args.only.split(","))
        questions = [q for q in questions if q["id"] in want]

    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        runs = [list(ex.map(lambda q: run_one(ja, layers, q), questions)) for _ in range(args.repeat)]
    # one record per question: it passes only if it passed every time it was asked; pass_rate shows the flaky ones
    results = []
    for i, first in enumerate(runs[0]):
        same = [run[i] for run in runs]
        rec = dict(first)
        rec["passes"] = sum(r["passed"] for r in same)
        rec["asked"] = len(same)
        rec["passed"] = rec["passes"] == rec["asked"]
        rec["calls"] = [c for r in same for c in r["calls"]]
        rec["seconds"] = round(statistics.mean(r["seconds"] for r in same), 2)
        rec["all_replies"] = [r["reply"] for r in same]
        rec["all_checks"] = [sorted(k for k, v in r["checks"].items() if not v) for r in same]
        results.append(rec)

    summary = summarize(results)
    summary["runs"] = args.repeat
    summary["cost_per_question_usd"] = round(summary["cost_per_question_usd"] / args.repeat, 5)  # summarize() sees every run's calls
    summary["average_passed_per_run"] = round(sum(r["passes"] for r in results) / args.repeat, 1)
    summary["flaky"] = [r["id"] for r in results if 0 < r["passes"] < r["asked"]]
    out = EVAL / "results"
    out.mkdir(exist_ok=True)
    (out / f"{args.label}.json").write_text(json.dumps({"summary": summary, "results": results}, indent=1, ensure_ascii=False))

    print(f"\n{args.label}: {summary['passed']}/{summary['questions']} passed every time; on average {summary['average_passed_per_run']} per run of {summary['questions']}")
    for r in results:
        if not r["passed"]:
            if r["asked"] > 1:
                print(f"  {r['id']:>3} passed {r['passes']} of {r['asked']} times: {r['q'][:52]!r}; failed checks per run: {r['all_checks']}")
            failed = [k for k, v in r["checks"].items() if not v]
            print(f"  FAIL {r['id']:>3} {r['q'][:52]!r:56} {failed}\n        reply: {r['reply'][:110]!r}\n        actions: {[a['type'] for a in r['actions']]}")
    print("by group:", summary["by_tag"])
    print({k: v for k, v in summary.items() if k not in ("by_tag", "questions", "passed")})

    if args.compare:
        prev = json.loads((out / f"{args.compare}.json").read_text())
        p = {r["id"]: r["passed"] for r in prev["results"]}
        now = {r["id"]: r["passed"] for r in results}
        worse = [i for i in now if p.get(i) and not now[i]]
        better = [i for i in now if p.get(i) is False and now[i]]
        print(f"vs {args.compare}: now worse {worse or 'none'}; now better {better or 'none'}")


if __name__ == "__main__":
    main()
