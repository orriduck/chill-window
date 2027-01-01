# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy", "pillow", "pyproj", "shapely"]
# ///
"""Proposed Côte-Nord approach, then SOPOR. See the area card for the osmium export."""
import gzip
import json
import sys
from itertools import chain
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d
from shapely.geometry import LineString, Point, box, mapping, shape
from shapely.ops import polygonize, unary_union

from line import load_line, map_coordinates, output
from openline import graph, path, write_profile

NAME = "tadoussac-baie-comeau"


def distance(points):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(points, axis=0).T))]


def sample(points, at):
    return np.column_stack([np.interp(at, distance(points), col) for col in points.T])


def survey(folder):
    cfg = load_line(NAME)
    wgs, project = map_coordinates(cfg["epsg"])
    clip = box(-69.86, 48.04, -68.015, 49.33)
    shore = [clip.boundary]
    with (folder / "highway").open("w") as road, (folder / "railway").open("w") as rail:
        for row in (folder / "ways.geojsonl").open():
            feature = json.loads(row.lstrip("\x1e"))
            tags = feature["properties"]
            if tags.get("natural") == "coastline":
                shore.append(shape(feature["geometry"]).intersection(clip))
            elif tags.get("highway") in ("trunk", "trunk_link") and tags.get("ref") == "138":
                road.write(row)
            elif tags.get("railway") == "rail":
                rail.write(row)
    sea, = [p for p in polygonize(unary_union(shore)) if p.contains(Point(-68.7, 48.69))]
    if sea.area > clip.area / 2:
        raise ValueError("Incomplete St Lawrence coastline")
    (folder / "sea.geojsonl").write_text(json.dumps({
        "type": "Feature", "geometry": mapping(sea),
        "properties": {"natural": "water", "name": cfg["scape"]["lakes"][0]["names"][0]}
    }) + "\n")

    def trace(file, start, end):
        edges, nodes, _ = graph(folder / file, project)
        return np.array([nodes[k] for k in path(edges, start, end)])

    highway = trace("highway", (-69.724454, 48.1419913), (-68.2530379, 49.2076395))
    branch = trace("railway", (-68.222296, 49.2131364), (-68.1492016, 49.2249801))
    # Follow the regional highway corridor, cutting across local bends and
    # bypassing the town approaches. The passenger link is a design estimate.
    p = sample(highway, np.arange(3500, distance(highway)[-1] - 1400, 20))
    p = gaussian_filter1d(p, 115, axis=0)
    de, dn = np.gradient(p, axis=0).T
    p += np.column_stack([-dn, de]) * (125 / np.hypot(de, dn))[:, None]
    start = np.array(project(-69.71142, 48.142757))
    tangent = branch[0] - branch[1]
    lead = branch[0] + tangent * 600 / np.linalg.norm(tangent)
    controls = np.vstack([start, start + [780, -146], p, lead, branch[0]])
    link = sample(controls, np.arange(0, distance(controls)[-1], 10))
    link = gaussian_filter1d(link, 25, axis=0)
    points = np.vstack([start, link[35:-40], branch])
    d = distance(points)
    print("length, SOPOR join", d[-1], d[-len(branch)], flush=True)
    if "legM" not in cfg:
        return

    # An opening spans the mapped water, including islands and side channels.
    track = LineString(points)
    route = LineString(np.column_stack(wgs(*points.T)))
    tags = np.full(len(points) - 1, None, dtype=object)
    for row in chain((folder / "water.geojsonl").open(), (folder / "sea.geojsonl").open()):
        f = json.loads(row.lstrip("\x1e"))
        if f["geometry"]["type"] not in ("Polygon", "MultiPolygon"):
            continue
        water = shape(f["geometry"])
        if not water.is_valid:
            water = water.buffer(0)
        if not water.intersects(route):
            continue
        crossing = route.intersection(water)
        for segment in getattr(crossing, "geoms", [crossing]):
            if segment.geom_type != "LineString":
                continue
            a, b = sorted(track.project(Point(project(*pt))) for pt in (segment.coords[0], segment.coords[-1]))
            if b - a >= 8:
                tags[(d[1:] > a - 8) & (d[:-1] < b + 8)] = "bridge"
                print(f["properties"].get("name"), round(a), round(b))

    profile = folder / "profile.json.gz"
    write_profile(NAME, cfg, profile, points, d, tags)
    survey = json.load(gzip.open(profile))
    rows = survey["samples"]
    # The two platform datums constrain the estimated grade through the towns.
    for row in rows:
        rise = .018 * max(0, row[0] - 180)
        fall = .018 * max(0, d[-1] - row[0] - 220)
        row[5] = round(max(5, 23.1 - rise, 21.4 - fall, min(row[5], 23.1 + rise, 21.4 + fall)), 2)
    # Estimated deck datums from the Terrarium bank heights and a 6–10 m
    # opening. A moving average alone spans the narrow valleys at ridge
    # height. Extend the approach at up to 18 per mille in both directions.
    at, rail = np.array([(r[0], r[5]) for r in rows]).T
    for middle, deck in [(16218, 18), (20609, 14), (36508, 9), (37755, 8),
                         (39087, 11), (96572, 18), (104449, 13), (126855, 10)]:
        rail = np.minimum(rail, deck + .018 * np.maximum(0, abs(at - middle) - 125))
    for row, height in zip(rows, rail):
        row[5] = round(height, 2)
    rows.append([cfg["legM"], 0, 0, *np.round(points[-1], 2), 21.4])
    with gzip.GzipFile(profile, "wb", mtime=0) as stream:
        stream.write(json.dumps(survey).encode())
    xy = sample(points, np.arange(0, d[-1], 20))
    heading = np.unwrap(np.arctan2(-np.diff(xy[:, 0]), np.diff(xy[:, 1])))
    # Difference quantised headings so rounding does not compound along 183 km.
    bends = np.diff(np.rint(gaussian_filter1d(heading, 2) * 1e6 / 20))
    values = json.dumps(bends.astype(int).tolist(), separators=(",", ":"))
    output(NAME, "bends").write_text(
        "// Generated by tools/station-refs/coteNord.py. © OpenStreetMap contributors, ODbL.\n"
        f"export const STEP_M = 20\nexport const BENDS: readonly number[] = {values}\n")


if __name__ == "__main__":
    survey(Path(sys.argv[1]))
