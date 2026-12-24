# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely>=2,<3"]
# ///
"""Subdivide mapped river sheets beside Providence after rebuilding its kit.

Coordinates are decimetres in the station frame. Keep the shoreline and
holes. Six metre faces follow the approach terrain instead of spanning
both banks with a single high triangle across the running rails.
"""
import json
from pathlib import Path

from shapely import Polygon, box, get_parts, set_precision, union_all

KIT = Path(__file__).resolve().parents[2] / "public/stations/providence.json"
# Source vertex, followed by the area of the railway crossing in metres.
CROSSINGS = {
    (-6014, 5558): (-345, -55, -260, 57),
    (69967, 62540): (6820, 2960, 6990, 3090),
    (-82706, -41369): (-8090, -4300, -7600, -4180),
}
STEP = 60


def points(flat):
    return list(zip(flat[::2], flat[1::2]))


def pack(ring):
    return [int(v) for p in list(ring.coords)[:-1] for v in p]


def subdivide(rings, extent):
    polygon = set_precision(Polygon(points(rings[0]), [points(r) for r in rings[1:]]), 1)
    a, l, b, r = (v * 10 for v in extent)
    pieces = list(get_parts(polygon - box(a, l, b, r)))
    for i in range(a, b, STEP):
        for j in range(l, r, STEP):
            cell = box(i, j, min(i + STEP, b), min(j + STEP, r))
            pieces.extend(get_parts(polygon & cell))
    faces = [f for f in pieces if f.geom_type == "Polygon" and f.area > 0]
    if polygon.symmetric_difference(union_all(faces)).area > 0:
        raise ValueError("Water boundary changed")
    return [[pack(f.exterior), *(pack(h) for h in f.interiors)] for f in faces]


def main():
    kit = json.loads(KIT.read_text())
    water, remaining = [], CROSSINGS.copy()
    for rings in kit["water"]:
        bounds = remaining.pop(tuple(rings[0][:2]), None)
        water.extend(subdivide(rings, bounds) if bounds else [rings])
    if remaining:
        raise ValueError("Expected all original crossings from a fresh Providence kit")
    kit["water"] = water
    KIT.write_text(json.dumps(kit, separators=(",", ":"), ensure_ascii=False))


if __name__ == "__main__":
    main()
