"""Facts behind the geography pages (/geography): rivers, dams, districts and basins of Jharkhand, and how they connect.

    ingest/.venv/bin/python ingest/scripts/jharkhand/geography.py            # checks every quote against the live page first
    ingest/.venv/bin/python ingest/scripts/jharkhand/geography.py --offline DIR   # against pages already saved there

Reads the platform's own map files (rivers, basins and canals from India-WRIS, dams from the National Register of Large Dams, ground water by
block from CGWB 2025, protected areas from India-WRIS) and geography_quotes.json: sentences picked by hand from government pages and
documents, each with its address and its own date where it prints one. A quote with no "source" is from a Jharkhand district administration
website and also shows on that district's page; a quote with a "source" (a CGWB booklet, a forest division page, an audit report, a district
of a neighbouring state) names it and shows only on river pages. A quote that is no longer at its address stops the build: nothing is written
from memory. PDF documents are read with pdftotext (poppler).
Writes web/public/city-packs/jharkhand/geography.json.

Relations are read from the map geometry and say so on the pages:
  a river "runs in or along" a district when at least MIN_RIVER_KM of its mapped line lies inside it (shorter touches are boundary noise);
  a canal project is listed for a district with at least MIN_CANAL_KM of canal inside it; a protected area with at least MIN_AREA_KM2.
Those three cut-offs are ours (the sources prescribe none). No lengths, areas or counts are stored or shown.
"""
from __future__ import annotations

import html
import json
import math
import re
import ssl
import subprocess
import sys
import urllib.error
import urllib.request
from datetime import date
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
PACK = ROOT / "web" / "public" / "city-packs" / "jharkhand"
QUOTES = Path(__file__).with_name("geography_quotes.json")
MIN_RIVER_KM = 3.0
MIN_CANAL_KM = 0.5
MIN_AREA_KM2 = 1.0

# Names that would mislead if shown bare. Each note states only what our own files or the quoted pages show.
RIVER_LABELS = {"Koel": "Koel (South Koel)"}
# Where an official notification states the districts of a protected area, it is used instead of our reading of the approximate outline.
# Ministry of Environment, Forest and Climate Change, eco-sensitive zone notification of 2019: "situated in Latehar and Garhwa Districts".
# (The Gumla villages it lists are in the zone around the sanctuary, not in the sanctuary.)
PROTECTED_DISTRICTS = {"Palamau": ("Garhwa", "Latehar")}
RIVER_NOTES = {
    "Koel": "The district websites quoted here call this river the South Koel.",
    "Brahmani": "This is the Brahmani that the map shows in Dumka and Pakur districts, in the Ganga basin. It is not the Brahmani of Odisha.",
    "Karo": "The map has two separate rivers named Karo; this page is one of them.",
}


class _Text(HTMLParser):
    SKIP = {"script", "style", "nav", "header", "footer", "form", "select", "noscript"}

    def __init__(self, skip=SKIP):
        super().__init__()
        self.skip = skip
        self.depth = 0
        self.out: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag in self.skip:
            self.depth += 1

    def handle_endtag(self, tag):
        if tag in self.skip and self.depth:
            self.depth -= 1

    def handle_data(self, data):
        if not self.depth:
            self.out.append(data)


def squash(text: str) -> str:
    return re.sub(r"\s+", " ", text.replace("\xa0", " ")).strip()


def page_text(raw: str, forms: bool = False) -> str:
    """The words of a page, without its menus. `forms`: ASP.NET pages (.aspx) wrap everything in a form, so forms are read there."""
    parser = _Text(_Text.SKIP - {"form"} if forms else _Text.SKIP)
    parser.feed(raw)
    return squash(html.unescape("".join(parser.out)))


def document_text(url: str, raw: bytes) -> str:
    if raw.startswith(b"%PDF"):
        out = subprocess.run(["pdftotext", "-enc", "UTF-8", "-", "-"], input=raw, capture_output=True, check=True).stdout
        return squash(out.decode("utf-8", errors="replace"))
    return page_text(raw.decode("utf-8", errors="replace"), forms=url.split("?")[0].endswith(".aspx"))


def quote_on_page(quote: str, text: str) -> bool:
    return squash(quote).rstrip(".") in text


def fetch(url: str) -> bytes:
    agent = "Mozilla/5.0 (compatible; geography-reader)"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": agent}), timeout=60) as response:
            return response.read(20_000_000)
    except urllib.error.URLError as error:
        if not isinstance(error.reason, ssl.SSLCertVerificationError):
            raise
        # cgwb.gov.in leaves out part of its certificate chain, which Python will not complete. curl does, with the system's own trust
        # store; the certificate is still checked.
        return subprocess.run(["curl", "--silent", "--show-error", "--fail", "--location", "--max-time", "120", "--user-agent", agent, url],
                              capture_output=True, check=True).stdout


def check_quotes(quotes: list[dict], offline: Path | None) -> list[dict]:
    """The quotes that are not on their page."""
    pages: dict[str, str] = {}
    saved = {}
    if offline:
        for got in json.loads((offline / "index.json").read_text()).values():
            saved.update({url: name for url, name in got if not name.startswith("failed")})
    for url in sorted({q["url"] for q in quotes}):
        if offline:
            raw = (offline / saved[url]).read_bytes()
        else:
            raw = fetch(url)
        pages[url] = document_text(url, raw)
    return [q for q in quotes if not quote_on_page(q["quote"], pages[q["url"]])]


def slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def river_entries(rivers: list[tuple[dict, list[str]]]) -> list[dict]:
    """(properties, districts) -> pages. Two rivers of one name get a page each, told apart by a district."""
    names = [p["name"] for p, _ in rivers]
    out = []
    for props, districts in rivers:
        name = props["name"]
        twin = names.count(name) > 1
        where = districts[0] if districts else ""
        out.append({
            "slug": slug(f"{name} {where}" if twin else name),
            "name": name,
            "label": f"{name} ({where})" if twin else RIVER_LABELS.get(name, name),
            "basin": props.get("basin") or None,
            "sub_basin": props.get("sub_basin") or None,
            "districts": districts,
            **({"note": RIVER_NOTES[name]} if name in RIVER_NOTES else {}),
        })
    return sorted(out, key=lambda r: r["label"])


def rivers_for_quote(quote: dict, name: str, rivers: list[dict]) -> list[dict]:
    """Which pages a quote about a river of this name belongs to: of two same-named rivers, the one in the quoting district.
    `name` may be a page's own slug, for a sentence that is clearly about one of the two."""
    named = [r for r in rivers if r["slug"] == name] if any(r["slug"] == name for r in rivers) else [r for r in rivers if r["name"] == name]
    here = [r for r in named if quote.get("district") in r["districts"]]
    return here if len(named) > 1 and here else named


def ground_water(block: dict) -> dict:
    """A block's published category and stage. A block not assessed has no stage: the file's 0 would read as nothing drawn."""
    assessed = (block.get("gw_class") or "").lower() != "not assessed"
    return {"block": block["name"], "category": block.get("gw_class"), "stage_pct": block.get("gw_stage_pct") if assessed else None}


def build(quotes: list[dict]) -> dict:
    from shapely.geometry import shape
    from shapely.ops import transform

    # kilometres on a flat plane at the state's latitude: good enough to tell a river inside a district from one grazing it
    flat = lambda geom: transform(lambda x, y, z=None: (x * 111.32 * math.cos(math.radians(23.5)), y * 110.57), geom)
    load = lambda name: json.loads((PACK / name).read_text())["features"]
    districts = {f["properties"]["name"]: flat(shape(f["geometry"]).buffer(0)) for f in load("districts.geojson")}
    basins = [(f["properties"], flat(shape(f["geometry"]).buffer(0))) for f in load("basins.geojson")]

    lines = []
    for f in load("majorrivers.geojson"):
        line = flat(shape(f["geometry"]))
        inside = sorted(((line.intersection(d).length, n) for n, d in districts.items()), reverse=True)
        lines.append((f["properties"], [n for km, n in inside if km >= MIN_RIVER_KM]))
    rivers = river_entries(lines)

    dams = []
    for f in load("dams.geojson"):
        p = f["properties"]
        lon, lat = f["geometry"]["coordinates"][:2]
        point = flat(shape(f["geometry"]))
        district = next((n for n, d in districts.items() if d.contains(point)), None)
        # the register's own river name; linked to a page only where our river of that name runs in the dam's district
        river = (p.get("river") or "").strip() or None
        linked = next((r["slug"] for r in rivers if r["name"] == river and district in r["districts"]), None)
        dams.append({"slug": slug(p["name"]), "name": p["name"], "district": district, "lon": round(lon, 5), "lat": round(lat, 5),
                     "basin": next((b["basin"] for b, g in basins if g.contains(point)), None),
                     "river": river, "river_slug": linked, "year": p.get("year") or None, "height_m": p.get("height_m"),
                     "storage_mcm": p.get("storage_mcm"), "purpose": p.get("purpose") or None, "owner": p.get("owner") or None,
                     "register_no": p.get("nrld") or None})
    dams.sort(key=lambda d: d["name"])
    for r in rivers:
        r["dams"] = [d["slug"] for d in dams if d["river_slug"] == r["slug"]]

    for i, q in enumerate(quotes):
        q["id"] = i
    for r in rivers:
        r["quotes"] = [q["id"] for q in quotes if any(r in rivers_for_quote(q, n, rivers) for n in q["rivers"])]
    for d in dams:
        d["quotes"] = [q["id"] for q in quotes if d["name"] in q["dams"]]
    unknown = {n for q in quotes for n in q["rivers"] if n not in {r["name"] for r in rivers} | {r["slug"] for r in rivers}} | {n for q in quotes for n in q["dams"] if n not in {d["name"] for d in dams}}
    if unknown:
        raise SystemExit(f"quotes name rivers or dams that are not in the map files: {sorted(unknown)}")

    canals: dict[str, dict[str, set]] = {}
    for f in load("canals.geojson"):
        p = f["properties"]
        line = flat(shape(f["geometry"]))
        for n, d in districts.items():
            if line.intersects(d) and line.intersection(d).length >= MIN_CANAL_KM:
                canals.setdefault(n, {}).setdefault(p["project"], set()).add(p["kind"])
    protected = [(f["properties"], flat(shape(f["geometry"]).buffer(0))) for f in load("protected.geojson")]
    blocks = [f["properties"] for f in load("blocks.geojson")]

    out_districts = [{
        "slug": slug(name),
        "name": name,
        "rivers": [r["slug"] for r in rivers if name in r["districts"]],
        "dams": [d["slug"] for d in dams if d["district"] == name],
        "canals": [{"project": p, "kinds": sorted(k)} for p, k in sorted(canals.get(name, {}).items())],
        "ground_water": sorted((ground_water(b) for b in blocks if b["district"] == name), key=lambda b: b["block"]),
        "protected": [{"name": p["name"], "category": p.get("category"), "year": p.get("year"), "notified_km2": p.get("notified_km2"), "tiger_reserve": p.get("tiger_reserve")}
                      for p, g in protected if (name in PROTECTED_DISTRICTS[p["name"]] if p["name"] in PROTECTED_DISTRICTS else g.intersection(area).area >= MIN_AREA_KM2)],
        "quotes": [q["id"] for q in quotes if q.get("district") == name and not q.get("source")],
    } for name, area in sorted(districts.items())]

    out_basins = []
    for name in sorted({b["basin"] for b, _ in basins}):
        out_basins.append({
            "slug": slug(name), "name": name,
            "sub_basins": sorted({b["sub_basin"] for b, _ in basins if b["basin"] == name and b.get("sub_basin")}),
            "rivers": [r["slug"] for r in rivers if r["basin"] == name],
            "dams": [d["slug"] for d in dams if d["basin"] == name],
        })

    return {
        "built": date.today().isoformat(),
        "sources": {
            "rivers": "India-WRIS (Central Water Commission / National Water Informatics Centre, Ministry of Jal Shakti): major rivers and river basins",
            "dams": "National Register of Large Dams (Central Water Commission), via India-WRIS",
            "canals": "India-WRIS: canals of water-resource projects",
            "ground_water": "Central Ground Water Board, Dynamic Ground Water Resources of India 2025, via India-WRIS",
            "protected": "India-WRIS list of protected areas. Districts of the Palamau sanctuary as stated in the environment ministry's 2019 eco-sensitive zone notification",
            "quotes": "District administration websites and other government pages and documents, each named under its sentence, quoted as written",
        },
        "rivers": rivers, "dams": dams, "districts": out_districts, "basins": out_basins,
        "quotes": [{k: q[k] for k in ("id", "district", "source", "quote", "url", "updated", "dated", "note") if k in q} for q in quotes],
    }


def main(argv: list[str]) -> None:
    quotes = json.loads(QUOTES.read_text())
    offline = Path(argv[argv.index("--offline") + 1]) if "--offline" in argv else None
    missing = check_quotes(quotes, offline)
    if missing:
        for q in missing:
            print(f"NOT ON ITS PAGE: {q['quote'][:90]}  <{q['url']}>")
        raise SystemExit(f"{len(missing)} quotes could not be confirmed; nothing written")
    data = build(quotes)
    out = PACK / "geography.json"
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(f"all {len(quotes)} quotes confirmed on their pages{' (saved copies)' if offline else ''}")
    print(f"{len(data['rivers'])} river pages ({sum(1 for r in data['rivers'] if r['quotes'])} with a description), {len(data['dams'])} dams "
          f"({sum(1 for d in data['dams'] if d['river_slug'])} linked to a river page), {len(data['districts'])} districts, {len(data['basins'])} basins; "
          f"{out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main(sys.argv[1:])
