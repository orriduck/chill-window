# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "matplotlib"]
# ///
"""Level crossings, bridges and water from Allston to Portland, from OpenStreetMap (ODbL). Run after ground.py north.

  uv run tools/station-refs/portland/features.py   # -> northFeatures.json
"""
import json
import math
import subprocess
from collections import defaultdict
from pathlib import Path

import numpy as np
from matplotlib.path import Path as Outline
import contourpy

from downeaster import OUT, distance, read

name = 'north'
STATES = ['massachusetts', 'new-hampshire', 'maine']
line = json.loads((OUT/'plan.json').read_text())
rows = line['north']
grid = json.loads((OUT/'northGround.json').read_text())
nodes = {i: (lat, lon) for i, lat, lon in rows}
places = [(lat, lon) for _, lat, lon in rows]
chain = np.cumsum([0]+[distance(a, b) for a, b in zip(places, places[1:])])
cache, raw = Path('.cache/3dep'), Path('.cache/geofabrik')
REACH, CELL, PIECE, TIDE = 180, 2, 400, -.7

# One box for each 4 km keeps the extract small.
boxes = []
for k in range(0, int(chain[-1]), 4000):
    near = np.array([p for p, s in zip(places, chain) if k-500 <= s <= k+4500])
    if len(near):
        (s, w), (n, e) = near.min(0)-[.004, .005], near.max(0)+[.004, .005]
        boxes.append(f'{w},{s},{e},{n}')
parts = []
for state in STATES:
    small = cache/f'{name}-{state}.osm.pbf'
    subprocess.run(['osmium', 'tags-filter', '-O', '-o', small, raw/f'{state}.osm.pbf', 'w/highway', 'wr/natural=water', 'wr/waterway=riverbank'], check=True)
    parts.append(small)
merged, local = cache/f'{name}-all.osm.pbf', cache/f'{name}-near.osm.pbf'
subprocess.run(['osmium', 'merge', '-O', '-o', merged, *parts], check=True)
config = cache/f'{name}-area.json'
rings = [[[float(v) for v in (b[i], b[j])] for i, j in ((0, 1), (2, 1), (2, 3), (0, 3), (0, 1))] for b in (box.split(',') for box in boxes)]
config.write_text(json.dumps(dict(directory=str(cache.resolve()), extracts=[dict(output=local.name, multipolygon=[[r] for r in rings])])))
subprocess.run(['osmium', 'extract', '-O', '-s', 'smart', '-c', config, merged], check=True)

p, n, w = read('tags-filter', local, 'w/highway')
widths = dict(trunk=13, primary=11, secondary=9.5, tertiary=8, unclassified=6.5, residential=6, service=4)
roads = defaultdict(list)
for way, (t, ids) in w.items():
    for j, i in enumerate(ids):
        if i in nodes:
            roads[i] += [(p[ids[k]], t['highway']) for k in (j-1, j+1) if 0 <= k < len(ids)]
features = []
for i, s in line['crossings']:
    legs = roads[i]
    if not legs:
        print('No road at crossing', i)
        continue
    (lat, lon), kind = max(legs, key=lambda x: widths.get(x[1], 2))
    a, b = legs[1][0] if len(legs) > 1 and legs[1][0] != (lat, lon) else p[i]
    features.append(dict(at=s, node=i, angle=round(math.atan2(lat-a, (b-lon)*math.cos(math.radians(lat))), 5), width=widths.get(kind, 2)))
for k, span in enumerate(line['spans']):
    if span[-1]:
        end = line['spans'][k+1][1] if k+1 < len(line['spans']) else chain[-1]
        features.append(dict(at=round((span[1]+end)/2, 2), way=span[0], span=round(end-span[1], 2)))

# Water, in metres along the line and to its left, in pieces with one level each.
geo = subprocess.check_output(['osmium', 'export', '-f', 'geojsonseq', '-x', 'print_record_separator=false', '--geometry-types=polygon', local], text=True)
bodies = []
for record in geo.splitlines():
    f = json.loads(record)
    if f['properties'].get('natural') == 'water' or f['properties'].get('waterway') == 'riverbank':
        shapes = f['geometry']['coordinates']
        for shape in [shapes] if f['geometry']['type'] == 'Polygon' else shapes:
            outer = np.array(shape[0])
            bodies.append((outer.min(0), outer.max(0), [np.array(r) for r in shape]))
lat, lon = np.array(places).T
along = np.arange(-REACH, REACH+CELL, CELL)


def level(s, left):
    row = grid['ground'][min(len(grid['ground'])-1, int(round(s/(grid['step']*grid['every']))))]
    return np.interp(left, grid['offsets'], row)/10


def signed(ring):
    x, y = ring.T
    return (np.dot(x, np.roll(y, -1))-np.dot(y, np.roll(x, -1)))/2


def simple(ring, tolerance):
    """Douglas and Peucker on a closed ring."""
    def cut(q):
        if len(q) < 3:
            return q[:1]
        a, b = q[0], q[-1]
        d = b-a
        off = np.abs(d[0]*(q[:, 1]-a[1])-d[1]*(q[:, 0]-a[0]))/max(1e-9, math.hypot(*d)) if math.hypot(*d) > 1e-6 else np.hypot(*(q-a).T)
        k = int(off.argmax())
        return q[:1] if off[k] < tolerance else np.vstack([cut(q[:k+1]), cut(q[k:])])
    k = int(np.hypot(*(ring-ring[0]).T).argmax())
    return np.vstack([cut(ring[:k+1]), cut(np.vstack([ring[k:], ring[:1]]))])


for start in np.arange(0, chain[-1], PIECE):
    s = np.arange(start-CELL, min(start+PIECE, chain[-1])+2*CELL, CELL)
    y, x = np.interp(s, chain, lat), np.interp(s, chain, lon)
    kx = 111195*math.cos(math.radians(y[0]))
    a = np.arctan2(np.gradient(y)*111195, np.gradient(x)*kx)
    px, py = x[:, None]-along*np.sin(a)[:, None]/kx, y[:, None]+along*np.cos(a)[:, None]/111195
    low, high = np.array([px.min(), py.min()]), np.array([px.max(), py.max()])
    at = np.c_[px.ravel(), py.ravel()]
    heights = np.array([level(v, along) for v in s])
    masks, mapped = [], np.zeros(px.shape, bool)
    for lo, hi, shape in bodies:
        if (hi < low).any() or (lo > high).any():
            continue
        wet = np.zeros(len(at), bool)
        for ring in shape:
            wet ^= Outline(ring).contains_points(at)
        masks.append(wet.reshape(px.shape))
        mapped |= masks[-1]
    # A tidal inlet has no polygon on the map. The ground model holds its water at low tide.
    masks.append((heights < TIDE) & ~mapped)
    for wet in masks:
        wet[[0, -1]] = wet[:, [0, -1]] = False
        if wet.sum()*CELL**2 < 250:
            continue
        height = float(np.median(heights[wet]))+.04
        # A slit joins an island to the edge of the piece, so that no ring has a hole.
        for ring in contourpy.contour_generator(z=wet.astype(float)).lines(.5):
            if signed(ring) < 0:
                j, i = np.rint(ring[ring[:, 0].argmax()]).astype(int)
                wet[i, j:] = False
        for ring in contourpy.contour_generator(z=wet.astype(float)).lines(.5):
            if len(ring) < 8:
                continue
            ring = simple(ring[:-1], .5)
            if len(ring) < 3 or signed(ring)*CELL**2 < 250:
                continue
            u, v = np.interp(ring[:, 1], range(len(s)), s), (ring[:, 0]*CELL)-REACH
            middle = float(np.clip(u.mean(), 0, chain[-1]))
            b = np.interp(u, s, np.unwrap(a))
            ox, oy = np.interp(middle, chain, lon), np.interp(middle, chain, lat)
            east = (np.interp(u, chain, lon)-ox)*kx-v*np.sin(b)
            north = (np.interp(u, chain, lat)-oy)*111195+v*np.cos(b)
            features.append(dict(at=round(middle, 2), water=[[round(-e, 1), round(q, 1)] for e, q in zip(east, north)], level=round(height, 2)))
(OUT/f'{name}Features.json').write_text(json.dumps(features, separators=(',', ':'))+'\n')
print(len(features), 'features,', sum('span' in f for f in features), 'bridges,', sum('water' in f for f in features), 'pieces of water')
