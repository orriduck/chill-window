# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "laspy", "lazrs"]
# ///
"""Heights of a square from the open USGS 3DEP point cloud, in cells of one metre (tools/scene/heights.mjs reads them).

usage: uv run tools/scene/lidar.py DATASET LAT LON HALF_M OUT.bin

OUT.bin holds seven layers of float32, rows from north, columns from west, NaN where no point lies: land (class 2), deck (class 17,
the top one), low deck (class 17 under it), top of everything, then the share of the points of water (9), houses (6) and plants (3 to 5).
"""
import concurrent.futures as cf
import io
import math
import sys
from pathlib import Path

import laspy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "station-refs"))
from lidarBridgeAudit import DEFAULT_EPT_TEMPLATE, EptStreamClient, fetch_bytes, to_mercator  # noqa: E402

DEPTH, WORKERS, TIER_M = 11, 12, 3.0
dataset, lat, lon, half, out = sys.argv[1], *map(float, sys.argv[2:5]), sys.argv[5]
client = EptStreamClient(DEFAULT_EPT_TEMPLATE.format(dataset=dataset))
cx, cy = to_mercator(lat, lon)
k, n = 1 / math.cos(math.radians(lat)), int(2 * half)
r = half * k
tiles = client._collect_tiles(cx - r, cx + r, cy - r, cy + r, DEPTH)


def read(key):
    las = laspy.read(io.BytesIO(fetch_bytes(f"{client.base_url}ept-data/{key}.laz")))
    x, y = np.asarray(las.x), np.asarray(las.y)
    keep = (abs(x - cx) < r) & (abs(y - cy) < r)
    return x[keep], y[keep], np.asarray(las.z[keep], np.float32), np.asarray(las.classification, np.uint8)[keep]


with cf.ThreadPoolExecutor(WORKERS) as pool:
    parts = list(pool.map(read, tiles))
x, y, z, c = (np.concatenate(p) for p in zip(*parts))
cell = np.clip(((cy + r - y) / k).astype(int), 0, n - 1) * n + np.clip(((x - cx + r) / k).astype(int), 0, n - 1)


def middle(mask):
    """Median height of the chosen points of each cell."""
    at, h = cell[mask], z[mask]
    order = np.lexsort((h, at))
    at, h = at[order], h[order]
    grid = np.full(n * n, np.nan, np.float32)
    if at.size:
        first = np.flatnonzero(np.r_[True, at[1:] != at[:-1]])
        count = np.diff(np.r_[first, at.size])
        grid[at[first]] = h[first + count // 2]
    return grid


noise = (c == 7) | (c == 18)
count = np.maximum(np.bincount(cell[~noise], minlength=n * n), 1)
land, top = middle(c == 2), np.full(n * n, -np.inf, np.float32)
np.maximum.at(top, cell[~noise], z[~noise])
high = np.full(n * n, -np.inf, np.float32)
np.maximum.at(high, cell[c == 17], z[c == 17])
deck, low = middle((c == 17) & (z > high[cell] - TIER_M)), middle((c == 17) & (z <= high[cell] - TIER_M))
share = [np.bincount(cell[np.isin(c, k)], minlength=n * n) / count for k in ([9], [6], [3, 4, 5])]
top[~np.isfinite(top)] = np.nan
np.stack([land, deck, low, top, *share]).astype("<f4").tofile(out)
print(f"{len(tiles)} tiles, {z.size} points, classes {dict(zip(*map(lambda a: a.tolist(), np.unique(c, return_counts=True))))}", file=sys.stderr)
