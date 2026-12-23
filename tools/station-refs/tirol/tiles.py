"""Heights from the laser scan of Land Tirol, as 500 m cut-outs at 1 m from its WCS service (EPSG:31254, Adria heights).

Ground (`dgm`) has no bridges. Surface (`dom`) has bridge decks, trains and trees. Datenquelle: Land Tirol - data.tirol.gv.at, CC BY 4.0.
<station>.tiles pins each cut-out: layer, key and the SHA-256 of its heights in cm. A new cut-out is added to the list.
"""
import hashlib
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
import rasterio

HERE = Path(__file__).resolve().parent
CACHE = Path(os.environ.get("CHILL_REFS_CACHE_DIR", Path.home() / ".cache/chill-window/station-refs")) / "tirol"
SERVICE = "https://gis.tirol.gv.at/arcgis/services/Service_Public/terrain/MapServer/WCSServer"
COVERAGE = {"dgm": 7, "dom": 8}
TILE_M = 500


def pins(station):
    file = HERE / f"{station}.tiles"
    return dict(((r.split()[0], r.split()[1]), r.split()[2]) for r in file.read_text().splitlines()) if file.exists() else {}


def load(station, points, layer="dgm"):
    known = pins(station)
    keys = sorted({(int((e + a) // TILE_M), int((n + b) // TILE_M)) for e, n in points for a in (-60, 60) for b in (-60, 60)})
    CACHE.mkdir(parents=True, exist_ok=True)

    def read(key):
        i, j = key
        file = CACHE / f"{layer}_{i}_{j}.tif"
        if not file.exists():
            box = f"{i * TILE_M},{j * TILE_M},{(i + 1) * TILE_M},{(j + 1) * TILE_M}"
            url = (f"{SERVICE}?SERVICE=WCS&VERSION=1.0.0&REQUEST=GetCoverage&COVERAGE={COVERAGE[layer]}&CRS=EPSG:31254"
                   f"&BBOX={box}&WIDTH={TILE_M}&HEIGHT={TILE_M}&FORMAT=GeoTIFF")
            with urlopen(Request(url, headers={"User-Agent": "station-map-tool/1.0"}), timeout=60) as response:
                file.write_bytes(response.read())
        with rasterio.open(file) as src:
            h = src.read(1)[::-1].astype(float)
        if h.shape != (TILE_M, TILE_M) or not (0 < h.min() and h.max() < 4000):
            raise ValueError(f"No heights in {file.name}")
        digest = hashlib.sha256(np.rint(h * 100).astype("<i4").tobytes()).hexdigest()
        if known.get((layer, f"{i}_{j}"), digest) != digest:
            raise ValueError(f"Checksum mismatch for {file.name}")
        return key, h, digest

    with ThreadPoolExecutor(6) as pool:
        rows = list(pool.map(read, keys))
    known.update({(layer, f"{k[0]}_{k[1]}"): d for k, _, d in rows})
    (HERE / f"{station}.tiles").write_text("".join(f"{a} {k} {d}\n" for (a, k), d in sorted(known.items())))
    return {k: h for k, h, _ in rows}


def sampler(tiles):
    def cell(i, j):
        return tiles[i // TILE_M, j // TILE_M][j % TILE_M, i % TILE_M]

    def ground(e, n):
        e, n = e - 0.5, n - 0.5
        i, j = int(np.floor(e)), int(np.floor(n))
        u, v = e - i, n - j
        return ((cell(i, j) * (1 - u) + cell(i + 1, j) * u) * (1 - v)
                + (cell(i, j + 1) * (1 - u) + cell(i + 1, j + 1) * u) * v)

    return ground


def ground_at(station, points, layer="dgm"):
    """Bilinear height at (e, n), for places within 60 m of `points`."""
    return sampler(load(station, points, layer))
