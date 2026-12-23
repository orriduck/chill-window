# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""Measure the ground beside a surveyed line and add it to the terrain file.

Run after the terrain bake of the station:
uv run tools/station-refs/trackside.py <line> <profile.json.gz> [arrive]

The terrain grid of a station blurs cuttings and embankments. This step reads
fine ground tiles across the line and stores the ground height against the
surveyed rail, at the lateral vertices of the near terrain mesh.
Without `arrive` it measures behind the first station, by metres past the fold.
With it, before the last station (`arrive.trackside`), by metres along from the stop.
<line> names lines/<line>.json. Its `trackside.source` is the folder with a
tiles.py: ground_at(station, points) returns height(e, n) in the grid and the
height datum of the profile. <profile.json.gz> is the surveyed line of branch
data/global-rail-network.
"""
import base64
import gzip
import importlib
import json
import sys

import numpy as np

from line import ROOT, load_line

STEP_M = 10
OFFSETS = [0, 4, 7.5, 11.5, 18, 28, 42]
UNIT_M = 0.15
LINE_UNDERBRIDGE_M = -1.8
# `pitsFromM`: from here on a cut of another railway lies beside the line. The game does not draw that branch,
# so its cut would be a row of deep holes: ground lower than both ends of a 110 m window is filled.
PITS_ROWS = 5


def fill_pits(codes, first):
    from numpy.lib.stride_tricks import sliding_window_view
    rows = codes.reshape(-1, 2 * (len(OFFSETS) - 1))

    def window(a, pick):
        return pick(sliding_window_view(np.pad(a, ((PITS_ROWS, PITS_ROWS), (0, 0)), "edge"), 2 * PITS_ROWS + 1, axis=0), axis=-1)

    out = rows.copy()
    out[first:] = window(window(rows, np.max), np.min)[first:]
    return out.reshape(-1)


def join_sides(old, new):
    """A through station keeps one block for both sides. The yard between them is the gap."""
    width = 2 * len(OFFSETS[1:])
    rows = np.frombuffer(base64.b64decode(old["h"]), "i1").reshape(-1, width)
    sides = []
    for block, h in ((old, rows), (new, np.frombuffer(base64.b64decode(new["h"]), "i1").reshape(-1, width))):
        at = block["startM"] + np.arange(len(h)) * STEP_M
        gap = block.get("gap", [block["startM"] + (len(h) - 1) * STEP_M] * 2 if block["startM"] < 0 else [block["startM"]] * 2)
        sides.append((block, h, at, gap))
    arriving = new["startM"] < 0
    before = sides[1] if arriving else sides[0]
    after = sides[0] if arriving else sides[1]
    left, right = before[1][before[2] <= before[3][0]], after[1][after[2] >= after[3][1]]
    gap = [int(before[3][0]), int(after[3][1])]
    fill = np.zeros(((gap[1] - gap[0]) // STEP_M - 1, width), "i1")
    openings = [o for o in before[0]["openings"] if o[1] <= gap[0]] + [o for o in after[0]["openings"] if o[0] >= gap[1]]
    return dict(new, startM=before[0]["startM"], gap=gap, openings=openings,
                h=base64.b64encode(np.vstack([left, fill, right]).tobytes()).decode())


def has_other_side(old, start):
    return old is not None and ("gap" in old or (old["startM"] < 0) != (start < 0))


def main(name, path, end_of_line="depart"):
    line = load_line(name)
    if end_of_line == "arrive":
        cfg, lead, station = line["arrive"]["trackside"], -line["arrive"]["surveyM"], line["to"]
    else:
        cfg, lead, station = line["trackside"], line["leadM"], line["from"]
    start, end = cfg["fromM"], cfg["toM"]
    source = importlib.import_module(f"{cfg['source']}.tiles")
    data = json.loads(gzip.open(path).read())
    rows = [s for s in data["samples"] if s[5] is not None and start - 200 <= s[0] + lead <= end + 200]
    dist, east, north, rail = (np.array([r[k] for r in rows]) for k in (0, 3, 4, 5))
    ground = source.ground_at(station, list(zip(east, north)))

    def across(x):
        e, n = np.interp(x, dist, east), np.interp(x, dist, north)
        de = np.interp(x + 12, dist, east) - np.interp(x - 12, dist, east)
        dn = np.interp(x + 12, dist, north) - np.interp(x - 12, dist, north)
        length = np.hypot(de, dn)
        return e, n, de / length, dn / length, np.interp(x, dist, rail)

    out = []
    for past in range(start, end + 1, STEP_M):
        e, n, de, dn, z = across(past - lead)
        for side in (1, -1):
            for o in OFFSETS[1:]:
                out.append(ground(e - dn * o * side, n + de * o * side) - z)
    codes = np.clip(np.rint(np.array(out) / UNIT_M), -127, 127).astype("i1")
    if "pitsFromM" in cfg:
        codes = fill_pits(codes, (cfg["pitsFromM"] - start) // STEP_M)

    # A street that crosses under the line opens the embankment. Keep each opening with its real ends.
    spans, begin = [], None
    for past in range(start, end + 1):
        e, n, _, _, z = across(past - lead)
        low = ground(e, n) - z < LINE_UNDERBRIDGE_M
        if low and begin is None:
            begin = past
        if not low and begin is not None:
            if past - begin >= 4:
                e, n, _, _, z = across((past + begin) / 2 - lead)
                spans.append([begin, past, round(float(ground(e, n) - z), 1)])
            begin = None

    file = ROOT / f"public/stations/{station}.terrain.json"
    terrain = json.loads(file.read_text())
    block = dict(startM=start, stepM=STEP_M, offsets=OFFSETS[1:], unitM=UNIT_M, openings=spans,
                                h=base64.b64encode(codes.tobytes()).decode())
    old = terrain.get("trackside")
    terrain["trackside"] = join_sides(old, block) if has_other_side(old, start) else block
    file.write_text(json.dumps(terrain, ensure_ascii=False, separators=(",", ":")))
    print(len(codes), "heights", codes.min() * UNIT_M, codes.max() * UNIT_M)
    print("openings under the line:", spans)


if __name__ == "__main__":
    main(*sys.argv[1:])
