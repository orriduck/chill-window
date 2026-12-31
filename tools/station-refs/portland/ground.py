# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""The real ground and the estimated rail height of one line: USGS 3DEP, UTM 19N and NAVD88.

  uv run tools/station-refs/portland/ground.py north   # after line.py: Allston to Portland -> northGround.json
  uv run tools/station-refs/portland/ground.py coast   # after downeaster.py: Portland to Brunswick -> coastGround.json

No survey of the rails exists. The rail lies on the ground of the track: across a bridge it runs from abutment to
abutment, it is level at each stop, and no grade is steeper than 2 %.
"""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.windows import Window

ROOT = Path('src/world/boston/portland')
CLOUD = 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation'
STEP = 25
# `every`: rows between two rows of ground. `wide`: the land behind, every `wideStep` metres.
LEGS = {
    'north': dict(file='plan.json', rows='north', fine=None, every=2, wide=[450, 800, 1400, 2400, 3800], wideStep=200),
    'coast': dict(file='coast.json', rows='points', fine='ME_SouthCoastal_2020_A20', every=1, wide=[450, 800, 1400, 2400, 3800], wideStep=200),
}
name = sys.argv[1]
leg = LEGS[name]
data = json.loads((ROOT/leg['file']).read_text())
ids, lat, lon = np.array(data[leg['rows']]).T
east, north = Transformer.from_crs(4326, 26919, always_xy=True).transform(lon, lat)
chain = np.r_[0, np.cumsum(111195*np.hypot(np.diff(lat), np.diff(lon)*np.cos(np.radians((lat[1:]+lat[:-1])/2))))]
cache = Path('.cache/3dep')
cache.mkdir(parents=True, exist_ok=True)
quick = dict(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='25', GDAL_HTTP_MAX_RETRY='3')


def across(step, offsets):
    s = np.arange(0, chain[-1]+step, step)
    x, y = np.interp(s, chain, east), np.interp(s, chain, north)
    a = np.arctan2(np.gradient(y), np.gradient(x))
    return s, x[:, None]-offsets*np.sin(a[:, None]), y[:, None]+offsets*np.cos(a[:, None])


def pick(url, ex, ny, metric):
    """Heights of a cloud raster, one block at a time. NaN outside it."""
    out = np.full(ex.size, np.nan)
    with rasterio.Env(**quick), rasterio.open('/vsicurl/'+url) as ds:
        assert not metric or (ds.crs.to_epsg() == 26919 and ds.res == (1., 1.))
        rows, cols = map(np.asarray, rasterio.transform.rowcol(ds.transform, ex, ny))
        inside = (rows >= 0) & (cols >= 0) & (rows < ds.height) & (cols < ds.width)
        h, w = ds.block_shapes[0]
        blocks = np.stack([rows//h, cols//w], axis=1)
        for r, c in np.unique(blocks[inside], axis=0):
            ix = np.where(inside & (blocks == [r, c]).all(axis=1))[0]
            band = ds.read(1, window=Window(c*w, r*h, w, h), masked=True)
            out[ix] = band[rows[ix] % h, cols[ix] % w].filled(np.nan)
    return out


def ground(xx, yy, fine):
    ex, ny = xx.ravel(), yy.ravel()
    z = np.full(ex.size, np.nan)
    if fine:
        keys = np.stack([ex//10000, ny//10000+1], axis=1).astype(int)

        def tile(key):
            i, j = key
            at = np.where((keys == key).all(axis=1))[0]
            z[at] = pick(f'{CLOUD}/1m/Projects/{fine}/TIFF/USGS_1M_19_x{i}y{j}_{fine}.tif', ex[at], ny[at], True)
        with ThreadPoolExecutor(4) as pool:
            list(pool.map(tile, np.unique(keys, axis=0)))
    # The seamless 1/3 arc second model, also for the holes of the fine one.
    left = np.flatnonzero(~np.isfinite(z))
    wx, wy = Transformer.from_crs(26919, 4326, always_xy=True).transform(ex[left], ny[left])
    keys = np.stack([np.ceil(wy), np.ceil(-wx)], axis=1).astype(int)

    def degree(key):
        at = np.where((keys == key).all(axis=1))[0]
        square = 'n%02dw%03d' % tuple(key)
        z[left[at]] = pick(f'{CLOUD}/13/TIFF/current/{square}/USGS_13_{square}.tif', wx[at], wy[at], False)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(degree, np.unique(keys, axis=0)))
    return z.reshape(xx.shape)


def cached(key, xx, yy, fine):
    file = cache/f'{name}-{key}.npz'
    if file.exists():
        old = np.load(file)
        if np.array_equal(old['x'], xx) and np.array_equal(old['y'], yy):
            return old['z']
    z = ground(xx, yy, fine)
    np.savez(file, x=xx, y=yy, z=z)
    return z


offsets = np.array([-250, -145, -80, -38, -16, -7, 0, 7, 16, 38, 80, 145, 250])
s, xx, yy = across(STEP, offsets)
grid = cached('near', xx, yy, leg['fine'])
# The model shows the bed under a bridge.
keep = np.isfinite(grid[:, 6])
for k, span in enumerate(data['spans']):
    if span[-1]:
        end = data['spans'][k+1][1] if k+1 < len(data['spans']) else chain[-1]
        keep &= (s < span[1]-18) | (s > end+18)
rail = np.convolve(np.pad(np.interp(s, s[keep], grid[keep, 6]), 4, mode='edge'), np.ones(9)/9, mode='valid')
sites = [x for x in json.loads((ROOT/'sites.json').read_text()) if x.get('pack') and x['leg'] == 'north' and bool(x.get('coast')) == (name == 'coast')]
for site in sites:
    at = chain[np.argmin(np.hypot(lat-site['trackLat'], (lon-site['trackLon'])*np.cos(np.radians(site['trackLat']))))]
    rail += np.clip((330-abs(s-at))/180, 0, 1)*(np.interp(at, s, rail)-rail)
for _ in range(3):
    for r in (rail, rail[::-1]):
        for i in range(1, len(r)):
            r[i] = min(r[i], r[i-1]+STEP*.02)
# Open building pits on the day of the survey: metres after the start, first and last offset of the pit. The street is level there today.
PITS = {'north': [(2925, 3075, -80, -7)]}
for a, b, left, right in PITS.get(name, []):
    row, col = (s >= a) & (s <= b), (offsets >= left) & (offsets <= right)
    lo, hi = np.flatnonzero(col)[0]-1, np.flatnonzero(col)[-1]+1
    f = (offsets[col]-offsets[lo])/(offsets[hi]-offsets[lo])
    grid[np.ix_(row, col)] = grid[row, lo][:, None]*(1-f)+grid[row, hi][:, None]*f
dm = lambda z: np.rint(z*10).astype(int).tolist()
out = dict(step=STEP, every=leg['every'], offsets=offsets.tolist(), rail=dm(rail), ground=dm(grid[::leg['every']]))
if leg['wide']:
    far = np.array([-v for v in leg['wide'][::-1]]+leg['wide'])
    wide = cached('wide', *across(leg['wideStep'], far)[1:], None)
    # The model has no ground under the sea.
    out |= dict(wideStep=leg['wideStep'], wideOffsets=far.tolist(), wide=dm(np.nan_to_num(wide)))
assert np.isfinite(rail).all() and np.isfinite(grid).all()
(ROOT/f'{name}Ground.json').write_text(json.dumps(out, separators=(',', ':'))+'\n')
print(f'{name}: {s[-1]/1000:.1f} km, rail {rail.min():.1f} to {rail.max():.1f} m, steepest {np.abs(np.diff(rail)).max()/STEP*100:.2f} %')
print('least room under a bridge and in a cut:', round(float((rail-grid[:, 6]).min()), 1), round(float((rail-grid[:, 6]).max()), 1))
