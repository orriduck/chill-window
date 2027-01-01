# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "pillow", "pyproj", "shapely"]
# ///
"""Flat DEM lake levels: uv run tools/station-refs/orewayWater.py after kit.
Coarse bank interpolation must not lift the lake surface over the railway.
All samples are inside each mapped water polygon; heights remain estimated.
"""
import json
import sys
from pathlib import Path

import numpy as np
from shapely.geometry import Point, Polygon

from legscape import sample_heights

path = Path('public/stations/oreway.json')
kit = json.loads(path.read_text())
lat, lon, bearing = 52.569557, -65.8803277, np.deg2rad(320.6)
metres = 6371008.8 * np.pi / 180
longitude_scale = metres * np.cos(np.deg2rad(lat))
levels = []
for rings in kit['water']:
    p = Polygon(list(zip(rings[0][::2], rings[0][1::2])), [list(zip(r[::2], r[1::2])) for r in rings[1:]])
    a, l, b, m = p.bounds
    points = [(x / 10, y / 10) for x in np.arange(a + 125, b, 500) for y in np.arange(l + 125, m, 500) if p.contains(Point(x, y))]
    if not points:
        v = p.representative_point(); points = [(v.x/10, v.y/10)]
    xy = np.array(points)
    lo = lon + (xy[:,0]*np.sin(bearing) - xy[:,1]*np.cos(bearing)) / longitude_scale
    la = lat + (xy[:,0]*np.cos(bearing) + xy[:,1]*np.sin(bearing)) / metres
    h = sample_heights(lo, la, zoom=14)
    levels.append(round(float(np.median(h)) - 535 + .02, 2))
kit['waterLevelsM'] = levels
path.write_text(json.dumps(kit,separators=(',',':'))+'\n')
print(f'{len(levels)} estimated lake planes, {min(levels):.2f} to {max(levels):.2f} m over stop')
