# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "scipy", "shapely", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""The land beside the west arm between Back Bay and Allston, measured from its own rail -> westLand.json.

  uv run tools/station-refs/portland/westLand.py <axis.json> <west.geojsonl>   # westLand.mjs writes the first and runs this

USGS 3DEP, 1 m. The rail of this arm is level in the game, so every height counts from the real rail beside it. `cut`: the
edge of the open cut on each side of the line, [metres from the rail, foot, top]. The columns of the terrain mesh meet there.
"""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Transformer
from rasterio.windows import from_bounds
from scipy import ndimage
import shapely as sh
from shapely.geometry import shape

ROOT = Path('src/world/boston/portland')
CLOUD = 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/MA_CentralEastern_2021_B21/TIFF/USGS_1M_19_x%dy%d_MA_CentralEastern_2021_B21.tif'
START, END, STEP = 1994, 6002, 6  # the rows of the terrain mesh: every 6 m of the line, in metres from Boston South
OFFSETS = [-220, -180, -145, -124, -106, -91, -78, -67, -57, -48, -40, -33, -27, -22, -18, -11.5, -7.5, -4.0, 0,
           4.0, 7.5, 11.5, 18, 22, 27, 33, 40, 48, 57, 67, 78, 91, 106, 124, 145, 180, 220]
COVERS = [(1867, 2843)]      # sites.json, Back Bay: the rail runs under the streets
BED = (-5.4, 9.6)            # both tracks with their ballast
FLOOR_M = -.22               # the cut floor under the slabs of the Pike (west.py)
ROOF_M = 6.0                 # the box of the covered line and the earth over it
WALL_M, WALL_RUN_M = 1.5, 3  # land that rises this much within this run is held by a wall
BESIDE_M, HIGH_M = 4.5, 4    # from the edge of the roadway or the bed
FIRST = {-1: 6.0, 1: 7.4}    # no wall nearer to the rail
LAST = {-1: 76, 1: 44}

axis = np.array(json.loads(Path(sys.argv[1]).read_text()))
d, lat, lon = axis[:, 0], axis[:, 1], axis[:, 2]
to_utm = Transformer.from_crs(4326, 26919, always_xy=True)
x, y = to_utm.transform(lon, lat)

cache = Path('.cache/west/dem.npz')
if not cache.exists():
    x0, x1, y0, y1 = int(x.min()) - 400, int(x.max()) + 400, int(y.min()) - 400, int(y.max()) + 400
    out = np.full((y1 - y0, x1 - x0), np.nan, 'f4')

    def tile(key):
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR'), rasterio.open('/vsicurl/' + CLOUD % key) as ds:
            b = ds.bounds
            l, r, lo, hi = max(x0, b.left), min(x1, b.right), max(y0, b.bottom), min(y1, b.top)
            if l >= r or lo >= hi: return
            a = ds.read(1, window=from_bounds(l, lo, r, hi, ds.transform), masked=True).filled(np.nan)
            i, j = round(y1 - hi), round(l - x0)
            part = out[i:i + a.shape[0], j:j + a.shape[1]]
            part[:] = np.where(np.isfinite(a[:part.shape[0], :part.shape[1]]), a[:part.shape[0], :part.shape[1]], part)
    with ThreadPoolExecutor(4) as pool: list(pool.map(tile, {(int(u // 10000), int(v // 10000) + 1) for u in (x0, x1) for v in (y0, y1)}))
    cache.parent.mkdir(parents=True, exist_ok=True)
    np.savez(cache, z=out, x0=x0, y1=y1)
dem = np.load(cache)
Z, X0, Y1 = dem['z'], float(dem['x0']), float(dem['y1'])
Z = np.where(np.isfinite(Z), Z, 0)

s = np.arange(START, END + 1, STEP, dtype=float)
turn = np.unwrap(np.arctan2(np.gradient(y), np.gradient(x)))


def place(at, off):
    a = np.interp(at, d, turn)
    return np.interp(at, d, x) - off * np.sin(a), np.interp(at, d, y) + off * np.cos(a)


def height(at, off):
    u, v = np.broadcast_arrays(*place(at, off))
    return ndimage.map_coordinates(Z, [Y1 - np.atleast_1d(v) - .5, np.atleast_1d(u) - X0 - .5], order=1, mode='nearest').reshape(np.shape(v))


covered = np.zeros(len(s), bool)
for a, b in COVERS: covered |= (s > a) & (s < b)
bed = np.median([height(s, o) for o in (-3., -1.5, 0., 1.5)], axis=0)
bed = np.interp(s, s[~covered], bed[~covered]) if (~covered).any() else bed
bed = np.where(s < COVERS[0][1] + 60, bed[~covered][10], bed)
rail = ndimage.gaussian_filter1d(ndimage.median_filter(bed, 25, mode='nearest'), 10, mode='nearest') + .22

lanes = []
for line in Path(sys.argv[2]).open():
    way = json.loads(line.lstrip('\x1e'))
    tags = way['properties']
    if tags.get('highway') == 'motorway' and tags.get('ref') == 'I 90' and way['geometry']['type'] == 'LineString':
        lanes.append(sh.transform(shape(way['geometry']), lambda p: np.array(to_utm.transform(p[:, 0], p[:, 1])).T).buffer((3.55 * int(tags.get('lanes', 3)) + .8) / 2 + .6))
pike = sh.union_all(lanes)
sh.prepare(pike)

fine = np.arange(-90, 61, 1.)
S, O = np.meshgrid(s, fine, indexing='ij')
land = height(S, O) - rail[:, None]
road = sh.contains_xy(pike, *place(S, O)) & ~covered[:, None]
floor = road | ((O > BED[0]) & (O < BED[1]) & ~covered[:, None])

cut = {-1: [], 1: []}
# Outer edge of the roadway and the bed on each side. No house stands inside it.
clear = {k: [round(float((k * O[i][floor[i] & (k * O[i] > 0)]).max(initial=0)) + 1, 1) if not covered[i] else 0 for i in range(len(s))] for k in (-1, 1)}
for side in (-1, 1):
    off = fine if side > 0 else fine[::-1]
    col = land if side > 0 else land[:, ::-1]
    flat = floor if side > 0 else floor[:, ::-1]
    dist = side * off
    edge = np.full(len(s), np.nan)
    for i in range(len(s)):
        if covered[i]: continue
        near = np.flatnonzero((dist >= FIRST[side]) & (dist <= LAST[side]))
        for j in near:
            if flat[i, j:j + 2].any() or j + WALL_RUN_M >= len(dist): continue
            low, high = col[i, j - 1], col[i, j + WALL_RUN_M - 1]
            if high - low > WALL_M and high > .9:
                steps = np.diff(col[i, j - 1:j + WALL_RUN_M])
                edge[i] = dist[j - 1 + int(steps.argmax())] + .5
                break
    # One wall at a time: a lone row is noise, a hole of a few rows is a gap in the survey.
    held = np.isfinite(edge)
    held = ndimage.binary_closing(held, np.ones(5)) | held
    held = ndimage.binary_opening(held, np.ones(5)) & ~covered
    edge = np.interp(s, s[np.isfinite(edge)], edge[np.isfinite(edge)])
    edge = ndimage.median_filter(edge, 5, mode='nearest')
    outer = np.array([dist[flat[i]].max(initial=0) for i in range(len(s))])
    rise = np.array([np.median([height(s[i], side * (edge[i] + o)) - height(s[i], side * (edge[i] - o)) for o in (1.5, 2.5)]) for i in range(len(s))])
    # A wall stands beside the roadway, or it is high and straight. A step that wanders off is a bank.
    straight = ndimage.maximum_filter(edge, 5) - ndimage.minimum_filter(edge, 5) <= 2.5
    held &= (edge <= outer + BESIDE_M) | ((rise > HIGH_M) & straight)
    held = ndimage.binary_opening(ndimage.binary_closing(held, np.ones(3)) & np.isfinite(edge) & ~covered, np.ones(5))
    smooth, weight = (ndimage.gaussian_filter1d(np.where(held, v, 0.), 1.5) for v in (edge, 1.))
    edge = np.where(held, smooth / np.maximum(weight, 1e-6), np.nan)
    for i in range(len(s)):
        if not np.isfinite(edge[i]): cut[side].append(0); continue
        foot = np.median([height(s[i], side * (edge[i] - o)) for o in (1.5, 2.5)]) - rail[i]
        top = np.median([height(s[i], side * (edge[i] + o)) for o in (1.5, 2.5, 3.5)]) - rail[i]
        inner = np.flatnonzero(flat[i])
        reach = dist[inner].max() if len(inner) else 0
        if top - foot < 1.2: cut[side].append(0); continue
        cut[side].append([round(max(edge[i], reach + .8), 1), round(float(min(foot, FLOOR_M) if edge[i] < reach + 6 else foot), 1), round(float(top), 1)])

off = np.array(OFFSETS, float)
S, O = np.meshgrid(s, off, indexing='ij')
reach = np.where(abs(O) < 60, 1.5, 4)
rows = np.median([height(S + a * reach, O + b * reach) for a in (-1, 0, 1) for b in (-.5, 0, .5)], axis=0) - rail[:, None]
under = (O > BED[0]) & (O < BED[1]) | sh.contains_xy(pike, *place(S, O))
for side in (-1, 1):
    edge = np.array([c[:2] if c else (0, 0) for c in cut[side]])
    inside = (side * O > 0) & (abs(O) < edge[:, :1])
    rows = np.where(inside, np.minimum(rows, edge[:, 1:] + .4), rows)
rows = np.where(under, FLOOR_M, rows)
over = np.median([height(S + a, O) for a in (-3, 0, 3)], axis=0) - rail[:, None]
rows = np.where(covered[:, None], np.maximum(over, ROOF_M - np.maximum(0, abs(O - 2.1) - 8) * .12), rows)
# The survey of the first streets fades towards Boston South, and the roof of the Pike tunnel lies on the right under all of the cover.
D = START + STEP * np.arange(len(rows))[:, None]
fade = np.where((np.abs(O) < 60) & (D < 2060), 5.4, 0)
pike = np.where((O < 0) & (O > -45), np.where(D < 2140, 5.6, 4.2), 0)
rows = np.where(covered[:, None], np.maximum(rows, np.maximum(fade, pike)), rows)
out = dict(from_=START, step=STEP, offsets=OFFSETS, ground=np.rint(rows * 10).astype(int).tolist(), cut={'-1': cut[-1], '1': cut[1]}, clear={'-1': clear[-1], '1': clear[1]})
out['from'] = out.pop('from_')
(ROOT / 'westLand.json').write_text(json.dumps(out, separators=(',', ':')) + '\n')
print('rail', rail.min().round(1), rail.max().round(1), 'walls', {k: sum(1 for c in v if c) * STEP for k, v in cut.items()})
for k in (-1, 1):
    i = 0
    while i < len(s):
        if not cut[k][i]: i += 1; continue
        j = i
        while j + 1 < len(s) and cut[k][j + 1]: j += 1
        c = cut[k][i:j + 1]; print(k, int(s[i]), int(s[j]), 'at', min(v[0] for v in c), max(v[0] for v in c), 'high', round(float(np.median([v[2] - v[1] for v in c])), 1))
        i = j + 1
