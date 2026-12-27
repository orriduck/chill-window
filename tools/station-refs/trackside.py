# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""Measure the ground beside a surveyed line and add it to the terrain file.

Run after the terrain bake of the station:
uv run tools/station-refs/trackside.py <line> <profile.json.gz> [arrive | open [--pin]]

The terrain grid of a station blurs cuttings and embankments. This step reads
fine ground tiles across the line and stores the ground height against the
surveyed rail, at the lateral vertices of the near terrain mesh.
Without `arrive` it measures behind the first station, by metres past the fold.
With it, before the last station (`arrive.trackside`), by metres along from the stop.
With `open` it measures the open line (`openGround`), by metres past the fold like the other data of the line, out to 220 m, and
writes src/generated/lines/<line>/ground.ts: a kit is far away there. Raise `openGround.toM` for the next part of the line;
`--pin` then adds its tiles to the list of the source.
<line> names lines/<line>.json. Its `trackside.source` is the folder with a
tiles.py: ground_at(station, points) returns height(e, n) in the grid and the
height datum of the profile. <profile.json.gz> is the surveyed line of branch
data/global-rail-network.
"""
import base64
import gzip
import importlib
import json
import math
import sys

import numpy as np

from line import ROOT, load_line, map_coordinates

STEP_M = 10
OFFSETS = [0, 4, 7.5, 11.5, 18, 28, 42]
UNIT_M = 0.15
LINE_UNDERBRIDGE_M = -1.8
# `pitsFromM`: from here on a cut of another railway lies beside the line. The game does not draw that branch,
# so its cut would be a row of deep holes: ground lower than both ends of a 110 m window is filled.
PITS_ROWS = 5
# `roof`: {fromM, toM, left, right}: highest ground over the rail at each offset. The arrival line of the game is level where
# the real one dips under the same embankment, so the embankment over the bore is only as high as the bore needs.
M_PER_DEG = np.radians(6371008.8)
TRACED_REACH_M = 12


def fill_pits(codes, first, columns=len(OFFSETS) - 1):
    from numpy.lib.stride_tricks import sliding_window_view
    rows = codes.reshape(-1, 2 * columns)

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


def on_traced_track(station, epsg, east, north):
    """The survey may follow another track of the pair than the train. Move each point across onto the traced track."""
    traced = json.loads((ROOT / f"docs/landscape/stations/osm/{station}.line.json").read_text())
    lat0, lon0 = traced["frame"]["origin"]
    bearing = np.radians(traced["frame"]["travelBearingDeg"])
    along, left = np.array(traced["outbound"]["line"]).T
    lat = lat0 + (along * np.cos(bearing) + left * np.sin(bearing)) / M_PER_DEG
    lon = lon0 + (along * np.sin(bearing) - left * np.cos(bearing)) / (M_PER_DEG * np.cos(np.radians(lat0)))
    to_map = map_coordinates(epsg)[1]
    pts = np.array([to_map(x, y) for x, y in zip(lon, lat)])
    a, d = pts[:-1], np.diff(pts, axis=0)
    e, n = east.copy(), north.copy()
    for i, p in enumerate(np.column_stack([east, north])):
        t = np.clip(((p - a) * d).sum(1) / np.maximum((d * d).sum(1), 1e-9), 0, 1)
        near = a + d * t[:, None]
        gap = np.hypot(*(near - p).T)
        k = gap.argmin()
        if gap[k] < TRACED_REACH_M:
            e[i], n[i] = near[k]
    return e, n


OPEN_OFFSETS = [4, 7.5, 11.5, 18, 28, 42, 65, 100, 150, 220]
OPEN_UNITS_M = [.1, .1, .15, .15, .2, .25, .3, .4, .5, .8]
# A byte c holds unit * c * (1 + |c| / OPEN_CURVE) metres: fine steps near the rail level, and 38 m at the first offset.
OPEN_CURVE = 64
# The ground model holds the surface of a lake. The game needs its bed.
LAKE_BAND_M = 0.4
LAKE_BED_M = 4


def main_open(name, path, pin=False):
    line = load_line(name)
    cfg, lead = line["openGround"], line["leadM"]
    start, end = cfg["fromM"], cfg["toM"]
    step_m = cfg.get("stepM", STEP_M)
    open_offsets = cfg.get("offsets", OPEN_OFFSETS)
    rows = [s for s in json.loads(gzip.open(path).read())["samples"] if s[5] is not None and start - 200 <= s[0] + lead <= end + 200]
    dist, east, north, rail = (np.array([r[k] for r in rows]) for k in (0, 3, 4, 5))
    past = np.arange(start, end + 1, step_m)
    windows = cfg.get("windows", [[start, end]])
    measured = np.array([any(a <= s <= b for a, b, *_ in windows) for s in past])
    x = past - lead
    e, n, z = (np.interp(x, dist, v) for v in (east, north, rail))
    de, dn = (np.interp(x + 12, dist, v) - np.interp(x - 12, dist, v) for v in (east, north))
    length = np.hypot(de, dn)
    de, dn = de / length, dn / length
    offsets = np.array([o * side for side in (1, -1) for o in open_offsets])
    pe, pn = e[:, None] - dn[:, None] * offsets, n[:, None] + de[:, None] * offsets
    tiles, places = importlib.import_module(f"{cfg['source']}.tiles"), list(zip(pe[measured].ravel(), pn[measured].ravel()))
    if pin:
        tiles.pin(name, places)
    ground = tiles.ground_at(name, places)
    over = np.broadcast_to(z[:, None], pe.shape).copy()
    over[measured] = np.array([ground(a, b) for a, b in places]).reshape((-1, len(offsets)))
    for lake in line["scape"].get("lakes", []):
        inside = (past >= lake["fromM"]) & (past <= lake["toM"])
        over[inside[:, None] & (np.abs(over - lake["levelM"]) < LAKE_BAND_M)] -= LAKE_BED_M
    delta = over - z[:, None]
    delta[~measured] = 0
    n_off = len(open_offsets)
    units_m = [OPEN_UNITS_M[min(c, len(OPEN_UNITS_M) - 1)] for c in range(n_off)]
    # Scale per-offset unit only when real relief (e.g. Bear Mountain cliff over tunnel) exceeds the 127-code byte cap.
    max_scale = 127 * (1 + 127 / OPEN_CURVE)
    for c in range(n_off):
        peak = float(np.max(np.abs(np.concatenate([delta[:, c], delta[:, n_off + c]]))))
        if peak > units_m[c] * max_scale:
            units_m[c] = round(math.ceil((peak / max_scale) * 20) / 20, 2)
    units = delta / np.array(units_m * 2)
    half = OPEN_CURVE / 2
    codes = np.clip(np.rint(np.sign(units) * (np.sqrt(half**2 + OPEN_CURVE * np.abs(units)) - half)), -127, 127).astype("i1")
    print("heights over the reach of a byte:", int((np.abs(codes) == 127).sum()))
    # crossings.ts cuts the streets under the line, so a short pit in the strip is filled.
    if cfg.get("fillPits", True):
        codes = fill_pits(codes, 0, n_off)
    height_unit = cfg.get("heightUnitM")
    if height_unit is not None:
        if not 0 < height_unit <= 0.1 or cfg.get("fillPits", True):
            raise ValueError("Fine ground encoding needs heightUnitM in (0, 0.1] and fillPits: false")
        if "fineWindows" in cfg:
            # Keep the existing surveyed road banks exactly; refine only the reviewed cliff band.
            legacy = np.floor(codes * (1 + np.abs(codes.astype(float)) / OPEN_CURVE) * np.array(units_m * 2) * 100 + 0.5) / 100
            selected = np.zeros(delta.shape, dtype=bool)
            for a, b, near, far in cfg["fineWindows"]:
                selected |= ((past >= a) & (past <= b))[:, None] & ((np.abs(offsets) >= near) & (np.abs(offsets) <= far))[None, :]
            delta = np.where(selected, delta, legacy)
        fine = np.rint(delta / height_unit)
        if np.max(np.abs(fine)) > 32767:
            raise ValueError("Measured ground exceeds the signed 16-bit height range")
        codes = fine.astype("<i2")
    text = base64.b64encode(codes.tobytes()).decode()
    window_meta = f"  windows: {json.dumps(windows)} as const,\n" if "windows" in cfg else ""
    file = ROOT / f"src/generated/lines/{name}/ground.ts"
    fine_meta = f"  heightUnitM: {height_unit},\n" if height_unit is not None else ""
    file.write_text(f"""// Generated by tools/station-refs/trackside.py {name} (open). Do not edit. Heights: {cfg['source']}, measured.
export const GROUND = {{
  startM: {start},
  stepM: {step_m},
{window_meta}  offsets: {json.dumps(open_offsets)},
  unitsM: {json.dumps(units_m)},
  curve: {OPEN_CURVE},
{fine_meta}  h: '{text}'
}}
""")
    print(len(past), "rows", len(text), "characters")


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
    if end_of_line != "arrive":
        east, north = on_traced_track(station, line["epsg"], east, north)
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
    if roof := cfg.get("roof"):
        rows_past = np.arange(start, end + 1, STEP_M)
        inside = (rows_past >= roof["fromM"]) & (rows_past <= roof["toM"])
        caps = np.rint(np.array(roof["left"] + roof["right"]) / UNIT_M).astype("i1")
        table = codes.reshape(-1, len(caps))
        table[inside] = np.minimum(table[inside], caps)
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
    block = dict(startM=start, stepM=STEP_M, offsets=OFFSETS[1:], unitM=UNIT_M, **({"fadeM": cfg["fadeM"]} if "fadeM" in cfg else {}), openings=spans,
                                h=base64.b64encode(codes.tobytes()).decode())
    old = terrain.get("trackside")
    terrain["trackside"] = join_sides(old, block) if has_other_side(old, start) else block
    file.write_text(json.dumps(terrain, ensure_ascii=False, separators=(",", ":")))
    print(len(codes), "heights", codes.min() * UNIT_M, codes.max() * UNIT_M)
    print("openings under the line:", spans)


if __name__ == "__main__":
    main_open(*sys.argv[1:3], "--pin" in sys.argv) if sys.argv[3:4] == ["open"] else main(*sys.argv[1:])
