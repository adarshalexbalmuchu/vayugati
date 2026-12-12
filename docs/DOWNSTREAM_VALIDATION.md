# Downstream town screening: method and validation

Status: **deployed and checked on vayugati.in, 12 December 2026** (commit `e446d2f`).
This replaces the earlier review note for pull request #8, whose code (`townCorridor.ts`) was removed because it never listed Dhanbad (below).

## What it does
For a point clicked with the Water flow tool, the app traces the modelled surface-water path downhill and lists what is mapped within 1 km of it. Towns are tested against their **mapped boundary** where they have one, otherwise against their **centre point**; villages and everything else are tested as before.
This is a screening list of mapped features on a modelled path. It does not show pollution transport, contamination, flood risk, or that anything reaches a place named.

## Method (`web/src/lib/waterUse.ts`)
- **Through**: the path touches or crosses the boundary, or starts inside the town (not inside one of its holes). The gap is 0; "km down" is where the path first meets the boundary.
- **Near**: the boundary is within 1 km of the path. The gap is boundary to path, to the nearest edge (outer ring or hole).
- **Centre point**: no boundary mapped (22 of 227 towns), or the boundary fails the checks. The card says "centre point X km off the path (no boundary mapped)".
- Exact segment-against-segment geometry on a flat plane scaled for the latitude, over every vertex of the 90 m path.
- **Ring checks**, once per boundary: at least 4 positions, numeric, closed, no proper self-crossing, non-zero area. Touching (a shared vertex, an enclave sharing an edge) is accepted, as in the standard GIS definition of a valid polygon. A bad outer ring leaves the polygon out (centre-point fallback); a bad or misplaced hole is left out and reported. The real boundary file has none.
- Holes are respected: a path wholly inside a hole is not "through".
- Boundaries: Survey of India village boundaries for the Census towns (India-WRIS layer "Village_Boundary_SOI"), 205 of 227 towns, joined to the Census points by town name and district. They are administrative areas and can include farmland or forest.

## Why the first version on `main` was replaced
Its validity check treated any touch between rings as invalid. Dhanbad's outline has two holes and the first shares one vertex with the outer ring, so the outline was dropped and the city (1,162,472 people in 2011) was never listed. Over 623 real traces the two versions differ only in that: Dhanbad is listed here and missed there. The earlier version was also about 27 times slower (61.8 s against 2.3 s for the 623 traces) because it re-validated every polygon on every trace.

## Validation
- Automated: 990 tests in 79 files; type check clean; production build succeeds. Unit tests cover through, near, beyond 1 km, centre fallback, damaged and misplaced rings, holes sharing edges and corners, a path inside a hole, a path along an edge, a path starting inside a town, the same name in two districts, and the gap on both sides of 1 km.
- Dhanbad regression (`web/tests/waterUse.data.test.ts`): the real outline keeps both holes with no problems, is listed `through` for a path across it, and is never listed from its centre in any real trace that reaches it.
- 623 real start points (every coal mine, mine outline, iron mine, steel, cement and power plant, renewables site, and 8 other points): each town listed once, in path order, with consistent labels.
- Trusted GIS library (shapely 2.2, pyproj 3.8; local azimuthal equidistant projection per town), 21,266 town and trace pairs: 0 disagreements on whether a town is within 1 km, 0 on whether the path touches its boundary; the boundary gap differs by at most 0.049 km (the app shows 0.1 km). All 205 boundaries are valid by that library's rules.
- "km down" against the same library: largest difference 0.36 km on paths up to about 300 km (about 0.1 %, the flat-plane scale against the ellipsoid).

## Checked on the live site (12 Dec 2026, click at map zoom 12)
**Sikni Coal Mine** (84.61131 E, 23.72299 N; Global Energy Monitor position): 177 km, then it leaves Jharkhand; 26 km² drains to the stream beside the mine; 6 towns, 88 villages, 1 protected area, 3 mines, plants or yards. Towns, all "the path runs through it": Latehar 13.1 km down, Shah Pur 91.1, Medininagar (Daltonganj) 92.1, Sundna 97.4, Bishrampur 129.4, Majhion 142.9 (the card lists five and says "and 1 more"). Before this change the same trace listed 3 towns and not Medininagar, whose centre point is 1.1 km from the path.
**Amalgamated Keshalpur-West Mudidih Coal Mine, Dhanbad** (86.3221 E, 23.8078 N): 46 km; 7 towns, 28 villages, 18 mines, plants or yards; Dhanbad listed, the path runs through it, 5.2 km down.
The text of both cards on the live site was identical to the text on the local build.

## Limits
- The result depends on the zoom of the click: the click moves to the nearest stream within 12 screen pixels, so at zoom 7 the same click can start on a bigger stream. Use zoom 12 and say so.
- 90 m terrain, D8 flow, streams burned in from India-WRIS rivers; dams, canals, pumping and drains are not modelled; very flat ground (10 km of the Sikni path) makes the direction a guess.
- A boundary is an administrative area. 22 towns have no boundary, villages never do. Census figures are 2011 and are for the whole settlement, not the corridor.
- "km down" runs about 0.1 % short of the ellipsoid.

## Not done
- The stopwatch comparison with real participants is **pending**. No time saved is claimed anywhere.
