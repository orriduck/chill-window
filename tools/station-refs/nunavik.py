# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy", "pyproj", "pillow", "shapely>=2.1"]
# ///
"""Bake the proposed Nunavik line from OSM polygons and Terrarium. See the area card."""
import base64
import gzip
import json
import sys
from pathlib import Path

import numpy as np
import shapely as sh
from pyproj import Geod
from scipy.ndimage import gaussian_filter1d, binary_closing
from shapely.ops import polygonize, unary_union

from legscape import OFFSETS, UNIT_M, sample_heights
from line import ROOT, load_line, map_coordinates, output
from openline import limit_grade
from saguenay import chain, curvature

NAME = "schefferville-kuujjuaq"


def alignment(cfg):
    trace = cfg["trace"]
    _, project = map_coordinates(cfg["epsg"])
    points = np.array([project(lon, lat) for lat, lon in trace["via"]])
    # A tangent through both stations, in true rather than grid north.
    geod = Geod(ellps="WGS84")
    for i, angle, reach in [(0, trace["bearingsDeg"][0], 1050), (-1, trace["bearingsDeg"][1], -4500)]:
        lat, lon = trace["via"][i]
        xy = project(*geod.fwd(lon, lat, angle, reach)[:2])
        points = np.insert(points, i + 1 if i == 0 else i, xy, axis=0)
    d = chain(points)
    u = np.linspace(0, d[-1], round(d[-1] / 10) + 1)
    # Reflect along the tangent so smoothing leaves the endpoints in place.
    p = np.column_stack([np.interp(u, d, v) for v in points.T])
    pad = np.pad(p, ((200, 200), (0, 0)), mode="reflect", reflect_type="odd")
    p = gaussian_filter1d(pad, 48, axis=0)[200:-200]
    d = chain(p)
    length = round(d[-1])
    print("UTM length", d[-1], "bounds", p.min(axis=0), p.max(axis=0), flush=True)
    s = np.r_[np.arange(0, length, 10), length]
    return s, np.column_stack([np.interp(s, d, v) for v in p.T])


def heights(wgs, points, zoom):
    # Keep the DEM mosaic local even for a 380 km diagonal.
    return np.concatenate([sample_heights(*wgs(*block.T), zoom=zoom)
                           for block in np.array_split(points, 24)])


def mapped_cover(path):
    # The tidal Koksoak is mapped as coastline, including mid-channel islands.
    clip = sh.box(-68.46, 58.05, -68.25, 58.17)
    shores = [clip.boundary]
    groups = {key: [] for key in ["water", "wetland", "forest", "built", "river"]}
    for line in path.open():
        f = json.loads(line.lstrip("\x1e"))
        t, geom = f["properties"], f["geometry"]
        kind = t.get("natural")
        if geom["type"] == "LineString":
            if kind == "coastline":
                shores.append(sh.geometry.shape(geom).intersection(clip))
            elif t.get("waterway") in ("river", "stream"):
                groups["river"].append(sh.geometry.shape(geom))
        elif geom["type"] in ("Polygon", "MultiPolygon"):
            key = ("water" if kind == "water" or t.get("waterway") == "riverbank" else
                   "wetland" if kind == "wetland" else
                   "forest" if kind == "wood" or t.get("landuse") == "forest" else
                   "built" if t.get("landuse") else None)
            if key:
                groups[key].append(sh.geometry.shape(geom))
    estuary, = [g for g in polygonize(unary_union(shores)) if g.contains(sh.Point(-68.375, 58.092))]
    if estuary.contains(sh.Point(-68.3696, 58.1163)) or estuary.area > clip.area / 2:
        raise ValueError("Incomplete Koksoak coastline")
    groups["water"].append(estuary)
    return {key: sh.STRtree(geoms) for key, geoms in groups.items()}


def mask(tree, points):
    result = np.zeros(len(points), bool)
    result[tree.query(points, predicate="intersects")[0]] = True
    return result


def ranges(wet):
    return np.flatnonzero(np.diff(np.r_[False, wet, False])).reshape(-1, 2)


def survey(cfg, path, profile):
    s, p = alignment(cfg)
    wgs, _ = map_coordinates(cfg["epsg"])
    cover = mapped_cover(path)
    ground = heights(wgs, p, 14)
    ll = np.column_stack(wgs(*p.T))
    segments = sh.linestrings(np.stack([ll[:-1], ll[1:]], axis=1))
    wet = np.r_[mask(cover["water"], segments) | mask(cover["river"], segments), False]
    bog = np.r_[mask(cover["wetland"], segments), False]
    if not wet[-250] or wet[-1]:
        raise ValueError("Missing Koksoak approach")
    # Each opening reaches dry ground. Carry short islands on the same deck.
    spans = [[int(s[a]-30), int(s[b]+30)] for a, b in ranges(binary_closing(wet, np.ones(15)))]
    print("water, muskeg m", wet.sum()*10, bog.sum()*10, "spans", len(spans), spans[:4], spans[-6:])
    at = p[::10]
    de, dn = np.gradient(at, axis=0).T
    side = np.column_stack((dn, -de)) / np.hypot(de, dn)[:, None]
    offsets = np.r_[np.negative(OFFSETS), OFFSETS]
    xy = (at[:, None] + side[:, None] * offsets[None, :, None]).reshape(-1, 2)
    cells = sh.points(*wgs(*xy.T))
    z = heights(wgs, xy, 12)
    flags = {k: mask(cover[k], cells) for k in ("water","forest","built")}
    bake(cfg, profile, s, p, ground, wet, bog, spans, z, flags)


def rail_levels(cfg, s, ground, wet, bog):
    # Tidal DEM samples include bathymetry and false shelves. Use the design
    # waterline through both Koksoak channels and a continuous high approach.
    tidal = (s > s[-1]-4100) & wet
    ground = np.where(tidal, 0, ground)
    target = ground + np.where(wet, 9, np.where(bog, 6, 1.5))
    target[tidal] = 30
    # Leave smoothing headroom below 18 per mille. Where the balanced
    # grade would dip into water, carry the deck constraint both ways.
    rate = (cfg["trace"]["maxGrade"] - 0.5) / 1000
    rail = limit_grade(gaussian_filter1d(target, 12), rate*1000)
    rail = np.where(wet | bog, np.maximum(rail, target), rail)
    for order in (range(1, len(s)), range(len(s)-2, -1, -1)):
        for i in order:
            rail[i] = max(rail[i], rail[i-order.step] - rate * 10)
    for end, (dist, stop) in enumerate(zip((s, s[-1]-s), cfg["trace"]["stopElevationsM"])):
        # The runtime also eases from level to the profile for the first
        # 2.1 km. Reserve grade for the derivative of that interpolation.
        rise = np.maximum(0, dist-460) * rate
        if end == 0:
            rise -= np.clip(dist-460, 0, 1640) * (rate-0.009)
        rail = np.clip(rail, stop-rise, stop+rise)
    return gaussian_filter1d(rail, 8)


def bake(cfg, profile, s, p, ground, wet, bog, spans, z, flags):
    length = int(s[-1])
    rail = rail_levels(cfg, s, ground, wet, bog)
    # Bore through sustained high rock cuts, with portals clear of bridge seats.
    rock = (ground - rail > 6) & ~wet
    tunnels = [[int(s[a]), int(s[b-1])] for a, b in ranges(rock)
               if b-a >= 30 and (ground-rail)[a:b].max() > 18
               and not any(x-60 < s[b] and y+60 > s[a] for x, y in spans)]
    rows = np.column_stack((s, s*0, s*0, p, rail)).round(2)
    structures = [dict(structureTag=kind, startM=a, endM=b)
                  for kind, intervals in [("bridge", spans), ("tunnel", tunnels)] for a,b in intervals]
    data = dict(estimated=True, source="Nunavik design #611", samples=rows.tolist(),
                attribution="AWS Terrain Tiles and © OpenStreetMap contributors (ODbL)", structures=structures)
    with profile.open("wb") as file, gzip.GzipFile(fileobj=file, filename="", mode="wb", mtime=0) as stream:
        stream.write(json.dumps(data).encode())
    bends = json.dumps(curvature(p, s, 20, length), separators=(",", ":"))
    output(NAME, "bends").write_text(
        "// Generated by tools/station-refs/nunavik.py from the proposed #611 alignment.\n"
        f"export const STEP_M = 20\nexport const BENDS: readonly number[] = {bends}\n")
    print("rail range", rail.min(), rail.max(), "delta p95/max", np.percentile(abs(rail-ground), [95,100]),
          "grade", abs(np.diff(rail)).max()*100, "tunnels", len(tunnels), "bore m", sum(b-a for a,b in tunnels))
    print("decks m", sum(b-a for a,b in spans), "Koksoak rail", rail[-250])
    station_line(cfg, p, s, data["attribution"])
    lakes = scape(s, rail, ground, spans, z, flags)
    openings = [(a+b)//2 for a,b in spans]
    if cfg.get("legM") != length or not set(cfg["crossings"]["polygonOpenings"]).issubset(openings) or cfg["scape"]["lakes"] != lakes:
        raise ValueError("Review the length, openings and water levels after changing source data")


def station_line(cfg, p, s, attribution):
    # Inbound is measured backwards in the local station frame. The next
    # segment will replace only the provisional straight outbound tangent.
    osm = ROOT / "docs/landscape/stations/osm"
    # The passenger railway continues north from Schefferville. Keep the
    # mapped southern approach and fit the departure to the proposed line.
    west = osm / "schefferville.line.json"
    start = json.loads(west.read_text())
    d = np.arange(0, 10001, 25)
    delta = np.array([np.interp(d, s, v)-v[0] for v in p.T])
    x, y = (p[1]-p[0]) / np.linalg.norm(p[1]-p[0])
    start["terminus"] = False
    start.get("settled", {}).pop("outbound", None)
    start["outbound"] = dict(estimated=True, line=(np.array([[x,y],[-y,x]]) @ delta).T.round(1).tolist(),
                             kappa=curvature(p, s, 8, 10000))
    west.write_text(json.dumps(start, separators=(",", ":"), ensure_ascii=False) + "\n")
    frame = json.loads((osm / "kuujjuaq.json").read_text())["frame"]
    at = np.arange(0, 10001, 25)
    xy = np.array([np.interp(s[-1]-at, s, v)-v[-1] for v in p.T])
    tangent = p[-1]-p[-2]
    x, y = tangent / np.linalg.norm(tangent)
    local = np.array([[x,y],[-y,x]]) @ xy
    station = dict(id=cfg["to"], frame=frame, terminus=False, stepM=8,
                   attribution=attribution, license="ODbL 1.0", estimated=True,
                   inbound=dict(line=local.T.round(1).tolist(), kappa=curvature(p[::-1], s[-1]-s[::-1], 8, 10000)),
                   outbound=dict(provisional=True, line=[[i,0] for i in range(0,10001,25)], kappa=[0]*1250))
    (osm / "kuujjuaq.line.json").write_text(json.dumps(station, separators=(",", ":")) + "\n")


def scape(s, rail, ground, spans, z, flags):
    # A cross-section has one water plane. Reserve it for broad crossings,
    # clipping each window halfway to the next one so levels never overlap.
    at = s[::10]
    levels = []
    wide = [(a,b) for a,b in spans if b-a >= 350]
    h = z.reshape(len(at), -1)
    water = flags["water"].reshape(h.shape)
    for i, (a,b) in enumerate(wide):
        left = max(a-650, (wide[i-1][1]+a)//2 if i else 0)
        right = min(b+650, (wide[i+1][0]+b)//2 if i+1 < len(wide) else int(s[-1]))
        tidal = b > s[-1]-4100
        if tidal:
            left, right = int(s[-1]-6100), int(s[-1])
        level = 0 if tidal else round(float(np.median(ground[(s >= a+30) & (s <= b-30)])), 1)
        level = min(level, round(float(rail[(s >= left) & (s <= right)].min())-6, 1))
        levels.append(dict(fromM=left, toM=right, overStopM=round(level-rail[0].item(), 1)))
        zone = (at >= left) & (at < right)
        h[zone] = np.where(water[zone], level-4, np.maximum(h[zone], level+1))
    cover = np.where(flags["water"], 32, flags["forest"]*7 + flags["built"]*24)
    def encode(a):
        return base64.b64encode(a.tobytes()).decode()
    relative = np.rint((h-rail[::10,None])/UNIT_M)
    output(NAME, "scape").write_text(
        "// Generated by tools/station-refs/nunavik.py. AWS Terrain Tiles, © OpenStreetMap contributors (ODbL).\n"
        "export const SCAPE = {\n"
        f"  startM: 0, stepM: 100, unitM: {UNIT_M},\n  offsets: {OFFSETS},\n"
        f"  heights: '{encode(relative.astype('<i2'))}',\n  cover: '{encode(cover.astype('u1'))}'\n"
        "} as const\n")
    return levels


if __name__ == "__main__":
    survey(load_line(NAME), Path(sys.argv[1]), Path(sys.argv[2]))
