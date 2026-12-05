# Phone friction audit (4 Dec 2026)

Six auditors (agents A to F) drove the live code on an emulated phone (390x844, 360x640, landscape 844x390) on a keyless dev server, with real touch events, and one outside review (ChatGPT, cut off by its usage limit) was added.
Nothing was changed in the app. **Findings are the auditors' claims**: where two or more agree they are marked **confirmed by N**; the rest are single-source. Kind: M measured, S seen, J judged.
Full per-agent reports and about 480 screenshots: `/private/tmp/claude-501/-Users-alex-vayugati/f8b02546-8562-4021-b21f-230b5fdb5e1c/scratchpad/mobile_audit/` (A_first_visit, B_layers, C_districts, D_assistant, E_3d, F_sweep).
Effort: S under an hour, M a few hours, L a day or more. Fix wording respects the owner's rules (no pills or icon tiles, plain words, no new figures, no air readings).

## Status (4 Dec 2026, first batch, committed on air-scene, not pushed)
Done and checked (tsc, 887 unit tests, lint, build, the phone smoke test, and an emulated phone run on `/command`):
- 1 (and part of 4, 6, 16, 20): when the phone panel opens, closes or changes height, the map is fitted again into the space above it (`settleUnderSheet` in ViewControl.ts). A view zoomed in by the visitor is only moved, not reset. Checked: Layers open shows the whole state above the panel.
- 2: after an answer that changes the map the chat steps from full to half height (`revealMap`), and "take me to" flights are framed above the panel.
- 6 (part): a new answer is read from its top; reopening Ask scrolls to the end.
- 7: Back closes the time-lapse / before-after first, and counts as "something open".
- 10: logo named "Vayu Gati home page"; installed icon opens `/command`; page description and share tags (WhatsApp) now describe the map, using the 10 Nov one-sentence description.
- 14: the water question is the first suggestion chip.
- 15: one first-visit line on the phone map ("Tap a town or a district on the map, or use the buttons below."), 15 s or until the first touch, then never again.
- 18: the 3D screen with no district now lists the 24 districts to pick from.
- 22: a phone held sideways no longer counts as desktop in the assistant (cards no longer vanish).
- 23: a failed question keeps the typed text; "Start again" in the chat; placeholder text darker (contrast).
- 23 (part): a tap on the panel's handle can no longer start a water trace on the map under it.
- 24: not done (Hindi Ask panel).
- 27: the four district tabs are equal quarters, 44 px tall.
- 28 (part): the `/evidence` table wraps on phones.
- 26 (part): sources strip text is 12 px on phones.
- G1: "Live air monitors" renamed "Continuous air monitors (CPCB list)" (Hindi too).
Still open from the suggested first batch: 3 (blank sheet after fold-away / tap-the-map), 28 (home page clip at 360 px, canal rows), 27 (header and footer link sizes), legend text and closing, hint for Follow water in Layers.

## Status, second batch (4 Dec 2026, committed on air-scene, not pushed)
Done and checked (tsc, 887 unit tests, lint, build, phone smoke test, emulated phone runs):
- 12: the Layers page has a search box (name, note, group, key); matching groups open, others hide; clearing restores the list.
- 13: the Area page has "Find a town or district" (towns from the map's own list, districts with the usual other spellings: Palamau, Koderma, Seraikela, West/East Singhbhum, Sahebganj…).
- 14: Follow water is offered in Layers on phones ("Follow water (then tap the map)"); the panel steps to peek so the map can be tapped, and back to half to show the answer.
- 5: Compare uses one drop-down for the figure (no pills), and opens at full height so the ranking shows at once.
- 17: the before/after view lists what it switched off ("They come back when you close it").
- 19: 3D "More" is now "Options"; touch wording for gestures; a one-time 3D hint on phones ("Drag to move, pinch to zoom, two fingers up or down to tilt").
- 21 (part): the land-cover picture (about 1 MB) is fetched when that layer is first switched on, not at start-up.
- 26: legend and key text 11-12 px on phones; the legend closes on a map tap and on Back.
- 27: phone nav links on the public pages and "Back to top" are 44 px tall.
- 28 (part): long fact rows (canals) wrap; canal names no longer show the "_" from the data.
- 29: a "Save or print this page" link near the top of the district page jumps to the export buttons.
Not done: 3 (blank sheet cases, only partly addressed through the water-tap flow), 4 (district sheet height), 12 (plain layer names), 24 (Hindi Ask panel, needs a Hindi reader), 25 (water card length), 28 (home page clip at 360 px), 30 (card jargon), 21 (3D towns file 6.27 MB), 20 (3D name pile-up), the home page hero and footer wording about air, and the owner calls (pills and tinted tiles; the "Estimate by Vayu Gati" row).

## Status, third batch (4 Dec 2026)
- Plan monitors is switched off (code kept): owner, 4 Dec 2026, not useful for the public for now. Back on with `VITE_PLAN_MONITORS_ON=true` (`web/src/lib/planMonitors.ts`).
- Footer: the paragraph about air-quality information was removed; it reads "From information to action."
- 3: folding the time-lapse / before-after card now brings the panel down to peek (and back to half when opened); the water "tap the map" prompt leaves the map free.
- 4: the half-height panel is 58% of the screen (was 52%), so a district's name, tabs and first chart show.
- 12: layer names spell out the source (Central Ground Water Board, EU Joint Research Centre, NASA satellite, European Space Agency…); the acronym stays in each layer's note and in search. The Hindi names and the assistant's layer list follow.
- 24: the assistant's own words (title, intro, suggestions, placeholder, Start again, Thinking) follow the language choice. The Hindi is mine and a Hindi reader should check it (`web/src/lib/i18n/hi.ts`, the "assistant's panel" block). Replies and cards stay in English.
- 25: the water card's method note is behind "How this is worked out, and what it leaves out".
- 28: the home page no longer widens past 360 px (grid children could not shrink; one chart legend line now wraps).
- 30: dam owners that are office codes (such as CEDEOWRDJH) are shown as "Jharkhand Water Resources Department (office code ...)"; "Capacity factor" reads "Share of capacity used in a year".
- 20: town names in the 3D view that would sit on a bigger town's name on screen are left out.
- 21: not changed. The 6 MB towns file was measured on the unzipped dev server; the live host sends it compressed (about 0.8 MB by the auditor's estimate; not measured on the live site).
Still open: the owner calls (pills and tinted tiles; the "Estimate by Vayu Gati" row), a real-phone test, the home page's air-monitor story (hero and sections), a few cards' wording.

## Status, fourth batch (4 Dec 2026, after an outside re-check of the live site; committed on air-scene)
Done, tested on an emulated phone unless said otherwise:
- Drawing: the phone hint wraps under the 2D/3D switch and has a Cancel button; leaving Area (x, Back, another button) ends the tool.
- Back closes the tree cover loss time-lapse.
- 3D: Options and Legend are exclusive; in Options the zoom, Top, Reset and hills controls come first and the card is capped at 40% of the screen (checked in landscape).
- Compare: a district opened from the ranking opens at the matching part (forest: Land, ground water: Water, monitors: Air) with "Back to the comparison" returning to the same figure and order.
- Assistant: replies in the language written (Hindi in Devanagari; checked with the two Hindi evaluation questions); the action lines follow the Hindi choice (not seen in the browser).
- Sources: tapping the strip opens the whole list as a card with Close.
- Layer search matches layer names and a list of other words, not the descriptions.
- Logo, Hindi and 2D/3D buttons are 44 px tall on phones. "Words" tab renamed "Websites".
Still open: selected place and active layer names kept visible inside tools; time tools versus the Compare button; restoring the original card after "Near this site" or Learn more; district-only loading of 3D roads and places (not measured); units and technical wording.

## Status, fifth batch (5 Dec 2026): design changes from an outside design review
- Header on phones names the area and the layers on (newest first, with years); a tap opens Layers.
- Layers page: search, then "On the map" (each with Key and Off), then "All layers"; no box inside the panel; subject first, source under it.
- A layer's key opens the panel to full height and scrolls to it.
- "Compare" button reads "Compare districts"; the "Change over time" group is "Compare years".
- Ask shows three examples (about the open district when there is one) as plain rows, with "More examples".
- The sources list opens over a dimmed backdrop; the strip no longer grows behind it.
Not done from that review: reordering the district and feature pages (identity, information, detail, sources), breaking long dam and layer text into "what it shows / how to read / limits / source", compact panels for short results and 3D settings, keeping the composition when moving between comparing districts and years.

## Status, sixth batch (5 Dec 2026): layer choices kept through comparisons
- A comparison of years, or of satellite pictures in the tree-loss view, still puts other layers away, and restores them when it closes. Order and opacity are untouched.
- Choices made during the comparison now stand: switching a layer on or off, "All off", "Defaults", or "Leave off" on a put-away layer are not undone (assistant requests too).
- What is put away is listed on the Layers page (with "Leave off"), counted in the phone header, noted on the comparison card and marked "put away" beside its tick.
- Mines that the tree-loss view switched on by itself are switched off again when it closes, unless the visitor chose about them.
- Comparing districts changes no layer.
The wording is now "Temporarily hidden during comparison". The assistant case was checked afterwards with one live question during a year comparison
("turn off the coal mines and turn on the railways"): both held after the comparison closed. Tested on an emulated phone; the map smoke test passes (its legend check now allows the count on the button, added 4 Dec).

## Status, seventh and eighth batches (5 Dec 2026)
- Panel sizing (8d861a5): at half height a short page takes only what it needs; Compare districts opens at half with the shading in view; 3D water and wind cards are capped on phones (checked in code only).
- Long text: a layer's card reads key, What it shows, Limits, Source and Date, Opacity, then How to read it, for the layers whose sections were assigned by hand
  (tested wells, satellite nitrogen dioxide, rainfall, air monitors, water monitoring sites, ground water; `web/src/lib/noteParts.ts`). Every other layer keeps its note whole under "About this layer".
  No sentence is sorted by guesswork (an earlier version sorted by words such as "not" and was dropped before release). One semicolon in the nitrogen dioxide note became a full stop.
  Dam uses read as a list ("Used for").
Not done: reordering the district and feature pages; the long river and dam stories.

## Known flaky check (to track)
`npm run test:map`, "clicking a village opens its popup with land use and water sources": failed once on 5 Dec 2026 and passed on the next run with all 96. Cause not looked into.

## Follow-ups, 5 Dec 2026
- "0.0 km, then it leaves Jharkhand": the tap that produced it was just outside the state; the trace then started on a stream outside. A point outside Jharkhand is now refused in words, a tap inside is never moved to a stream across the edge, and a trace that leaves at once says so instead of printing a zero.
- "Tap" instead of "Click" on phones: the 3D water card, the "moved to the stream" line and the layer cards (the notes themselves are unchanged).

## Phone header, 5 Dec 2026 (local)
The header names only the place ("Whole Jharkhand" or the district); tapping it opens Area. The Layers button carries the count ("Layers · 3"). Layer names, years and temporarily hidden layers stay in the Layers panel. Checked at 360 and 390 px in English and Hindi, all 24 districts: no wrapping, clipping or sideways scroll; the header is 48 px as before.

## Water in 3D: checked, not changed
The outside-state fix is for the flat map's tracing only. The 3D view traces separately: it prints no path length, so no "0.0 km", but it can move a tap to a stream outside the open area (in a sample 200 m inside Dhanbad's edge, 77 of 249 at a 3-cell reach and 136 of 249 at 13). Some of these are rivers that themselves form the district boundary.

## Open from the 5 Dec design review
Opening a key scrolls the Layers title and search away; search results sit below unrelated active layers; "rain" also matches the group "Imagery and terrain"; the colour key is tall; the rainfall note lists every year.

## Visual pass at 360x740, 390x844 and 740x360, 5 Dec 2026: first two fixed (local)
- Layers and Area: title and Close fixed while the page scrolls.
- 3D Options sideways: a full-height column at the right with Close; the district panel waits and returns.
- The 3D "tap" wording now follows the phone layout too (it showed "Click" where only the window size was phone-like).
Still open: district panels have much before the information; layer search leaves the active layers above the results (and the earlier search points); Ask opens nearly full height when empty; the 3D water text is dense; some secondary actions stay English in Hindi.

## 5 Dec, later: landscape tap area, search results first, shorter district header (local)
- Sideways, the header is 44 px so the place button has a 44 px tap area (the box drawn is 36 px).
- Searching Layers: matches come under the box (about 97 px, was 270); "rain" finds only the rainfall layer.
- District page on a phone: smaller header, "Save" beside the close button instead of its own line. The first figure sits about 199 px below the panel top upright (was 273) and 170 sideways (was 244).
Still open: Ask opens nearly full height when empty; the 3D water text is dense; some secondary actions stay English in Hindi.

## 5 Dec, later still: empty chat, 3D water text, two checks (local)
- Checked: on the district page the first figures and their labels are visible at 390x844, 360x640 and 740x360 in English and Hindi for six districts with long and short names; Save keeps clear of the name (17 px or more) and now 8 px from Close. The Hindi search line fits on one line.
- Ask opens at half height with the three examples first; tapping the box, coming back to a conversation, or an answer made to be read gives it the full height; an answer that changes the map keeps it at half.
- 3D water on a phone: larger instruction; method and limitations behind "How this works, and what it leaves out".
- At the lowest panel height a district shows only its name (tabs and a heading were cut in half under it).
Still open: secondary actions in English in Hindi (3D water and Save among them); in landscape only two of the three examples show without scrolling.

## 5 Dec, night: Hindi actions and the lowest panel height (local)
- Remaining English actions translated; what stays English on the screens scanned is source names, place, dam and block names, and published figures' text. The Hindi needs a Hindi reader.
- At the lowest height a district shows its name with "Show details" (in Save's place); the handle still works. The panel now re-measures after a height change, so it opens properly from there.
- To check on a real phone before publishing: the keyboard over Ask (input and Send reachable, no jump).

## 5 Dec, night: Legend clear of the 3D water and wind cards (local)
While a water or wind card is up on a phone, the Legend button stands at the right of the "Back to map" row and opens downward inside the view; the card stops above the sources line and scrolls inside. Checked at 390x844, 360x640 and 740x360 with the district panel expanded. At 360x640 the card then has only about 66 px: lowering the district panel gives it room.

## 5 Dec, night: district panel folds for 3D Water and Wind (local)
Opening Water or Wind in 3D folds the district panel to its name and "Show details"; the earlier height comes back on closing, unless the visitor set the height meanwhile. Switching between the two keeps it folded. A sideways phone has a side panel, which stays as it was. Found on the way and fixed (older bug): the 3D picture could vanish after the view was resized until it was touched. Emulator checks at 390x844, 360x640 and 740x360.
Open: at 360x640 the water card covers most of the district, including much of a traced path.

## 5 Dec: fixes after the owner's second localhost review (local)
Done: with Water and Wind both on, one 3D card at a time with a switch; phone tree-loss panel puts the two views, year and Play first, with places, mines and speed under "Places and options"; picture comparison no longer repeats its years; year comparisons keep years, colours, one hand-picked caution and the source in view, the rest under "How to read this"; Land tab opens tall enough for its first chart; river pages show districts, sub-basin and dam names before quotations (headings still name the website the words come from); long dam, canal and record values under their labels; layer search finds "Follow water"; a turned phone is framed again correctly. Found and fixed on the way (older bugs): year comparisons pushed the state off screen; districts shaded by the assistant were framed under the panel.
Not reproduced in the emulator: Ask returning to the first map after a question (asked on 390x844 against the live server: the answer showed, no reload); the flat-map water trace staying on loading (it completed once the 10 MB flow data had arrived).
Open: at 360x640 a 3D water card still covers much of the district; river headings were not renamed to "What local sources say".

## 5 Dec, afternoon: 3D ground under the cards; the Ask reset (local)
3D on a phone: with a water or wind card up the picture is placed in the free part of the view (below or beside the card), shrunk to fit when the view is still at its opening pose; the camera itself is not moved. "Hide card" / "Show water card" keeps the tool on. Shorter instruction and answer; colours, method and the slab-sides note behind a tap; sideways the card is narrower. Checked in an emulator at 360x640, 390x844, 740x360 and 844x390; Dhanbad with a trace, and the instruction for Sahibganj, Pashchimi Singhbhum and Palamu.
Ask reset after Send (reported twice by the outside review on localhost:5199, 390x844): NOT reproduced and no cause found. Ten runs on the dev server and a keyless production preview (at once after load, after a 3D visit, after a reload, on a second visit; Send pressed with real pointer events and typed keys) kept the conversation, with no new page, no Back event and the form handled by the page; mouse, touch and Enter also worked. The dev server's log shows no reload started by Vite around the report. An uncommitted dev-only recorder (web/src/devAskRecorder.ts, imported in main.tsx) now writes page loads, taps and the panel's state to that log; remove it once the cause is known.

## 5 Dec, 15:33 IST: the Ask reset, recorded (local)
The review repeated it on the dev server (390x844, Send at 15:33:25). The recorder shows Send pressed and the form handled by the page, then within the same second a NEW page (navigation type "reload"). Not a form navigation, not a remount, not the panel alone. No Vite reload event or server line, and no beforeunload or pagehide, although a reload 8 s earlier in the same tab recorded both. In a test, a script reload and a browser reload 60 ms after Send both recorded the unload events; only a tab crash followed by a reload gave the reported pattern. So the browser appears to have replaced the page without unloading it; what made it do so is not known (no crash report in ~/Library/Logs/DiagnosticReports; 15 submissions with the real GPU on the dev server did not crash). In the same browser the keyless preview could not reach the live assistant at all. The recorder now keeps its trail in the tab and reports how the previous page ended, who asked for a reload, and whether the assistant request was answered.
Successful answer verified in a production preview on port 4199 against the assistant server run on this computer (port 8000, DELHI_ENABLED off): answer kept after 20 s, the five shaded districts' labels above the panel (3 Chatra is partly covered by 4 Hazaribagh).

## 5 Dec: published (f49b5a2) and checked live; follow-ups
Pushed to main by the owner's command; the live site served build f49b5a2. One phone check on the live site, with a plain stand-in served in place of the MapTiler basemap (so the map background visitors see was not checked): Ask at 390x844 answered, the conversation stayed and the five ranked labels were above the panel; 3D Water for Dhanbad at 390x844 and 360x640 traced a path, with Hide card.

Open, none of these done:
- The unexplained reset in the review browser on the development server.
- 3 Chatra is partly covered by 4 Hazaribagh in the forest ranking.
- The keyboard over Ask on a real phone.
- Hindi review by a fluent reader.

## 5 Dec, later: answers lost and a blank map when the background map fails (fixed)
Found in the live check, older than that release: with the map style not loaded, an answer that shaded districts was lost without a word. Reproduced on a dev server with a made-up MapTiler key and made-up answers, with the style blocked and with it late. The app switched to a free map only when MapTiler refused the key; unreachable, the map stayed blank.
Fixed: the assistant keeps its answer when a map change fails; district shading waits for the map; a style that fails or takes over 12 s is replaced by the OpenFreeMap street map, then by the grey style written into the app. (MapLibre holds a style swap back until the current style has loaded when a transform is set, so the failed style is dropped first.) Checked at 390x844 with MapTiler blocked, every map host blocked, and the style 8 s late.

## 5 Dec, evening: key recovery and district names (local)
A MapTiler refusal (401/403) on the street tiles mid-visit now forgets the saved key, so a reload tries the backup, then the free map; nothing switches during the visit (picture tiles report no status and are not covered). District names from an answer step aside: no overlap in any five-name ranking tried at 390x844 and 360x640; one pair still touches in one ten-name ranking at 360. Owner decided to drop the real-phone keyboard check and the Hindi review from the list; neither was done.

## What works well (do not break)
Bottom bar (four equal 52 px buttons); 44 px layer rows and chips; Back closes one panel at a time in most places and never traps; every control has a name; no sideways page scroll at 390; text contrast in all map panels passes;
reduced motion respected; district and dot taps re-fit the map above the sheet; "Near this site"; clean saved map picture with key and sources; finger-drawn circle/box/shape; Indian digit grouping; assistant chips, honest refusals,
typo and Hindi understanding, replies that list what changed; layers inside a district stay inside it.

## A. The map is hidden under the sheet (the biggest single theme; confirmed by 5)
| # | Problem | Source | Effort |
|---|---|---|---|
| 1 | Opening Layers, Area, a town card, the time-lapse, or a chat answer leaves Jharkhand half under the sheet (395-770 of 844 px); at 360x640 only the top third shows. Compare, a district and "Near this site" already re-fit correctly. Fix: one rule, fit the state into the strip above whatever panel is open, every time a panel opens or changes height. | A5, B1, F9, D-A6, E5 | M |
| 2 | After a water question or a layer-only command the chat stays full height and hides the map while saying "the answer is on the map". Fix: drop to half height after any answer that changes the map (district answers already do). | D-A1 | S |
| 3 | "Fold the panel away" leaves a blank white 346 px block. Closing Ask after "tap the map" leaves a 684 px white sheet. Fix: shrink to the title row. | B4, D-A2 | S |
| 4 | District page window is 346 px at 390x844 (about 130 px at 360x640) over a 3,500-5,900 px page; handle 28 px with no label. In 3D the sheet shrinks to a strip and its tabs sit under the bottom bar. Fix: open at full height or collapse the name on scroll; label the handle. | C3, F3 | S-M |
| 5 | Compare opens with 3 rows of chips; the ranking is below the fold (none visible at 360x640). Picking a district replaces the ranking and removes the shading. Fix: field choice on one line, open full height, keep ranking and shading. | C1, C2 | M |
| 6 | Most-forest answer: ranks 1 and 2 hidden under the sheet and the chat auto-scrolls to the end of the card. Fix: scroll to the start of the new answer. | D-A6 | S |

## B. Back and getting around
| # | Problem | Source | Effort |
|---|---|---|---|
| 7 | With the time-lapse open, Back first closes a hidden Layers sheet (nothing changes), the second Back leaves the site. Fix: own Back step. | F1 | S |
| 8 | Draw tools stay armed after closing the page (map drag stays off, hint still shown); results open at peek showing only a title. Tool hint is clipped by the 2D/3D switch (620 px text in a 336 px banner) and says "Esc"; a refused box vanishes after 3.5 s. | C7, C8, ChatGPT | S-M |
| 9 | One Back from Learn more or Near this site closes everything; after Near this site the map stays zoomed with no visible reset ("Whole state" lives in Area). Area pressed twice shows Layers. Fix: Back goes one step; a plain "Whole state" link on the map. | B7, B10, C4, F7 | S-M |
| 10 | The logo is named "Go to Overview", leaves the map for the home page, and is the only way to Platform, Evidence, About, Contact. Installed icon opens the long home page (manifest start_url "/", brown theme colour). Fix: rename "Vayu Gati home", start_url /command. | A9, A10, F8 | S |
| 11 | A persistent "where am I" line (selected place) and active-layer names before the full catalog were asked for by the outside review. | ChatGPT | M |

## C. Finding things
| # | Problem | Source | Effort |
|---|---|---|---|
| 12 | No layer search; 10 groups, 46 rows with codes (ESA, PMGSY, CGWB, JRC, GHSL, VIIRS, MODIS, CHIRPS, Sentinel-5P); a search for "forest" would span three groups; scroll resets on reopen. Fix: plain names first, a search field, one group open at a time. | B6 | M |
| 13 | No way to find a town. District page lists only the top 6; /geography search covers districts, rivers, dams only, is not linked, and "Palamau", "Seraikela", "West Singhbhum", "Koderma" give "Nothing by that name here." Fix: one search in Area for towns, districts, rivers, dams, mines, plants, with common spellings. | C5 | M |
| 14 | Follow water cannot be started from Layers on phones (its row is hidden); only the last assistant chip, below the fold at 360x640. Fix: put the water chip first. | D-A3, B | S |
| 15 | First screen of /command gives no orientation (no heading, white dots unexplained because Legend is closed). Fix: one plain line on first visit ("Tap a town or district, or use the buttons below") and the legend open once. | A1 | S |
| 16 | Time-lapse/before-after: the year bar appears only after the Layers panel is closed and nothing says so; the bottom "Compare" tab is a different feature (districts). | B3 | M |
| 17 | Ticking a before/after layer silently switches every other layer off (3 on becomes 1) and Tree cover loss silently switches Mines on. Fix: one plain line, restore the earlier set on leaving. | B2 | M |

## D. 3D on a phone
| # | Problem | Source | Effort |
|---|---|---|---|
| 18 | 3D with no district is a dark screen saying "Pick a district", but Area closes 3D; the 2D/3D switch, Legend and sources vanish. Also with a town card open. Fix: block 3D until a district is chosen, or show the list there. | E1, F4 | S |
| 19 | The only gesture hint uses mouse wording ("scroll", "right-drag or Ctrl-drag"), 11 px, hidden under "More"; no tilt buttons; Reset, zoom, hills slider hidden under "More" whose card covers the model. Fix: touch wording on first use, Reset always visible, rename More "View". | E3, E4 | S-M |
| 20 | With the panel half open the model shrinks and 10 place names pile up; at 360x640 the Legend sits on the More card; in landscape the controls fall off screen. | E5, E6 | M |
| 21 | Weight: the 3D step fetches places.geojson (6.27 MB, about 0.8 MB gzipped) and roads (2.1 MB); first-screen payload on phones includes a 947 KB land-cover image for a layer that is off. Fix: load only the chosen district's towns; fetch the image when the layer is turned on. | E8, A11 | M |

## E. Assistant
| # | Problem | Source | Effort |
|---|---|---|---|
| 22 | Landscape phones (about 844 px wide) count as desktop (`MapAssistant.tsx:104`, `innerWidth >= 768`), so rank/facts cards go into a hidden section; the reply says "Shown under Details." Verified in code. Fix: decide by the phone-layout flag. | D-A5 | S |
| 23 | Sheet handle tap while tap-to-trace is on lets the click fall through and starts a trace (seen twice, emulated). Reopening Ask scrolls to the oldest message; no "Start again". Errors clear the typed text, no retry, no example. Placeholder contrast 2.56:1. | D-A4, A7, A10, F5 | S |
| 24 | Hindi on: the Ask panel (title, intro, 7 chips, placeholder) stays English and a Hindi question gets the generic "Here is what I found." (needs a Hindi reader for any wording). | A4, D-A11 | M |
| 25 | Water result card: long (6 rows, 2 caveats, ground-water block, 7-line method note); close x sits over the first value; first trace downloads 10.5 MB. | D-A15 | M |

## F. Text, touch and layout
| # | Problem | Source | Effort |
|---|---|---|---|
| 26 | Sources strip: 9 px label, 10 px credits cut with "...", nothing opens the full list; legend rows 9 px; with 3 layers on the legend covers the whole map at 360x640, and with 9 it runs under the 2D/3D switch; tapping the map or Back does not close it. Fix: tappable "Sources" list, 12 px minimum, legend closes on map tap and Back. | A12, B5, B8, F6 | S-M |
| 27 | "Air" tab 19.5 px wide (Water 40, Land 33, People 46). Fix: four equal tabs. Header and footer text links 20-36 px; top-corner controls 32-40 px; swipe buttons 40 px. | F2, C17, A7, F8, F12 | S |
| 28 | /evidence table is a 520 px-wide table in a 348 px box, value column cut off; home page 373 px wide at 360 (Dhanbad card and header pill clipped); canal rows in Godda and Palamu run past the screen edge. Fix: wrap or stack rows on phones. (Both A and F measured the table; I did not find the 520 px value in source with a quick search.) | A3, F11, A6, C13 | S |
| 29 | Export: Report (PDF), Map picture and CSV are at the bottom of the district page; no "saved" message; near-identical file names. Fix: one "Save or print" link at the top. | C9 | S-M |
| 30 | Cards: jargon ("MANAGED BY CEDEOWRDJH", "met", "subcritical", "capacity factor", "placed exactly in the partial research list"); plant card puts "What is near this site?" at 1,088 px; Learn more repeats the card; "Click" used on a phone; canal names show a raw "_Jharkhand". | B10, C11, C13, C15, D | S-M |

## G. Wording and the platform's own rules (owner's call)
1. **"Live air monitors"** (Compare, `lib/compare.ts:21`) is a count of continuous monitors from the CPCB list, not a live feed, while the assistant says we show no readings. Suggest "Continuous air monitors (CPCB list)". Hero text on the home page also promises air monitors. (A2, ChatGPT)
2. **"Estimate by Vayu Gati"** (`lib/jhFacts.ts:55`) is a built-up/land-cover share we compute from ESA WorldCover pixels and show on town cards; it is labelled, but it is a figure we calculate. Keep or drop? (D)
3. Pills in Compare and Plan monitors and tinted tiles on Learn more pages go against the "no generic UI" rule. (C18)
4. Inconsistent units and spellings: sq km / km² / KM², 10.84% vs 10.8%, "Koderma" vs "Kodarma", "Whole state" vs "Whole Jharkhand", Ask / Map assistant / Ask the map. (C14-C16, D)
5. Per-page titles and share tags (WhatsApp preview has no picture and describes air monitoring); /contact has only a LinkedIn link. (A8, A16)

## Needs a real phone (cannot be settled on an emulator)
Real keyboard resize and the Ask input; thumb reach of the top corners and the sheet handle; pinch, drag and two-finger tilt; whether tapping a district on the state map really fails (C6, one run); touch tap to trace water in 3D; Android Back stack and edge-swipe conflicts; gesture-bar overlap
(no `viewport-fit=cover`); cold start of the assistant; GPU speed, heat and memory on a Moto G35; real download time of 3D data; TalkBack; Devanagari rendering; print/Save as PDF dialog; WhatsApp share preview; install behaviour.

## Suggested order for the days before 15 Dec
1. **One batch of small fixes (S):** items 2, 3, 7, 10, 14, 15, 18, 22, 23, 27, 28 and the wording in G1. Most are a few lines each and none touches data.
2. **The one rule that helps most (M):** item 1, fit the map above any open panel. It also helps 4, 6, 16, 20.
3. **Then:** 12 and 13 (search), 17, 19, 21, 24, 26, 29.
4. **Real-phone check** of the list above before the round.
