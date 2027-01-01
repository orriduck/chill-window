# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5"]
# ///
"""Restore the yard drive and Platte River Trail inside Denver's station-owned 2 km after a leg bake.
Run with uv run tools/station-refs/denver.py. The station water polygon owns
the river. The trail and the river share the BNSF span (survey 1471–1568 m).
"""
import base64
import re

import numpy as np

import legcrossings as lc
from crossing_windows import merge_windows
from line import output

# OSM 665082982, 665081682 and 230856909 projected with makePlacer.track.
# Metres from the stop, right of the track and below rail top (estimated).
# Keep a level bench through the yard and return to ground on both banks.
trail = np.array([
    [1211, -391, -0.4], [1230, -338, -0.4], [1238, -315, -0.4],
    [1256, -275, -0.4], [1271, -228.5, -0.4], [1272.5, -209, -0.4],
    [1287.5, -196, -0.4], [1310, -169.5, -0.4], [1331, -143, -0.4],
    [1446, -44, -4.6], [1476.5, -25, -4.6], [1508, 0, -4.6],
    [1512.5, 3.5, -4.6], [1544.5, 43.5, -4.6], [1559, 61, -4.4],
    [1586.5, 89, -3.2], [1602, 106.5, -2.4], [1646, 159, -0.4],
    [1764.5, 222, -0.4], [1818.5, 246, -0.4], [1871.5, 276, -0.4],
])
way = dict(cls=lc.PATH_CLASS, half=lc.PATHS["cycleway"], oneway=False, path=True)
crossing = dict(kind=lc.UNDER, way=way, s=1508, span=[1471, 1568])
row = dict(pts=trail, mid=11, lo=9, hi=14, stairs=(False, False))
# OSM 305533270. The service drive curves across the yard at grade
# beneath the Wewatta walk. Keep the turns through the crossing panel.
drive = np.array([
    [946.5, -8, 0], [944, -9.5, 0], [938.5, -11.5, 0], [933, -11, 0],
    [928.5, -9.5, 0], [925, -7, 0], [923, -5, 0], [921.5, -2.5, 0],
    [920.5, 0, 0], [920, 1.5, 0], [919.5, 6, 0], [920, 10.5, 0],
    [921.5, 14, 0], [924, 17, 0], [927, 19.5, 0], [930.5, 21, 0], [936, 22, 0],
])
service = dict(cls=9, half=1.65, oneway=False, path=False)
level = dict(kind=lc.LEVEL, way=service, s=920.5, span=None)
panel = dict(pts=drive, mid=8, lo=4, hi=12, stairs=(False, False))
first, raw, wide = lc.encode([(level, panel), (crossing, row)], 0)
assert not wide
patch = (f"  firstM: {first}, alongM: {lc.UNIT_M},\n"
         f"  data: '{base64.b64encode(raw).decode()}',\n"
         "  yardDecks: [[1508,7,22]],\n"
         "  yards: [[1508,-1]],\n")
path = output('denver-union-fort-morgan', 'crossings')
before = path.read_text()
text = merge_windows(before, patch, "910:930,1450:1570")
# Keep the original order of wide spans outside Denver.
text = re.sub(r"  wideSpans: .*", re.search(r"  wideSpans: .*", before)[0], text)
# Continue the open bed across the two banks of the mapped water polygon.
# Relative to the rail, ramp back to the existing banks outside the sidings.
# Grade the trail shoulders on the east bank too. Without the extra width,
# terrain triangles across the slope bury the path as it leaves the span.
bank = ",".join(f"{a:g},{lat:g},{h:g}" for a, lat, h in trail[13:18])
bench = ("  vergeGrades: [[16,35,1485,-70,-0.4,1516,-28,-4.6,1540,0,-4.6,1566,24,-4.6,1612,64,-0.4],"
         f"[10,17,{bank}]],")
if bench not in text:
    if "  vergeGrades:" in text or "  roadGrades:" not in text:
        raise ValueError("Check the Denver bank against the regenerated grades")
    text = text.replace("  roadGrades:", bench + "\n  roadGrades:")
path.write_text(text)
