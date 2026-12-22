# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2", "pyshp==3.2.0", "shapely==2.2.0"]
# ///
"""Bake Boston South in the aligned station frame. See README.md for sources and coverage."""
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import zipfile

import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.features import rasterize
from rasterio.io import MemoryFile
import shapefile
import shapely
from shapely.geometry import shape, box

from harbour import harbour, water_levels

ROOT = Path(__file__).resolve().parents[3]
CACHE = ROOT / '.cache/boston118'
RAW = CACHE / 'raw'
MASS = 'https://s3.us-east-1.amazonaws.com/download.massgis.digital.mass.gov/'
RASTERS = MASS + 'lidar/2021_LIDAR/be_rasters/'
LAYERS = MASS + 'shapefiles/state/'
SCALE = np.deg2rad(1) * 6371008.8


def fetch(file, url, digest):
    if not file.exists():
        if sys.argv[1:] == ['check']:
            raise FileNotFoundError(file)
        file.parent.mkdir(parents=True, exist_ok=True)
        tmp = file.with_suffix('.download')
        subprocess.run(['curl', '-fsSL', '--retry', '2', '--max-time', '180', url, '-o', tmp], check=True)
        if hashlib.sha256(tmp.read_bytes()).hexdigest() != digest:
            raise ValueError(f'Download changed for {file}')
        tmp.replace(file)
    elif hashlib.sha256(file.read_bytes()).hexdigest() != digest:
        raise ValueError(f'Cache checksum mismatch for {file}')
    return file


class Station:
    def __init__(self):
        self.id = 'boston-south'
        code = """
          import {alignDistrict} from './tools/station-refs/lib/districts.mjs'
          import {readFileSync} from 'node:fs'
          const id = process.argv[1]
          const card = JSON.parse(readFileSync('docs/landscape/stations/osm/' + id + '.json'))
          alignDistrict(card)
          const kit = JSON.parse(readFileSync('public/stations/' + id + '.json'))
          if (kit.travelBearingDeg !== card.frame.travelBearingDeg) throw Error('Kit bearing changed')
          console.log(JSON.stringify(card.frame))
        """
        self.frame = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', code, self.id], cwd=ROOT))
        self.lat, self.lon = self.frame['origin']
        self.kx = SCALE * np.cos(np.deg2rad(self.lat))
        self.project = Transformer.from_crs(4326, 6348, always_xy=True)
        self.inland, self.ocean = water_masks()

    def xy(self, along, left):
        b = np.deg2rad(self.frame['travelBearingDeg'])
        east = along * np.sin(b) - left * np.cos(b)
        north = along * np.cos(b) + left * np.sin(b)
        return self.project.transform(self.lon + east / self.kx, self.lat + north / SCALE)


# The 2021 hydro-flattened harbour plateau. This is a rendering support
# level, never a depth measurement or an estimate of the tide.
SEA = np.float32(-1.6269)
SIDE = 1500
CELL = 75
HALF = 154


def water_masks():
    coast = fetch(CACHE / 'coast.zip', LAYERS + 'Lidar_2013-2021_Raster_Mask.zip',
                  'cc83e04c4f2d635501d9d84b3b3832c8c2887136011a9428030573634809c564')
    bounds = (318000, 4678000, 343000, 4703000)
    with shapefile.Reader(str(coast) + '/LIDAR_RASTER_MASK_POLY.shp') as src:
        polygons = [shapely.clip_by_rect(shape(r.shape.__geo_interface__), *bounds)
                    for r in src.iterShapeRecords(bbox=bounds) if r.record['OCEAN'] == 1]
    ocean = shapely.union_all(polygons)
    if ocean.is_empty or not ocean.is_valid:
        raise ValueError('Invalid ocean mask')
    shapely.prepare(ocean)

    # HYDRO25K code 8 is too coarse for wharves and islands. Use it only
    # for an independent comparison, never to override the lidar shoreline.
    hydro = fetch(CACHE / 'water.zip', LAYERS + 'hydro25k.zip',
                  'f99aeddb9c27a774bb020b2ba4288df8929e434d066663cb22d0d3e615e86ca6')
    project = Transformer.from_crs(26986, 6348, always_xy=True).transform
    bounds = (224000, 887000, 249000, 913000)
    inland = []
    with shapefile.Reader(str(hydro) + '/HYDRO25K_POLY.shp') as src:
        for r in src.iterShapeRecords(bbox=bounds):
            if r.record['POLY_CODE'] in (1, 6):
                geom = shapely.clip_by_rect(shape(r.shape.__geo_interface__), *bounds)
                inland.append(shapely.transform(geom, project, interleaved=False))
    return shapely.STRtree(inland), ocean


def tile(key, record):
    digest, name = record
    path = fetch(RAW / name, RASTERS + name, digest)
    x, y = key
    with zipfile.ZipFile(path) as archive, MemoryFile(archive.read(path.stem + '.tif')) as mem, mem.open() as src:
        if (src.shape != (3000, 3000) or src.transform != rasterio.Affine(.5, 0, x, 0, -.5, y)
                or src.count != 1 or src.dtypes != ('float32',) or src.nodata != -999999
                or src.crs.to_epsg() != 6348):
            raise ValueError(f'Unexpected MassGIS grid {path}')
        return src.read(1, masked=True).filled(np.nan), src.transform


def records():
    rows = Path(__file__).with_name('boston-south.tiles').read_text().splitlines()
    indexed = {(int(x), int(y)): (digest, name) for x, y, digest, name in map(str.split, rows)}
    if len(indexed) != 209 or len(rows) != len(indexed):
        raise ValueError('Missing or duplicate 2021 raster')
    return indexed


def sample(station, a, l, chip):
    radius = np.hypot(a, l)
    x, y = station.xy(a, l)
    ocean = shapely.contains_xy(station.ocean, x, y)
    indexed = records()
    keys = sorted({(int(u * SIDE), int((v + 1) * SIDE))
                   for dx in (-40, 40) for dy in (-40, 40)
                   for u, v in zip((x + dx) // SIDE, (y + dy) // SIDE)})
    if not chip and (len(keys) != 224 or not indexed.keys() <= set(keys)):
        raise ValueError('Station footprint changed. Review the MassGIS index.')

    # Per 10 m block, keep a mean only if *every* native pixel is dry and
    # finite. A cross-shore footprint falls back to its own native pixel.
    x0, y0 = np.min(keys, axis=0)
    x1, y1 = np.max(keys, axis=0)
    blocks = np.full(((y1 - y0 + SIDE) // 10, (x1 - x0 + SIDE) // 10), np.nan)
    native = np.full_like(x, np.nan)
    missing = np.zeros_like(ocean)
    inland = np.zeros_like(ocean)
    for key in keys:
        u, v = key
        hits = (x >= u) & (x < u + SIDE) & (y >= v - SIDE) & (y < v)
        if key not in indexed:
            missing[hits] = True
            continue
        z, transform = tile(key, indexed[key])
        rc = ((v - y[hits]) * 2).astype(int), ((x[hits] - u) * 2).astype(int)
        native[hits] = z[rc]
        region = box(u, v - SIDE, u + SIDE, v)
        nearby = station.inland.query(region, predicate='intersects')
        if len(nearby):
            wet = rasterize(station.inland.geometries[nearby], out_shape=z.shape,
                            transform=transform, dtype='uint8').astype(bool)
            inland[hits] = wet[rc]
            z[wet] = np.nan
        if station.ocean.intersects(region):
            sea = shapely.clip_by_rect(station.ocean, *region.bounds)
            wet = rasterize([sea], out_shape=z.shape, transform=transform, dtype='uint8').astype(bool)
            z[wet] = np.nan
        j, i = (v - y0) // 10, (u - x0) // 10
        blocks[j:j+150, i:i+150] = z[::-1].reshape(150, 20, 150, 20).mean((1, 3), dtype=np.float64)

    void = ~np.isfinite(native)
    if (void & ~ocean).any():
        raise ValueError(f'Unresolved non-ocean nodes: {list(zip(a[void & ~ocean], l[void & ~ocean]))[:10]}')
    if np.median(native[ocean & ~void]) != SEA:
        raise ValueError('Review the hydro-flattened harbour elevation')

    def average(half):
        px, py = (x - x0) / 10 - .5, (y - y0 + SIDE) / 10 - .5
        i, j = np.floor(px).astype(int), np.floor(py).astype(int)
        result = np.zeros_like(x)
        for dy in range(-half, half + 1):
            for dx in range(-half, half + 1):
                row, col = j + dy, i + dx
                lo = (1 - (px - i)) * blocks[row, col] + (px - i) * blocks[row, col + 1]
                hi = (1 - (px - i)) * blocks[row + 1, col] + (px - i) * blocks[row + 1, col + 1]
                result += (1 - (py - j)) * lo + (py - j) * hi
        return result / (2 * half + 1)**2

    w = np.clip((radius - 2000) / 3000, 0, 1)
    near, far = average(1), average(3)
    filtered = np.where(w == 0, near, np.where(w == 1, far, near * (1 - w) + far * w))
    dry = ~(ocean | inland)
    use = dry & np.isfinite(filtered)
    h = np.where(use, filtered, native)
    h[ocean] = water_levels(a, l, native, ocean, SEA)
    for r0, r1 in [(-1, 5000), (5000, 10000), (10000, 11500), (11500, 11700)]:
        band = (radius > r0) & (radius <= r1)
        if band.any():
            print(r1, 'total, dry, filtered, inland, ocean, unavailable, raster void',
                  *[int((band & mask).sum()) for mask in (band, dry, use, inland & ~ocean, ocean, missing, void & ~missing)])
    return h, ocean


def bake(mode):
    chip = mode == 'chip'
    station = Station()
    axis = np.arange(-HALF, HALF + 1) * CELL
    a, l = np.meshgrid(axis, axis, indexing='ij')
    valid = np.hypot(a, l) <= 11500 + CELL * np.sqrt(2)
    if chip:
        valid = ((abs(a + 750) <= 450) & (abs(l + 6450) <= 450)) | ((a == 0) & (l == 0))
    heights, ocean = sample(station, a[valid], l[valid], chip)
    base = heights[(a[valid] == 0) & (l[valid] == 0)].item()
    dm = np.rint((heights - base) * 10)
    if not np.isfinite(dm).all() or dm.min() < -32768 or dm.max() > 32767:
        raise ValueError('Missing or unrepresentable elevation')
    grid = np.zeros(a.shape, dtype='<i2')
    grid[valid] = dm
    print('base, min, max', base, heights.min(), heights.max())
    if chip:
        if ocean.sum() != 103 or grid[144, 66:69].tolist() != [-55, 53, 227]:
            raise ValueError('Expected harbour and island relief')
        return
    data = dict(v=1, id=station.id, source='MassGIS 2021 0.5 m UTM 19N NAD83(2011) / NAVD88 GEOID18',
                attribution='MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts EOTSS',
                origin=station.frame['origin'], travelBearingDeg=station.frame['travelBearingDeg'],
                baseM=round(base, 1), cellM=CELL, n=len(axis), h=base64.b64encode(grid).decode())
    data['harbour'] = harbour(station, a[valid][ocean], l[valid][ocean], dm[ocean])
    path = ROOT / f'public/stations/{station.id}.terrain.json'
    payload = json.dumps(data, separators=(',', ':'))
    if mode == 'check':
        if path.read_text() != payload:
            raise ValueError('Shipped Boston grid differs from source bake')
    else:
        path.write_text(payload)


if __name__ == '__main__':
    if sys.argv[1:] not in (['chip'], ['bake'], ['check']):
        raise SystemExit('Choose chip, bake or check')
    bake(sys.argv[1])
