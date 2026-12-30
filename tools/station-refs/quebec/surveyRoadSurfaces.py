# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "pyproj", "rasterio"]
# ///
"""Derive road surface profiles from retained NRCan DSM/DTM windows and OSM axes.

The windows are NPZ files with heights and their EPSG:3979 affine transform.
The report keeps rejected observations and inferred gaps separate from observations.
Run through the repository bake lock, including when only source inputs are written.
"""
import argparse
import datetime
import hashlib
import json
import math
from pathlib import Path

import numpy as np
from affine import Affine
from pyproj import Transformer

p = argparse.ArgumentParser()
for name in ('dsm', 'dtm', 'roads', 'graph', 'rail', 'out', 'report'):
    p.add_argument('--' + name, type=Path, required=True)
p.add_argument('--controls', type=Path)
a = p.parse_args()
read = lambda path: json.loads(path.read_text())
rail = read(a.rail)
frame = rail['frame']
lat0, lon0 = frame['origin']
bearing = math.radians(frame['travelBearingDeg'])
fe, fn = math.sin(bearing), math.cos(bearing)
kx = math.cos(math.radians(lat0)) * 6371008.8 * math.pi / 180
ky = 6371008.8 * math.pi / 180
project = Transformer.from_crs(4326, 3979, always_xy=True)
unproject = Transformer.from_crs(3979, 4326, always_xy=True)
rasters = {key: dict(np.load(path)) for key, path in [('dsm', a.dsm), ('dtm', a.dtm)]}
transform = Affine(*rasters['dsm']['transform'][:6])
assert np.array_equal(rasters['dsm']['transform'], rasters['dtm']['transform'])
shape = rasters['dsm']['heights'].shape

def to_local(lon, lat):
    east, north = (np.asarray(lon) - lon0) * kx, (np.asarray(lat) - lat0) * ky
    return np.stack((east * fe + north * fn, -east * fn + north * fe), axis=-1)

def to_geo(along, left):
    return lon0 + (along * fe - left * fn) / kx, lat0 + (along * fn + left * fe) / ky

def sample_ground(along, left):
    x, y = project.transform(*to_geo(along, left))
    c, r = (~transform) * (x, y)
    r, c = int(r), int(c)
    if not (1 <= r < shape[0] - 1 and 1 <= c < shape[1] - 1):
        return None
    values = rasters['dtm']['heights'][r-1:r+2, c-1:c+2]
    surface = rasters['dsm']['heights'][r-1:r+2, c-1:c+2]
    exposed = np.isfinite(values) & np.isfinite(surface) & (surface-values < .7) & (surface-values > -.3)
    return float(np.median(values[exposed])) if exposed.sum() >= 6 else None

graph = read(a.graph)['compiled']
edges = graph['edges']
chosen = {e['id'] for e in edges if e.get('bridge') and min(math.hypot(*q) for q in e['pts']) < 2000}
bridge_edges = set(chosen)
for junction in graph['junctions']:
    arms = [arm['edgeIdx'] for arm in junction.get('arms', [])]
    if any(i in bridge_edges for i in arms):
        chosen.update(i for i in arms if min(math.hypot(*q) for q in edges[i]['pts']) < 2000)
ids = {wid for e in edges if e['id'] in chosen for wid in e.get('osmIds', [e['osmId']])}
widths = {wid: e['halfWidthM'] for e in edges if e['id'] in chosen for wid in e.get('osmIds', [e['osmId']])}
controls = read(a.controls) if a.controls else {}
qualified = controls.get('observations', []) + controls.get('nodes', [])
ids.update(q['osmId'] for q in qualified)
for e in edges:
    for wid in e.get('osmIds', [e['osmId']]):
        if wid in ids:
            widths.setdefault(wid, e['halfWidthM'])
bridge_ids = {wid for e in edges if e.get('bridge') for wid in e.get('osmIds', [e['osmId']])}
features = {f['properties']['@id']: f for f in read(a.roads)}
ways, report = [], []
for wid in sorted(ids):
    feature = features.get(wid)
    if feature is None:
        report.append({'osmId': wid, 'status': 'missing source way'})
        continue
    coords = np.array(feature['geometry']['coordinates'])
    local = to_local(coords[:, 0], coords[:, 1])
    lengths = np.linalg.norm(np.diff(local, axis=0), axis=1)
    cumulative = np.r_[0, np.cumsum(lengths)]
    knots = list(np.r_[np.arange(0, cumulative[-1], 5), cumulative[-1]])
    for q in qualified:
        if q['osmId'] != wid or not -.25 <= q['s'] <= cumulative[-1]+.25:
            continue
        s = float(np.clip(q['s'], 0, cumulative[-1]))
        knots = [k for k in knots if abs(k-s) > .25]
        knots.append(s)
    distances = np.array(sorted(set(knots)))
    stations, observations = [], []
    half = min(4.5, max(1.5, widths[wid] - 1.25))
    for distance in distances:
        i = min(len(lengths)-1, max(0, np.searchsorted(cumulative, distance, side='right')-1))
        unit = (local[i+1]-local[i]) / max(lengths[i], 1e-9)
        centre = local[i] + unit * (distance-cumulative[i])
        normal = np.array([-unit[1], unit[0]])
        stations.append(centre)
        x, y = project.transform(*to_geo(*centre))
        col, row = (~transform) * (x, y)
        rr, cc = int(row), int(col)
        r0, r1, c0, c1 = max(0, rr-9), min(shape[0], rr+10), max(0, cc-9), min(shape[1], cc+10)
        value = None
        detail = {'s': round(float(distance), 3), 'status': 'outside retained raster'}
        if r0 < r1 and c0 < c1:
            xx, yy = np.meshgrid(transform.c + (np.arange(c0, c1)+.5)*transform.a, transform.f + (np.arange(r0, r1)+.5)*transform.e)
            lon, lat = unproject.transform(xx, yy)
            delta = to_local(lon, lat)-centre
            forward, across = delta @ unit, delta @ normal
            dsm = rasters['dsm']['heights'][r0:r1, c0:c1]
            dtm = rasters['dtm']['heights'][r0:r1, c0:c1]
            mask = (abs(forward) <= 2.5) & (abs(across) <= half) & np.isfinite(dsm) & np.isfinite(dtm)
            z, u, v = dsm[mask], forward[mask], across[mask]
            count = len(z)
            best = np.zeros(count, dtype=bool)
            coefficient = None
            if count >= 6:
                matrix = np.c_[np.ones(count), u, v]
                rng = np.random.default_rng(wid + int(distance*10))
                candidates = [np.array([np.median(z), 0., 0.])]
                for _ in range(60):
                    pick = rng.choice(count, 3, replace=False)
                    try:
                        fit = np.linalg.solve(matrix[pick], z[pick])
                        if abs(fit[1]) <= .25 and abs(fit[2]) <= .20:
                            candidates.append(fit)
                    except np.linalg.LinAlgError:
                        pass
                for fit in candidates:
                    good = abs(z-matrix@fit) <= .24
                    if good.sum() > best.sum():
                        best, coefficient = good, fit
                if best.sum() >= 6:
                    coefficient = np.linalg.lstsq(matrix[best], z[best], rcond=None)[0]
                    best = abs(z-matrix@coefficient) <= .24
            valid = coefficient is not None and best.sum() >= 6 and best.sum()/max(1, count) >= .55 and abs(coefficient[1]) <= .12 and abs(coefficient[2]) <= .08
            if valid:
                value = float(coefficient[0])
            detail = {'s': round(float(distance), 3), 'n': count, 'inliers': int(best.sum()), 'surfaceM': value, 'status': 'observed plane' if valid else 'rejected plane'}
        observations.append(detail)
    heights = np.array([q.get('surfaceM') if q.get('surfaceM') is not None else np.nan for q in observations])
    original = heights.copy()
    for j, height in enumerate(original):
        nearby = original[max(0, j-3):j+4]
        nearby = nearby[np.isfinite(nearby)]
        if np.isfinite(height) and len(nearby) >= 3 and abs(height - np.median(nearby)) > .6:
            heights[j] = np.nan
            observations[j]['status'] = 'rejected longitudinal outlier'
    way_controls = [q for q in qualified if q['osmId'] == wid]
    for q in way_controls:
        i = int(np.argmin(abs(distances-q['s'])))
        if abs(distances[i]-q['s']) > .25:
            continue
        heights[i] = q['surfaceZ']
        observations[i].update(surfaceM=q['surfaceZ'], status=q['method'], confidence=q['confidence'])
    valid = np.flatnonzero(np.isfinite(heights))
    gaps = []
    complete = len(valid) >= 2
    if complete:
        complete = distances[valid[0]] <= 25 and distances[-1]-distances[valid[-1]] <= 25
        # Between a qualified shared bridge node and qualified deck returns an
        # unobserved span is a structural interpolation, never a measurement.
        supported_gap = next((q['maxGapM'] for q in controls.get('bridgeInterpolation', []) if q['osmId'] == wid), 40)
        max_gap = max(supported_gap, 225 if wid in bridge_ids and any('node' in q for q in way_controls) else 40)
        complete &= all(distances[j]-distances[i] <= max_gap and abs(heights[j]-heights[i]) <= .12*(distances[j]-distances[i]) for i, j in zip(valid, valid[1:]))
    if not complete:
        report.append({'osmId': wid, 'status': 'insufficient continuous observations', 'observations': observations})
        print(wid, 'incomplete', len(valid), '/', len(distances), flush=True)
        continue
    filled = np.interp(distances, distances[valid], heights[valid])
    for end, nxt in [(valid[0], valid[1]), (valid[-1], valid[-2])]:
        slope = np.clip((heights[end]-heights[nxt])/(distances[end]-distances[nxt]), -.08, .08)
        outside = distances < distances[end] if end == valid[0] else distances > distances[end]
        filled[outside] = heights[end] + slope*(distances[outside]-distances[end])
    for j in range(len(distances)):
        if not np.isfinite(heights[j]):
            gaps.append({'s': round(float(distances[j]), 3), 'method': 'interpolated between qualified planes or shared bridge node' if valid[0] < j < valid[-1] else 'estimated endpoint with bounded continuation of qualified approach', 'heightM': round(float(filled[j]), 3)})
    points = [[round(float(q[0]), 3), round(float(q[1]), 3), round(float(h), 3)] for q, h in zip(stations, filled)]
    ways.append({'osmId': wid, 'points': points})
    report.append({'osmId': wid, 'status': 'profile', 'observations': observations, 'inferred': gaps})
    print(wid, 'profile', len(valid), '/', len(distances), flush=True)

datum = []
for row in rail['rows'][::5]:
    ground = sample_ground(row['along'], row['left'])
    if ground is not None:
        datum.append([round(row['along'], 3), round(row['left'], 3), round(ground, 3)])
if len(datum) < 2:
    raise ValueError('No rail corridor datum coverage')
rigid_datum = [row for row in datum if -205 <= row[0] <= -145 and abs(row[1]) < 1]
if len(rigid_datum) < 2:
    raise ValueError('No exposed station-approach datum coverage; do not substitute ground below a bridge')
result = {'v': 1, 'attribution': 'Natural Resources Canada HRDEM Mosaic, OGL-Canada-2.0; OpenStreetMap contributors, ODbL-1.0', 'heightDatum': 'CGVD2013, EPSG:3979 raster; surface planes do not measure rail top or soffit', 'source': {'dataset': '9_3-mosaic-1m', 'dsm': 'https://canelevation-dem.s3.ca-central-1.amazonaws.com/hrdem-mosaic-1m/9_3-mosaic-1m-dsm.tif', 'dtm': 'https://canelevation-dem.s3.ca-central-1.amazonaws.com/hrdem-mosaic-1m/9_3-mosaic-1m-dtm.tif', 'mosaicRecordDate': '2024-08-24', 'retrieved': datetime.date.today().isoformat(), 'dsmWindowSha256': hashlib.sha256(a.dsm.read_bytes()).hexdigest(), 'dtmWindowSha256': hashlib.sha256(a.dtm.read_bytes()).hexdigest()}, 'registration': 'Exposed corridor ground proxy, excluding pixels with DSM-DTM >=0.7m; gaps use nearest exposed rail corridor registration, not measured steel rail. 0.4 m rail stack follows roadlevels.py; mapped railway geometry remains unchanged.', 'railAboveGroundM': .4, 'railDatum': datum, 'ways': ways}
a.out.parent.mkdir(parents=True, exist_ok=True)
result['rigidDatum'] = rigid_datum
result['registration'] = 'One rigid vertical offset from exposed station-approach ground at the retained source coordinates, with an estimated 0.4 m rail stack. This is not a measured steel height. Other corridor DTM samples are diagnostic and never warp the common road datum beneath bridges. Road clearance adaptations remain inferred game constraints.'
a.out.write_text(json.dumps(result, separators=(',', ':'))+'\n')
a.report.write_text(json.dumps(report, indent=2)+'\n')
print('profiles', len(ways), 'selected ways', len(ids), 'datum samples', len(datum), flush=True)
