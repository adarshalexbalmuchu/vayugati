"""List the data.gov.in datasets (resources) that mention Jharkhand.

Uses the key in ingest/.env (DATA_GOV_IN_KEY), never printed. Writes
data/jharkhand/sources/datagov/catalogue.json (git-ignored raw copy) and prints a short summary.

    python -I ingest/scripts/jharkhand/datagov_catalogue.py [probe]
"""
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "data" / "jharkhand" / "sources" / "datagov"
API = "https://api.data.gov.in/lists"


def key() -> str:
    for line in (ROOT / "ingest" / ".env").read_text().splitlines():
        if line.startswith("DATA_GOV_IN_KEY="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("DATA_GOV_IN_KEY not found in ingest/.env")


def fetch(params: dict) -> dict:
    q = urllib.parse.urlencode({"format": "json", "api-key": key(), **params})
    req = urllib.request.Request(f"{API}?{q}", headers={"User-Agent": "vayugati-data-catalogue/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def main() -> None:
    probe = len(sys.argv) > 1 and sys.argv[1] == "probe"
    first = fetch({"filters[title]": "Jharkhand", "offset": 0, "limit": 5})
    print("keys:", sorted(first.keys()))
    print("total:", first.get("total"), "count:", first.get("count"))
    recs = first.get("records") or []
    if recs:
        print("record fields:", sorted(recs[0].keys()))
    if probe:
        return
    total = int(first.get("total") or 0)
    rows = []
    offset = 0
    while offset < total:
        page = fetch({"filters[title]": "Jharkhand", "offset": offset, "limit": 100})
        rows += page.get("records") or []
        offset += 100
        time.sleep(0.5)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "catalogue.json").write_text(json.dumps(rows, indent=1))
    print("saved", len(rows), "records")


if __name__ == "__main__":
    main()
