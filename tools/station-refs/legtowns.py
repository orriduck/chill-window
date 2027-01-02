"""Real houses beside an open line, as oriented boxes in line coordinates.

usage: legtowns.py LINE PROFILE.json.gz BUILDINGS.geojsonl [RIVERS.geojsonl] [--buildings-supplement overture] [--overture-release 2026-12-16.0]

LINE and PROFILE are those of legscape.py; the result is src/generated/lines/<LINE>/towns.ts. BUILDINGS holds the OSM building outlines of the same extract:
  osmium tags-filter leg.osm.pbf a/building -o bld.osm.pbf
  osmium export bld.osm.pbf --geometry-types=polygon -f geojsonseq -o BUILDINGS.geojsonl
RIVERS holds the OSM river centre lines (w/waterway=river). Those that `towns.rivers` of LINE names with a width go into rivers.ts beside it, between `riversFromM` and `riversToM`, up to `riversSideM` beside the line: a station kit draws its own mapped water up to 10.5 km from the stop.
Close to the line every house stays. Far from it only the larger ones do. Houses of the station kits are left out. Needs numpy and pillow, and pyproj outside Switzerland.
With `buildingTags`, and `widths: mapped` for the streets, it reads roads.ts and crossings.ts of the line: run it after legroads.py.
Then run node tools/station-refs/lib/lines.mjs.
"""
import base64
import gzip
import json
import math
import sys

import numpy as np
from PIL import Image, ImageDraw

from line import with_scenery_registration, ROOT, load_line, map_coordinates, output, river_width

KIT_CELL_M = 4
NEAR_M = 750
NEAR_AREA_M2, FAR_AREA_M2 = 45, 130
CLEAR_LEFT_M, CLEAR_RIGHT_M = 9, 13
ALONG_M, SIDE_M, SIZE_M, HEIGHT_M = 1.25, 0.25, 0.5, 0.5
RIVER_STEP_M = 25
COARSE = 20
# A house with wings, of at least this area and this near, is drawn as up to so many boxes.
WINGS_MOST, WINGS_WITHIN_M, WINGS_FROM_M2 = 4, 600, 90
WING_FILL, WING_GAIN, WING_MIN_M, WING_AREA_M2 = 0.85, 0.08, 2.5, 18
# A wall that the map puts on the asphalt of a drawn street moves back to STREET_CLEAR_M beside it.
STREET_STEP_M, STREET_CELL_M, STREET_CLEAR_M, ROAD_UNIT_M = 1, 16, 0.3, 0.5
TRIM_MOST, TRIM_KEEP_M, TRIMS = 0.35, 3, 12
# A house this far out that would lose too much moves off the asphalt as a whole, at most this far.
SHIFT_FROM_M, SHIFT_MOST_M = 150, 12
# Bit 7 of the flags: a wing, which has the colours of the house beside it. LARGE_M2: a house without a roof tag over this is flat, as in buildTownHouse.
WING, FLAT, LARGE_M2 = 128, 1, 420
# Barns and sheds stand in the fields beside the track: small ones count there. The game draws a house under 40 m2 in timber.
BARNS, BARN_AREA_M2, BARN_WITHIN_M = {"barn", "farm_auxiliary", "shed", "hut", "cabin"}, 12, 250
SKIP = {"no", "roof", "greenhouse", "carport", "bridge", "ruins", "construction"}
HOUSE_TYPES = {"house", "detached", "semidetached_house", "residential", "bungalow", "farm", "cabin"}
MULTI_TYPES = {"apartments", "terrace", "dormitory", "hotel"}
COMM_TYPES = {"commercial", "retail", "office", "supermarket", "mall", "bank"}
IND_TYPES = {"industrial", "warehouse", "manufacture", "factory", "hangar", "storage_tank"}
UTIL_TYPES = {"garage", "garages", "shed", "barn", "farm_auxiliary", "hut", "static_caravan"}
CIVIC_TYPES = {"church", "cathedral", "chapel", "school", "university", "hospital", "public", "civic", "train_station"}
ROOF_FLAT = {"flat"}
ROOF_GABLED = {"gabled", "gambrel", "saltbox", "double_saltbox", "skillion"}
ROOF_HIPPED = {"hipped", "pyramidal", "half-hipped", "mansard", "quadruple_saltbox", "hipped-and-gabled"}
MAT_BRICK = {"brick", "stone", "sandstone", "limestone", "masonry"}
MAT_WOOD = {"wood", "vinyl", "plaster", "stucco", "clapboard", "timber_framing"}
MAT_CONCRETE = {"concrete", "metal", "glass", "cement_block", "steel", "panel"}


def number(text):
    try:
        return float(str(text).replace("m", "").split(";")[0])
    except ValueError:
        return None


def building_flags(tags):
    """Packs real OSM building/roof/material tags into 1 byte: bits 0..1 roof, 2..4 kind, 5..6 mat. Bit 7 marks a wing."""
    b = str(tags.get("building", "yes")).lower()
    rs = str(tags.get("roof:shape", "")).lower()
    bm = str(tags.get("building:material", "")).lower()
    kind = (1 if b in HOUSE_TYPES else 2 if b in MULTI_TYPES else 3 if b in COMM_TYPES else
            4 if b in IND_TYPES else 5 if b in UTIL_TYPES else 6 if b in CIVIC_TYPES else 0)
    if rs in ROOF_FLAT:
        roof = 1
    elif rs in ROOF_GABLED:
        roof = 2
    elif rs in ROOF_HIPPED:
        roof = 3
    elif kind in (3, 4):
        roof = 1
    elif kind in (1, 5):
        roof = 2
    else:
        roof = 0
    mat = 1 if bm in MAT_BRICK else 2 if bm in MAT_WOOD else 3 if bm in MAT_CONCRETE else 0
    return roof | (kind << 2) | (mat << 5)


def height(tags, area, use_tags=False):
    if (h := number(tags.get("height"))) or (n := number(tags.get("building:levels"))):
        return max(2.5, min(120.0, h or n * 3 + 2.5))
    b = str(tags.get("building", "yes")).lower()
    if b in ("church", "cathedral", "chapel"):
        return 14
    if b in ("apartments", "office", "hospital", "hotel", "dormitory"):
        return 14
    if use_tags:
        if b in ("garage", "garages", "shed", "hut", "static_caravan"):
            return 3.5
        if b in ("barn", "farm_auxiliary", "cabin"):
            return 5.0
        if b in HOUSE_TYPES:
            return 6.0 if area < 75 else 7.5 if area < 160 else 8.5
        if b in ("industrial", "warehouse", "retail", "supermarket", "commercial"):
            return 7.0 if area < 400 else 8.5
        if b in ("school", "university", "public", "civic"):
            return 10.5
        return 3.5 if area < 45 else 6.5 if area < 90 else 8.0 if area < 260 else 9.5 if area < 900 else 9.0
    return 3.5 if area < 70 else 8.5 if area < 260 else 11 if area < 900 else 9


def kit_cells(name, to_map):
    """Ground cells under the houses that the kit of a stop already draws."""
    kit_path = ROOT / f"public/stations/{name}.json"
    if not kit_path.exists():
        return set()
    kit = json.loads(kit_path.read_text())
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


def area_of(p):
    x, y = p[:, 0], p[:, 1]
    return abs(np.dot(x, np.roll(y, -1)) - np.dot(np.roll(x, -1), y)) / 2


def half(p, axis, at, low):
    """The part of an outline on one side of a cut."""
    out, side = [], (at - p[:, axis]) * (1 if low else -1)
    for i in range(len(p)):
        j = (i + 1) % len(p)
        if side[i] >= 0:
            out.append(p[i])
        if side[i] * side[j] < 0:
            out.append(p[i] + (p[j] - p[i]) * (side[i] / (side[i] - side[j])))
    return np.array(out).reshape(-1, 2)


def wings(p, most):
    """Cuts an outline that fills its box badly, as an L or a U does, into at most `most` parts that fill theirs."""
    size = np.prod(np.ptp(p, axis=0))
    if most < 2 or area_of(p) > WING_FILL * size:
        return [p]
    best = None
    for axis in (0, 1):
        for at in np.unique(np.round(p[:, axis], 1)):
            parts = [half(p, axis, at, low) for low in (True, False)]
            if any(len(q) < 3 or np.ptp(q, axis=0).min() < WING_MIN_M or area_of(q) < WING_AREA_M2 for q in parts):
                continue
            left = sum(np.prod(np.ptp(q, axis=0)) for q in parts)
            if best is None or left < best[0]:
                best = left, parts
    if best is None or best[0] > size * (1 - WING_GAIN):
        return [p]
    first = wings(best[1][0], most - 1)
    return first + wings(best[1][1], most - len(first))


def boxes(x, y, split):
    """Boxes over an outline along its best axes, each narrowed to the area of its part around the middle of it: [(east, north, angle, length, width)], the largest first."""
    p = np.column_stack([x, y])[:-1]
    area, best = area_of(p), None
    for dx, dy in zip(np.diff(x), np.diff(y)):
        n = math.hypot(dx, dy)
        if n < 0.5:
            continue
        ux, uy = dx / n, dy / n
        size = np.ptp(x * ux + y * uy) * np.ptp(y * ux - x * uy)
        if best is None or size < best[0]:
            best = size, ux, uy
    if best is None or area < 1:
        return [], area
    _, ux, uy = best
    out = []
    for q in wings(np.column_stack([p[:, 0] * ux + p[:, 1] * uy, p[:, 1] * ux - p[:, 0] * uy]), WINGS_MOST if split else 1):
        low, span = q.min(axis=0), np.ptp(q, axis=0)
        part, wide = area_of(q), int(span[1] > span[0])
        r, s = q - low, np.roll(q - low, -1, axis=0)
        cross = r[:, 0] * s[:, 1] - s[:, 0] * r[:, 1]
        centre, slim = ((r + s) * cross[:, None]).sum(axis=0) / (3 * cross.sum()), 1 - wide
        width = span[slim] * max(0.45, part / np.prod(span))
        mid = low + span / 2
        mid[slim] = low[slim] + np.clip(centre[slim], width / 2, span[slim] - width / 2)
        angle = math.atan2(uy, ux) + wide * math.pi / 2
        out.append((mid[0] * ux - mid[1] * uy, mid[0] * uy + mid[1] * ux, angle, span[wide], width))
    return sorted(out, key=lambda b: -b[3] * b[4]), area


def drawn_streets(name):
    """Points every STREET_STEP_M along the streets of roads.ts and crossings.ts, by cell: metres along the game line, metres to the right, half width."""
    from legcrossings import held

    text = output(name, "roads").read_text()
    first = float(text.split("firstM: ")[1].split(",")[0])
    raw, i, start, ways = base64.b64decode(text.split("data: '")[1].split("'")[0]), 0, 0, []
    while i < len(raw):
        own = raw[i] & 64
        half = raw[i + 1] / 8 if own else 0
        i += 1 if own else 0
        n = raw[i + 1]
        start += int.from_bytes(raw[i + 2:i + 4], "little")
        side = int.from_bytes(raw[i + 4:i + 6], "little", signed=True)
        steps = np.frombuffer(raw[i + 6:i + 6 + 2 * (n - 1)], np.int8).reshape(-1, 2).astype(int)
        if half:
            ways.append((np.cumsum(np.vstack([[start, side], steps]), axis=0) * ROAD_UNIT_M + [first, 0], half))
        i += 6 + 2 * (n - 1)
    # Direct rows use absolute metres and the same width byte as packed roads.
    if "  direct: " in text:
        for head, width, *coords in json.loads(text.split("  direct: ")[1].splitlines()[0].rstrip(",")):
            if head & 64 and width:
                ways.append((np.array(coords).reshape(-1, 2), width / 8))
    ways += [(p, half) for p, half in held(name, True)]
    out = []
    for p, half in ways:
        run = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        at = np.linspace(0, run[-1], max(2, round(run[-1] / STREET_STEP_M) + 1))
        out.append(np.column_stack([np.interp(at, run, p[:, 0]), np.interp(at, run, p[:, 1]), np.full(len(at), half)]))
    if not out:
        return {}
    points = np.vstack(out)
    cell = np.floor(points[:, :2] / STREET_CELL_M).astype(int)
    order = np.lexsort(cell.T)
    points, cell = points[order], cell[order]
    cuts = np.flatnonzero(np.any(np.diff(cell, axis=0), axis=1)) + 1
    return {tuple(c[0]): p for c, p in zip(np.split(cell, cuts), np.split(points, cuts))}


def off_streets(streets, along, lat, turn, lu, lv):
    """Moves the walls of a box off the asphalt. Where that costs more than TRIM_MOST of its area, a far box moves as a whole and a near one stays: the street really runs in there."""
    reach = math.hypot(lu, lv) / 2 + 12
    a0, a1, b0, b1 = (math.floor(v / STREET_CELL_M) for v in (along - reach, along + reach, lat - reach, lat + reach))
    near = [streets[c] for a in range(a0, a1 + 1) for b in range(b0, b1 + 1) if (c := (a, b)) in streets]
    same = along, lat, lu, lv
    if not near:
        return same
    p = np.vstack(near)
    c, s = math.cos(turn), math.sin(turn)
    u, v, half = (p[:, 0] - along) * c + (p[:, 1] - lat) * s, (p[:, 1] - lat) * c - (p[:, 0] - along) * s, p[:, 2] + STREET_CLEAR_M
    box = [-lu / 2, lu / 2, -lv / 2, lv / 2]

    def shifted():
        um = vm = 0.0
        for _ in range(TRIMS if abs(lat) > SHIFT_FROM_M else 0):
            du, dv = np.abs(u - um) - lu / 2, np.abs(v - vm) - lv / 2
            depth = half - np.where((du > 0) & (dv > 0), np.hypot(du, dv), np.maximum(du, dv))
            k = int(depth.argmax())
            if depth[k] < 0.05:
                return along + um * c - vm * s, lat + um * s + vm * c, lu, lv
            if du[k] > dv[k]:
                um += math.copysign(half[k] - du[k], um - u[k])
            else:
                vm += math.copysign(half[k] - dv[k], vm - v[k])
            if math.hypot(um, vm) > SHIFT_MOST_M:
                break
        return same

    for _ in range(TRIMS):
        du, dv = np.maximum(box[0] - u, u - box[1]), np.maximum(box[2] - v, v - box[3])
        depth = half - np.where((du > 0) & (dv > 0), np.hypot(du, dv), np.maximum(du, dv))
        k = int(depth.argmax())
        if depth[k] < 0.05:
            wide, deep = box[1] - box[0], box[3] - box[2]
            um, vm = (box[0] + box[1]) / 2, (box[2] + box[3]) / 2
            return (along + um * c - vm * s, lat + um * s + vm * c, wide, deep) if wide * deep > (1 - TRIM_MOST) * lu * lv and min(wide, deep) > TRIM_KEEP_M else shifted()
        moves = [(u[k] + half[k] - box[0]) / (box[1] - box[0]), (box[1] - u[k] + half[k]) / (box[1] - box[0]),
                 (v[k] + half[k] - box[2]) / (box[3] - box[2]), (box[3] - v[k] + half[k]) / (box[3] - box[2])]
        side = int(np.argmin(moves))
        if moves[side] > TRIM_MOST:
            return shifted()
        box[side] = (u if side < 2 else v)[k] + half[k] * (1 if side % 2 == 0 else -1)
    return shifted()


def river_runs(path, towns, to_map, le, ln, at, first_m, last_m, side_m, lead):
    """Named river centre lines in line coordinates: rows of [half width, along, right, along, right, ...]."""
    te, tn = np.gradient(le), np.gradient(ln)
    out = []
    for text in open(path):
        f = json.loads(text.lstrip("\x1e"))
        name = f["properties"].get("name")
        if not towns["rivers"].get(name):
            continue
        p = np.array(f["geometry"]["coordinates"])
        x, y = to_map(p[:, 0], p[:, 1])
        d = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]
        step = np.linspace(0, d[-1], int(d[-1] // RIVER_STEP_M) + 2)
        run, before = [], None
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
                run = []
            before = along if inside else None
            if inside:
                half = river_width(towns, name, along) / 2
                # Each run has one width and the renderer lengthens both ends.
                # Put changes in gaps outside the corridor, never across a visible run.
                if not run:
                    run.append(half)
                elif run[0] != half:
                    raise ValueError(f"{name}: width changes inside a continuous reach at {along:.0f} m")
                run += [int(round(along + lead)), int(round(lat))]
        if len(run) > 4:
            out.append(run)
    return sorted(out, key=lambda r: min(r[1::2]))


DEFAULT_OVERTURE_RELEASE = "2026-12-16.0"


def buildings_credit(supplement=None, release=DEFAULT_OVERTURE_RELEASE):
    if supplement == "overture":
        return (
            f"Overture Maps Foundation (overturemaps.org, release {release}, ODbL 1.0); "
            "© OpenStreetMap contributors (ODbL 1.0); "
            "Microsoft ML Buildings (ODbL 1.0); "
            "Esri Community Maps contributors (CC BY 4.0); "
            "USGS 3DEP (Public Domain)."
        )
    if supplement:
        raise ValueError(f"unsupported buildings supplement: {supplement}")
    return "© OpenStreetMap contributors, ODbL 1.0."


def main(name, profile, buildings, rivers=None, *, buildings_supplement=None, overture_release=DEFAULT_OVERTURE_RELEASE):
    line = load_line(name)
    cfg, lead = line["towns"], line["leadM"]
    first_m, last_m, far_left, far_right = cfg["fromM"], cfg["toM"], cfg["farLeftM"], cfg["farRightM"]
    _, to_map = map_coordinates(line["epsg"])
    s = [r for r in json.load(gzip.open(profile))["samples"] if r[5] is not None]
    dist, e, n = (np.array([r[k] for r in s], float) for k in (0, 3, 4))
    at = np.arange(0, dist[-1], 10.0)
    le, ln = np.interp(at, dist, e), np.interp(at, dist, n)
    te, tn = np.gradient(le), np.gradient(ln)
    use_tags = bool(cfg.get("buildingTags"))
    streets = drawn_streets(name) if use_tags and line["roads"].get("widths") == "mapped" else None
    rows, twice, extra, taken = [], 0, 0, set().union(*(kit_cells(k, to_map) for k in (line["from"], line["to"])))
    for text in open(buildings):
        f = json.loads(text.lstrip("\x1e"))
        tags, g = f["properties"], f["geometry"]
        if tags.get("building", "no") in SKIP:
            continue
        ring = np.array(g["coordinates"][0][0] if g["type"] == "MultiPolygon" else g["coordinates"][0])
        x, y = to_map(ring[:, 0], ring[:, 1])
        if np.hypot(le[::COARSE] - x[0], ln[::COARSE] - y[0]).min() > max(far_left, far_right) + 10 * COARSE:
            continue
        r = np.hypot(le - x[0], ln - y[0])
        if r.min() > max(far_left, far_right):
            continue
        found, area = boxes(x, y, use_tags and r.min() < WINGS_WITHIN_M and area_of(np.column_stack([x, y])[:-1]) > WINGS_FROM_M2)
        if not found:
            continue
        if (int(found[0][0] / KIT_CELL_M), int(found[0][1] / KIT_CELL_M)) in taken:
            twice += 1
            continue
        flags = building_flags(tags) if use_tags else 0
        if len(found) > 1 and not flags & 3 and area > LARGE_M2:
            flags |= FLAT
        tall, drawn = height(tags, area, use_tags), 0
        for cx, cy, angle, lu, lv in found:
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
            # Clockwise from the heading of the line, seen from above.
            turn = (math.atan2(uy, ux) - angle) % math.pi
            reach = abs(math.sin(turn)) * lu / 2 + abs(math.cos(turn)) * lv / 2
            if side - reach < (CLEAR_RIGHT_M if lat > 0 else CLEAR_LEFT_M):
                continue
            along += lead
            if streets and side < WINGS_WITHIN_M + 50:
                along, lat, lu, lv = off_streets(streets, along, lat, turn, lu, lv)
                if lv > lu:
                    turn, lu, lv = (turn + math.pi / 2) % math.pi, lv, lu
            rows.append((along, lat, turn, lu, lv, tall, flags | (WING if drawn else 0)))
            drawn += 1
        extra += max(0, drawn - 1)
    # In sparsely mapped corridors the two kits can own every building.
    # A zero-count table still loads the leg's roads without an invented house.
    if not rows and not cfg.get("allowEmpty"):
        raise ValueError(f"{name}: no buildings outside the kits, verify the extract")
    a = np.array(sorted(rows)).reshape(-1, 7)
    first = a[0, 0] if rows else 0
    small = lambda v, unit: np.clip(np.round(v / unit), 1, 255).astype("u1")
    step = np.diff(np.round((a[:, 0] - first) / ALONG_M), prepend=0).astype(int)
    # A gap too long for one byte, as over a tunnel, takes rows without a house.
    fill = (step - 1).clip(0) // 255
    where = np.cumsum(fill + 1) - 1
    steps = np.full(where[-1] + 1 if rows else 0, 255)
    steps[where] = step - 255 * fill
    spread = lambda v: np.bincount(where, v, len(steps)).astype(v.dtype)
    parts = [steps.astype("u1"), spread(np.round(a[:, 1] / SIDE_M).astype("<i2")).view("u1").reshape(-1, 2).T.ravel(),
             spread(np.floor(a[:, 2] / math.pi * 256).astype("u1")), *(spread(small(a[:, i], u)) for i, u in ((3, SIZE_M), (4, SIZE_M), (5, HEIGHT_M)))]
    text = base64.b64encode(b"".join(p.tobytes() for p in parts)).decode()
    flags_line = f"\n  flags: '{base64.b64encode(spread(a[:, 6].astype('u1')).tobytes()).decode()}'," if use_tags else ""
    water = river_runs(rivers, cfg, to_map, le, ln, at, cfg.get("riversFromM", first_m), cfg.get("riversToM", last_m), cfg.get("riversSideM", max(far_left, far_right)), lead) if rivers else []
    credit = buildings_credit(buildings_supplement, overture_release)
    ts = f"""// Generated by tools/station-refs/legtowns.py. Rail: {line["railCredit"]}. Buildings: {credit}
export const TOWNS = {{
  firstM: {first:.2f}, alongM: {ALONG_M}, sideM: {SIDE_M}, sizeM: {SIZE_M}, heightM: {HEIGHT_M}, count: {len(steps)},{flags_line}
  data: '{text}'
}} as const
"""
    output(name, "towns").write_text(with_scenery_registration(ts, line))
    if water:
        output(name, "rivers").write_text(f"""// Generated by tools/station-refs/legtowns.py. Rail: {line["railCredit"]}. Rivers: © OpenStreetMap contributors, ODbL 1.0.
/** Rivers beside the line: [half width, along, right of the line, along, right, ...] in metres. */
export const RIVERS: readonly (readonly number[])[] = {json.dumps(water, separators=(',', ':'))}
""")
    near = np.abs(a[:, 1]) < NEAR_M
    for k in range(first_m // 1000, last_m // 1000 + 1, 4):
        m = (a[:, 0] >= k * 1000) & (a[:, 0] < k * 1000 + 4000)
        print(k, "near", (m & near).sum(), "far left", (m & ~near & (a[:, 1] < 0)).sum(), "far right", (m & ~near & (a[:, 1] > 0)).sum())
    print(len(a) - extra, "houses,", extra, "wings,", len(ts), "bytes,", twice, "left to the kits,", len(gzip.compress(ts.encode())), "gzip")


def parse_cli(argv):
    positional, supplement, release = [], None, DEFAULT_OVERTURE_RELEASE
    i = 0
    while i < len(argv):
        if argv[i] == "--buildings-supplement" and i + 1 < len(argv):
            supplement = argv[i + 1]
            i += 2
        elif argv[i] == "--overture-release" and i + 1 < len(argv):
            release = argv[i + 1]
            i += 2
        else:
            positional.append(argv[i])
            i += 1
    if len(positional) not in (3, 4):
        raise SystemExit("usage: legtowns.py LINE PROFILE.json.gz BUILDINGS.geojsonl [RIVERS.geojsonl] [--buildings-supplement overture] [--overture-release 2026-12-16.0]")
    return positional, supplement, release


if __name__ == "__main__":
    pos, sup, rel = parse_cli(sys.argv[1:])
    main(*pos, buildings_supplement=sup, overture_release=rel)
