# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy", "pyproj", "pillow", "rasterio", "shapely"]
# ///
"""Bake the proposed Meta Incognita line from the design controls and GLO-30. See the area card."""
import base64
import gzip
import json
import sys
from pathlib import Path

import numpy as np
import shapely
from pyproj import Geod
from scipy.ndimage import gaussian_filter1d

from legscape import OFFSETS as STANDARD_OFFSETS, UNIT_M
from baffin.tiles import sample
from line import ROOT, load_line, map_coordinates, output
from saguenay import chain, curvature

NAME = "kimmirut-iqaluit"
# Resolve the Baffin coastal scarps instead of joining two
# samples 2.2 km apart across a ridge.
OFFSETS = sorted(set(STANDARD_OFFSETS).union(range(900, 5600, 100)))


def alignment(cfg):
    trace = cfg["trace"]
    _, project = map_coordinates(cfg["epsg"])
    points = np.array([project(lon, lat) for lat, lon in trace["via"]])
    # A tangent through both stations, in true rather than grid north.
    geod = Geod(ellps="WGS84")
    for i, angle, reach in [(0, trace["bearingsDeg"][0], 1050), (-1, trace["bearingsDeg"][1], -3500)]:
        lat, lon = trace["via"][i]
        xy = project(*geod.fwd(lon, lat, angle, reach)[:2])
        points = np.insert(points, i + 1 if i == 0 else i, xy, axis=0)
    d = chain(points)
    u = np.linspace(0, d[-1], round(d[-1] / 10) + 1)
    # Reflect along the tangent so smoothing leaves the endpoints in place.
    p = np.column_stack([np.interp(u, d, v) for v in points.T])
    pad = np.pad(p, ((200, 200), (0, 0)), mode="reflect", reflect_type="odd")
    p = gaussian_filter1d(pad, 49, axis=0)[200:-200]
    # Ease into the west side of the first lake. A longer tangent reaches
    # its first inlet before the departure grade can clear the water.
    throat = gaussian_filter1d(pad, 16, axis=0)[200:-200]
    p += (throat - p) * np.clip((2800 - u) / 900, 0, 1)[:, None]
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
            # Preserve #971's arrival. Only the departure belongs to this leg.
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


def scape(cfg, at, rail, polygons):
    wgs, project = map_coordinates(cfg["epsg"])
    de, dn = np.gradient(at, axis=0).T
    side = np.column_stack((dn, -de)) / np.hypot(de, dn)[:, None]
    offsets = np.r_[np.negative(OFFSETS), OFFSETS]
    xy = at[:, None] + side[:, None] * offsets[None, :, None]
    coords = wgs(*xy.reshape(-1, 2).T)
    z = sample(*coords).reshape(len(at), -1)
    # In a tight bend successive distant rays diverge by several grid
    # cells. Average their footprints only in the outer terrain ring.
    far = np.clip((np.abs(offsets) - 2500) / 1000, 0, 1)
    z += (gaussian_filter1d(z, 1, axis=0) - z) * far
    water = sample(*coords, "WBM").reshape(z.shape) == 1
    # A shallow submerged shelf under the tidal sheet. Retain the real
    # upland relief even where a valley drops far below design rail level.
    z[water] = -5
    # The two adjoining upland lakes have separate sills. The coast mask
    # does not contain them. Use OSM outlines, not a height threshold.
    lakes = {l["relation"]: l for l in cfg["scape"]["lakes"] if "relation" in l}
    along = np.arange(len(at)) * 100
    with polygons.open() as f:
        for row in f:
            feature = json.loads(row.lstrip("\x1e"))
            tags = feature["properties"]
            if tags.get("@type") != "relation" or tags["@id"] not in lakes:
                continue
            lake = lakes.pop(tags["@id"])
            geom = shapely.from_geojson(json.dumps(feature["geometry"]))
            area = shapely.transform(geom, project, interleaved=False)
            band = (along >= lake["fromM"]) & (along < lake["toM"])
            wet = shapely.contains_xy(area, *np.moveaxis(xy[band], -1, 0))
            level = cfg["trace"]["stopElevationsM"][0] + lake["overStopM"]
            # Raise only the shoreline within vertical DSM error. A lower
            # valley at the far edge of the section must keep its relief.
            bank = np.where(z[band] >= level - 2, np.maximum(z[band], level + 0.8), z[band])
            z[band] = np.where(wet, level - 4, bank)
            water[band] = wet
    if lakes:
        raise ValueError(f"Missing lake relations {list(lakes)}")
    relative = np.rint((z - rail[:, None]) / UNIT_M)
    print("Relative terrain range", relative.min() * UNIT_M, relative.max() * UNIT_M)
    output(NAME, "scape").write_text(
        "// Generated by tools/station-refs/baffinIsland.py. Copernicus GLO-30 DSM/WBM and © OpenStreetMap contributors (ODbL).\n"
        "export const SCAPE = {\n"
        f"  startM: 0, stepM: 100, unitM: {UNIT_M},\n  offsets: {OFFSETS},\n"
        f"  heights: '{encode(relative.astype('<i2'))}',\n  cover: '{encode((water*32).astype('u1'))}'\n"
        "} as const\n")


def survey(cfg, profile, polygons):
    s, p = alignment(cfg)
    if s[-1] != cfg["legM"]:
        raise ValueError("Recheck spans and elevations after an alignment change")
    wgs, _ = map_coordinates(cfg["epsg"])
    ground = sample(*wgs(*p.T))
    sea = sample(*wgs(*p.T), "WBM") == 1
    rail = gaussian_filter1d(np.interp(s, *zip(*cfg["trace"]["gradePoints"])), 12)
    if not np.allclose(rail[[0, -1]], cfg["trace"]["stopElevationsM"], atol=0.01):
        raise ValueError("Changed shared station datum")
    if abs(np.diff(rail) / np.diff(s)).max() > 0.018:
        raise ValueError("Grade exceeds 18 per mille")
    structures = []
    for kind in ("bridge", "tunnel"):
        spans = cfg["profile"][kind + "s"]
        inside = np.logical_or.reduce([(s >= a) & (s <= b) for a, b in spans])
        if kind == "bridge" and (sea & ~inside).any():
            raise ValueError("Unprotected tidal crossing")
        if kind == "tunnel":
            print("Minimum DSM above rail in bores", (ground - rail)[inside].min())
        structures.extend(dict(structureTag=kind, startM=a, endM=b) for a, b in spans)
    rows = np.column_stack((s, s*0, s*0, p, rail)).round(2)
    data = dict(estimated=True, source="Meta Incognita design #611", samples=rows.tolist(),
                attribution=cfg["railCredit"], structures=structures)
    with profile.open("wb") as file, gzip.GzipFile(fileobj=file, filename="", mode="wb", mtime=0) as stream:
        stream.write(json.dumps(data).encode())
    bends = json.dumps(curvature(p, s, 20, int(s[-1])), separators=(",", ":"))
    output(NAME, "bends").write_text(
        "// Generated by tools/station-refs/baffinIsland.py from the proposed #611 alignment.\n"
        f"export const STEP_M = 20\nexport const BENDS: readonly number[] = {bends}\n")
    station_line(cfg, p, s, data["attribution"])
    scape(cfg, p[::10], rail[::10], polygons)


if __name__ == "__main__":
    survey(load_line(NAME), Path(sys.argv[1]), Path(sys.argv[2]))
