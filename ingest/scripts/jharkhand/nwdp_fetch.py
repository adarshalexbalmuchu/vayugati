"""Fetch observed river discharge from the National Water Data Portal (NWIC, Ministry of Jal Shakti; CKAN datastore API, no key needed).

Run:  python -I ingest/scripts/jharkhand/nwdp_fetch.py [jharkhand|downstream]

Source: "River Discharge (Manual - Daily), Central Water Commission (CWC)", one resource per state and period, at https://nwdp.nwic.gov.in
(found 9 Nov 2026 by following the Jala Drishti project, which uses the same portal for Karnataka). Each row: station, river, basin,
tributary, latitude, longitude, date and the daily discharge in m3/s as reported by the gauge (an observation, read by the field staff).
  jharkhand   the three Jharkhand resources (1950-2000, 2001-2025, 2026-2030): every CWC gauge in the state
  downstream  the gauges of the neighbouring states on the rivers that leave Jharkhand (Odisha, West Bengal), only those rivers
Raw copies go to data/jharkhand/sources/nwdp/ (git-ignored). Licence deferred for the MVP (owner, 8 Nov 2026): re-check the portal's terms
before public launch.
"""
from __future__ import annotations

import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DEST = ROOT / "data" / "jharkhand" / "sources" / "nwdp"
API = "https://nwdp.nwic.gov.in/api/3/action/datastore_search"

RESOURCES = {
    "jharkhand_1950_2000": "d8fa8ea5-237b-4c8c-9fe8-557e46aea75a",
    "jharkhand_2001_2025": "29fddd3b-2ff0-4bcb-99aa-9234aa6778aa",
    "jharkhand_2026_2030": "b2ddfd83-ab81-4e76-91c3-4499506cc0e4",
    "odisha_1950_2000": "7a2eb488-8a47-4483-b593-a15843dafe9a",
    "odisha_2001_2025": "1286575d-3616-499a-a9db-45ed33f103e8",
    "odisha_2026_2030": "1e501a44-ff95-42db-81e1-efa2be8be4dd",
    "westbengal_1950_2000": "3e38c530-39f1-4804-bba4-ccab7b70b36e",
    "westbengal_2001_2025": "f414a75a-f71d-4522-9600-ed9c952fbacd",
    "westbengal_2026_2030": "7dac0aa8-966a-4bd8-b347-2dc85c444931",
}
GROUPS = {
    "jharkhand": ["jharkhand_1950_2000", "jharkhand_2001_2025", "jharkhand_2026_2030"],
    "downstream": ["odisha_1950_2000", "odisha_2001_2025", "odisha_2026_2030", "westbengal_1950_2000", "westbengal_2001_2025", "westbengal_2026_2030"],
}
# rivers that leave Jharkhand, as named in the gauge records (basin or river field)
DOWNSTREAM_RIVERS = ["Brahmani", "Baitarani", "Subarnarekha", "Subernarekha", "Koel", "Sankh", "Damodar", "Mayurakshi", "Ajoy", "Ajay", "Barakar", "Kangsabati", "Rupnarayan", "Dwarkeswar", "Sone", "Son"]


def page(resource: str, offset: int, limit: int, filters: dict | None = None, tries: int = 5) -> dict:
    q = {"resource_id": resource, "limit": limit, "offset": offset}
    if filters:
        q["filters"] = json.dumps(filters)
    req = urllib.request.Request(f"{API}?{urllib.parse.urlencode(q)}", headers={"User-Agent": "vayugati-research/1.0"})
    for i in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                return json.load(r)["result"]
        except Exception as e:  # a flaky government endpoint: wait and retry
            if i == tries - 1:
                raise
            print(f"   retry ({e})", flush=True)
            time.sleep(8 * (i + 1))
    raise RuntimeError("unreachable")


def fetch(resource: str, filters: dict | None = None) -> list[dict]:
    rows, offset, size = [], 0, 30000
    while True:
        res = page(resource, offset, size, filters)
        rows += res["records"]
        offset += len(res["records"])
        if len(res["records"]) < size or offset >= res.get("total", 0):
            return rows
        time.sleep(0.5)


def main() -> None:
    which = sys.argv[1] if len(sys.argv) > 1 else "jharkhand"
    DEST.mkdir(parents=True, exist_ok=True)
    for name in GROUPS[which]:
        path = DEST / f"{name}.json"
        if path.exists():
            print("cached", path.name)
            continue
        if which == "jharkhand":
            rows = fetch(RESOURCES[name])
        else:  # only the rivers of interest, one request per river name
            rows = []
            for river in DOWNSTREAM_RIVERS:
                rows += fetch(RESOURCES[name], {"River": river})
        path.write_text(json.dumps(rows))
        print(f"{name}: {len(rows)} rows", flush=True)


if __name__ == "__main__":
    main()
