# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2", "pyshp==3.2.0"]
# ///
"""Penn Station Pack v2. Run uv run tools/station-refs/3dep/bake.py [--offline].

The manifest pins USGS 3DEP 1/3 arc-second seamless DEMs and US Census
Bureau TIGER/Line® area water. See REFERENCES.md for dates and processing.
"""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
from shutil import copyfileobj
from tempfile import TemporaryDirectory
from urllib.request import urlopen

import numpy as np
from pyproj import Transformer
from pyproj.aoi import AreaOfInterest
import rasterio
from rasterio.features import rasterize
from rasterio.windows import Window
import shapefile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CACHE = Path(os.environ.get("CHILL_REFS_CACHE_DIR", Path.home() / ".cache/chill-window/station-refs")) / "3dep/new-york-penn"
ID = "new-york-penn"
CELL, HALF, OUTER = 75, 154, 11_500
AOI = (-74.14, 40.64, -73.85, 40.86)
ESTUARY = {"Hudson Riv", "East Riv", "Harlem Riv", "New York Bay", "Upper New York Bay"}
LAND, WATER, TIDAL = range(3)


def verify(path, digest):
    with path.open("rb") as src:
        if hashlib.file_digest(src, "sha256").hexdigest() != digest:
            raise ValueError(f"Checksum mismatch for {path.name}")


def sources(offline):
    CACHE.mkdir(parents=True, exist_ok=True)
    paths = []
    for record in (HERE / f"{ID}.sha256").read_text().splitlines():
        digest, name = record.split()
        path = CACHE / name
        if not path.exists() and not offline:
            if name.endswith(".tif"):
                key = name.split("_")[2]
                url = f"https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/historical/{key}/{name}"
            else:
                url = f"https://www2.census.gov/geo/tiger/TIGER2025/AREAWATER/{name}"
            with TemporaryDirectory(dir=CACHE) as tmp:
                candidate = Path(tmp) / name
                with urlopen(url, timeout=120) as response, candidate.open("wb") as dest:
                    copyfileobj(response, dest)
                verify(candidate, digest)
                candidate.replace(path)
        else:
            verify(path, digest)
        paths.append(path)
    return paths


def mosaic(paths):
    # Six duplicate pixels on either side of 74°W. Verify the entire overlap
    # before clipping at the meridian. Keep one common NAVD88 metre datum.
    # Native pixel offsets from the 41°N, 74°W tile corner. This rectangle
    # covers the disk, skirt, interpolation neighbours and averaging kernels.
    half_width, top, height, pad = 1618, 1494, 2400, 6
    tiles = {}
    for path in paths:
        if path.suffix != ".tif":
            continue
        west = -int(path.stem.split("_")[2].split("w")[1])
        with rasterio.open(path) as src:
            expected = (1 / 10800, 0, west - pad / 10800, 0, -1 / 10800, 41 + pad / 10800)
            if (src.crs.to_epsg() != 4269 or src.shape != (10812, 10812)
                    or not np.allclose(src.transform[:6], expected, rtol=0, atol=2e-9)):
                raise ValueError(f"Unexpected NAD83 grid for {path.name}")
            width = half_width + pad
            window = Window(src.width - width if west == -75 else 0, top + pad, width, height)
            tiles[west] = src.read(1, window=window, masked=True).filled(np.nan)
    west, east = tiles[-75], tiles[-74]
    if not np.array_equal(west[:, -2 * pad:], east[:, :2 * pad]):
        raise ValueError("3DEP overlap mismatch at 74°W")
    z = np.hstack((west[:, :-pad], east[:, pad:]))
    if not np.isfinite(z).all():
        raise ValueError("NoData in Penn mosaic, including water")
    transform = rasterio.Affine(1 / 10800, 0, -74 - half_width / 10800, 0, -1 / 10800, 41 - top / 10800)
    polygons = []
    for path in paths:
        if path.suffix == ".zip":
            with shapefile.Reader(str(path)) as county:
                for rec in county.iterShapeRecords(bbox=AOI):
                    kind = TIDAL if rec.record.FULLNAME in ESTUARY else WATER
                    polygons.append((rec.shape.__geo_interface__, kind))
    mask = rasterize(polygons, out_shape=z.shape, transform=transform, fill=LAND, dtype="uint8")
    return z, mask, transform


def bake(offline):
    frame = json.loads((ROOT / f"docs/landscape/stations/osm/{ID}.json").read_text())["frame"]
    lat, lon = frame["origin"]
    bearing = np.deg2rad(frame["travelBearingDeg"])
    axis = np.arange(-HALF, HALF + 1) * CELL
    a, l = np.meshgrid(axis, axis, indexing="ij")
    radius = np.hypot(a, l)
    valid = radius <= OUTER + np.sqrt(2) * CELL
    r = radius[valid]
    east = a[valid] * np.sin(bearing) - l[valid] * np.cos(bearing)
    north = a[valid] * np.cos(bearing) + l[valid] * np.sin(bearing)
    scale = np.deg2rad(1) * 6371008.8
    to_nad83 = Transformer.from_crs(4326, 4269, always_xy=True, allow_ballpark=False,
                                    area_of_interest=AreaOfInterest(*AOI))
    x, y = to_nad83.transform(lon + east / (scale * np.cos(np.deg2rad(lat))), lat + north / scale)
    z, mask, transform = mosaic(sources(offline))
    col, row = ~transform * (x, y)
    i, j = np.floor(row).astype(int), np.floor(col).astype(int)
    if (i.min() < 3 or i.max() + 3 >= z.shape[0] or j.min() < 4 or j.max() + 4 >= z.shape[1]
            or x.min() < AOI[0] or y.min() < AOI[1] or x.max() > AOI[2] or y.max() > AOI[3]):
        raise ValueError("Penn footprint changed. Refresh elevation and water coverage.")
    kind = mask[i, j]

    def average(rows, cols):
        total = np.zeros_like(r)
        count = np.zeros_like(r)
        for dy in range(-rows, rows + 1):
            for dx in range(-cols, cols + 1):
                same = mask[i + dy, j + dx] == kind
                total += z[i + dy, j + dx] * same
                count += same
        return total / count

    # Approximately 7.8 × 10.3 m pixels. Exclude water from land averages
    # even where the terrain elevation is zero or negative.
    weight = np.clip((r - 2000) / 3000, 0, 1)
    heights = average(1, 1) * (1 - weight) + average(3, 4) * weight
    disk = r <= 10_000
    tidal = kind == TIDAL
    level = np.median(z[i, j][tidal & disk])
    heights[tidal] = level
    base = heights[r == 0].item()
    dm = np.rint((heights - base) * 10)
    if kind[r == 0].item() != LAND or not np.isfinite(dm).all() or dm.min() < -32768 or dm.max() > 32767:
        raise ValueError("Invalid Penn stop or elevation")
    grid = np.zeros(a.shape, dtype="<i2")
    grid[valid] = dm
    data = dict(v=1, id=ID, source="USGS 3DEP 1/3 arc-second NAD83/NAVD88",
                attribution="U.S. Geological Survey, U.S. Census Bureau TIGER/Line® 2025 Area Water",
                origin=frame["origin"], travelBearingDeg=frame["travelBearingDeg"],
                baseM=round(base, 1), cellM=CELL, n=len(axis), h=base64.b64encode(grid).decode())
    (ROOT / f"public/stations/{ID}.terrain.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    for label, selected in [("10 km", disk), ("including skirt and halo", slice(None))]:
        print(label, kind[selected].size, "land / other water / estuary", np.bincount(kind[selected]),
              "range (m)", heights[selected].min(), heights[selected].max())
    print("NAVD88 stop", base, "estuary", level, "below-zero land", ((kind == LAND) & (heights < 0) & disk).sum())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true")
    bake(parser.parse_args().offline)
