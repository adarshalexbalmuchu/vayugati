#!/usr/bin/env bash
# Step 0: download the EPA AERMOD source (v26135, public domain, US EPA SCRAM) and compile it with gfortran into bin/aermod.
# The Windows .bat that ships with the source uses -static and Intel/gfortran flags; on macOS/Linux we compile in the same file order without -static.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p bin build && cd build
if [ ! -f aermod_source.zip ]; then
  curl -sS -O https://gaftp.epa.gov/Air/aqmg/SCRAM/models/preferred/aermod/aermod_source.zip
fi
unzip -o -q aermod_source.zip
cd aermod_source_v*
for f in modules.f grsm.f aermod.f setup.f coset.f soset.f reset.f meset.f ouset.f inpsum.f metext.f iblval.f siggrid.f tempgrid.f windgrid.f calc1.f calc2.f \
         prise.f arise.f prime.f sigmas.f pitarea.f uninam.f output.f evset.f evcalc.f evoutput.f rline.f bline.f; do
  gfortran -c -O2 -fallow-argument-mismatch -std=legacy -w "$f"
done
gfortran -O2 -o ../../bin/aermod *.o
echo "built bin/aermod"; ../../bin/aermod < /dev/null 2>&1 | head -3 || true
