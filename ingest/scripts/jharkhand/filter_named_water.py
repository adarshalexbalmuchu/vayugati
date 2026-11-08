"""Keep only the OpenStreetMap streams, canals and lakes that have a name (owner decision, 9 Nov 2026: unnamed ones are not credible enough
to show). Rewrites web/public/city-packs/jharkhand/rivers.geojson and water.geojson in place; safe to run again.

    python -I ingest/scripts/jharkhand/filter_named_water.py
"""
import json
from pathlib import Path

PACK = Path(__file__).resolve().parents[3] / "web" / "public" / "city-packs" / "jharkhand"
for name in ("rivers.geojson", "water.geojson"):
    p = PACK / name
    fc = json.loads(p.read_text())
    before = len(fc["features"])
    fc["features"] = [f for f in fc["features"] if str(f["properties"].get("name") or "").strip()]
    p.write_text(json.dumps(fc, separators=(",", ":"), ensure_ascii=False))
    print(f"{name}: {len(fc['features'])} named of {before}")
