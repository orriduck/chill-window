# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy", "pyproj", "pillow", "rasterio", "shapely"]
# ///
"""Bake the proposed Akshayuk Pass line from the design controls and GLO-30. See the area card."""
import base64
import gzip
import json
import sys
from pathlib import Path

import numpy as np
from pyproj import Geod
from scipy.ndimage import gaussian_filter1d

from legscape import OFFSETS as STANDARD_OFFSETS, UNIT_M
from baffin.tiles import sample
from line import ROOT, load_line, map_coordinates, output
from saguenay import chain, curvature

NAME = "pangnirtung-qikiqtarjuaq"
# Resolve the Baffin coastal scarps instead of joining two
# samples 2.2 km apart across a ridge.
OFFSETS = sorted(set(STANDARD_OFFSETS).union(range(250, 5600, 50)))


def alignment(cfg):
    trace = cfg["trace"]
    _, project = map_coordinates(cfg["epsg"])
    points = np.array([project(lon, lat) for lat, lon in trace["via"]])
    # A tangent through both stations, in true rather than grid north.
    geod = Geod(ellps="WGS84")
    for i, angle, reach in [(0, trace["bearingsDeg"][0], 630), (-1, trace["bearingsDeg"][1], -185)]:
        lat, lon = trace["via"][i]
        xy = project(*geod.fwd(lon, lat, angle, reach)[:2])
        points = np.insert(points, i + 1 if i == 0 else i, xy, axis=0)
    # Approach between the harbour and the mapped houses, then swing
    # north onto the straight platform. Controls are west / south metres.
    radius = 195
    angles = np.deg2rad(np.arange(115, 0, -5))
    lat, lon = trace["via"][-1]
    west = radius * (1 - np.cos(angles))
    south = 185 + radius * np.sin(angles)
    arc = [project(*geod.fwd(lon, lat, np.degrees(np.arctan2(-x, -y)), np.hypot(x, y))[:2])
           for x, y in zip(west, south)]
    points = np.insert(points, -2, arc, axis=0)
    d = chain(points)
    u = np.linspace(0, d[-1], round(d[-1] / 10) + 1)
    # Reflect along the tangent so smoothing leaves the endpoints in place.
    p = np.column_stack([np.interp(u, d, v) for v in points.T])
    pad = np.pad(p, ((200, 200), (0, 0)), mode="reflect", reflect_type="odd")
    p = gaussian_filter1d(pad, 49, axis=0)[200:-200]
    # Use a shorter smoothing window at the station throats to hold
    # both shared tangents while turning inland clear of the town.
    distance = np.minimum(u, u[-1] - u)
    throat = gaussian_filter1d(pad, 11, axis=0)[200:-200]
    # Keep both curvature and heading continuous at the ends of the blend.
    t = np.clip((2600 - distance) / 1800, 0, 1)
    p += (throat - p) * (t**3 * (10 - 15*t + 6*t*t))[:, None]
    near = np.clip((945 - (u[-1] - u)) / 285, 0, 1)
    arc = gaussian_filter1d(pad, 2.5, axis=0)[200:-200]
    p += (arc - p) * (near**3 * (10 - 15*near + 6*near*near))[:, None]
    d = chain(p)
    length = round(d[-1])
    print("UTM length", d[-1], "bounds", p.min(axis=0), p.max(axis=0), flush=True)
    s = np.r_[np.arange(0, length, 10), length]
    sampled = np.column_stack([np.interp(s, d, v) for v in p.T])
    # The metre-rounded chainage must not pull the shared stop off its pin.
    sampled[-1] = p[-1]
    return s, sampled


def island_approach(p, s):
    # Ease the change of curvature on entry to the harbour bend over
    # another 20 m. Round cumulative yaw so the tangent does not drift.
    bins = curvature(p[::-1], s[-1] - s[::-1], 8, 10000)
    eased = gaussian_filter1d(np.asarray(bins, float), 2.5)
    return np.diff(np.rint(np.r_[0, np.cumsum(eased)])).astype(int).tolist()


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
            # Preserve #974’s arrival. Only the departure belongs to this leg.
            station = json.loads(path.read_text())
            station["outbound"] = dict(line=local.T.round(1).tolist(), kappa=curvature(p, s, 8, 10000))
        else:
            # The opposite coast kit belongs to the adjoining draft. Use the
            # locked override even when that kit is not installed yet.
            pin = json.loads((ROOT / "tools/station-refs/overrides.json").read_text())[name]
            frame = dict(origin=[pin["lat"], pin["lon"]], travelBearingDeg=pin["travelBearingDeg"],
                         axisSource=pin["note"], local=station["frame"]["local"], platformSideInGame="left")
            station = dict(id=name, frame=frame, terminus=False, stepM=8,
                           attribution=attribution, license="ODbL 1.0", estimated=True,
                           inbound=dict(line=local.T.round(1).tolist(), kappa=island_approach(p, s)),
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


def encode(a):
    return base64.b64encode(a.tobytes()).decode()


def scape(cfg, at, rail, lake):
    wgs, _ = map_coordinates(cfg["epsg"])
    de, dn = np.gradient(at, axis=0).T
    side = np.column_stack((dn, -de)) / np.hypot(de, dn)[:, None]
    offsets = np.r_[np.negative(OFFSETS), OFFSETS]
    # At the throat a ray 5 km out can pivot by a kilometre in a
    # single row. Use the broader valley axis for distant samples.
    broad = gaussian_filter1d(side, 24, axis=0)
    blend = np.clip((np.abs(offsets) - 750) / 2400, 0, 1)
    rays = side[:, None] + (broad - side)[:, None] * blend[None, :, None]
    rays /= np.linalg.norm(rays, axis=2, keepdims=True)
    xy = at[:, None] + rays * offsets[None, :, None]
    coords = wgs(*xy.reshape(-1, 2).T)
    z = sample(*coords).reshape(len(at), -1)
    # In a tight bend successive distant rays diverge by several grid
    # cells. Average their footprints only in the outer terrain ring.
    far = np.clip((np.abs(offsets) - 2500) / 1000, 0, 1)
    z += (gaussian_filter1d(z, 2, axis=0) - z) * far
    mask = sample(*coords, "WBM").reshape(z.shape)
    water = mask == 1
    # A shallow submerged shelf under the tidal sheet. Retain the real
    # upland relief even where a valley drops far below design rail level.
    z[water] = -5
    # WBM omits Summit Lake. Cut only within the mapped shore and
    # leave the rock promontory that carries the short bore intact.
    from shapely import contains_xy, prepare
    prepare(lake)
    summit = contains_xy(lake, *coords).reshape(z.shape)
    z[summit] = 375 - 4
    water |= summit
    relative = np.rint((z - rail[:, None]) / UNIT_M)
    print("Relative terrain range", relative.min() * UNIT_M, relative.max() * UNIT_M)
    output(NAME, "scape").write_text(
        "// Generated by tools/station-refs/auyuittuq.py. Copernicus GLO-30 DSM/WBM and © OpenStreetMap contributors (ODbL).\n"
        "export const SCAPE = {\n"
        f"  startM: 0, stepM: 50, unitM: {UNIT_M},\n  offsets: {OFFSETS},\n"
        f"  heights: '{encode(relative.astype('<i2'))}',\n  cover: '{encode((water*32).astype('u1'))}'\n"
        "} as const\n")


def survey(cfg, profile, water_file):
    s, p = alignment(cfg)
    if s[-1] != cfg["legM"]:
        raise ValueError("Recheck spans and elevations after an alignment change")
    wgs, _ = map_coordinates(cfg["epsg"])
    ground = sample(*wgs(*p.T))
    wet = sample(*wgs(*p.T), "WBM") > 0
    rail = gaussian_filter1d(np.interp(s, *zip(*cfg["trace"]["gradePoints"])), 12)
    if not np.allclose(rail[[0, -1]], cfg["trace"]["stopElevationsM"], atol=0.01):
        raise ValueError("Changed shared station datum")
    if abs(np.diff(rail) / np.diff(s)).max() > 0.018:
        raise ValueError("Grade exceeds 18 per mille")
    structures = []
    for kind in ("bridge", "tunnel"):
        spans = cfg["profile"][kind + "s"]
        inside = np.logical_or.reduce([(s >= a) & (s <= b) for a, b in spans])
        if kind == "bridge" and (wet & ~inside).any():
            raise ValueError("Unprotected water crossing")
        if kind == "tunnel":
            print("Minimum DSM above rail in bores", (ground - rail)[inside].min())
            if np.min((ground - rail)[inside]) < 10:
                raise ValueError("Review bore cover")
        structures.extend(dict(structureTag=kind, startM=a, endM=b) for a, b in spans)
    rows = np.column_stack((s, s*0, s*0, p, rail)).round(2)
    data = dict(estimated=True, source="Akshayuk Pass design #611", samples=rows.tolist(),
                attribution=cfg["railCredit"], structures=structures)
    with profile.open("wb") as file, gzip.GzipFile(fileobj=file, filename="", mode="wb", mtime=0) as stream:
        stream.write(json.dumps(data).encode())
    bends = json.dumps(curvature(p, s, 20, int(s[-1])), separators=(",", ":"))
    output(NAME, "bends").write_text(
        "// Generated by tools/station-refs/auyuittuq.py from the proposed #611 alignment.\n"
        f"export const STEP_M = 20\nexport const BENDS: readonly number[] = {bends}\n")
    station_line(cfg, p, s, data["attribution"])
    from shapely.geometry import shape
    with water_file.open() as file:
        features = (json.loads(row.strip()) for row in file)
        lake = next(shape(f["geometry"]) for f in features
                    if f["properties"].get("@id") == 20162102 and f["properties"].get("name") == "Summit Lake")
    scape(cfg, p[::5], rail[::5], lake)


if __name__ == "__main__":
    survey(load_line(NAME), Path(sys.argv[1]), Path(sys.argv[2]))
