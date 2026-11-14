"""Shared pieces for the Phase 0 haul-road experiment: paths, ERA5 reading, the AERMET-style boundary-layer calculation, AP-42 13.2.2 emission factor,
watering control model, and AERMOD input/output helpers. Everything here is plain numpy/pandas; nothing is fitted to data.

CLOCK. The model clock is ERA5 UTC + 6 h (hour-ending, 1..24), i.e. India Standard Time (UTC+5.5) rounded to a whole hour. AERMOD needs whole-hour local time; the half hour
offset is an approximation that shifts every hourly value by 30 min against the sun. Traffic and watering schedules are written in this model clock.
"""
from __future__ import annotations
import json
import math
from pathlib import Path
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "config" / "scenario.json").read_text())
RUNS = ROOT / "runs"          # scratch run directories (not committed)
OUT = ROOT / "outputs"
import os
MET_MODE = os.environ.get("P0_MET", "custom")          # "custom" = own ERA5 conversion (step 2); "E" = ERA5 through AERMET ONSITE (step 8)
OUTM = OUT if MET_MODE == "custom" else OUT / f"aermet_{MET_MODE}"
OUTM.mkdir(parents=True, exist_ok=True)


def met_paths(year: int):
    if MET_MODE == "custom":
        return RUNS / "met" / f"{year}.sfc", RUNS / "met" / f"{year}.pfl"
    return RUNS / "met_aermet" / f"{MET_MODE}_{year}.sfc", RUNS / "met_aermet" / f"{MET_MODE}_{year}.pfl"
AERMOD = ROOT / "bin" / "aermod"

G = 9.80665
KARMAN = 0.4
SB = 5.67e-8


# ---------------------------------------------------------------- ERA5 and the model clock
def load_era5() -> pd.DataFrame:
    df = pd.read_csv(ROOT / "data" / "era5_hourly.csv", parse_dates=["time_utc"])
    df["t_model"] = df["time_utc"] + pd.Timedelta(hours=6)  # model clock, hour of the data point; hour-ending label = this hour
    df["hour_ending"] = df["t_model"].dt.hour.replace(0, 24)
    df["date_model"] = (df["t_model"] - pd.Timedelta(hours=1)).dt.normalize()  # hour-ending 24 belongs to the same calendar day as hour 23
    return df


def year_slice(df: pd.DataFrame, year: int) -> pd.DataFrame:
    """Model days 2 Jan .. 31 Dec of `year` (1 Jan dropped: the first six model hours of the first ERA5 day are not in the file)."""
    m = (df["date_model"] >= pd.Timestamp(year, 1, 2)) & (df["date_model"] <= pd.Timestamp(year, 12, 31))
    out = df[m].reset_index(drop=True)
    return out


# ---------------------------------------------------------------- boundary-layer parameters (AERMET formulations; see docs/SIMULATION_ARCHITECTURE_V2.md section 2)
def _psi_m_unstable(zeta: np.ndarray) -> np.ndarray:
    x = (1.0 - 16.0 * zeta) ** 0.25
    return 2 * np.log((1 + x) / 2) + np.log((1 + x * x) / 2) - 2 * np.arctan(x) + math.pi / 2


def boundary_layer(df: pd.DataFrame, z0: float, albedo: float, bowen: float, zref: float = 10.0) -> pd.DataFrame:
    """Hourly H, u*, w*, L, zic, zim from ERA5 surface variables, following AERMET's published scheme:
    net radiation  Rn = [(1-albedo) R + c1 T^6 - sigma T^4 + c2 N] / c3   (Holtslag & van Ulden 1983; c1=5.31e-13, c2=60 W m-2, c3=1.12; N cloud fraction)
    convective (Rn>0):  H = (1 - cg) Rn / (1 + 1/Bowen), cg = 0.1; u* from the log wind profile with Paulson psi_m, L = -rho cp T u*^3 / (k g H)
    stable (Rn<=0):     theta* = 0.09 (1 - 0.5 N^2); u* from the Holtslag-van Ulden closed form; H = -rho cp u* theta*; L = T u*^2 / (k g theta*)
    mixing heights:     zic = ERA5 boundary-layer height in convective hours; zim = 2300 u*^1.5 (mechanical)
    Deviations from AERMET: ERA5 shortwave and cloud replace observed cloud/ceiling and computed insolation; constant albedo and Bowen ratio (AERSURFACE not run);
    ERA5 boundary-layer height replaces the AERMET convective-growth calculation (needs a morning sounding, not available)."""
    T = df["temperature_2m"].to_numpy() + 273.15
    P = df["surface_pressure"].to_numpy()  # hPa
    N = df["cloud_cover"].to_numpy() / 100.0
    R = df["shortwave_radiation"].to_numpy()
    u = np.maximum(df["wind_speed_10m"].to_numpy(), 0.3)
    rho = P * 100.0 / (287.05 * T)
    cp = 1004.0
    c1, c2, c3 = 5.31e-13, 60.0, 1.12
    rn = ((1 - albedo) * R + c1 * T ** 6 - SB * T ** 4 + c2 * N) / c3
    n = len(df)
    H = np.zeros(n); ustar = np.zeros(n); L = np.zeros(n); wstar = np.full(n, -9.0)
    conv = rn > 0
    # convective hours
    Hc = np.maximum((1 - 0.1) * rn / (1 + 1 / bowen), 0.1)
    us = 0.1 * u
    for _ in range(60):
        Lc = -rho * cp * T * us ** 3 / (KARMAN * G * Hc)
        zeta = np.clip(zref / Lc, -50, 0)
        us_new = KARMAN * u / (np.log(zref / z0) - _psi_m_unstable(zeta))
        us = 0.5 * us + 0.5 * us_new
    Lc = -rho * cp * T * us ** 3 / (KARMAN * G * Hc)
    # stable hours
    th = 0.09 * (1 - 0.5 * N ** 2)
    C = KARMAN / np.log(zref / z0)
    u0sq = 4.7 * zref * G * th / (T * C)
    disc = np.clip(1 - 4 * u0sq / u ** 2, 0.0, None)
    us_s = 0.5 * C * u * (1 + np.sqrt(disc))
    us_s = np.maximum(us_s, 0.02)
    Ls = T * us_s ** 2 / (KARMAN * G * th)
    Hs = -rho * cp * us_s * th
    H = np.where(conv, Hc, Hs)
    ustar = np.where(conv, us, us_s)
    L = np.where(conv, Lc, Ls)
    blh = df["boundary_layer_height"].to_numpy()
    zic = np.where(conv, np.maximum(blh, 50.0), -999.0)
    wstar = np.where(conv, (G * Hc * np.maximum(blh, 50.0) / (rho * cp * T)) ** (1 / 3), -9.0)
    zim = 2300.0 * ustar ** 1.5
    return pd.DataFrame({"H": H, "ustar": ustar, "wstar": wstar, "zic": zic, "zim": zim, "L": L, "rn": rn, "convective": conv})


def stability_class(L: np.ndarray, conv: np.ndarray) -> np.ndarray:
    """Coarse labels from the Monin-Obukhov length (for diagnostics only): U unstable, N neutral (|L|>200 m... by 1/L), S stable."""
    invL = 1.0 / L
    return np.where(invL < -0.005, "unstable", np.where(invL > 0.005, "stable", "neutral"))


# ---------------------------------------------------------------- AERMOD met files
def write_met(df: pd.DataFrame, bl: pd.DataFrame, year: int, path_sfc: Path, path_pfl: Path, z0: float, albedo: float, bowen: float,
              lat: float, lon: float, zref: float = 10.0) -> None:
    hdr = f" {lat:6.3f}N  {lon:6.3f}E  UA_ID:    99999  SF_ID:    99999  OS_ID:                  VERSION: 24142"
    with path_sfc.open("w") as fs, path_pfl.open("w") as fp:
        fs.write(hdr + "\n")
        for i in range(len(df)):
            r = df.iloc[i]; b = bl.iloc[i]
            t = r["t_model"]
            # hour-ending 1..24 on the model calendar day
            he = int(r["hour_ending"]); d = r["date_model"]
            yy, mm, dd = d.year % 100, d.month, d.day
            jd = d.dayofyear
            tk = r["temperature_2m"] + 273.15
            ncl = int(round(r["cloud_cover"] / 10.0))
            pr = float(r["precipitation"])
            ipcode = 0 if pr < 0.05 else 11
            wd = float(r["wind_direction_10m"])
            fs.write(f"{yy:02d} {mm:02d} {dd:02d} {jd:3d} {he:02d} {b.H:8.1f} {b.ustar:7.3f} {b.wstar:7.3f} 0.005 {b.zic:6.0f} {b.zim:6.0f} {b.L:9.1f} "
                     f"{z0:7.4f} {bowen:6.2f} {albedo:5.2f} {max(r['wind_speed_10m'], 0.3):6.2f} {wd:6.1f} {zref:6.1f} {tk:6.1f} {zref:5.1f} "
                     f"{ipcode:2d} {pr:6.2f} {r['relative_humidity_2m']:4.0f} {r['surface_pressure']:7.1f} {ncl:2d}\n")
            tc = r["temperature_2m"]
            fp.write(f"{yy:02d} {mm:02d} {dd:02d} {he:02d} {zref:6.1f} 1 {wd:5.0f} {max(r['wind_speed_10m'], 0.3):7.2f} {tc:7.1f} -99.0 -99.00\n")


# ---------------------------------------------------------------- AP-42 13.2.2 (11/06) industrial unpaved roads, Eq 1a
def ap42_pm10_g_per_vkt(silt_pct: float, mean_weight_short_tons: float, k: float | None = None, a: float | None = None, b: float | None = None) -> float:
    e = CFG["emission"]
    k = e["ap42_k_lb_per_vmt"] if k is None else k
    a = e["ap42_a"] if a is None else a
    b = e["ap42_b"] if b is None else b
    lb_vmt = k * (silt_pct / 12.0) ** a * (mean_weight_short_tons / 3.0) ** b
    return lb_vmt * e["lb_per_vmt_to_g_per_vkt"]


def mean_weight_short_tons(empty_t: float, payload_t: float) -> float:
    return (empty_t + 0.5 * payload_t) * CFG["emission"]["short_ton_per_tonne"]  # mean of empty and loaded weight (metric t) -> short tons


def watering_ce_percent(m: np.ndarray) -> np.ndarray:
    """AP-42 Fig 13.2.2-2 (read from the figure): 0 % at moisture ratio 1, 75 % at 2, ~95 % at 5, straight lines between, capped at 95 %."""
    m = np.asarray(m, dtype=float)
    ce = np.where(m <= 1, 0.0, np.where(m <= 2, 75.0 * (m - 1), 75.0 + (20.0 / 3.0) * (m - 2)))
    return np.minimum(ce, 95.0)


def hourly_control(sw_kwm2, rain_mm, hour_local, pass_hours, passes_vehicle_per_h, m0, base_rate, rad_rate, traffic_rate_per_100, rain_threshold, rain_ratio) -> np.ndarray:
    """Hour-mean control efficiency (fraction 0..1), shape (members, hours); parameters may be scalars or arrays over `members` (vectorised for the ensemble).
    State = moisture excess X = M-1 (dimensionless), decaying exponentially each hour at a rate that grows with radiation (evaporation) and traffic
    (AP-42 13.2.2.3 lists amount applied, interval, traffic and meteorology as what controls drying but gives no equation, so this drying law is an ASSUMPTION).
    A water pass at the start of hour h sets X = m0-1; hours with rain >= threshold set X = rain_ratio-1. CE is averaged over six points inside each hour."""
    sw = np.asarray(sw_kwm2, float); n = len(sw)
    m0 = np.atleast_1d(np.asarray(m0, float)); N = len(m0)
    bcast = lambda v: np.broadcast_to(np.atleast_1d(np.asarray(v, float)), (N,))
    base_rate, rad_rate, trate = bcast(base_rate), bcast(rad_rate), bcast(traffic_rate_per_100)
    passes = np.broadcast_to(np.asarray(passes_vehicle_per_h, float), (N, n))
    ce = np.zeros((N, n)); x = np.zeros(N)
    sub = (np.arange(6) + 0.5) / 6.0
    ph = set(pass_hours)
    for h in range(n):
        if rain_mm[h] >= rain_threshold:
            x = np.maximum(x, rain_ratio - 1.0)
        if int(hour_local[h]) in ph:
            x = np.maximum(x, m0 - 1.0)
        k = base_rate + rad_rate * sw[h] + trate * passes[:, h] / 100.0
        xs = x[:, None] * np.exp(-k[:, None] * sub[None, :])
        ce[:, h] = watering_ce_percent(1.0 + xs).mean(axis=1) / 100.0
        x = x * np.exp(-k)
    return ce


def traffic_passes_per_hour(hour_local: np.ndarray, round_trips_per_day: float, op_hours: list[int]) -> np.ndarray:
    """Vehicle passes (one pass = one vehicle over the whole 1 km piece, either direction) per hour; flat profile over the operating hours."""
    h0, h1 = op_hours
    on = (hour_local >= h0) & (hour_local < h1)
    n_on = h1 - h0
    return np.where(on, 2.0 * round_trips_per_day / n_on, 0.0)


# ---------------------------------------------------------------- AERMOD input writers and readers
def road_volumes(length_m: float, bearing_deg: float, origin_xy: tuple[float, float], plume_width_m: float):
    """Adjacent volume sources along the road centreline (EPA Haul Road Workgroup 2012). Returns list of (x, y) centres and the side length."""
    n = int(math.ceil(length_m / plume_width_m))
    step = length_m / n
    b = math.radians(bearing_deg)
    ex, ey = math.sin(b), math.cos(b)
    pts = [(origin_xy[0] + ex * step * (i + 0.5), origin_xy[1] + ey * step * (i + 0.5)) for i in range(n)]
    return pts, step


def _dist_to_road(x: float, y: float) -> float:
    rd = CFG["road"]; b = math.radians(rd["bearing_deg_from_north"]); ex, ey = math.sin(b), math.cos(b)
    ox, oy = rd["origin_xy_m"]; t = max(0.0, min(rd["length_m"], (x - ox) * ex + (y - oy) * ey))
    return math.hypot(x - (ox + ex * t), y - (oy + ey * t))


def receptor_list() -> list[tuple[str, float, float]]:
    """Named selected receptors plus a ring grid. Ring points that fall on or within 25 m of the road are dropped: they would be inside the source,
    not ambient-air locations (and inside the volume-source exclusion zone, EPA Haul Road Workgroup 2012)."""
    rc = CFG["receptors"]
    out = []
    for name, (x, y) in rc["selected"].items():
        out.append((name, float(x), float(y)))
    for d in rc["ring_distances_m"]:
        for bearing in rc["ring_bearings_deg"]:
            br = math.radians(bearing)
            x, y = round(d * math.sin(br), 1), round(d * math.cos(br), 1)
            if _dist_to_road(x, y) >= 25.0:
                out.append((f"ring_{d}m_{bearing:03d}", x, y))
    return out


def aermod_input(year: int, met_sfc: str, met_pfl: str, vh: float, plume_extra: float, emis_mode: str, hourly_file: str | None, postfile: str,
                 start_md: tuple[int, int] = (1, 2), end_md: tuple[int, int] = (12, 31)) -> str:
    rd = CFG["road"]
    wp = rd["width_m"] + plume_extra
    pts, step = road_volumes(rd["length_m"], rd["bearing_deg_from_north"], tuple(rd["origin_xy_m"]), wp)
    n = len(pts)
    top = 1.7 * vh
    relh = 0.5 * top
    szinit = top / 2.15
    syinit = wp / 2.15
    lines = ["CO STARTING", "   TITLEONE  Phase 0 haul road, HYPOTHETICAL, 1 km piece", "   MODELOPT CONC FLAT", "   AVERTIME 1", "   POLLUTID PM10", "   RUNORNOT RUN", "   ERRORFIL aermod_errors.txt", "CO FINISHED",
             "SO STARTING", "   ELEVUNIT METERS"]
    for i, (x, y) in enumerate(pts):
        lines.append(f"   LOCATION V{i+1:03d} VOLUME {x:.2f} {y:.2f} 0.0")
    if emis_mode == "unit":
        # 1 g/s for the whole road: 1/n g/s per volume, constant in time
        for i in range(n):
            lines.append(f"   SRCPARAM V{i+1:03d} {1.0 / n:.8f} {relh:.3f} {syinit:.4f} {szinit:.4f}")
    else:
        for i in range(n):
            lines.append(f"   SRCPARAM V{i+1:03d} 1.0 {relh:.3f} {syinit:.4f} {szinit:.4f}")
        for i in range(n):  # one hourly-emission file per source: AERMOD v26135 reads each source's records from its own unit
            lines.append(f"   HOUREMIS {hourly_file}_{i+1:03d}.dat V{i+1:03d}")
    lines += ["   SRCGROUP ALL", "SO FINISHED", "RE STARTING"]
    for name, x, y in receptor_list():
        lines.append(f"   DISCCART {x:.1f} {y:.1f}")
    lines += ["RE FINISHED", "ME STARTING", f"   SURFFILE {met_sfc}", f"   PROFFILE {met_pfl}", f"   SURFDATA 99999 {year} HYPOTHETICAL_ERA5", f"   UAIRDATA 99999 {year} HYPOTHETICAL_ERA5",
              "   PROFBASE 219.0 METERS", f"   STARTEND {year % 100} {start_md[0]} {start_md[1]} {year % 100} {end_md[0]} {end_md[1]}", "ME FINISHED", "OU STARTING",
              f"   POSTFILE 1 ALL PLOT {postfile}", "   MAXTABLE ALLAVE 5", "   SUMMFILE aermod_summary.txt", "OU FINISHED"]
    return "\n".join(lines) + "\n"


def read_postfile(path: Path, n_receptors: int) -> tuple[np.ndarray, list[int]]:
    """Parse an AERMOD 1-hour POSTFILE (PLOT format: x y conc zelev zhill zflag ave grp yyMMddHH). Returns array [hour, receptor] of g/m3 per 1 g/s... and the date keys."""
    xs, ys, cs, keys = [], [], [], []
    with path.open() as f:
        for line in f:
            if line.startswith("*") or not line.strip():
                continue
            p = line.split()
            xs.append(float(p[0])); ys.append(float(p[1])); cs.append(float(p[2])); keys.append(int(p[-1]))
    cs = np.array(cs); keys = np.array(keys)
    n_hours = len(cs) // n_receptors
    cs = cs.reshape(n_hours, n_receptors)
    keys = keys.reshape(n_hours, n_receptors)[:, 0]
    return cs, keys.tolist()


# ---------------------------------------------------------------- scenario emissions (g/s for the whole 1 km piece)
def central_params() -> dict:
    t, w, e = CFG["traffic"], CFG["watering"], CFG["emission"]
    return dict(silt=np.array([e["silt_pct"]]), empty_t=np.array([t["empty_weight_t"]]), trips=np.array([t["loaded_round_trips_per_day"]]),
                m0=np.array([w["moisture_ratio_after_pass"]]), base=np.array([w["drying"]["base_rate_per_h"]]),
                rad=np.array([w["drying"]["radiation_rate_per_h_per_kwm2"]]), trate=np.array([w["drying"]["traffic_rate_per_h_per_100_passes_h"]]),
                ef_factor=np.array([1.0]))


def emission_series(d: pd.DataFrame, p: dict, scenario: str, rain_threshold: float | None = None, rain_ratio: float | None = None, passes_override: list | None = None) -> np.ndarray:
    """Hourly PM10 emission of the whole road piece in g/s, shape (members, hours), for scenario 'none' (uncontrolled), 'baseline' or 'intervention'.
    Q = EF[g/VKT] x ef_factor x VKT_per_hour x (1 - CE_hour) / 3600, with EF from AP-42 Eq 1a and CE from the watering model; rain mitigation acts through the moisture state."""
    t, w, rd = CFG["traffic"], CFG["watering"], CFG["road"]
    hour_local = (d["hour_ending"].to_numpy() - 1)
    N = len(p["silt"])
    wt = (p["empty_t"] + 0.5 * t["payload_t"]) * CFG["emission"]["short_ton_per_tonne"]
    ef = np.array([ap42_pm10_g_per_vkt(s, ww) for s, ww in zip(p["silt"], wt)]) * p["ef_factor"]  # g/VKT
    h0, h1 = t["operating_hours"]
    on = ((hour_local >= h0) & (hour_local < h1)).astype(float)
    passes = (2.0 * p["trips"][:, None] / (h1 - h0)) * on[None, :]          # vehicle passes per hour over the piece, (N, n)
    vkt = passes * (rd["length_m"] / 1000.0)
    if scenario == "none":
        ce = np.zeros_like(vkt)
    else:
        ce = hourly_control(d["shortwave_radiation"].to_numpy() / 1000.0, d["precipitation"].to_numpy(), hour_local, w[scenario]["pass_hours_local"] if passes_override is None else passes_override, passes,
                            p["m0"], p["base"], p["rad"], p["trate"], w["rain_threshold_mm_per_h"] if rain_threshold is None else rain_threshold, w["rain_moisture_ratio"] if rain_ratio is None else rain_ratio)
    return ef[:, None] * vkt * (1.0 - ce) / 3600.0
