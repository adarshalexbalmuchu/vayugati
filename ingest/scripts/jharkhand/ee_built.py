"""Built-up area of Jharkhand in 1990, 2000, 2010 and 2020, one picture per year, for the "compare two years" view of towns and settlements.

Run:  PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/ee_built.py [year ...]   (no argument builds all; `--force` rebuilds files that exist)

Source: Global Human Settlement Layer GHS-BUILT-S R2023A (European Commission Joint Research Centre; Pesaresi et al. 2023), the built-up surface in square metres in
each 100 m cell, made from Landsat and Sentinel-2 pictures, read through Google Earth Engine (non-commercial project). The layer has an epoch every five years from
1975 to 2030, interpolated or extrapolated by JRC; the epochs up to 2020 are used and 2025 and 2030 (extrapolations) are left out. Licences are deferred for the MVP (JRC data is CC BY 4.0;
re-check before a public launch).

What it shows: where buildings and other built surface were seen, darker where more of a 100 m cell is built. NO threshold of ours is applied: every cell with any built surface is
drawn, and the colour scale is the catalog's own display range, 0 to 8,000 square metres of a 10,000 m2 cell (only the colours of the ramp are ours). JRC fills in the years
between and beyond the satellite pictures it was made from by interpolation and extrapolation (the catalog says so), so a year is not a separate observation; the later
extrapolated epochs (2025, 2030) are left out. It is a satellite estimate: roads, large roofs and mines can be read as built-up and small villages under trees can be missed,
more in the early years. No area figure is made from the picture.
Output: web/public/city-packs/jharkhand/built/<piece>_<year>.png and built.json.
"""
from __future__ import annotations

import ee_pieces as P

ee = P.ee
YEARS = [1990, 2000, 2010, 2020]
PALETTE = ["E3CFAE", "C8895A", "9C4A2B", "4F1F12"]
NOTES = {1990: "JRC builds each year from several satellite pictures and fills the gaps between them by interpolation, so 1990 is not a single observation."}


def picture(year: int):
    img = ee.Image(f"JRC/GHSL/P2023A/GHS_BUILT_S/{year}").select("built_surface")
    return img.visualize(min=0, max=8000, palette=PALETTE).updateMask(img.gt(0))


if __name__ == "__main__":
    P.build("built", YEARS, picture, 150 if P.SLUG == "odisha" else 100, "JRC Global Human Settlement Layer GHS-BUILT-S R2023A (European Commission JRC; Pesaresi et al. 2023), observed epochs only, via Google Earth Engine", NOTES)
