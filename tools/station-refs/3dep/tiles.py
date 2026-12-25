"""USGS 3DEP one metre bare earth at mapped crossing approaches, NAVD88 metres.

Read just the relevant GeoTIFF blocks and cache the samples by source and
coordinates. In overlapping projects the first valid pixel in the list wins.
"""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import os
from pathlib import Path

import numpy as np
from pyproj import Transformer
import rasterio

from line import load_line


def ground_at(name, points):
    cache = Path(os.environ.get("CHILL_REFS_CACHE_DIR", Path.home() / ".cache/chill-window/station-refs")) / "3dep" / name
    cache.mkdir(parents=True, exist_ok=True)
    xy = np.array(points, dtype=float)
    urls = Path(__file__).with_name(name + ".txt").read_text()
    # Index and sample each tile in its native NAD83 / UTM zone (17N west of 78°W,
    # 18N 78°W–72°W, 19N east of 72°W), keeping the route in a single map frame.
    epsg = load_line(name)["epsg"]
    lon = Transformer.from_crs(epsg, 4326, always_xy=True).transform(*xy.T)[0]
    zones = np.floor((lon + 180.0) / 6.0).astype(int) + 1
    east, north = np.empty(len(xy)), np.empty(len(xy))
    for zone in np.unique(zones):
        pick = zones == zone
        east[pick], north[pick] = Transformer.from_crs(epsg, 26900 + int(zone), always_xy=True).transform(*xy[pick].T)
    keys = np.column_stack([zones, east // 10000, north // 10000 + 1]).astype(int)

    def sample(key):
        zone, x, y = key
        ix = np.flatnonzero((keys == key).all(1))
        sources = [u for u in urls.splitlines() if f"_x{x}y{y}_" in u]
        if not sources:
            raise ValueError(f"Missing 3DEP tile at {key}")
        digest = sha256(("\n".join(sources)).encode() + np.stack([east[ix], north[ix]]).tobytes()).hexdigest()
        saved = cache / f"{digest}.npy"
        if saved.exists():
            return ix, np.load(saved)
        z = np.full(len(ix), np.nan)
        for url in sources:
            if np.isfinite(z).all():
                break
            file = cache / Path(url).name
            with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY=2), \
                    rasterio.open(file if file.exists() else "/vsicurl/" + url) as src:
                if src.crs.to_epsg() != 26900 + zone or not np.allclose(src.res, (1, 1)):
                    raise ValueError(f"Unexpected 3DEP grid at {url}")
                # Sort by block to avoid repeated range reads of the same pixels.
                row, col = rasterio.transform.rowcol(src.transform, east[ix], north[ix])
                h, w = src.block_shapes[0]
                for i, j in sorted(set(zip(row // h, col // w))):
                    pick = np.flatnonzero((row // h == i) & (col // w == j) & np.isnan(z))
                    if len(pick):
                        data = src.read(1, window=((i*h, (i+1)*h), (j*w, (j+1)*w)), masked=True)
                        z[pick] = data[row[pick] % h, col[pick] % w].filled(np.nan)
        np.save(saved, z)
        return ix, z

    heights = np.full(len(xy), np.nan)
    with ThreadPoolExecutor(4) as pool:
        for ix, z in pool.map(sample, sorted(set(map(tuple, keys)))):
            heights[ix] = z
    if not np.isfinite(heights).all():
        raise ValueError(f"Missing 3DEP ground at {xy[~np.isfinite(heights)][0]}")
    samples = dict(zip(map(tuple, xy), heights))
    return lambda x, y: samples[x, y]
