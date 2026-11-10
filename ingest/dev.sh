#!/bin/sh
# Local ingest service that reloads itself when the code changes (a plain uvicorn keeps running old code: this caused a stale assistant on 10 Nov 2026).
cd "$(dirname "$0")" && exec .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port "${PORT:-8000}" --reload
