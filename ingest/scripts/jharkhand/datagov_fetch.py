"""Download every row of one data.gov.in resource (paged) into data/jharkhand/sources/datagov/<name>.json.

Key from ingest/.env (DATA_GOV_IN_KEY), never printed.

    python -I ingest/scripts/jharkhand/datagov_fetch.py <name> <resource-id> [page_size]
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "data" / os.environ.get("VG_STATE", "jharkhand") / "sources" / "datagov"


def key() -> str:
    if os.environ.get("DATA_GOV_IN_KEY"):
        return os.environ["DATA_GOV_IN_KEY"]
    for line in (ROOT / "ingest" / ".env").read_text().splitlines():
        if line.startswith("DATA_GOV_IN_KEY="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("DATA_GOV_IN_KEY not found in ingest/.env")


def page(rid: str, offset: int, limit: int, tries: int = 4) -> dict:
    q = urllib.parse.urlencode({"api-key": key(), "format": "json", "offset": offset, "limit": limit})
    req = urllib.request.Request(f"https://api.data.gov.in/resource/{rid}?{q}",
                                 headers={"User-Agent": "vayugati-data-catalogue/1.0"})
    for i in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.load(r)
        except Exception as e:  # network hiccup or rate limit: wait and retry
            if i == tries - 1:
                raise
            time.sleep(3 * (i + 1))
    raise RuntimeError("unreachable")


def main() -> None:
    name, rid = sys.argv[1], sys.argv[2]
    size = int(sys.argv[3]) if len(sys.argv) > 3 else 1000
    first = page(rid, 0, size)
    total = int(first["total"])
    rows = list(first.get("records") or [])
    offset = size
    while offset < total:
        rows += page(rid, offset, size).get("records") or []
        offset += size
        if (offset // size) % 20 == 0:
            print(f"  {len(rows)} / {total}", flush=True)
        time.sleep(0.4)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{name}.json").write_text(json.dumps(rows))
    print(f"saved {len(rows)} of {total} rows to {name}.json")


if __name__ == "__main__":
    main()
