#!/bin/sh
# Odisha, the year-by-year pictures, made with Jharkhand's Earth Engine scripts (needs the saved Earth Engine login, see ee_landsat.py).
# Run from the repo root:  EE_TOOLS=<folder with the earthengine-api> sh ingest/scripts/states/odisha_ee.sh <script> [<script> ...]
set -e
for s in "$@"; do
  name=${s%%:*}; extra=${s#"$name"}; extra=${extra#:}
  VG_STATE=odisha PYTHONPATH="${EE_TOOLS:-.ee-tools}" "${PYTHON:-ingest/.venv/bin/python}" ingest/scripts/jharkhand/ee_$name.py $extra
done
