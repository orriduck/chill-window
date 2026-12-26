"""Ground heights from the pinned 2 m tiles of swissALTI3D (LV95, LN02). © swisstopo."""
import hashlib
import os
from datetime import date
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen

import numpy as np
import rasterio

HERE = Path(__file__).resolve().parent
CACHE = Path(os.environ.get("CHILL_REFS_CACHE_DIR", Path.home() / ".cache/chill-window/station-refs")) / "swissalti3d"


OLDEST_YEAR = 2019


def rows_of(station):
    return {k: (y, h) for k, y, h in (r.split() for r in (HERE / f"{station}.tiles").read_text().splitlines())}


def tile_keys(points):
    return sorted({f"{int((e + a) // 1000)}-{int((n + b) // 1000)}" for e, n in points for a in (-60, 60) for b in (-60, 60)})


def fetch(key, year):
    file = CACHE / f"swissalti3d_{year}_{key}_2_2056_5728.tif"
    if not file.exists():
        url = f"https://data.geo.admin.ch/ch.swisstopo.swissalti3d/swissalti3d_{year}_{key}/{file.name}"
        with urlopen(url, timeout=60) as response:
            file.write_bytes(response.read())
    return file


def pin(station, points):
    """Add each tile that the points need and the list lacks: the row of another list, else the newest year of the source."""
    rows, known = rows_of(station), {}
    for other in HERE.glob("*.tiles"):
        known.update(rows_of(other.stem))
    CACHE.mkdir(parents=True, exist_ok=True)

    def newest(key):
        if key in known:
            return key, known[key]
        for year in range(date.today().year, OLDEST_YEAR - 1, -1):
            try:
                return key, (str(year), hashlib.sha256(fetch(key, year).read_bytes()).hexdigest())
            except HTTPError as error:
                if error.code != 404:
                    raise
        raise KeyError(f"No tile {key} since {OLDEST_YEAR}")

    missing = [k for k in tile_keys(points) if k not in rows]
    with ThreadPoolExecutor(6) as pool:
        rows.update(pool.map(newest, missing))
    (HERE / f"{station}.tiles").write_text("".join(f"{k} {y} {h}\n" for k, (y, h) in sorted(rows.items())))
    print("pinned", len(missing), "tiles")


def load(station, points):
    manifest, keys = rows_of(station), tile_keys(points)
    CACHE.mkdir(parents=True, exist_ok=True)

    def read(key):
        year, digest = manifest[key]
        file = fetch(key, year)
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
