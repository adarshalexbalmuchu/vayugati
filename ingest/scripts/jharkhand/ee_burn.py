"""Burned area of Jharkhand in 2005, 2010, 2015, 2020 and 2025, one picture per year, for the "compare two years" view of burn scars.

Run:  PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/ee_burn.py [year ...]   (no argument builds all; `--force` rebuilds files that exist)

Source: MODIS MCD64A1 version 6.1 monthly burned area (Giglio et al.; NASA LP DAAC, DOI 10.5067/MODIS/MCD64A1.061), 500 m, read through Google Earth Engine (non-commercial
project). LP DAAC data have "no restrictions on subsequent use, sale, or redistribution" (the catalog's terms; credit the source).

Choices, all the dataset's own: band `BurnDate` (0 not burned; 1 to 366 the approximate day of the year it burned), drawn with the catalog's own range 30 to 341 and its palette
(4e0400 dark red for early in the year to ff1901 bright red for late). A year's picture takes, for each place, the last burn date of that calendar year across the twelve monthly
maps. No threshold of ours. What it does not show: small or short fires under the 500 m size and fires under cloud or smoke; it maps burn scars, not active fires, and does not
say what burned (forest floor, grass, farm stubble, a mine or a dump). The catalog and the product's guide point to the User's Guide for accuracy.
Output: web/public/city-packs/jharkhand/burn/<piece>_<year>.png and burn.json.
"""
from __future__ import annotations

import ee_pieces as P

ee = P.ee
YEARS = [2005, 2010, 2015, 2020, 2025]
PALETTE = ["4e0400", "951003", "c61503", "ff1901"]


def picture(year: int):
    burn = ee.ImageCollection("MODIS/061/MCD64A1").filterDate(f"{year}-01-01", f"{year + 1}-01-01").select("BurnDate").max()
    return burn.visualize(min=30, max=341, palette=PALETTE).updateMask(burn.gt(0))


if __name__ == "__main__":
    P.build("burn", YEARS, picture, 500, "MODIS MCD64A1 v6.1 monthly burned area (Giglio et al.; NASA LP DAAC), 500 m, via Google Earth Engine")
