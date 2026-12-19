"""Download the India-WRIS layers for Odisha's basic map, using the same layer list as Jharkhand (scripts/jharkhand/wris_fetch.py).

Run (from the repo root):  python ingest/scripts/states/odisha_fetch.py [layer ...]
Raw responses go to data/odisha/sources/wris/.
"""
from __future__ import annotations

import datetime as dt
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO / "ingest" / "scripts" / "jharkhand"))
import wris_fetch  # noqa: E402

OUT = REPO / "data" / "odisha" / "sources" / "wris"
# Census state code 21; the other layers spell the state "OD". A layer without a `where` is taken by bounding box and cut later.
WHERE = {"villages": "state_code=21", "towns": "state_name='OD'", "assembly": "st_name='OD'",
         **{f"stations_{k}": "state_name='Odisha'" for k in ("gw_level", "quality", "rain", "reservoir")}}
LAYERS = ["villages", "towns", "streams", "subbasins", "dams", "national_parks", "canals", "assembly", "seismic", "aquifers",
          "stations_gw_level", "stations_quality", "stations_rain", "stations_reservoir"]
wris_fetch.BBOX = (81.3, 17.75, 87.55, 22.6)


def _get(url: str, params: dict) -> dict:
    req = urllib.request.Request(f"{url}?{urllib.parse.urlencode(params)}", headers={"User-Agent": "open-data-client/1.0"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.loads(r.read())
        except Exception:  # noqa: BLE001 - the service is slow and sometimes drops a request
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))
    raise RuntimeError("unreachable")


wris_fetch._get = _get


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[1:] or LAYERS:
        if name in WHERE:
            wris_fetch.LAYERS[name]["where"] = WHERE[name]
        spec = wris_fetch.LAYERS.get(name)
        fc = wris_fetch.fetch(name)
        fc["fetched"] = dt.date.today().isoformat()
        fc["source"] = f"India-WRIS (Ministry of Jal Shakti): {spec['path']} layer {spec['layer']}"
        (OUT / f"{name}.geojson").write_text(json.dumps(fc))
        print(f"{name}: {len(fc['features'])} features", flush=True)


if __name__ == "__main__":
    main()
