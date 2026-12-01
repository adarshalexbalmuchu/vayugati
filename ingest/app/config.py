"""Env config. All secrets come from env vars, never hardcoded."""

import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
OPENAQ_API_KEY = os.getenv("OPENAQ_API_KEY", "")
# The forecast peaks near 700 MB; set to false on a 512 MB instance and run it elsewhere.
FORECAST_ENABLED = os.getenv("FORECAST_ENABLED", "true").strip().lower() not in ("0", "false", "no", "off")
# Delhi's air-quality service (scheduled ingestion, forecasts, notifications and its endpoints) is kept but switched off (owner,
# 29 Nov 2026). Only /health and the Jharkhand map assistant answer then, and nothing is read from or written to the database.
DELHI_ENABLED = os.getenv("DELHI_ENABLED", "false").strip().lower() in ("1", "true", "yes", "on")
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")

# Official data.gov.in CPCB AQI API key — server-side only, never logged.
# PRIMARY ingest source: app/ingest.py's _ingest_from_cpcb() fetches every
# Delhi station reading in one paginated call per cycle. OpenAQ is the
# fallback for stations that CPCB name-matching doesn't cover. Listed in
# require_env() below — a deployment without this key has no AQ data.
DATA_GOV_API_KEY = os.getenv("DATA_GOV_API_KEY", "")

# NASA FIRMS MAP_KEY — free, register at firms.modaps.eosdis.nasa.gov/api/area/.
# Used by vayutrace_firms.py for active-fire hotspot data over Delhi/NCR.
# Optional: when absent the fire signal is skipped; other kernel sources still run.
FIRMS_MAP_KEY = os.getenv("FIRMS_MAP_KEY", "")

# Delhi Open Transit Data (OTD) real-time GTFS-realtime feed key — server-
# side only, never logged. Same audit-only status as DATA_GOV_API_KEY above
# (see scripts/audit_delhi_otd.py): not read by any production ingest path,
# not part of require_env(). This is a transit feed, not an air-quality one
# — evaluating it as a possible activity-context layer, not a replacement
# for anything ingest already does.
DELHI_OTD_API_KEY = os.getenv("DELHI_OTD_API_KEY", "")

# local | test | staging | production (Phase 10, plan §4) — tags every
# structured log line and system_health row so a pilot/production incident
# is never confused with a local dev run hitting the same log aggregator.
# Does NOT select which Supabase project is used — that's decided entirely
# by SUPABASE_URL above; ENVIRONMENT is display/log metadata only, exactly
# like the web app's VITE_ENVIRONMENT. Unrecognised values fall back to
# "local" rather than silently mislabelling logs as production.
_VALID_ENVIRONMENTS = ("local", "test", "staging", "production")
ENVIRONMENT = os.getenv("ENVIRONMENT", "local").lower()
if ENVIRONMENT not in _VALID_ENVIRONMENTS:
    ENVIRONMENT = "local"

# Notification delivery (Phase 9) — all optional. Unset means "no real
# provider configured", and notifications.py must say so honestly rather
# than claiming a delivery it didn't make (plan §6).
SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587") or "587")
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM = os.getenv("SMTP_FROM", "")

# CORS (Phase 2 hardening) — who's allowed to call this API from a browser.
# Defaults to the Vite dev/preview ports only; never falls back to "*". A
# real staging/production deployment has no concrete domain configured yet
# (no Vercel project provisioned as of this phase — see docs/DEPLOYMENT.md),
# so this is deliberately env-driven rather than a guessed hardcoded URL.
DEFAULT_ALLOWED_ORIGINS = ["http://localhost:5173", "http://localhost:4173"]
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", ",".join(DEFAULT_ALLOWED_ORIGINS)).split(",")
    if origin.strip()
]

# Ingest service auth — all mutating endpoints (/run, /intel, /ops, /classify,
# etc.) require this key in the X-Ingest-Key header. /health is public.
# Generate with: python -c "import secrets; print(secrets.token_hex(32))"
INGEST_API_KEY = os.getenv("INGEST_API_KEY", "")
# opens the protected endpoints without a key, on a developer's own computer only (ENVIRONMENT=local)
INGEST_ALLOW_NO_KEY = os.getenv("INGEST_ALLOW_NO_KEY", "false").strip().lower() in ("1", "true", "yes", "on")

# Sentry DSN for error tracking — optional. When set, every unhandled
# exception in ingest, forecast, classify, and anomaly detection is reported.
SENTRY_DSN = os.getenv("SENTRY_DSN", "")

def require_env() -> None:
    missing = [
        name
        for name, val in [
            ("SUPABASE_URL", SUPABASE_URL),
            ("SUPABASE_SERVICE_ROLE_KEY", SUPABASE_SERVICE_ROLE_KEY),
            ("DATA_GOV_API_KEY", DATA_GOV_API_KEY),
        ]
        if not val
    ]
    # the protected endpoints exist only while Delhi is on: then a deployed service must have a key
    if DELHI_ENABLED and ENVIRONMENT != "local" and not INGEST_API_KEY:
        missing.append("INGEST_API_KEY")
    # OPENAQ_API_KEY is now optional — it only runs as a fallback for stations
    # that CPCB's name-match doesn't cover. A deployment with only
    # DATA_GOV_API_KEY is fully functional; OPENAQ_API_KEY is kept for
    # stations that may fall through (e.g. Mayapuri, which has no CPCB match).
    if missing:
        raise RuntimeError(
            f"Missing env vars: {', '.join(missing)}. Copy .env.example to .env and fill it in."
        )


