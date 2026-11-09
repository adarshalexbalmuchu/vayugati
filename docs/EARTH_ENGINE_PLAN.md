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
| 4 | Fires and burn scars | MODIS burned area (MCD64A1) by year; MODIS thermal anomalies | a burn-scar picture by year; detections near Jharia shown as detections | Dry-season peak (Feb to Apr); Jharia coalfield shows persistent heat. Cut if it only shows the same agricultural burning everywhere |
| 5 | Flood extent | Global Flood Database (Dartmouth), maximum extent of the mapped events 2000 to 2018, 250 m | one layer: "mapped as flooded in at least one event" | Cut if Jharkhand has too few events to be meaningful (it is a hilly state); licence checked first |
| 6 | Satellite NO2 and SO2 | Sentinel-5P TROPOMI, yearly average 2019 to 2025 | two regional pictures, shown as a coarse (about 5 km) satellite estimate | Hot spots must sit on the coalfields, steel and power plants (GEM); SO2 is noisy: cut it if it does not |
| 7 | Rain and dry spells | CHIRPS rainfall, monsoon by year | one picture per year at about 5 km | Matches the IMD district rainfall tables where we hold them; otherwise cut |
| 8 | Buildings near a site | Google Open Buildings | only if the footprints near mines can be saved in under about 30 MB | Size gate. If it fails, it is left out (the national building layers are huge) |

Cut for good (they would need calculated figures or are too coarse to mean anything here): land surface temperature, GRACE groundwater, Dynamic World land cover change.

## What each item changes in the repo

- an Earth Engine script in `ingest/scripts/jharkhand/` (one per item);
- picture files and a manifest or a layer file in `web/public/city-packs/jharkhand/`;
- for the "pictures by year" topics: nothing but a manifest and a legend; for single layers (6 to 8): the usual registry files (`contextLayers.ts`, `layerStack.ts`, `ids.ts`, `pack.ts`, `layers.ts`, `popups.ts`, the assistant guidance, `docs/JHARKHAND_CITY_PACK.md`);
- `web/scripts/map-smoke.mjs` checks, and `docs/JHARKHAND_DATA_ROADMAP.md` for sources and licences.

## Watching the quota

The Landsat set is the heaviest job (about 15 requests per year, six years). The items after it are light (one picture or a few per year). After items 1 to 3, look at the quota page of the Cloud project (Earth Engine, Quotas) before starting 4 to 8.
