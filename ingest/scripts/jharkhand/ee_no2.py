"""Nitrogen dioxide over Jharkhand, yearly average for 2019 to 2025, one picture per year, for the "compare two years" view of NO2 seen from space.

Run:  PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/ee_no2.py [year ...]   (no argument builds all; `--force` rebuilds files that exist)

Source: Sentinel-5P TROPOMI offline level 3 NO2, band `tropospheric_NO2_column_number_density` in mol/m2 (ESA / Copernicus; reprocessed by Google Earth Engine with harpconvert, which
already drops pixels with qa_value under 0.75), read through Google Earth Engine (non-commercial project). The use of Sentinel data is governed by the Copernicus Sentinel Data
Terms and Conditions (free, with credit).

Choices, all from the catalog page: it advises "not to filter these values except for outliers", defined as columns below -0.001 mol/m2, so only those are dropped; the picture is
drawn with the catalog's own range 0 to 0.0002 mol/m2 and its palette (black, blue, purple, cyan, green, yellow, red). No threshold of ours. The catalog gives no averaging period;
the usual one, a calendar-year mean of the daily pictures, is used (the satellite began on 28 Jun 2018, so 2019 is the first full year; before Aug 2019 its pixels were also larger,
7 x 3.5 km against 5.5 x 3.5 km). Cloudy days have no value, so a yearly mean is of the clear days only.
What it shows: the whole column of air over each place (about 5 km across), not the air at street level and not PM2.5. Checked 10 Nov 2026 for 2023 (umol/m2): Jamshedpur steel works 124,
Jharia-Dhanbad coalfield 84, Bokaro and Chandrapura 81, Hazaribagh coal 49, Ranchi 43, Saranda forest 42, Gumla 31. SO2, from the same satellite, was cut: its yearly means were as
high over the clean Saranda forest (262) as over the Jharia coalfield (259), so it does not tell places apart here.
Output: web/public/city-packs/jharkhand/no2/<piece>_<year>.png and no2.json.
"""
from __future__ import annotations

import ee_pieces as P

ee = P.ee
YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025]
PALETTE = ["black", "blue", "purple", "cyan", "green", "yellow", "red"]
NOTES = {2019: "2019 is the first full year of the satellite; until August 2019 its pixels were larger (7 x 3.5 km, then 5.5 x 3.5 km)."}


def picture(year: int):
    col = ee.ImageCollection("COPERNICUS/S5P/OFFL/L3_NO2").filterDate(f"{year}-01-01", f"{year + 1}-01-01").select("tropospheric_NO2_column_number_density")
    mean = col.map(lambda i: i.updateMask(i.gte(-0.001))).mean()  # the catalog: filter only outliers (below -0.001 mol/m2)
    return mean.visualize(min=0, max=0.0002, palette=PALETTE)


if __name__ == "__main__":
    P.build("no2", YEARS, picture, 1113, "Sentinel-5P TROPOMI offline level 3 NO2 (ESA / Copernicus), yearly mean of the tropospheric column, about 5 km, drawn with the Earth Engine catalog's range, via Google Earth Engine", NOTES)
