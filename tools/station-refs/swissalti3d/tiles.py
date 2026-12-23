"""Ground heights from the pinned 2 m tiles of swissALTI3D (LV95, LN02). © swisstopo."""
import hashlib
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import rasterio

HERE = Path(__file__).resolve().parent
CACHE = Path(os.environ.get("CHILL_REFS_CACHE_DIR", Path.home() / ".cache/chill-window/station-refs")) / "swissalti3d"


def load(station, points):
    manifest = {k: (y, h) for k, y, h in (r.split() for r in (HERE / f"{station}.tiles").read_text().splitlines())}
    keys = sorted({f"{int((e + a) // 1000)}-{int((n + b) // 1000)}" for e, n in points for a in (-60, 60) for b in (-60, 60)})
    CACHE.mkdir(parents=True, exist_ok=True)

    def read(key):
        year, digest = manifest[key]
        file = CACHE / f"swissalti3d_{year}_{key}_2_2056_5728.tif"
        if not file.exists():
            url = f"https://data.geo.admin.ch/ch.swisstopo.swissalti3d/swissalti3d_{year}_{key}/{file.name}"
            with urlopen(url, timeout=60) as response:
                file.write_bytes(response.read())
        if hashlib.sha256(file.read_bytes()).hexdigest() != digest:
            raise ValueError(f"Checksum mismatch for {file.name}")
        with rasterio.open(file) as src:
            return key, src.read(1)[::-1].astype(float)

    with ThreadPoolExecutor(6) as pool:
        return dict(pool.map(read, keys))


def sampler(tiles):
    def cell(i, j):
        return tiles[f"{i // 500}-{j // 500}"][j % 500, i % 500]

    def ground(e, n):
        e, n = e / 2 - 0.5, n / 2 - 0.5
        i, j = int(np.floor(e)), int(np.floor(n))
        u, v = e - i, n - j
        return ((cell(i, j) * (1 - u) + cell(i + 1, j) * u) * (1 - v)
                + (cell(i, j + 1) * (1 - u) + cell(i + 1, j + 1) * u) * v)

    return ground


def ground_at(station, points):
    """Bilinear ground height at (e, n), for places within 60 m of `points`."""
    return sampler(load(station, points))
