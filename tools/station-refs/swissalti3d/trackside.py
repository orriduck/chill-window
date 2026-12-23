# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""Measure the ground beside the departure line and add it to the terrain file.

Run after bake.py:
uv run tools/station-refs/swissalti3d/trackside.py <profile.json.gz>

© swisstopo. The 75 m grid of bake.py blurs cuttings and embankments. This step
reads the pinned 2 m tiles across the line and stores the ground height against
the surveyed rail, at the lateral vertices of the near terrain mesh.
<profile.json.gz> is the surveyed line of branch data/global-rail-network.
"""
import base64
import gzip
import hashlib
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen

import numpy as np
import rasterio

from bake import CACHE, HERE, ID, ROOT

# Distance from the fold of the game line to the surveyed buffer stop (railProfile.ts leadM).
LEAD_M = 47
START_M, END_M, STEP_M = 1_300, 13_800, 10
OFFSETS = [0, 4, 7.5, 11.5, 18, 28, 42]
UNIT_M = 0.15
LINE_UNDERBRIDGE_M = -1.8
# The open cut of the Zimmerberg base tunnel lies beside the line from here on. The game does not draw that branch,
# so its cut would be a row of deep holes: ground lower than both ends of a 110 m window is filled.
PITS_FROM_M, PITS_ROWS = 12_900, 5


def fill_pits(codes):
    from numpy.lib.stride_tricks import sliding_window_view
    rows = codes.reshape(-1, 2 * (len(OFFSETS) - 1))

    def window(a, pick):
        return pick(sliding_window_view(np.pad(a, ((PITS_ROWS, PITS_ROWS), (0, 0)), "edge"), 2 * PITS_ROWS + 1, axis=0), axis=-1)

    first = (PITS_FROM_M - START_M) // STEP_M
    out = rows.copy()
    out[first:] = window(window(rows, np.max), np.min)[first:]
    return out.reshape(-1)


def load(points):
    manifest = {k: (y, h) for k, y, h in (r.split() for r in (HERE / f"{ID}.tiles").read_text().splitlines())}
    keys = sorted({f"{int((e + a) // 1000)}-{int((n + b) // 1000)}" for e, n in points for a in (-60, 60) for b in (-60, 60)})
    CACHE.mkdir(parents=True, exist_ok=True)

    def read(key):
        year, digest = manifest[key]
        file = CACHE / f"swissalti3d_{year}_{key}_2_2056_5728.tif"
        if not file.exists():
            url = f"https://data.geo.admin.ch/ch.swisstopo.swissalti3d/swissalti3d_{year}_{key}/{file.name}"
            with urlopen(url, timeout=60) as response:
                file.write_bytes(response.read())
        if hashlib.sha256(file.read_bytes()).hexdigest() != digest:
            raise ValueError(f"Checksum mismatch for {file.name}")
        with rasterio.open(file) as src:
            return key, src.read(1)[::-1].astype(float)

    with ThreadPoolExecutor(6) as pool:
        return dict(pool.map(read, keys))


def sampler(tiles):
    def cell(i, j):
        return tiles[f"{i // 500}-{j // 500}"][j % 500, i % 500]

    def ground(e, n):
        e, n = e / 2 - 0.5, n / 2 - 0.5
        i, j = int(np.floor(e)), int(np.floor(n))
        u, v = e - i, n - j
        return ((cell(i, j) * (1 - u) + cell(i + 1, j) * u) * (1 - v)
                + (cell(i, j + 1) * (1 - u) + cell(i + 1, j + 1) * u) * v)

    return ground


def main(path):
    data = json.loads(gzip.open(path).read())
    rows = [s for s in data["samples"] if s[5] is not None and s[0] <= END_M + 200]
    dist, east, north, rail = (np.array([r[k] for r in rows]) for k in (0, 3, 4, 5))
    ground = sampler(load(list(zip(east, north))))

    def across(x):
        e, n = np.interp(x, dist, east), np.interp(x, dist, north)
        de = np.interp(x + 12, dist, east) - np.interp(x - 12, dist, east)
        dn = np.interp(x + 12, dist, north) - np.interp(x - 12, dist, north)
        length = np.hypot(de, dn)
        return e, n, de / length, dn / length, np.interp(x, dist, rail)

    out = []
    for past in range(START_M, END_M + 1, STEP_M):
        e, n, de, dn, z = across(past - LEAD_M)
        for side in (1, -1):
            for o in OFFSETS[1:]:
                out.append(ground(e - dn * o * side, n + de * o * side) - z)
    codes = np.clip(np.rint(np.array(out) / UNIT_M), -127, 127).astype("i1")
    codes = fill_pits(codes)

    # A street that crosses under the line opens the embankment. Keep each opening with its real ends.
    spans, begin = [], None
    for past in range(START_M, END_M + 1):
        e, n, _, _, z = across(past - LEAD_M)
        low = ground(e, n) - z < LINE_UNDERBRIDGE_M
        if low and begin is None:
            begin = past
        if not low and begin is not None:
            if past - begin >= 4:
                e, n, _, _, z = across((past + begin) / 2 - LEAD_M)
                spans.append([begin, past, round(float(ground(e, n) - z), 1)])
            begin = None

    file = ROOT / f"public/stations/{ID}.terrain.json"
    terrain = json.loads(file.read_text())
    terrain["trackside"] = dict(startM=START_M, stepM=STEP_M, offsets=OFFSETS[1:], unitM=UNIT_M, openings=spans,
                                h=base64.b64encode(codes.tobytes()).decode())
    file.write_text(json.dumps(terrain, ensure_ascii=False, separators=(",", ":")))
    print(len(codes), "heights", codes.min() * UNIT_M, codes.max() * UNIT_M)
    print("openings under the line, past the fold:", spans)


if __name__ == "__main__":
    main(sys.argv[1])
