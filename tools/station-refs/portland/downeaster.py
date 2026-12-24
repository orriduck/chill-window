"""Extract the Downeaster from a Maine Geofabrik PBF (OpenStreetMap, ODbL).
Run from the repo root. Requires osmium-tool. Coordinates are WGS84.
"""
import heapq
import json
import math
import re
import subprocess
from collections import defaultdict
from pathlib import Path

PBF = Path('.cache/geofabrik/maine.osm.pbf')
OUT = Path('src/world/boston/portland')
JUNCTION, FRE = 1870652839, 2446574840
BRK = 2702928772


def read(*args):
    rows = subprocess.check_output(['osmium', *args, '-f', 'opl'], text=True)
    points, nodes, ways = {}, {}, {}
    for line in rows.splitlines():
        fields = line.split()
        ident = int(fields[0][1:])
        raw = next(f[1:] for f in fields if f.startswith('T'))
        tags = {k: re.sub(r'%([0-9a-fA-F]+)%', lambda m: chr(int(m[1], 16)), v)
                for pair in raw.split(',') if pair for k, v in [pair.split('=', 1)]}
        if line[0] == 'n':
            points[ident] = [float(fields[-1][1:]), float(fields[-2][1:])]
            if tags:
                nodes[ident] = tags
        elif line[0] == 'w':
            ways[ident] = (tags, [int(x[1:]) for x in fields[-1][1:].split(',')])
    return points, nodes, ways


def distance(a, b):
    return 111195 * math.hypot(b[0]-a[0], (b[1]-a[1]) * math.cos(math.radians((a[0]+b[0])/2)))


def path(graph, points, start, target):
    queue, best, prev = [(0, start)], {start: 0}, {}
    while queue:
        cost, i = heapq.heappop(queue)
        if cost > best[i]:
            continue
        if i == target:
            result = [i]
            while result[-1] != start:
                result.append(prev[result[-1]])
            return result[::-1]
        for j in graph[i]:
            k = cost + distance(points[i], points[j])
            if k < best.get(j, math.inf):
                best[j], prev[j] = k, i
                heapq.heappush(queue, (k, j))
    raise ValueError('No connected main line')


def station(point, key):
    lat, lon = point
    cache = Path('.cache/portland-stations')
    cache.mkdir(parents=True, exist_ok=True)
    local = cache / (key+'.pbf')
    subprocess.run(['osmium', 'extract', '-O', '-b', f'{lon-.007},{lat-.005},{lon+.007},{lat+.005}',
                    '-o', local, PBF], check=True)
    p, _, w = read('cat', local)
    elements = [dict(type='way', id=i, tags=t, geometry=[dict(lat=p[n][0], lon=p[n][1]) for n in ids])
                for i, (t, ids) in w.items() if all(n in p for n in ids)]
    (cache/(key+'.json')).write_text(json.dumps(dict(elements=elements)))


def extract():
    p, n, w = read('tags-filter', PBF, 'w/railway=rail')
    graph = defaultdict(dict)
    for way, (t, ids) in w.items():
        if t.get('usage') != 'main' or 'service' in t:
            continue
        for i, j in zip(ids, ids[1:]):
            graph[i][j] = graph[j][i] = way
    ids = path(graph, p, JUNCTION, BRK)
    # Keep real track for the approach past the end of the platform and the sight line.
    # The straight continuation to the far side of Maine Street is scene
    # context at the terminus. Stop at the end of the Brunswick Branch.
    while ids[-1] != w[11411248][1][0]:
        a, b = ids[-2:]
        c, = [i for i, way in graph[b].items() if i != a and way in (1506412689, 11411248)]
        ids.append(c)
    s = [0.]
    for i, j in zip(ids, ids[1:]):
        s.append(s[-1]+distance(p[i], p[j]))
    spans = []
    for k, (i, j) in enumerate(zip(ids, ids[1:])):
        way = graph[i][j]
        t = w[way][0]
        if not spans or spans[-1][0] != way:
            spans.append([way, round(s[k], 2), int(t['maxspeed'].split()[0]), t.get('bridge') == 'yes'])
    crossings = [[i, round(a, 2)] for i, a in zip(ids, s) if n.get(i, {}).get('railway') in ('level_crossing', 'crossing')]
    data = dict(source='© OpenStreetMap contributors, ODbL 1.0', points=[[i, *p[i]] for i in ids],
                spans=spans, crossings=crossings)
    (OUT/'coast.json').write_text(json.dumps(data, separators=(',', ':'))+'\n')
    station(p[FRE], 'r2-freeport')
    station(p[BRK], 'r2-brunswick')
    print(len(ids), s[ids.index(FRE)], s[ids.index(BRK)], s[-1], crossings[-8:], spans[-6:])


if __name__ == '__main__':
    extract()
