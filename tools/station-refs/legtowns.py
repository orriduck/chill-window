"""Real houses beside an open line, as oriented boxes in line coordinates.

usage: legtowns.py LINE PROFILE.json.gz BUILDINGS.geojsonl [RIVERS.geojsonl]

LINE and PROFILE are those of legscape.py; the result is src/generated/lines/<LINE>/towns.ts. BUILDINGS holds the OSM building outlines of the same extract:
  osmium tags-filter leg.osm.pbf a/building -o bld.osm.pbf
  osmium export bld.osm.pbf --geometry-types=polygon -f geojsonseq -o BUILDINGS.geojsonl
RIVERS holds the OSM river centre lines (w/waterway=river). Those that `towns.rivers` of LINE names with a width go into rivers.ts beside it, between `riversFromM` and `riversToM`: a station kit draws its own mapped water up to 10.5 km from the stop.
Close to the line every house stays. Far from it only the larger ones do. Houses of the station kits are left out. Needs numpy and pillow, and pyproj outside Switzerland.
Then run node tools/station-refs/lib/lines.mjs.
"""
import base64
import gzip
import json
import math
import sys

import numpy as np
from PIL import Image, ImageDraw

from line import ROOT, load_line, map_coordinates, output

KIT_CELL_M = 4
NEAR_M = 750
NEAR_AREA_M2, FAR_AREA_M2 = 45, 130
CLEAR_LEFT_M, CLEAR_RIGHT_M = 9, 13
ALONG_M, SIDE_M, SIZE_M, HEIGHT_M = 1.25, 0.25, 0.5, 0.5
RIVER_STEP_M = 25
# Barns and sheds stand in the fields beside the track: small ones count there. The game draws a house under 40 m2 in timber.
BARNS, BARN_AREA_M2, BARN_WITHIN_M = {"barn", "farm_auxiliary", "shed", "hut", "cabin"}, 12, 250
SKIP = {"no", "roof", "greenhouse", "carport", "bridge", "ruins", "construction"}


def number(text):
    try:
        return float(str(text).replace("m", "").split(";")[0])
    except ValueError:
        return None


def height(tags, area):
    if (h := number(tags.get("height"))) or (n := number(tags.get("building:levels"))):
        return h or n * 3 + 2.5
    if tags["building"] in ("church", "cathedral", "chapel"):
        return 14
    if tags["building"] in ("apartments", "office", "hospital"):
        return 14
    return 3.5 if area < 70 else 8.5 if area < 260 else 11 if area < 900 else 9


def kit_cells(name, to_map):
    """Ground cells under the houses that the kit of a stop already draws."""
    kit = json.loads((ROOT / f"public/stations/{name}.json").read_text())
    lat, lon = json.loads((ROOT / f"docs/landscape/stations/osm/{name}.json").read_text())["frame"]["origin"]
    b, ky = math.radians(kit["travelBearingDeg"]), 6371008.8 * math.pi / 180
    kx = ky * math.cos(math.radians(lat))
    cells = set()
    for row in kit["b"] + kit.get("e", []):
        p = np.array(row[1:], float).reshape(-1, 2)
        east, north = p[:, 0] * math.sin(b) - p[:, 1] * math.cos(b), p[:, 0] * math.cos(b) + p[:, 1] * math.sin(b)
        x, y = to_map(lon + east / kx, lat + north / ky)
        x, y = x / KIT_CELL_M, y / KIT_CELL_M
        x0, y0 = int(x.min()), int(y.min())
        img = Image.new("1", (int(x.max()) - x0 + 2, int(y.max()) - y0 + 2))
        ImageDraw.Draw(img).polygon(list(zip(x - x0, y - y0)), fill=1, outline=1)
        cells.update((x0 + i, y0 + j) for j, i in zip(*np.nonzero(np.asarray(img))))
    return cells


def box(x, y):
    """Smallest box around an outline, narrowed to the area of the outline."""
    area = abs(np.dot(x[:-1], y[1:]) - np.dot(x[1:], y[:-1])) / 2
    best = None
    for dx, dy in zip(np.diff(x), np.diff(y)):
        n = math.hypot(dx, dy)
        if n < 0.5:
            continue
        ux, uy = dx / n, dy / n
        u, v = x * ux + y * uy, y * ux - x * uy
        size = np.ptp(u) * np.ptp(v)
        if best is None or size < best[0]:
            best = size, ux, uy, (u.min() + u.max()) / 2, (v.min() + v.max()) / 2, np.ptp(u), np.ptp(v)
    if best is None or area < 1:
        return None
    size, ux, uy, um, vm, lu, lv = best
    if lv > lu:
        ux, uy, um, vm, lu, lv = -uy, ux, vm, -um, lv, lu
    return um * ux - vm * uy, um * uy + vm * ux, math.atan2(uy, ux), lu, lv * max(0.45, area / size), area


def river_runs(path, widths, to_map, le, ln, at, first_m, last_m, side_m, lead):
    """Named river centre lines in line coordinates: rows of [half width, along, right, along, right, ...]."""
    te, tn = np.gradient(le), np.gradient(ln)
    out = []
    for text in open(path):
        f = json.loads(text.lstrip("\x1e"))
        width = widths.get(f["properties"].get("name"))
        if not width:
            continue
        p = np.array(f["geometry"]["coordinates"])
        x, y = to_map(p[:, 0], p[:, 1])
        d = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]
        step = np.linspace(0, d[-1], int(d[-1] // RIVER_STEP_M) + 2)
        run, before = [width / 2], None
        for px, py in zip(np.interp(step, d, x), np.interp(step, d, y)):
            k = int(np.hypot(le - px, ln - py).argmin())
            t = math.hypot(te[k], tn[k])
            along = at[k] + ((px - le[k]) * te[k] + (py - ln[k]) * tn[k]) / t
            lat = ((px - le[k]) * tn[k] - (py - ln[k]) * te[k]) / t
            inside = first_m < along < last_m and abs(lat) < side_m
            # Inside a bend the nearest point of the line jumps: the run ends there.
            if not inside or (before is not None and abs(along - before) > 4 * RIVER_STEP_M):
                if len(run) > 4:
                    out.append(run)
                run = [width / 2]
            before = along if inside else None
            if inside:
                run += [int(round(along + lead)), int(round(lat))]
        if len(run) > 4:
            out.append(run)
    return sorted(out, key=lambda r: min(r[1::2]))


def main(name, profile, buildings, rivers=None):
    line = load_line(name)
    cfg, lead = line["towns"], line["leadM"]
    first_m, last_m, far_left, far_right = cfg["fromM"], cfg["toM"], cfg["farLeftM"], cfg["farRightM"]
    _, to_map = map_coordinates(line["epsg"])
    s = [r for r in json.load(gzip.open(profile))["samples"] if r[5] is not None]
    dist, e, n = (np.array([r[k] for r in s], float) for k in (0, 3, 4))
    at = np.arange(0, dist[-1], 10.0)
    le, ln = np.interp(at, dist, e), np.interp(at, dist, n)
    te, tn = np.gradient(le), np.gradient(ln)
    rows, twice, taken = [], 0, set().union(*(kit_cells(k, to_map) for k in (line["from"], line["to"])))
    for text in open(buildings):
        f = json.loads(text.lstrip("\x1e"))
        tags, g = f["properties"], f["geometry"]
        if tags.get("building", "no") in SKIP:
            continue
        ring = np.array(g["coordinates"][0][0] if g["type"] == "MultiPolygon" else g["coordinates"][0])
        x, y = to_map(ring[:, 0], ring[:, 1])
        r = np.hypot(le - x[0], ln - y[0])
        if r.min() > max(far_left, far_right) or not (b := box(x, y)):
            continue
        cx, cy, angle, lu, lv, area = b
        k = int(np.hypot(le - cx, ln - cy).argmin())
        t = math.hypot(te[k], tn[k])
        ux, uy = te[k] / t, tn[k] / t
        dx, dy = cx - le[k], cy - ln[k]
        along, lat = at[k] + dx * ux + dy * uy, dx * uy - dy * ux
        side = abs(lat)
        if not first_m < along < last_m or side > (far_right if lat > 0 else far_left):
            continue
        barn = tags["building"] in BARNS and side < BARN_WITHIN_M
        if area < (BARN_AREA_M2 if barn else NEAR_AREA_M2 if side < NEAR_M else FAR_AREA_M2):
            continue
        if (int(cx / KIT_CELL_M), int(cy / KIT_CELL_M)) in taken:
            twice += 1
            continue
        # Clockwise from the heading of the line, seen from above.
        turn = (math.atan2(uy, ux) - angle) % math.pi
        reach = abs(math.sin(turn)) * lu / 2 + abs(math.cos(turn)) * lv / 2
        if side - reach < (CLEAR_RIGHT_M if lat > 0 else CLEAR_LEFT_M):
            continue
        rows.append((along + lead, lat, turn, lu, lv, height(tags, area)))
    a = np.array(sorted(rows))
    first = a[0, 0]
    small = lambda v, unit: np.clip(np.round(v / unit), 1, 255).astype("u1")
    step = np.diff(np.round((a[:, 0] - first) / ALONG_M), prepend=0).astype(int)
    # A gap too long for one byte, as over a tunnel, takes rows without a house.
    fill = (step - 1).clip(0) // 255
    where = np.cumsum(fill + 1) - 1
    steps = np.full(where[-1] + 1, 255)
    steps[where] = step - 255 * fill
    spread = lambda v: np.bincount(where, v, len(steps)).astype(v.dtype)
    parts = [steps.astype("u1"), spread(np.round(a[:, 1] / SIDE_M).astype("<i2")).view("u1").reshape(-1, 2).T.ravel(),
             spread(np.floor(a[:, 2] / math.pi * 256).astype("u1")), *(spread(small(a[:, i], u)) for i, u in ((3, SIZE_M), (4, SIZE_M), (5, HEIGHT_M)))]
    text = base64.b64encode(b"".join(p.tobytes() for p in parts)).decode()
    water = river_runs(rivers, cfg["rivers"], to_map, le, ln, at, cfg.get("riversFromM", first_m), cfg.get("riversToM", last_m), max(far_left, far_right), lead) if rivers else []
    ts = f"""// Generated by tools/station-refs/legtowns.py. Rail: {line["railCredit"]}. Buildings: © OpenStreetMap contributors, ODbL 1.0.
export const TOWNS = {{
  firstM: {first:.2f}, alongM: {ALONG_M}, sideM: {SIDE_M}, sizeM: {SIZE_M}, heightM: {HEIGHT_M}, count: {len(steps)},
  data: '{text}'
}} as const
"""
    output(name, "towns").write_text(ts)
    if water:
        output(name, "rivers").write_text(f"""// Generated by tools/station-refs/legtowns.py. Rail: {line["railCredit"]}. Rivers: © OpenStreetMap contributors, ODbL 1.0.
/** Rivers beside the line: [half width, along, right of the line, along, right, ...] in metres. */
export const RIVERS: readonly (readonly number[])[] = {json.dumps(water, separators=(',', ':'))}
""")
    near = np.abs(a[:, 1]) < NEAR_M
    for k in range(first_m // 1000, last_m // 1000 + 1, 4):
        m = (a[:, 0] >= k * 1000) & (a[:, 0] < k * 1000 + 4000)
        print(k, "near", (m & near).sum(), "far left", (m & ~near & (a[:, 1] < 0)).sum(), "far right", (m & ~near & (a[:, 1] > 0)).sum())
    print(len(a), "houses", len(ts), "bytes,", twice, "left to the kits,", len(gzip.compress(ts.encode())), "gzip")


if __name__ == "__main__":
    main(*sys.argv[1:])
