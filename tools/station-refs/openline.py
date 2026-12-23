# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""Trace the open line beside a stop where no rail survey exists: uv run tools/station-refs/openline.py LINE RAIL.geojsonl PROFILE.json.gz

RAIL holds the OSM tracks: osmium tags-filter leg.osm.pbf w/railway=rail, then osmium export --geometry-types=linestring -f geojsonseq.
PROFILE is the input of legscape.py and legtowns.py. Its rail height is an estimate: the ground model under the line, smoothed.
The `trace` settings of LINE name the stop, the points that the line passes, the last one behind the end of the land, and the source of the heights.
A line that arrives at the stop counts its distance back from `stopM`, the length of the game leg.
"""
import gzip
import heapq
import importlib
import json
import math
import sys

import numpy as np

from line import ROOT, load_line, map_coordinates

STEP_M, SMOOTH_M, DIP_HALF_M = 10, 120, 150
SERVICE_COST, SIDE_COST, TUNNEL_COST = 4, 1.6, 6


def graph(path, to_map):
    out, at = {}, {}
    for text in open(path):
        f = json.loads(text.lstrip("\x1e"))
        t, p = f["properties"], np.array(f["geometry"]["coordinates"])
        cost = (SERVICE_COST if t.get("service") else 1 if t.get("usage") == "main" else SIDE_COST) * (TUNNEL_COST if t.get("tunnel") else 1)
        e, n = to_map(p[:, 0], p[:, 1])
        keys = [tuple(k) for k in np.round(p, 7).tolist()]
        at.update(zip(keys, zip(e, n)))
        for a, b in zip(keys, keys[1:]):
            d = math.dist(at[a], at[b]) * cost
            out.setdefault(a, []).append((b, d))
            out.setdefault(b, []).append((a, d))
    return out, at


def path(edges, start, goal):
    best, back, heap = {start: 0}, {}, [(0, start)]
    while heap:
        c, k = heapq.heappop(heap)
        if k == goal:
            break
        if c > best[k]:
            continue
        for to, d in edges[k]:
            if c + d < best.get(to, math.inf):
                best[to], back[to] = c + d, k
                heapq.heappush(heap, (c + d, to))
    row = [goal]
    while row[-1] != start:
        row.append(back[row[-1]])
    return row[::-1]


def smooth(v, reach, how):
    half = reach // STEP_M
    return how(np.lib.stride_tricks.sliding_window_view(np.pad(v, half, "edge"), 2 * half + 1), axis=1)


def main(name, rail, profile):
    line = load_line(name)
    cfg = line["trace"]
    _, to_map = map_coordinates(line["epsg"])
    edges, at = graph(rail, to_map)
    keys = list(at)
    xy = np.array([at[k] for k in keys])
    lat, lon = json.loads((ROOT / f"docs/landscape/stations/osm/{cfg['stop']}.json").read_text())["frame"]["origin"]
    marks = [keys[int(np.hypot(*(xy - to_map(lo, la)).T).argmin())] for la, lo in [[lat, lon], *cfg["via"]]]
    row = [marks[0]]
    for a, b in zip(marks, marks[1:]):
        row += path(edges, a, b)[1:]
    p = np.array([at[k] for k in row])
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    x = np.arange(0, d[-1], STEP_M)
    e, n = np.interp(x, d, p[:, 0]), np.interp(x, d, p[:, 1])
    ground = importlib.import_module(f"{cfg['source']}.bake").heights_at(e, n)
    # A bridge shows as a dip of the ground: the median of a longer stretch goes over it.
    height = smooth(smooth(ground, DIP_HALF_M, np.median), SMOOTH_M, np.mean)
    dist = cfg["stopM"] - x if "stopM" in cfg else x
    rows = [[round(float(v), 2) for v in r] for r in zip(dist, dist * 0, dist * 0, e, n, height)]
    with gzip.open(profile, "wt") as f:
        json.dump({"estimated": True, "samples": sorted(rows)}, f)
    print(f"{name}: {d[-1] / 1000:.1f} km, stop {height[0]:.1f} m, steepest {np.abs(np.gradient(height, STEP_M)).max() * 1000:.0f} per mille, ground against rail p95 {np.percentile(np.abs(ground - height), 95):.1f} m")
    to_wgs = map_coordinates(line["epsg"])[0]
    for k in range(0, len(x), 500):
        lo, la = to_wgs(e[k], n[k])
        print(f"{x[k] / 1000:5.0f} km {la:.4f},{lo:.4f} {height[k]:6.0f} m")


if __name__ == "__main__":
    main(*sys.argv[1:])
