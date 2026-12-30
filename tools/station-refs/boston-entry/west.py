"""Street and rail furniture in the Framingham cut. See providence-boston.md for controls."""
import json
import math
import sys
from pathlib import Path

import numpy as np
import shapely as sh
from shapely.geometry import LineString, Point, shape

folder = Path(sys.argv[1])
rail = np.array(json.loads((folder / 'west.json').read_text()))[:, :2]
axis = LineString(rail)
theta = math.radians(20.321733)
c, s = math.cos(theta), math.sin(theta)
metre = math.radians(6371008.8)
# The kit of Boston South draws everything up to Back Bay (tools/station-refs/levels/boston-south.json).
START = 2430
origins = [3080, 3660, 4240, 4820, 5400, 5980, 6560, 7140, 7720, 8210]
parts = {d: [] for d in origins}
footprints = {d: [] for d in origins}
viaduct = []
palette = []
ASPHALT, WHITE, YELLOW = '47494a', 'e3e1d9', 'dba934'
CEMENT, GIRDER, STEEL, GREEN = 'a09e97', '414342', '838688', '466357'
STONE, BALLAST, TIE = '68635e', '746f67', '504941'


def local(a):
    east = (a[:, 0] + 71.0559364384) * metre * math.cos(math.radians(42.3502374973))
    north = (a[:, 1] - 42.3502374973) * metre
    return np.array([north*c + east*s, north*s - east*c]).T


def station(p):
    return round(axis.project(Point(p)))


def normal(v):
    return np.array([v[1], -v[0]]) / max(1e-6, np.linalg.norm(v))


def side(d):
    return normal(rail[d + 1] - rail[d - 1])


def beam(d, a, b, y, w, h, colour, end=None, edges=None, bridge=False):
    if np.linalg.norm(a-b) < .005 or (not bridge and d < START):
        return
    tile = 5500 if bridge else min(origins, key=lambda v: abs(d-v))

    def vertex(p, height):
        z, x = p-rail[tile]
        return [round(x*c-z*s, 3), round(height, 3), round(x*s+z*c, 3)]

    y2 = y if end is None else end
    if bridge:
        row = [vertex(a, y), vertex(b, y2), w, h, [round(v/255, 5) for v in bytes.fromhex(colour)]]
        if edges is not None:
            na, nb = edges
            row += [vertex(a-na*w/2, y), vertex(a+na*w/2, y),
                    vertex(b-na*w/2, y2), vertex(b+na*w/2, y2)]
        viaduct.append(row)
        return

    # Standard parts use the existing station mesher. Keep dimensions in mm,
    # including the shared cross-sections on bends and ramps.
    if colour not in palette:
        palette.append(colour)
    ax, ay, az = vertex(a, y)
    bx, by, bz = vertex(b, y2)
    row = [ax, az, bx, bz, ay, by, w, h]
    if edges is not None:
        for point, n in zip((a, b), edges):
            x, _, z = vertex(point + n*w/2, 0)
            row.extend([x, z])
    parts[tile].append([palette.index(colour), *[round(v*1000) for v in row]])
    if w > 1 or h > .4 or colour == BALLAST:
        footprints[tile].append(LineString([(ax, az), (bx, bz)]).buffer(max(w/2, .5), cap_style='square'))


def spans(a, b, length):
    n = max(1, math.ceil(np.linalg.norm(b-a)/length))
    for i in range(n):
        yield a+(b-a)*i/n, a+(b-a)*(i+1)/n


def post(d, p, up, bottom, top, w, depth, colour, bridge=False):
    beam(d, p-up*depth/2, p+up*depth/2, (bottom+top)/2, w, top-bottom, colour, bridge=bridge)


def fence_post(d, p, up, height, colour):
    # When a fence line crosses a surface motorway slab, rest the post footing
    # on top of the asphalt instead of sinking 15 cm into the pavement.
    level = pike_level(p)
    bottom = level if pike.contains(Point(p)) and level < .16 else -.22
    post(d, p, up, bottom, height, .075, .085, colour)


def fence(d, a, b, height, colour):
    def on_surface_pike(pt):
        return pike_level(pt) < .16 and pike.contains(Point(pt))

    last = None
    for p, q in spans(a, b, 2.8):
        mid = (p + q) / 2
        if on_surface_pike(p) or on_surface_pike(q) or on_surface_pike(mid):
            if last is not None:
                _, prev_q = last
                fence_post(d, prev_q, normal(last[1]-last[0]), height, colour)
                last = None
            continue
        beam(d, p, q, height-.06, .06, .075, colour)
        beam(d, p, q, .16, .05, .06, colour)
        fence_post(d, p, normal(q-p), height, colour)
        last = (p, q)
    if last is not None:
        p, q = last
        fence_post(d, q, normal(q-p), height, colour)


def pike_level(p):
    # The approach climbs before the mapped deck. Its inside edge is already
    # over the dynamic envelope near 5.24 km, before either centreline crosses it.
    d = station(p)
    return -.07 + 8.7 * max(0, min(1, (d-5106)/124, (5852-d)/85))


def motorway(d, a, b, lanes, elevated, na, nb):
    # Both carriageways follow their own survey. Interpolate the grade on the
    # mapped viaduct only. The elevated girders pass ABOVE the running rails.
    width = 3.55 * lanes + .8
    n = normal(b-a)
    level = pike_level
    ya, yb = level(a), level(b)
    def strip(delta, y, w, h, colour):
        beam(d, a+na*delta, b+nb*delta, ya+y, w, h, colour, yb+y, (na, nb), bridge=colour == GIRDER)
    strip(0, -.19, width, .38, ASPHALT)
    for sign in (-1, 1):
        strip(sign*(width/2-.17), .31, .4, .86, CEMENT)
        strip(sign*(width/2-.65), .02, .14, .025, WHITE if sign < 0 else YELLOW)
    for p, q in spans(a, b, 12):
        for k in range(1, lanes):
            t = n*(k-lanes/2)*3.55
            beam(d, p+t, p+t+(q-p)*.27, level(p)+.02, .13, .025, WHITE, level(p+.27*(q-p))+.02)
    if not elevated and max(ya, yb) > .25:
        # Retained approach between the Commonwealth Avenue deck and the viaduct.
        for p, q in spans(a, b, 3):
            h = max(.2, level((p+q)/2)+.16)
            beam(d, p, q, h/2-.42, width-.3, h, CEMENT)
    if elevated:
        for offset in (-.41, -.205, 0, .205, .41):
            strip(width*offset, -.9, .35, 1.12, GIRDER)


def siding(d, a, b):
    n = normal(b-a)
    beam(d, a, b, -.175, 3.36, .14, BALLAST)
    for sign in (-1, 1):
        beam(d, a+n*sign*.752, b+n*sign*.752, -.005, .073, .16, STEEL)
    for p, _ in spans(a, b, .78):
        beam(d, p-n*1.22, p+n*1.22, -.09, .23, .11, TIE)


def approach_ramp(d, end, out, u, width, length=104.0, y_end=-.19):
    # Single continuous sloped deck + curbs + exact trapezoidal fill (baseY at
    # row[13]) so there are zero midpoint protrusions or internal seams (N02).
    y_top, base = 7.98, -.44
    p0, p1 = end, end + out * length
    beam(d, p0, p1, y_top, width, .46, ASPHALT, end=y_end)
    for sign in (-1, 1):
        curb = sign * u * (width / 2 - .6)
        beam(d, p0 + curb, p1 + curb, y_top + .57, 1.2, .88, CEMENT, end=y_end + .57)
    tile = min(origins, key=lambda v: abs(d - v))
    def vertex(p, height):
        z, x = p - rail[tile]
        return [round(x * c - z * s, 3), round(height, 3), round(x * s + z * c, 3)]
    if CEMENT not in palette:
        palette.append(CEMENT)
    ax, ay, az = vertex(p0, y_top - .23)
    bx, by, bz = vertex(p1, y_end - .23)
    ex, _, ez = vertex(p0 + u * ((width - .16) / 2), 0)
    eu, _, ev = vertex(p1 + u * ((width - .16) / 2), 0)
    parts[tile].append([palette.index(CEMENT), *[round(v * 1000) for v in (
        ax, az, bx, bz, ay, by, width - .16, 0, ex, ez, eu, ev, base
    )]])
    footprints[tile].append(LineString([(ax, az), (bx, bz)]).buffer(width / 2 + 2.5, cap_style='square'))


def overpass(d, a, b, width, junction=None, attached=False):
    # Span only the mapped crossing. The backs of the two abutments turn
    # down into the street banks via graded retained approach ramps.
    # Keep the entire rail + Pike aperture clear.
    u, v = normal(a-b), (b-a)/np.linalg.norm(b-a)
    for p, q in spans(a, b, 16):
        beam(d, p, q, 7.98, width, .46, ASPHALT)
        for sign in (-1, 1):
            curb = sign*u*(width/2-.6)
            # Leave the mouth of Essex Street open on the Commonwealth Avenue deck.
            intervals = [(0, np.linalg.norm(q-p))]
            if junction is not None and np.dot(junction-p, curb) > 0:
                offset = np.dot(junction-p, v)
                intervals = [(0, min(intervals[0][1], offset-7)), (max(0, offset+7), intervals[0][1])]
            for lo, hi in intervals:
                if hi > lo:
                    beam(d, p+curb+lo*v, p+curb+hi*v, 8.55, 1.2, .88, CEMENT)
        for f in np.linspace(-.46, .46, math.ceil(width/2.4)):
            beam(d, p+f*width*u, q+f*width*u, 7.26, .37, 1.02, GREEN if d > 2800 else GIRDER)
    for p, out in (((a, -v),) if attached else ((a, -v), (b, v))):
        post(d, p, u, -.44, 7.83, 1.8, width, CEMENT)
        approach_ramp(d, p, out, u, width)


# Only crossing ways. Everett Street already belongs to the Landing station plan.
# Widths include the sidewalk edges. These are model dimensions, not road survey heights.
cross = {87109181: 17, 87109173: 18, 87109178: 18,
         87109176: 20, 43100854: 17, 36835948: 21, 1329768972: 20,
         1483958801: 13, 170661230: 13, 1434711297: 18, 1372198529: 20,
         1364675671: 14, 1364675670: 14, 43100845: 15, 1388687882: 16,
         1388647120: 14, 196203203: 17, 196203198: 17, 1088539388: 13,
         8644374: 13, 34963601: 20}
yard = {760673243, 44627494, 44627543, 34951030, 44627665, 760673242, 34951026, 759715043,
        760673241, 34951028}
# The terminal supplies the common southern fan on both services.
fan = {296561721, 289823697, 321807296, 321807297, 321773614, 85318017, 34612550,
       296577152, 296565622, 296565621, 1283036472, 1283036475,
       749953340, 1021592974, 1021592973, 321756743, 296395380,
       296561718, 1021592970, 1021592969, 760661344, 760661339, 760661340}
ways = {}
for line in (folder/'west.geojsonl').open():
    item = json.loads(line.lstrip('\x1e'))
    t = item['properties']
    if t.get('@type') != 'way' or item['geometry']['type'] != 'LineString':
        continue
    if t['@id'] in (1454034176, 1449623846) or t['@id'] in cross or t['@id'] in yard|fan or t.get('barrier') or t.get('ref') == 'I 90':
        geom = sh.transform(shape(item['geometry']), local)
        if sh.dwithin(geom, axis, 120):
            ways[t['@id']] = t, geom

# Fit the three skew bridges to the full corridor. Fixed offsets along a
# crossing miss the outer lanes of I-90, especially on the acute diagonals.
pike = sh.union_all([line.buffer((3.55*int(tags['lanes'])+.8)/2)
                     for tags, line in ways.values()
                     if tags.get('highway') == 'motorway' and tags.get('ref') == 'I 90'])
paired = {1364675670: 1364675671, 196203198: 196203203}


def skew_bridge(key, d, centre, along):
    width = cross[key]
    if key in paired:
        # Each pair shares one slab. Project the separation across the street,
        # not along the track where the two intersections are further apart.
        other = np.array(ways[paired[key]][1].intersection(axis).coords[0])
        width += abs(np.dot(other-centre, normal(along)))
        centre = (centre+other)/2

    def bearing(direction):
        edge = normal(along)*width/2
        for length in range(14, 181):
            p = centre+direction*length
            wall = LineString([p-edge, p+edge])
            if wall.distance(axis) > 10 and wall.distance(pike) > 2.5:
                return p
        raise ValueError(f'No clear bearing for bridge {key}')

    a, b = bearing(-along), bearing(along)
    junction = None
    if key == 196203198:
        # The short Essex Street bridge joins the southern edge. Its upper
        # end bears on this deck instead of continuing through both lanes.
        essex = ways[1388647120][1]
        foot = np.array(essex.coords[-1])
        edge_normal = normal(along)
        if np.dot(foot-centre, edge_normal) < 0:
            edge_normal = -edge_normal
        junction = centre + along*np.dot(foot-centre, along) + edge_normal*width/2
        length = np.dot(foot-junction, edge_normal)
        overpass(d, junction+edge_normal*length, junction, cross[1388647120], attached=True)
    overpass(d, a, b, width, junction)
    # On a skew bridge the space for bents runs diagonally under the deck.
    # Search beneath individual stringers, between the railway and the Pike.
    for f in np.linspace(-.46, .46, math.ceil(width/2.4))[::2]:
        start = a + normal(along)*f*width
        for offset in np.arange(3, np.linalg.norm(b-a)-3, .5):
            pt = start+along*offset
            if Point(pt).distance(pike) < 1.25:
                break
            if Point(pt).distance(axis) < 3.9:
                continue
            k = station(pt)
            if np.dot(pt-rail[k], side(k)) > 3.9:
                post(d, pt, normal(along), -.44, 6.77, 1.10, 1.22, CEMENT)
                break


# Precompute shared miter bisectors across I-90 ways that meet end-to-end
# (e.g. when OSM splits a carriageway at a bridge or attribute change).
pike_ends = {}
for _key, (_tags, _line) in sorted(ways.items()):
    if _tags.get('highway') == 'motorway' and _tags.get('ref') == 'I 90':
        _coords = np.asarray(_line.coords)
        if len(_coords) >= 2:
            for _idx, _a, _b in ((0, _coords[0], _coords[1]), (-1, _coords[-2], _coords[-1])):
                _pt = _coords[_idx]
                _vkey = (round(float(_pt[0]), 1), round(float(_pt[1]), 1))
                pike_ends.setdefault(_vkey, []).append(normal(_b - _a))


def shared_join(pt, fallback):
    vkey = (round(float(pt[0]), 1), round(float(pt[1]), 1))
    for other in pike_ends.get(vkey, ()):
        if np.dot(other, fallback) > 0.5 and np.linalg.norm(other - fallback) > 1e-4:
            return (fallback + other) / (1 + float(np.dot(fallback, other)))
    return fallback


for key, (tags, line) in sorted(ways.items()):
    if key in cross:
        hit = line.intersection(axis)
        if hit.geom_type != 'Point' or hit.is_empty:
            continue
        d = station(hit.coords[0])
        mid = line.project(hit)
        delta = np.array(line.interpolate(mid+2).coords[0])-np.array(line.interpolate(mid-2).coords[0])
        u = delta/np.linalg.norm(delta)
        if np.dot(u, side(d)) < 0:
            u = -u
        if key in paired.values() or key == 1388647120:
            continue
        if key in paired or key == 1388687882:
            skew_bridge(key, d, np.array(hit.coords[0]), u)
            continue
        # At the east throat the tracks lie south of the Pike. By Cambridge St
        # both road carriageways have swung north of the track fan.
        low, high = (-25, 55) if d < 1840 else (-15, 56) if d < 5200 else (-18, 81)
        if d > 8000:
            high = 47
        overpass(d, rail[d]+u*low, rail[d]+u*high, cross[key])
        continue
    coords = np.asarray(line.coords)
    if tags.get('highway') == 'motorway' and tags.get('ref') == 'I 90':
        elevated = tags.get('bridge') == 'yes' and key not in (86479053, 86479056)
        # Share the bisector at a bend (within and across OSM ways) so neither
        # carriageway opens up a wedge or dividing-wall gap.
        edges = [normal(b-a) for a, b in zip(coords, coords[1:])]
        joins = [shared_join(coords[0], edges[0]),
                 *[(a+b)/(1+np.dot(a, b)) for a, b in zip(edges, edges[1:])],
                 shared_join(coords[-1], edges[-1])]
        for i, (start, finish) in enumerate(zip(coords, coords[1:])):
            for a, b in spans(start, finish, 15):
                d = station((a+b)/2)
                if 1195 <= d < 8330 and not 1870 < d < 2840 and np.linalg.norm((a+b)/2-rail[d]) < 199:
                    na = joins[i] if np.linalg.norm(a-start) < .01 else edges[i]
                    nb = joins[i+1] if np.linalg.norm(b-finish) < .01 else edges[i]
                    motorway(d, a, b, int(tags['lanes']), elevated, na, nb)
    elif key in yard|fan or tags.get('barrier'):
        for start, finish in zip(coords, coords[1:]):
            for a, b in spans(start, finish, 12):
                d = station((a+b)/2)
                if not 308 <= d < 8310 or 1865 < d < 2840:
                    continue
                lateral = np.dot((a+b)/2-rail[d], side(d))
                clear = min(abs(lateral), abs(lateral+4.2))
                if key in yard|fan:
                    if clear > 2.8 and abs(lateral) < 35 and d < 7216 and (d >= 432 or lateral < -7):
                        siding(d, a, b)
                elif clear > 2.6 and abs(lateral) < (30 if d < 1850 else 18) and not tags.get('bridge'):
                    if tags['barrier'] == 'retaining_wall':
                        beam(d, a, b, 1.1, .45, 2.8, STONE)
                        beam(d, a, b, 2.55, .59, .18, CEMENT)
                    elif not (3710 < d < 4365 or 7216 < d < 7876):
                        fence(d, a, b, 1.58, GIRDER)
# The four storage tracks share a gravel apron. Its outer edge follows
# the last surveyed siding. Do not plant trees between the receiving tracks.
for d in range(5800, 6700, 10):
    a, b = rail[d]+side(d)*16, rail[d+10]+side(d+10)*16
    beam(d, a, b, -.25, 25.6, .14, '756d60')

# Continuous fence and parapet above the retaining wall in the Ipswich cut,
# as visible from the train opposite the Pike. No station entrance inferred.
for d in range(3150, 3860, 10):
    a, b = rail[d]-side(d)*7.5, rail[d+10]-side(d+10)*7.5
    beam(d, a, b, .18, .48, .92, STONE)
    beam(d, a, b, .66, .54, .10, CEMENT)

# Concrete bents under the existing elevated structure. The MassDOT cross
# section gives four columns. Fit each pair outside every mapped rail envelope,
# including both tracks of the diverging north (Downeaster/Allston) leg.
north_rail = []
if (folder/'north.json').exists():
    north_rail = np.asarray(json.loads((folder/'north.json').read_text()))
north_lines = []
if len(north_rail) > 1:
    north_axis = LineString(north_rail)
    north_lines.append(north_axis)
    north_t2 = []
    for k in range(len(north_rail)):
        a = north_rail[max(0, k-1)]
        b = north_rail[min(len(north_rail)-1, k+1)]
        n_side = normal(b-a)
        north_t2.append(north_rail[k] - n_side*4.2)
    north_lines.append(LineString(north_t2))
protected = sh.union_all([axis, *north_lines, *[ways[i][1] for i in yard if i in ways]])
for ids in [(8650520, 1328696701, 26404831), (8650886, 931394069)]:
    deck = sh.line_merge(sh.union_all([ways[i][1] for i in ids]))
    assert deck.geom_type == 'LineString'
    for along in np.arange(12, deck.length, 26):
        a, b = [np.array(deck.interpolate(along+offset).coords[0]) for offset in (-1, 1)]
        mid, n = (a+b)/2, normal(b-a)
        d, level = station(mid), pike_level(mid)
        if level < 2:
            continue
        safe = []
        for sign in (-1, 1):
            for gap in (5.6, 6.5, 4.5, 3.5, 2.5):
                p = mid+n*sign*gap
                k = station(p)
                if (sh.distance(protected, Point(p)) > 3.8 and
                        abs(np.dot(p-rail[k], side(k))+4.2) > 3.8):
                    safe.append(p)
                    break
        if safe:
            beam(d, mid-7*n, mid+7*n, level-1.72, 1.78, .8, CEMENT, bridge=True)
            for p in safe:
                post(d, p, n, -.72, level-1.8, 1.3, 1.38, CEMENT, bridge=True)

# The west and north arms share vegetation here, but the street changes
# owner on the bend. Keep both halves of the Harry Agganis Way / Buick
# Street corner clear in the same survey frame as the viaduct.
def campus_corner(ways, anchor):
    rings = []
    for way, half in ((1454034176, 3), (1449623846, 5.25)):
        coords = np.array(ways[way][1].coords)-anchor
        points = [(x*c-z*s, x*s+z*c) for z, x in coords]
        for a, b in zip(points, points[1:]):
            poly = LineString([a, b]).buffer(half, cap_style='square')
            rings.append([round(v, 2) for xy in list(poly.exterior.coords)[:-1] for v in xy])
    return rings


print('Road crossings', len(cross), 'missing', cross.keys()-ways.keys())
clearings = {}
tiles = [dict(leg='west', pack='r2-allston-viaduct', d=5500)]
(folder/'r2-allston-viaduct.json').write_text(json.dumps(viaduct, separators=(',', ':')))
for d, rows in parts.items():
    assert rows, d
    pack = f'r2-pike-{d}'
    # Bake vegetation exclusions once. Split long strips into short rings for
    # the existing spatial index, leaving the gaps between roads available.
    area = sh.union_all(footprints[d]).simplify(.25)
    xmin, zmin, xmax, zmax = area.bounds
    ground = []
    for x in np.arange(math.floor(xmin), xmax, 32):
        for z in np.arange(math.floor(zmin), zmax, 32):
            for piece in sh.get_parts(sh.clip_by_rect(area, x, z, x+32, z+32)):
                if piece.geom_type == 'Polygon' and piece.area > .01:
                    ground.append([round(v, 2) for xy in list(piece.exterior.coords)[:-1] for v in xy])
    if d == 5400:
        ground.extend(campus_corner(ways, rail[d]))
    clearings[pack] = ground
    plan = dict(colours=['#'+v for v in palette], beams=rows)
    (folder/(pack+'.json')).write_text(json.dumps(plan, separators=(',', ':'))+'\n')
    tiles.append(dict(leg='west', pack=pack, d=d))
    print(pack, len(rows))
(folder/'tiles.json').write_text(json.dumps(tiles))
(folder/'westGround.json').write_text(json.dumps(clearings, separators=(',', ':'))+'\n')
