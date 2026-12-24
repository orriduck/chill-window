# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""USGS 3DEP 1 m ground, UTM 19N and NAVD88. Run after downeaster.py."""
import json
import math
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.windows import Window

ROOT = Path('src/world/boston/portland')
data = json.loads((ROOT/'coast.json').read_text())
ids, lat, lon = np.array(data['points']).T
east, north = Transformer.from_crs(4326, 26919, always_xy=True).transform(lon, lat)
chain = np.r_[0, np.cumsum(111195*np.hypot(np.diff(lat), np.diff(lon)*np.cos(np.radians((lat[1:]+lat[:-1])/2))))]
s = np.arange(0, chain[-1]+25, 25)
x, y = np.interp(s, chain, east), np.interp(s, chain, north)
a = np.arctan2(np.gradient(y), np.gradient(x))
offsets = np.array([-250,-145,-80,-38,-16,-7,0,7,16,38,80,145,250])
xx, yy = x[:,None]-offsets*np.sin(a[:,None]), y[:,None]+offsets*np.cos(a[:,None])
keys = np.stack([xx.ravel()//10000, yy.ravel()//10000+1], axis=1).astype(int)
z = np.full(xx.size, np.nan)
cache = Path('.cache/coast-3dep')
cache.mkdir(exist_ok=True)


def read(key):
    i,j = key
    pick = np.where((keys==key).all(axis=1))[0]
    project = 'ME_SouthCoastal_2020_A20'
    url = f'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/{project}/TIFF/USGS_1M_19_x{i}y{j}_{project}.tif'
    where = cache/f'{i}-{j}.npz'
    ex, ny = xx.ravel()[pick], yy.ravel()[pick]
    if where.exists():
        saved = np.load(where)
        if np.array_equal(ex, saved['x']) and np.array_equal(ny, saved['y']):
            z[pick] = saved['z']
            return
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='25', GDAL_HTTP_MAX_RETRY='2'):
        with rasterio.open('/vsicurl/'+url) as ds:
            assert ds.crs.to_epsg()==26919 and ds.res==(1.,1.)
            rows, cols = rasterio.transform.rowcol(ds.transform,ex,ny)
            h,w = ds.block_shapes[0]
            blocks = np.stack([rows//h,cols//w],axis=1)
            for r,c in np.unique(blocks,axis=0):
                ix = np.where((blocks==[r,c]).all(axis=1))[0]
                band = ds.read(1,window=Window(c*w,r*h,w,h),masked=True)
                z[pick[ix]] = band[rows[ix]%h,cols[ix]%w].filled(np.nan)
    np.savez(where,x=ex,y=ny,z=z[pick])
    print(url,len(pick), np.isnan(z[pick]).sum(),flush=True)


with ThreadPoolExecutor(4) as pool:
    list(pool.map(read, np.unique(keys,axis=0)))
# Fill only the voids in project coverage from the coarser seamless USGS ground model.
missing = np.flatnonzero(~np.isfinite(z))
if missing.size:
    wx, wy = Transformer.from_crs(26919,4326,always_xy=True).transform(xx.ravel()[missing],yy.ravel()[missing])
    print('1/3 arc second infill', len(missing), np.min(wx),np.max(wx))
    for tile in ['n44w071','n44w070']:
        take = wx < -70 if tile=='n44w071' else wx >= -70
        if not take.any():
            continue
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='25'):
            with rasterio.open(f'/vsicurl/https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/{tile}/USGS_13_{tile}.tif') as ds:
                z[missing[take]] = [v[0] for v in ds.sample(zip(wx[take],wy[take]),masked=True)]
grid = z.reshape(xx.shape)
# Interpolate abutment to abutment across water. The DEM samples the bed under a bridge.
keep = np.isfinite(grid[:,6])
for k, (_,start,_,bridge) in enumerate(data['spans']):
    if bridge:
        keep &= (s<start-18)|(s>data['spans'][k+1][1]+18)
ground = np.interp(s, s[keep], grid[keep,6])
rail = np.convolve(np.pad(ground,4,mode='edge'),np.ones(9)/9,mode='valid')
for node in [2446574840,2702928772]:
    at=chain[np.where(ids==node)[0][0]]
    mix=np.clip((330-abs(s-at))/180,0,1)
    rail+=mix*(np.interp(at,s,rail)-rail)
    print(node,at,np.interp(at,s,rail))
for k in range(3):
    for r in (rail,rail[::-1]):
        for i in range(1,len(r)):
            r[i]=min(r[i],r[i-1]+.5)
assert np.isfinite(rail).all() and np.isfinite(grid).all()
(ROOT/'coastGround.json').write_text(json.dumps(dict(step=25,offsets=offsets.tolist(),rail=np.rint(rail*10).astype(int).tolist(),ground=np.rint(grid*10).astype(int).tolist()),separators=(',',':'))+'\n')
