"""EPA benchmark tests for the two executables we compiled. Uses EPA's published sample run (AERMOD_Sample_Run.zip, 96 MB, public domain):
 AERMOD  run EPA's sample input; compare every dated result line of aermod.out with EPA's aermod_ORG.out (expect identical)
 AERMET  run EPA's two-stage sample; compare the SFC file with EPA's aermet_ORG.sfc (expect identical) and the PFL token by token
Download once:  curl -O https://gaftp.epa.gov/Air/aqmg/SCRAM/models/preferred/aermod/AERMOD_Sample_Run.zip   (put it in build/ or pass the path as argv[1])
Writes outputs/epa_benchmarks.csv"""
import re, shutil, subprocess, sys, zipfile
from pathlib import Path
import pandas as pd
ROOT = Path(__file__).resolve().parent.parent
zpath = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "build" / "AERMOD_Sample_Run.zip"
if not zpath.exists(): sys.exit(f"sample zip not found at {zpath}")
work = ROOT / "runs" / "epa_bench"; shutil.rmtree(work, ignore_errors=True); work.mkdir(parents=True)
with zipfile.ZipFile(zpath) as z:
    for n in z.namelist():
        if n.startswith("SampleRun/AERMOD/") or n.startswith("SampleRun/AERMET/") or n.startswith("SampleRun/AERMAP/aermap_ORG"): z.extract(n, work)
S = work / "SampleRun"; rows = []
# AERMOD
r = S / "run_aermod"; r.mkdir()
shutil.copy(S / "AERMOD/aermod.emi", r); shutil.copy(S / "AERMET/aermet_ORG.sfc", r / "aermet.sfc"); shutil.copy(S / "AERMET/aermet_ORG.pfl", r / "aermet.pfl"); shutil.copy(S / "AERMAP/aermap_ORG.rec", r / "aermap.REC")
(r / "aermod.inp").write_text((S / "AERMOD/aermod.inp").read_text().replace("..\\aermet\\", "./").replace("..\\aermap\\", "./"))
subprocess.run([str(ROOT / "bin" / "aermod")], cwd=r, capture_output=True)
pat = re.compile(r"\(\d{8}\)")
a = [l.strip() for l in (r / "aermod.out").read_text(errors="ignore").splitlines() if pat.search(l)]; b = [l.strip() for l in (S / "AERMOD/aermod_ORG.out").read_text(errors="ignore").splitlines() if pat.search(l)]
rows.append(dict(model="AERMOD v26135", compared="dated result lines of aermod.out", n=len(b), n_identical=sum(x == y for x, y in zip(a, b)), same_length=len(a) == len(b)))
# AERMET
m = S / "run_aermet"; m.mkdir()
for f in ("14735-92.fsl", "14737.DAT", "MCOSPFL.DAT", "aermet1.inp", "aermet2.inp"): shutil.copy(S / "AERMET" / f, m)
shutil.copy(m / "MCOSPFL.DAT", m / "mcospfl.dat") if not (m / "mcospfl.dat").exists() else None
for i in ("aermet1.inp", "aermet2.inp"): subprocess.run([str(ROOT / "bin" / "aermet"), i], cwd=m, capture_output=True)
sa = (m / "aermet.sfc").read_text().splitlines(); sb = (S / "AERMET/aermet_ORG.sfc").read_text().splitlines()
rows.append(dict(model="AERMET v26135", compared="SFC file lines", n=len(sb), n_identical=sum(x == y for x, y in zip(sa, sb)), same_length=len(sa) == len(sb)))
pa = [l.split() for l in (m / "aermet.pfl").read_text().splitlines()]; pb = [l.split() for l in (S / "AERMET/aermet_ORG.pfl").read_text().splitlines()]
rows.append(dict(model="AERMET", compared="PFL file lines (tokens)", n=len(pb), n_identical=sum(x == y for x, y in zip(pa, pb)), same_length=len(pa) == len(pb)))
df = pd.DataFrame(rows); df.to_csv(ROOT / "outputs" / "epa_benchmarks.csv", index=False); print(df.to_string(index=False))
sys.exit(0 if (df.n == df.n_identical).all() and df.same_length.all() else 1)
