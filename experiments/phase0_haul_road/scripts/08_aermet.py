"""Step 8: meteorology through the real AERMET (v26135), two documented pathways, for the hypothetical-road experiment.
 E  ERA5 as AERMET 'ONSITE' data (10 m wind, 2 m temperature, insolation, cloud, pressure, rain, ERA5 boundary-layer height as ONSITE mixing height); no NWS surface, no sounding.
 S  Standard NWS pathway: ISHD hourly surface observations (Ranchi / Birsa Munda, 124 km away on the plateau) + IGRA soundings (Ranchi, 00 UTC only, ~63 % of days).
Both with the same surface characteristics as the custom pipeline (albedo 0.2, Bowen 1.0, z0 0.1 m) so the comparison isolates the processing, not the land surface.
Outputs: runs/met_aermet/<path>_<year>.sfc/.pfl and outputs/aermet_run_summary.csv"""
import subprocess, sys, shutil, gzip
from pathlib import Path
import numpy as np, pandas as pd
from p0lib import CFG, RUNS, OUT, ROOT, load_era5, year_slice

AERMET = ROOT / "bin" / "aermet"
M = CFG["met"]
LAT, LON, TZ, ELEV = M["lat"], M["lon"], -6, 219.0   # AERMET time zone is an integer, positive WEST of Greenwich; India (UTC+5.5) -> -6 = the model clock used throughout
SITE = f"site_char {{m}} 1 {M['albedo']} {M['bowen']} {M['z0_m']}"

def stage2_text(year, outsfc, outpfl, d0, tag, z0=None, albedo=None, bowen=None, uses_surface=True):
    z0 = M["z0_m"] if z0 is None else z0; albedo = M["albedo"] if albedo is None else albedo; bowen = M["bowen"] if bowen is None else bowen
    t = ["job", f"  messages st2_{tag}.msg", f"  report st2_{tag}.rpt", ""]
    if tag.startswith("S"):
        t += ["upperair", "  qaout ua.oqa", "", "surface", "  qaout sf.oqa", ""]
    t += ["onsite", f"  qaout os_{tag}.oqa", ""] if tag.startswith("E") else []
    t += ["metprep", f"  xdates {d0}", f"  location 00099999 {LAT:.3f}N {LON:.3f}E {TZ} {ELEV}", ""]
    if tag.startswith("S"):
        t += ["  method reflevel subnws", "  nws_hgt wind 10.0"]
    t += [f"  output {outsfc}", f"  profile {outpfl}", "  freq_sect monthly 1", "  sector 1 0 360"]
    t += [f"  site_char {m} 1 {albedo} {bowen} {z0}" for m in range(1, 13)]
    return "\n".join(t) + "\n"

def run(args, cwd):
    p = subprocess.run([str(AERMET), args], cwd=cwd, capture_output=True, text=True)
    ok = "AERMET FINISHED SUCCESSFULLY" in p.stdout
    return ok, p.stdout[-1500:]

def pathway_E(year, d, work: Path, z0=None, albedo=None, bowen=None):
    work.mkdir(parents=True, exist_ok=True)
    with (work / "era5_onsite.dat").open("w") as f:
        for i in range(len(d)):
            r = d.iloc[i]; dt = r["date_model"]
            f.write(f"{dt.year:5d}{dt.month:4d}{dt.day:4d}{int(r['hour_ending']):4d}{10.0:8.1f}{r['wind_direction_10m']:8.1f}{max(r['wind_speed_10m'],0.0):8.2f}{r['temperature_2m']:8.2f}"
                    f"{r['shortwave_radiation']:8.1f}{round(r['cloud_cover']/10.0):8.1f}{r['surface_pressure']*10:8.1f}{r['precipitation']*100:8.1f}{max(r['boundary_layer_height'],10.0):8.1f}\n")
    d0 = f"{year}/1/2 to {year}/12/31"
    (work / "st1.inp").write_text("\n".join(["job", "  messages st1.msg", "  report st1.rpt", "", "onsite", "  data era5_onsite.dat", f"  location 00099999 {LAT:.3f}N {LON:.3f}E 0 {ELEV}",   # data are already local (model-clock) time, so no shift at stage 1
        f"  xdates {d0}", "  qaout os_E.oqa", "  read 1 osyr osmo osdy oshr HT01 WD01 WS01 TT01 INSO TSKC PRES PRCP MHGT",
        "  format 1 (I5,3I4,F8.1,F8.1,F8.2,F8.2,F8.1,F8.1,F8.1,F8.1,F8.1)", "  threshold 0.3", ""]) + "\n")
    ok1, o1 = run("st1.inp", work)
    (work / "st2.inp").write_text(stage2_text(year, "met.sfc", "met.pfl", d0, "E", z0, albedo, bowen))
    ok2, o2 = run("st2.inp", work) if ok1 else (False, o1)
    return ok1 and ok2, (o1 + o2)

def pathway_S(year, work: Path, z0=None, albedo=None, bowen=None):
    """ISHD surface (Birsa Munda, Ranchi 427010) + IGRA soundings (Ranchi 42701)."""
    work.mkdir(parents=True, exist_ok=True)
    src = ROOT / "data" / "nws" / f"427010-{year}.gz"
    with gzip.open(src, "rb") as fi, (work / "ranchi_ishd.dat").open("wb") as fo:
        shutil.copyfileobj(fi, fo)
    shutil.copy(ROOT / "data" / "nws" / "igra_ranchi_2022_2023.txt", work / "igra_ranchi.dat")
    d0 = f"{year}/1/1 to {year}/12/31"
    ua0 = f"{year}/1/1 to {year}/12/31"
    (work / "st1_ua.inp").write_text("\n".join(["job", "  messages st1ua.msg", "  report st1ua.rpt", "", "upperair", "  data igra_ranchi.dat IGRA", "  extract ua.iqa",
        "  location 00042701 23.317N 85.317E -6 652", f"  xdates {ua0}", "  qaout ua.oqa", ""]) + "\n")
    (work / "st1_sf.inp").write_text("\n".join(["job", "  messages st1sf.msg", "  report st1sf.rpt", "", "surface", "  data ranchi_ishd.dat ISHD", "  extract sf.iqa",
        "  location 00427010 23.314N 85.322E -6 652", f"  xdates {d0}", "  qaout sf.oqa", ""]) + "\n")
    ok1, o1 = run("st1_ua.inp", work); ok2, o2 = run("st1_sf.inp", work)
    ok3, o3 = (False, "")
    if ok1 and ok2:
        txt = stage2_text(year, "met.sfc", "met.pfl", f"{year}/1/2 to {year}/12/30", "S", z0, albedo, bowen).replace("  location 00099999 %.3fN %.3fE %d %s" % (LAT, LON, TZ, ELEV), "  location 00099999 %.3fN %.3fE %d %s" % (LAT, LON, TZ, ELEV))
        (work / "st2.inp").write_text(txt)
        ok3, o3 = run("st2.inp", work)
    return ok1 and ok2 and ok3, o1 + o2 + o3

if __name__ == "__main__":
    df = load_era5(); res = []
    for y in M["years"]:
        d = year_slice(df, y); w = RUNS / "aermet" / f"E_{y}"
        ok, out = pathway_E(y, d, w)
        print(y, "E ok" if ok else out)
        if ok:
            (RUNS / "met_aermet").mkdir(parents=True, exist_ok=True)
            shutil.copy(w / "met.sfc", RUNS / "met_aermet" / f"E_{y}.sfc"); shutil.copy(w / "met.pfl", RUNS / "met_aermet" / f"E_{y}.pfl")
        res.append(dict(pathway="E", year=y, ok=ok))
    for y in (2022, 2023):
        w = RUNS / "aermet" / f"S_{y}"; ok, out = pathway_S(y, w); print(y, "S ok" if ok else out)
        if ok:
            shutil.copy(w / "met.sfc", RUNS / "met_aermet" / f"S_{y}.sfc"); shutil.copy(w / "met.pfl", RUNS / "met_aermet" / f"S_{y}.pfl")
        res.append(dict(pathway="S", year=y, ok=ok))
    pd.DataFrame(res).to_csv(OUT / "aermet_run_summary.csv", index=False)
