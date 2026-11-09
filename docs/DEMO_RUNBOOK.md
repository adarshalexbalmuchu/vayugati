# Demo runbook: the screen recording and the live showcase (10 Nov 2026)

Rehearsed on the dev server (keyless basemap) on 10 Nov 2026: every step below worked and was looked at. Use the live address or `localhost:5173`. About 35 seconds of screen for the video; two and a half minutes for a live demo.

## Before you record (5 minutes)

1. Open the map once and run each step below once, so the big pictures and the 10 MB flow data are cached (the site caches `city-packs` for a day).
2. Fold the layers card (the arrow at its top) so only the map and the right-hand panel show. Close anything left open (the × on the card).
3. Browser at a normal window size (a laptop width, 1300 px or more: the right-hand column is for wide screens only). Zoom 100%. Hide the bookmarks bar.
4. If the assistant is live: ask it once beforehand (in production it allows 20 questions per visitor per hour and 100 per hour for the whole site).

## The path (flood-intelligence story)

| # | Say | Do | You should see |
|---|-----|----|----------------|
| 1 | "Ask in plain words." | Press **Ask the map**, type *Where does the water from Bokaro go?*, Send | The map flies to Bokaro, a blue line follows the water downstream, the **Details** tab fills with "Surface flow from this point" and the sources |
| 2 | "Compare any year." | Layers card, **Change over time**, tick **Surface water: before and after**. Press **Chandil dam (1992)** | A dividing line: 1990 on the left (no reservoir), 2021 on the right (the reservoir); drag the line across. Pan it a little so the dam's name is clear of the handle |
| 3 | "Where it has flooded." | Close the card (×). Layers card, **Hazards**, tick **Flood extent**. Choose **Whole state** then fly to Sahibganj (the Ganga, north-east) | Dark blue along the Ganga: flooded in many mapped events (2000 to 2018) |
| 4 | "See it in 3D." | Choose a district (for example West Singhbhum), press **3D**, tick **Satellite imagery**, set **Heights** to about x3 to x5 | The map tilts where you are and the terrain stands up; turn on iron ore mines and they appear as columns |
| 5 | "Every layer has its source." | Point at the strip along the bottom of the screen | The sources, named |

## If something goes wrong

- The assistant says it is at capacity or fails: Follow water has no button (only the assistant starts it), so begin with step 2 instead and play a recording of step 1 made earlier. Keep that backup recording.
- A big picture is slow: wait for it; do not move the map while it loads.
- Basemap looks plain (no MapTiler key): the map still works; the credits strip says what is in use.

## Do not show or say

Flood forecasts, river-gauge readings, anything for Delhi's Yamuna, hyperlocal air readings, Hindi, phone layout, or the citizen screens: none is built or checked. Say "next".
