# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "rasterio==1.5.2"]
# ///
"""Streets, paths and streams that cross an open line, with their surveyed heights.

usage: uv run tools/station-refs/legcrossings.py LINE PROFILE.json.gz ROADS.geojsonl WATER.geojsonl

LINE, PROFILE and ROADS are those of legroads.py. WATER holds the streams of the same extract:
  osmium tags-filter leg.osm.pbf w/waterway=river,stream,canal -o water.osm.pbf
  osmium export water.osm.pbf --geometry-types=linestring -f geojsonseq -o WATER.geojsonl
The result is src/generated/lines/<LINE>/crossings.ts in the format of src/world/crossings.ts. The map says what crosses; fine ground tiles
(`crossings` in lines/<LINE>.json: source, fromM, toM) say how high. A deck lies on a straight line between its two ends, because the ground
model leaves bridges out. Run legroads.py after it: it leaves out the streets that this file holds, then lines.mjs.
"""
import base64
import gzip
import importlib
import json
import math
import sys
from collections import defaultdict

import numpy as np

from legroads import CLASSES, WIDTH_M, key
from line import load_line, map_coordinates, output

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
STAIRS_M, STAIRS_REACH_M = 4.5, 16
# A culvert or passage with less height than this is not drawn.
UNDER_MIN_M = 1.6
# Height from a street under the line to the rail: the deck of the bridge and the headroom of a van.
PASSAGE_M = 3.3
# A street falls at most this much from one side of the bed to the other.
UNDER_FALL_M = 1.2
WATER_HALF_M = {"river": 5, "canal": 3, "stream": 1.5}
UNIT_M, HEIGHT_M, HALF_UNIT_M = 0.5, 0.1, 0.25
# A point on the line between its neighbours is left out, up to this error in the plan and in the height, and this distance.
FLAT_M, EVEN_M, KEEP_M = 0.35, 0.12, 60


def read(path):
    for row in open(path):
        f = json.loads(row.lstrip("\x1e"))
        yield f["properties"], np.array(f["geometry"]["coordinates"], float)


class Line:
    def __init__(self, name, profile):
        self.cfg = load_line(name)
        data = json.load(gzip.open(profile))
        s = [r for r in data["samples"] if r[5] is not None]
        dist, e, n, z = (np.array([r[k] for r in s], float) for k in (0, 3, 4, 5))
        self.at = np.arange(0, dist[-1], 5.0)
        self.e, self.n, self.z = (np.interp(self.at, dist, v) for v in (e, n, z))
        te, tn = np.gradient(self.e), np.gradient(self.n)
        norm = np.hypot(te, tn)
        self.te, self.tn = te / norm, tn / norm
        text = output(name, "profile").read_text()
        self.tunnels, self.bridges = (json.loads(text.split(f"export const {k}")[1].split("=", 1)[1].split("\n")[0]) for k in ("TUNNELS", "BRIDGES"))

    def place(self, p, near=None):
        """(surveyed distance, metres to the right, rail height) of map points, each near the one before."""
        out, k = [], near
        for q in p:
            lo, hi = (0, len(self.at)) if k is None else (max(0, k - 60), k + 60)
            k = lo + int(np.hypot(self.e[lo:hi] - q[0], self.n[lo:hi] - q[1]).argmin())
            d = q - np.array([self.e[k], self.n[k]])
            along = self.at[k] + d[0] * self.te[k] + d[1] * self.tn[k]
            out.append((along, d[0] * self.tn[k] - d[1] * self.te[k], np.interp(along, self.at, self.z)))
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

    ways, nodes = [], defaultdict(list)
    for tags, ll in read(roads):
        kind = tags.get("highway")
        if kind not in CLASSES and kind not in PATHS or tags.get("area") == "yes":
            continue
        p = np.column_stack(to_map(ll[:, 0], ll[:, 1]))
        if np.hypot(*(coarse - p[len(p) // 2]).T).min() > 1500:
            continue
        path = kind in PATHS
        w = {"p": p, "ll": ll, "path": path, "farm": kind == "track", "cls": PATH_CLASS if path else CLASSES[kind], "half": PATHS[kind] if path else WIDTH_M[CLASSES[kind]] / 2, "name": tags.get("name", ""),
             "oneway": tags.get("oneway") in ("yes", "1") or kind.startswith("motorway"), "bridge": tags.get("bridge", "no") != "no", "tunnel": tags.get("tunnel", "no") != "no"}
        ways.append(w)
        for end in (0, -1):
            nodes[key(ll[end])].append((w, end))
    streams = []
    for tags, ll in read(water):
        p = np.column_stack(to_map(ll[:, 0], ll[:, 1]))
        if np.hypot(*(coarse - p[len(p) // 2]).T).min() > 8000:
            continue
        half = float(tags["width"]) / 2 if tags.get("width", "").replace(".", "", 1).isdigit() else WATER_HALF_M[tags["waterway"]]
        streams.append({"p": p, "ll": ll, "path": False, "cls": 0, "half": half, "name": tags.get("name", ""), "oneway": False, "bridge": False, "tunnel": tags.get("tunnel", "no") != "no", "water": True})

    def walk(way, i, t, step):
        """Points from the crossing outward, each with its way: straight on at each node."""
        out, left, prev = [], REACH_M, way["p"][i] + (way["p"][i + 1] - way["p"][i]) * t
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
    for w in ways + streams:
        for s, i, t in line.crossing(w["p"]):
            if (tunnel := span_at(line.tunnels, s, 0)) and tunnel[1] - tunnel[0] > TUNNEL_MIN_M:
                continue
            span = span_at(line.bridges, s, 12)
            if w.get("water"):
                kind = WATER if span and not w["tunnel"] else None
            else:
                kind = OVER if w["bridge"] else UNDER if span or w["tunnel"] else LEVEL
            if kind is not None and any(a <= s <= b for a, b in cfg["over" if kind == OVER else "under"]) and not (w["path"] and (kind == LEVEL and not w["farm"] or kind == UNDER and not span)):
                found.append({"s": s, "i": i, "t": t, "way": w, "kind": kind, "span": span})
    found.sort(key=lambda c: c["s"])

    # Pavements and cycle lanes beside a street belong to it.
    streets = [c for c in found if not c["way"]["path"] and c["kind"] != WATER]
    crossings = []
    for c in found:
        beside = [o for o in streets if o["kind"] == c["kind"] and abs(o["s"] - c["s"]) < SAME_M + o["way"]["half"]] if c["way"]["path"] else []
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
    return crossings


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
            if size > KEEP_M or np.abs(k[:, 2] - a[2] - t * d[2]).max() > EVEN_M or np.hypot(*(k[:, :2] - a[:2] - t[:, None] * d[:2]).T).max() > FLAT_M:
                break
            j += 1
        out.append(j)
        i = j
    return out


def shape(line, c, ground):
    """The row of one crossing: points of (surveyed distance, metres to the right, height over the rail) and the ends of its deck, or None."""
    p, m, kind = c["p"], c["mid"], c["kind"]
    k0 = int(np.hypot(line.e - p[m][0], line.n - p[m][1]).argmin())
    at = np.vstack([line.place(p[m::-1], k0)[::-1][:-1], line.place(p[m:], k0)])
    h = np.array([ground(*q) for q in p]) - at[:, 2]
    side, off, last = at[:, 1], np.abs(at[:, 1]), len(p) - 1
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    outside = (side < DECK_LEFT_M) | (side > DECK_RIGHT_M)
    lo = hi = m
    tag = {OVER: "bridge", UNDER: "tunnel"}.get(kind)
    while lo > 0 and (not outside[lo] or tag and c["ways"][lo - 1][tag]):
        lo -= 1
    while hi < last and (not outside[hi] or tag and c["ways"][hi + 1][tag]):
        hi += 1
    stairs = [False, False]
    if kind == OVER:
        ends = [h[max(0, lo - 2):lo + 1].max(), h[hi:hi + 3].max()]
        if c["way"]["path"]:
            stairs = [e < STAIRS_M for e in ends]
            for end in (0, 1):
                if stairs[end]:
                    near = [i for i in (range(lo, m) if end == 0 else range(hi, m, -1)) if outside[i] and off[i] <= STAIRS_REACH_M]
                    if near:
                        lo, hi = (near[0], hi) if end == 0 else (lo, near[0])
                    ends[end] = DECK_MIN_M
        need = np.array([np.interp(i, [lo, hi], ends) for i in range(lo, hi + 1)])
        lift = max(0, DECK_MIN_M - need[off[lo:hi + 1] < 7].min())
        h[lo:hi + 1] = need
        away = np.where(run < run[lo], run[lo] - run, np.maximum(0, run - run[hi]))
        h += lift * np.clip(1 - away / DECK_RAMP_M, 0, 1)
        if stairs[0]:
            p, at, h, run, side, off, m, hi, lo = p[lo:], at[lo:], h[lo:], run[lo:], side[lo:], off[lo:], m - lo, hi - lo, 0
        if stairs[1]:
            p, at, h, run, side, off = (v[:hi + 1] for v in (p, at, h, run, side, off))
    elif kind in (UNDER, WATER):
        ends = [h[max(0, lo - 1):lo + 1].min(), h[hi:hi + 2].min()]
        ends = [min(e, min(ends) + UNDER_FALL_M) for e in ends]
        h[lo:hi + 1] = np.interp(run[lo:hi + 1], [run[lo], run[hi]], ends)
        if h[m] > -UNDER_MIN_M:
            return None
        if kind == UNDER:
            away = np.where(run < run[lo], run[lo] - run, np.maximum(0, run - run[hi]))
            h -= max(0, h[lo:hi + 1].max() + PASSAGE_M) * np.clip(1 - away / DECK_RAMP_M, 0, 1)
    else:
        h[lo:hi + 1] = np.interp(run[lo:hi + 1], [run[lo], run[m], run[hi]], [h[lo], 0, h[hi]])
    # The part near the line: a street that comes back to it ends before.
    first = max([0, *(i + 1 for i in range(m) if off[i] > SIDE_M or off[i] < 14 and off[i:m].max() > 30)])
    end = min([len(p), *(i for i in range(m + 1, len(p)) if off[i] > SIDE_M or off[i] < 14 and off[m:i].max() > 30)])
    lo, hi = max(lo, first), min(hi, end - 1)
    pick = [first + i for i in thin(np.column_stack([at[first:end, :2], h[first:end]]), {lo - first, m - first, hi - first})]
    return {"pts": np.column_stack([at[pick, :2], h[pick]]), "mid": pick.index(m), "lo": pick.index(lo), "hi": pick.index(hi), "stairs": stairs}


def encode(rows, lead):
    """The format of src/world/crossings.ts."""
    raw, last, first = bytearray(), None, None
    for c, r in sorted(rows, key=lambda x: x[1]["pts"][0][0]):
        q = np.rint((r["pts"] + [lead, 0, 0]) / [UNIT_M, UNIT_M, HEIGHT_M]).astype(int)
        first = q[0][0] if first is None else first
        last = first if last is None else last
        w, pave = c["way"], c.get("pave", 0)
        head = c["kind"] | w["oneway"] << 2 | (pave & 1) << 3 | (pave >> 1) << 4 | w["path"] << 5 | r["stairs"][0] << 6 | r["stairs"][1] << 7
        span = [round((e - c["s"]) / UNIT_M) for e in c["span"]] if c["span"] and c["kind"] in (UNDER, WATER) else [0, 0]
        raw += bytes([head, w["cls"], round(w["half"] / HALF_UNIT_M), len(q), r["mid"], r["lo"], r["hi"], span[0] & 255, span[1] & 255])
        raw += int(q[0][0] - last).to_bytes(2, "little") + int(q[0][1]).to_bytes(2, "little", signed=True) + int(q[0][2]).to_bytes(2, "little", signed=True)
        last = q[0][0]
        for d in np.diff(q, axis=0):
            if np.abs(d).max() > 127:
                raise ValueError(f"step too long at {c['s']:.0f} m")
            raw += bytes(int(v) & 255 for v in d)
    return first * UNIT_M, bytes(raw)


def held(name):
    """The streets of crossings.ts as rows of (metres along the game line, metres to the right)."""
    path = output(name, "crossings")
    if not path.exists():
        return []
    text = path.read_text()
    first = float(text.split("firstM: ")[1].split(",")[0])
    raw = base64.b64decode(text.split("data: '")[1].split("'")[0])
    out, i, start = [], 0, 0
    signed = lambda b: int.from_bytes(b, "little", signed=True)
    while i < len(raw):
        n = raw[i + 3]
        start += int.from_bytes(raw[i + 9:i + 11], "little")
        steps = np.frombuffer(raw[i + 15:i + 15 + 3 * (n - 1)], np.int8).reshape(-1, 3)[:, :2].astype(int)
        if raw[i] & 3 != WATER:
            out.append(np.cumsum(np.vstack([[start, signed(raw[i + 11:i + 13])], steps]), axis=0) * UNIT_M + [first, 0])
        i += 15 + 3 * (n - 1)
    return out


def main(name, profile, roads, water):
    line = Line(name, profile)
    crossings = trace(line, roads, water)
    ground = importlib.import_module(f"{line.cfg['crossings']['source']}.tiles").ground_at(name, [tuple(p) for c in crossings for p in c["p"]])
    rows = []
    for c in crossings:
        r = shape(line, c, ground)
        label = f"{c['s']:7.0f} {'over under level water'.split()[c['kind']]:5} {c['way']['name'][:22]:22} class {c['way']['cls']:2}"
        if r is None:
            print(label, "too low, not drawn")
            continue
        h = r["pts"][:, 2]
        print(label, f"at the line {h[r['mid']]:5.1f} m, deck ends {h[r['lo']]:5.1f} {h[r['hi']]:5.1f}, far ends {h[0]:5.1f} {h[-1]:5.1f}", "stairs" if any(r["stairs"]) else "")
        rows.append((c, r))
    first, raw = encode(rows, line.cfg["leadM"])
    ts = f"""// Generated by tools/station-refs/legcrossings.py. Rail and ground: {line.cfg["railCredit"]}. Streets and streams: © OpenStreetMap contributors, ODbL 1.0.
export const CROSSINGS = {{
  firstM: {first:.1f}, alongM: {UNIT_M}, sideM: {UNIT_M}, heightM: {HEIGHT_M}, halfM: {HALF_UNIT_M},
  data: '{base64.b64encode(raw).decode()}'
}} as const
"""
    output(name, "crossings").write_text(ts)
    print(len(rows), "crossings,", len(ts), "bytes,", len(gzip.compress(ts.encode())), "gzip")


if __name__ == "__main__":
    main(*sys.argv[1:])
