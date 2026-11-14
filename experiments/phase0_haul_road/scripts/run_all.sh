#!/usr/bin/env bash
# Reproduce everything: ./scripts/run_all.sh  (needs: gfortran, python3 with requirements.txt installed, network for steps 0-1 only)
set -euo pipefail
cd "$(dirname "$0")"
[ -x ../bin/aermod ] || ./00_build_aermod.sh
[ -f ../data/era5_hourly.csv ] || python 01_fetch_met.py
python 02_build_met.py
python 03_run_unit.py
python 04_central_and_linearity.py
python 05_ensemble.py
python 06_figures.py
python 07_detectability.py
cd .. && python -m pytest tests -q
