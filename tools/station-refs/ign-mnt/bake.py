# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2", "shapely==2.2.0"]
# ///
"""uv run tools/station-refs/ign-mnt/bake.py

© IGN LiDAR HD MNT 2025-06-06 and BD TOPO hydrography 2026-12-22,
Licence Ouverte 2.0. Use the exact 50 cm IGN69 WMS requests from the
IGNF_LIDAR-HD_METADONNEE:metadata WFS url_mnt field. See REFERENCES.md.
"""
import base64
import hashlib
import json
import os
from pathlib import Path
import subprocess

import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.features import rasterize
import shapely
from shapely.geometry import box, shape

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CACHE = Path(os.environ.get('CHILL_REFS_CACHE_DIR', Path.home() / '.cache/chill-window/station-refs')) / 'ign-mnt'
ID = 'paris-gare-de-lyon'
WATER_URL = ('https://data.geopf.fr/wfs/ows?service=WFS&version=2.0.0&request=GetFeature'
             '&typeNames=BDTOPO_V3:surface_hydrographique&srsName=EPSG:2154'
             '&bbox=641000,6848000,667000,6874000,EPSG:2154&outputFormat=application/json&count=5000')
WATER_HASH = '3fe0bbb8d534afa078be9982b30f899559c9dcc89ccdac3b1216fb08e38ea4b7'


def cached(name, url):
    file = CACHE / name
    if not file.exists():
        tmp = file.with_suffix('.part')
        subprocess.run(['curl', '-fsSL', '--retry', '2', '--max-time', '90', url, '-o', tmp], check=True)
        tmp.replace(file)
    return file


def hydrography():
    data = json.loads(cached('water.json', WATER_URL).read_text())
    surface = [f for f in data['features'] if f['properties']['position_par_rapport_au_sol'] == '0']
    # Ignore response timestamps and record ordering. Include intermittent water.
    rings = sorted((f['properties']['cleabs'], f['properties']['nature'], f['geometry']['coordinates']) for f in surface)
    digest = hashlib.sha256(json.dumps(rings, separators=(',', ':')).encode()).hexdigest()
    if data['numberMatched'] != len(data['features']) or digest != WATER_HASH:
        raise ValueError('BD TOPO water geometry changed. Review the shoreline before rebaking.')
    water = shapely.STRtree([shape(f['geometry']) for f in surface])
    rivers = [shape(f['geometry']) for f in surface if f['properties']['nature'] == 'Ecoulement naturel']
    return water, rivers


def read_tile(u, v, digest, water):
    name = f'LHD_FXX_{u:04}_{v:04}_MNT_O_0M50_LAMB93_IGN69.tif'
    # Kilometre coordinates name the NW *node*, not the GeoTIFF corner.
    west, north = u * 1000 - .25, v * 1000 + .25
    url = ('https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&EXCEPTIONS=text/xml&REQUEST=GetMap'
           '&LAYERS=IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93&FORMAT=image/geotiff'
           f'&STYLES=&CRS=EPSG:2154&BBOX={west},{north-1000},{west+1000},{north}'
           f'&WIDTH=2000&HEIGHT=2000&FILENAME={name}')
    file = cached(name, url)
    if hashlib.sha256(file.read_bytes()).hexdigest() != digest:
        raise ValueError(f'Unexpected IGN payload for {name}')
    with rasterio.open(file) as src:
        # WMS labels its projection EPSG:2154 but supplies an unnamed datum.
        if (not src.crs.to_wkt().startswith('PROJCS["EPSG:2154"') or src.shape != (2000, 2000)
                or src.transform != rasterio.Affine(.5, 0, west, 0, -.5, north)
                or src.dtypes != ('float32',) or src.nodata != -9999):
            raise ValueError(f'Unexpected IGN registration for {name}')
        z = src.read(1, masked=True).filled(np.nan)
        nearby = water.query(box(*src.bounds), predicate='intersects')
        wet = np.zeros(src.shape, dtype='uint8')
        if len(nearby):
            rasterize(water.geometries[nearby], out=wet, transform=src.transform)
    if not np.isfinite(z).all():
        raise ValueError(f'Missing MNT nodes in {name}')

    def blocks(values):
        return values[::-1].reshape(100, 20, 100, 20).sum(axis=(1, 3), dtype=np.float64)

    # Retain disjoint sums and weights. No water return contributes to a bank.
    return np.stack([blocks(z * (1 - wet)), blocks(z * wet), blocks(wet)])


def coordinates():
    script = """
      import { alignDistrict } from './tools/station-refs/lib/districts.mjs'
      import { readFileSync } from 'node:fs'
      const card = JSON.parse(readFileSync('docs/landscape/stations/osm/' + process.argv[1] + '.json'))
      alignDistrict(card)
      console.log(JSON.stringify(card.frame))
    """
    frame = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', script, ID], cwd=ROOT))
    lat, lon = frame['origin']
    b = np.deg2rad(frame['travelBearingDeg'])
    axis = np.arange(-154, 155) * 75
    a, l = np.meshgrid(axis, axis, indexing='ij')
    r = np.hypot(a, l)
    valid = r <= 11500 + np.sqrt(2) * 75
    a, l = a[valid], l[valid]
    east = a * np.sin(b) - l * np.cos(b)
    north = a * np.cos(b) + l * np.sin(b)
    scale = np.deg2rad(1) * 6371008.8
    x, y = Transformer.from_crs(4326, 2154, always_xy=True).transform(
        lon + east / (scale * np.cos(np.deg2rad(lat))), lat + north / scale)
    return frame, valid, r[valid], x, y


def footprint(x, y):
    # Asymmetric 10 m block centres follow IGN's quarter-metre offset.
    i, j = np.floor((x - 4.75) / 10).astype(int), np.floor((y - 5.25) / 10).astype(int)
    keys = {(u, v + 1) for dx in (-3, 4) for dy in (-3, 4)
            for u, v in zip((i + dx) // 100, (j + dy) // 100)}
    return i, j, keys


def bake():
    CACHE.mkdir(parents=True, exist_ok=True)
    frame, valid, radius, x, y = coordinates()
    water, rivers = hydrography()
    points = shapely.points(x, y)
    wet = np.zeros(len(x), dtype=bool)
    wet[water.query(points, predicate='intersects')[0]] = True
    i, j, keys = footprint(x, y)
    records = [line.split() for line in (HERE / f'{ID}.tiles').read_text().splitlines()]
    if keys != {(int(u), int(v)) for u, v, _ in records}:
        raise ValueError('Review changed Paris frame or source footprint')
    x0, y0 = min(u for u, v in keys), min(v for u, v in keys) - 1
    width, height = max(u for u, v in keys) + 1 - x0, max(v for u, v in keys) - y0
    mosaic = np.full((3, height * 100, width * 100), np.nan)
    for u, v, digest in records:
        row, col = (int(v) - 1 - y0) * 100, (int(u) - x0) * 100
        mosaic[:, row:row+100, col:col+100] = read_tile(int(u), int(v), digest, water)

    fx, fy = (x - 4.75) / 10 - i, (y - 5.25) / 10 - j

    def average(half):
        sums = np.zeros((3, len(x)))
        for dy in range(-half, half + 1):
            for dx in range(-half, half + 1):
                row, col = j - y0 * 100 + dy, i - x0 * 100 + dx
                lo = (1 - fx) * mosaic[:, row, col] + fx * mosaic[:, row, col+1]
                hi = (1 - fx) * mosaic[:, row+1, col] + fx * mosaic[:, row+1, col+1]
                sums += (1 - fy) * lo + fy * hi
        dry_sum, wet_sum, wet_count = sums
        count = np.where(wet, wet_count, 400 * (2 * half + 1)**2 - wet_count)
        if not np.isfinite(sums).all() or np.any(count < 1):
            raise ValueError('Unresolved shoreline or missing filter support')
        return np.where(wet, wet_sum, dry_sum) / count

    w = np.clip((radius - 2000) / 3000, 0, 1)
    z = average(1) * (1 - w) + average(3) * w
    # At the Périphérique crossing the MNT rises to 36.5 m over a ~27 m reach.
    # Isolate river levels from crossings and quay edges. Take the local median
    # of wholly wet 10 m blocks on this same mapped reach within two grid steps.
    # Use only the available halo. Narrow reaches retain the wet-only estimate.
    for river in sorted(rivers, key=lambda g: g.area):
        shapely.prepare(river)
        for k in np.flatnonzero(shapely.contains(river, points)):
            cols = np.arange(i[k] - 15, i[k] + 16)
            rows = np.arange(j[k] - 15, j[k] + 16)
            xx, yy = np.meshgrid(cols * 10 + 4.75, rows * 10 + 5.25)
            nearby = (xx - x[k])**2 + (yy - y[k])**2 <= 150**2
            rr, cc = np.where(nearby & shapely.contains_xy(river, xx, yy))
            data = mosaic[:, rows[rr] - y0 * 100, cols[cc] - x0 * 100]
            levels = data[1, data[2] == 400] / 400
            if len(levels):
                z[k] = np.median(levels)
    base = z[radius == 0].item()
    dm = np.rint((z - base) * 10)
    if not np.isfinite(dm).all() or dm.min() < -32768 or dm.max() > 32767:
        raise ValueError('Missing or unrepresentable elevation')
    grid = np.zeros(valid.shape, dtype='<i2')
    grid[valid] = dm
    data = dict(v=1, id=ID, source='IGN LiDAR HD MNT 0.5 m Lambert-93 / NGF-IGN69',
                attribution='© IGN, MNT 2025-06-06, BD TOPO retrieved 2026-12-22, Licence Ouverte 2.0',
                origin=frame['origin'], travelBearingDeg=frame['travelBearingDeg'],
                baseM=round(base, 1), cellM=75, n=len(grid), h=base64.b64encode(grid).decode())
    (ROOT / f'public/stations/{ID}.terrain.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    print(ID, len(keys), 'tiles, base', base, 'range', z.min(), z.max())
    for lo, hi in [(-1, 5000), (5000, 10000), (10000, 11500), (11500, np.inf)]:
        mask = (radius > lo) & (radius <= hi)
        print(hi, mask.sum(), 'nodes including', (wet & mask).sum(), 'water')


if __name__ == '__main__':
    bake()
