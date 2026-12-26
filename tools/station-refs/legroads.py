"""Real streets beside an open line, as rows of points in line coordinates.

usage: legroads.py LINE PROFILE.json.gz ROADS.geojsonl

LINE and PROFILE are those of legscape.py; the result is src/generated/lines/<LINE>/roads.ts in the format of src/world/stations/legRoads.ts. ROADS holds the OSM streets and level crossings of the same extract:
  osmium tags-filter leg.osm.pbf w/highway n/railway=level_crossing -o roads.osm.pbf
  osmium export roads.osm.pbf --geometry-types=point,linestring -f geojsonseq -o ROADS.geojsonl
The station kits draw their own streets within KIT_M of a stop, and the bridges over the line with KIT_APPROACH_M of street behind each end.
legcrossings.py holds the streets that cross the line on the open part, with their heights: run it first, this file leaves them out.
A street goes on over a tunnel of the line and at a level crossing of the map. At every other place it stops at the bed,
also where it passes under the line: paint on the bed would read as a level crossing. Needs numpy, and pyproj outside Switzerland.
Then run node tools/station-refs/lib/lines.mjs, and bake the packs of both stops: their painted streets leave out what this file holds.
"""
import base64
import gzip
import json
import math
import sys
from collections import Counter, defaultdict

import numpy as np

from line import ROOT, load_line, map_coordinates, output

# Class of the station kits (ROAD_CODES in lib/kit.mjs). A ramp is a narrow street in one direction.
CLASSES = {"motorway": 0, "trunk": 1, "primary": 2, "secondary": 3, "tertiary": 4, "unclassified": 5, "residential": 6, "living_street": 7, "pedestrian": 8, "service": 9,
           "motorway_link": 5, "trunk_link": 5, "primary_link": 5, "secondary_link": 5, "tertiary_link": 5}
WIDTH_M = [16, 13, 11, 9.5, 8, 6.5, 6, 5, 6, 4]
SERVICE, SERVICE_WITHIN_M, SERVICE_SKIP = 9, 260, {"parking_aisle", "drive-through"}
DRIVEWAY_SKIP = {"driveway", "emergency_access", "parking"}
MARKED_CLASS = 4
ONEWAY, JUNCTION, OWN_WIDTH, BRIDGE = 16, 32, 64, 128
WIDTH_UNIT_M = 0.25
# `widths: mapped` in the line settings. Lane width by class, and the paved edge on both sides together. A motorway has its hard shoulder.
LANE_M, EDGE_M, MOTORWAY_EDGE_M = [3.75, 3.5, 3.5, 3.25, 3, 2.75], 0.5, 4
# Estimated, for a street without lanes and width on the map: two lanes for a marked class.
PLAIN_WIDTH_M = {5: 5, 6: 5.5, 7: 4.5, 8: 5, 9: 3.5, 11: 3}
# Farm and forest tracks, as far from the line as `tracksM` says. A paved one is a narrow service street. Bit 16 marks one of earth and grass.
TRACK = 11
PAVED, SOFT = {"asphalt", "concrete", "paved", "paving_stones", "concrete:plates"}, {"grass", "ground", "dirt", "earth", "mud", "sand"}
UNPAVED_GRAVEL = {"gravel", "unpaved", "compacted", "fine_gravel", "pebblestone", "crushed_limestone"}
KIT_M, KIT_LINE_M, KIT_APPROACH_M = 1986, 10450, 56
CLEAR_LEFT_M, CLEAR_RIGHT_M = 7, 11
# A street that comes this much too near and turns away again runs on beside the bed. It is not cut.
BESIDE_M = 3
PORTAL_M, BRIDGE_M, UNDER_M, CROSSING_M = 1, 12, 45, 30
SEARCH = 60
SAME_STREET_M, LAP_M = 1.6, 4
STEP_M, KEEP_M, FLAT_M, UNIT_M, MIN_M, LINK_M = 4, 60, 0.6, 0.5, 12, 1.5


def number(text):
    try:
        return float(str(text).split()[0].replace(",", "."))
    except ValueError:
        return 0


def width_of(tags, cls, separated_motorway=False):
    width, lanes = number(tags.get("width", 0)), int(number(tags.get("lanes", 0)))
    if 1.5 <= width <= 25 and cls:
        return width
    if cls in PLAIN_WIDTH_M and not (lanes and cls < SERVICE):
        return PLAIN_WIDTH_M[cls]
    ramp = tags["highway"].endswith("_link")
    lanes = lanes or (1 if ramp else 2)
    if separated_motorway and cls == 0 and not ramp:
        # Separate motorway carriageways (e.g. I-95): lanes * 3.5 m + 1.0 m narrow paved shoulder so parallel carriageways stay distinct.
        return lanes * 3.5 + 1.0
    if separated_motorway and ramp:
        return lanes * 3.5 + 1.0
    return lanes * (3.75 if ramp else LANE_M[min(cls, 5)]) + (MOTORWAY_EDGE_M if cls == 0 else 1.75 if ramp else EDGE_M)


def track_of(tags):
    surface, grade = tags.get("surface"), tags.get("tracktype")
    if surface in PAVED or surface is None and grade == "grade1":
        return SERVICE, False
    return TRACK, surface in SOFT or surface is None and grade in ("grade4", "grade5")


def key(p):
    return round(p[0], 6), round(p[1], 6)


def simplify(p):
    """Drops points on the line between their neighbours. A point stays every KEEP_M."""
    out, i = [0], 0
    while i < len(p) - 1:
        j = i + 1
        for k in range(i + 2, len(p)):
            d = p[k] - p[i]
            n = math.hypot(*d)
            q = p[i + 1:k] - p[i]
            if n > KEEP_M or (np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) > FLAT_M * n).any():
                break
            j = k
        out.append(j)
        i = j
    return out


def runs(keep):
    edges = np.flatnonzero(np.diff(np.concatenate([[0], keep.astype(int), [0]])))
    return zip(edges[::2], edges[1::2])


def covered(along, side, streets, bridge=False, cls=9):
    """Points that lie on a street of legcrossings.py and go along it. Both streets share LAP_M at its ends."""
    q, on = np.column_stack([along, side]), np.zeros(len(along), bool)
    if len(q) < 2:
        return on
    q_seg = np.diff(q, axis=0)
    q_len = np.maximum(np.hypot(*q_seg.T), 1e-9)
    q_dir = q_seg / q_len[:, None]
    for item in streets:
        if isinstance(item, tuple):
            s, kind, c_cls = item
            # An elevated bridge/viaduct road is never covered by a rail underpass or level crossing below it,
            # and a motorway/trunk is never covered by a lower-class ramp/street crossing beneath it.
            if bridge and kind in (1, 2):
                continue
            if cls <= 1 and c_cls > 1:
                continue
        else:
            s = item
        if (q.max(0) < s.min(0) - 2).any() or (q.min(0) > s.max(0) + 2).any():
            continue
        a, d = s[:-1], np.diff(s, axis=0)
        size = np.hypot(*d.T)
        t = np.clip(((q[:, None] - a) * d).sum(2) / np.maximum(size**2, 1e-9), 0, 1)
        off = np.hypot(*np.moveaxis(q[:, None] - a - d * t[..., None], 2, 0))
        near = off.argmin(1)
        run = np.concatenate([[0], np.cumsum(size)])
        at = run[near] + t[np.arange(len(q)), near] * size[near]
        same = (off.min(1) < SAME_STREET_M) & (at > LAP_M) & (at < run[-1] - LAP_M)
        # Require tangent alignment so an overpass/viaduct crossing over a diagonal/perpendicular street is never cut.
        s_dir = d[near[:-1]] / np.maximum(size[near[:-1]], 1e-9)[:, None]
        aligned = np.abs((q_dir * s_dir).sum(1)) > 0.85
        with_next = same[:-1] & same[1:] & aligned
        on |= np.concatenate([with_next, [False]]) | np.concatenate([[False], with_next])
    return on


def beside_bed(side, half, cls=9):
    """Moves each stretch of a street that only touches the clearance of the bed to its edge."""
    out = side.copy()
    for sign, bed_edge in ((1, CLEAR_RIGHT_M), (-1, CLEAR_LEFT_M)):
        clear = bed_edge + half
        # Parallel motorways/trunks that stay strictly on one side of the tracks (never entering the rail bed)
        # nudge cleanly to the clearance line instead of being chopped into a dead-end wall.
        min_keep = min(clear - BESIDE_M, bed_edge + 1.5) if cls <= 1 else clear - BESIDE_M
        away = side * sign
        for a, b in runs((np.abs(side) < clear) if sign > 0 else (away < clear) & (away > -CLEAR_RIGHT_M - half)):
            if away[a:b].min() >= min_keep:
                out[a:b] = sign * (clear + UNIT_M)
    return out


def main(name, profile, roads):
    from legcrossings import held

    line, streets = load_line(name), held(name, meta=True)
    cfg, lead = line["roads"], line["leadM"]
    _, to_map = map_coordinates(line["epsg"])
    data = json.load(gzip.open(profile))
    s = [r for r in data["samples"] if r[5] is not None]
    dist, e, n = (np.array([r[k] for r in s], float) for k in (0, 3, 4))
    at = np.arange(0, dist[-1], 5.0)
    le, ln = np.interp(at, dist, e), np.interp(at, dist, n)
    te, tn = np.gradient(le), np.gradient(ln)
    norm = np.hypot(te, tn)
    te, tn = te / norm, tn / norm
    stops = []
    for stop in (line["from"], line["to"]):
        lat, lon = json.loads((ROOT / f"docs/landscape/stations/osm/{stop}.json").read_text())["frame"]["origin"]
        stops.append(to_map(lon, lat))
    text = output(name, "profile").read_text()
    spans = {k: json.loads(text.split(f"export const {k}")[1].split("=", 1)[1].split("\n")[0]) for k in ("TUNNELS", "BRIDGES")}
    if line.get("crossings", {}).get("gradeSeparatedRoadsOnly"):
        # Only the separately baked underpasses cut through the bed. A bridge
        # tag alone cannot establish clearance for a street painted at grade.
        spans["BRIDGES"] = []
    reach = np.interp(at, *zip(*cfg["reachM"]))

    skip_service = SERVICE_SKIP | (DRIVEWAY_SKIP if cfg.get("skipDriveways") else set())
    separated_motorway = bool(line.get("crossings", {}).get("gradeSeparatedRoadsOnly")) and not cfg.get("hardShoulders")
    ways, seen, crossings = [], set(), []
    for row in open(roads):
        f = json.loads(row.lstrip("\x1e"))
        tags, g = f["properties"], f["geometry"]
        if g["type"] == "Point":
            if tags.get("railway") == "level_crossing":
                q = np.array(to_map(*g["coordinates"]))
                if np.hypot(le - q[0], ln - q[1]).min() < 8:
                    crossings.append(q)
            continue
        cls, soft = CLASSES.get(tags.get("highway")), False
        track = tags.get("highway") == "track" and "tracksM" in cfg
        if track:
            cls, soft = track_of(tags)
        elif cls in (5, 6, 9) and cfg.get("widths") == "mapped":
            surf = tags.get("surface")
            if surf in SOFT or surf in UNPAVED_GRAVEL:
                cls, soft = TRACK, surf in SOFT
        if cls is None or tags.get("area") == "yes" or tags.get("service") in skip_service or tags.get("covered") == "yes":
            continue
        c = np.array(g["coordinates"], float)
        x, y = to_map(c[:, 0], c[:, 1])
        near = np.hypot(le[::40] - x[len(x) // 2], ln[::40] - y[len(y) // 2]).min()
        if near > reach.max() + 3000:
            continue
        ident = (key(c[0]), key(c[-1]), len(c))
        if ident in seen:
            continue
        seen.add(ident)
        ways.append({"cls": cls, "track": track, "oneway": soft if cls == TRACK else tags.get("oneway") in ("yes", "1") or tags["highway"].startswith("motorway"),
                     "own": width_of(tags, cls, separated_motorway) if cfg.get("widths") == "mapped" else None, "bare": tags.get("lane_markings") == "no", "bridge": tags.get("bridge", "no") != "no", "tunnel": tags.get("tunnel", "no") != "no",
                     "ll": c, "p": np.column_stack([x, y])})

    # Where three or more arms meet, a marked street loses its paint for the width of the widest other arm.
    arms, widest = Counter(), defaultdict(list)
    for w in ways:
        for i, c in enumerate(w["ll"]):
            arms[key(c)] += 1 if i in (0, len(w["ll"]) - 1) else 2
            widest[key(c)].append(w)
    if cfg.get("skipDeadEndService"):
        ways = [w for w in ways if w["cls"] != SERVICE or (arms[key(w["ll"][0])] > 1 and arms[key(w["ll"][-1])] > 1)]

    def place(p):
        k = [int(np.hypot(le - p[0][0], ln - p[0][1]).argmin())]
        for q in p[1:]:
            i = max(0, k[-1] - SEARCH)
            k.append(i + int(np.hypot(le[i:k[-1] + SEARCH] - q[0], ln[i:k[-1] + SEARCH] - q[1]).argmin()))
        k = np.array(k)
        d = p - np.column_stack([le[k], ln[k]])
        return k, at[k] + d[:, 0] * te[k] + d[:, 1] * tn[k] + lead, d[:, 0] * tn[k] - d[:, 1] * te[k]

    prepared, approach, under_past = [], {}, []
    for w in ways:
        p, node = [w["p"][0]], [0]
        for a, b in zip(w["p"], w["p"][1:]):
            m = max(1, math.ceil(math.hypot(*(b - a)) / STEP_M))
            p += [a + (b - a) * k / m for k in range(1, m + 1)]
            node.append(len(p) - 1)
        p = np.array(p)
        k, along, side = place(p)
        keep = (np.abs(side) < reach[k]) & (k > 0) & (k < len(at) - 1) & (along > cfg["fromM"]) & (along < cfg["toM"])
        if not keep.any():
            continue
        half = (w["own"] or WIDTH_M[w["cls"]]) / 2
        radius = [np.hypot(p[:, 0] - sx, p[:, 1] - sy) for sx, sy in stops]
        for r in radius:
            keep &= r > KIT_M
        if w["track"]:
            keep &= np.abs(side) < cfg["tracksM"]
        elif w["cls"] == SERVICE:
            keep &= np.abs(side) < SERVICE_WITHIN_M
        side = beside_bed(side, half, w["cls"])
        past = at[k] + lead
        free = np.zeros(len(p), bool)
        for a, b in spans["TUNNELS"]:
            free |= (past > a + lead + PORTAL_M) & (past < b + lead - PORTAL_M)
        in_kit = min(r[len(r) // 2] for r in radius) < KIT_LINE_M
        run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        under = [] if w["bridge"] else [i for i in np.flatnonzero(side[:-1] * side[1:] <= 0) if abs(side[i]) < 8 and any(a + lead - BRIDGE_M < past[i] < b + lead + BRIDGE_M for a, b in spans["BRIDGES"])]
        # The map calls a short passage under the line a tunnel. Every other tunnel is out of sight.
        if w["tunnel"] and (not under or run[-1] > 2 * UNDER_M):
            continue
        w["bed"] = bed = (side < CLEAR_RIGHT_M + half) & (side > -CLEAR_LEFT_M - half) & ~free
        done = covered(along, side, streets, w["bridge"], w["cls"])
        keep &= ~done
        for p0, p1, s0, s1 in cfg.get("excludeBoxes", []):
            keep &= ~((along >= p0) & (along <= p1) & (side >= s0) & (side <= s1))
        w.update(pts=p, run=run, node=node, along=along, side=side, keep=keep)
        under_past += [(round(past[i]), w["tunnel"]) for i in under]
        crosses = w["bridge"] and bed.any() and side.min() < 0 < side.max()
        if crosses and not done.any():
            if in_kit:
                for q in (w["ll"][0], w["ll"][-1]):
                    approach[key(q)] = True
            w["keep"][:] = False
        prepared.append(w)

    for w in prepared:
        if not w["bridge"] and not w["tunnel"]:
            for q in crossings:
                w["bed"] &= np.hypot(*(w["pts"] - q).T) > CROSSING_M
        w["keep"] &= ~w["bed"]

    level = []
    for q in crossings:
        k = int(np.hypot(le - q[0], ln - q[1]).argmin())
        level.append(int(round(at[k] + (q[0] - le[k]) * te[k] + (q[1] - ln[k]) * tn[k] + lead)))

    rows, km = [], 0
    for w in prepared:
        p = w["pts"]
        run = w["run"]
        if not w["bridge"]:
            if key(w["ll"][0]) in approach:
                w["keep"] &= run > KIT_APPROACH_M
            if key(w["ll"][-1]) in approach:
                w["keep"] &= run < run[-1] - KIT_APPROACH_M
        plain = np.full(len(p), w["bare"])
        if w["cls"] <= MARKED_CLASS and not w["bare"]:
            for i, c in zip(w["node"], w["ll"]):
                others = [(o["own"] or WIDTH_M[o["cls"]]) / 2 for o in widest[key(c)] if o is not w and o["cls"] < SERVICE]
                if arms[key(c)] > 2 and others:
                    plain |= np.abs(run - run[i]) <= max(others) + 2
        for a, b in runs(w["keep"]):
            # A short way of the map between two others is a part of a street, not a scrap that the clearances left.
            link = a == 0 and b == len(p) and all(arms[key(c)] > 1 for c in (w["ll"][0], w["ll"][-1]))
            if run[b - 1] - run[a] < (LINK_M if link else MIN_M):
                continue
            cuts = [a, *(i for i in range(a + 1, b - 1) if plain[i] != plain[i + 1 if plain[i] else i - 1]), b - 1]
            cuts = sorted(set(cuts))
            for i, j in zip(cuts, cuts[1:]):
                part = np.arange(i, j + 1)
                pick = part[simplify(p[part])]
                head = w["cls"] + (ONEWAY if w["oneway"] else 0) + (JUNCTION if plain[(i + j) // 2] else 0) + (BRIDGE if w["bridge"] else 0)
                if w["own"]:
                    head += OWN_WIDTH + (min(255, round(w["own"] / WIDTH_UNIT_M)) << 8)
                rows.append((head, [(round(w["along"][q] / UNIT_M), round(w["side"][q] / UNIT_M)) for q in pick]))
            km += (run[b - 1] - run[a]) / 1000

    parts = []
    for head, pts in rows:
        out = [[pts[0]]]
        for a, b in zip(pts, pts[1:]):
            # On the inner side of a bend two near points can lie far apart along the line: a new row starts there.
            if max(abs(b[0] - a[0]), abs(b[1] - a[1])) > 127:
                out.append([b])
                continue
            if len(out[-1]) == 255:
                out.append([a])
            out[-1].append(b)
        parts += [(head, q) for q in out if len(q) > 1]
    parts.sort(key=lambda q: q[1][0][0])
    first = last = parts[0][1][0][0]
    raw = bytearray()
    for head, pts in parts:
        gap, last = pts[0][0] - last, pts[0][0]
        raw += bytes([head & 255, *([head >> 8] if head & OWN_WIDTH else []), len(pts)]) + gap.to_bytes(2, "little") + pts[0][1].to_bytes(2, "little", signed=True)
        for a, b in zip(pts, pts[1:]):
            raw += bytes([(b[0] - a[0]) & 255, (b[1] - a[1]) & 255])
    ts = f"""// Generated by tools/station-refs/legroads.py. Rail: {line["railCredit"]}. Streets: © OpenStreetMap contributors, ODbL 1.0.
export const ROADS = {{
  firstM: {first * UNIT_M:.1f}, alongM: {UNIT_M}, sideM: {UNIT_M},
  data: '{base64.b64encode(raw).decode()}',
  levelM: {json.dumps(sorted(level), separators=(',', ':'))}
}} as const
"""
    output(name, "roads").write_text(ts)
    print(len(parts), "rows,", round(km), "km,", len(ts) // 1024, "KB,", len(gzip.compress(ts.encode())) // 1024, "KB gzip;", len(approach) // 2, "bridges left to the kits; streets under the line at", sorted(under_past), "level crossings:", len(crossings))


if __name__ == "__main__":
    main(*sys.argv[1:])
