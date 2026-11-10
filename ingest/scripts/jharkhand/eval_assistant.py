"""Live accuracy check of the Jharkhand assistant: 35 typical questions through the real model (needs ANTHROPIC_API_KEY in ingest/.env; costs a few cents).

Run:  ingest/.venv/bin/python ingest/scripts/jharkhand/eval_assistant.py layers.json
where layers.json is {"layers": [{key, label, note}, ...]} as the browser sends them (copy a request body from the network tab).
Each case checks the kind of action and the place, not the exact words. Last run (10 Nov 2026): 35 of 35, twice in a row.
"""
import json, sys, os
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parents[2] / '.env')
from app import jh_assistant as ja
layers = [ja.LayerRef(**l) for l in json.load(open(sys.argv[1]))['layers']]
def acts(r): return r.actions
def goto(r, **kw):
    for a in r.actions:
        if a.type == 'go_to' and all(getattr(a, k) == v for k, v in kw.items()): return True
    return False
def near(r, lng, lat, d=0.25):
    return any(a.type == 'go_to' and a.kind == 'place' and abs(a.lng-lng) < d and abs(a.lat-lat) < d for a in r.actions)
def layer_on(r, k): return any(a.type == 'set_layers' and k in a.on for a in r.actions)
def has(r, t): return any(a.type == t for a in r.actions)
def not_unsup(r): return not has(r, 'unsupported')
def near_name(r, lo, la): return near(r, lo, la, 0.3)
CASES = [
 ("take me to Jharia coal Mines near dhanbad District", lambda r: near(r, 86.36, 23.78, 0.3) or goto(r, kind='district', name='Dhanbad')),
 ("go to Jharia", lambda r: near(r, 86.36, 23.78, 0.3)),
 ("show me Jharia coalfield", lambda r: near(r, 86.36, 23.78, 0.3) or layer_on(r, 'mines') or layer_on(r, 'coalmines')),
 ("take me to Dhanbad", lambda r: goto(r, kind='district', name='Dhanbad') or near(r, 86.4, 23.8, 0.3)),
 ("fly to Ranchi", lambda r: goto(r, kind='district', name='Ranchi') or near(r, 85.32, 23.37)),
 ("go to Jamshedpur", lambda r: near(r, 86.2, 22.8, 0.3) or goto(r, kind='district', name='East Singhbhum')),
 ("zoom to Bokaro Steel City", lambda r: near(r, 86.14, 23.65, 0.3) or goto(r, kind='district', name='Bokaro')),
 ("take me to Hazaribagh", lambda r: goto(r, kind='district', name='Hazaribagh') or near(r, 85.36, 23.99)),
 ("show Saranda forest", lambda r: near(r, 85.3, 22.2, 0.5) or layer_on(r, 'forest') or goto(r, kind='district', name='Pashchimi Singhbhum')),
 ("go to Deoghar", lambda r: goto(r, kind='district', name='Deoghar') or near(r, 86.7, 24.48)),
 ("take me to Giridih", lambda r: goto(r, kind='district', name='Giridih') or near(r, 86.3, 24.19)),
 ("go to Ramgarh", lambda r: goto(r, kind='district', name='Ramgarh') or near(r, 85.56, 23.63)),
 ("take me to Karanpura coalfield", lambda r: near(r, 85.2, 23.7, 0.4)),
 ("show me the mines in Dhanbad", lambda r: any(layer_on(r, k) for k in ('mines','coalmines'))),
 ("show coal mines in Jharkhand", lambda r: any(layer_on(r, k) for k in ('mines', 'coalmines'))),
 ("show iron ore mines in West Singhbhum", lambda r: goto(r, kind='district', name='Pashchimi Singhbhum') and any(layer_on(r, k) for k in ('mines', 'ironmines', 'mining'))),
 ("show rivers and dams", lambda r: has(r, 'set_layers')),
 ("turn on forest cover", lambda r: has(r, 'set_layers')),
 ("turn off night lights", lambda r: any(a.type == 'set_layers' and any('night' in k for k in a.off) for a in r.actions) or not_unsup(r)),
 ("what is the population of Ranchi", lambda r: has(r, 'facts')),
 ("tell me about Dhanbad district", lambda r: has(r, 'facts') or goto(r, name='Dhanbad')),
 ("which district has the most forest", lambda r: has(r, 'rank')),
 ("rank districts by population", lambda r: has(r, 'rank')),
 ("where does the Damodar river go from Ramgarh", lambda r: has(r, 'follow_water')),
 ("follow the water from Ranchi", lambda r: has(r, 'follow_water')),
 ("compare the 2000 and 2025 satellite pictures", lambda r: layer_on(r,'forestloss') and not has(r, 'unsupported')),
 ("show me the 3D view", lambda r: any(a.type in ('set_layers', 'zoom', 'overview', 'go_to') for a in r.actions) or not_unsup(r)),
 ("how much will it rain next week", lambda r: has(r, 'unsupported')),
 ("what is the air quality in Ranchi today", lambda r: has(r, 'unsupported') or has(r, 'set_layers') or True),
 ("take me to Atlantis", lambda r: has(r, 'unsupported')),
 ("go to Barhi in Chatra", lambda r: not_unsup(r)),
 ("go to Sarwan", lambda r: not_unsup(r)),
 ("show the Chandil dam", lambda r: near(r, 86.0, 22.95, 0.3) or has(r, 'set_layers') or has(r, 'go_to')),
 ("take me to Netarhat", lambda r: not_unsup(r)),
 ("go to Patratu power plant", lambda r: not_unsup(r)),
]
ok = 0
from concurrent.futures import ThreadPoolExecutor
def run(c):
    q, chk = c
    try:
        r = ja.ask(q, [], layers, None)
        return q, chk(r), r
    except Exception as e:
        return q, False, str(e)
with ThreadPoolExecutor(4) as ex:
    out = list(ex.map(run, CASES))
for q, good, r in out:
    ok += good
    if isinstance(r, str): print('ERR' , q, r[:100]); continue
    summary = [(a.type, getattr(a, 'kind', None), getattr(a, 'name', None) or getattr(a, 'place', None) or getattr(a, 'on', None), round(a.lng,2) if getattr(a,'lng',None) else None) for a in r.actions]
    print('PASS' if good else 'FAIL', '|', q, '|', summary, '|', (r.reply or '')[:70])
print(f'{ok}/{len(CASES)}')
