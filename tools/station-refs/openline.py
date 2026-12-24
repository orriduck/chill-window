# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""Trace the open line beside a stop where no rail survey exists: uv run tools/station-refs/openline.py LINE RAIL.geojsonl PROFILE.json.gz

RAIL holds the OSM tracks: osmium tags-filter leg.osm.pbf w/railway=rail, then osmium export --geometry-types=linestring -f geojsonseq.
PROFILE is the input of legscape.py, legtowns.py and lib/railProfile.mjs. Its rail height is an estimate: the ground model under the line,
smoothed, with a straight grade through each mapped tunnel and over each mapped bridge. The source `terrarium` is the AWS Terrain Tiles.
The `trace` settings of LINE name the stop, the points that the line passes, the last one behind the end of the land, and the source of the heights.
`maxGrade` (per mille) holds the rail to the grade of the real line where the ground model carries tree tops.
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
# The ground beside a portal or an abutment is not the rail yet.
PORTAL_M, ZOOM = 40, 14
ATTRIBUTION = {"terrarium": "AWS Terrain Tiles; © OpenStreetMap contributors, ODbL 1.0",
               "tirol": "Datenquelle: Land Tirol - data.tirol.gv.at; © OpenStreetMap contributors, ODbL 1.0"}
SERVICE_COST, SIDE_COST, TUNNEL_COST = 4, 1.6, 6
LOOP_M, TRACKS_M = 2000, 12


def graph(path, to_map):
    out, at, kinds = {}, {}, {}
    for text in open(path):
        f = json.loads(text.lstrip("\x1e"))
        t, p = f["properties"], np.array(f["geometry"]["coordinates"])
        cost = (SERVICE_COST if t.get("service") else 1 if t.get("usage") == "main" else SIDE_COST) * (TUNNEL_COST if t.get("tunnel") else 1)
        e, n = to_map(p[:, 0], p[:, 1])
        keys = [tuple(k) for k in np.round(p, 7).tolist()]
        at.update(zip(keys, zip(e, n)))
        for a, b in zip(keys, keys[1:]):
            d = math.dist(at[a], at[b]) * cost
            if tag := "tunnel" if t.get("tunnel") else "bridge" if t.get("bridge") else None:
                kinds[a, b] = kinds[b, a] = tag
            out.setdefault(a, []).append((b, d))
            out.setdefault(b, []).append((a, d))
    return out, at, kinds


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


def onward(p, tags):
    """A train does not turn back: the path snaps to a point off the through track, runs in and out again. That loop is cut."""
    q, kept = [p[0]], []
    for a, b, tag in zip(p, p[1:], tags):
        m = max(1, math.ceil(math.dist(a, b) / STEP_M))
        q += [a + (b - a) * k / m for k in range(1, m + 1)]
        kept += [tag] * m
    q, out, i = np.array(q), [0], 0
    while i < len(q) - 1:
        ahead = np.hypot(*(q[i + 1:i + LOOP_M // STEP_M] - q[i]).T)
        way = np.cumsum(np.hypot(*np.diff(q[i:i + LOOP_M // STEP_M], axis=0).T))
        back = np.flatnonzero((ahead < TRACKS_M) & (way > 3 * ahead + 30))
        i += int(back[-1]) + 1 if len(back) else 1
        out.append(i)
    return q[out], [kept[j - 1] for j in out[1:]]


def smooth(v, reach, how):
    half = reach // STEP_M
    return how(np.lib.stride_tricks.sliding_window_view(np.pad(v, half, "edge"), 2 * half + 1), axis=1)


def limit_grade(h, per_mille):
    """The mean of the two closest heights with that grade, one from below and one from above."""
    step = per_mille / 1000 * STEP_M
    low, high = h.copy(), h.copy()
    for order in (range(1, len(h)), range(len(h) - 2, -1, -1)):
        for i in order:
            j = i - order.step
            low[i], high[i] = min(low[i], low[j] + step), max(high[i], high[j] - step)
    return (low + high) / 2


def main(name, rail, profile):
    line = load_line(name)
    cfg = line["trace"]
    _, to_map = map_coordinates(line["epsg"])
    edges, at, kinds = graph(rail, to_map)
    keys = list(at)
    xy = np.array([at[k] for k in keys])
    lat, lon = json.loads((ROOT / f"docs/landscape/stations/osm/{cfg['stop']}.json").read_text())["frame"]["origin"]
    marks = [keys[int(np.hypot(*(xy - to_map(lo, la)).T).argmin())] for la, lo in [[lat, lon], *cfg["via"]]]
    # At a through station the nearest node to the platform origin can be
    # on a different track. Both surveys must use the same mapped handoff.
    if "continueFrom" in cfg:
        previous = load_line(cfg["continueFrom"])
        if previous["to"] != line["from"]:
            raise ValueError("The preceding trace ends at another station")
        la, lo = previous["trace"]["via"][-1]
        if (lo, la) not in at:
            raise ValueError("The shared station node is missing from this extract")
        marks[0] = (lo, la)
    row = [marks[0]]
    for a, b in zip(marks, marks[1:]):
        row += path(edges, a, b)[1:]
    p, tags = onward(np.array([at[k] for k in row]), [kinds.get(pair) for pair in zip(row, row[1:])])
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    write_profile(name, line, profile, p, d, tags)


def write_profile(name, line, profile, p, d, tags):
    """Use the mapped chainage for the terrain and structure passes."""
    cfg = line["trace"]
    if "legM" in line and round(d[-1]) != line["legM"]:
        raise ValueError(f"{name}: mapped length {d[-1]:.3f} m differs from the configured length")
    x = np.arange(0, d[-1], STEP_M)
    e, n = np.interp(x, d, p[:, 0]), np.interp(x, d, p[:, 1])
    to_wgs = map_coordinates(line["epsg"])[0]
    if cfg["source"] == "terrarium":
        ground = importlib.import_module("legscape").sample_heights(*to_wgs(e, n), zoom=ZOOM)
    else:
        ground = importlib.import_module(f"{cfg['source']}.bake").heights_at(e, n)
    spans, open_ground = [], np.ones(len(x), bool)
    for i, tag in enumerate(tags):
        if tag:
            if spans and spans[-1][0] == tag and d[i] - spans[-1][2] < 1:
                spans[-1][2] = d[i + 1]
            else:
                spans.append([tag, d[i], d[i + 1]])
    for _, a, b in spans:
        open_ground &= (x < a - PORTAL_M) | (x > b + PORTAL_M)
    # A short dip that no tag names: the median of a longer stretch goes over it.
    height = smooth(smooth(np.interp(x, x[open_ground], ground[open_ground]), DIP_HALF_M, np.median), SMOOTH_M, np.mean)
    if "maxGrade" in cfg:
        before = height
        height = limit_grade(height, cfg["maxGrade"])
        print(f"grade limit {cfg['maxGrade']} per mille moves the rail {np.percentile(np.abs(height - before), 95):.1f} m at p95, {np.abs(height - before).max():.1f} m at most")
    dist = cfg["stopM"] - x if "stopM" in cfg else x
    rows = [[round(float(v), 2) for v in r] for r in zip(dist, dist * 0, dist * 0, e, n, height)]
    along = (lambda v: cfg["stopM"] - v) if "stopM" in cfg else (lambda v: v)
    structures = [{"structureTag": tag, **dict(zip(("startM", "endM"), sorted((round(float(along(a))), round(float(along(b)))))))} for tag, a, b in spans]
    with gzip.open(profile, "wt") as f:
        json.dump({"estimated": True, "source": cfg["source"], "attribution": ATTRIBUTION[cfg["source"]], "samples": sorted(rows), "structures": structures}, f)
    print(f"{name}: {d[-1] / 1000:.1f} km, stop {height[0]:.1f} m, steepest {np.abs(np.gradient(height, STEP_M)).max() * 1000:.0f} per mille, ground against rail p95 {np.percentile(np.abs(ground - height)[open_ground], 95):.1f} m")
    for tag, a, b in spans:
        if b - a > 250:
            print(f"  {tag} {a / 1000:.1f} to {b / 1000:.1f} km")
    for k in range(0, len(x), 500):
        lo, la = to_wgs(e[k], n[k])
        print(f"{x[k] / 1000:5.0f} km {la:.4f},{lo:.4f} {height[k]:6.0f} m")


if __name__ == "__main__":
    main(*sys.argv[1:])
