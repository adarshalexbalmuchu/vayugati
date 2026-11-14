"""Step 3: AERMOD unit-emission runs (1 g/s along the whole 1 km road, constant in time), one per met year x dispersion variant.
Output: outputs/unit_<variant>_<year>.npz holding chi/Q [hours x receptors] in (ug/m3) per (g/s) and the model-clock date keys.
Dispersion variants change the volume-source geometry (release height, initial sigmas), so each needs its own run: unit results are NOT rescalable across them."""
import subprocess, sys, shutil, time
from pathlib import Path
import numpy as np
from p0lib import CFG, RUNS, OUT, OUTM, met_paths, MET_MODE, AERMOD, aermod_input, read_postfile, receptor_list

VARIANTS = {  # name: (vehicle height m, plume extra width m) -- base is the Haul Road Workgroup recommendation with the assumed dump-truck height
    "base": (CFG["road"]["vehicle_height_m"], CFG["road"]["plume_extra_width_m"]),
    "vh3": (3.0, 6.0), "vh5": (5.0, 6.0), "narrow": (CFG["road"]["vehicle_height_m"], 2.0), "wide": (CFG["road"]["vehicle_height_m"], 10.0),
}

def run_case(tag: str, year: int, vh: float, extra: float, mode: str = "unit", hourly_file: str | None = None) -> tuple[np.ndarray, list[int], float]:
    d = RUNS / (tag if MET_MODE == "custom" else f"{MET_MODE}_{tag}")
    if d.exists():
        shutil.rmtree(d)
    d.mkdir(parents=True)
    shutil.copy(met_paths(year)[0], d / "met.sfc")
    shutil.copy(met_paths(year)[1], d / "met.pfl")
    if hourly_file:
        for fpath in Path(hourly_file).parent.glob(Path(hourly_file).name + "_*.dat"):
            shutil.copy(fpath, d / ("hourly" + fpath.name[len(Path(hourly_file).name):]))
    (d / "aermod.inp").write_text(aermod_input(year, "met.sfc", "met.pfl", vh, extra, mode, "hourly" if hourly_file else None, "post.plt"))
    t0 = time.time()
    p = subprocess.run([str(AERMOD)], cwd=d, capture_output=True, text=True)
    dt = time.time() - t0
    out = (d / "aermod.out").read_text() if (d / "aermod.out").exists() else ""
    ok = (d / "post.plt").exists() and "AERMOD Finishes Successfully" in out + p.stdout + p.stderr
    if not ok:
        print(p.stdout[-1500:], p.stderr[-1500:], out[-2500:], sep="\n"); sys.exit(f"AERMOD did not finish for {tag}")
    conc, keys = read_postfile(d / "post.plt", len(receptor_list()))
    return conc, keys, dt

if __name__ == "__main__":
    OUTM.mkdir(parents=True, exist_ok=True)
    years = [int(a) for a in sys.argv[1:]] or CFG["met"]["years"]
    for y in years:
        for name, (vh, extra) in VARIANTS.items():
            conc, keys, dt = run_case(f"unit_{name}_{y}", y, vh, extra)
            np.savez_compressed(OUTM / f"unit_{name}_{y}.npz", conc=conc.astype(np.float32), keys=np.array(keys))
            print(f"{name:7s} {y}: {conc.shape[0]} hours x {conc.shape[1]} receptors, {dt:.0f} s, max 1-h chi/Q = {conc.max():.1f} ug/m3 per g/s, annual-mean max = {conc.mean(0).max():.2f}")
