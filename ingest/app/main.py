"""FastAPI service: hourly ingestion of OpenAQ + Open-Meteo into Supabase.

Run locally:  uvicorn app.main:app --port 8000
Trigger now:  curl -X POST localhost:8000/run
"""

import ipaddress
import logging
import os
import secrets
import threading
import time
from contextlib import asynccontextmanager
from typing import Literal

import sentry_sdk
from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from . import anomaly_detection, attribution, vayutrace_attribution
from . import classify as classify_mod
from . import geoai as geoai_mod
from . import jh_assistant as jh_assistant_mod
from . import (
    config,
    data_gov_cpcb,
    db,
    delhi_otd,
    dispatch,
    forecast,
    ingest,
    latest_readings,  # used by run_ingest to rebuild live reconcile post-ingest
    notifications,
    source_attribution,
    station_matching,
    transit_activity,
)
from .health_checks import compute_health
from .logging_utils import cleanup_stuck_jobs, run_tracked

if config.SENTRY_DSN:
    sentry_sdk.init(
        dsn=config.SENTRY_DSN,
        environment=config.ENVIRONMENT,
        traces_sample_rate=0.05,
    )

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
# httpx logs the full request URL (including query-string params) at INFO -
# delhi_otd.py and data_gov_cpcb.py both pass their API key as a query
# param (?key=/?api-key=, the only way those APIs accept it), so leaving
# httpx at the root INFO level would print live secrets into this service's
# logs on every request. Suppressed here, once, for every module that
# imports httpx through this process - not just the two above.
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

def _require_ingest_key(x_ingest_key: str = Header(alias="X-Ingest-Key", default="")) -> None:
    """FastAPI dependency — gates every mutating endpoint. /health is public.

    With no INGEST_API_KEY set the endpoints are closed. For work on a developer's own computer only, INGEST_ALLOW_NO_KEY=true
    with ENVIRONMENT=local opens them. A staging or production service with Delhi on refuses to start without a key
    (config.require_env)."""
    if not config.INGEST_API_KEY:
        if config.INGEST_ALLOW_NO_KEY and config.ENVIRONMENT == "local":
            return
        raise HTTPException(status_code=503, detail="This endpoint is closed: no ingest key is configured")
    if not x_ingest_key or not secrets.compare_digest(x_ingest_key, config.INGEST_API_KEY):
        raise HTTPException(status_code=403, detail="Invalid or missing X-Ingest-Key")


_lock = threading.Lock()
_intel_lock = threading.Lock()
_ops_lock = threading.Lock()
_transit_lock = threading.Lock()
_cpcb_lock = threading.Lock()
_fire_lock = threading.Lock()
_last_run: dict | None = None
_last_intel: dict | None = None
_last_ops: dict | None = None
_last_transit: dict | None = None
_last_cpcb_reconcile: list[dict] | None = None

# Public /refresh cooldown — prevents frontend-triggered reconciles from
# hammering data.gov.in. 10 minutes matches the scheduled reconcile interval.
_REFRESH_COOLDOWN_S = 600
_last_public_refresh_ts: float = 0.0
_public_refresh_lock = threading.Lock()

# Public /geoai/query rate limits — this endpoint costs real money per call
# (an Anthropic API request) and has no auth key, so it needs its own guard
# distinct from /refresh's single-action cooldown: GeoAI is chat-shaped (a
# user reasonably asks several questions in a row), so it's a per-IP budget
# plus a global cost ceiling rather than one action per N minutes. This is
# in-process state — fine for this service's current single-instance Render
# deployment, but would need a shared store (Redis/Upstash) if it's ever
# scaled to multiple workers, since each worker would get its own budget.
# 20 questions an hour per visitor in production; a developer testing on one machine would hit that in minutes, so other environments get more
_GEOAI_PER_IP_LIMIT = 20 if config.ENVIRONMENT == "production" else 200
_GEOAI_PER_IP_WINDOW_S = 3600
_GEOAI_GLOBAL_LIMIT = 100 if config.ENVIRONMENT == "production" else 1000  # always above the per-IP limit, so one person's limit is reached before the shared one
_GEOAI_GLOBAL_WINDOW_S = 3600
_geoai_calls_by_ip: dict[str, list[float]] = {}
_geoai_global_calls: list[float] = []
_geoai_lock = threading.Lock()


def _visitor_ip(request: Request) -> str:
    """The visitor's own address for the rate limits.

    On Render every request arrives through its proxy, so `request.client.host` is the proxy's address and every visitor would share one
    budget (20 questions an hour for the whole site). The proxy states the visitor's address in X-Forwarded-For; the first entry is used.
    A visitor can write that header themselves to look like someone else, which only spreads their own questions over more budgets: the
    site-wide limit below still caps what the service can spend. A value that is not an address is ignored."""
    forwarded = request.headers.get("x-forwarded-for", "")
    first = forwarded.split(",")[0].strip()
    try:
        return str(ipaddress.ip_address(first))
    except ValueError:
        return request.client.host if request.client else "unknown"


def _check_geoai_rate_limit(ip: str) -> None:
    now = time.time()
    with _geoai_lock:
        # Prune IPs with no calls left in the window on every check - cheap
        # relative to the LLM call this gates, and keeps this dict from
        # growing for the life of the process (it would otherwise never
        # shrink: an IP's entry is only ever appended to, never removed by
        # the checks below).
        stale_ips = [
            ip_key
            for ip_key, calls in _geoai_calls_by_ip.items()
            if not any(now - t < _GEOAI_PER_IP_WINDOW_S for t in calls)
        ]
        for ip_key in stale_ips:
            del _geoai_calls_by_ip[ip_key]

        global_calls = [t for t in _geoai_global_calls if now - t < _GEOAI_GLOBAL_WINDOW_S]
        if len(global_calls) >= _GEOAI_GLOBAL_LIMIT:
            retry_after = max(1, int(_GEOAI_GLOBAL_WINDOW_S - (now - min(global_calls))))
            raise HTTPException(
                status_code=429,
                detail="GeoAI is at capacity right now — try again shortly.",
                headers={"Retry-After": str(retry_after)},
            )
        ip_calls = [t for t in _geoai_calls_by_ip.get(ip, []) if now - t < _GEOAI_PER_IP_WINDOW_S]
        if len(ip_calls) >= _GEOAI_PER_IP_LIMIT:
            retry_after = max(1, int(_GEOAI_PER_IP_WINDOW_S - (now - min(ip_calls))))
            raise HTTPException(
                status_code=429,
                detail="Too many GeoAI questions from this connection — try again shortly.",
                headers={"Retry-After": str(retry_after)},
            )
        ip_calls.append(now)
        global_calls.append(now)
        _geoai_calls_by_ip[ip] = ip_calls
        _geoai_global_calls[:] = global_calls


def run_ingest() -> dict:
    global _last_run, _last_cpcb_reconcile
    if not _lock.acquire(blocking=False):
        raise RuntimeError("ingest already running")
    try:
        _last_run = run_tracked("ingest", ingest.run)
        # Rebuild live-display reconcile using data already fetched by this
        # ingest run — no second data.gov.in call needed.
        try:
            fetch = ingest.get_last_cpcb_fetch()
            if fetch is not None:
                cpcb_by_station, match_index = fetch
                our_stations = db.get_all_stations()
                our_latest = db.get_latest_readings_by_station([s["id"] for s in our_stations])
                _last_cpcb_reconcile = latest_readings.reconcile_latest(
                    our_stations, cpcb_by_station, match_index, our_latest
                )
        except Exception:
            logging.getLogger("ingest").exception("post-ingest reconcile update failed")
        return _last_run
    finally:
        _lock.release()


def run_intel() -> dict:
    """Forecast + attribution + anomaly detection + source attribution. Runs
    after ingest so it sees fresh readings — anomaly detection in particular
    needs the just-ingested rows to evaluate persistence/rate-of-increase
    against, and source attribution runs LAST because it reads anomaly
    detection's own local-excess/regional-pattern signal for the freshest
    incidents.

    Each sub-job is wrapped individually with `run_tracked` (its own
    job_runs row, its own structured log line) rather than the whole bundle
    sharing one row — and, since `run_tracked` never re-raises, one job
    failing does not prevent the others from still running. This
    Python-level in-process lock (`_intel_lock`) only prevents THIS process
    from starting a second overlapping `run_intel()`; `job_runs`' own
    unique-index guard is the broader protection that also holds across
    multiple process instances, should this service ever be scaled out.

    `job_runs.job_name` reserves exactly one 'attribution' slot (matching
    plan §8's own wording, "source attribution") — mapped to
    `source_attribution.py` (Phase 7's per-incident scoring engine), the
    one command actually acts on. `attribution.py`'s older wind-rose
    "look here now" pointer is a smaller, secondary directional hint with
    no incident/dispatch consequences of its own, so it runs plainly
    (still logged on failure, just not job_runs-tracked) rather than
    contending the same tracked name.
    """
    global _last_intel
    if not _intel_lock.acquire(blocking=False):
        raise RuntimeError("intel already running")
    try:
        forecast_result = (run_tracked("forecast", forecast.run) if config.FORECAST_ENABLED
                           else {"skipped": "FORECAST_ENABLED=false"})
        try:
            attribution_result = attribution.run()
        except Exception:
            logging.getLogger("ingest").exception("attribution (wind-rose) failed")
            attribution_result = None
        try:
            vayutrace_result = vayutrace_attribution.run()
        except Exception:
            logging.getLogger("ingest").exception("vayutrace_attribution (dispersion kernel) failed")
            vayutrace_result = None
        _last_intel = {
            "forecast": forecast_result,
            "attribution": attribution_result,
            "anomaly_detection": run_tracked("anomaly_detection", anomaly_detection.run),
            "source_attribution": run_tracked("attribution", source_attribution.run),
            "vayutrace_attribution": vayutrace_result,
        }
        return _last_intel
    finally:
        _intel_lock.release()


def run_ops() -> dict:
    """Notification delivery + SLA escalation (Phase 9). Runs on a shorter
    cadence than run_intel — a dispatched task's acknowledgement/SLA clock is
    already ticking, so this can't wait for the hourly cycle."""
    global _last_ops
    if not _ops_lock.acquire(blocking=False):
        raise RuntimeError("ops already running")
    try:
        _last_ops = {
            "notifications": run_tracked("notifications", notifications.run),
            "escalation": run_tracked("escalation", dispatch.run),
        }
        return _last_ops
    finally:
        _ops_lock.release()


def run_transit() -> dict:
    """Delhi OTD transport-activity context layer (audit-only integration -
    see docs/data/delhi-otd-transport-context-integration-report.md). Runs
    plainly, not via run_tracked(), same as attribution.run() above — its
    result isn't one of job_runs' 6 CHECK-constrained job_name values, and
    adding a 7th needs a migration this integration deliberately avoids.
    Never raises: an unset key or a failed fetch/decode just yields an
    explicitly "unavailable" summary (transit_activity.unavailable_summary),
    so the rest of the app never has to guess why the numbers are empty."""
    global _last_transit
    if not _transit_lock.acquire(blocking=False):
        raise RuntimeError("transit already running")
    try:
        vehicles = delhi_otd.fetch_vehicle_positions()
        if vehicles is None:
            _last_transit = transit_activity.unavailable_summary(
                "Delhi OTD key not configured or the real-time feed did not respond"
            )
        else:
            try:
                # Bug fix (Sept 2026): was db.get_hotspot_wards() (the
                # original 13 is_hotspot=true wards only) — see
                # transit_activity.summarize_activity()'s own doc comment
                # for the full story. get_wards_with_city() returns all 265
                # (with `boundary`, so summarize_activity's own centroid
                # fallback can score every ward, not just the 13).
                wards = db.get_wards_with_city()
                _last_transit = transit_activity.summarize_activity([v.as_dict() for v in vehicles], wards)
            except Exception:
                logging.getLogger("ingest").exception("transit activity ward lookup failed")
                _last_transit = transit_activity.unavailable_summary("Could not load ward data to score against")
        return _last_transit
    finally:
        _transit_lock.release()


_hourly_lock = threading.Lock()


def run_hourly_readings() -> dict:
    """Real hourly concentrations -> readings_hourly (hourly_readings.py).
    CPCB's feed carries only 24h averages, so this is the platform's hourly
    series; forecasts train on it."""
    from . import hourly_readings

    if not _hourly_lock.acquire(blocking=False):
        raise RuntimeError("hourly readings sync already running")
    try:
        return hourly_readings.sync()
    finally:
        _hourly_lock.release()


_ward_est_lock = threading.Lock()


def run_ward_estimates() -> dict:
    """24h PM2.5/NO2 estimates for every ward (ward_estimates.py)."""
    from . import ward_estimates

    if not _ward_est_lock.acquire(blocking=False):
        raise RuntimeError("ward estimates already running")
    try:
        return ward_estimates.run()
    finally:
        _ward_est_lock.release()


_gates_lock = threading.Lock()


def run_forecast_gates() -> dict:
    """Weekly rolling backtest of the forecaster -> the gates file every
    refit reads (scripts/forecast_rolling_backtest.py --write-gates; see
    forecast_global.load_gates). A niced subprocess: ~40 min of CPU that
    must not stall the scheduler's own threads. If it fails for three weeks
    running, forecast_global falls back to its single-window gate and logs so."""
    import subprocess
    import sys
    from pathlib import Path

    if not _gates_lock.acquire(blocking=False):
        raise RuntimeError("forecast gates backtest already running")
    try:
        root = Path(__file__).resolve().parents[1]
        proc = subprocess.run(
            ["nice", "-n", "10", sys.executable, "scripts/forecast_rolling_backtest.py", "--write-gates", "--refresh"],
            cwd=root, capture_output=True, text=True, timeout=3 * 3600,
        )
        tail = [ln for ln in proc.stdout.splitlines() if "=>" in ln or "wrote" in ln]
        if proc.returncode != 0:
            raise RuntimeError(f"forecast gates backtest failed: {proc.stderr[-2000:]}")
        return {"lines": tail}
    finally:
        _gates_lock.release()


_aqi_gate_lock = threading.Lock()


def run_aqi_forecast_gate() -> dict:
    """Monthly re-check of how far ahead the forecast AQI is published
    (scripts/aqi_forecast_backtest.py refresh -> data/models/aqi_forecast_gate.json,
    read by forecast_aqi.publish). Rescores the three latest complete weeks
    with models trained only on earlier data, keeps the saved winter weeks,
    and re-applies the fixed publish rule; during a data outage it leaves
    the current gate alone. A niced subprocess: ~1 h of CPU."""
    import subprocess
    import sys
    from pathlib import Path

    if not _aqi_gate_lock.acquire(blocking=False):
        raise RuntimeError("AQI forecast gate backtest already running")
    try:
        root = Path(__file__).resolve().parents[1]
        proc = subprocess.run(
            ["nice", "-n", "10", sys.executable, "scripts/aqi_forecast_backtest.py", "refresh"],
            cwd=root, capture_output=True, text=True, timeout=4 * 3600,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"AQI forecast gate backtest failed: {proc.stderr[-2000:]}")
        return {"lines": [ln for ln in proc.stdout.splitlines() if ln.startswith(("refresh", "saved", ' "max_lead"'))]}
    finally:
        _aqi_gate_lock.release()


def run_fire_counts() -> dict:
    """Fetch yesterday's VIIRS NRT regional fire count from NASA FIRMS and
    store it in fire_counts for use as a forecast lag feature.

    Runs daily at 06:00 UTC (11:30 IST) — VIIRS NRT data has a ~3h latency,
    so yesterday's full-day count is available and stable by then.

    FIRMS_MAP_KEY must be set; when absent, returns immediately with zero
    written. This is a supplementary signal: a missing key degrades the
    forecast feature to NaN (LightGBM's default-split path) — it does NOT
    block forecast, ingest, or any other job."""
    from datetime import date, timedelta
    from .vayutrace_firms import fetch_igp_fires

    if not _fire_lock.acquire(blocking=False):
        raise RuntimeError("fire counts already running")
    try:
        if not config.FIRMS_MAP_KEY:
            logging.getLogger("ingest").info("FIRMS_MAP_KEY not set — fire count fetch skipped")
            return {"skipped": True, "reason": "FIRMS_MAP_KEY not configured"}

        yesterday = date.today() - timedelta(days=1)
        fires = fetch_igp_fires(day=yesterday)
        # Count only regional fires (distance > 50 km from Delhi centroid) —
        # local fires within Delhi/NCR are handled by the VayuTrace kernel
        # and would double-count emissions if also included here.
        regional_count = sum(1 for f in fires if f.get("fire_class") == "regional")
        db.upsert_fire_count(yesterday.isoformat(), "igp_regional", regional_count)
        logging.getLogger("ingest").info(
            "fire counts: %d regional VIIRS fires on %s (%d total in IGP bbox)",
            regional_count, yesterday, len(fires),
        )
        return {"date": yesterday.isoformat(), "fire_count": regional_count}
    except Exception:
        logging.getLogger("ingest").exception("fire count fetch failed")
        return {"error": "see logs"}
    finally:
        _fire_lock.release()


def run_retention() -> dict:
    """Delete readings older than 90 days. Runs once daily at 03:00 UTC.
    At ~4 400 rows/day (46 stations × 15-min cadence), the table grows
    ~1.6 M rows/year without this. 90 days keeps ~400 k rows — within
    Supabase free-tier limits and sufficient for 30-day forecast training."""
    try:
        deleted = db.delete_old_readings(days=90)
        logging.getLogger("ingest").info("retention: deleted %d old readings", deleted)
        return {"deleted": deleted}
    except Exception:
        logging.getLogger("ingest").exception("retention job failed")
        return {"deleted": 0, "error": "see logs"}


def run_cpcb_reconcile() -> list[dict]:
    """On-demand CPCB/data.gov preferred-latest-reading reconciliation.
    No longer scheduled — run_ingest() now rebuilds _last_cpcb_reconcile
    after each 15-min ingest cycle using the CPCB data it already fetched
    (zero extra API calls). This function is kept for the /refresh and
    /readings/refresh endpoints, which allow a user-triggered fresh fetch
    between scheduled ingest cycles. Never raises — a missing key or failed
    fetch produces source_used='openaq_fallback' for all stations."""
    global _last_cpcb_reconcile
    if not _cpcb_lock.acquire(blocking=False):
        raise RuntimeError("cpcb reconcile already running")
    try:
        our_stations = db.get_all_stations()
        our_latest = db.get_latest_readings_by_station([s["id"] for s in our_stations])
        match_index = station_matching.build_match_index(our_stations)

        records = data_gov_cpcb.fetch_delhi_records()
        cpcb_by_station = data_gov_cpcb.group_by_station(records) if records else {}

        _last_cpcb_reconcile = latest_readings.reconcile_latest(our_stations, cpcb_by_station, match_index, our_latest)
        return _last_cpcb_reconcile
    except Exception:
        # Genuinely unexpected (e.g. our own Supabase read failing) - not
        # the missing-key/API-failure paths above, which never reach here.
        logging.getLogger("ingest").exception("cpcb reconcile failed")
        _last_cpcb_reconcile = []
        return _last_cpcb_reconcile
    finally:
        _cpcb_lock.release()


def _maybe_download_pbf() -> None:
    """Download the Geofabrik OSM .pbf to the persistent disk if it isn't there.

    Intentionally blocks the bootstrap thread — run_intel() (and VayuTrace)
    waits until this returns so the first production intel pass has full road
    data rather than an empty fallback.  On a container *restart* with a
    healthy persistent disk the file is already present and this returns in
    milliseconds.  On a fresh first deploy it takes ~5 minutes for the
    ~600 MB file; the service is already up (uvicorn yields before
    _bootstrap() runs) so /health passes throughout.

    A partial download (process killed mid-stream) leaves a .tmp sibling;
    the next startup detects the absent .pbf and restarts from scratch.
    """
    import os
    from pathlib import Path

    pbf = Path(os.getenv("OSM_PBF_PATH", "/data/osm/northern-zone-latest.osm.pbf"))
    log = logging.getLogger("ingest.pbf_bootstrap")

    if pbf.exists():
        log.info("OSM .pbf present at %s (%d MB) — skipping download", pbf, pbf.stat().st_size // 1_000_000)
        return

    pbf.parent.mkdir(parents=True, exist_ok=True)
    tmp = pbf.with_suffix(".pbf.tmp")
    url = "https://download.geofabrik.de/asia/india/northern-zone-latest.osm.pbf"
    log.info("OSM .pbf not found — downloading from Geofabrik (%s)", url)

    try:
        import httpx

        with httpx.stream("GET", url, follow_redirects=True, timeout=900) as resp:
            resp.raise_for_status()
            total = int(resp.headers.get("content-length", 0))
            downloaded = 0
            last_pct = 0
            with open(tmp, "wb") as f:
                for chunk in resp.iter_bytes(chunk_size=4 * 1024 * 1024):
                    f.write(chunk)
                    downloaded += len(chunk)
                    if total:
                        pct = int(downloaded / total * 100)
                        if pct >= last_pct + 10:
                            log.info("OSM .pbf download: %d%% (%d MB)", pct, downloaded // 1_000_000)
                            last_pct = pct
        tmp.rename(pbf)
        log.info("OSM .pbf ready: %s (%d MB)", pbf, pbf.stat().st_size // 1_000_000)
    except Exception:
        log.exception("OSM .pbf download failed — VayuTrace road signal unavailable this run")
        if tmp.exists():
            tmp.unlink(missing_ok=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    config.require_env()
    if not config.DELHI_ENABLED:
        logging.warning("Delhi service is switched off (DELHI_ENABLED): no scheduled jobs; only /health and /jharkhand/ask answer")
        yield
        return
    # Clear any job_runs rows that are stuck 'running' from a previous process
    # crash. Must run before the scheduler or bootstrap start so the lock is
    # released before the first ingest attempt.
    cleanup_stuck_jobs()
    scheduler = BackgroundScheduler(timezone="UTC")
    # every 10 minutes: re-run the same stuck-row cleanup, not just at startup.
    # Without this, a job_runs row orphaned by a mid-run crash (killed before
    # complete_job_run/fail_job_run) sits at status='running' until the next
    # deploy, silently skipping that job's every future run via lock_contention
    # for however long this process happens to stay up. Uses a larger 60-minute
    # cutoff than the startup call's default 30 — once this process's own jobs
    # are running, "definitely orphaned" can no longer be inferred from
    # ordering alone, so the margin has to outlast every job's realistic
    # worst case instead (see cleanup_stuck_jobs' own docstring).
    scheduler.add_job(cleanup_stuck_jobs, "interval", minutes=10, kwargs={"stale_after_minutes": 60})
    # every 15 minutes: data.gov.in CPCB feed refreshes on the same cadence,
    # so we can capture sub-hourly readings. Timestamps are 15-min-floored in
    # ingest.py, so each 15-min window gets its own (station_id, ts) row.
    #
    # KNOWN RISK (Sept 2026, accepted deliberately, not yet mitigated):
    # ingest.run()'s weather step was extended this session from 13 to up
    # to 265 wards (boundary-centroid fallback for wards with no captured
    # point — see vayutrace_kernel.boundary_bbox_center() and this file's
    # own run_ingest()). That step is ~530 sequential, uncached, unbatched
    # HTTP calls to MET Norway + Open-Meteo (neither offers a real batch
    # endpoint) — a live timed run this session took 446.8s (~7.5 min) for
    # a full, error-free cycle. run_ingest() already has overlap protection
    # (_lock.acquire(blocking=False) raises "ingest already running" rather
    # than stacking runs), so this fails SAFELY — a run that overruns 15
    # min causes the NEXT scheduled cycle to be skipped entirely, not
    # corrupted data. Still a real risk: a slower network day (MET Norway
    # retries/30s timeouts across many calls) could push a run close to or
    # past 15 minutes, silently dropping a cycle. Deliberately left
    # unmitigated for now (explicit decision, not an oversight) rather than
    # add speculative complexity (a hard time budget, or splitting weather
    # onto its own less-frequent schedule) before it's an observed problem.
    # If ingest cycles start being skipped in practice, this is the place
    # to revisit — see open_meteo.get_current_batch()'s own per-location
    # timing log (every 25 locations) for diagnosing where time goes.
    scheduler.add_job(run_ingest, "interval", minutes=15)
    # once per hour: recompute forecast + attribution on the freshly-ingested data.
    # Forecast model doesn't benefit from 15-min retraining cadence.
    # misfire_grace_time is explicit here (Sept 2026 fix) — a cron trigger's
    # default grace window is much stricter than an interval trigger's, so
    # when this process's event loop is briefly blocked (e.g. a long-running
    # request, or the machine sleeping), run_intel was being dropped entirely
    # for that hour instead of just running late — unlike run_ops/run_transit/
    # cleanup_stuck_jobs above, which tolerated the same delay fine. Observed
    # directly: three consecutive missed firings (18:25/19:25/20:25 UTC) with
    # no fallback run, leaving forecast_runs stale for 3+ hours and triggering
    # the frontend's "Forecast unavailable — data is stale" banner even
    # though the forecast pipeline itself was never actually broken. A
    # forecast that's an hour late is still useful; one silently skipped for
    # the whole hour is not — 20 minutes of slack comfortably covers a brief
    # stall without masking a real, sustained outage (which cleanup_stuck_jobs'
    # own health check still surfaces independently).
    scheduler.add_job(run_intel, "cron", minute=25, misfire_grace_time=1200)
    # :40 — OpenAQ publishes an hour's mean some minutes after it closes; a
    # 6h look-back fills in late hours. ~350 paced calls (~12 min), clear of
    # ingest's own OpenAQ fallback burst.
    scheduler.add_job(run_hourly_readings, "cron", minute=40, misfire_grace_time=1200)
    # :55, after the hourly-means sync has landed.
    scheduler.add_job(run_ward_estimates, "cron", minute=55, misfire_grace_time=1200)
    # every 5 minutes: drain pending notifications and escalate overdue tasks
    scheduler.add_job(run_ops, "interval", minutes=5)
    # every 5 minutes: refresh the Delhi OTD transport-activity context layer.
    # A no-op (unavailable_summary) rather than an error when unconfigured -
    # see run_transit's own docstring.
    scheduler.add_job(run_transit, "interval", minutes=5)
    # daily at 03:00 UTC: purge readings older than 90 days to bound table growth.
    scheduler.add_job(run_retention, "cron", hour=3, minute=0)
    # daily at 06:00 UTC: fetch previous day's VIIRS NRT regional fire count.
    # VIIRS NRT has ~3h latency; 06:00 UTC (11:30 IST) ensures yesterday's
    # full-day count is stable and complete before ingestion.
    scheduler.add_job(run_fire_counts, "cron", hour=6, minute=0)
    # weekly, Sunday 20:30 UTC (02:00 IST Monday): rolling backtest -> forecast gates.
    scheduler.add_job(run_forecast_gates, "cron", day_of_week="sun", hour=20, minute=30, misfire_grace_time=6 * 3600)
    # first Monday of the month, after Sunday's gates run has refreshed the inputs
    scheduler.add_job(run_aqi_forecast_gate, "cron", day="1-7", day_of_week="mon", hour=1, minute=0,
                      misfire_grace_time=12 * 3600)
    scheduler.start()

    # first pass immediately: ingest, then intel. VayuTrace road/industrial/
    # construction layers come from app/osm_cache, so no .pbf is needed here.
    def _bootstrap():
        try:
            run_ingest()
        except Exception:
            logging.exception("bootstrap ingest failed")
        try:
            run_intel()
        except Exception:
            logging.exception("bootstrap intel failed")
        try:
            run_ops()
        except Exception:
            logging.exception("bootstrap ops failed")
        try:
            run_transit()
        except Exception:
            logging.exception("bootstrap transit failed")
        # run_cpcb_reconcile no longer runs separately — run_ingest() rebuilds
        # _last_cpcb_reconcile from the CPCB data it already fetched, so the
        # reconcile cache is already populated when run_ingest() above returns.

    threading.Thread(target=_bootstrap, daemon=True).start()
    yield
    scheduler.shutdown(wait=False)


app = FastAPI(title="Vayu Gati ingest", lifespan=lifespan)

if config.ENVIRONMENT == "production" and config.ALLOWED_ORIGINS == config.DEFAULT_ALLOWED_ORIGINS:
    logging.warning(
        "ENVIRONMENT=production but ALLOWED_ORIGINS is still the localhost dev default — "
        "set ALLOWED_ORIGINS to the real deployed frontend domain(s)."
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    # Outside production, any port on localhost / 127.0.0.1 may call the API: the Vite dev server moves to another port when 5173 is busy, and the
    # browser then refuses every call ("Could not reach the assistant") because the preflight is rejected. Production still uses ALLOWED_ORIGINS only.
    allow_origin_regex=None if config.ENVIRONMENT == "production" else r"^http://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


# a question with the whole layer list is about 20 KB; Hindi text takes about three bytes a letter
MAX_ASK_BYTES = 120_000


@app.middleware("http")
async def _bounded_ask(request: Request, call_next):
    """Refuse an oversized question before reading it. A browser always states the length of what it sends."""
    if request.method == "POST" and request.url.path == "/jharkhand/ask":
        length = request.headers.get("content-length", "")
        if not length.isdigit() or int(length) > MAX_ASK_BYTES:
            return JSONResponse(status_code=413, content={"detail": "That request is too large."})
    return await call_next(request)


# what answers while Delhi is switched off; every other path is Delhi's
OPEN_WITHOUT_DELHI = {"/health", "/jharkhand/ask"}


@app.middleware("http")
async def _delhi_switch(request: Request, call_next):
    if not config.DELHI_ENABLED and request.method != "OPTIONS" and request.url.path not in OPEN_WITHOUT_DELHI:
        return JSONResponse(status_code=503, content={"detail": "The Delhi service is switched off."})
    return await call_next(request)


class ClassifyRequest(BaseModel):
    report_id: int
    description: str
    ward_name: str
    photo_url: str | None = None


@app.api_route("/health", methods=["GET", "HEAD"])
def health():
    """Degraded, not just up/down (plan §9): reports database connectivity,
    reading freshness, and every tracked job's last-run status via the same
    system_health_summary() the command-centre System Health screen reads.
    HEAD is accepted so load-balancers that probe with HEAD don't get 405."""
    if not config.DELHI_ENABLED:
        return JSONResponse(content={"status": "ok", "delhi": "off", "code_commit": _CODE_COMMIT, "assistant": dict(jh_assistant_mod.STATS)}, headers={"Cache-Control": "no-store"})
    result = compute_health()
    result["code_commit"] = _CODE_COMMIT  # which code this process loaded: compare with `git rev-parse --short HEAD` to spot a stale service
    result["last_run"] = _last_run
    result["last_intel"] = _last_intel
    result["last_ops"] = _last_ops
    return JSONResponse(content=result, headers={"Cache-Control": "no-store"})


@app.post("/run", dependencies=[Depends(_require_ingest_key)])
def trigger_run():
    try:
        return run_ingest()
    except RuntimeError as e:
        raise HTTPException(status_code=409, detail=str(e))


@app.post("/transit/refresh", dependencies=[Depends(_require_ingest_key)])
def trigger_transit_refresh():
    """Recompute the transit-activity summary now, same manual-trigger
    pattern as /run, /intel, /ops."""
    try:
        return run_transit()
    except RuntimeError as e:
        raise HTTPException(status_code=409, detail=str(e))


@app.get("/transit/activity")
def transit_activity_endpoint():
    """Delhi OTD public-transport activity context layer (audit-only
    integration - see docs/data/delhi-otd-transport-context-integration-
    report.md). Read-only, no auth beyond this service's own CORS policy -
    it never returns anything more sensitive than a derived vehicle/route
    count per ward; the API key and raw protobuf never leave run_transit().
    Returns the last scheduled refresh (every 5 minutes) rather than
    fetching live on each request, so this endpoint is always fast and
    never itself depends on Delhi OTD being up at request time."""
    if _last_transit is None:
        return transit_activity.unavailable_summary("Not yet refreshed since service start")
    return _last_transit


@app.post("/readings/refresh", dependencies=[Depends(_require_ingest_key)])
def trigger_readings_refresh():
    """Recompute the CPCB/data.gov preferred-latest-reading reconciliation
    now, same manual-trigger pattern as /run, /intel, /ops, /transit/refresh."""
    try:
        return run_cpcb_reconcile()
    except RuntimeError as e:
        raise HTTPException(status_code=409, detail=str(e))


@app.post("/refresh")
def public_refresh():
    """Public rate-limited endpoint for the frontend Refresh button.

    Runs the CPCB reconcile (reads data.gov.in + Supabase, no DB writes)
    and returns fresh station readings. Rate-limited to once per 10 minutes
    server-side — no auth key required, safe to call from the browser.

    Returns:
      200 {"status": "ok", "refreshed_at": <epoch>, "stations": [...]}
      429 {"status": "recent", "refreshed_at": <epoch>, "next_in_s": <int>}
      409 {"status": "busy"} if another reconcile is already in progress
    """
    global _last_public_refresh_ts
    now = time.time()
    elapsed = now - _last_public_refresh_ts
    remaining = int(_REFRESH_COOLDOWN_S - elapsed)

    if elapsed < _REFRESH_COOLDOWN_S:
        return JSONResponse(
            status_code=429,
            content={
                "status": "recent",
                "refreshed_at": _last_public_refresh_ts,
                "next_in_s": remaining,
            },
            headers={"Retry-After": str(remaining)},
        )

    if not _public_refresh_lock.acquire(blocking=False):
        raise HTTPException(status_code=409, detail="busy")
    try:
        result = run_cpcb_reconcile()
        _last_public_refresh_ts = time.time()
        return {"status": "ok", "refreshed_at": _last_public_refresh_ts, "stations": result}
    finally:
        _public_refresh_lock.release()


@app.get("/readings/latest")
def latest_readings_endpoint():
    """CPCB/data.gov preferred-latest-reading reconciliation, one row per
    station (audit/context integration - see docs/data/cpcb-data-gov-
    primary-latest-integration-report.md). Read-only; DATA_GOV_API_KEY
    never leaves run_cpcb_reconcile(). Returns the last scheduled refresh
    (every 10 minutes) - an empty list before the first refresh completes,
    never an error."""
    return _last_cpcb_reconcile if _last_cpcb_reconcile is not None else []


@app.post("/fire-counts/run", dependencies=[Depends(_require_ingest_key)])
def trigger_fire_counts():
    """Fetch yesterday's VIIRS fire count now (manual trigger between daily runs)."""
    try:
        return run_fire_counts()
    except RuntimeError as e:
        raise HTTPException(status_code=409, detail=str(e))


@app.post("/intel", dependencies=[Depends(_require_ingest_key)])
def trigger_intel():
    """Recompute forecast + attribution now."""
    try:
        return run_intel()
    except RuntimeError as e:
        raise HTTPException(status_code=409, detail=str(e))


@app.post("/ops", dependencies=[Depends(_require_ingest_key)])
def trigger_ops():
    """Drain pending notifications + escalate overdue task dispatches now."""
    try:
        return run_ops()
    except RuntimeError as e:
        raise HTTPException(status_code=409, detail=str(e))


@app.post("/classify", dependencies=[Depends(_require_ingest_key)])
def classify(req: ClassifyRequest):
    """Classify a report and write ai_category + ai_meta back to the reports row."""
    # S-2: verify the report exists before writing AI metadata to it.
    exists = db.client().table("reports").select("id").eq("id", req.report_id).execute().data
    if not exists:
        raise HTTPException(status_code=404, detail=f"Report {req.report_id} not found")
    result = classify_mod.classify_report(req.description, req.ward_name, req.photo_url)
    db.client().table("reports").update(
        {
            "ai_category": result["category"],
            "ai_meta": {
                "confidence": result.get("confidence"),
                "note_draft": result.get("note_draft"),
                "hindi_advisory": result.get("hindi_advisory"),
            },
        }
    ).eq("id", req.report_id).execute()
    return result


class GeoAiEntityRef(BaseModel):
    type: Literal["ward", "station"]
    id: str
    name: str


class GeoAiRequest(BaseModel):
    question: str = Field(max_length=500)
    entities: list[GeoAiEntityRef] = Field(default_factory=list, max_length=500)


@app.post("/geoai/query")
def geoai_query(req: GeoAiRequest, request: Request):
    """Public, rate-limited endpoint for the Map page's natural-language GIS
    agent (no X-Ingest-Key — the browser calls this directly, same as
    /refresh). Claude only turns the question into a bounded set of
    structured actions (see geoai.py); it never computes geography itself,
    and every action is re-validated server-side before being returned."""
    ip = _visitor_ip(request)
    _check_geoai_rate_limit(ip)
    entities = [{"type": e.type, "id": e.id, "name": e.name} for e in req.entities]
    result = geoai_mod.parse_geo_query(req.question, entities)
    return result.model_dump()


def _read_code_commit() -> str:
    import subprocess
    try:
        return subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=os.path.dirname(os.path.abspath(__file__)),
                              capture_output=True, text=True, timeout=3).stdout.strip() or os.getenv("RENDER_GIT_COMMIT", "unknown")[:7]
    except (OSError, subprocess.SubprocessError):
        return os.getenv("RENDER_GIT_COMMIT", "unknown")[:7]


_CODE_COMMIT = _read_code_commit()


class JhAssistantRequest(BaseModel):
    question: str = Field(max_length=400)
    history: list[jh_assistant_mod.Turn] = Field(default_factory=list, max_length=12)
    layers: list[jh_assistant_mod.LayerRef] = Field(default_factory=list, max_length=100)  # the map had 39 layers when the cap was 40: room to grow
    state: jh_assistant_mod.MapState | None = None

    @field_validator("layers")
    @classmethod
    def _bounded_layer_text(cls, layers):
        if sum(len(x.label) + len(x.note) for x in layers) > jh_assistant_mod.MAX_LAYER_TEXT:
            raise ValueError("too much layer text")
        return layers


@app.post("/jharkhand/ask")
def jharkhand_ask(req: JhAssistantRequest, request: Request):
    """Public, rate-limited endpoint for the Jharkhand map assistant (no X-Ingest-Key; the browser calls it).
    Claude only turns the message into a few typed actions (see jh_assistant.py); it never states a figure, and
    every action is re-validated here before it is returned. Shares the GeoAI rate-limit budget."""
    ip = _visitor_ip(request)
    _check_geoai_rate_limit(ip)
    return jh_assistant_mod.ask(req.question, req.history, req.layers, req.state).model_dump()
