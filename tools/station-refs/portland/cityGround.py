# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow", "scipy", "shapely"]
# ///
"""Paved city or green land around the Boston lines, from OSM and the open aerial photo -> src/world/boston/portland/cityGround.json.

  uv run tools/station-refs/portland/cityGround.py <ground.geojsonl>

ground.geojsonl: `osmium tags-filter massachusetts.osm.pbf a/landuse a/leisure a/natural` in the box below, exported with osmium.
One bit for each cell in the frame of the survey (x west of the line at Boston South, z along it). 1 is paved.
The near infrared of the USGS/NAIP photo (public domain) tells grass and tree crowns from roofs and asphalt. The tiles stay in
.cache/boston-green/, with greenery.npz, which cityLots.py reads for the yards and the trees.
"""
import base64
import json
import math
import subprocess
import sys
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import shapely as sh
from PIL import Image
from scipy import ndimage
from shapely.geometry import shape

LAT0, LON0, AZ = 42.3502374973, -71.0559364384, math.radians(20.321733)
METRE = math.radians(6371008.8)
CELL = 8
BOX = (42.334, -71.136, 42.4036, -71.052)
GREEN = {'landuse': {'grass', 'recreation_ground', 'village_green', 'cemetery', 'forest', 'meadow', 'allotments', 'flowerbed', 'orchard'},
         'leisure': {'park', 'garden', 'pitch', 'common', 'golf_course', 'nature_reserve', 'dog_park', 'playground'},
         'natural': {'wood', 'scrub', 'wetland', 'grassland', 'water', 'sand', 'beach', 'heath'}}
HARD = {'asphalt', 'concrete', 'paved', 'paving_stones', 'clay'}
NAIP = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage'
CACHE, TILES, TILE, FINE, GREEN_FROM, ROUGH_FROM = Path('.cache/boston-green'), (5, 6), (700, 650), 2, .1, 14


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
# Lawns and trees from the near infrared of the aerial photo (USGS / NAIP, public domain): the map leaves most of them out.
# greenery.npz keeps both masks for cityLots.py.
def photo(i, j):
    path = CACHE / f'naip-{i}-{j}.tif'
    lat0, lon0, lat1, lon1 = BOX
    w, h = (lon1 - lon0) / TILES[0], (lat1 - lat0) / TILES[1]
    box = f'{lon0 + w * i},{lat0 + h * j},{lon0 + w * (i + 1)},{lat0 + h * (j + 1)}'
    for _ in range(4):
        if path.exists() and path.stat().st_size > 1e5: break
        subprocess.run(['curl', '-s', '-m', '120', '-A', 'station-layout-bake/1.0', '-o', path, f'{NAIP}?bbox={box}&bboxSR=4326&imageSR=4326&size={TILE[0]},{TILE[1]}&format=tiff&pixelType=U8&bandIds=3,0,1&interpolation=RSP_BilinearInterpolation&f=image'])
    return i, j, np.asarray(Image.open(path)).astype(np.float32)[..., :2]


CACHE.mkdir(parents=True, exist_ok=True)
with ThreadPoolExecutor(6) as pool: tiles = list(pool.map(lambda k: photo(*k), [(i, j) for i in range(TILES[0]) for j in range(TILES[1])]))
whole = np.zeros((TILE[1] * TILES[1], TILE[0] * TILES[0], 2), np.float32)
for i, j, t in tiles: whole[(TILES[1] - 1 - j) * TILE[1]:(TILES[1] - j) * TILE[1], i * TILE[0]:(i + 1) * TILE[0]] = t
ndvi = (whole[..., 0] - whole[..., 1]) / (whole.sum(2) + 1)
mean = ndimage.uniform_filter(whole[..., 0], 5)
rough = np.sqrt(np.maximum(0, ndimage.uniform_filter(whole[..., 0] ** 2, 5) - mean ** 2))
fine = [np.arange(n * CELL // FINE) * FINE + o + FINE / 2 for n, o in ((cols, x0), (rows, z0))]
FX, FZ = np.meshgrid(*fine)
e, n = -FX * math.cos(AZ) + FZ * math.sin(AZ), FX * math.sin(AZ) + FZ * math.cos(AZ)
lon, lat = LON0 + e / (METRE * math.cos(math.radians(LAT0))), LAT0 + n / METRE
at = [(BOX[2] - lat) / (BOX[2] - BOX[0]) * whole.shape[0] - .5, (lon - BOX[1]) / (BOX[3] - BOX[1]) * whole.shape[1] - .5]
green2 = ndimage.median_filter((ndimage.map_coordinates(ndvi, at, order=1, cval=-1) > GREEN_FROM).astype(np.uint8), 3).astype(bool)
crown = green2 & (ndimage.map_coordinates(rough, at, order=1, cval=0) > ROUGH_FROM)
np.savez_compressed(CACHE / 'greenery.npz', x0=x0, z0=z0, cell=FINE, green=green2, crown=crown)
k = CELL // FINE
seen = green2.reshape(rows, k, cols, k).mean((1, 3))
paved = (share < .5) & (seen < .5)
print('green on the photo', round(float(green2.mean()), 2), 'crowns', round(float(crown.mean()), 2))
out = dict(cell=CELL, x0=x0, z0=z0, cols=int(cols), rows=int(rows), paved=base64.b64encode(np.packbits(paved, axis=None).tobytes()).decode())
path = Path('src/world/boston/portland/cityGround.json')
path.write_text(json.dumps(out, separators=(',', ':')) + '\n')
print(cols, rows, 'paved', round(float(paved.mean()), 2), path.stat().st_size, 'bytes', len(zlib.compress(path.read_bytes())))
