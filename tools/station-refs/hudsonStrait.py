# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy", "pyproj", "pillow", "rasterio"]
# ///
"""Bake the proposed Hudson Strait crossing from GLO-30 and ETOPO 2022. See the area card."""
import base64
import gzip
import json
import sys
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Geod
from scipy.ndimage import gaussian_filter1d

from legscape import OFFSETS as STANDARD_OFFSETS, UNIT_M
from hudson.tiles import sample
from line import ROOT, load_line, map_coordinates, output
from saguenay import chain, curvature

NAME = "quaqtaq-portal-kimmirut"
# Resolve the Baffin coastal scarps instead of joining two
# samples 2.2 km apart across a ridge.
OFFSETS = sorted([*STANDARD_OFFSETS, 1550, 2450, 2600, 2750, 2825, 2900, 3950, 4500, 5050])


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
    p = gaussian_filter1d(pad, 49, axis=0)[200:-200]
    d = chain(p)
    length = round(d[-1])
    print("UTM length", d[-1], "bounds", p.min(axis=0), p.max(axis=0), flush=True)
    s = np.r_[np.arange(0, length, 10), length]
    sampled = np.column_stack([np.interp(s, d, v) for v in p.T])
    # The metre-rounded chainage must not pull the shared stop off its pin.
    sampled[-1] = p[-1]
    return s, sampled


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
            # Preserve #970's arrival. Only the departure belongs to this leg.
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


def encode(a):
    return base64.b64encode(a.tobytes()).decode()


def survey(cfg, bathymetry, profile):
    s, p = alignment(cfg)
    wgs, _ = map_coordinates(cfg["epsg"])
    ll = wgs(*p.T)
    ground = sample(*ll)
    sea = sample(*ll, "WBM") == 1
    start, end = cfg["trace"]["boreM"]
    bore = (s >= start) & (s <= end)
    with rasterio.open(bathymetry) as ds:
        col, row = (~ds.transform) * ll
        depth = -ds.read(1)[row[bore].astype(int), col[bore].astype(int)]
    if [start, end] not in cfg["profile"]["tunnels"]:
        raise ValueError("Missing subsea span in profile")
    if s[-1] != cfg["legM"] or not sea[bore].all() or end-start != 16000:
        raise ValueError("Review length, shoreline and bore after an alignment edit")
    print("ETOPO depth min/median/max", np.percentile(depth, [0, 50, 100]))
    grades = np.array(cfg["trace"]["gradePoints"])
    rail = gaussian_filter1d(np.interp(s, *grades.T), 14)
    if abs(np.diff(rail)/np.diff(s)).max() > 0.015:
        raise ValueError("Ramp over 15 per mille")
    print("Rail at portals", rail[bore][[0, -1]], "low", rail.min())
    bridges, tunnels = cfg["profile"]["bridges"], cfg["profile"]["tunnels"]
    decks = np.logical_or.reduce([(s >= a) & (s <= b) for a, b in bridges])
    rock = np.logical_or.reduce([(s >= a) & (s <= b) for a, b in tunnels]) & ~bore
    # The offshore portals stand on armoured rock aprons, with solid seats
    # between each abutment and the start of the enclosed descent.
    apron = ((s >= start-100) & (s < start)) | ((s > end) & (s <= end+100))
    if (sea & ~(decks | bore | apron)).any() or (sea & rock).any():
        raise ValueError("Unprotected sea crossing")
    print("Tidal transitions", s[np.flatnonzero(np.diff(sea))], "minimum rock cover",
          (ground-rail)[rock].min(), "deepest open cut", (ground-rail)[~(rock | bore)].max())
    rows = np.column_stack((s, s*0, s*0, p, rail)).round(2)
    structures = [dict(structureTag=kind, startM=a, endM=b)
                  for kind, intervals in [("bridge", bridges), ("tunnel", tunnels)] for a,b in intervals]
    data = dict(estimated=True, source="Hudson Strait design #611", samples=rows.tolist(),
                attribution=cfg["railCredit"], structures=structures)
    with profile.open("wb") as file, gzip.GzipFile(fileobj=file, filename="", mode="wb", mtime=0) as stream:
        stream.write(json.dumps(data).encode())
    bends = json.dumps(curvature(p, s, 20, int(s[-1])), separators=(",", ":"))
    output(NAME, "bends").write_text(
        "// Generated by tools/station-refs/hudsonStrait.py from the proposed #611 alignment.\n"
        f"export const STEP_M = 20\nexport const BENDS: readonly number[] = {bends}\n")
    station_line(cfg, p, s, data["attribution"])
    scape(wgs, p[::10], s[::10], rail[::10], (start, end))


def scape(wgs, at, metres, rail, portals):
    de, dn = np.gradient(at, axis=0).T
    side = np.column_stack((dn, -de)) / np.hypot(de, dn)[:, None]
    offsets = np.r_[np.negative(OFFSETS), OFFSETS]
    xy = (at[:, None] + side[:, None] * offsets[None, :, None]).reshape(-1, 2)
    coords = wgs(*xy.T)
    z = sample(*coords).reshape(len(at), -1)
    sea = sample(*coords, "WBM").reshape(z.shape) == 1
    # The water mesh uses project zero. A shallow render shelf leaves the
    # strait open without exposing a cliff beside the train. The enclosed
    # part is a submerged tube, not a 350 m drop to the ETOPO seafloor.
    z[sea] = -5
    for portal in portals:
        distance = np.hypot((metres[:, None]-portal)/180, offsets[None, :]/85)
        land = distance < 1
        z[land] = (28 - 28*distance**2)[land]
        sea[land] = False
    relative = np.rint((z-rail[:, None])/UNIT_M)
    output(NAME, "scape").write_text(
        "// Generated by tools/station-refs/hudsonStrait.py. Copernicus GLO-30 DSM/WBM.\n"
        "export const SCAPE = {\n"
        f"  startM: 0, stepM: 100, unitM: {UNIT_M},\n  offsets: {OFFSETS},\n"
        f"  heights: '{encode(relative.astype('<i2'))}',\n  cover: '{encode((sea*32).astype('u1'))}'\n"
        "} as const\n")


if __name__ == "__main__":
    survey(load_line(NAME), Path(sys.argv[1]), Path(sys.argv[2]))
