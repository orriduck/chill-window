"""Ground from the AWS Terrain Tiles, for a line whose rail height comes from the same tiles. About 26 m a pixel in the Alps: it shows
a valley, not a street under a bridge. Set `crossings.underM` in the line file with it."""
import numpy as np

from legscape import sample_heights
from line import load_line, map_coordinates


def ground_at(name, points):
    xy = np.array(points, float)
    heights = dict(zip(map(tuple, xy), sample_heights(*map_coordinates(load_line(name)["epsg"])[0](*xy.T))))
    return lambda x, y: heights[x, y]
