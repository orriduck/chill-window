# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""Bake the 75 m ground grid of a station in Tirol: uv run tools/station-refs/tirol/bake.py <station>

Source: the 5 m ground model of Land Tirol, read at 10 m from its WCS service (EPSG:31254, Adria heights).
Datenquelle: Land Tirol - data.tirol.gv.at, CC BY 4.0. Same grid and smoothing as ../swissalti3d/bake.py.
"""
import base64
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
import rasterio
from pyproj import Transformer

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tirol.tiles import CACHE, SERVICE

ROOT = Path(__file__).resolve().parents[3]
# The game line follows the real one for 9.8 km. Farther out it runs free, and true ground would put it into a mountain.
CELL, HALF = 75, 133
OUTER = CELL * HALF
PIXEL_M, BLOCK = 10, 600


def block(key):
    i, j = key
    file = CACHE / f"dgm5_{i}_{j}.tif"
    size = PIXEL_M * BLOCK
    if not file.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        url = (f"{SERVICE}?SERVICE=WCS&VERSION=1.0.0&REQUEST=GetCoverage&COVERAGE=1&CRS=EPSG:31254"
               f"&BBOX={i * size},{j * size},{(i + 1) * size},{(j + 1) * size}&WIDTH={BLOCK}&HEIGHT={BLOCK}&FORMAT=GeoTIFF")
        with urlopen(Request(url, headers={"User-Agent": "station-map-tool/1.0"}), timeout=90) as response:
            file.write_bytes(response.read())
    with rasterio.open(file) as src:
        h = src.read(1)[::-1].astype(float)
    h[(h < 100) | (h > 4000)] = np.nan
    return key, h


def heights_at(e, n):
    """Bilinear height of the 5 m model, for a line of points in EPSG:31254."""
    x, y = np.asarray(e) / PIXEL_M - 0.5, np.asarray(n) / PIXEL_M - 0.5
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    keys = {(u, v) for a in (0, 1) for b in (0, 1) for u, v in zip(((i + a) // BLOCK).tolist(), ((j + b) // BLOCK).tolist())}
    with ThreadPoolExecutor(4) as pool:
        blocks = dict(pool.map(block, sorted(keys)))
    at = lambda i, j: np.array([blocks[u // BLOCK, v // BLOCK][v % BLOCK, u % BLOCK] for u, v in zip(i.tolist(), j.tolist())])
    u, v = x - i, y - j
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v


def bake(station):
    frame = json.loads((ROOT / f"docs/landscape/stations/osm/{station}.json").read_text())["frame"]
    (lat, lon), bearing = frame["origin"], np.radians(frame["travelBearingDeg"])
    axis = np.arange(-HALF, HALF + 1) * CELL
    a, l = np.meshgrid(axis, axis, indexing="ij")
    radius = np.hypot(a, l)
    valid = radius <= OUTER + np.sqrt(2) * CELL
    east = a[valid] * np.sin(bearing) - l[valid] * np.cos(bearing)
    north = a[valid] * np.cos(bearing) + l[valid] * np.sin(bearing)
    scale = np.radians(1) * 6371008.8
    x, y = Transformer.from_crs(4326, 31254, always_xy=True).transform(
        lon + east / (scale * np.cos(np.radians(lat))), lat + north / scale)
    x, y = x / PIXEL_M - 0.5, y / PIXEL_M - 0.5
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    keys = sorted({(u, v) for dx in (-3, 4) for dy in (-3, 4) for u, v in zip(((i + dx) // BLOCK).tolist(), ((j + dy) // BLOCK).tolist())})
    with ThreadPoolExecutor(4) as pool:
        blocks = dict(pool.map(block, keys))
    x0, y0 = min(k[0] for k in keys), min(k[1] for k in keys)
    mosaic = np.full(((max(k[1] for k in keys) - y0 + 1) * BLOCK, (max(k[0] for k in keys) - x0 + 1) * BLOCK), np.nan)
    for (u, v), h in blocks.items():
        mosaic[(v - y0) * BLOCK:(v - y0 + 1) * BLOCK, (u - x0) * BLOCK:(u - x0 + 1) * BLOCK] = h

    def average(half):
        total = np.zeros_like(x)
        for dy in range(-half, half + 1):
            for dx in range(-half, half + 1):
                row, col = j - y0 * BLOCK + dy, i - x0 * BLOCK + dx
                lo = (1 - (x - i)) * mosaic[row, col] + (x - i) * mosaic[row, col + 1]
                hi = (1 - (x - i)) * mosaic[row + 1, col] + (x - i) * mosaic[row + 1, col + 1]
                total += (1 - (y - j)) * lo + (y - j) * hi
        return total / (2 * half + 1) ** 2

    w = np.clip((radius[valid] - 2000) / 3000, 0, 1)
    heights = average(1) * (1 - w) + average(3) * w
    base = heights[radius[valid] == 0].item()
    dm = np.rint((heights - base) * 10)
    if not np.isfinite(dm).all() or np.abs(dm).max() > 32767:
        raise ValueError(f"No height at {np.count_nonzero(~np.isfinite(dm))} points")
    grid = np.zeros(a.shape, dtype="<i2")
    grid[valid] = dm
    data = dict(v=1, id=station, source="Digitales Geländemodell Tirol 5 m, EPSG:31254, Adria",
                attribution="Datenquelle: Land Tirol - data.tirol.gv.at (CC BY 4.0)",
                origin=frame["origin"], travelBearingDeg=frame["travelBearingDeg"],
                baseM=round(base, 1), cellM=CELL, trackDatum=True, n=len(axis), h=base64.b64encode(grid).decode())
    (ROOT / f"public/stations/{station}.terrain.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(station, len(keys), "blocks, base", round(base, 2), "range", heights.min(), heights.max())


if __name__ == "__main__":
    bake(sys.argv[1])
