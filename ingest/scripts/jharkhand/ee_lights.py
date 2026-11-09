"""Night lights of Jharkhand in 2013, 2015, 2017, 2019 and 2021, one picture per year, for the "compare two years" view of lights at night.

Run:  PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/ee_lights.py [year ...]   (no argument builds all; `--force` rebuilds files that exist)

Source: VIIRS Day/Night Band annual composites, version 2.1 (Earth Observation Group, Colorado School of Mines; Elvidge et al. 2021, Remote Sensing 13(5), 922),
band `average_masked`: night-time radiance in nW/(cm2 sr), cloud-free nights only, with fires and other short-lived lights removed, about 460 m, read through
Google Earth Engine (non-commercial project). Version 2.1 covers 2013 to 2021; 2022 onward is a later version (2.2) and is left out so the years are alike.
Licences are deferred for the MVP (re-check the EOG terms, which are CC BY 4.0, before a public launch).

What it shows: lights seen at night, not industry or pollution: lit towns, plants and mines glow, and so do some gas flares and lit roads. NO threshold of ours is applied:
the product itself zeroes the background (its data-range filter over 3 x 3 cells and its twelve-month median, Elvidge et al. 2021) and its catalog page gives no other cut-off, so
the picture shows the product as published; a value of 0 is dark. The colour scale is the catalog's own display range, 0 to 60 nW/(cm2 sr), linear, the same for every year
(only the colours of the ramp are ours; they are the same as the NASA Black Marble layer, so the two can be compared by eye). The brightness of a place can change with the
satellite's own settings and with new light types (LEDs look different to this sensor), so a place getting brighter means more light seen, not necessarily more activity.
Output: web/public/city-packs/jharkhand/lights/<piece>_<year>.png and lights.json.
"""
from __future__ import annotations

import ee_pieces as P

ee = P.ee
YEARS = [2013, 2015, 2017, 2019, 2021]
# the ramp of the NASA Black Marble layer (night_lights.py), so the two layers look alike; the range (0 to 60) is the Earth Engine catalog's own display range
PALETTE = ["090D1C", "1E2860", "AA692D", "FAC34B", "FFFAE4"]
NOTES = {2013: "2013 is the first full year of this series."}


def picture(year: int):
    img = ee.ImageCollection("NOAA/VIIRS/DNB/ANNUAL_V21").filter(ee.Filter.eq("system:index", f"{year}0101")).first().select("average_masked")
    return img.visualize(min=0, max=60, palette=PALETTE).updateMask(img.gt(0))


if __name__ == "__main__":
    P.build("lights", YEARS, picture, 500, "VIIRS Day/Night Band annual composites v2.1 (Earth Observation Group, Colorado School of Mines; Elvidge et al. 2021), via Google Earth Engine", NOTES)
