"""Flood extent of Jharkhand, 2000 to 2018, as one picture: in how many of the mapped flood events each 250 m place was under flood water.

Run:  PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/ee_flood.py   (`--force` rebuilds files that exist)

Source: Global Flood Database v1 (Tellman, Sullivan, Kuhn, Kettner, Doyle, Brakenridge, Erickson and Slayback, "Satellites observe increasing proportion of population exposed
to floods", Nature 596, 2021; Cloud to Street / Dartmouth Flood Observatory), MODIS-based maps of 913 flood events worldwide from 17 Feb 2000 to 10 Dec 2018, 250 m,
read through Google Earth Engine (non-commercial project). Licence: Creative Commons Attribution-NonCommercial 4.0 (fine while the platform is free; re-check before a
public or commercial launch).

Choices, all the dataset's own: the `flooded` band is the maximum extent of flood water during an event; the Earth Engine catalog says it includes permanent water, which
"can be masked out to isolate flood water" with the band `jrc_perm_water` (JRC Global Surface Water), so that is done. That mask alone leaves most of the big reservoirs in (checked 10 Nov 2026: at Chandil, built 1992, it flags 17 of about 340 water cells), so JRC's own definition of
permanent water, `seasonality` = 12 (water present in all twelve months, JRC Global Surface Water v1.4), is masked as well. The picture is the catalog's own "summed flood plain"
view: the number of events (flooded = 1) added up, drawn with the catalog's range 0 to 10 and its palette (c3effe, 1341e8, 051cb0, 001133); a place in more than 10 events is
drawn as 10. No threshold of ours. 92 of the 913 events touch Jharkhand; inside the state about 1,285 km2 was flooded at least once, mostly the Ganga at Sahibganj.
Even so, shores of reservoirs that fill in the monsoon can show as repeated flooding (Maithon, Panchet, Tilaiya), because the product maps all water above its reference water; the note
on screen says so. What it does not show: floods that were not mapped (small, short, under cloud), and floods since 2018. MODIS at 250 m cannot see small streams or narrow flooded valleys.
Output: web/public/city-packs/jharkhand/floodextent/<piece>_2018.png and floodextent.json (one picture, named by its last year).
"""
from __future__ import annotations

import ee_pieces as P

ee = P.ee
PALETTE = ["c3effe", "1341e8", "051cb0", "001133"]


def picture(_year: int):
    col = ee.ImageCollection("GLOBAL_FLOOD_DB/MODIS_EVENTS/V1")
    permanent = ee.Image("JRC/GSW1_4/GlobalSurfaceWater").select("seasonality").eq(12)  # JRC: water present in all 12 months

    def one_event(i):
        i = ee.Image(i)
        f = i.select("flooded")
        f = f.where(i.select("jrc_perm_water").eq(1), 0)
        return f.where(permanent.reproject(f.projection()), 0).unmask(0)

    one = col.map(one_event)
    total = one.sum()
    return total.visualize(min=0, max=10, palette=PALETTE).updateMask(total.gt(0))


if __name__ == "__main__":
    P.build("floodextent", [2018], picture, 250, "Global Flood Database v1 (Tellman et al., Nature 2021; Cloud to Street and Dartmouth Flood Observatory), 913 MODIS flood events 2000 to 2018, 250 m, permanent water masked, via Google Earth Engine",
            {2018: "Floods mapped 2000 to 2018: the darker, the more events."}, {2018: "2000–18"})
