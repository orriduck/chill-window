"""The line from Boston South to Portland on the tracks of OpenStreetMap (ODbL): plan.json, and the places of its
stops in sites.json, both in src/world/boston/portland. A new stop needs name, source, lat, lon, leg and pack there.

  python3 tools/station-refs/portland/line.py      # needs osmium-tool and the state files that towns.mjs --fetch loads

The shortest way that a train can run, by the turn at each switch, with one change of ends. South and North Station
have no direct link. The Grand Junction leaves the main line at Allston and faces west there, so the train changes ends
on that track. Then the train runs by Cambridge, Reading and Lowell Junction.
"""
import heapq
import json
import math
import subprocess
from collections import defaultdict
from pathlib import Path

from downeaster import distance, read

CACHE = Path('.cache/geofabrik')
OUT = Path('src/world/boston/portland')
# Track 4 of South Station towards Allston, the two sides of the switch of the Grand Junction, and the Portland stop.
START = (7439519663, 3285237898)
SWITCH, PORTLAND = 7096813791, 2702922008
# The front of the train stands here while it changes ends.
STAND = 566526644
MAX_TURN = 40
# A yard track, a siding or a crossover counts this many times its length.
SERVICE = 4


def rails():
    parts = []
    for state in ['massachusetts', 'new-hampshire', 'maine']:
        parts.append(CACHE/f'{state}-rail.osm.pbf')
        subprocess.run(['osmium', 'tags-filter', '-O', '-o', parts[-1], CACHE/f'{state}.osm.pbf', 'w/railway=rail'], check=True)
    subprocess.run(['osmium', 'merge', '-O', '-o', CACHE/'rail.osm.pbf', *parts], check=True)
    return read('cat', CACHE/'rail.osm.pbf')


points, nodes, ways = rails()
graph = defaultdict(dict)
for way, (tags, ids) in ways.items():
    for a, b in zip(ids, ids[1:]):
        graph[a][b] = graph[b][a] = way


def heading(a, b):
    (y, x), (v, u) = points[a], points[b]
    return math.atan2((u-x)*math.cos(math.radians(y)), v-y)


def turn(a, b, c):
    d = heading(b, c)-heading(a, b)
    return abs(math.degrees(math.atan2(math.sin(d), math.cos(d))))


def run(first, goal):
    """The way of a train that stands on the edge `first`."""
    queue, back = [(0, first, None)], {}
    while queue:
        cost, edge, came = heapq.heappop(queue)
        if edge in back:
            continue
        back[edge] = came
        a, b = edge
        if b == goal:
            path = [b]
            while edge:
                path.append(edge[0])
                edge = back[edge]
            return path[::-1]
        for c, way in graph[b].items():
            if c != a and turn(a, b, c) < MAX_TURN:
                factor = SERVICE if 'service' in ways[way][0] else 1
                heapq.heappush(queue, (cost+factor*distance(points[b], points[c]), (b, c), edge))
    raise ValueError(f'No way from {first} to {goal}')


def ahead(a, b):
    """Straight on to the end of the track."""
    path = []
    while True:
        after = sorted((turn(a, b, c), c) for c in graph[b] if c != a)
        if not after or after[0][0] >= MAX_TURN:
            return path
        a, b = b, after[0][1]
        path.append(b)


out = run(START, SWITCH)
out += ahead(out[-2], out[-1])
north = run((out[out.index(SWITCH)+1], SWITCH), PORTLAND)[1:]
last = json.loads((OUT/'coast.json').read_text())['points'][0][0]
assert last in north and STAND in out
north += ahead(north[-2], north[-1])[:3]

chain, spans, crossings = 0, [], []
for i, (a, b) in enumerate(zip(north, north[1:])):
    way = graph[a][b]
    tags = ways[way][0]
    if not spans or spans[-1][0] != way:
        spans.append([way, round(chain, 2), tags.get('bridge', 'no') != 'no'])
    if nodes.get(a, {}).get('railway') in ('level_crossing', 'crossing'):
        crossings.append([a, round(chain, 2)])
    chain += distance(points[a], points[b])

common = json.loads((OUT/'common.json').read_text())
rows = common['west']['points']
ids = [r[0] for r in rows]
cut = max(ids.index(n) for n in out if n in ids)
common['west']['points'] = rows[:cut+1]
west = out[out.index(ids[cut]):]
row = lambda n: [n, *points[n]]
(OUT/'common.json').write_text(json.dumps(common, separators=(',', ':'))+'\n')
(OUT/'plan.json').write_text(json.dumps(dict(
    source='© OpenStreetMap contributors, ODbL 1.0', fork=SWITCH, stop=STAND, ptc=PORTLAND,
    west=[row(n) for n in west], north=[row(n) for n in north], spans=spans, crossings=crossings), separators=(',', ':'))+'\n')


def along(track, lat, lon):
    """Metres from the start of the track to the point nearest to a place, that point, and how far away it is."""
    k, best, s = math.cos(math.radians(lat)), (math.inf,), 0
    for a, b in zip(track, track[1:]):
        ax, ay, bx, by = [(p[1]-lon)*k*111195 if i % 2 == 0 else (p[0]-lat)*111195 for p in (a, b) for i in (0, 1)]
        size = math.hypot(bx-ax, by-ay)
        u = max(0, min(1, -(ax*(bx-ax)+ay*(by-ay))/size**2))
        off = math.hypot(ax+u*(bx-ax), ay+u*(by-ay))
        if off < best[0]:
            best = off, s+u*distance(a, b), a[0]+u*(b[0]-a[0]), a[1]+u*(b[1]-a[1])
        s += distance(a, b)
    return best


start = [r[1:] for r in rows[:cut]]+[points[n] for n in west[:west.index(SWITCH)+1]]
toe = 1228.343-34+sum(distance(a, b) for a, b in zip(start, start[1:]))
sites = []
for site in json.loads((OUT/'sites.json').read_text()):
    if site['leg'] == 'north':
        coast = json.loads((OUT/'coast.json').read_text())['points'] if site.get('coast') else None
        off, at, lat, lon = along([p[1:] for p in coast] if coast else [points[n] for n in north], site.get('trackLat', site['lat']), site.get('trackLon', site['lon']))
        if off > 60:
            continue
        before = along([points[n] for n in north], *coast[0][1:])[1] if coast else 0
        # The layout of a finished stop counts from its track point, so that point stays.
        site |= dict(d=round(toe-before-at, 3), trackLat=site.get('trackLat', round(lat, 7)), trackLon=site.get('trackLon', round(lon, 7)))
    elif site['d'] > toe:
        continue
    sites.append(site)
(OUT/'sites.json').write_text('[\n'+',\n'.join(json.dumps(x, separators=(',', ':')) for x in sorted(sites, key=lambda x: -x['d'] if x['leg'] == 'north' else x['d']-1e6))+'\n]\n')
km = lambda path: sum(distance(points[a], points[b]) for a, b in zip(path, path[1:]))/1000
print(f'to the switch {km(out[:out.index(SWITCH)+1]):.2f} km, on to Portland {km(north[:north.index(PORTLAND)+1]):.2f} km, {sum(s[2] for s in spans)} bridges, {len(crossings)} crossings')
seen = []
for a, b in zip(north, north[1:]):
    t = ways[graph[a][b]][0]
    name = f"{t.get('name', '-')}{' ('+t['service']+')' if 'service' in t else ''}"
    if not seen or seen[-1][0] != name:
        seen.append([name, 0])
    seen[-1][1] += distance(points[a], points[b])/1000
print('; '.join(f'{n} {k:.1f} km' for n, k in seen if k > .2))
