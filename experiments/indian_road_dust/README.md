# Indian coal-mine road-dust evidence: Chaulya (2002) haul-road equation and Mandal (2012) data

Isolated from the Phase 0 simulation on purpose. Nothing here feeds `experiments/phase0_haul_road/`. Written for the project's technical reviewers; analysis in `docs/INDIAN_ROAD_DUST_EVIDENCE.md`.

- `chaulya2002.py`: the haul-road and transport-road equations of Table XVI as functions (g/s/m of SPM, winter-season, with a warning when called outside the fitted range), a g/VKT converter, and a reconstruction of how the paper derived its source terms.
- `data/`: only the numbers needed, transcribed from the two papers with page references in the file headers (Chaulya Tables V-XII, XV, XIX; Mandal Tables 1, 3, 4, 5). **The papers themselves are copyrighted (Springer; the Mandal copy is an author's personal-use offprint) and are not in the repository.**
- `compare.py`: reproduces the published examples and compares with AP-42 13.2.2 on the only like-for-like basis (total suspended particulate per vehicle-km); writes `outputs/`.
- `tests/`: 8 tests against the published numbers (`pytest tests -q`).

Run: `cd experiments/indian_road_dust && python compare.py && pytest tests -q` (numpy, pandas, pytest).
