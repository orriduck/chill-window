# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "pyproj"]
# ///
"""Recover the same smoothed source frame used by legroads/legcrossings.
Input is the retained original UTM19 rail trace, not a nearest parallel track.
"""
import argparse
import json
import math
import numpy as np
from pyproj import Transformer

p = argparse.ArgumentParser()
p.add_argument('reference')
p.add_argument('station_frame')
p.add_argument('output')
a = p.parse_args()
trace = json.load(open(a.reference))
points = np.array([[v['s'], v['e'], v['n']] for v in trace['points']])
at = np.arange(0, points[-1, 0], 5.)
e = np.interp(at, points[:, 0], points[:, 1])
n = np.interp(at, points[:, 0], points[:, 2])
te, tn = np.gradient(e), np.gradient(n)
kernel = np.exp(-.5 * (np.arange(-6, 7) / 2.5) ** 2)
kernel /= kernel.sum()
te = np.convolve(np.pad(te, 6, mode='edge'), kernel, 'valid')
tn = np.convolve(np.pad(tn, 6, mode='edge'), kernel, 'valid')
norm = np.hypot(te, tn)
te /= norm
tn /= norm
tf = Transformer.from_crs(32619, 4326, always_xy=True)
frame = json.load(open(a.station_frame))['frame']
lat0, lon0 = frame['origin']
bearing = math.radians(frame['travelBearingDeg'])
fe, fn = math.sin(bearing), math.cos(bearing)
kx = 6371008.8 * math.pi / 180 * math.cos(math.radians(lat0))
ky = 6371008.8 * math.pi / 180


def local(east, north):
    lon, lat = tf.transform(east, north)
    de, dn = (lon - lon0) * kx, (lat - lat0) * ky
    return [de * fe + dn * fn, -de * fn + dn * fe]


rows = []
for s in np.arange(96159, 116159.001, 5):
    # The terminal source point is clipped to the exact station anchor; its
    # right vector follows the original smoothed source projection.
    east = np.interp(s, points[:, 0], points[:, 1])
    north = np.interp(s, points[:, 0], points[:, 2])
    tx, ty = np.interp(s, at, te), np.interp(s, at, tn)
    length = math.hypot(tx, ty)
    center = local(east, north)
    q = local(east + ty / length, north - tx / length)
    rows.append({'survey': float(s), 'center': center, 'right': [q[0] - center[0], q[1] - center[1]]})
json.dump(rows, open(a.output, 'w'), separators=(',', ':'))
