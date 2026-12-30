"""Retain source rail nodes for the Quebec yard and its CN/JL05 connection.

Usage: sourceYard.py STATION.osm ROUTE.osm MAIN-CHAIN.json CN-CHAIN.json
The inputs are retained licensed OSM extracts, not a regenerated alignment.
"""
import hashlib
import json
import math
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

root = Path(__file__).resolve().parents[3]
station_path, route_path, main_path, cn_path = map(Path, sys.argv[1:])
node, way = {}, {}
for path in (station_path, route_path):
    tree = ET.parse(path).getroot()
    for element in tree:
        target = node if element.tag == 'node' else way if element.tag == 'way' else None
        if target is None:
            continue
        old = target.get(element.attrib['id'])
        if old is None or int(element.attrib.get('version', 0)) >= int(old.attrib.get('version', 0)):
            target[element.attrib['id']] = element
main = json.loads(main_path.read_text())
cn = json.loads(cn_path.read_text())
# Peer controls use native X=left, Z=along+2; source rows use [along,left].
axis = [[p[1] - 2, p[0]] for p in main['points']]
bearing = math.radians(164.2)
fe, fn = math.sin(bearing), math.cos(bearing)
kx = 6371008.8 * math.pi / 180 * math.cos(math.radians(46.8187093))
ky = 6371008.8 * math.pi / 180

def local(n):
    e = (float(n.attrib['lon']) + 71.2144405) * kx
    north = (float(n.attrib['lat']) - 46.8187093) * ky
    return [e * fe + north * fn, -e * fn + north * fe]


def off(p, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz or 1)))
    return math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t)


cells = {}
for a, b in zip(axis, axis[1:]):
    for i in range(math.floor((min(a[0], b[0]) - 120) / 250), math.floor((max(a[0], b[0]) + 120) / 250) + 1):
        for j in range(math.floor((min(a[1], b[1]) - 120) / 250), math.floor((max(a[1], b[1]) + 120) / 250) + 1):
            cells.setdefault((i, j), []).append((a, b))


def beside(p):
    return any(off(p, a, b) <= 120 for a, b in cells.get((math.floor(p[0] / 250), math.floor(p[1] / 250)), []))


raw, uses = [], {}
for w in way.values():
    tags = {t.attrib['k']: t.attrib['v'] for t in w.findall('tag')}
    # These four covered station roads were formerly omitted in favour of the
    # generic hub. They end under the real canopy, rather than underground.
    platform_road = w.attrib['id'] in ('510228034', '510228035', '510228036', '510228037')
    if tags.get('railway') not in ('rail', 'narrow_gauge') or (tags.get('tunnel') == 'yes' and not platform_road):
        continue
    ids = [int(n.attrib['ref']) for n in w.findall('nd')]
    if len(ids) < 2 or any(str(n) not in node for n in ids):
        continue
    points = [local(node[str(n)]) for n in ids]
    row = {'id': 'way/' + w.attrib['id'], 'version': w.attrib.get('version'), 'timestamp': w.attrib.get('timestamp'), 'kind': tags['railway'], 'tags': tags, 'nodes': ids, 'points': points}
    raw.append(row)
    for n in ids:
        uses[n] = uses.get(n, 0) + 1


def simplify(points, a, b):
    if b - a < 2:
        return [a, b]
    k = max(range(a + 1, b), key=lambda i: off(points[i], points[a], points[b]))
    if off(points[k], points[a], points[b]) <= .3:
        return [a, b]
    return simplify(points, a, k)[:-1] + simplify(points, k, b)


forced = set(cn['ways']) | set(main['ways'])
connections = set(cn['nodes'])
distance = 0
for i, n in enumerate(main['nodes']):
    if i:
        distance += math.dist(axis[i-1], axis[i])
    if distance <= 8250:
        connections.add(n)
crossings = {int(n) for n,e in node.items() if any(t.attrib.get('k') == 'railway' and t.attrib.get('v') == 'railway_crossing' for t in e.findall('tag'))}
connections -= crossings
rows = []
for r in raw:
    points, ids = r['points'], r['nodes']
    dense = [p for a, b in zip(points, points[1:]) for p in ([a] + [[a[0] + (b[0] - a[0]) * k / max(1, math.ceil(math.dist(a, b) / 50)), a[1] + (b[1] - a[1]) * k / max(1, math.ceil(math.dist(a, b) / 50))] for k in range(1, max(1, math.ceil(math.dist(a, b) / 50)))] )] + [points[-1]]
    # Nearby lines that cross at a diamond do not become branches of this
    # route. Outside the station retain only an actual shared-node connection
    # of the evidenced CN/VIA pair, never every rail in a geometric corridor.
    adjacent = any(n in connections for n in ids) and any(beside(p) for p in dense)
    if int(r['id'][4:]) not in forced and not adjacent and not any(math.hypot(*p) <= 2000 for p in dense):
        continue
    knots = [0] + [i for i in range(1, len(ids) - 1) if uses[ids[i]] > 1 or any(t.attrib.get('k')=='railway' and t.attrib.get('v')=='level_crossing' for t in node[str(ids[i])].findall('tag'))] + [len(ids) - 1]
    keep = sorted(set(i for a, b in zip(knots, knots[1:]) for i in simplify(points, a, b)))
    tags = r.pop('tags')
    r.pop('points'); r.pop('nodes')
    r.update(local=[points[i] for i in keep], nodes=[ids[i] for i in keep], service=tags.get('service'), usage=tags.get('usage'), gauge=tags.get('gauge'), electrified=tags.get('electrified'), bridge=tags.get('bridge'), layer=tags.get('layer'), covered=tags.get('covered'))
    rows.append(r)
rows.sort(key=lambda r: int(r['id'][4:]))
body = {'attribution': '© OpenStreetMap contributors', 'license': 'ODbL-1.0', 'sourceInputs': [{'sha256': hashlib.sha256(p.read_bytes()).hexdigest(), 'filename': p.name} for p in (station_path, route_path, main_path, cn_path)], 'frame': {'origin': [46.8187093, -71.2144405], 'travelBearingDeg': 164.2, 'axes': ['along', 'left']}, 'selection': 'Mapped active station rails within 2000 m and actual shared-node branches of the evidenced pair to its 8250 m merge boundary, excluding railway_crossing diamonds; complete ordered main and CN/JL05 source chains retained. Shared source nodes survive 0.3 m simplification. Main-chain retention is correspondence data, not permission to emit a duplicate running line.', 'railY': None, 'rails': rows, 'mainWays': sorted(set(main['ways'])), 'mainNodes': main['nodes'], 'mainPoints': axis, 'passingWays': cn['ways'], 'passingNodes': cn['nodes'], 'passingPoints': [[p[1] - 2, p[0]] for p in cn['points']]}
out = root / 'docs/landscape/stations/rail-network/quebec-city.json'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(body, separators=(',', ':'), ensure_ascii=False) + '\n')
print(json.dumps({'rails': len(rows), 'passingEdges': len(cn['ways']), 'mainEdges': len(main['ways']), 'bytes': out.stat().st_size, 'sha256': hashlib.sha256(out.read_bytes()).hexdigest()}))
