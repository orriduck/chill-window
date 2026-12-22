# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "rasterio==1.5.2"]
# ///
"""Rebuild Suzhou North, Shanghai Hongqiao or Beijing South from GEDTM30 v1.2 and JRC GSW v1.4. See REFERENCES.md.

The 65×65 core stores the centre of the previous Mapzen Terrarium z12 grid
(da123f20 for Suzhou North, 33ce2a44 for Shanghai Hongqiao and Beijing South). It contains
rows and columns 28..92 in little-endian signed decimetres. Its
vertical datum is uncertain. Keep every node through 3.05 km. Register the
DTM on the dry overlap and blend to 4.8 km. The 150 m output feeds the
terrain and horizon to 10 km, with terrain fading out to 11.5 km.

Water occurrence above 20% follows the GEDTM30 production threshold.
The separate historical layer guides selection only. No water polygons,
bathymetry or missing elevations are inferred. Keep the full water and
height windows outside Git and pin the decoded arrays, not the ZIP bytes.
"""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import Affine
from rasterio.windows import Window

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CACHE = Path(os.environ.get("CHILL_REFS_CACHE_DIR", Path.home() / ".cache/chill-window/station-refs/gedtm30"))
JRC_WEST_DEG = {"suzhou-north": 120, "shanghai-hongqiao": 120, "beijing-south": 110}
CELL, HALF, OUTER = 150, 77, 11500
# Keep every bilinear neighbour of the original 2.8 km flattened city.
KEEP, JOIN = 3050, 4800


def read_window(station, pin, layer, offline):
    window = Window(*pin["window"])
    path = CACHE / f"{station}-{layer}.npz"
    if path.exists():
        with np.load(path) as cached:
            data, transform = cached["data"], cached["t"]
    else:
        if offline:
            raise FileNotFoundError(path)
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT=60,
                          GDAL_HTTP_MULTIRANGE="SERIAL"), rasterio.open(pin["url"]) as src:
            if src.crs.to_epsg() != 4326 or src.scales != (1.0,) or src.offsets != (0.0,):
                raise ValueError(f"Unexpected CRS or scaling for {layer}")
            if layer == "height" and src.tags().get("VERTICAL_DATUM") != "EGM2008/EPSG:3855":
                raise ValueError("Unexpected elevation reference")
            data = src.read(1, window=window, masked=True)
            if np.ma.getmaskarray(data).any():
                raise ValueError(f"NoData in {layer} window")
            data, transform = data.data, np.array(src.window_transform(window))
    expected = [1/3600, 0, -180.00125 + window.col_off/3600, 0, -1/3600, 85.00125 - window.row_off/3600, 0, 0, 1]
    if layer == "gsw14":
        expected = [1/4000, 0, JRC_WEST_DEG[station] + window.col_off/4000, 0, -1/4000, 40 - window.row_off/4000, 0, 0, 1]
    if (data.shape != (window.height, window.width) or not np.allclose(transform, expected, atol=1e-9, rtol=0)
            or hashlib.sha256(data.tobytes()).hexdigest() != pin["sha256"]):
        raise ValueError(f"Grid or samples changed for {path}")
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(path, data=data, t=transform)
    return data, transform


def occurrence_water(data, transform, shape, target, digest):
    # JRC Occurrence: 0 = not water, 1..100 = occurrence %, 255 = NoData.
    # The TIFF does not set a nodata tag. Reject missing and unknown codes before thresholding.
    if data.dtype != np.uint8 or np.any(data > 100):
        raise ValueError("Missing or invalid JRC occurrence")
    mapping = ~Affine(*transform[:6]) * Affine(*target[:6])
    h, w = shape
    # Both validated grids are north-up. Use the east/south pixel on exact boundary ties.
    # Snap sub-millimetre roundoff before flooring the native pixel coordinates.
    x = np.floor(np.round(mapping.c + mapping.a * (np.arange(w) + .5), 5)).astype(int)
    y = np.floor(np.round(mapping.f + mapping.e * (np.arange(h) + .5), 5)).astype(int)
    if x.min() < 0 or y.min() < 0 or x.max() >= data.shape[1] or y.max() >= data.shape[0]:
        raise ValueError("Missing JRC coverage")
    occurrence = data[y[:, None], x]
    if hashlib.sha256(occurrence.tobytes()).hexdigest() != digest:
        raise ValueError("JRC registration changed")
    return occurrence > 20


def bake(station, offline):
    pin = json.loads((HERE / f"{station}.json").read_text())
    frame = json.loads((ROOT / f"docs/landscape/stations/osm/{station}.json").read_text())["frame"]
    if pin["id"] != station or any(pin[k] != frame[k] for k in ("origin", "travelBearingDeg")):
        raise ValueError("Station frame changed. Refresh the source window and legacy core together.")
    height, t = read_window(station, pin, "height", offline)
    if not np.isfinite(height).all() or np.any(np.abs(height) > 10000):
        raise ValueError("Missing or invalid elevation")
    data, mt = read_window(station, pin["water"], "gsw14", offline)
    water = occurrence_water(data, mt, height.shape, t, pin["water"]["registeredSha256"])

    lat, lon = frame["origin"]
    b = np.deg2rad(frame["travelBearingDeg"])
    a, left = np.mgrid[-HALF:HALF+1, -HALF:HALF+1] * CELL
    radius = np.hypot(a, left)
    valid = radius <= OUTER + np.sqrt(2) * CELL
    r = radius[valid]
    # makeFrame tangent plane, then nearest pixel centre on the shared WGS84 grid.
    scale = np.deg2rad(1) * 6371008.8
    east = a[valid] * np.sin(b) - left[valid] * np.cos(b)
    north = a[valid] * np.cos(b) + left[valid] * np.sin(b)
    x = np.floor((lon + east / (scale * np.cos(np.deg2rad(lat))) - t[2]) / t[0]).astype(int)
    y = np.floor((lat + north / scale - t[5]) / t[4]).astype(int)
    if min(x.min(), y.min(), height.shape[1]-1-x.max(), height.shape[0]-1-y.max()) < 2:
        raise ValueError("Incomplete 5x5 support at the interpolation halo")
    # Reduce residual buildings and speckle without pooling banks with open water.
    dy, dx = np.mgrid[-2:3, -2:3].reshape(2, 25, 1)
    same = water[y + dy, x + dx] == water[y, x]
    z = np.nanmedian(np.where(same, height[y + dy, x + dx], np.nan), axis=0).astype(float)
    core = np.frombuffer(base64.b64decode(pin["core"]), dtype="<i2").reshape(65, 65)
    legacy = np.pad(core, HALF - 32)[valid] / 10
    # Station roofs contaminate single-pixel datums. Register relative heights
    # on dry overlap nodes, without asserting a vertical CRS for Terrarium.
    overlap = (r >= KEEP) & (r <= JOIN) & ~water[y, x]
    if not overlap.any():
        raise ValueError("No dry overlap for registration")
    offset = np.median(z[overlap] - legacy[overlap])
    u = np.clip((r - KEEP) / (JOIN - KEEP), 0, 1)
    dm = np.rint(10 * (legacy + (z - offset - legacy) * u**2 * (3 - 2*u)))
    if not np.isfinite(dm).all() or dm.min() < -32768 or dm.max() > 32767:
        raise ValueError("Invalid decimetre height")
    grid = np.zeros(a.shape, dtype="<i2")
    grid[valid] = dm
    out = dict(v=1, id=station, source="Terrarium z12 core + GEDTM30 v1.2 predicted DTM (EGM2008)",
               attribution=("Mapzen / USGS + Ho & Hengl (2025), OpenTopography, CC BY 4.0 "
                            "(adapted), doi:10.5069/G9BV7DT1. Water classification adapted from "
                            "JRC Global Surface Water v1.4. Source: EC JRC/Google. "
                            "Pekel et al. (2016), doi:10.1038/nature20584."),
               origin=frame["origin"], travelBearingDeg=frame["travelBearingDeg"], baseM=pin["baseM"],
               gedtmZeroM=round(float(offset), 3), cellM=CELL, n=len(grid), h=base64.b64encode(grid).decode(),
               waterSource="JRC Global Surface Water v1.4 Occurrence, 1984–2021, >20%")
    (ROOT / f"public/stations/{station}.terrain.json").write_text(json.dumps(out, separators=(",", ":")))
    print(station, "EGM2008 zero", out["gedtmZeroM"], "overlap", overlap.sum(), "samples", len(r))
    print("10 km grid centres", (r <= 10000).sum(), "preserved core", (r <= KEEP).sum())
    # Compare adjacent opposite-class centres only where neither legacy blending nor
    # the outer fade contributes. Keep inversions visible instead of forcing an order.
    wet = np.zeros(grid.shape, dtype=bool)
    wet[valid] = water[y, x]
    band = (radius > JOIN) & (radius <= 10000)
    banks = []
    for axis in (0, 1):
        pair = band & np.roll(band, 1, axis) & (wet != np.roll(wet, 1, axis))
        step = grid.astype(int) - np.roll(grid, 1, axis)
        banks.extend(np.where(wet, -step, step)[pair])
    delta = np.array(banks) / 10
    if delta.size:
        print("adjacent dry minus wet (m)", delta.size, "min/median/max", np.percentile(delta, [0, 50, 100]),
              "inversions", (delta < 0).sum(), "ties", (delta == 0).sum())
    for lo, hi in [(5000, 10000), (10000, OUTER)]:
        ring = (r > lo) & (r <= hi)
        print(lo, hi, "land", (ring & ~water[y, x]).sum(), "water", (ring & water[y, x]).sum(),
              "relative m", dm[ring].min()/10, dm[ring].max()/10)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true", help="Require both pinned windows in the cache")
    parser.add_argument("--station", choices=JRC_WEST_DEG, default="suzhou-north")
    args = parser.parse_args()
    bake(args.station, args.offline)
