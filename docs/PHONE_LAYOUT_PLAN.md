# Phone layout for the Jharkhand map

Status: live as the phone default since 29 Nov 2026 (`?layout=old` for the floating cards). Both bugs below are fixed on the older layout. Built: panel,
four buttons, Area, Layers, district page, tapped cards, dam and river stories, compare, time-lapse card, 3D in place, assistant.
Added later the same day: the phone's Back button closes what is open, and held sideways the panel stands at the right.
Not built yet: Before / Split / After buttons, time-lapse controls reordered,
one download button, tests on a real phone. Inputs: screenshots of the current phone view at 390×760, a review of them, published guidance
on maps and sheets on phones, and a read of the code. No testing with real users or on a real low-end phone yet.

## What is wrong today

Confirmed on the live code:

- **Layers cannot be opened** at 390 and 360 px wide: "Close panels" sits over the button.
- **The assistant's input is cut off** at 390×760 (cannot be typed in), partly at 360×640.

Also:

- Time-lapse, before/after and compare cards cover the map they are showing; "Ask the map" lies on top of their text.
- Two different district views (a card with Overview/Nature/Sources, and "Learn more" with four tabs).
- Most controls are under 44 px (70 of 72 in the layer list).
- Header, sources strip and a one-item bottom bar take about 145 of 760 px. "Refresh" does nothing useful here.
- 3D is a separate page with no visible way back.

## The idea

The map fills the screen. **One panel pulls up from the bottom**, three heights. **Four labelled buttons** under it. Whatever you open
goes into that panel and replaces what was there. It is the desktop's pieces in a different container, not a third interface.

```
 map                      district picked           full height
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│ VAYU GATI   2D│3D│     │ VAYU GATI   2D│3D│     │ Dhanbad        × │
│                  │     │      map         │     │ People Air Water │
│       map        │     │   (district)     │     │──────────────────│
│                  │     ├──────── ▬ ───────┤     │ 26,84,487        │
│ [Legend]         │     │ Dhanbad        × │     │ charts …         │
│ Sources: ©…      │     │ People Air Water │     │ scrolls          │
├──────────────────┤     ├──────────────────┤     ├──────────────────┤
│Area Layers Compare Ask││Area Layers Compare Ask││Area Layers Compare Ask│
└──────────────────┘     └──────────────────┘     └──────────────────┘
```

| Panel height | About | Used for |
|---|---|---|
| Peek | 96 px | title of what is open, close |
| Half | half the screen | layers, a tapped card, compare |
| Full | up to the header | district page, Ask |

| Button | Holds |
|---|---|
| Area | district list, Circle, Plan monitors (Dhanbad), staff sign-in at the foot |
| Layers | the layer groups, 44 px rows, count of those on |
| Compare | the ranking; picking a district drops to half and shows it |
| Ask | the assistant, full height (a holding place: its final home is undecided) |

- **District:** the desktop's one scrolling page, with one "Download" at the top. "Learn more" is not a separate thing.
- **Tapped dot or line:** its card at half height, the point kept above the panel, "Back" to what was there.
- **Time-lapse:** play, year and slider first, explanation below.
- **Before/after:** the swipe stays, plus Before / Split / After buttons (a drag needs a tap alternative).
- **3D:** opens in place with the area name and "Back to map". The phone's Back button also goes back.
- **Sources:** one short credit line above the bar; tap for the full list.
- **Header:** a slim bar with the logo.

## Left out on phones

"Close panels", layer order and opacity, Refresh, Tilt (two-finger tilt still works), the buildings and trees trial, ground-picture
settings and the long 3D introduction. No search box (removed by the owner).

## Choices where the inputs disagreed

| Question | Chosen | The other view |
|---|---|---|
| Bottom bar | Area, Layers, Compare, Ask; no "More" | A "More" menu for extras. Apple's guidance advises against overflow. |
| District page in the panel | Yes, at full height with Close and Back | Guidance says long reading is better as its own page. At full height it behaves as one, and reuses the desktop piece. |
| Download on phones | One button | Drop it entirely |
| Before/after | Swipe plus three buttons | Replace the swipe with two year buttons |

Published evidence on where layer lists, legends and time controls go on phones is weak. These need trying on people.

## Build order

Behind `?layout=phone` until the last step, so the live site does not change meanwhile. Tablets (768–1179 px) keep today's layout.

| Step | What | Check |
|---|---|---|
| 0 | Fix the two bugs above, on the current layout | tap test at 360, 390, 412 px; can go live alone |
| 1 | A phone mode chosen at load (phones and landscape phones) | other widths unchanged |
| 2 | The panel, the bar, Area and Layers | drag against map panning, rotation |
| 3 | Map framing allows for the panel | district fully visible above it |
| 4 | Tapped cards and the district page | back returns to the same scroll place |
| 5 | Compare, time-lapse, before/after | shading and divider visible at half |
| 6 | 3D in place, Circle | open and close ten times on a real low-end Android |
| 7 | Ask, legend, sources, remaining tools; make it the default | full test run, then people |

## It is done when

- No control covers another in any state, and each button's centre hits that button (automated).
- Every tap target is at least 44 px.
- At half height the selected district or playing layer fits in the uncovered map.
- The assistant's input and send button stay visible with the keyboard open.
- A person can find their block's ground water status in four taps, unaided.

## Risks

- The panel's drag fighting the map's pan: drag only from the handle and header.
- Memory in 3D on cheap phones (map, comparison copy and 3D each use graphics memory): close the others first.
- Automated tests here cannot show touch feel or memory; a real Android phone is needed.
- Main code touched: `ViewControl.ts`, `sideColumn.ts`, `CityContextLayers.tsx`, `OverviewChoroplethMap.tsx`, `layoutFlag.ts`.

## Not covered

**Hindi.** The map has almost none, and phone visitors may well want it. It is its own piece of work (labels, figures, district text) and
should be decided separately.

## Sources for the design rules

- Sheets, tap targets, tab bars, maps (Apple): https://developer.apple.com/design/human-interface-guidelines/sheets ,
  https://developer.apple.com/design/human-interface-guidelines/tab-bars , https://developer.apple.com/design/human-interface-guidelines/maps
- Bottom sheets (Nielsen Norman Group): https://www.nngroup.com/articles/bottom-sheet/
- Target size and drag alternatives (WCAG 2.2): https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html ,
  https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html
- Bottom sheet (Material components): https://raw.githubusercontent.com/material-components/material-components-android/master/docs/components/BottomSheet.md
- Web pitfalls: https://developer.mozilla.org/en-US/docs/Web/CSS/overscroll-behavior , https://web.dev/blog/viewport-units
