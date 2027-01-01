# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy", "pyproj", "pillow", "rasterio", "shapely>=2.1"]
# ///
"""Bake the proposed Ungava line from OSM polygons and Terrarium. See the area card."""
import base64
import gzip
import json
import sys
from pathlib import Path

import numpy as np
import rasterio
import shapely as sh
from pyproj import Geod
from scipy.ndimage import gaussian_filter1d, binary_closing
from shapely.ops import polygonize, unary_union

from legscape import OFFSETS, UNIT_M, sample_heights
from line import ROOT, load_line, map_coordinates, output
from openline import limit_grade
from saguenay import chain, curvature

NAME = "kuujjuaq-kangirsuk"


def alignment(cfg):
    trace = cfg["trace"]
    _, project = map_coordinates(cfg["epsg"])
    points = np.array([project(lon, lat) for lat, lon in trace["via"]])
    # A tangent through both stations, in true rather than grid north.
    geod = Geod(ellps="WGS84")
    for i, angle, reach in [(0, trace["bearingsDeg"][0], 2400), (-1, trace["bearingsDeg"][1], -3500)]:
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
    sampled = np.column_stack([np.interp(s, d, v) for v in p.T])
    # The metre-rounded chainage must not pull the shared stop off its pin.
    sampled[-1] = p[-1]
    return s, sampled


def heights(wgs, points, zoom):
    # Keep the DEM mosaic local even for a 276 km diagonal.
    return np.concatenate([sample_heights(*wgs(*block.T), zoom=zoom)
                           for block in np.array_split(points, 24)])


def water_mask(folder, lon, lat):
    # The sparse northern OSM lake inventory misses large areas of open water.
    wet = np.zeros(len(lon), bool)
    covered = np.zeros(len(lon), bool)
    for tile in sorted(folder.glob("*_WBM.tif")):
        with rasterio.open(tile) as ds:
            b = ds.bounds
            use = (lon >= b.left) & (lon < b.right) & (lat > b.bottom) & (lat <= b.top)
            if use.any():
                col, row = (~ds.transform) * (lon[use], lat[use])
                wet[use] = ds.read(1)[row.astype(int), col.astype(int)] != 0
                covered |= use
    if not covered.all():
        raise ValueError("Missing Copernicus water mask tiles")
    return wet


def mapped_cover(path):
    # Split the coast at the survey boundary. Seed the Koksoak separately
    # from Ungava Bay because the eastern edge clips the river mouth.
    clip = sh.box(-70.35, 58.02, -68.19, 60.17)
    shores = [clip.boundary]
    groups = {key: [] for key in ("water", "wetland", "built", "river")}
    for row in path.open():
        f = json.loads(row.lstrip("\x1e"))
        tags, geom = f["properties"], f["geometry"]
        kind = tags.get("natural")
        if geom["type"] == "LineString":
            if kind == "coastline":
                shores.append(sh.geometry.shape(geom).intersection(clip))
            elif tags.get("waterway") in ("river", "stream"):
                groups["river"].append(sh.geometry.shape(geom))
        elif geom["type"] in ("Polygon", "MultiPolygon"):
            key = ("water" if kind == "water" or tags.get("waterway") == "riverbank" else
                   "wetland" if kind == "wetland" else "built" if tags.get("landuse") else None)
            if key:
                groups[key].append(sh.geometry.shape(geom))
    faces = list(polygonize(unary_union(shores)))
    groups["tide"] = []
    for seed in [(-68.375, 58.092), (-70.05, 60.002)]:
        sea, = [a for a in faces if a.contains(sh.Point(seed))]
        groups["tide"].append(sea)
    groups["water"].extend(groups["tide"])
    trees = {key: sh.STRtree(geoms) for key, geoms in groups.items()}
    for tree in trees.values():
        sh.prepare(tree.geometries)
    return trees


def mask(tree, points):
    result = np.zeros(len(points), bool)
    i, j = tree.query(points)
    result[i[sh.intersects(tree.geometries[j], points[i])]] = True
    return result


def ranges(wet):
    return np.flatnonzero(np.diff(np.r_[False, wet, False])).reshape(-1, 2)


def survey(cfg, path, profile, tiles):
    s, p = alignment(cfg)
    wgs, _ = map_coordinates(cfg["epsg"])
    cover = mapped_cover(path)
    ground = heights(wgs, p, 14)
    ll = np.column_stack(wgs(*p.T))
    segments = sh.linestrings(np.stack([ll[:-1], ll[1:]], axis=1))
    wet = np.r_[mask(cover["water"], segments) | mask(cover["river"], segments), False]
    wet |= water_mask(tiles, *ll.T)
    bog = np.r_[mask(cover["wetland"], segments), False]
    tidal = np.r_[mask(cover["tide"], segments), False]
    if wet[:18].any() or wet[-19:].any() or not tidal[-250] or not tidal[12800]:
        raise ValueError("Check station approaches and the two estuaries")
    # Each opening reaches dry ground. Carry short islands on the same deck.
    spans = [[int(s[a]-30), int(s[b]+30)] for a, b in ranges(binary_closing(wet, np.ones(15)))]
    print("water, muskeg m", wet.sum()*10, bog.sum()*10, "spans", len(spans), spans[:5], spans[-6:])
    print("tide", s[ranges(tidal)], "terrain", ground.min(), ground.max(), ground[0], ground[-1])
    at = p[::10]
    de, dn = np.gradient(at, axis=0).T
    side = np.column_stack((dn, -de)) / np.hypot(de, dn)[:, None]
    offsets = np.r_[np.negative(OFFSETS), OFFSETS]
    xy = (at[:, None] + side[:, None] * offsets[None, :, None]).reshape(-1, 2)
    cells = sh.points(*wgs(*xy.T))
    z = heights(wgs, xy, 12)
    flags = {k: mask(cover[k], cells) for k in ("water", "built", "tide")}
    flags["water"] |= water_mask(tiles, *wgs(*xy.T))
    ground[tidal] = 0
    rail = rail_levels(cfg, s, ground, wet, bog, tidal)
    bake(cfg, profile, s, p, ground, rail, wet, spans, z, flags, tidal)


def rail_levels(cfg, s, ground, wet, bog, tidal):
    # Raised tundra bed, with a higher deck for the tidal approach.
    target = ground + np.where(wet, 10, np.where(bog, 8, 3))
    target[tidal] = 32
    rate = (cfg["trace"]["maxGrade"] - 0.5) / 1000
    rail = limit_grade(gaussian_filter1d(target, 12), rate*1000)
    rail = np.where(wet | bog, np.maximum(rail, target), rail)
    for order in (range(1, len(s)), range(len(s)-2, -1, -1)):
        for i in order:
            rail[i] = max(rail[i], rail[i-order.step] - rate * 10)
    # Ease onto tidal decks before the shore, through the rock flank
    # where necessary. Apply the platform transition separately below.
    for a, b in ranges(tidal):
        if b - a < 100:
            continue
        distance = np.maximum(0, np.maximum(s[a]-s, s-s[b]))
        rail = np.minimum(rail, 40 + rate*distance)
    # Reserve grade for the runtime easing at each platform.
    for dist, stop in zip((s, s[-1]-s), cfg["trace"]["stopElevationsM"]):
        rise = np.maximum(0, dist-460) * rate
        rise -= np.clip(dist-460, 0, 1640) * (rate-0.009)
        rail = np.clip(rail, stop-rise, stop+rise)
    return gaussian_filter1d(rail, 8)


def bake(cfg, profile, s, p, ground, rail, wet, spans, z, flags, tidal):
    length = int(s[-1])
    # Bore through sustained high rock cuts, with portals clear of bridge seats.
    rock = (ground - rail > 6) & ~wet & (s >= 400) & (s < length-400)
    tunnels = [[int(s[a]), int(s[b-1])] for a, b in ranges(rock)
               if b-a >= 30 and (ground-rail)[a:b].max() > 18
               and not any(x-60 < s[b] and y+60 > s[a] for x, y in spans)]
    rows = np.column_stack((s, s*0, s*0, p, rail)).round(2)
    structures = [dict(structureTag=kind, startM=a, endM=b)
                  for kind, intervals in [("bridge", spans), ("tunnel", tunnels)] for a,b in intervals]
    data = dict(estimated=True, source="Ungava design #611", samples=rows.tolist(),
                attribution="AWS Terrain Tiles, Copernicus GLO-30 WBM and © OpenStreetMap contributors (ODbL)", structures=structures)
    with profile.open("wb") as file, gzip.GzipFile(fileobj=file, filename="", mode="wb", mtime=0) as stream:
        stream.write(json.dumps(data).encode())
    bends = json.dumps(curvature(p, s, 20, length), separators=(",", ":"))
    output(NAME, "bends").write_text(
        "// Generated by tools/station-refs/ungava.py from the proposed #611 alignment.\n"
        f"export const STEP_M = 20\nexport const BENDS: readonly number[] = {bends}\n")
    print("rail range", rail.min(), rail.max(), "delta p95/max", np.percentile(abs(rail-ground), [95,100]),
          "grade", abs(np.diff(rail)).max()*100, "tunnels", len(tunnels), "bore m", sum(b-a for a,b in tunnels))
    print("decks m", sum(b-a for a,b in spans), "Arnaud rail", rail[-250])
    station_line(cfg, p, s, data["attribution"])
    lakes = scape(s, rail, ground, spans, z, flags, tidal)
    openings = [(a+b)//2 for a,b in spans]
    if (cfg.get("legM") != length or cfg["scape"]["lakes"] != lakes
            or not set(cfg["crossings"]["polygonOpenings"]).issubset(openings)):
        raise ValueError("Review the length, openings and water levels after changing source data")


def station_line(cfg, p, s, attribution):
    osm = ROOT / "docs/landscape/stations/osm"
    at = np.arange(0, 10001, 25)
    for i, key in [(0, "from"), (-1, "to")]:
        name = cfg[key]
        path = osm / f"{name}.line.json"
        tangent = p[1]-p[0] if i == 0 else p[-1]-p[-2]
        x, y = tangent / np.linalg.norm(tangent)
        past = at if i == 0 else s[-1]-at
        xy = np.array([np.interp(past, s, v)-v[i] for v in p.T])
        local = np.array([[x,y],[-y,x]]) @ xy
        if i == 0:
            # Preserve #965's arrival. Only the departure belongs to this leg.
            station = json.loads(path.read_text())
            station["outbound"] = dict(line=local.T.round(1).tolist(), kappa=curvature(p, s, 8, 10000))
        else:
            frame = json.loads((osm / f"{name}.json").read_text())["frame"]
            station = dict(id=name, frame=frame, terminus=False, stepM=8,
                           attribution=attribution, license="ODbL 1.0", estimated=True,
                           inbound=dict(line=local.T.round(1).tolist(), kappa=curvature(p[::-1], s[-1]-s[::-1], 8, 10000)),
                           outbound=dict(provisional=True, line=[[i,0] for i in range(0,10001,25)], kappa=[0]*1250))
            if path.exists():
                previous = json.loads(path.read_text())
                if not previous["outbound"].get("provisional"):
                    if previous["frame"] != frame:
                        raise ValueError(f"Review the onward line at {name}")
                    station["outbound"] = previous["outbound"]
        if (station["frame"]["origin"] != cfg["trace"]["via"][i]
                or station["frame"]["travelBearingDeg"] != cfg["trace"]["bearingsDeg"][i]):
            raise ValueError(f"Check shared tangent at {name}")
        path.write_text(json.dumps(station, separators=(",", ":")) + "\n")


def scape(s, rail, ground, spans, z, flags, tide):
    # A cross-section has one water plane. Reserve it for broad crossings,
    # clipping each window halfway to the next one so levels never overlap.
    at = s[::10]
    levels = []
    wide = [(a,b) for a,b in spans if b-a >= 350]
    h = z.reshape(len(at), -1)
    water = flags["water"].reshape(h.shape)
    h[flags["tide"].reshape(h.shape)] = -4
    for i, (a,b) in enumerate(wide):
        left = max(a-650, (wide[i-1][1]+a)//2 if i else 0)
        right = min(b+650, (wide[i+1][0]+b)//2 if i+1 < len(wide) else int(s[-1]))
        tidal = tide[a//10:b//10].any()
        if tidal and i == len(wide)-1:
            right = int(s[-1])
        level = 0 if tidal else round(float(np.median(ground[(s >= a+30) & (s <= b-30)])), 1)
        level = min(level, round(float(rail[(s >= left) & (s <= right)].min())-6, 1))
        levels.append(dict(fromM=left, toM=right, overStopM=round(level-rail[0].item(), 1)))
        zone = (at >= left) & (at < right)
        h[zone] = np.where(water[zone], level-4, np.maximum(h[zone], level+1))
    cover = np.where(flags["water"], 32, flags["built"]*24)
    def encode(a):
        return base64.b64encode(a.tobytes()).decode()
    relative = np.rint((h-rail[::10,None])/UNIT_M)
    output(NAME, "scape").write_text(
        "// Generated by tools/station-refs/ungava.py. AWS Terrain Tiles, Copernicus GLO-30 WBM, © OpenStreetMap contributors (ODbL).\n"
        "export const SCAPE = {\n"
        f"  startM: 0, stepM: 100, unitM: {UNIT_M},\n  offsets: {OFFSETS},\n"
        f"  heights: '{encode(relative.astype('<i2'))}',\n  cover: '{encode(cover.astype('u1'))}'\n"
        "} as const\n")
    return levels


if __name__ == "__main__":
    survey(load_line(NAME), Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
