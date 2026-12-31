# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "shapely"]
# ///
"""Paved city or green land around the Boston lines, from OSM -> src/world/boston/portland/cityGround.json.

  uv run tools/station-refs/portland/cityGround.py <ground.geojsonl>

ground.geojsonl: `osmium tags-filter massachusetts.osm.pbf a/landuse a/leisure a/natural` in the box below, exported with osmium.
One bit for each cell in the frame of the survey (x west of the line at Boston South, z along it). 1 is paved.
"""
import base64
import json
import math
import sys
import zlib
from pathlib import Path

import numpy as np
import shapely as sh
from shapely.geometry import shape

LAT0, LON0, AZ = 42.3502374973, -71.0559364384, math.radians(20.321733)
METRE = math.radians(6371008.8)
CELL = 16
BOX = (42.334, -71.136, 42.392, -71.052)
GREEN = {'landuse': {'grass', 'recreation_ground', 'village_green', 'cemetery', 'forest', 'meadow', 'allotments', 'flowerbed', 'orchard'},
         'leisure': {'park', 'garden', 'pitch', 'common', 'golf_course', 'nature_reserve', 'dog_park', 'playground'},
         'natural': {'wood', 'scrub', 'wetland', 'grassland', 'water', 'sand', 'beach', 'heath'}}
HARD = {'asphalt', 'concrete', 'paved', 'paving_stones', 'clay'}


def local(lon, lat):
    e, n = (lon - LON0) * METRE * math.cos(math.radians(LAT0)), (lat - LAT0) * METRE
    return n * math.sin(AZ) - e * math.cos(AZ), n * math.cos(AZ) + e * math.sin(AZ)


corners = np.array([local(lon, lat) for lat in BOX[::2] for lon in BOX[1::2]])
x0, z0 = np.floor(corners.min(0) / CELL) * CELL
cols, rows = np.ceil((corners.max(0) - (x0, z0)) / CELL).astype(int)
green = []
for line in Path(sys.argv[1]).open():
    f = json.loads(line.lstrip('\x1e'))
    p = f['properties']
    if p.get('surface') in HARD or not any(p.get(k) in v for k, v in GREEN.items()): continue
    g = sh.transform(shape(f['geometry']), lambda q: np.array(local(q[:, 0], q[:, 1])).T)
    if g.area > 60: green.append(g if g.is_valid else g.buffer(0))
tree = sh.STRtree(green)
X, Z = np.meshgrid(x0 + (np.arange(cols) + .5) * CELL, z0 + (np.arange(rows) + .5) * CELL)
share = np.zeros(X.shape)
for dx in (-.33, 0, .33):
    for dz in (-.33, 0, .33):
        hit = np.zeros(X.size, bool)
        hit[tree.query(sh.points(X.ravel() + dx * CELL, Z.ravel() + dz * CELL), predicate='within')[0]] = True
        share += hit.reshape(X.shape) / 9
paved = share < .5
out = dict(cell=CELL, x0=x0, z0=z0, cols=int(cols), rows=int(rows), paved=base64.b64encode(np.packbits(paved, axis=None).tobytes()).decode())
path = Path('src/world/boston/portland/cityGround.json')
path.write_text(json.dumps(out, separators=(',', ':')) + '\n')
print(cols, rows, 'paved', round(float(paved.mean()), 2), path.stat().st_size, 'bytes', len(zlib.compress(path.read_bytes())))
