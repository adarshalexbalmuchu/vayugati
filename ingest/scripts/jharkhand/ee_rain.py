"""Monsoon rain over Jharkhand, June to September of 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020 and 2025, one picture per year, for the "compare two years" view of rain.

Run:  PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/ee_rain.py [year ...]   (no argument builds all; `--force` rebuilds files that exist)

Source: CHIRPS daily rainfall (Funk et al. 2015, Scientific Data 2, 150066; Climate Hazards Center, UC Santa Barbara), band `precipitation` in mm a day, 0.05 degrees (about 5.5 km), 1981
to the present, satellite estimates tuned with rain gauge stations, read through Google Earth Engine (non-commercial project). CHIRPS data are public domain / CC0-style open (credit the
source; to confirm on the CHC page before a public launch).

Choices, from the standards: the monsoon is June 1 to September 30, the definition of the India Meteorological Department; a year's picture is the total of the daily values of those 122 days.
The picture uses the catalog's own range for daily rain, 1 to 17 mm a day, and its palette (001137, 0aab1e, e7eb05, ff4a2d, e90000), multiplied by the 122 days so that it applies to a season's
total (122 to 2,074 mm). No threshold of ours.
Checked 10 Nov 2026 against the published normal: the average of the state-mean June-September totals for 1981 to 2020 is 1,085 mm; IMD's 1971 to 2020 normal for Jharkhand is reported (by news
reports citing IMD, the IMD Ranchi tables not seen) as 1,022.9 mm and its 1961 to 2010 normal as 1,054.7 mm, so within 3 to 6%, on different periods. Driest year of 1981 to 2020 in CHIRPS 1992
(718 mm), wettest 1987 (1,464 mm). A year can differ from the IMD station figure by a few per cent to about a tenth.
What it shows: rain as estimated from satellites and gauges over cells about 5.5 km wide, so hills and small valleys are smoothed; not a forecast, not a flood or drought declaration.
Output: web/public/city-packs/jharkhand/rain/<piece>_<year>.png and rain.json.
"""
from __future__ import annotations

import ee_pieces as P

ee = P.ee
YEARS = [1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2025]
PALETTE = ["001137", "0aab1e", "e7eb05", "ff4a2d", "e90000"]
DAYS = 122  # 1 June to 30 September


def picture(year: int):
    total = ee.ImageCollection("UCSB-CHG/CHIRPS/DAILY").filterDate(f"{year}-06-01", f"{year}-10-01").select("precipitation").sum()
    return total.visualize(min=1 * DAYS, max=17 * DAYS, palette=PALETTE)


if __name__ == "__main__":
    P.build("rain", YEARS, picture, 5566, "CHIRPS daily rainfall (Funk et al. 2015; Climate Hazards Center, UC Santa Barbara), June to September totals, about 5.5 km, via Google Earth Engine")
