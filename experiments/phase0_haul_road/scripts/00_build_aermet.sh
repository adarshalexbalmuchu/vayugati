#!/usr/bin/env bash
# Download EPA AERMET source (v26135) and compile with gfortran into bin/aermet (no -static on macOS).
set -euo pipefail
cd "$(dirname "$0")/.."; mkdir -p bin build/aermet && cd build/aermet
[ -f aermet_source.zip ] || curl -sS -O https://gaftp.epa.gov/Air/aqmg/SCRAM/models/met/aermet/aermet_source.zip
unzip -o -q aermet_source.zip
for f in mod_file_units mod_main1 mod_upperair mod_surface mod_onsite mod_pbl mod_read_input mod_reports mod_misc aermet; do
  gfortran -c -O2 -ffree-form -w $f.f90
done
gfortran -O2 -o ../../bin/aermet mod_file_units.o mod_main1.o mod_upperair.o mod_surface.o mod_onsite.o mod_pbl.o mod_read_input.o mod_reports.o mod_misc.o aermet.o
echo "built bin/aermet"
