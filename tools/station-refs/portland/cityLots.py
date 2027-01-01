# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "scipy", "shapely"]
# ///
"""The areas of the city land beside the lines out of Boston. cityLots.mjs calls it and says what comes in."""
import json
import math
import sys
import zlib
from pathlib import Path

import numpy as np
import shapely as sh
from scipy import ndimage
from scipy.spatial import cKDTree
from shapely import STRtree, unary_union
from shapely.geometry import LineString, Point, Polygon, box, shape

LAT0, LON0, AZ = 42.3502374973, -71.0559364384, math.radians(20.321733)
METRE = math.radians(6371008.8)
WALK, DRIVE, LOT, SQUARE, TURF, COURT, YARD, GRIT = range(8)
NAMES = ['footway', 'drive', 'car park', 'square', 'pitch', 'court', 'yard', 'railway']
# Streets with a footway on each side, by class: primary to residential. Boston asks for 2.1 m at least and has 2.4 to 3.7 m.
WALK_M = {2: 3.2, 3: 3.0, 4: 2.7, 5: 2.4, 6: 2.4}
RAIL_M, REACH_M, DRIVE_M, FINE_M = 7.5, 330, 2.9, .12
# Two rows of stalls back to back with half an aisle on each side, as the lot material paints them; cars stand this near to a line.
BAY_M, PITCH_M, CARS_M, FULL = 2.75, 16.5, 150, .58
BRIDGE_SIDE_M, PAVE_M, RAILSIDE_M, PLAZA_M, TREES_M, TREE_STEP_M, LAWN_CELLS = 6, 330, 12, 2_985, 170, 6.5, 1
# Stones lie this far from a track beside the line, and between tracks up to twice as far apart.
STONES_M, SIDE_CLEAR_M = 6, 3
GREENS = {
    'landuse': {'grass', 'flowerbed', 'meadow', 'village_green', 'orchard', 'allotments', 'cemetery', 'forest', 'recreation_ground'},
    'leisure': {'park', 'garden', 'playground', 'golf_course', 'dog_park', 'common'},
    'natural': {'grassland', 'grass', 'wood', 'scrub', 'heath', 'shrubbery', 'wetland'}, 'amenity': {'grave_yard'}}
PATHS = {'footway': 2, 'path': 2, 'steps': 2, 'cycleway': 3, 'pedestrian': 4}
HARD = {'asphalt', 'concrete', 'paved', 'acrylic', 'clay', 'tartan', 'rubber'}


def local(lon, lat):
    e, n = (lon - LON0) * METRE * math.cos(math.radians(LAT0)), (lat - LAT0) * METRE
    return n * math.sin(AZ) - e * math.cos(AZ), n * math.cos(AZ) + e * math.sin(AZ)


def flat(g):
    g = sh.transform(g, lambda q: np.array(local(q[:, 0], q[:, 1])).T)
    return g if g.is_valid else g.buffer(0)


def polygons(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon']


d = json.load(sys.stdin)
lines = {leg: LineString([q[1:] for q in v['line']]) for leg, v in d['legs'].items()}
reach = unary_union([l.buffer(REACH_M, cap_style='flat') for l in lines.values()])
bed = unary_union([LineString(p).buffer(RAIL_M) for p in d['rails'] if len(p) > 1])
solid = unary_union([Polygon(q).buffer(.05) for q in d['solid']])
streets, sides, raised = [], [], []
for s in d['streets']:
    line = LineString(s['p'])
    if not line.intersects(reach) or s['high']: continue
    streets.append(line.buffer(s['half'], cap_style='round', join_style='round'))
    if s['bridge']: raised.append(line.buffer(s['half'] + BRIDGE_SIDE_M))
    if not s['bridge'] and s['cls'] in WALK_M: sides.append(line.buffer(s['half'] + WALK_M[s['cls']], cap_style='flat', join_style='round'))
road = unary_union(streets)

areas, paths = {k: [] for k in range(8)}, []
water, green, trees = [Polygon(r).buffer(0) for r in d['water']], [], []
for text in Path(sys.argv[1]).open():
    f = json.loads(text.lstrip('\x1e'))
    p, g = f['properties'], shape(f['geometry'])
    if p.get('natural') == 'tree' and g.geom_type == 'Point': trees.append(local(g.x, g.y)); continue
    if p.get('highway') in PATHS and g.geom_type == 'LineString':
        if p.get('footway') in ('crossing', 'sidewalk') or p.get('tunnel', 'no') != 'no' or p.get('bridge', 'no') != 'no' or p.get('indoor') or p.get('covered', 'no') != 'no': continue
        g = flat(g)
        if g.intersects(reach): paths.append(g.buffer(PATHS[p['highway']] / 2, cap_style='flat', join_style='round'))
        continue
    if 'highway' in p and g.geom_type == 'LineString':
        if p['highway'] == 'service' and p.get('tunnel', 'no') == 'no' and p.get('bridge', 'no') == 'no' and p.get('indoor') is None and int(p.get('layer', 0) or 0) == 0 and p.get('covered', 'no') == 'no':
            g = flat(g)
            if g.intersects(reach): areas[DRIVE].append(g.buffer(1.9 if p.get('service') in ('driveway', 'alley') else DRIVE_M, cap_style='flat'))
        continue
    if g.geom_type not in ('Polygon', 'MultiPolygon'): continue
    g = flat(g)
    if not g.intersects(reach): continue
    if p.get('landuse') == 'railway': areas[GRIT].append(g)
    elif p.get('natural') == 'water' or p.get('landuse') == 'basin': water.append(g)
    elif p.get('amenity') == 'parking' and p.get('parking', 'surface') in ('surface', 'street_side', 'lane') and 'building' not in p and p.get('location') != 'underground': areas[LOT].append(g)
    elif p.get('leisure') == 'pitch': areas[COURT if p.get('surface') in HARD or p.get('sport') in ('tennis', 'basketball', 'pickleball', 'skateboard') else TURF].append(g)
    # A footway that ends where it starts goes round a lawn. It is a paved area only where the map says so.
    elif p.get('place') == 'square' or p.get('highway') in ('pedestrian', 'footway') and (p.get('area') == 'yes' or p['@type'] == 'relation'): areas[SQUARE].append(g)
    elif any(p.get(k) in v for k, v in GREENS.items()): green.append(g)


side = [LineString(np.cumsum(np.array(r[2:]).reshape(-1, 3)[:, :2], axis=0) / 10) for rows in json.loads((Path(__file__).resolve().parents[3] / 'src/world/boston/portland/sideRails.json').read_text()).values() for r in rows]
side = [l for l in side if l.intersects(reach)]
areas[GRIT].append(unary_union([l.buffer(STONES_M, cap_style='flat') for l in side]).buffer(2).buffer(-2))


def stalls(lot):
    """The frame of the painted stalls (a point and the way of the rows) with the most whole stalls, and the parked cars in it."""
    q = np.array(lot.minimum_rotated_rectangle.exterior.coords)[:4]
    e = q[1:3] - q[:2]
    e = e[np.argmax(np.hypot(*e.T))]
    u = e / np.hypot(*e)
    v = np.array([-u[1], u[0]])
    uv = (np.array(lot.exterior.coords) - q[0]) @ np.array([u, v]).T
    lo, hi = uv.min(0), uv.max(0)
    best = (-1, 0, [])
    for shift in np.arange(0, PITCH_M, 1.5):
        a = np.arange(math.floor(lo[0] / BAY_M), math.ceil(hi[0] / BAY_M)) * BAY_M + BAY_M / 2
        rows = [(k * PITCH_M + shift + PITCH_M * t, sign) for k in range(math.floor((lo[1] - shift) / PITCH_M) - 1, math.ceil((hi[1] - shift) / PITCH_M) + 1) for t, sign in ((.33, 1), (.67, -1))]
        spots = [(q[0] + u * x + v * y, sign, sh.Polygon([q[0] + u * (x + i * 1.0) + v * (y + j * 2.5) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])) for x in a for y, sign in rows]
        tree = STRtree([s[2] for s in spots]) if spots else None
        whole = tree.query(lot, predicate='contains') if tree else []
        if len(whole) > best[0]: best = (len(whole), shift, [spots[i][:2] for i in sorted(whole)])
    origin = q[0] + v * best[1]
    cars = []
    for c, sign in best[2]:
        h = math.sin(c[0] * 12.9898 + c[1] * 78.233) * 43758.5453
        if h - math.floor(h) < FULL and near_line.contains(Point(c)): cars.append((c[0], c[1], math.atan2(v[0] * sign, v[1] * sign)))
    return (origin[0], origin[1], math.atan2(u[1], u[0])), cars


# The photo says what the map leaves open: lawn or paving (cityGround.py).
seen = np.load('.cache/boston-green/greenery.npz')
CELL_M, gx, gz = int(seen['cell']), float(seen['x0']), float(seen['z0'])
lawn = ndimage.binary_opening(seen['green'], iterations=LAWN_CELLS)
x0, z0, x1, z1 = (round(v) for v in reach.bounds)
cells = []
for r in range(max(0, int((z0 - gz) // CELL_M)), min(len(lawn), int((z1 - gz) // CELL_M) + 1)):
    edge = np.flatnonzero(np.diff(np.concatenate([[0], lawn[r].astype(np.int8), [0]])))
    cells += [box(gx + a * CELL_M, gz + r * CELL_M, gx + b * CELL_M, gz + (r + 1) * CELL_M) for a, b in zip(edge[::2], edge[1::2])]
lawns = unary_union([*green, unary_union(cells).buffer(1.5).buffer(-1.5).simplify(1.5)])

near_line = unary_union([l.buffer(CARS_M) for l in lines.values()])
free = reach.difference(unary_union([bed, solid, *water]))
taken = road
out, count = [], {}
for kind in (WALK, COURT, TURF, LOT, DRIVE, SQUARE, GRIT):
    g = unary_union([*sides, *paths] if kind == WALK else areas[kind]).intersection(free).difference(taken)
    if kind == DRIVE: g = g.buffer(-.4).buffer(.4)
    if kind == GRIT: g = g.difference(lawns).buffer(-.5).buffer(.5)
    # A gap or a tongue narrower than this is a fault of the data, not a thing of the street.
    if kind == WALK: g = g.buffer(-.45, join_style='mitre').buffer(.45, join_style='mitre')
    taken = unary_union([taken, g])
    for p in polygons(g.simplify(FINE_M)):
        if p.area < (4 if kind in (WALK, DRIVE) else 25): continue
        out.append((kind, p, *(stalls(p) if kind == LOT else (None, []))))
    count[NAMES[kind]] = round(g.area)
plaza = LineString([q[1:] for q in d['legs']['west']['line'] if q[0] <= PLAZA_M]).buffer(PAVE_M, cap_style='flat')
open_land = unary_union([l.buffer(PAVE_M, cap_style='flat') for l in lines.values()]).intersection(free).difference(unary_union([l.buffer(RAILSIDE_M) for l in lines.values()]))
for p in polygons(open_land.difference(unary_union([taken, lawns, road.buffer(.8), *raised])).buffer(-.5).buffer(.5).simplify(.3)):
    # Over the cover of the Turnpike the land is plazas. Elsewhere it is yards, lanes and loading bays.
    if p.area > 12: out.append((SQUARE if p.intersects(plaza) else YARD, p, None, []))
houses = []
outlined = json.loads((Path(__file__).resolve().parents[3] / 'src/world/boston/portland/cityHouses.json').read_text())
for _, low, _, _, _, steps, _ in outlined['west'] + outlined['north']:
    if low == 0: houses.append(Polygon(np.cumsum(np.array(steps).reshape(-1, 2), axis=0) / 10).buffer(1))
# Trees: those on the map, then the crowns on the photo. A trunk stands this far from a kerb and from the wall of a cutting.
on, blocked = unary_union([l.buffer(TREES_M) for l in lines.values()]), unary_union([road.buffer(.5), *(l.buffer(RAILSIDE_M) for l in lines.values()), solid.buffer(1.5), *(l.buffer(SIDE_CLEAR_M) for l in side), *houses, *water])
sh.prepare(on), sh.prepare(blocked)
wide = ndimage.distance_transform_edt(seen['crown']) * CELL_M
peak = ndimage.gaussian_filter(wide, 1)
rr, cc = np.nonzero(seen['crown'])
spots = [(gx + (c + .5) * CELL_M, gz + (r + .5) * CELL_M, 2.2 + wide[r, c] * .6, peak[r, c]) for r, c in zip(rr, cc) if x0 < gx + c * CELL_M < x1 and z0 < gz + r * CELL_M < z1]
inside = sh.contains_xy(on, [q[0] for q in spots], [q[1] for q in spots]) & ~sh.intersects_xy(blocked, [q[0] for q in spots], [q[1] for q in spots])
spots = [(x, z, 3.2, 99) for x, z in trees if on.contains(Point(x, z)) and not blocked.contains(Point(x, z))] + sorted((q for q, ok in zip(spots, inside) if ok), key=lambda q: -q[3])
index, dead, trees = cKDTree([q[:2] for q in spots]), np.zeros(len(spots), bool), []
for i, (x, z, size, _) in enumerate(spots):
    if dead[i]: continue
    dead[index.query_ball_point((x, z), TREE_STEP_M)] = True
    trees.append((round(x * 10), round(z * 10), min(60, round(size * 10))))
trees.sort()
# Long footways are cut at a grid, so that each piece goes with its part of the line.
CELL = 120
pieces = []
for kind, p, frame, cars in out:
    x0, z0, x1, z1 = p.bounds
    if max(x1 - x0, z1 - z0) < CELL * 1.5 or kind == LOT: pieces.append((kind, p, frame, cars)); continue
    for i in range(math.floor(x0 / CELL), math.floor(x1 / CELL) + 1):
        for j in range(math.floor(z0 / CELL), math.floor(z1 / CELL) + 1):
            for q in polygons(p.intersection(box(i * CELL, j * CELL, (i + 1) * CELL, (j + 1) * CELL))):
                if q.area > 1: pieces.append((kind, q, None, []))
rows = {leg: [] for leg in lines}
parked = 0
for kind, p, frame, cars in pieces:
    c = p.representative_point()
    leg = min(lines, key=lambda k: lines[k].distance(c))
    line = d['legs'][leg]['line']
    at = line[0][0] + lines[leg].project(c) / lines[leg].length * (line[-1][0] - line[0][0])
    rings = []
    for r in [p.exterior, *p.interiors]:
        q = [(round(x * 10), round(z * 10)) for x, z in r.coords[:-1]]
        rings.append([v for i, (x, z) in enumerate(q) for v in ((x, z) if not i else (x - q[i - 1][0], z - q[i - 1][1]))])
    parked += len(cars)
    rows[leg].append([kind, round(at), rings, *([[round(frame[0], 2), round(frame[1], 2), round(frame[2], 4)], [v for x, z, a in cars for v in (round(x, 1), round(z, 1), round(a, 2))]] if frame else [])])
for v in rows.values(): v.sort(key=lambda r: r[1])
wood = {leg: [] for leg in lines}
for x, z, size in trees: wood[min(lines, key=lambda k: lines[k].distance(Point(x / 10, z / 10)))].append((x, z, size))
rows['trees'] = {leg: [v for i, (x, z, size) in enumerate(t) for v in ((x, z, size) if not i else (x - t[i - 1][0], z - t[i - 1][1], size))] for leg, t in wood.items()}
path = Path('src/world/boston/portland/cityLots.json')
path.write_text(json.dumps(rows, separators=(',', ':')) + '\n')
print(parked, 'cars', len(trees), 'trees', {k: len(v) for k, v in rows.items()}, count, path.stat().st_size // 1024, 'KB', len(zlib.compress(path.read_bytes())) // 1024, 'KB gzip')
if len(sys.argv) > 2:
    tint = ['#ccc', '#667', '#445', '#db9', '#4a4', '#48c', '#778', '#a86']
    x0, z0, x1, z1 = reach.bounds
    svg = ''.join(f'<path d="{"".join("M" + "L".join(f"{-x:.1f},{-z:.1f}" for x, z in r.coords) + "Z" for r in [p.exterior, *p.interiors])}" fill="{tint[k]}" fill-rule="evenodd"/>' for k, p, *_ in pieces)
    Path(sys.argv[2]).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-x1} {-z1} {x1 - x0} {z1 - z0}">{svg}</svg>')
