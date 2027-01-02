"""GLO-30 DSM and Water Body Mask for southern Baffin Island, in the same grid."""
import os
from pathlib import Path

import numpy as np
import rasterio

from line import load_line, map_coordinates


def sample(lon, lat, band="DEM"):
    result = np.full(lon.shape, np.nan)
    for tile in sorted(Path(os.environ["BAFFIN_DEM"]).glob(f"*_{band}.tif")):
        with rasterio.open(tile) as ds:
            col, row = (~ds.transform) * (lon, lat)
            use = (col >= 0) & (col < ds.width) & (row >= 0) & (row < ds.height)
            if use.any():
                result[use] = ds.read(1, masked=True)[row[use].astype(int), col[use].astype(int)].astype(float).filled(np.nan)
    if not np.isfinite(result).all():
        raise ValueError(f"Missing Copernicus {band} cells")
    return result


def ground_at(name, points):
    xy = np.array(points, float)
    heights = sample(*map_coordinates(load_line(name)["epsg"])[0](*xy.T))
    cells = dict(zip(map(tuple, xy), heights))
    return lambda x, y: cells[x, y]
