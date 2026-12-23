# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""Bake the 75 m ground grid of a Swiss station: uv run tools/station-refs/swissalti3d/bake.py <station>

© swisstopo. The manifest pins LV95 kilometre tile, issue year and SHA-256
from the 2 m COG assets of the federal STAC collection (2026-12-22).
https://data.geo.admin.ch/api/stac/v1/collections/ch.swisstopo.swissalti3d
https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices

<station>.tiles is the manifest. At Zürich the full 10 km disk uses the 2026
issue, and nine 2021 tiles contribute only to the outer blend. All heights are LN02 metres before stop subtraction.
The unused square corners are zero padding beyond the interpolation halo.
"""
import base64
import hashlib
import json
import os
import sys
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import rasterio
from pyproj import Transformer

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CACHE = Path(os.environ.get("CHILL_REFS_CACHE_DIR", Path.home() / ".cache/chill-window/station-refs")) / "swissalti3d"
CELL = 75
HALF = 154
OUTER = 11_500


def read_tile(key, year, digest):
    name = f"swissalti3d_{year}_{key}"
    file = CACHE / f"{name}_2_2056_5728.tif"
    if not file.exists():
        url = f"https://data.geo.admin.ch/ch.swisstopo.swissalti3d/{name}/{file.name}"
        with urlopen(url, timeout=60) as response:
            raw = response.read()
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError(f"Download checksum mismatch for {name}")
        file.write_bytes(raw)
    elif hashlib.sha256(file.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Cache checksum mismatch for {name}")
    e, n = map(int, key.split("-"))
    with rasterio.open(file) as src:
        if (src.crs.to_epsg() != 2056 or src.shape != (500, 500)
                or src.transform != rasterio.Affine(2, 0, e * 1000, 0, -2, (n + 1) * 1000)):
            raise ValueError(f"Unexpected CRS or grid for {name}")
        raw = src.read(1, masked=True).filled(np.nan)
    # Northing increases with the row index in the working mosaic.
    return raw[::-1].reshape(100, 5, 100, 5).mean(axis=(1, 3), dtype=np.float64)


def bake(station):
    CACHE.mkdir(parents=True, exist_ok=True)
    frame = json.loads((ROOT / f"docs/landscape/stations/osm/{station}.json").read_text())["frame"]
    lat, lon = frame["origin"]
    bearing = np.deg2rad(frame["travelBearingDeg"])
    axis = np.arange(-HALF, HALF + 1) * CELL
    a, l = np.meshgrid(axis, axis, indexing="ij")
    radius = np.hypot(a, l)
    # Only the disk plus the outermost bilinear neighbours can be queried.
    valid = radius <= OUTER + np.sqrt(2) * CELL
    east = a[valid] * np.sin(bearing) - l[valid] * np.cos(bearing)
    north = a[valid] * np.cos(bearing) + l[valid] * np.sin(bearing)
    # Same tangent plane as makeFrame in lib/geo.mjs, then WGS84 -> LV95.
    scale = np.deg2rad(1) * 6371008.8
    x, y = Transformer.from_crs(4326, 2056, always_xy=True).transform(
        lon + east / (scale * np.cos(np.deg2rad(lat))), lat + north / scale)
    # Downsample across tile boundaries. Blend a 30 m footprint into 70 m
    # from 2 to 5 km, retaining a uniform stride for the existing decoder.
    x, y = x / 10 - 0.5, y / 10 - 0.5
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    x0, y0 = (i.min() - 3) // 100, (j.min() - 3) // 100
    x1, y1 = (i.max() + 4) // 100 + 1, (j.max() + 4) // 100 + 1
    mosaic = np.full(((y1 - y0) * 100, (x1 - x0) * 100), np.nan)
    keys = {f"{u}-{v}" for dx in (-3, 4) for dy in (-3, 4)
            for u, v in zip((i + dx) // 100, (j + dy) // 100)}
    records = [line.split() for line in (HERE / f"{station}.tiles").read_text().splitlines()]
    if keys != {rec[0] for rec in records}:
        raise ValueError("Station frame or source footprint changed. Refresh the tile manifest.")
    for key, year, digest in records:
        u, v = map(int, key.split("-"))
        row, col = (v - y0) * 100, (u - x0) * 100
        mosaic[row:row + 100, col:col + 100] = read_tile(key, year, digest)

    def average(half):
        result = np.zeros_like(x)
        for dy in range(-half, half + 1):
            for dx in range(-half, half + 1):
                row, col = j - y0 * 100 + dy, i - x0 * 100 + dx
                lo = (1 - (x - i)) * mosaic[row, col] + (x - i) * mosaic[row, col + 1]
                hi = (1 - (x - i)) * mosaic[row + 1, col] + (x - i) * mosaic[row + 1, col + 1]
                result += (1 - (y - j)) * lo + (y - j) * hi
        return result / (2 * half + 1)**2

    w = np.clip((radius[valid] - 2000) / 3000, 0, 1)
    heights = average(1) * (1 - w) + average(3) * w
    base = heights[radius[valid] == 0].item()
    dm = np.rint((heights - base) * 10)
    if not np.isfinite(dm).all() or dm.min() < -32768 or dm.max() > 32767:
        raise ValueError("Missing or unrepresentable elevation in DEM")
    grid = np.zeros(a.shape, dtype="<i2")
    grid[valid] = dm
    data = dict(v=1, id=station, source="swissALTI3D 2 m LV95/LN02", attribution="© swisstopo",
                origin=frame["origin"], travelBearingDeg=frame["travelBearingDeg"],
                baseM=round(base, 1), cellM=CELL, trackDatum=True, n=len(axis), h=base64.b64encode(grid).decode())
    (ROOT / f"public/stations/{station}.terrain.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(station, len(keys), "tiles,", valid.sum(), "samples, base", base, "range", heights.min(), heights.max())


if __name__ == "__main__":
    bake(sys.argv[1])
