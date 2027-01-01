# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==12.0.0", "pyproj==3.8.0", "shapely>=2"]
# ///
"""Generate the proposed Côte-Nord connection and follow the mapped Cartier main to the stop.
Input is the GeoJSON sequence of rail, river, coast and trunk ways in the area card.
"""
import base64
import gzip
import json
import sys

import numpy as np
from shapely.geometry import LineString, Point
from pyproj import Geod

from line import ROOT, load_line, map_coordinates, output
from legscape import sample_heights
from openline import ATTRIBUTION, STEP_M, limit_grade, onward, smooth

NAME = "baie-comeau-port-cartier"


def route(cfg, ways, project):
    via = [project(lon, lat) for lat, lon in cfg["trace"]["via"]]
    # Round the proposed alignment, extending its first/last tangents across the filter.
    # Follow the SOPOR departure surveyed for the previous stop. In this
    # frame along is positive forward and left is positive inland.
    card = json.loads((ROOT / "docs/landscape/stations/osm/baie-comeau.line.json").read_text())
    frame = card["frame"]
    if frame["origin"] != cfg["trace"]["via"][0]:
        raise ValueError("Check Baie-Comeau handoff")
    lat, lon = frame["origin"]
    geod = Geod(ellps="WGS84")
    branch = []
    for ahead, left in card["outbound"]["line"]:
        bearing = frame["travelBearingDeg"] - np.degrees(np.arctan2(left, ahead))
        x, y, _ = geod.fwd(lon, lat, bearing, np.hypot(ahead, left))
        branch.append(project(x, y))
    anchors = np.array([branch[-1], *via[1:-1]])
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(anchors, axis=0).T))]
    grid = np.linspace(0, s[-1], round(s[-1] / 10) + 1)
    kernel = np.exp(-0.5 * (np.arange(-200, 201) / 50)**2)
    curve = np.array([np.convolve(np.pad(np.interp(grid, s, col), 200, 'reflect', reflect_type='odd'),
                                  kernel / kernel.sum(), 'valid') for col in anchors.T]).T
    # Follow the AMIC main eastbound from the east abutment at Rivière aux Rochers.
    rail = []
    for key in (73584688, 73905737, 73905763, 73905728, 73905790):
        coords = ways[key]["geometry"]["coordinates"]
        if coords[0][0] > coords[-1][0]:
            coords.reverse()
        if rail and rail[-1] != coords[0]:
            raise ValueError(f"Cartier main disconnected at way {key}")
        rail.extend(coords[1:] if rail else coords)
    rail = rail[:rail.index(cfg["trace"]["via"][-1][::-1])+1]
    mapped = np.array([project(*p) for p in rail])
    if np.linalg.norm(curve[-1] - mapped[0]) > 0.1:
        raise ValueError("Check Cartier junction")
    path = np.vstack((branch[:-1], curve[:-1], mapped))
    return onward(path, [None] * (len(path)-1))[0]


def coast(lake, features, cover, merged, line, wgs):
    """Close OSM coastline chains against the cut, keeping islands as holes."""
    from shapely.geometry import box, mapping, shape
    from shapely.ops import polygonize, unary_union

    clip = box(*lake["coastBox"])
    shore = [shape(f["geometry"]).intersection(clip) for f in features
             if f["properties"].get("natural") == "coastline"]
    sea, = [p for p in polygonize(unary_union([clip.boundary, *shore]))
            if p.contains(Point(*lake["coastPoint"]))]
    span = sea.intersection(LineString(np.column_stack(wgs(*line.xy))))
    if span.geom_type != "LineString" or span.is_empty:
        raise ValueError("Check the single tidal crossing of Baie des Anglais")
    with open(merged, "w") as out, open(cover) as src:
        print(json.dumps({"type": "Feature", "properties": {"natural": "water", "name": lake["names"][0]},
                          "geometry": mapping(sea)}), file=out)
        for row in src:
            out.write(row)


def intervals(mask):
    edges = np.flatnonzero(np.diff(np.r_[False, mask, False]))
    return edges.reshape(-1, 2)


def main(src, profile, cover, merged):
    cfg = load_line(NAME)
    wgs, project = map_coordinates(cfg["epsg"])
    with open(src) as f:
        features = [json.loads(row.lstrip("\x1e")) for row in f]
    xy = route(cfg, {f["properties"]["@id"]: f for f in features}, project)
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]
    if round(d[-1]) != cfg["legM"]:
        raise ValueError(f"Check mapped length {d[-1]}")
    line = LineString(xy)
    x = np.arange(0, d[-1], STEP_M)
    e, n = (np.interp(x, d, col) for col in xy.T)
    terrain = sample_heights(*wgs(e, n), zoom=14)
    ground = smooth(smooth(terrain, 150, np.median), 120, np.mean)
    slope = cfg["trace"]["maxGrade"] / 1000
    h = limit_grade(ground, slope * 1000)
    # Descend inside the plateau before the Pentecôte meanders. The grade
    # envelope alone would join three valleys on one 12 km viaduct.
    for chainage, deck in cfg["trace"]["valleyDecksM"]:
        h = np.minimum(h, deck + slope * np.abs(x - chainage))
    # Level landings at both design elevations, with the same grade limit on the approaches.
    for distance, level in [(x, 21.4), (d[-1] - x, 18)]:
        reach = slope * np.maximum(0, distance - 320)
        h = np.clip(h, level - reach, level + reach)

    # Rising viaduct over Baie des Anglais, from the port spur to the bluff.
    # The interpolation over 3.6 km of tidal water must not follow the seabed.
    h = np.maximum(h, np.minimum(21.4 + 0.011 * np.maximum(0, x - 360),
                                  83 - slope * np.maximum(0, x - 6000)))
    # Estimate structures from sustained relief and mapped waterways. Preserve the
    # existing bridge over the Dominique even where the ground model misses it.
    bridge = np.zeros(len(x), bool)
    for a, b in intervals(h - ground > 12):
        if (b - a) * STEP_M >= 140:
            bridge[a:b] = True
    bridge |= (x >= 1850) & (x <= 5650)
    for f in features:
        t = f["properties"]
        if t.get("waterway") != "river":
            continue
        river = LineString([project(*p) for p in f["geometry"]["coordinates"]])
        cross = line.intersection(river)
        width = cfg["towns"]["rivers"].get(t.get("name"), 16)
        for pt in getattr(cross, "geoms", [cross]):
            if not pt.is_empty:
                bridge |= np.abs(x - line.project(pt)) <= width / 2 + 15
    spans = []
    for kind, mask, minimum in [("bridge", bridge, 20), ("tunnel", (ground - h > 12) & ~bridge, 200)]:
        for a, b in intervals(mask):
            if (b - a) * STEP_M >= minimum:
                spans.append(dict(structureTag=kind, startM=int(x[a]), endM=int(x[b-1]+STEP_M)))
    rows = np.column_stack([x, x*0, x*0, e, n, h]).round(2).tolist()
    rows.append([cfg["legM"], 0, 0, *np.round(xy[-1], 2), 18])
    data = dict(estimated=True, source="terrarium", attribution=ATTRIBUTION["terrarium"],
                samples=rows, structures=sorted(spans, key=lambda q: q["startM"]))
    with open(profile, "wb") as out:
        out.write(gzip.compress(json.dumps(data).encode(), mtime=0))
    print(len(rows), "samples,", len(spans), "structures,", np.max(np.abs(np.diff(h))) / STEP_M, "max grade")
    coast(cfg["scape"]["lakes"][0], features, cover, merged, line, wgs)

    s = np.arange(0, d[-1], 20)
    e, n = (np.interp(s, d, col) for col in xy.T)
    direction = np.unwrap(np.arctan2(-np.diff(e), np.diff(n)))
    weights = np.exp(-0.5 * (np.arange(-8, 9) / 2)**2)
    bends = np.convolve(np.diff(direction) / 20, weights / weights.sum(), mode="same")
    data = json.dumps(np.rint(bends * 1e6).astype(int).tolist(), separators=(",", ":"))
    output(NAME, "bends").write_text(
        "// Generated by tools/station-refs/cartier.py. © OpenStreetMap contributors, ODbL.\n"
        f"export const STEP_M = 20\nexport const BENDS: readonly number[] = {data}\n")


def arrival_ground(profile):
    """Measure the embankment before the stop. trackCuts adds yard cuttings to this strip."""
    from trackside import OFFSETS, UNIT_M

    cfg = load_line(NAME)
    wgs, _ = map_coordinates(cfg["epsg"])
    samples = np.array(json.load(gzip.open(profile))["samples"])
    # Leave the station apron and freight sidings on their station datum.
    start, end = -4500, -500
    at = np.arange(start, end + 1, STEP_M) + cfg["legM"]
    e, n, rail = (np.interp(at, samples[:, 0], samples[:, k]) for k in (3, 4, 5))
    de, dn = np.gradient(e), np.gradient(n)
    offset = np.array([side * o for side in (1, -1) for o in OFFSETS[1:]])
    scale = offset / np.hypot(de, dn)[:, None]
    lon, lat = wgs(e[:, None] - dn[:, None] * scale, n[:, None] + de[:, None] * scale)
    terrain = sample_heights(lon.ravel(), lat.ravel(), zoom=14).reshape(lon.shape)
    codes = np.clip(np.rint((terrain - rail[:, None]) / UNIT_M), -127, 127).astype("i1")
    path = ROOT / "public/stations/port-cartier.terrain.json"
    data = json.loads(path.read_text())
    data["trackside"] = dict(startM=start, stepM=STEP_M, offsets=OFFSETS[1:], unitM=UNIT_M,
                             h=base64.b64encode(codes.tobytes()).decode())
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))


def station_coast():
    """Keep the estuary up to the port yard. Beyond it the next leg must supply its own coast."""
    from shapely.geometry import Polygon, box
    from shapely.validation import make_valid

    base = ROOT / "docs/landscape/stations/osm"
    path = base / "port-cartier.corridor.json.gz"
    corridor = json.loads(gzip.decompress(path.read_bytes()))
    track = json.loads((base / "port-cartier.line.json").read_text())
    end = max(a for a, _ in track["outbound"]["line"][:100]) + 500
    window = box(-11000, -11000, end, 11000)
    water = []
    for area in corridor["water"]:
        # Relation 1140853 lies entirely beyond the yard on the next leg.
        if all(a > end for ring in area["local"] for a, _ in ring):
            continue
        if not area["id"].startswith("coastline/"):
            water.append(area)
            continue
        outer, *holes = area["local"]
        sea = make_valid(Polygon(outer, holes)).intersection(window)
        for part in getattr(sea, "geoms", [sea]):
            if part.geom_type == "Polygon" and part.area > 1:
                local = [np.round(r.coords, 1).tolist() for r in [part.exterior, *part.interiors]]
                water.append(dict(id=f"coastline/{len(water)}", local=local))
    corridor["water"] = water
    path.write_bytes(gzip.compress(json.dumps(corridor, separators=(",", ":")).encode(), mtime=0))


if __name__ == "__main__":
    if sys.argv[1:] == ["--station"]:
        station_coast()
    elif sys.argv[1] == "--arrival":
        arrival_ground(sys.argv[2])
    else:
        main(*sys.argv[1:])
