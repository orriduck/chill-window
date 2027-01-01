# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "shapely"]
# ///
"""Cuts the water of the map beside the lines out of Boston into pieces. sideWater.mjs runs it: lines and known water on stdin, pieces on stdout."""
import json
import math
import sys
from pathlib import Path

import numpy as np
import shapely as sh
from shapely import unary_union
from shapely.geometry import LineString, Polygon, box, shape

LAT0, LON0, AZ = 42.3502374973, -71.0559364384, math.radians(20.321733)
METRE = math.radians(6371008.8)
# As far as the train can look, the grid of the pieces, the least piece and the gap that is closed to the next piece.
REACH_M, CELL_M, LEAST_M2, JOIN_M, FINE_M = 900, 400, 150, .3, 1.5


def local(q):
    e, n = (q[:, 0] - LON0) * METRE * math.cos(math.radians(LAT0)), (q[:, 1] - LAT0) * METRE
    return np.c_[n * math.sin(AZ) - e * math.cos(AZ), n * math.cos(AZ) + e * math.sin(AZ)]


def polygons(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon']


d = json.load(sys.stdin)
lines = {leg: LineString([q[1:] for q in rows]) for leg, rows in d['lines'].items()}
reach = unary_union([l.buffer(REACH_M) for l in lines.values()])
known = unary_union([Polygon(r).buffer(0) for r in d['known']])
bodies = []
for text in Path(sys.argv[1]).open():
    f = json.loads(text.lstrip('\x1e'))
    p, g = f['properties'], shape(f['geometry'])
    if g.geom_type not in ('Polygon', 'MultiPolygon') or p.get('tunnel', 'no') != 'no': continue
    g = sh.transform(g, local)
    g = g if g.is_valid else g.buffer(0)
    if g.intersects(reach): bodies.append(g)
out = []
for number, body in enumerate(polygons(unary_union(bodies))):
    touches = [i for i, r in enumerate(d['known']) if Polygon(r).buffer(2).intersects(body)]
    rest = body.intersection(reach).difference(known.buffer(-JOIN_M)).buffer(-.5).buffer(.5)
    inner = [(round(q.x, 1), round(q.y, 1)) for q in sh.points(np.array(body.buffer(-3).representative_point().coords))] if body.buffer(-3).area else []
    x0, z0, x1, z1 = rest.bounds if not rest.is_empty else (0, 0, 0, 0)
    for i in range(math.floor(x0 / CELL_M), math.floor(x1 / CELL_M) + 1):
        for j in range(math.floor(z0 / CELL_M), math.floor(z1 / CELL_M) + 1):
            for p in polygons(rest.intersection(box(i * CELL_M, j * CELL_M, (i + 1) * CELL_M, (j + 1) * CELL_M))):
                # A cut through the middle of each island, so that no ring has a hole.
                parts = [p]
                while any(q.interiors for q in parts):
                    q = next(q for q in parts if q.interiors)
                    x = Polygon(q.interiors[0]).centroid.x
                    a, b, c, e = q.bounds
                    parts.remove(q)
                    parts += polygons(q.intersection(box(a - 1, b - 1, x, e + 1))) + polygons(q.intersection(box(x, b - 1, c + 1, e + 1)))
                for q in parts:
                    q = q.simplify(FINE_M)
                    if q.is_empty or q.area < LEAST_M2 or q.geom_type != 'Polygon': continue
                    c = q.representative_point()
                    leg = min(lines, key=lambda k: lines[k].distance(c))
                    s = lines[leg].project(c) / lines[leg].length
                    at = d['lines'][leg]
                    grid = [[round(x, 1), round(z, 1)] for x in np.linspace(*q.bounds[::2], 9) for z in np.linspace(*q.bounds[1::2], 9) if q.buffer(-2).contains(sh.Point(x, z))]
                    out.append(dict(body=number, leg=leg, d=round(at[0][0] + s * (at[-1][0] - at[0][0])), known=touches, probe=grid + inner, area=round(q.area), ring=[[round(float(v), 1) for v in w] for w in q.exterior.coords[:-1]]))
print(json.dumps(out))
