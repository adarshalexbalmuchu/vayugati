#!/usr/bin/env bash
# Reproduce everything: ./scripts/run_all.sh  (needs: gfortran, python3 with requirements.txt installed, network for steps 0-1 only)
set -euo pipefail
cd "$(dirname "$0")"
[ -x ../bin/aermod ] || ./00_build_aermod.sh
[ -x ../bin/aermet ] || ./00_build_aermet.sh
[ -f ../data/era5_hourly.csv ] || python 01_fetch_met.py
python 02_build_met.py
python 03_run_unit.py
python 04_central_and_linearity.py
python 05_ensemble.py
python 06_figures.py
python 07_detectability.py
python 08_aermet.py
python 09_met_comparison.py
python 10_audit.py
python 14_cmpdi_met_vs_era5.py
python 15_sensitivity.py > ../outputs/sensitivity_run_log.txt
python 16_sensitivity_figures.py
[ -f ../build/AERMOD_Sample_Run.zip ] && python 11_epa_benchmarks.py || echo "EPA benchmark skipped: put AERMOD_Sample_Run.zip in build/"
cd .. && python -m pytest tests -q
