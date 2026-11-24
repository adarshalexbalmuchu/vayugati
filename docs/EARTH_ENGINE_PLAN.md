# Earth Engine plan (10 Nov 2026)

What we take from Google Earth Engine, in what order, and how we decide each piece is worth keeping.

## How we use it

- **Earth Engine is a workshop, not a server.** We run scripts on this machine (`PYTHONPATH=.ee-tools ingest/.venv/bin/python ingest/scripts/jharkhand/<script>.py`), save the results as static files in `web/public/city-packs/jharkhand/`, and the site serves those files itself. Visitors never touch Earth Engine, so its quota and its non-commercial terms never reach the site.
- Project `auto-poster-503714`, non-commercial, Community tier (150 EECU-hours a month; past it the project drops to restricted mode, it is not cut off). The project ID is not a secret; nothing in the repo holds a token (the login is saved by `earthengine authenticate` outside the repo).
- The Python package lives in `.ee-tools/` (git-ignored, installed with `pip --target`).
- Two jobs at a time at most (more are queued or refused on the free tier).
- Memory: a picture is cut into pieces (a 3 x 3 grid for the state at 100 m) because one big request fails with "User memory limit exceeded". Never pick scenes by cloud cover to save memory: it favours one satellite track and leaves black holes (this happened, 9 Nov).

## The rules every item has to pass (go / no-go)

1. **Useful** to someone who has to act on or explain the place (a district officer, a journalist, a citizen), not only pretty.
2. **Published data**: a dataset with a paper or an agency behind it. We do not invent indicators.
3. **Checked against something we already trust** before it is shown (the Dams register, the GEM trackers, the mines layer, Census towns). If it does not agree, it is cut.
4. **Wording**: plain tone, the source named, "about" or "estimate" where it is one, no figures we calculate ourselves, sources credited on screen. Simulated or modelled things are said to be.
5. **Licence** written down in `docs/JHARKHAND_DATA_ROADMAP.md`; re-check every one before a public or commercial launch (non-commercial licences are fine while the platform is free).
6. **Weight**: a layer that costs more than about 15 MB for a visitor to open, or more than about 60 MB in the repo, is split or cut.

7. **Prescribed choices only (10 Nov 2026).** No threshold, class cut-off, colour range or definition is ours. Each comes from the dataset's own documentation (its catalog page or user guide) or the standard definition, and is quoted in the script's docstring; where none is prescribed the product is shown as published, with no cut-off. Only the colours of a ramp are ours, and the docstring says so. Before any before/after or time series, the dataset's comparability notes are read and put in plain words on screen ("About this map"). Found and fixed on 10 Nov: night lights (our 0.3 nW cut-off and log scale; now the products as published, linear 0 to 60 nW as on the catalog page), built-up area (our 300 m2 cut-off; now none, catalog range 0 to 8,000 m2), tree cover loss (GFW says data before 2015 are not consistent with later years: the yearly bars and our own km2 totals were removed). Kept as ours, and said on screen: the Landsat colour stretch (0.02 to 0.28 with gamma 1.3; the catalog uses 0 to 0.3, no gamma). It is a display choice, the same for every year, that removes no data, so rebuilding for two hours of compute would change how the pictures look and not what is in them (owner agreed, 10 Nov 2026). Also ours: the 30% cloud cut in the 30 m close-ups (needed for Earth Engine's memory; stated in the script).

## One shared engine first

All the "before and after" items (satellite pictures, water, night lights, built-up area) are the same thing: a set of pictures by year, each cut into pieces, shown on two sides of a dividing line. They are built once as a **manifest-driven "pictures by year" engine** (`landsat.ts` generalised): a topic has a manifest (`<topic>.json`: years, pieces with corners and sizes, the file pattern, the legend, the credit) and the compare tab gets a **Topic** choice above the two year lists. A new topic is then an Earth Engine script plus a manifest, no new interface code.

## Order of work

| # | Item | Earth Engine data | Output | Check before it ships |
|---|------|-------------------|--------|------------------------|
| 0 | Landsat 2000 to 2025, every five years (done building 10 Nov) | Landsat 5/7/8/9 C2 L2, public domain | 9 state pieces at 100 m and 5 close-ups at 30 m per year | Pits and clearings line up with the mines layer; tests; docs |
| 1 | Pictures-by-year engine, and surface water by year | JRC Global Surface Water 1.4, yearly history (1984 to 2021) | transparent water pictures, years 2000, 2005, 2010, 2015, 2021 (latest is 2021) | The two dams on record (Chandil 1992, Panchkhero 2014) appear as before; early years have no-data gaps and the picker says so |
| 2 | Night lights | VIIRS annual night lights (EOG), 2012 to latest | coloured pictures, 2012, 2016, 2020, latest; the old DMSP series is not mixed in (different sensor) | Towns (Census), steel and power plants (GEM) are bright; no bright spots in forest |
| 3 | Built-up area | JRC Global Human Settlement Layer, built-up surface, observed epochs only (1990, 2000, 2010, 2020; the 2025 and 2030 epochs are projections and are left out) | transparent 100 m pictures | Census towns are covered; mines are not read as towns |
| 4 | Burn scars (done 10 Nov) and heat spots (cut) | MODIS burned area (MCD64A1) by year | a burn-scar picture by year, in the compare view (2005, 2010, 2015, 2020, 2025), the catalog's range 30 to 341 and palette | Passed: burned cells peak in March (8,314 of 14,000 over 2012 to 2023) and April (5,031), none in the monsoon. Heat spots (MODIS thermal anomalies) were cut: the MODIS fire guide prescribes a confidence choice (nominal and high for fewer false alarms) but no period, count threshold or colour range, so a "persistent heat" map would be all our own choices (the Jharia box does hold about 61% of the state's heat detections of 2019 to 2023, which is why it was tempting) |
| 5 | Flood extent (done 10 Nov) | Global Flood Database (Tellman et al. 2021), events 2000 to 2018, 250 m | one layer, the catalog's "summed flood plain" (events added up, range 0 to 10, its palette), permanent water masked | Passed for the Ganga at Sahibganj and a few valleys (CC BY-NC 4.0). Found: the dataset's own `jrc_perm_water` mask misses most big reservoirs (Chandil: 17 of about 340 water cells), so JRC's definition of permanent water (seasonality 12) is masked too; shores of reservoirs that fill in the monsoon still show (Maithon, Panchet, Tilaiya), which the on-screen note says |
| 6 | Satellite NO2 (done 10 Nov); SO2 (cut) | Sentinel-5P TROPOMI offline level 3, yearly mean of 2019 to 2025 | NO2 in the compare-two-years view, about 5 km, the catalog's range 0 to 0.0002 mol/m2 and palette, only outliers below -0.001 dropped (the catalog's advice) | NO2 passed (2023, umol/m2: Jamshedpur steel 124, Jharia-Dhanbad 84, Bokaro and Chandrapura 81, Hazaribagh coal 49, Ranchi 43, Saranda forest 42, Gumla 31). SO2 failed: as high over the clean Saranda forest (262) as over the Jharia coalfield (259), so it was cut |
| 7 | Rain (done 10 Nov) | CHIRPS rainfall, June to September (IMD's monsoon) total for 1985, 1990, ..., 2025 | compare-two-years view at about 5.5 km, the catalog's range for daily rain (1 to 17 mm a day) times 122 days | Passed against the published normal, not the district tables (we hold none): the 1981 to 2020 state average is 1,085 mm against IMD's 1,022.9 mm (1971 to 2020, reported by news citing IMD) and 1,054.7 mm (1961 to 2010), within 3 to 6% on different periods; wettest 1987, driest 1992. District tables from IMD Ranchi would be the primary check |
| 8 | Buildings near a site (cut) | Google Open Buildings | - | Cut without building it: it repeats the built-up layer (GHSL) for the question "how close are homes to a site", it is model-derived, and footprint files for a whole state are far over the size gate |

Cut for good (they would need calculated figures or are too coarse to mean anything here): land surface temperature, GRACE groundwater, Dynamic World land cover change.

## What each item changes in the repo

- an Earth Engine script in `ingest/scripts/jharkhand/` (one per item);
- picture files and a manifest or a layer file in `web/public/city-packs/jharkhand/`;
- for the "pictures by year" topics: nothing but a manifest and a legend; for single layers (6 to 8): the usual registry files (`contextLayers.ts`, `layerStack.ts`, `ids.ts`, `pack.ts`, `layers.ts`, `popups.ts`, the assistant guidance, `docs/JHARKHAND_CITY_PACK.md`);
- `web/scripts/map-smoke.mjs` checks, and `docs/JHARKHAND_DATA_ROADMAP.md` for sources and licences.

## Status (10 Nov 2026)

Items 0 to 8 are finished: built and tested for 0 to 3, 4 (burn scars), 5, 6 (NO2) and 7; cut after a check for SO2, heat spots and buildings. Quota checked by the owner on 10 Nov 2026 (Cloud console, Earth Engine, Quotas): 53,346 of the 540,000 non-commercial EECU-seconds of the month used (9.88%, about 15 of 150 EECU-hours) after everything above, the six Landsat years included. About 90% is left, so a rebuild of the Landsat pictures with the catalog stretch would be affordable if it were ever wanted.

## Watching the quota

The Landsat set is the heaviest job (about 15 requests per year, six years). The items after it are light (one picture or a few per year). After items 1 to 3, look at the quota page of the Cloud project (Earth Engine, Quotas) before starting 4 to 8.


## Sentinel-2 pictures for the "Air today" slab (24 Nov 2026, development preview only)

- **What:** a sharper ground picture for the 3D district slab (`web/src/pages/AirScenePage.tsx`, dev server only): `ingest/scripts/jharkhand/ee_sentinel2.py`. True colour from Copernicus Sentinel-2 Level-2A (`COPERNICUS/S2_SR_HARMONIZED`, 10 m), the median of the 2025 dry season (1 Nov 2024 to 31 Mar 2025), clouds, cloud shadow and cirrus removed per pixel with the product's own scene classification (SCL 3, 8, 9, 10). Same colour stretch as the Landsat pictures (0.02 to 0.28, gamma 1.3: our display choice, said on screen). Scenes are never picked by cloud cover.
- **Two detail levels:** Dhanbad, Bokaro, Ramgarh, Hazaribagh and Giridih at about 14 m a pixel (a 2 x 2 grid of pieces); the other 19 districts at about 20 to 25 m (one piece, cut in four, and again in four, when Earth Engine reports "User memory limit exceeded": the script does this itself).
- **Licence:** Copernicus Sentinel data is free and open (ESA); the credit "Contains modified Copernicus Sentinel data (2024-25)" is on the page. Re-check before a public launch, like every item here.
- **Weight:** about 40 MB of pictures and 60 MB of terrain (`air_scene_districts.py`, FABDEM, CC BY-NC-SA 4.0). Both are far over the repo gate, so `web/public/air-scene/districts/` and `sentinel2/` are git-ignored and rebuilt by the scripts. A public launch needs them in storage (for example Supabase storage or a bucket), not in git.
- **Not yet checked against anything:** the sharp pictures are a display layer (no number comes from them). Before they are shown publicly, compare the pits and clearings with the mines layer, as for Landsat.
