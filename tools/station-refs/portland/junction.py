#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "shapely"]
# ///
"""One surface for a street junction: the carriageways as one area with round corners, its kerbs, footways and islands.

westLand.mjs calls it with a JSON list on stdin. Each junction has `streets` (rows of [x, y, left, right]: a line with the width
to each side), `radius` of the corners, `clip` (the ring in which the junction is drawn), `open` (rings without a kerb) and
`slope` (the direction in which the ground falls). The answer has the layers as slabs of four corners, cut along the slope, so
that the two ends of a slab are level.
"""
import json, sys
import numpy as np
from shapely import unary_union
from shapely.geometry import Polygon

KERB_M, FOOTWAY_M, FINE_M, LAP_M = .22, 2.2, .025, .01


def smooth(rows, passes=3):
    p = np.array(rows, float)
    for _ in range(passes):
        cut = np.stack([p[:-1] * .75 + p[1:] * .25, p[:-1] * .25 + p[1:] * .75], 1).reshape(-1, p.shape[1])
        p = np.vstack([p[:1], cut[1:-1], p[-1:]])
    return p


def carriageway(rows):
    p = smooth(rows)
    way = np.gradient(p[:, :2], axis=0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    side = np.stack([-way[:, 1], way[:, 0]], 1)
    return Polygon(np.vstack([p[:, :2] + side * p[:, 2:3], (p[:, :2] - side * p[:, 3:4])[::-1]])).buffer(0)


def parts(area):
    return [g for g in getattr(area, 'geoms', [area]) if g.geom_type == 'Polygon' and g.area > .02]


def slabs(area, slope):
    c, s = slope
    turn = lambda q: (q[0] * c + q[1] * s, -q[0] * s + q[1] * c)
    back = lambda u, v: (round(u * c - v * s, 3), round(u * s + v * c, 3))
    out = []
    for poly in parts(area):
        rings = [[turn(q) for q in r.coords] for r in [poly.exterior, *poly.interiors]]
        levels = sorted({round(u, 3) for r in rings for u, _ in r})
        levels = [u for i, u in enumerate(levels) if not i or u - levels[i - 1] > .004]
        edges = [(r[i], r[i + 1]) for r in rings for i in range(len(r) - 1)]
        for a, b in zip(levels, levels[1:]):
            m = (a + b) / 2
            over = sorted(((p, q) for p, q in edges if min(p[0], q[0]) < m < max(p[0], q[0])), key=lambda e: e[0][1] + (e[1][1] - e[0][1]) * (m - e[0][0]) / (e[1][0] - e[0][0]))
            at = lambda e, u: e[0][1] + (e[1][1] - e[0][1]) * (u - e[0][0]) / (e[1][0] - e[0][0])
            for lo, hi in zip(over[::2], over[1::2]):
                u, v = a - LAP_M, b + LAP_M
                out.append([back(u, at(lo, u)), back(u, at(hi, u)), back(v, at(hi, v)), back(v, at(lo, v))])
    return out


def build(j):
    clip, r = Polygon(j['clip']), j['radius']
    raw = unary_union([carriageway(s) for s in j['streets']])
    islands = [Polygon(ring) for g in parts(raw) for ring in g.interiors]
    road = unary_union([Polygon(g.exterior) for g in parts(raw.buffer(r).buffer(-r))])
    islands = unary_union([i.buffer(-.9).buffer(.6) for i in islands])
    road = road.difference(islands).intersection(clip).simplify(FINE_M)
    free = unary_union([Polygon(o) for o in j['open']])
    kerb = road.buffer(KERB_M).difference(road).difference(free).intersection(clip)
    walk = road.buffer(KERB_M + FOOTWAY_M).difference(road.buffer(KERB_M)).difference(free).intersection(clip)
    walk = walk.union(islands.buffer(-KERB_M))
    return {'road': slabs(road, j['slope']), 'kerb': slabs(kerb.simplify(FINE_M), j['slope']), 'footway': slabs(walk.simplify(FINE_M), j['slope']),
            'outline': [[round(x, 2), round(y, 2)] for g in parts(road) for x, y in g.exterior.coords]}


json.dump([build(j) for j in json.load(sys.stdin)], sys.stdout)
