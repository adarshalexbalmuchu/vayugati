"""Put the "Air today" data files into Supabase storage (a public bucket called air-scene), so the page can load them from anywhere.

No longer used by the website: it now reads these files from the public repository vayugati-slab-data (see web/src/lib/airSceneData.ts).

    ingest/.venv/bin/python ingest/scripts/jharkhand/air_scene_upload.py [--dry]

Uses SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from ingest/.env (the key is only sent to the project's own storage API and is never printed).
Uploads, keeping the same folder layout under the bucket:
  terrain.bin, terrain.json                  the Dhanbad-Jharia box
  districts/*                                the 24 districts' ground heights (air_scene_districts.py)
  sentinel2/*.jpg, index.json, index_b.json  the sharp pictures (ee_sentinel2.py)
  tiles30/*                                  the 30 m ground tiles (air_scene_tiles.py)
A file already in the bucket with the same size is skipped (the list files, index.json and index_b.json, are always sent again). Circles made on a laptop (circles/) are not sent.
Everything is public data: ground heights (FABDEM, CC BY-NC-SA 4.0) and Copernicus Sentinel-2 pictures; credits are shown on the page.
"""
from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "web" / "public" / "air-scene"
BUCKET = "air-scene"
ALWAYS = {"index.json", "index_b.json"}
TYPES = {".json": "application/json", ".bin": "application/octet-stream", ".jpg": "image/jpeg"}


def env() -> dict[str, str]:
    out = {}
    for line in (ROOT / "ingest" / ".env").read_text().splitlines():
        m = re.match(r"^([A-Z_]+)=(.*)$", line.strip())
        if m:
            out[m.group(1)] = m.group(2).strip("\"'")
    return out


E = env()
URL = E["SUPABASE_URL"].rstrip("/")
KEY = E["SUPABASE_SERVICE_ROLE_KEY"]


def call(method: str, path: str, body: bytes | None = None, headers: dict[str, str] | None = None):
    req = urllib.request.Request(URL + path, data=body, method=method, headers={"Authorization": f"Bearer {KEY}", "apikey": KEY, **(headers or {})})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def ensure_bucket() -> None:
    have = {b["name"] for b in json.loads(call("GET", "/storage/v1/bucket"))}
    if BUCKET in have:
        print(f"bucket {BUCKET}: exists")
        return
    body = json.dumps({"id": BUCKET, "name": BUCKET, "public": True, "file_size_limit": 8 * 1024 * 1024, "allowed_mime_types": list(TYPES.values())}).encode()
    call("POST", "/storage/v1/bucket", body, {"Content-Type": "application/json"})
    print(f"bucket {BUCKET}: created (public)")


def remote_sizes(prefix: str) -> dict[str, int]:
    out: dict[str, int] = {}
    offset = 0
    while True:
        body = json.dumps({"prefix": prefix, "limit": 1000, "offset": offset, "sortBy": {"column": "name", "order": "asc"}}).encode()
        rows = json.loads(call("POST", f"/storage/v1/object/list/{BUCKET}", body, {"Content-Type": "application/json"}))
        for r in rows:
            if r.get("id"):  # a file, not a folder
                out[(prefix + "/" if prefix else "") + r["name"]] = int((r.get("metadata") or {}).get("size", -1))
        if len(rows) < 1000:
            return out
        offset += 1000


def local_files() -> list[Path]:
    files = [SRC / "terrain.bin", SRC / "terrain.json"]
    for d, pats in (("districts", ("*.bin", "*.json")), ("sentinel2", ("*.jpg", "*.json")), ("tiles30", ("*.bin", "*.json"))):
        for pat in pats:
            files += sorted(p for p in (SRC / d).glob(pat) if ".raw." not in p.name)
    return [f for f in files if f.exists()]


def upload(path: Path) -> str:
    rel = path.relative_to(SRC).as_posix()
    cache = "3600" if path.suffix == ".json" else "86400"
    call("POST", f"/storage/v1/object/{BUCKET}/{rel}", path.read_bytes(), {"Content-Type": TYPES[path.suffix], "x-upsert": "true", "cache-control": f"max-age={cache}"})
    return rel


def main() -> None:
    dry = "--dry" in sys.argv
    files = local_files()
    print(f"{len(files)} local files, {sum(f.stat().st_size for f in files) / 1e6:.0f} MB")
    if not dry:
        ensure_bucket()
    have: dict[str, int] = {}
    if not dry:
        for prefix in ("", "districts", "sentinel2", "tiles30"):
            have.update(remote_sizes(prefix))
    todo = [f for f in files if f.name in ALWAYS or have.get(f.relative_to(SRC).as_posix()) != f.stat().st_size]
    print(f"{len(todo)} to send ({sum(f.stat().st_size for f in todo) / 1e6:.0f} MB), {len(files) - len(todo)} already there")
    if dry or not todo:
        return
    done = 0
    failed: list[str] = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = {pool.submit(upload, f): f for f in todo}
        for fut, f in futs.items():
            try:
                fut.result()
            except (urllib.error.URLError, OSError) as ex:  # noqa: PERF203
                failed.append(f"{f.name}: {str(ex)[:80]}")
            done += 1
            if done % 100 == 0:
                print(f"{done}/{len(todo)}", flush=True)
    print(f"sent {len(todo) - len(failed)}; failed {len(failed)}")
    for line in failed[:10]:
        print("  ", line)
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
