# Downstream town geometry validation — review branch

Status: code proposed, not deployed. The user's local docs/PLATFORM_INVENTORY.md and docs/poster_cases/ were reported uncommitted and are not present on the reviewed main commit. This companion note avoids overwriting local work.

## Method
Use the complete traced path (not sampled vertices) for towns; match town polygons to the copied Census properties (district, name, kind, status, population, households). Use a local planar distance in km and segment intersections including contact, first contact when intersecting, nearest approach otherwise. Polygon holes are excluded. Structurally invalid/self-crossing rings are rejected; point fallback is explicitly labelled. Multiple matched geometries are screened once per town identity. The existing district scope uses the town point; village and other feature methods, upstream analysis and state-boundary clipping are unchanged. Boundary accuracy and full topology of the source data still need independent validation. This is screening, not pollution transport, actual contamination, flood risk, or exposure.

## Case status
- Previous app baseline supplied by owner: Sikni 177 km within Jharkhand; 3 towns, 88 villages, 1 protected area, 3 mapped industrial features. Medininagar centre omitted; existing mapped polygon confirmed in townareas.geojson. New results NOT measured. Do not reuse old town count after change.
- Dhanbad: show individual 2024 tested-well cards alongside 2025 groundwater quantity classes, not district-wide quality or inferred risk. Owner's earlier tallies are not poster findings.
- Synthetic unit tests added; execution, real data regression (Sikni plus other traces), local browser, live site, and 4800×3000 screenshots pending.
- Stopwatch comparison with real participants: PENDING. No comparative time-saving claim.

## Before merge or poster printing
Run npm ci, npm test, npm run build in web; verify invalid polygons and duplicated Census identities in the actual pack; reproduce Sikni, another North Koel trace and a different basin (e.g. Subarnarekha), compare geometry distances against independent GIS calculations. Record exact clicked/snapped coordinates, zoom, path, version, counts, relationship, sources and dates. Verify on staging and then public deployment. Capture map and result cards separately at native device scale with legible legends, source notes and caveats; confirm PNG dimensions. Merge this note into local PLATFORM_INVENTORY.md section 9 after reconciling uncommitted files.
