"""Step 13: sensitivity of the AERMET (ONSITE/ERA5) pathway to the surface characteristics, which AERSURFACE would normally supply (not available for India; values are ASSUMED).
Roughness length z0, albedo and Bowen ratio varied one set at a time; annual mean at R2 (100 m south) for baseline emissions. Writes outputs/surface_sensitivity.csv"""
import shutil, importlib.util
import numpy as np, pandas as pd
from p0lib import CFG, RUNS, OUT, load_era5, year_slice, central_params, emission_series, receptor_list
spec = importlib.util.spec_from_file_location("a8", "08_aermet.py"); a8 = importlib.util.module_from_spec(spec); spec.loader.exec_module(a8)
spec = importlib.util.spec_from_file_location("c9", "09_met_comparison.py")
import subprocess
from p0lib import AERMOD, aermod_input, read_postfile
y = CFG["met"]["primary_year"]; d = year_slice(load_era5(), y); p = central_params(); names = [r[0] for r in receptor_list()]; n = len(d)
qb = emission_series(d, p, "baseline")[0]; qi = emission_series(d, p, "intervention")[0]
rows = []
for label, z0, alb, bow in (("reference (as in all other runs)", 0.1, 0.2, 1.0), ("z0 0.03 (flat bare/cropland)", 0.03, 0.2, 1.0), ("z0 0.3 (mixed mining/built)", 0.3, 0.2, 1.0), ("z0 0.5 (rough, built-up)", 0.5, 0.2, 1.0),
                            ("albedo 0.15 Bowen 0.5 (moist)", 0.1, 0.15, 0.5), ("albedo 0.25 Bowen 2.0 (dry)", 0.1, 0.25, 2.0)):
    w = RUNS / "aermet" / f"Esens_{y}"; shutil.rmtree(w, ignore_errors=True)
    ok, out = a8.pathway_E(y, d, w, z0=z0, albedo=alb, bowen=bow)
    if not ok: raise SystemExit(out)
    r = RUNS / "cmp_sens"; shutil.rmtree(r, ignore_errors=True); r.mkdir()
    shutil.copy(w / "met.sfc", r / "met.sfc"); shutil.copy(w / "met.pfl", r / "met.pfl")
    (r / "aermod.inp").write_text(aermod_input(y, "met.sfc", "met.pfl", CFG["road"]["vehicle_height_m"], CFG["road"]["plume_extra_width_m"], "unit", None, "post.plt"))
    subprocess.run([str(AERMOD)], cwd=r, capture_output=True); conc, keys = read_postfile(r / "post.plt", len(names))
    row = dict(surface=label, z0=z0, albedo=alb, bowen=bow)
    for rn in ("R1_N100", "R2_S100", "R4_S400", "R5_E1000"):
        j = names.index(rn); row[f"{rn}_baseline"] = float(qb @ conc[:, j] / n); row[f"{rn}_diff"] = float((qb - qi) @ conc[:, j] / n)
    rows.append(row)
df = pd.DataFrame(rows); df.to_csv(OUT / "surface_sensitivity.csv", index=False); pd.set_option("display.width", 220); print(df.round(2).to_string(index=False))
