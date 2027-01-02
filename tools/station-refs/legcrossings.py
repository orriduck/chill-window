# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""Streets, paths and streams that cross an open line, with their surveyed heights.

usage: uv run tools/station-refs/legcrossings.py LINE PROFILE.json.gz ROADS.geojsonl WATER.geojsonl [FROM:TO,...]

LINE, PROFILE and ROADS are those of legroads.py. WATER holds the streams of the same extract:
  osmium tags-filter leg.osm.pbf w/waterway=river,stream,canal -o water.osm.pbf
  osmium export water.osm.pbf --geometry-types=linestring -f geojsonseq -o WATER.geojsonl
The result is src/generated/lines/<LINE>/crossings.ts in the format of src/world/crossings.ts. The map says what crosses; fine ground tiles
(`crossings` in lines/<LINE>.json: source, fromM, toM) say how high. A deck lies on a straight line between its two ends, because the ground
model leaves bridges out. `closedSubways` holds foot tunnels too low to show open beside a lake: only their stair houses stand. `subways` holds the ranges with foot tunnels that have no bridge in the survey, `streetMouths` those with street
tunnels beside the line (and the way from there, along the line and to the right, to the street of the station kit): where the ground does not fall to them, they get a mouth in the slope or a stair house (MOUTHS). Run legroads.py after it: it leaves out the streets that this file holds, then lines.mjs.
"""
import base64
import gzip
import importlib
import json
import math
import sys
from collections import defaultdict

import numpy as np

from legroads import CLASSES, MARKED_CLASS, WIDTH_M, highway_of, keep_apart, key, number, separate_split, width_of
from line import with_scenery_registration, ROOT, load_line, map_coordinates, output, river_width

OVER, UNDER, LEVEL, WATER = 0, 1, 2, 3
PATHS = {"footway": 1.5, "cycleway": 1.75, "path": 1.25, "track": 1.75, "steps": 1.25}
PATH_CLASS = 11
REACH_M, SIDE_M, STEP_M = 150, 140, 5
SAME_M = 11
TUNNEL_MIN_M = 45
# The wires of the game hang higher than the Swiss ones: a deck over them needs this height, and its ramps start this far away.
DECK_MIN_M, DECK_RAMP_M = 6.75, 70
# The ends of a deck stand outside the bed of both tracks.
DECK_LEFT_M, DECK_RIGHT_M = -8, 12.5
# A footbridge that ends lower than this has stairs, whose shape the ground model does not show.
STAIRS_M, STAIRS_REACH_M, STAIR_TRACK_M = 4.5, 16, 3.4
# A culvert or passage with less height than this is not drawn.
UNDER_MIN_M = 1.6
# Height from a street under the line to the rail: the deck of the bridge and the headroom of a van.
PASSAGE_M = 3.3
# A street falls at most this much from one side of the bed to the other.
UNDER_FALL_M = 1.2
# From this class on, a street under the line ends where the ground beside it rises or falls this much within two steps.
CLIFF_CLASS, CLIFF_M = 9, 3
# A foot tunnel comes out in the open where its end lies this low, this near the bed, and the path stays below the rail behind it.
LOW_M, LOW_AFTER_M, LOW_REACH_M, LOW_RUN_M = 1.6, 1.2, 12, 8
STREET_MOUTH, STAIR_HOUSE = 0, 1
STAIR_LEFT_M, STAIR_RIGHT_M, STAIR_CLEAR_M = -12, 16, 5
# A street tunnel has a mouth where the ground rises this much within this distance behind it.
MOUTH_RISE_M, MOUTH_BACK_M, MOUTH_SIDE_M = 3.5, 8, 350
WATER_HALF_M = {"river": 5, "canal": 3, "stream": 1.5}
# Tracks of a station kit this far beside a running track, over this length, share its bridge.
YARD_FROM_M, YARD_TO_M, YARD_ALONG_M, TRACK_2_M = 1.5, 9, 25, 4.2
# A pier stands this far from the middle of a yard track and of a running track, this far from the ends of its deck, and at most this far from the next one.
PIER_TRACK_M, PIER_LINE_M, PIER_END_M, PIER_PITCH_M = 2.1, 5.4, 5, 21
EARTH_DEGREE_M = math.radians(6371008.8)
UNIT_M, HEIGHT_M, HALF_UNIT_M = 0.5, 0.1, 0.25
# A point on the line between its neighbours is left out, up to this error in the plan and in the height, and this distance.
FLAT_M, EVEN_M, KEEP_M = 0.35, 0.12, 60
# The largest height from one point to the next that `encode` can hold.
STEP_UP_M = 12


def read(path):
    for row in open(path):
        f = json.loads(row.lstrip("\x1e"))
        if f["geometry"]["type"] != "LineString":
            continue
        yield f["properties"], np.array(f["geometry"]["coordinates"], float)


class Line:
    def __init__(self, name, profile):
        self.cfg = load_line(name)
        data = json.load(gzip.open(profile))
        s = [r for r in data["samples"] if r[5] is not None]
        dist, e, n, z = (np.array([r[k] for r in s], float) for k in (0, 3, 4, 5))
        self.at = np.arange(0, dist[-1], 5.0)
        self.e, self.n, self.z = (np.interp(self.at, dist, v) for v in (e, n, z))
        # Smooth the tangent vector over +/-20 m so discrete profile vertices on sharp rail curves
        # never produce +/-7 m sawtooth projection kinks at +/-100 m lateral highway ramps (e.g. Kennedy).
        te, tn = np.gradient(self.e), np.gradient(self.n)
        kern = np.exp(-0.5 * (np.arange(-6, 7) / 2.5) ** 2)
        kern /= kern.sum()
        te = np.convolve(np.pad(te, 6, mode="edge"), kern, mode="valid")
        tn = np.convolve(np.pad(tn, 6, mode="edge"), kern, mode="valid")
        norm = np.hypot(te, tn)
        self.te, self.tn = te / norm, tn / norm
        text = output(name, "profile").read_text()
        self.tunnels, self.bridges = (json.loads(text.split(f"export const {k}")[1].split("=", 1)[1].split("\n")[0]) for k in ("TUNNELS", "BRIDGES"))

    def place(self, p, near=None):
        """(surveyed distance, metres to the right, rail height) of map points, each near the one before."""
        out, k = [], near
        n_at = len(self.at)
        for q in p:
            lo, hi = (0, n_at) if k is None else (max(0, k - 60), min(n_at, k + 60))
            k = lo + int(np.hypot(self.e[lo:hi] - q[0], self.n[lo:hi] - q[1]).argmin())
            # Continuous projection along adjacent rail segment prevents discrete 5 m knot snapping jumps.
            d = q - np.array([self.e[k], self.n[k]])
            along = self.at[k] + d[0] * self.te[k] + d[1] * self.tn[k]
            kf = float(np.clip(along / 5.0, 0.0, n_at - 1.0001))
            k0 = int(kf)
            ft = kf - k0
            ek = self.e[k0] + (self.e[k0 + 1] - self.e[k0]) * ft
            nk = self.n[k0] + (self.n[k0 + 1] - self.n[k0]) * ft
            tek = self.te[k0] + (self.te[k0 + 1] - self.te[k0]) * ft
            tnk = self.tn[k0] + (self.tn[k0 + 1] - self.tn[k0]) * ft
            tnorm = math.hypot(tek, tnk) or 1.0
            tek, tnk = tek / tnorm, tnk / tnorm
            dq = q - np.array([ek, nk])
            along = max(0.0, min(self.at[-1], along + dq[0] * tek + dq[1] * tnk))
            lat = dq[0] * tnk - dq[1] * tek
            out.append((along, lat, np.interp(along, self.at, self.z)))
        return np.array(out)

    def crossing(self, p):
        """[(surveyed distance, index of the point before, share)] where a map polyline crosses the line."""
        out = []
        for i, (a, b) in enumerate(zip(p, p[1:])):
            mid, reach = (a + b) / 2, np.hypot(*(b - a)) / 2 + 8
            for k in np.flatnonzero(np.hypot(self.e[:-1] - mid[0], self.n[:-1] - mid[1]) < reach):
                c, s, r = np.array([self.e[k], self.n[k]]), np.array([self.e[k + 1] - self.e[k], self.n[k + 1] - self.n[k]]), b - a
                det = r[0] * s[1] - r[1] * s[0]
                if abs(det) < 1e-9:
                    continue
                q = c - a
                t, u = (q[0] * s[1] - q[1] * s[0]) / det, (q[0] * r[1] - q[1] * r[0]) / det
                if 0 <= t < 1 and 0 <= u < 1:
                    out.append((self.at[k] + 5 * u, i, t))
        return out


def span_at(spans, s, margin):
    return next(((a, b) for a, b in spans if a - margin <= s <= b + margin), None)


def trace(line, roads, water):
    """Crossings in the order of the line: kind, street, map points from one end to the other and the way of each."""
    cfg = line.cfg["crossings"]
    to_map = map_coordinates(line.cfg["epsg"])[1]
    coarse = np.column_stack([line.e[::40], line.n[::40]])

    ways, nodes, level_pts = [], defaultdict(list), []
    for row in open(roads):
        f = json.loads(row.lstrip("\x1e"))
        if f["geometry"]["type"] == "Point" and f["properties"].get("railway") == "level_crossing":
            q = np.array(to_map(*f["geometry"]["coordinates"]))
            if np.hypot(*(coarse - q).T).min() < 1500:
                level_pts.append(q)
    level_pts = np.array(level_pts) if level_pts else np.empty((0, 2))
    for tags, ll in read(roads):
        kind = highway_of(tags, cfg.get("gradeSeparatedRoadsOnly"))
        if kind not in CLASSES and kind not in PATHS or tags.get("area") == "yes":
            continue
        p = np.column_stack(to_map(ll[:, 0], ll[:, 1]))
        sample_p = p[:: max(1, len(p) // 16)]
        if min(np.hypot(*(coarse - pt).T).min() for pt in sample_p) > 1500:
            continue
        path = kind in PATHS
        try:
            layer = int(str(tags.get("layer", "0")).split(";")[0])
        except ValueError:
            layer = 0
        w = {"p": p, "ll": ll, "path": path, "farm": kind == "track", "cls": PATH_CLASS if path else CLASSES[kind], "half": PATHS[kind] if path else WIDTH_M[CLASSES[kind]] / 2, "name": tags.get("name", ""),
             "oneway": tags.get("oneway") in ("yes", "1") or kind.startswith("motorway"), "bridge": tags.get("bridge", "no") != "no", "tunnel": tags.get("tunnel", "no") != "no", "layer": layer}
        if not path and line.cfg["roads"].get("widths") == "mapped":
            w["half"] = width_of(tags, w["cls"]) / 2
            if w["cls"] <= 1 and w["oneway"]:
                w["lanes"] = int(number(tags.get("lanes", 0))) or 2
        if cfg.get("gradeSeparatedRoadsOnly") and not line.cfg["roads"].get("hardShoulders") and kind == "motorway" and w["oneway"] and tags.get("lanes", "").isdigit():
            # Separate carriageways, e.g. the Bronx River Parkway. Each mapped
            # centreline owns only its lanes plus a narrow shoulder.
            w["half"] = min(w["half"], 1.75 * int(tags["lanes"]) + 0.25)
        if line.cfg["roads"].get("splitMedian") and kind == "motorway" and not tags.get("lanes"):
            w["forward"] = int(number(tags.get("lanes:forward", 0)))
        ways.append(w)
        for end in (0, -1):
            nodes[key(ll[end])].append((w, end))
    separate_split(ways, line.cfg["roads"])
    if "signs" in line.cfg["roads"]:
        twins = [w for w in ways if "lanes" in w]
        for w, width in zip(twins, keep_apart([(w["p"], 2 * w["half"], w["lanes"]) for w in twins])):
            w["half"] = width / 2
    streams = []
    for tags, ll in read(water):
        p = np.column_stack(to_map(ll[:, 0], ll[:, 1]))
        step = max(1, len(p) // 20)
        if min(np.hypot(*(coarse - pt).T).min() for pt in p[::step]) > 8000:
            continue
        half = float(tags["width"]) / 2 if tags.get("width", "").replace(".", "", 1).isdigit() else WATER_HALF_M[tags["waterway"]]
        streams.append({"p": p, "ll": ll, "path": False, "cls": 0, "half": half, "name": tags.get("name", ""), "oneway": False, "bridge": False, "tunnel": tags.get("tunnel", "no") != "no", "water": True})

    def walk(way, i, t, step):
        """Points from the crossing outward, each with its way: straight on at each node."""
        seg = way["p"][i + 1] - way["p"][i]
        heading = (seg if step > 0 else -seg) / max(1e-6, np.hypot(*seg))
        out, left, prev = [], REACH_M, way["p"][i] + seg * t
        k = i + 1 if step > 0 else i
        seen = {id(way)}
        while True:
            while 0 <= k < len(way["p"]):
                q = way["p"][k]
                d = np.hypot(*(q - prev))
                n = max(1, math.ceil(d / STEP_M))
                for j in range(1, n + 1):
                    if left <= d * j / n:
                        return out
                    out.append((prev + (q - prev) * j / n, way))
                left -= d
                if d > 0.01:
                    heading = (q - prev) / d
                prev, k = q, k + step
            if way.get("water"):
                return out
            # legroads.py ends a motorway at the mouth of its tunnel.
            if "signs" in line.cfg["roads"] and way["cls"] <= 1 and any(o["tunnel"] and o["cls"] <= 1 for o, _ in nodes[key(way["ll"][-1 if step > 0 else 0])]):
                return out
            best, score = None, -0.2
            for other, end in nodes[key(way["ll"][-1 if step > 0 else 0])]:
                if id(other) in seen or other["path"] != way["path"] or len(other["p"]) < 2:
                    continue
                a, b = other["p"][end], other["p"][1 if end == 0 else -2]
                v = (b - a) / max(1e-6, np.hypot(*(b - a)))
                s = v @ heading + (0.3 if other["cls"] == way["cls"] else 0)
                if s > score:
                    best, score = (other, end), s
            if best is None:
                return out
            way, end = best
            seen.add(id(way))
            step = 1 if end == 0 else -1
            k = 1 if end == 0 else len(way["p"]) - 2

    found = []
    # A single permafrost deck may span several braided channels. The
    # surveyed polygon opening owns the deck across the entire floodplain.
    floodplains = {span_at(line.bridges, mid, 0) for mid in cfg.get("polygonOpenings", [])} if cfg.get("continuousFloodplains") else set()
    for w in ways + streams:
        # A long motorway tunnel under the line is out of sight: legroads.py ends the road at its mouths.
        if "signs" in line.cfg["roads"] and w["tunnel"] and not w.get("water") and w["cls"] <= 1 and np.hypot(*np.diff(w["p"], axis=0).T).sum() > 120:
            continue
        for s, i, t in line.crossing(w["p"]):
            tunnel = span_at(line.tunnels, s, 8)
            if tunnel and tunnel[1] - tunnel[0] > TUNNEL_MIN_M:
                continue
            span = span_at(line.bridges, s, 12)
            # Ultra-long viaducts (> 400 m, e.g. Hell Gate) would span across tiles as a single bridge mesh;
            # keep a local abutment opening under each crossing street instead.
            wide_viaduct = span is not None and (span[1] - span[0]) > 400
            if w.get("water"):
                kind = WATER if span and span not in floodplains and not w["tunnel"] else None
            else:
                here_xy = w["p"][i] + (w["p"][i + 1] - w["p"][i]) * t
                near_lc = bool(len(level_pts) and np.hypot(*(level_pts - here_xy).T).min() < 20)
                if w["bridge"] or (w["layer"] > 0 and not span) or (tunnel and not w["tunnel"] and w["layer"] >= 0) or (span_at(cfg.get("overAt", []), s, 0) and not w["path"]):
                    kind = OVER
                elif span or w["tunnel"] or w["layer"] < 0:
                    kind = UNDER
                else:
                    kind = LEVEL
            if cfg.get("lineBridgesOnly") and kind not in (UNDER, WATER):
                continue
            if cfg.get("gradeSeparatedRoadsOnly") and not (kind == WATER and cfg.get("mappedRiverBridges")):
                # Only real OSM railway=level_crossing nodes become at-grade crossings; never invent crossings at untagged intersections,
                # except on explicitly configured disused rail ranges where OSM removed level_crossing tags on real paved public roads.
                inferred_level = (
                    kind == LEVEL
                    and not w["path"]
                    and (2 <= w["cls"] <= 8 or (
                        w["cls"] == 1 and any(w["name"] == name and abs(s - at) < 1
                                              for name, at, _ in cfg.get("shortLevels", []))
                    ))
                    and not w["bridge"]
                    and not w["tunnel"]
                    and w["layer"] == 0
                    and not span
                    and span_at(cfg.get("inferredLevelRanges", []), s, 0) is not None
                )
                if kind == WATER:
                    continue
                if kind == LEVEL and not near_lc and not inferred_level:
                    continue
                if kind == UNDER and not (span or w["tunnel"] or w["layer"] < 0):
                    continue
            if wide_viaduct and kind == UNDER:
                span = None
            subway = w["path"] and kind == UNDER and not span
            if kind is not None and any(a <= s <= b for a, b in cfg["over" if kind == OVER else "subways" if subway else "under"]) and not (w["path"] and kind == LEVEL and not w["farm"]):
                way = w
                if kind == WATER and cfg.get("mappedRiverBridges"):
                    width = river_width(line.cfg["towns"], w["name"], s)
                    if width is not None:
                        way = dict(w, half=width / 2)
                found.append({"s": s, "i": i, "t": t, "way": way, "kind": kind, "span": span, "subway": subway})
    found.sort(key=lambda c: c["s"])

    # When a water crossing shares a multi-opening viaduct with a dry bank road underpass (e.g. Canton Viaduct),
    # clamp the river's wideSpan before the road so the deeper river bed does not dig a pit beneath it.
    for c in found:
        if c["kind"] != WATER or not c["span"]:
            continue
        a, b = c["span"]
        half_w = c["way"]["half"]
        for o in found:
            if o["kind"] != UNDER or not (a <= o["s"] <= b):
                continue
            pad = o["way"]["half"] + 24.0
            if o["s"] > c["s"]:
                b = min(b, max(c["s"] + half_w + 12.0, o["s"] - pad))
            elif o["s"] < c["s"]:
                a = max(a, min(c["s"] - half_w - 12.0, o["s"] + pad))
        c["span"] = (round(a), round(b))

    # Pavements and cycle lanes beside a street belong to it.
    streets = [c for c in found if not c["way"]["path"] and c["kind"] != WATER]
    crossings = []
    # A great bridge has a model of its own, with the gorge under it.
    great = [(g["midM"] - g["spanM"] / 2 - g["beforeM"], g["midM"] + g["spanM"] / 2 + g["afterM"]) for g in line.cfg.get("greatBridges", [])]
    found = [c for c in found if not span_at(great, c["s"], 0)]
    for c in found:
        beside = [o for o in streets if o["kind"] == c["kind"] and abs(o["s"] - c["s"]) < SAME_M + o["way"]["half"]] if c["way"]["path"] else []
        if beside and c["subway"]:
            continue
        if beside:
            o = min(beside, key=lambda o: abs(o["s"] - c["s"]))
            o["pave"] = o.get("pave", 0) | (1 if c["s"] < o["s"] else 2)
            continue
        crossings.append(c)
    for c in crossings:
        w, i = c["way"], c["i"]
        here = w["p"][i] + (w["p"][i + 1] - w["p"][i]) * c["t"]
        a, b = walk(w, i, c["t"], -1), walk(w, i, c["t"], 1)
        c["mid"] = len(a)
        c["p"] = np.array([p for p, _ in reversed(a)] + [here] + [p for p, _ in b])
        c["ways"] = [q for _, q in reversed(a)] + [w] + [q for _, q in b]

    # Trim duplicate shared continuation arms where a ramp/link OVER crossing merges at a Y-junction into
    # an arterial/mainline OVER crossing's shared bridge continuation (e.g. W 158th St / HHP NB Exit 13).
    over_roads = [c for c in crossings if c["kind"] == OVER and not c["way"]["path"]]
    over_roads.sort(key=lambda c: (c["way"]["cls"], c["s"]))
    owned_ways = set()
    for c in over_roads:
        m = c["mid"]
        ways_list = c["ways"]
        # Trim lower-side arm (0..m-1) at the first point belonging to an already-owned way outside c's own crossing way.
        lo_keep = 0
        for idx in range(m - 1, -1, -1):
            if id(ways_list[idx]) in owned_ways and ways_list[idx] is not c["way"]:
                lo_keep = idx + 1
                break
        hi_keep = len(ways_list) - 1
        for idx in range(m + 1, len(ways_list)):
            if id(ways_list[idx]) in owned_ways and ways_list[idx] is not c["way"]:
                hi_keep = idx - 1
                break
        if lo_keep > 0 or hi_keep < len(ways_list) - 1:
            c["p"] = c["p"][lo_keep:hi_keep + 1]
            c["ways"] = ways_list[lo_keep:hi_keep + 1]
            c["mid"] = m - lo_keep
        for q in c["ways"]:
            owned_ways.add(id(q))
    return crossings, [w for w in ways if not w["path"]], nodes


def street_mouths(line, streets, nodes):
    """Ends of the street tunnels beside the line, as map points: the mouth and MOUTH_BACK_M behind it."""
    out = []
    for w in streets:
        for end, q in ((0, w["p"]), (-1, w["p"][::-1])) if w["tunnel"] else ():
            if any(o["tunnel"] for o, _ in nodes[key(w["ll"][end])] if o is not w):
                continue
            s, side, _ = line.place(q[:1])[0]
            run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))])
            shift = next((d for a, b, *d in line.cfg["crossings"].get("streetMouths", []) if a <= s <= b), None)
            if abs(side) < MOUTH_SIDE_M and shift is not None:
                out.append((w, shift, q[0], np.array([np.interp(MOUTH_BACK_M, run, q[:, k]) for k in (0, 1)])))
    return out


def subway_ends(line, c, ground, streets, kits, closed=False):
    """Which ends of a foot tunnel come out in the open, and the stair houses at the others. A `closed` one has no open end."""
    p, m = c["p"], c["mid"]
    k0 = int(np.hypot(line.e - p[m][0], line.n - p[m][1]).argmin())
    at = np.vstack([line.place(p[m::-1], k0)[::-1][:-1], line.place(p[m:], k0)])
    h = np.array([ground(*q) for q in p]) - at[:, 2]
    ends = []
    for step in (-1, 1):
        i = m
        while 0 < i < len(p) - 1 and c["ways"][i + step]["tunnel"]:
            i += step
        after = [i + step * k for k in range(1, round(LOW_RUN_M / STEP_M) + 2) if 0 <= i + step * k < len(p)]
        side = at[i, 1]
        low = not closed and h[i] <= -LOW_M and all(h[k] <= -LOW_AFTER_M for k in after) and DECK_LEFT_M - LOW_REACH_M < side < DECK_RIGHT_M + LOW_REACH_M
        ends.append((bool(low), i))
    out = []
    for (low, i), step in zip(ends, (-1, 1)):
        if low:
            continue
        right = at[min(len(p) - 1, max(0, i + step)), 1] > at[m, 1]
        side = max(at[i, 1], STAIR_RIGHT_M) if right else min(at[i, 1], STAIR_LEFT_M)
        for shift in (0, 6, -6, 12, -12, 18, -18, 24, -24):
            s = at[i, 0] + shift
            k = min(len(line.at) - 1, max(0, round(s / 5)))
            q = np.array([line.e[k] + line.tn[k] * side, line.n[k] - line.te[k] * side])
            if clearance(q, streets, kits) > STAIR_CLEAR_M:
                out.append((s, side, 0, max(1.25, c["way"]["half"]), STAIR_HOUSE))
                break
    return [low for low, _ in ends], out


def kit_outlines(line):
    """Edges of the houses and tracks that the kits of both stops draw: [end a, end b] in map metres, the ring of each, and whether it is a track."""
    edges, rings, tracks = [], [], []
    to_map = map_coordinates(line.cfg["epsg"])[1]
    for stop in (line.cfg["from"], line.cfg["to"]):
        kit_path = ROOT / f"public/stations/{stop}.json"
        if not kit_path.exists():
            continue
        kit = json.loads(kit_path.read_text())
        frame = json.loads((ROOT / f"docs/landscape/stations/osm/{stop}.json").read_text())["frame"]
        (lat, lon), turn = frame["origin"], math.radians(frame["travelBearingDeg"])
        rows = [np.array(r[5:]) / 10 for r in kit.get("a", [])] + [np.array(r[1:], float) for k in "be" for r in kit.get(k) or []] + [np.array(r) / 10 for r in kit.get("rails", [])]
        for n, r in enumerate(rows):
            a, l = r[: len(r) // 2 * 2].reshape(-1, 2).T
            east, north = a * math.sin(turn) - l * math.cos(turn), a * math.cos(turn) + l * math.sin(turn)
            p = np.column_stack(to_map(lon + east / (EARTH_DEGREE_M * math.cos(math.radians(lat))), lat + north / EARTH_DEGREE_M))
            if n < len(rows) - len(kit.get("rails", [])):
                p = np.vstack([p, p[:1]])
            edges.append(np.hstack([p[:-1], p[1:]]))
            rings.append(np.full(len(p) - 1, len(rings)))
            tracks.append(np.full(len(p) - 1, n >= len(rows) - len(kit.get("rails", []))))
    return np.vstack(edges), np.concatenate(rings), np.concatenate(tracks)


def yard_sides(line, s, kits):
    """Sides of the line (-1 left, 1 right) where a track of a station kit runs over the same bridge."""
    k = int(np.abs(line.at - s).argmin())
    edges = kits[0][kits[2]]
    t = np.linspace(0, 1, 60)[:, None, None]
    p = (edges[:, :2] + (edges[:, 2:] - edges[:, :2]) * t).reshape(-1, 2) - [line.e[k], line.n[k]]
    along, side = p @ [line.te[k], line.tn[k]], p @ [line.tn[k], -line.te[k]]
    side = side[np.abs(along) < YARD_ALONG_M]
    return [f for f, near in ((-1, (side < -YARD_FROM_M) & (side > -YARD_TO_M)), (1, (side > TRACK_2_M + YARD_FROM_M) & (side < TRACK_2_M + YARD_TO_M))) if near.any()]


def track_gap(q, kits):
    """Metres from each map point to the middle of the nearest kit track."""
    edges = kits[0][kits[2]]
    a, d = edges[:, :2], edges[:, 2:] - edges[:, :2]
    size = np.maximum((d**2).sum(1), 1e-9)
    return np.array([np.hypot(*(a + d * np.clip(((p - a) * d).sum(1) / size, 0, 1)[:, None] - p).T).min() for p in q])


def pier_sides(line, r, kits):
    """Metres right of the line where the piers of a deck stand between the tracks of a station kit, or None where it crosses none."""
    pts = r["pts"][r["lo"] : r["hi"] + 1]
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts[:, :2], axis=0).T))])
    at = np.arange(0, run[-1], 0.5)
    s, side = (np.interp(at, run, pts[:, i]) for i in (0, 1))
    k = np.clip(np.round(s / 5).astype(int), 0, len(line.at) - 1)
    q = np.column_stack([line.e[k] + line.te[k] * (s - line.at[k]) + line.tn[k] * side, line.n[k] + line.tn[k] * (s - line.at[k]) - line.te[k] * side])
    kit = track_gap(q, kits)
    own = np.minimum(np.abs(side), np.abs(side - TRACK_2_M))
    if not ((kit < PIER_TRACK_M) & (own > PIER_TRACK_M)).any():
        return None
    free = at[(kit >= PIER_TRACK_M) & (own >= PIER_LINE_M) & (at > PIER_END_M) & (at < run[-1] - PIER_END_M)]
    out, last = [], 0
    while run[-1] - last > PIER_PITCH_M and (free > last + PIER_END_M).any():
        near = free[(free > last + PIER_END_M) & (free <= last + PIER_PITCH_M)]
        # The widest gap counts more than a long span.
        last = near[np.argmax(np.minimum(np.interp(near, at, kit), 3) * PIER_PITCH_M + near)] if len(near) else free[free > last + PIER_END_M].min()
        out.append(round(float(np.interp(last, at, side)), 1))
    return out


def clearance(q, streets, kits):
    """Metres from a map point to the nearest street, kit house or kit track, 0 inside a house."""
    edges, rings, _ = kits
    near = np.abs(edges[:, :2] - q).max(1) < 200
    e, ring = edges[near] - np.tile(q, 2), rings[near]
    best = math.inf
    if len(e):
        d = e[:, 2:] - e[:, :2]
        t = np.clip(-(e[:, :2] * d).sum(1) / np.maximum((d**2).sum(1), 1e-9), 0, 1)
        best = np.hypot(*(e[:, :2] + d * t[:, None]).T).min()
        over = (e[:, 1] > 0) != (e[:, 3] > 0)
        right = e[over, 0] - e[over, 1] * d[over, 0] / d[over, 1] > 0
        if (np.bincount(ring[over][right], minlength=1) % 2).any():
            return 0
    for w in streets:
        if w["tunnel"] or np.hypot(*(w["p"].mean(0) - q)) > 1000:
            continue
        a, d = w["p"][:-1], np.diff(w["p"], axis=0)
        t = np.clip(((q - a) * d).sum(1) / np.maximum((d**2).sum(1), 1e-9), 0, 1)
        best = min(best, np.hypot(*(a + d * t[:, None] - q).T).min() - w["half"])
    return best


def thin(q, fixed):
    """The rows of q that its shape needs."""
    out, i = [0], 0
    while i < len(q) - 1:
        j = i + 1
        while j < len(q) - 1 and j not in fixed:
            a, b, k = q[i], q[j + 1], q[i + 1:j + 1]
            d = b - a
            size = np.hypot(*d[:2])
            t = (k[:, :2] - a[:2]) @ d[:2] / max(size**2, 1e-9)
            if size > KEEP_M or abs(d[2]) > STEP_UP_M or np.abs(k[:, 2] - a[2] - t * d[2]).max() > EVEN_M or np.hypot(*(k[:, :2] - a[:2] - t[:, None] * d[:2]).T).max() > FLAT_M:
                break
            j += 1
        out.append(j)
        i = j
    return out


def deck_settings(line, c):
    """A long footbridge over a yard: its height over the rail, its two ends, and the sides of the line with room for a pier."""
    return next((d for d in line.cfg["crossings"].get("decks", []) if abs(d["atM"] - c["s"]) < 20), None)


def shape(line, c, ground, kits):
    """The row of one crossing: points of (surveyed distance, metres to the right, height over the rail) and the ends of its deck, or None."""
    p, m, kind = c["p"], c["mid"], c["kind"]
    k0 = int(np.hypot(line.e - p[m][0], line.n - p[m][1]).argmin())
    at = np.vstack([line.place(p[m::-1], k0)[::-1][:-1], line.place(p[m:], k0)])
    h = np.array([ground(*q) for q in p]) - at[:, 2]
    side, off, last = at[:, 1], np.abs(at[:, 1]), len(p) - 1
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    outside = (side < DECK_LEFT_M) | (side > DECK_RIGHT_M)
    if kind == OVER and not c["way"]["path"] and line.cfg["crossings"].get("gradeSeparatedRoadsOnly"):
        # The visible land interpolates to its first full bank rows at -18/+22 m.
        # A centreline just outside the rail bed still leaves the whole bridgehead
        # on that sloping triangle. Keep the deck through both shoulders to the bank.
        lateral_half = np.abs(np.gradient(at[:, 0], run)) * c["way"]["half"]
        # A parallel street or trail under the same viaduct needs the full
        # deck overhead. Keep the abutment fill beyond its outer shoulder.
        left, right = next(((a, b) for start, end, a, b in
                            line.cfg["crossings"].get("deckLimits", []) if start <= c["s"] <= end), (-18, 22))
        outside = (side + lateral_half < left) | (side - lateral_half > right)
    lo = hi = m
    tag = {OVER: "bridge", UNDER: "tunnel"}.get(kind)
    while lo > 0 and (not outside[lo] or tag and c["ways"][lo - 1][tag]):
        lo -= 1
    while hi < last and (not outside[hi] or tag and c["ways"][hi + 1][tag]):
        hi += 1
    stairs = [False, False]
    deck = kind == OVER and deck_settings(line, c)
    if kind == OVER:
        # Smoothly anchor deck ends to local bank ground (median of adjacent samples prevents noisy
        # DEM spikes like US-75 km 24.44 from creating a 12 m roller-coaster hump right at the abutment).
        ends = [float(np.median(h[max(0, lo - 2):min(last + 1, lo + 2)])), float(np.median(h[max(0, hi - 1):min(last + 1, hi + 3)]))]
        open_lo = lo == 0 and c["ways"][0]["bridge"]
        open_hi = hi == last and c["ways"][last]["bridge"]
        if not open_lo and lo >= 3:
            ends[0] = min(ends[0], float(np.median(h[:lo])) + 0.35)
        if not open_hi and last - hi >= 3:
            ends[1] = min(ends[1], float(np.median(h[hi + 1:])) + 0.35)
        if deck:
            ends, stairs = [deck["overM"]] * 2, [True, True]
            inside = np.flatnonzero((side > deck["sideM"][0]) & (side < deck["sideM"][1]))
            lo, hi = inside[0], inside[-1]
        elif c["way"]["path"]:
            # A high pedestrian bridge walking straight onto an elevated building/park rooftop (e.g. Riverbank State Park)
            # must stay on its deck to the end instead of dumping a 13 m earth embankment onto highways underneath.
            if lo > 0 and h[lo] >= 8.0 and h[:lo + 1].min() >= h[lo] - 1.5:
                lo = 0
                open_lo = True
                ends[0] = max(h[0], DECK_MIN_M)
            if hi < last and h[hi] >= 8.0 and h[hi:].min() >= h[hi] - 1.5:
                hi = last
                open_hi = True
                ends[1] = max(h[last], DECK_MIN_M)
            if open_lo and not open_hi:
                ends[0] = max(ends[0], DECK_MIN_M, ends[1])
            elif open_hi and not open_lo:
                ends[1] = max(ends[1], DECK_MIN_M, ends[0])
            elif open_lo and open_hi:
                top = max(DECK_MIN_M, ends[0], ends[1])
                ends = [top, top]
            stairs = [False if open_lo else ends[0] < STAIRS_M, False if open_hi else ends[1] < STAIRS_M]
            clear = track_gap(p, kits) > STAIR_TRACK_M
            for end in (0, 1):
                if stairs[end]:
                    # Nearest to the line last. Beyond the tracks of a yard where they leave no room.
                    room = [i for i in (range(lo, m) if end == 0 else range(hi, m, -1)) if outside[i] and clear[i]]
                    near = [i for i in room if off[i] <= STAIRS_REACH_M] or room[-1:]
                    if near:
                        lo, hi = (near[0], hi) if end == 0 else (lo, near[0])
                    ends[end] = DECK_MIN_M
        else:
            if open_lo and not open_hi:
                if c["way"]["cls"] <= 1:
                    ends[0] = max(ends[0], DECK_MIN_M, ends[1])
                else:
                    ends[0] = min(max(ends[0], DECK_MIN_M), max(DECK_MIN_M + 1.0, ends[1] + 1.0))
            elif open_hi and not open_lo:
                if c["way"]["cls"] <= 1:
                    ends[1] = max(ends[1], DECK_MIN_M, ends[0])
                else:
                    ends[1] = min(max(ends[1], DECK_MIN_M), max(DECK_MIN_M + 1.0, ends[0] + 1.0))
            elif open_lo and open_hi:
                top = max(DECK_MIN_M, ends[0], ends[1])
                ends = [top, top]
        if line.cfg["crossings"].get("gradeSeparatedRoadsOnly") and any(
            stairs[j] and not outside[k] for j, k in enumerate([lo, hi])
        ):
            # A staircase ending between the running tracks needs a station
            # island model, not an open-line stair down to the track bed.
            return None
        need = np.array([np.interp(i, [lo, hi], ends) for i in range(lo, hi + 1)])
        # On a skew bridge the fascia reaches a track before the road centre.
        # Check the projected width at the two wires as well as the centreline.
        near = off[lo:hi + 1] < 7
        spacing = line.cfg["crossings"].get("trackSpacingM")
        if spacing:
            lateral = np.abs(np.gradient(at[lo:hi + 1, 0], run[lo:hi + 1])) * c["way"]["half"]
            near |= np.minimum(off[lo:hi + 1], np.abs(side[lo:hi + 1] - spacing)) <= lateral + 1.7
        lift = max(0, DECK_MIN_M - need[near].min())
        lift_lo = lift_hi = lift
        if lift > 0 and hi > lo and not deck and not c["way"]["path"]:
            # Pivot about an already-high hillside abutment instead of lifting it above the bluff
            # (prevents roller-coaster abutment humps like US-75 La Platte km 24.44).
            low_end = 0 if ends[0] < ends[1] else 1
            high_end = 1 - low_end
            if ends[high_end] >= DECK_MIN_M:
                u = np.linspace(0.0, 1.0, hi - lo + 1)
                w_low = (1.0 - u) if low_end == 0 else u
                req = DECK_MIN_M - need
                mask = near & (req > 0) & (w_low > 1e-4)
                extra = float((req[mask] / w_low[mask]).max()) if mask.any() else 0.0
                raise_low = min(extra, max(0.0, ends[high_end] - ends[low_end]))
                new_ends = [ends[0], ends[1]]
                new_ends[low_end] += raise_low
                need2 = np.array([np.interp(i, [lo, hi], new_ends) for i in range(lo, hi + 1)])
                rem = max(0.0, DECK_MIN_M - float(need2[near].min()))
                new_ends[0] += rem
                new_ends[1] += rem
                need = need2 + rem
                lift_lo = new_ends[0] - ends[0]
                lift_hi = new_ends[1] - ends[1]
            else:
                need = need + lift
        else:
            need = need + lift
        h[lo:hi + 1] = need
        if lo > 0 and lift_lo > 0:
            h[:lo] += lift_lo * np.clip(1 - (run[lo] - run[:lo]) / DECK_RAMP_M, 0, 1)
        if hi < last and lift_hi > 0:
            h[hi + 1:] += lift_hi * np.clip(1 - (run[hi + 1:] - run[hi]) / DECK_RAMP_M, 0, 1)
        if not c["way"]["path"]:
            # Fill 1-3 sample DEM troughs right behind overbridge abutments (from `ends` picking max of neighbors)
            # and prevent sudden vertical drops immediately off the bridge deck end.
            if not stairs[0] and lo > 0:
                k0 = max(0, lo - 3)
                peak = k0 + int(np.argmax(h[k0:lo]))
                if peak < lo - 1:
                    chord = np.interp(run[peak:lo + 1], [run[peak], run[lo]], [h[peak], h[lo]])
                    h[peak:lo + 1] = np.maximum(h[peak:lo + 1], chord)
                for j in range(lo - 1, -1, -1):
                    ds = run[j + 1] - run[j]
                    h[j] = max(h[j], h[j + 1] - 0.08 * ds)
            if not stairs[1] and hi < last:
                k1 = min(last, hi + 3)
                peak = hi + 1 + int(np.argmax(h[hi + 1:k1 + 1]))
                if peak > hi + 1:
                    chord = np.interp(run[hi:peak + 1], [run[hi], run[peak]], [h[hi], h[peak]])
                    h[hi:peak + 1] = np.maximum(h[hi:peak + 1], chord)
                for j in range(hi + 1, last + 1):
                    ds = run[j] - run[j - 1]
                    h[j] = max(h[j], h[j - 1] - 0.08 * ds)
            # Smooth approach ramps outside the bridge deck so hillside bluffs blend cleanly without
            # roller-coaster kinks into connecting legRoads segments (e.g. US-75 La Platte km 24.44).
            for _ in range(2):
                h_prev = h.copy()
                for j in range(1, lo):
                    h[j] = 0.25 * h_prev[j - 1] + 0.5 * h_prev[j] + 0.25 * h_prev[j + 1]
                for j in range(hi + 1, last):
                    h[j] = 0.25 * h_prev[j - 1] + 0.5 * h_prev[j] + 0.25 * h_prev[j + 1]
        if stairs[0]:
            p, at, h, run, side, off, m, hi, lo = p[lo:], at[lo:], h[lo:], run[lo:], side[lo:], off[lo:], m - lo, hi - lo, 0
        if stairs[1]:
            p, at, h, run, side, off = (v[:hi + 1] for v in (p, at, h, run, side, off))
    elif kind in (UNDER, WATER):
        ends = [h[max(0, lo - 1):lo + 1].min(), h[hi:hi + 2].min()]
        if c.get("low") and not all(c["low"]):
            # One end lies under level ground: there the crossing ends below the line.
            ends, stairs = [ends[c["low"].index(True)]] * 2, [not low for low in c["low"]]
        least = line.cfg["crossings"].get("underM")
        away = np.where(run < run[lo], run[lo] - run, np.maximum(0, run - run[hi]))
        ramp = np.clip(1 - away / DECK_RAMP_M, 0, 1)
        if kind == UNDER or not least:
            level = [min(e, min(ends) + UNDER_FALL_M) for e in ends]
            if least:
                # Ground of a coarse model goes on at the top of the bank: the street comes down to the bridge before it.
                h -= np.where(run < run[m], ends[0] - level[0], ends[1] - level[1]) * ramp
            ends = level
        h[lo:hi + 1] = np.interp(run[lo:hi + 1], [run[lo], run[hi]], ends)
        if least:
            # The map holds a bridge of the line here. Coarse ground does not show how deep the street or the water lies.
            low = least["water" if kind == WATER else "path" if c["way"]["path"] else "street" if c["way"]["cls"] <= MARKED_CLASS else "lane"]
            h -= max(0, h[lo:hi + 1].max() + low) * ramp
        elif kind == WATER and c.get("span") and line.cfg["crossings"].get("mappedRiverBridges") and h[m] > -2.4:
            # A mapped rail bridge over a river always clears the water surface, even when a coarse rail estimate dips close to the 1 m DEM.
            h -= max(0, h[lo:hi + 1].max() + 2.4) * ramp
        if h[m] > -UNDER_MIN_M:
            return None
        if kind == UNDER:
            h -= max(0, h[lo:hi + 1].max() + PASSAGE_M) * ramp
    else:
        spacing = line.cfg["crossings"].get("trackSpacingM") or 0
        pad = c["way"]["half"] + 2.0
        bed = (side >= -(5.0 + pad)) & (side <= spacing + 5.5 + pad)
        lo_e, hi_e = max(0, lo - 4), min(last, hi + 4)
        bed_idx = np.flatnonzero(bed[lo_e:hi_e + 1]) + lo_e
        b0, b1 = (int(bed_idx[0]), int(bed_idx[-1])) if len(bed_idx) else (m, m)
        # A proposed line through a graded station apron has no existing
        # crossing platform in the DEM. Tie both shoulders to rail height,
        # then limit the approach to the local design grade on the way out.
        for start, end, grade in line.cfg["crossings"].get("gradedLevelRanges", []):
            if start <= c["s"] <= end:
                runout = np.maximum(0, np.maximum(run[b0]-run, run-run[b1]))
                limit = grade * runout
                h = np.clip(h, -limit, limit)
        lo_r, hi_r = max(0, min(lo, b0 - 3)), min(last, max(hi, b1 + 3))
        # The nearby landscape uses DEM relief relative to the rail. On estimated
        # alignments an absolute DEM offset would otherwise become a cliff at the
        # crossing. Preserve the crossfall and limit each climb out of the bed.
        if span_at(line.cfg["crossings"].get("relativeLevelRanges", []), c["s"], 0):
            h -= h[m]
            for edge, step, stop in ((b0, -1, -1), (b1, 1, len(h))):
                h[edge] = 0
                for j in range(edge + step, stop, step):
                    rise = 0.10 * abs(run[j] - run[j - step])
                    h[j] = np.clip(h[j], h[j - step] - rise, h[j - step] + rise)
        h[lo_r:b0 + 1] = np.interp(run[lo_r:b0 + 1], [run[lo_r], run[b0]], [h[lo_r], 0]) if b0 > lo_r else 0
        h[b0:b1 + 1] = 0
        h[b1:hi_r + 1] = np.interp(run[b1:hi_r + 1], [run[b1], run[hi_r]], [0, h[hi_r]]) if hi_r > b1 else 0
        lo, hi = lo_r, hi_r
    # The part near the line: a street that comes back to it ends before.
    first = max([0, *(i + 1 for i in range(m) if off[i] > SIDE_M or off[i] < 14 and off[i:m].max() > 30)])
    end = min([len(p), *(i for i in range(m + 1, len(p)) if off[i] > SIDE_M or off[i] < 14 and off[m:i].max() > 30)])
    # Hand off at the actual shared source node, not the previous 5 m sample.
    # Only keep the immediately adjacent mapped way end; never extend a chord
    # to a nearby, unconnected road or through another crossing's ownership.
    if kind == OVER and not c["way"]["path"] and any(a <= c["s"] <= b for a, b in line.cfg["roads"].get("continuousGradesM", [])):
        def source_end(i):
            return any(np.hypot(*(p[i] - w["p"][end])) < 1e-5
                       for w in c["ways"][max(0, i - 1):i + 2] for end in (0, -1))
        if first > 0 and source_end(first - 1) and run[first] - run[first - 1] <= STEP_M + 1e-6:
            first -= 1
        if end < len(p) and source_end(end) and run[end] - run[end - 1] <= STEP_M + 1e-6:
            end += 1
    # Hand a short crossing back to its own carriageway before the
    # first fork. Following the straightest arm may take the other carriageway.
    if kind == LEVEL:
        for name, centre, reach in line.cfg["crossings"].get("shortLevels", []):
            if c["way"]["name"] == name and abs(c["s"] - centre) < 1:
                first = max(first, int(np.searchsorted(run, run[m] - reach)))
                end = min(end, int(np.searchsorted(run, run[m] + reach, side="right")))
    # Beside a sharp bend a street can lie next to two places of the line: it ends where it goes over from one to the other.
    turns = np.flatnonzero(np.abs(np.diff(at[:, 0])) > 4 * STEP_M)
    first, end = max([first, *(turns[turns < m] + 1)]), min([end, *(turns[turns >= m] + 1)])
    # Leave separate road bridges to legRoads unless a continuous approach
    # carries the river deck as part of the crossing itself.
    trim_bridges = kind == UNDER or (kind == LEVEL and line.cfg["crossings"].get("trimLevelBridges"))
    if trim_bridges and not span_at(line.cfg["crossings"].get("bridgeApproaches", []), c["s"], 0):
        br_lo = [i + 1 for i in range(first, lo) if c["ways"][i]["bridge"]]
        br_hi = [i for i in range(hi + 1, end - 1) if c["ways"][i]["bridge"]]
        if br_lo:
            first = max(first, max(br_lo))
        if br_hi:
            end = min(end, min(br_hi) + 1)
    # On a skew underpass both edges stay on the road profile until
    # the inner shoulder clears the steep bank of the railway cutting.
    if kind == UNDER and span_at(line.cfg["crossings"].get("gradedCuts", []), c["s"], 0):
        margin = c["way"]["half"]
        while lo > first and DECK_LEFT_M - margin < side[lo] < DECK_RIGHT_M + margin:
            lo -= 1
        while hi < end - 1 and DECK_LEFT_M - margin < side[hi] < DECK_RIGHT_M + margin:
            hi += 1
    lo, hi = max(lo, first), min(hi, end - 1)
    # A service street or track whose way goes up a cliff beside the bridge ends at its foot.
    if kind == UNDER and not c["way"]["path"] and c["way"]["cls"] >= CLIFF_CLASS:
        cliff = np.abs(h[2:] - h[:-2]) > CLIFF_M
        first = max([first, *(i + 2 for i in np.flatnonzero(cliff) if i + 2 <= lo)])
        end = min([end, *(i + 1 for i in np.flatnonzero(cliff) if i >= hi)])
    pick = [first + i for i in thin(np.column_stack([at[first:end, :2], h[first:end]]), {lo - first, m - first, hi - first})]
    return {"pts": np.column_stack([at[pick, :2], h[pick]]), "mid": pick.index(m), "lo": pick.index(lo), "hi": pick.index(hi), "stairs": stairs}


def encode(rows, lead):
    """The format of src/world/crossings.ts."""
    raw, last, first, wide, starts = bytearray(), None, None, [], []
    for c, r in sorted(rows, key=lambda x: x[1]["pts"][0][0]):
        pts = r["pts"]
        mid, lo, hi = r["mid"], r["lo"], r["hi"]
        # Subdivide any steep gorge/cliff step that exceeds Int8 quantized range (+/-127)
        sub_pts, idx_map = [pts[0]], [0]
        for k in range(len(pts) - 1):
            d = np.abs((pts[k + 1] - pts[k]) / [UNIT_M, UNIT_M, HEIGHT_M]).max()
            n_sub = max(1, math.ceil(d / 115))
            for s_i in range(1, n_sub + 1):
                sub_pts.append(pts[k] + (pts[k + 1] - pts[k]) * (s_i / n_sub))
            idx_map.append(len(sub_pts) - 1)
        q = np.rint((np.array(sub_pts) + [lead, 0, 0]) / [UNIT_M, UNIT_M, HEIGHT_M]).astype(int)
        mid, lo, hi = idx_map[mid], idx_map[lo], idx_map[hi]
        first = q[0][0] if first is None else first
        last = first if last is None else last
        w, pave = c["way"], c.get("pave", 0)
        head = c["kind"] | w["oneway"] << 2 | (pave & 1) << 3 | (pave >> 1) << 4 | w["path"] << 5 | r["stairs"][0] << 6 | r["stairs"][1] << 7
        span = [round((e - c["s"]) / UNIT_M) for e in c["span"]] if c["span"] and c["kind"] in (UNDER, WATER) else [0, 0]
        # Preserve both surveyed abutments when an offset would overflow an Int8.
        if min(span) < -128 or max(span) > 127:
            wide.append([round(c["s"] + lead, 1), *[v + lead for v in c["span"]]])
            span = [0, 0]
        delta = int(q[0][0] - last)
        if delta > 65535:
            starts.append([len(raw), int(q[0][0] - first)])
            delta = 0
        raw += bytes([head, w["cls"], min(255, round(w["half"] / HALF_UNIT_M)), len(q), mid, lo, hi, span[0] & 255, span[1] & 255])
        raw += delta.to_bytes(2, "little") + int(q[0][1]).to_bytes(2, "little", signed=True) + int(q[0][2]).to_bytes(2, "little", signed=True)
        last = q[0][0]
        for d in np.diff(q, axis=0):
            if np.abs(d).max() > 127:
                raise ValueError(f"step too long at {c['s']:.0f} m")
            raw += bytes(int(v) & 255 for v in d)
    return first * UNIT_M, bytes(raw), wide, starts


def held(name, widths=False, meta=False):
    """The streets of crossings.ts as rows of (metres along the game line, metres to the right), with optional half width or (pts, kind, cls) metadata."""
    path = output(name, "crossings")
    if not path.exists():
        return []
    text = path.read_text()
    first = float(text.split("firstM: ")[1].split(",")[0])
    raw = base64.b64decode(text.split("data: '")[1].split("'")[0])
    starts = dict(json.loads(text.split("starts: ")[1].split("\n")[0].rstrip(","))) if "starts: " in text else {}
    out, i, start = [], 0, 0
    signed = lambda b: int.from_bytes(b, "little", signed=True)
    while i < len(raw):
        n = raw[i + 3]
        start = starts.get(i, start + int.from_bytes(raw[i + 9:i + 11], "little"))
        steps = np.frombuffer(raw[i + 15:i + 15 + 3 * (n - 1)], np.int8).reshape(-1, 3)[:, :2].astype(int)
        kind = raw[i] & 3
        if kind != WATER:
            p = np.cumsum(np.vstack([[start, signed(raw[i + 11:i + 13])], steps]), axis=0) * UNIT_M + [first, 0]
            if meta:
                out.append((p, kind, raw[i + 1]))
            else:
                out.append((p, raw[i + 2] * HALF_UNIT_M) if widths else p)
        i += 15 + 3 * (n - 1)
    return out


def _seg_hit_2d(ax, ay, bx, by, cx, cy, dx, dy):
    """Returns (t, u, sin_angle) when 2D segments AB and CD intersect, else None."""
    rx, ry, sx, sy = bx - ax, by - ay, dx - cx, dy - cy
    det = rx * sy - ry * sx
    rlen, slen = math.hypot(rx, ry), math.hypot(sx, sy)
    if rlen < 1e-6 or slen < 1e-6 or abs(det) < 1e-9:
        return None
    sin_ang = abs(det) / (rlen * slen)
    qx, qy = cx - ax, cy - ay
    t = (qx * sy - qy * sx) / det
    u = (qx * ry - qy * rx) / det
    if 0.0 <= t <= 1.0 and 0.0 <= u <= 1.0:
        return t, u, sin_ang
    return None


def _pt_to_poly_dist(px, py, pts2):
    best = math.inf
    for i in range(len(pts2) - 1):
        ax, ay = pts2[i]
        dx, dy = pts2[i + 1][0] - ax, pts2[i + 1][1] - ay
        l2 = dx * dx + dy * dy
        t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / l2)) if l2 > 1e-9 else 0.0
        best = min(best, math.hypot(px - (ax + dx * t), py - (ay + dy * t)))
    return best


def separate_over_layers(rows, line):
    """Separates intersecting multi-level OVER viaducts by OSM layer (e.g. I-80/US-75 Kennedy stack)
    and computes custom pier `legs` that never punch through lower viaduct decks or crowd skewed tracks."""
    over_idx = [i for i, (c, _) in enumerate(rows) if c["kind"] == OVER and not c["way"]["path"]]
    if not over_idx:
        return {}

    # 1. Detect XZ intersections between pairs of OVER crossings (non-parallel crossings only: |sin| > 0.22).
    # Order lower -> higher by (OSM layer, highway cls so ramps fly over mainlines on equal layer).
    def tier_key(i):
        w = rows[i][0]["way"]
        return (w["layer"], w["cls"], rows[i][0]["s"])

    # Lower Tier-1 open viaducts in a multi-level stack stay closer to clean rail headroom (~8.5-10 m)
    # so Tier 2 (~15 m) and Tier 3 (~21 m) stack cleanly without extreme tower heights.
    over_ordered = sorted(over_idx, key=tier_key)
    over_hits = defaultdict(list)  # higher_idx -> list of (lower_idx, hit_s, hit_lat, lower_h)
    has_stack_overlap = set()

    for a_pos, ia in enumerate(over_ordered):
        ca, ra = rows[ia]
        pa = ra["pts"]
        for ib in over_ordered[a_pos + 1:]:
            cb, rb = rows[ib]
            pb = rb["pts"]
            if pa[:, 0].max() < pb[:, 0].min() - 12 or pb[:, 0].max() < pa[:, 0].min() - 12:
                continue
            for j in range(len(pb) - 1):
                for k in range(len(pa) - 1):
                    hit = _seg_hit_2d(pb[j, 0], pb[j, 1], pb[j + 1, 0], pb[j + 1, 1], pa[k, 0], pa[k, 1], pa[k + 1, 0], pa[k + 1, 1])
                    if not hit:
                        continue
                    t, u, sin_ang = hit
                    if sin_ang < 0.12:
                        continue
                    # Separate strictly when OSM explicitly assigns a higher grade-separated layer (e.g. I-80/US-75 Kennedy 3-tier stack).
                    ha = pa[k, 2] + u * (pa[k + 1, 2] - pa[k, 2])
                    if cb["way"]["layer"] > ca["way"]["layer"]:
                        hx = pb[j, 0] + t * (pb[j + 1, 0] - pb[j, 0])
                        hy = pb[j, 1] + t * (pb[j + 1, 1] - pb[j, 1])
                        over_hits[ib].append((ia, hx, hy, ha))
                        has_stack_overlap.add(ia)
                        has_stack_overlap.add(ib)

    # 2. Lift higher-tier OVER crossings cleanly by >= 5.8 m above every crossed lower OVER deck.
    LAYER_CLEAR_M = 5.8
    for ib in over_ordered:
        if ib not in over_hits:
            continue
        cb, rb = rows[ib]
        pb = rb["pts"]
        run = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(pb[:, :2], axis=0).T))])
        # Re-evaluate lower deck heights dynamically (in case Tier 2 already lifted above Tier 1 before Tier 3!).
        req_boost = 0.0
        for ia, hx, hy, _ in over_hits[ib]:
            pa = rows[ia][1]["pts"]
            # Sample lower height at closest point to (hx, hy)
            d2 = (pa[:, 0] - hx) ** 2 + (pa[:, 1] - hy) ** 2
            k0 = int(np.argmin(d2))
            ha = float(pa[k0, 2])
            # Sample current height of B at (hx, hy)
            d2b = (pb[:, 0] - hx) ** 2 + (pb[:, 1] - hy) ** 2
            kb = int(np.argmin(d2b))
            hb = float(pb[kb, 2])
            need = (ha + LAYER_CLEAR_M) - hb
            if need > req_boost:
                req_boost = need
        if req_boost > 0.1:
            # Lift the open viaduct span uniformly and taper smoothly along any non-bridge approach.
            lo, hi = rb["lo"], rb["hi"]
            away = np.where(run < run[lo], run[lo] - run, np.maximum(0.0, run - run[hi]))
            pb[:, 2] += req_boost * np.clip(1.0 - away / 90.0, 0.0, 1.0)
            print(f"  [stack] s={cb['s']:7.1f} layer={cb['way']['layer']} cls={cb['way']['cls']} lifted +{req_boost:.1f} m -> mid h={pb[rb['mid'], 2]:.1f} m")

    # 3. Emit custom `legs` pier lateral positions for:
    #    (a) multi-level stack OVER crossings (never place a pier inside any lower OVER crossing's deck!),
    #    (b) steeply skewed OVER viaducts (|sin(angle_to_track)| < 0.55, e.g. Lincoln Salt Creek Rdwy)
    #        so elongated track-parallel pier walls never intrude onto Track 2 or squeeze the train!
    custom_legs = {}
    t2 = line.cfg["crossings"].get("trackSpacingM") or 4.2
    for i in over_idx:
        c, r = rows[i]
        pts = r["pts"][r["lo"]:r["hi"] + 1]
        if len(pts) < 2:
            continue
        # Measure skew sine relative to rail (+past axis) near mid
        p_span = pts[-1, :2] - pts[0, :2]
        span_len = float(np.hypot(*p_span))
        sine = abs(float(p_span[1])) / max(1e-6, span_len)
        skewed = sine < 0.55 and span_len > 60.0
        stacked = i in has_stack_overlap
        if not stacked and not skewed:
            continue

        # Collect lower/other OVER crossing polylines that piers of `i` must strictly avoid.
        avoid_polys = []
        if stacked:
            for j in over_idx:
                if j == i:
                    continue
                cj, rj = rows[j]
                if rj["pts"][:, 0].max() < pts[:, 0].min() - 15 or pts[:, 0].max() < rj["pts"][:, 0].min() - 15:
                    continue
                # Avoid piercing any lower or same-height deck beneath us
                if rj["pts"][rj["mid"], 2] <= r["pts"][r["mid"], 2] + 1.5:
                    avoid_polys.append((rj["pts"][:, :2], cj["way"]["half"] + 4.5))

        run = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(pts[:, :2], axis=0).T))])
        at = np.arange(0.0, run[-1], 1.0)
        s_at = np.interp(at, run, pts[:, 0])
        lat_at = np.interp(at, run, pts[:, 1])
        # Track clearance expands on steep skew because legCrossings stretches pier wall length by 1/sine.
        rail_pad = 13.5 if skewed else 6.8
        ok = (at > 10.0) & (at < run[-1] - 10.0) & ((lat_at < -rail_pad) | (lat_at > t2 + rail_pad))
        if avoid_polys:
            for k in np.flatnonzero(ok):
                px, py = float(s_at[k]), float(lat_at[k])
                if any(_pt_to_poly_dist(px, py, ap) < rad for ap, rad in avoid_polys):
                    ok[k] = False
        free = at[ok]
        pitch = 28.0 if stacked else 26.0
        legs, last_r = [], 0.0
        while run[-1] - last_r > pitch * 0.9:
            cand = free[(free >= last_r + pitch * 0.72) & (free <= last_r + pitch * 1.45)]
            if len(cand):
                nxt = float(cand[len(cand) // 2])
            else:
                after = free[free >= last_r + pitch * 0.72]
                if not len(after):
                    break
                nxt = float(after[0])
            legs.append(round(float(np.interp(nxt, at, lat_at)), 1))
            last_r = nxt
        custom_legs[i] = legs
    return custom_legs


def departure_level(line, roads, spec):
    """Join the flat station street where the estimated open-line trace diverges from the mapped crossing."""
    node = spec["node"]
    with open(roads) as source:
        features = (json.loads(row.lstrip("\x1e")) for row in source)
        mapped = any(f["properties"].get("railway") == "level_crossing" and f["geometry"]["coordinates"] == node
                     for f in features)
    if not mapped or not any(tags.get("name") == spec["street"] and np.any(np.all(ll == node, axis=1))
                             for tags, ll in read(roads)):
        raise ValueError(f"Missing mapped crossing at {node}")

    # A station street is drawn in the tangent frame. The controls below
    # were projected with makePlacer.track along the *curved* departure
    # spline and end just inside the two baked approaches.
    points = np.array(spec["approachM"], dtype=float)
    if points.shape != (3, 2) or not (points[0, 1] < 0 == points[1, 1] < points[2, 1]):
        raise ValueError(f"Expected left, centre and right controls at {node}")
    # Only the crossing panel and its shoulders are at rail height. Leave
    # at least 8 m at both ends for the road renderer to blend into the
    # station street. The second track lies to the right of the first.
    right = line.cfg["crossings"]["trackSpacingM"] + 4
    if points[0, 1] > -12 or points[2, 1] < right + 8:
        raise ValueError(f"Short crossing approach at {node}")
    side = [points[0, 1], -4, 0, right, points[2, 1]]
    pts = np.column_stack((np.interp(side, points[:, 1], points[:, 0]), side, np.zeros(5)))
    way = dict(cls=spec["cls"], half=spec["halfM"], oneway=False, path=False)
    return (dict(kind=LEVEL, s=points[1, 0], span=None, way=way),
            dict(pts=pts, mid=2, lo=1, hi=3, stairs=[False, False]))


def main(name, profile, roads, water, windows=None):
    line = Line(name, profile)
    crossings, streets, nodes = trace(line, roads, water)
    tunnels = street_mouths(line, streets, nodes)
    # Keep the parent opening's tide datum when a long deck is split into
    # streamable sections. Integral abutments give exact half-metre centres.
    openings = []
    for centre in line.cfg["crossings"].get("polygonOpenings", []):
        a, b = span_at(line.bridges, centre, 0)
        if step := line.cfg["crossings"].get("waterDeckSectionM"):
            # Distribute the remainder so the last slice cannot be a sliver.
            ends = np.rint(np.linspace(a, b, math.ceil((b - a) / step) + 1)).astype(int).tolist()
            openings.extend((x, y, centre) for x, y in zip(ends, ends[1:]))
        else:
            openings.append((a, b, centre))
    samples = [tuple(p) for c in crossings for p in c["p"]] + [tuple(p) for _, _, *q in tunnels for p in q]
    for a, b, _ in openings:
        i = np.searchsorted(line.at, (a + b) / 2)
        samples.append((line.e[i], line.n[i]))
    ground = importlib.import_module(f"{line.cfg['crossings']['source']}.tiles").ground_at(name, samples)
    rows, mouths, kits = [], [], kit_outlines(line)
    for w, shift, a, b in tunnels:
        if ground(*b) - ground(*a) >= MOUTH_RISE_M:
            (s, side, _), (s1, side1, _) = line.place(np.array([a, b]))
            mouths.append((s + shift[0], side + shift[1], math.degrees(math.atan2(side1 - side, s1 - s)), w["half"] * (0.9 if w["oneway"] else 1), STREET_MOUTH))
    for i, (s, side, _, half, _) in enumerate(mouths):
        gap = min([math.hypot(s - o[0], side - o[1]) for k, o in enumerate(mouths) if k != i], default=math.inf)
        mouths[i] = (*mouths[i][:3], min(half, gap / 2 - 0.2), STREET_MOUTH)
    for c in crossings:
        closed = c["way"]["path"] and c["kind"] == UNDER and any(a <= c["s"] <= b for a, b in line.cfg["crossings"].get("closedSubways", []))
        if c["subway"] or closed:
            c["low"], houses = subway_ends(line, c, ground, streets, kits, closed)
            mouths += houses
            print(f"{c['s']:7.0f} subway, open ends {c['low']}, stair houses at", *(f"{e[1]:.0f}" for e in houses))
            if not any(c["low"]):
                continue
        r = shape(line, c, ground, kits)
        if r and c["kind"] == OVER:
            # A mapped stair can start before the generic landing at the edge
            # of a yard. Use the bridge/steps node and the tagged deck width.
            for centre, lon, lat, width in line.cfg["crossings"].get("stairLandings", []):
                if abs(c["s"] - centre) >= 1:
                    continue
                q = np.array([map_coordinates(line.cfg["epsg"])[1](lon, lat)])
                past, side, _ = line.place(q)[0]
                pts, mid = r["pts"], r["mid"]
                if not c["way"]["path"] or abs(past - c["s"]) > 1 or side * pts[0, 1] <= 0:
                    raise ValueError(f"Expected the first arm of the footbridge at {centre}")
                if DECK_LEFT_M <= side <= DECK_RIGHT_M or track_gap(q, kits)[0] <= STAIR_TRACK_M:
                    raise ValueError(f"Stair at {centre} has no track clearance")
                # The trace follows the other arm of the T past the stair.
                # End this span at the mapped junction with the steps.
                landing = [past, side, pts[mid, 2]]
                r["pts"] = np.vstack([landing, pts[mid:]])
                r["lo"], r["mid"], r["hi"] = 0, 1, r["hi"] - mid + 1
                r["stairs"][0] = True
                c["way"] = {**c["way"], "half": width / 2}
            for centre, end, depth in line.cfg["crossings"].get("entrances", []):
                if abs(c["s"] - centre) < 1:
                    # The mapped connector is an elevated passage to a building.
                    # Carry the deck all the way to its door, with no earthen ramp.
                    if not c["way"]["path"] or r["stairs"][end]:
                        raise ValueError("Expected a footbridge without stairs")
                    index = -1 if end else 0
                    key = "hi" if end else "lo"
                    r["pts"][index, 2] = r["pts"][r[key], 2]
                    r[key] = len(r["pts"]) - 1 if end else 0
        label = f"{c['s']:7.0f} {'over under level water'.split()[c['kind']]:5} {c['way']['name'][:22]:22} class {c['way']['cls']:2}"
        if r is None:
            print(label, "insufficient clearance, not drawn")
            continue
        h = r["pts"][:, 2]
        print(label, f"at the line {h[r['mid']]:5.1f} m, deck ends {h[r['lo']]:5.1f} {h[r['hi']]:5.1f}, far ends {h[0]:5.1f} {h[-1]:5.1f}", "stairs" if any(r["stairs"]) else "")
        rows.append((c, r))
    # A lake or inlet may have a shoreline but no OSM waterway centreline.
    # Use the abutments from the surveyed polygon intersection. The short
    # transverse section represents the opening, not a new mapped stream.
    for a, b, centre in openings:
        if any(c["kind"] in (WATER, UNDER) and a <= c["s"] <= b for c, _ in rows):
            raise ValueError(f"Duplicate water opening at {centre}")
        mid = (a + b) / 2
        i = np.searchsorted(line.at, mid)
        floor = ground(line.e[i], line.n[i])
        if any(abs(s - centre) < 1 for s in line.cfg["crossings"].get("tidalOpenings", [])):
            floor = 0
        h = min(-3.5, floor - line.z[i])
        way = dict(cls=0, half=min(55, (b-a)/2 - 8), path=False, oneway=False)
        pts = np.array([[mid, side, h] for side in (-24, -10, 0, 10, 24)])
        rows.append((dict(s=mid, kind=WATER, way=way, span=[a, b]),
                     dict(mid=2, lo=1, hi=3, pts=pts, stairs=[False, False])))
    for spec in line.cfg["crossings"].get("departureLevels", []):
        rows.append(departure_level(line, roads, spec))
    # An exit and the mainline sharing a fork on one slab share its elevation.
    if spec := line.cfg["roads"].get("splitMedian"):
        for c, r in rows:
            if c["kind"] != OVER or c["way"]["cls"] != 5:
                continue
            for main, deck in rows:
                if main["kind"] != OVER or main["way"]["name"] != spec["name"] or main["way"]["layer"] != c["way"]["layer"]:
                    continue
                if abs(main["s"] - c["s"]) > main["way"]["half"]:
                    continue
                if not np.array_equal(main["way"]["ll"][0], c["way"]["ll"][0]):
                    continue
                pts = deck["pts"]
                order = np.argsort(pts[:, 1])
                r["pts"][:, 2] = np.interp(r["pts"][:, 1], pts[order, 1], pts[order, 2])
    custom_legs = separate_over_layers(rows, line)
    first, raw, wide, starts = encode(rows, line.cfg["leadM"])
    # A long viaduct has no individual bridge tags at its streets. Keep a
    # single pair of abutments outside each group of adjacent carriageways.
    # Match the half-metre centres that the game actually decodes.
    for start, end, *centres in line.cfg["crossings"].get("sharedOpenings", []):
        if len(centres) < 2 or not all(start < m < end for m in centres):
            raise ValueError(f"Invalid shared opening at {start}")
        for m in centres:
            matches = [c for c, r in rows if c["kind"] == UNDER and
                       round((r["pts"][r["mid"], 0] + line.cfg["leadM"]) / UNIT_M) * UNIT_M == m]
            if len(matches) != 1 or matches[0]["span"] or any(abs(s[0] - m) < UNIT_M for s in wide):
                raise ValueError(f"Expected one unassigned underpass at {m}")
            wide.append([m, start, end])
    extra = f"  wideSpans: {json.dumps(wide)},\n" if wide else ""
    # The connected open-road solve must not inherit a bank projected back
    # underneath an open span. Opt in only the line's declared solved ranges.
    graded_ranges = line.cfg["roads"].get("continuousGradesM", [])
    bounded = [round((r["pts"][r["mid"], 0] + line.cfg["leadM"]) / UNIT_M) * UNIT_M
               for c, r in rows if c["kind"] == OVER and any(a <= c["s"] <= b for a, b in graded_ranges)]
    if bounded:
        extra += f"  boundedApproaches: {json.dumps(bounded)},\n"
    # Keep the two station ribbon edges at centimetre precision. The ordinary
    # half-metre crossing samples still control the terrain and the gates.
    joins = [[spec["approachM"][1][0], spec["halfM"], *spec["pavingEnds"]]
             for spec in line.cfg["crossings"].get("departureLevels", []) if "pavingEnds" in spec]
    if joins:
        extra += f"  stationJoins: {json.dumps(joins)},\n"
    for key in ("aprons", "entrances", "skewPierClearance", "bridgeApproaches", "columnBents", "doubleDecks", "approachGrades", "continuousDecks", "trailLandings", "vergeGrades", "roadGrades"):
        if controls := line.cfg["crossings"].get(key):
            extra += f"  {key}: {json.dumps(controls)},\n"
    credit = f'Rail and ground: {line.cfg["railCredit"]}'
    if "groundCredit" in line.cfg["crossings"]:
        credit = f'Rail: {line.cfg["railCredit"]}. Ground: {line.cfg["crossings"]["groundCredit"]}'
    all_legs = []
    for idx, (c, r) in enumerate(rows):
        if c["kind"] != OVER or deck_settings(line, c):
            continue
        legs = custom_legs.get(idx)
        if legs is None:
            legs = pier_sides(line, r, kits)
        if legs is not None:
            all_legs.append([round(c["s"] + line.cfg["leadM"]), *legs])
    ts = f"""// Generated by tools/station-refs/legcrossings.py. {credit}. Streets and streams: © OpenStreetMap contributors, ODbL 1.0.
export const CROSSINGS = {{
  firstM: {first:.1f}, alongM: {UNIT_M}, sideM: {UNIT_M}, heightM: {HEIGHT_M}, halfM: {HALF_UNIT_M},
  data: '{base64.b64encode(raw).decode()}',
{("  starts: " + json.dumps(starts, separators=(",", ":")) + "," + chr(10)) if starts else ""}{extra}  piers: {json.dumps([[round(c["s"] + line.cfg["leadM"]), *d["piersM"]] for c, _ in rows if c["kind"] == OVER and (d := deck_settings(line, c))], separators=(",", ":"))},
  legs: {json.dumps(all_legs, separators=(",", ":"))},
  yards: {json.dumps([[round(m + line.cfg["leadM"]), *f] for m in (c["s"] for c, _ in rows if c["kind"] != LEVEL) if (f := yard_sides(line, m, kits))], separators=(",", ":"))},
  mouths: {json.dumps([[round(s + line.cfg["leadM"]), round(side, 1), round(turn), round(half, 2), kind] for s, side, turn, half, kind in sorted(mouths)], separators=(",", ":"))}
}} as const
"""
    for field in ("riverBankPaths", "waterLevels", "waterBanks", "valleyBanks"):
        if field in line.cfg["crossings"]:
            ts = ts.replace("export const CROSSINGS = {\n", f"export const CROSSINGS = {{\n  {field}: {json.dumps(line.cfg['crossings'][field], separators=(',', ':'))},\n")
    path = output(name, "crossings")
    if windows:
        from crossing_windows import merge_windows
        ts = merge_windows(path.read_text(), ts, windows)
    path.write_text(with_scenery_registration(ts, line.cfg))
    print(len(rows), "crossings,", len(mouths), "mouths,", len(ts), "bytes,", len(gzip.compress(ts.encode())), "gzip")


if __name__ == "__main__":
    main(*sys.argv[1:])
