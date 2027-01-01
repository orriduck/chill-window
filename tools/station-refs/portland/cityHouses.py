# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "shapely"]
# ///
"""The large buildings beside the lines out of Boston in their real outlines, part by part: all on and beside the cover of the Turnpike, and
elsewhere those that the game did not draw. cityLots.mjs calls it and says which.

A box in towns/west.ts cannot be a mall with a tower in the middle. So these come from the outlines and the parts of the map, and towns.mjs leaves out their boxes."""
import json
import math
import sys
import zlib
from pathlib import Path

import numpy as np
import shapely as sh
from shapely import unary_union
from shapely.geometry import LineString, Point, Polygon, box, shape

LAT0, LON0, AZ = 42.3502374973, -71.0559364384, math.radians(20.321733)
METRE = math.radians(6371008.8)
# Metres from Boston South, metres from the line and the area from which a building gets its outline.
ALONG, REACH_M, AREA_M2 = (1_840, 2_985), 200, 900
# The same for the buildings that are missing elsewhere, and their distance from the line and from walls, ramps and bridges.
FAR_M, LEAST_M2, LINE_M = 330, 120, 7
# A house beside the track ends here. One that stands over the track, as in Cambridge, leaves this room for the train.
TRACK_M, TRAIN_M = 4.6, 7.2
SKIP = {'roof', 'bridge', 'construction', 'ruins', 'train_station', 'no'}
WALL, GLASS, PLAIN = 0, 2, 3
STOREY_M, FINE_M, CELL = 3.3, .3, 1 / 10
TONE = {'brick': 0x8c5f4d, 'concrete': 0xb3ada1, 'stone': 0xbdb3a0, 'glass': 0x6f8796, 'mirror': 0x7d93a3, 'metal': 0x9aa0a3}
BRICKS, PALES = [0x8c5f4d, 0x94685a, 0x7f5546], [0xb0a899, 0xa59c8e, 0xbab2a4]
ROOF_PLANT = 0x8f8f8b
# What the map does not say. The colour is from photos on Wikimedia Commons: walls, and levels where the map has none.
KNOWN = {
    'Hynes Convention Center': (0xb9b2a2, None), 'Prudential Center': (0xb4a892, None), 'Copley Place': (0xb09a86, 4), 'Boston Marriott Copley Place': (0x9c8877, None),
    'Sheraton Boston Hotel': (0xbcb4a4, None), 'Prudential Tower': (0xa9aaa3, None), '101 Huntington': (0xa79a8a, None), 'Back Bay Station': (0x95604c, None),
    'Avalon at Prudential Center': (0x9a6f5c, None), 'Avalon Exeter': (0xa88f7c, None), 'AVA Back Bay': (0x9a6f5c, None), 'Saint Cecilia Parish': (0x8f5f4e, 5),
    'Scotia Street Substation': (0x8b7a6c, 4), 'Hilton Parking Garage': (0xa9a396, 6), '200 Clarendon': (0x7d93a3, None), 'Eataly': (0xb4a892, None),
}


def local(q):
    e, n = (q[:, 0] - LON0) * METRE * math.cos(math.radians(LAT0)), (q[:, 1] - LAT0) * METRE
    return np.array([n * math.sin(AZ) - e * math.cos(AZ), n * math.cos(AZ) + e * math.sin(AZ)]).T


def polygons(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon']


def metres(v):
    try: return float(str(v).lower().replace('m', '').strip())
    except ValueError: return None


def whole(p):
    """A polygon without holes: cut through the middle of each hole. The cuts lie inside the walls."""
    if not p.interiors: return [p]
    x, (x0, z0, x1, z1) = Point(Polygon(p.interiors[0]).centroid).x, p.bounds
    return [r for half in (box(x0 - 1, z0 - 1, x, z1 + 1), box(x, z0 - 1, x1 + 1, z1 + 1)) for q in polygons(p.intersection(half)) if q.area > 1 for r in whole(q)]


d = json.load(sys.stdin)
missing = set(d['missing'])
lines = {leg: (v['line'][0][0], LineString([q[1:] for q in v['line']])) for leg, v in d['legs'].items()}
solid = unary_union([Polygon(q) for q in d['solid']])
houses, parts, bridges = [], [], {}
for text in Path(sys.argv[1]).open():
    f = json.loads(text.lstrip('\x1e'))
    p, g = f['properties'], sh.transform(shape(f['geometry']), local)
    if not g.is_valid: g = g.buffer(0)
    leg = min(lines, key=lambda k: lines[k][1].distance(g))
    start, rail = lines[leg]
    at, far = start + rail.project(g.centroid), g.distance(rail)
    if far > FAR_M or p.get('location') == 'underground': continue
    part, cover = 'building:part' in p and 'building' not in p, leg == 'west' and ALONG[0] < at < ALONG[1]
    if cover:
        if far > REACH_M: continue
    elif not part:
        if (p['@id'] if p['@type'] == 'way' else -p['@id']) not in missing or p['building'] in SKIP or (leg == 'west' and far < LINE_M): continue
        if g.area < LEAST_M2 or g.intersection(solid).area > .1 * g.area: continue
    if leg == 'north' and far < TRACK_M:
        track = rail.buffer(TRACK_M)
        over = g.intersection(track) if g.intersects(rail) else None
        g = g.difference(track)
        if over and not part: bridges[p['@id']] = over
    (parts if part else houses).append((g, p, (leg, at), cover))

rows, used, taken = {leg: [] for leg in lines}, [], []


def lay(g, low, high, tone, surf, at):
    for p in polygons(g.simplify(FINE_M)):
        if p.area < 8 or high - low < .4: continue
        for q in whole(p):
            pts = [(round(x / CELL), round(z / CELL)) for x, z in q.exterior.coords[:-1]]
            rows[at[0]].append([round(at[1]), round(low * 10), round(high * 10), tone, surf, [v for i, (x, z) in enumerate(pts) for v in ((x, z) if not i else (x - pts[i - 1][0], z - pts[i - 1][1]))], len(used)])


def tone_of(p, name, seed, high):
    known, material = KNOWN.get(name, (None, None))[0], p.get('building:material')
    if material in ('glass', 'mirror'): return TONE[material], GLASS
    if known: return known, WALL
    if material in TONE: return TONE[material], WALL
    if high > 75: return [0x74858f, 0x8d9698, 0xa79a8a][seed % 3], GLASS if seed % 3 == 0 else WALL
    return (BRICKS if high < 32 and seed % 4 else PALES)[seed % 3], WALL


def height_of(p, name, fall):
    levels = metres(p.get('building:levels'))
    high = metres(p.get('height')) or (levels * STOREY_M + 1 if levels else None) or ((KNOWN[name][1] or 0) * STOREY_M if name in KNOWN else 0) or fall
    low = metres(p.get('min_height')) or (metres(p.get('building:min_level')) or 0) * STOREY_M
    return low, high


houses.sort(key=lambda h: -h[0].area)
for g, p, at, cover in houses:
    if (cover and g.area < AREA_M2) or any(t.intersection(g).area > .5 * g.area and not p.get('building:levels') for t in taken): continue
    name, seed = p.get('name'), p['@id']
    used.append(seed if p['@type'] == 'way' else -seed)
    if p.get('building') in ('parking', 'garage') or p.get('amenity') == 'parking' or 'Garage' in (name or ''):
        # An open garage: the decks and their low walls round a dark inside.
        floors = round(metres(p.get('building:levels')) or 6)
        tone = KNOWN.get(name, (TONE['concrete'],))[0]
        g = g.simplify(.5)
        lay(g.buffer(-1.3, join_style='mitre'), 0, floors * 3.05, 0x3a3937, PLAIN, at)
        for k in range(floors + 1): lay(g, max(0, k * 3.05 - .35), k * 3.05 + 1.05, tone, PLAIN, at)
        taken.append(g); continue
    own = [(q, t) for q, t, *_ in parts if q.intersection(g).area > .6 * q.area]
    low, high = height_of(p, name, 12 if g.area > 300 else 9)
    # The part of the outline that no part covers stays at the height of the lowest storeys.
    rest = g.difference(unary_union([q.buffer(.2) for q, t in own if height_of(t, t.get('name') or name, 12)[0] < 1])) if own else g
    others = unary_union([t for t in taken if t.area < g.area * .98 and t.within(g.buffer(2))]) if taken else None
    if rest.area > 60 and not (own and rest.area < .12 * g.area):
        tone, surf = tone_of(p, name, seed, high)
        lay(rest.buffer(-.1).buffer(.1), low, min(high, 16) if own else high, tone, surf, at)
    if p['@id'] in bridges: lay(bridges[p['@id']], TRAIN_M, high, *tone_of(p, name, seed, high), at)
    for q, t in own:
        part = t.get('name') or name
        l, h = height_of(t, part, min(high, 12))
        lay(q, l, h, *tone_of({**p, **{k: v for k, v in t.items() if v}}, part, seed, h), at)
    top = max([(q, height_of(t, name, min(high, 12))[1]) for q, t in own] + ([] if own else [(g, high)]), key=lambda v: v[0].area)
    # Plant rooms on a wide roof.
    inner, (cx, cz) = top[0].buffer(-7), top[0].centroid.coords[0]
    for k in range(min(6, int(top[0].area / 1_500) + 1)) if top[1] < 75 else []:
        a = k * 2.4 + seed % 7
        r = 0 if top[0].area < 2_000 else math.sqrt(top[0].area) * .32
        c = Point(cx + math.cos(a) * r, cz + math.sin(a) * r)
        w, e = 4 + (seed + k) % 4, 3 + (seed + 2 * k) % 3
        q = sh.affinity.rotate(box(c.x - w, c.y - e, c.x + w, c.y + e), math.degrees(math.atan2(*reversed(np.ptp(np.array(top[0].minimum_rotated_rectangle.exterior.coords)[:2], axis=0)))))
        if inner.contains(q): lay(q, top[1] - .1, top[1] + 2.6 + k % 2, ROOF_PLANT, PLAIN, at)
    taken.append(g)
for v in rows.values(): v.sort(key=lambda r: r[0])
path = Path('src/world/boston/portland/cityHouses.json')
path.write_text(json.dumps({'ways': sorted(used), **rows}, separators=(',', ':')) + '\n')
print(len(used), 'buildings', {k: len(v) for k, v in rows.items()}, 'blocks', sum(len(r[5]) // 2 for v in rows.values() for r in v), 'corners', path.stat().st_size // 1024, 'KB', len(zlib.compress(path.read_bytes())) // 1024, 'KB gzip')
