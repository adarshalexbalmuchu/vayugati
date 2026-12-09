"""
Industrial units listed in the JSPCB city clean-air action plans (Ranchi, Jamshedpur; September 2021), read from the plan PDFs.

    python plan_units.py <ranchi.pdf> <jamshedpur.pdf> [out_dir]   (default: web/public/city-packs/jharkhand)

Needs `pdftotext` (poppler). The PDFs are not in the repo (sent by the owner); the output is city_plans.json and planunitoutlines.geojson there.
Names, addresses and products are copied as printed; the plan's own latitudes and longitudes are dropped (several are copied between firms).
A sector is our grouping of the printed product text, for browsing only.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path
from statistics import median


def _page(pdf: str, n: int) -> list[str]:
    return subprocess.run(['pdftotext', '-layout', '-f', str(n), '-l', str(n), pdf, '-'], capture_output=True, text=True, check=True).stdout.split('\n')


def _clean(s: str) -> str:
    return re.sub(r'\s+', ' ', s).strip()


# ---- Ranchi: one block of lines per row (cells are centred vertically), columns found from the "RANCHI" district cell -----------------

def ranchi_units(pdf: str) -> list[dict]:
    out: list[dict] = []
    for p in range(37, 43):
        blocks, cur = [], []
        for l in _page(pdf, p):
            if l.strip(): cur.append(l)
            elif cur: blocks.append(cur); cur = []
        if cur: blocks.append(cur)
        ds = [m.start(1) for b in blocks for l in b for m in [re.search(r'\s{3,}(RANCHI)\s{2,}', l)] if m]
        if not ds: continue
        d = median(ds)
        for b in blocks:
            num = None
            for l in b:
                m = re.match(r'^\s{0,8}(\d{1,3})\s{2,}\S', l)
                if m and m.start(1) < 10: num = int(m.group(1))
            if num is None: continue
            rec = {'n': num, 'name': '', 'address': '', 'product': ''}
            for l in b:
                for s in re.finditer(r'\S+(?: \S+)*', l):
                    o, t = s.start(), s.group(0)
                    if o < 10 and re.fullmatch(r'\d{1,3}', t): continue
                    if o < d - 40: rec['name'] += ' ' + t
                    elif o < d - 1: rec['address'] += ' ' + t
                    elif o < d + 4: pass
                    else: rec['product'] += ' ' + t
            out.append({k: (v if k == 'n' else _clean(v)) for k, v in rec.items()})
    return sorted(out, key=lambda o: o['n'])


# ---- Jamshedpur: row numbers sit on the first line of the row ---------------------------------------------------------------------------

def jamshedpur_units(pdf: str) -> list[dict]:
    rowre = re.compile(r'^\s{0,6}(\d{1,3})\s{2,}(\S.*)$')
    out: list[dict] = []
    last = 0
    for p in range(34, 42):
        lines = [l for l in _page(pdf, p) if l.strip()]
        firsts = []
        for l in lines:
            m = rowre.match(l)
            if m and last < int(m.group(1)) <= last + 3:
                parts = re.split(r'\s{2,}', l.strip()); pos = l.index(m.group(1)) + len(m.group(1)); offs = []
                for s in parts[1:]:
                    pos = l.index(s, pos); offs.append(pos); pos += len(s)
                firsts.append(offs)
        full = [x for x in firsts if len(x) >= 3]
        if not full: continue
        cols = [Counter(x[i] for x in full).most_common(1)[0][0] for i in range(3)]
        bounds = [(cols[0] + cols[1]) / 2, (cols[1] + cols[2]) / 2]
        cur = None
        for l in lines:
            m = rowre.match(l)
            if m and last < int(m.group(1)) <= last + 3:
                cur = {'n': int(m.group(1)), 'name': '', 'address': '', 'product': ''}; out.append(cur); last = cur['n']
                base = l.index(m.group(1)) + len(m.group(1)); body = l[base:]
            elif cur is None or re.match(r'^\s*(Sl\.|No\s*$|\.\s*$|Table 11|Industry Name|Figure|\d+\s*$|\(A\) MAJOR)', l): continue
            else: base = 0; body = l
            for s in re.finditer(r'\S+(?: \S+)*', body):
                o = base + s.start()
                cur['name' if o < bounds[0] else 'address' if o < bounds[1] else 'product'] += ' ' + s.group(0)
    for o in out:
        for k in ('name', 'address', 'product'): o[k] = _clean(o[k])
        # the plan's coordinates are dropped; what stays is what is printed besides them
        o['name'] = _clean(re.sub(r'\s*Lat\.?-?.*$', '', o['name']))
        o['name'] = _clean(re.sub(r'\s+22\.\d+ N.*$', '', o['name']))
        o['address'] = _clean(re.sub(r',?\s*Lat\.?-\s*', ' ', o['address']))
    if out and out[-1]['n'] == 90:
        out[-1]['name'] = 'M/s Tata Steel Ltd. (Tube Division)'   # the text of the next section ran into this row's cell
    return out


# ---- sectors: our grouping of the printed product text, for browsing --------------------------------------------------------------------

SECTORS = [
    ('Power', r'power plant|electricity|\bMW\b'),
    ('Cement and concrete', r'ready mix|cement concrete|concrete mix|PSC cement|ppc cement'),
    ('Waste processing', r'pyrolysis|waste plastic|tyre and rubber|reclam|reclaim'),
    ('Steel, metal and foundry', r'steel|iron|foundry|forge|ingot|rolling mill|galvani|wire|casting|smelting|copper|zinc|tube|axle|nails|bolts|metal|briquette|spring|cylinders|drum|coil|cylinder block|slitting'),
    ('Ceramics and refractories', r'ceramic|refractor|glass mold'),
    ('Chemicals, explosives and fuel', r'explosive|emulsion|ammonia|chemical|paint|coal tar|oil depot|petroleum|oxygen|nitrogen|\bgas|desulph|pigment|iron ox|lubricant|\boil\b'),
    ('Stone and minerals', r'stone|mineral|granite|marble'),
    ('Food and mills', r'rice|flour|food|bakery|bakers|dairy|confection|poultry|feed|bottling|slaughter|oil mill|agro'),
    ('Plastics and rubber', r'plastic|polymer|rubber|\bpvc\b|polypack|carry bags|retread|\btyre'),
    ('Engineering and vehicles', r'engineering|machin|auto|engine|vehicle|locomotive|transformer|radiator|workshop|switch|electric'),
    ('Railways, water and sewage', r'railway|siding|goods shed|sewage|\bSTP\b|water|treated'),
    ('Hotels, housing and shops', r'rooms|hotel|mall|housing|flat|lodging|boarding'),
    ('Chemicals, explosives and fuel', r'detergent'),
]
# printed words that would send a row to the wrong group (a glue is not cement; a conveyor cord is not metal)
OVERRIDES = {('Jamshedpur', 15): 'Engineering and vehicles', ('Jamshedpur', 68): 'Engineering and vehicles', ('Jamshedpur', 54): 'Food and mills',
             ('Jamshedpur', 80): 'Steel, metal and foundry', ('Jamshedpur', 46): 'Engineering and vehicles', ('Jamshedpur', 27): 'Hotels, housing and shops', ('Jamshedpur', 51): 'Chemicals, explosives and fuel',
             ('Jamshedpur', 62): 'Engineering and vehicles',
             ('Ranchi', 18): 'Chemicals, explosives and fuel', ('Ranchi', 5): 'Steel, metal and foundry', ('Ranchi', 63): 'Waste processing',
             ('Ranchi', 52): 'Waste processing', ('Ranchi', 78): 'Plastics and rubber', ('Ranchi', 79): 'Railways, water and sewage'}


def sector(city: str, n: int, name: str, product: str) -> str:
    if (city, n) in OVERRIDES: return OVERRIDES[(city, n)]
    # the printed product decides; the name is used only when the product says nothing usable
    for text in (product, name):
        for label, pat in SECTORS:
            if re.search(pat, text, re.I): return label
    return 'Other'


# ---- what is typed from the plans and from PRANA (checked against the pages, 8-9 Dec 2026) --------------------------------------------

PM10_YEARS = ['2017-18', '2018-19', '2019-20', '2020-21', '2021-22', '2022-23', '2023-24', '2024-25', '2025-26']
# PRANA (CPCB) city page, chart "Annual data of PM10 since 2018", read in a browser as a visitor on 8 Dec 2026; ug/m3
PM10 = {
    'Dhanbad': [315, 252, 211, 198, 235, 203, 144, 171, 135],
    'Ranchi': [141, 116, 108, 105, 110, 107, 107, 107, 109],
    'Jamshedpur': [135, 121, 138, 96, 110, 126, 130, 144, 132],
}
PM10_LIMIT = 60  # the national yearly standard for PM10, ug/m3 (NAAQS)

PLANS = {
    'Ranchi': {
        'district': 'Ranchi',
        'monitor_rows': {'live': [['The plan says are needed', 5, 'needed'], ['The plan listed', 1, 'listed']],
                         'manual': [['The plan says are needed', 3, 'needed'], ['The plan listed', 2, 'listed']]}, 'city': 'Ranchi',
        'plan': 'Comprehensive Clean Air Action Plan, Ranchi (Jharkhand State Pollution Control Board, September 2021)',
        'short': 'the 2021 clean-air plan',
        'monitors': "Ranchi's clean-air plan (JSPCB, September 2021) says the city needs at least 5 live monitors and 3 manual ones. "
                    "At that time it listed 1 live monitor (Van Bhawan) and 2 manual ones (Albert Ekka Chowk and Birsa Chowk).",
        'places_table': 'Table 17',
        'places': [
            ['Traffic congestion', 'Shajanand Chowk, Kutchary Chowk, Lalpur Chowk, Kantatoli Chowk, Karbala Chowk, Ratu road Chowk, Argora Chowk'],
            ['Construction and demolition', 'Smart city site, Morhabadi area, Bariyatu, Kantatoli'],
            ['Pothole patches of roads', 'Kantatoli, Ratu road, Railway Station road, Morhabadi area'],
            ['Parking in non-designated areas', 'Main road, daily market, upper bazaar'],
            ['Brick kilns', 'Boreya, Rukka, Namkum'],
            ['Stone crushers', 'Ormanjhi, Namkom'],
            ['Residential complexes with no green space', 'Hinoo, Lalpur area, Mahatma Gandhi road'],
            ['Polluting industries', 'HEC, Usha Martin, rice mills, stone mining and crushers'],
            ['Cooking and burning fossil fuel', 'Sub-urban area of Ranchi'],
        ],
        'units_table': 'Table 11', 'units_area': 'in and around the Ranchi Municipal Corporation area',
    },
    'Purbi Singhbhum': {
        'district': 'Purbi Singhbhum',
        'monitor_rows': {'live': [['The plan says are needed', 5, 'needed'], ['The plan listed', 0, 'listed']],
                         'manual': [['The plan says are needed', 3, 'needed'], ['The plan listed', 2, 'listed']]}, 'city': 'Jamshedpur',
        'plan': 'Comprehensive Clean Air Action Plan, Jamshedpur (Jharkhand State Pollution Control Board, September 2021)',
        'short': 'the 2021 clean-air plan',
        'monitors': "Jamshedpur's clean-air plan (JSPCB, September 2021) says the city needs at least 5 live monitors and 3 manual ones. "
                    "It then listed no live monitor and 2 manual ones (Bistupur and Golmuri).",
        'places_table': 'Table 12',
        'places': [
            ['Traffic congestion', 'Bhalubasa Chowk, Adityapur, Mango Chowk and Bus Stand, Sakchi, Jugsalai, Tatanagar Railway Station Road, Bistupur'],
            ['Construction and demolition', 'Baridih, Mango, Sakchi, Bistupur, Adityapur and Gamharia region'],
            ['Commercial vehicles more than 15 years old', 'Mango, Jugsalai, Golmuri, Sakchi'],
            ['Pothole patches of roads', 'Mango, Jugsalai, Sakchi, Bistupur, Gobindpur, Bagbera area'],
            ['Parking in non-designated areas', 'Adityapur, Mango'],
            ['Brick kilns', 'Periphery of the city area'],
            ['Stone crushers', 'Outskirts of the city area'],
            ['Residential complexes with no green space', 'Baridih, Mango region, Bistupur, Bagbera area, Gobindpur'],
            ['Polluting industries', 'Adityapur region'],
            ['Cooking and burning fossil fuel', 'Mango, Golmuri, Gobindpur'],
        ],
        'units_table': 'Table 11', 'units_area': 'in the Jamshedpur agglomeration area',
    },
    'Dhanbad': {
        'district': 'Dhanbad',
        'monitor_rows': {'live': [['The plan listed', 1, 'listed'], ['The plan said would follow', 4, 'needed']],
                         'manual': [['The plan listed', 5, 'listed']]}, 'city': 'Dhanbad',
        'plan': 'Action Plan for Dhanbad (Government of Jharkhand, written in 2019-20)',
        'short': 'the Dhanbad action plan',
        'monitors': "Dhanbad's action plan (written in 2019-20) lists 5 manual monitors and 1 live monitor, at Digwadih. "
                    "It says 4 more live ones would follow: two sanctioned by the ministry, one shared with the Central Pollution Control Board and one from the national clean-air fund.",
        'places_table': 'the table of sources',
        'places': [
            ['Traffic congestion', 'Bank More, Station road, Steel gate, Hirapur, Saraidhela'],
            ['Construction and demolition', 'Saraidhela, Barwadda, Steel gate'],
            ['Open-cast mining and coal carried in uncovered vehicles', 'Barora, Block-II, Govindpur, Katras, Sijua, Kusunda, Bastacolla, Putki Balihari, Eastern Jharia, Lodna, Western Jharia, Chanch Victoria areas of BCCL'],
            ['Pothole patches of roads', 'Kusunda, near Hirak more'],
            ['Parking in non-designated areas', 'Bank More, Hirapur, Court more, Jharia, Shramik Chowk'],
            ['Brick kilns', 'Rajganj-Tetulmari-Mahuda'],
            ['Stone crushers', 'Bagsuma and Rangdih (Govindpur), Moko (Baliapur)'],
            ['Residential complexes with no green space', 'Hirapur, Jharudih, Steel Gate, Jai Prakash Nagar, Bank More, Rangatand, Dhowatand'],
            ['Polluting industries', 'Coal mines, Hard Coke (Govindpur), Soft Coke (Govindpur)'],
            ['Burning fossil fuel for cooking', 'Telipara, Damodarpur, Jharia'],
        ],
    },
}


# ---- outlines: only the units that could be tied to a mapped outline, by name and by where it is (checked 9 Dec 2026) ---------------------------
# unit row of the plan -> the outline it stands on. OpenStreetMap ids come from data/jharkhand/processed/state_sources_osm.geojson; the three
# Global Energy Monitor works are the outline files already on the map. The plan's own coordinates are not used (several are copied between firms).
REPO = Path(__file__).resolve().parents[3]
UNIT_SITES = {
    ('Ranchi', 1): ('osm', 91661220), ('Ranchi', 2): ('osm', 91661220), ('Ranchi', 3): ('osm', 91661220),                    # H.E.C., Dhurwa
    ('Ranchi', 4): ('osm', 176162272), ('Ranchi', 5): ('osm', 176162272), ('Ranchi', 6): ('osm', 176162272),                # Usha Martin, Tatisilwai
    ('Purbi Singhbhum', 15): ('osm', 343047126),                                                                          # TRF, Burmamines
    ('Purbi Singhbhum', 90): ('osm', 343055264),                                                                          # Tata Steel Tube Division, Burmamines
    ('Purbi Singhbhum', 77): ('file', 'steelplantoutlines', 'way/60260584'),                                              # Tata Steel works, Sakchi
    ('Purbi Singhbhum', 83): ('file', 'cementplantoutlines', 'way/117479945'),                                            # Nuvoco, Jojobera
    ('Purbi Singhbhum', 84): ('file', 'coalplantoutlines', 'way/661056838'),                                              # Tata Power, Jojobera (547.5 MW as printed)
}


SITE_NAMES = {
    'osm 91661220': 'Heavy Engineering Corporation, Dhurwa', 'osm 176162272': 'Usha Martin works, Tatisilwai', 'osm 343047126': 'TRF Limited, Burmamines',
    'osm 343055264': 'Tata Steel Tube Division, Burmamines', 'way/60260584': 'Tata Steel works, Sakchi', 'way/117479945': 'Nuvoco Vistas cement plant, Jojobera',
    'way/661056838': 'Tata Power power plant, Jojobera',
}


def outlines(units: dict[str, list[dict]]) -> dict:
    """One feature per works (HEC stands for three rows of the plan); each lists the plan rows that are on it."""
    osm = {f['properties']['osm_id']: f for f in json.loads((REPO / 'data/jharkhand/processed/state_sources_osm.geojson').read_text(encoding='utf8'))['features'] if f['properties'].get('osm_id')}
    files: dict[str, dict] = {}
    works: dict[tuple[str, str], dict] = {}
    for (district, n), site in UNIT_SITES.items():
        unit = next(u for u in units[district] if u['n'] == n)
        if site[0] == 'osm':
            geom, ref = osm[site[1]]['geometry'], f'osm {site[1]}'
        else:
            fc = files.setdefault(site[1], json.loads((REPO / f'web/public/city-packs/jharkhand/{site[1]}.geojson').read_text(encoding='utf8')))
            geom, ref = next((f['geometry'], site[2]) for f in fc['features'] if f['properties'].get('osm') == site[2])
        w = works.setdefault((district, ref), {'type': 'Feature', 'geometry': geom, 'properties': {'district': district, 'osm': ref, 'plan': PLANS[district]['plan'], 'units': []}})
        w['properties']['units'].append({k: unit[k] for k in ('n', 'name', 'address', 'product')})
    for w in works.values():
        w['properties']['name'] = SITE_NAMES[w['properties']['osm']]
    return {'type': 'FeatureCollection', 'features': list(works.values())}


def build(ranchi_pdf: str, jam_pdf: str) -> dict:
    units = {'Ranchi': ranchi_units(ranchi_pdf), 'Purbi Singhbhum': jamshedpur_units(jam_pdf)}
    for key, rows in units.items():
        for o in rows: o['sector'] = sector(PLANS[key]['city'], o['n'], o['name'], o['product'])
    doc = {'pm10': {'years': PM10_YEARS, 'limit': PM10_LIMIT,
                    'source': 'PRANA (Central Pollution Control Board), city page, read 8 December 2026'},
           'districts': {}}
    for key, plan in PLANS.items():
        entry = {**plan, 'pm10': PM10[plan['city']]}
        if key in units:
            for o in units[key]:
                site = UNIT_SITES.get((key, o['n']))
                if site:
                    o['outline'] = True
                    o['site'] = SITE_NAMES[f'osm {site[1]}' if site[0] == 'osm' else site[2]]
            entry['units'] = units[key]
        doc['districts'][key] = entry
    return doc


if __name__ == '__main__':
    if len(sys.argv) < 3: sys.exit(__doc__)
    doc = build(sys.argv[1], sys.argv[2])
    out = Path(sys.argv[3] if len(sys.argv) > 3 else REPO / 'web/public/city-packs/jharkhand')
    (out / 'city_plans.json').write_text(json.dumps(doc, indent=1, ensure_ascii=False), encoding='utf8')
    (out / 'planunitoutlines.geojson').write_text(json.dumps(outlines({k: v['units'] for k, v in doc['districts'].items() if 'units' in v}), separators=(',', ':'), ensure_ascii=False), encoding='utf8')
    for key, d in doc['districts'].items():
        print(key, len(d.get('units', [])), 'units', dict(Counter(o['sector'] for o in d.get('units', [])).most_common(4)))
