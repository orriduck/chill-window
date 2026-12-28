# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj"]
# ///
"""Streets that cross the Boston -> Portland -> Freeport -> Brunswick lines, in CrossingData format.

usage: uv run tools/station-refs/portland/crossings.py [--leg coast|north] [--pbf-dir DIR]

Reads the exact smoothed game rail from src/world/boston/portland/route.ts, the 3DEP 1 m ground grids
(northGround.json / coastGround.json), the rail bridge spans (plan.json / coast.json), and the OSM
corridor PBF extracts (.cache/geofabrik/{north,coast}-*.osm.pbf).

Writes src/world/boston/portland/towns/{coast,north}Crossings.ts (lazy-loaded per leg, 0 bytes initial JS).
Run `node tools/station-refs/portland/towns.mjs --roads` (and `--coast --roads`) afterward so
{coast,north}Roads.ts leaves out the street segments covered here.
"""
import argparse
import base64
import gzip
import json
import math
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[3]
PORTLAND_DIR = ROOT / "src/world/boston/portland"
TOWNS_OUT = PORTLAND_DIR / "towns"

CLASSES = {
    "motorway": 0, "trunk": 1, "primary": 2, "secondary": 3, "tertiary": 4,
    "unclassified": 5, "residential": 6, "living_street": 6,
    "motorway_link": 5, "trunk_link": 5, "primary_link": 5, "secondary_link": 5, "tertiary_link": 5,
}
LANE_M = [3.5, 3.5, 3.5, 3.25, 3.0, 2.75]
PLAIN_WIDTH_M = {5: 5.0, 6: 5.5, 11: 3.0}
SOFT_SURFACE = {"grass", "ground", "dirt", "earth", "mud", "sand"}
GRAVEL_SURFACE = {"gravel", "unpaved", "compacted", "fine_gravel", "pebblestone"}
TRACK_CLS = 11
DRIVEWAY_SKIP = {"parking_aisle", "drive-through", "driveway", "emergency_access", "parking"}

OVER, UNDER, LEVEL = 0, 1, 2
REACH_M, SIDE_M, STEP_M = 150.0, 140.0, 5.0
STATION_SIDE_M = 28.0
DECK_MIN_M, DECK_RAMP_M = 6.75, 65.0
DECK_LEFT_M, DECK_RIGHT_M = -8.0, 12.5
UNDER_CLEAR_M = 5.0
UNDER_FALL_M = 1.2
UNIT_M, HEIGHT_M, HALF_UNIT_M = 0.5, 0.1, 0.25
FLAT_M, EVEN_M, KEEP_M, STEP_UP_M = 0.35, 0.12, 60.0, 12.0


def key(ll):
    return round(float(ll[0]), 6), round(float(ll[1]), 6)


def mapped_width(tags, cls):
    try:
        w = float(str(tags.get("width", "")).split()[0].replace(",", "."))
    except (ValueError, IndexError):
        w = 0.0
    if 1.5 <= w <= 25 and cls > 0:
        return w
    try:
        lanes = int(float(str(tags.get("lanes", "0")).split()[0]))
    except (ValueError, IndexError):
        lanes = 0
    if cls in PLAIN_WIDTH_M and not (lanes > 0 and cls < 9):
        return PLAIN_WIDTH_M[cls]
    ramp = tags["highway"].endswith("_link")
    count = lanes if lanes > 0 else (1 if ramp else 2)
    if cls == 0 and not ramp:
        return count * 3.5 + 1.0
    if ramp:
        return count * 3.5 + 1.0
    return count * LANE_M[min(cls, 5)] + 0.5


def load_route_geometry():
    """Load exact smoothed northMap / coastMap + portlandGeometry constants via Vite SSR."""
    script = """
import { createServer } from 'vite';
const v = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const route = await v.ssrLoadModule('/src/world/boston/portland/route.ts');
const geom = await v.ssrLoadModule('/src/world/boston/portland/geometry.ts');
await v.close();
process.stdout.write(JSON.stringify({
  northMap: route.northMap,
  coastMap: route.coastMap,
  stop: geom.portlandGeometry.stop,
  toe: geom.portlandGeometry.toe,
  junction: geom.portlandGeometry.junction,
}));
"""
    raw = subprocess.check_output(["node", "--input-type=module", "-e", script], cwd=ROOT, text=True)
    return json.loads(raw)


class GroundGrid:
    """Exact mirror of surveyed() in src/world/boston/portland/geometry.ts."""

    def __init__(self, path: Path):
        d = json.loads(path.read_text())
        self.step = float(d["step"])
        self.every = float(d["every"])
        self.offsets = np.array(d["offsets"], float)
        self.rail = np.array(d["rail"], float)
        self.ground_rows = np.array(d["ground"], float)
        self.wide_step = float(d.get("wideStep", 0))
        self.wide_offsets = np.array(d.get("wideOffsets", []), float)
        self.wide = np.array(d.get("wide", []), float) if d.get("wide") else np.empty((0, 0))
        self.reach = float(self.offsets[-1])

    def _at(self, s, size, count):
        f = max(0.0, min(count - 1.00001, s / size))
        i = int(f)
        return i, f - i

    def altitude(self, s):
        i, u = self._at(s, self.step, len(self.rail))
        return (self.rail[i] + u * (self.rail[i + 1] - self.rail[i])) / 10.0

    def ground_over_rail(self, s, right_m):
        # geometry.ts takes `left` (metres left of increasing s); CrossingData uses `lat` (right of increasing s).
        left = -right_m
        i, u = self._at(s, self.step * self.every, len(self.ground_rows))
        g0 = np.interp(left, self.offsets, self.ground_rows[i])
        g1 = np.interp(left, self.offsets, self.ground_rows[i + 1])
        near = (g0 + u * (g1 - g0)) / 10.0
        off = abs(left)
        if off <= self.reach or self.wide.size == 0:
            return near - self.altitude(s)
        wi, wu = self._at(s, self.wide_step, len(self.wide))
        w0 = np.interp(left, self.wide_offsets, self.wide[wi])
        w1 = np.interp(left, self.wide_offsets, self.wide[wi + 1])
        far = (w0 + wu * (w1 - w0)) / 10.0
        nxt = float(self.wide_offsets[self.wide_offsets > self.reach][0])
        if off >= nxt:
            return far - self.altitude(s)
        mix = (off - self.reach) / (nxt - self.reach)
        side = math.copysign(1.0, left)
        n_edge = (np.interp(side * self.reach, self.offsets, self.ground_rows[i]) * (1 - u)
                  + np.interp(side * self.reach, self.offsets, self.ground_rows[i + 1]) * u) / 10.0
        f_edge = (np.interp(side * nxt, self.wide_offsets, self.wide[wi]) * (1 - wu)
                  + np.interp(side * nxt, self.wide_offsets, self.wide[wi + 1]) * wu) / 10.0
        return (n_edge + mix * (f_edge - n_edge)) - self.altitude(s)


def thin(q, fixed):
    out, i = [0], 0
    while i < len(q) - 1:
        j = i + 1
        while j < len(q) - 1 and j not in fixed:
            a, b, k = q[i], q[j + 1], q[i + 1 : j + 1]
            d = b - a
            size = math.hypot(d[0], d[1])
            t = (k[:, :2] - a[:2]) @ d[:2] / max(size**2, 1e-9)
            if (
                size > KEEP_M
                or abs(d[2]) > STEP_UP_M
                or np.abs(k[:, 2] - a[2] - t * d[2]).max() > EVEN_M
                or np.hypot(*(k[:, :2] - a[:2] - t[:, None] * d[:2]).T).max() > FLAT_M
            ):
                break
            j += 1
        out.append(j)
        i = j
    return out


def encode_crossings(rows):
    raw, last, first, wide = bytearray(), None, None, []
    for c, r in sorted(rows, key=lambda x: x[1]["pts"][0][0]):
        q = np.rint(r["pts"] / [UNIT_M, UNIT_M, HEIGHT_M]).astype(int)
        first = int(q[0][0]) if first is None else first
        last = first if last is None else last
        w = c["way"]
        head = c["kind"] | (int(w["oneway"]) << 2)
        span = [round((e - c["s_data"]) / UNIT_M) for e in c["span"]] if c["span"] and c["kind"] == UNDER else [0, 0]
        if min(span) < -128 or max(span) > 127:
            wide.append([round(c["s_data"], 1), round(c["span"][0], 1), round(c["span"][1], 1)])
            span = [0, 0]
        gap = int(q[0][0] - last)
        if gap < 0 or gap > 65535:
            raise ValueError(f"gap out of range {gap} at s={c['s_data']:.1f}")
        raw += bytes([
            head,
            w["cls"],
            max(1, min(255, round(w["half"] / HALF_UNIT_M))),
            len(q),
            r["mid"],
            r["lo"],
            r["hi"],
            span[0] & 255,
            span[1] & 255,
        ])
        raw += gap.to_bytes(2, "little") + int(q[0][1]).to_bytes(2, "little", signed=True) + int(q[0][2]).to_bytes(2, "little", signed=True)
        last = int(q[0][0])
        for d in np.diff(q, axis=0):
            if np.abs(d).max() > 127:
                raise ValueError(f"step too long {d} at s={c['s_data']:.1f}")
            raw += bytes(int(v) & 255 for v in d)
    return (first or 0) * UNIT_M, bytes(raw), wide


def build_leg(leg: str, geom: dict, pbf_dir: Path):
    tr = Transformer.from_crs("EPSG:4326", "EPSG:32619", always_xy=True)
    pts_map = geom[f"{leg}Map"]
    stop = float(geom["stop"])
    start_d = float(geom["junction"] if leg == "coast" else geom["toe"])
    # In towns.mjs: s_data = journey - 2 * stop. And `from` (metres into survey) = start_d + s_data.
    j_arr = np.array([p["journey"] for p in pts_map], float)
    s_arr = j_arr - 2.0 * stop
    lon_arr = np.array([p["lon"] for p in pts_map], float)
    lat_arr = np.array([p["lat"] for p in pts_map], float)
    rx, ry = tr.transform(lon_arr, lat_arr)

    # Dense 5 m rail polyline in UTM 19N keyed by `s_data`
    s_grid = np.arange(s_arr[0], s_arr[-1], 5.0)
    le = np.interp(s_grid, s_arr, rx)
    ln = np.interp(s_grid, s_arr, ry)
    te, tn = np.gradient(le), np.gradient(ln)
    norm = np.hypot(te, tn)
    te, tn = te / norm, tn / norm
    coarse = np.column_stack([le[::40], ln[::40]])

    ground_grid = GroundGrid(PORTLAND_DIR / f"{leg}Ground.json")
    raw_rail = json.loads((PORTLAND_DIR / ("coast.json" if leg == "coast" else "plan.json")).read_text())
    raw_spans = raw_rail["spans"]
    # Convert raw survey chainage (`from` metres into survey) -> `s_data = from - start_d`
    # Wait: `from = start_d - d = start_d + s_data`, so `s_data = from - start_d`!
    # Check: at junction (`from = 0`), `s_data = -junction = +181591.49`. At toe (`from = 0`), `s_data = -toe = -5454.66`!
    rail_bridges = []
    for k, sp in enumerate(raw_spans):
        if sp[-1]:
            a_from = float(sp[1])
            b_from = float(raw_spans[k + 1][1]) if k + 1 < len(raw_spans) else float(s_arr[-1] + start_d)
            rail_bridges.append((a_from - start_d, b_from - start_d))

    # Station plans for this leg: know which stations already build road bridges, and station footprints
    sites = [s for s in json.loads((PORTLAND_DIR / "sites.json").read_text())
             if s.get("pack") and s.get("groundFit") and (Boolean := bool(s.get("coast"))) == (leg == "coast") and s.get("leg") == "north"]
    station_info = []
    for st in sites:
        st_s_data = -float(st["d"])
        plan_path = PORTLAND_DIR / f"stationPlans/{st['pack']}.json"
        plan_obj = json.loads(plan_path.read_text()) if plan_path.exists() else None
        # Compute along offsets of existing station bridge roads in stationPlan coordinates
        # Station plan frame: x = west, z = north; project onto rail near st_s_data
        st_bridges_xy = []
        if plan_obj:
            lat0, lon0 = st["trackLat"], st["trackLon"]
            kx = 111195.0 * math.cos(math.radians(lat0))
            for rd in plan_obj.get("roads", []):
                if not rd.get("bridge"):
                    continue
                pts = rd["p"]
                for idx in range(0, len(pts), 2):
                    lon = lon0 - pts[idx] / kx
                    lat = lat0 + pts[idx + 1] / 111195.0
                    st_bridges_xy.append(tr.transform(lon, lat))
        station_info.append({
            "pack": st["pack"],
            "s_data": st_s_data,
            "bridges_xy": np.array(st_bridges_xy) if st_bridges_xy else np.empty((0, 2)),
        })

    # Read all OSM ways & level_crossing nodes from the piece PBFs
    pbfs = sorted(pbf_dir.glob(f"{leg}-*.osm.pbf"))
    if not pbfs:
        raise FileNotFoundError(f"No {leg}-*.osm.pbf found in {pbf_dir}")

    lc_pts = []
    # Also include known rail level_crossing nodes from plan.json / coast.json
    rail_nodes = raw_rail["points"] if leg == "coast" else raw_rail["north"]
    node_ll = {r[0]: (r[2], r[1]) for r in rail_nodes}
    for nid, _ in raw_rail.get("crossings", []):
        if nid in node_ll:
            lc_pts.append(tr.transform(*node_ll[nid]))
    rail_node_set = set(node_ll.keys())

    ways = []
    nodes = defaultdict(list)
    seen_ways = set()
    for pbf in pbfs:
        cmd = ["osmium", "export", "-f", "geojsonseq", "-x", "print_record_separator=false", "-a", "type,id", "--geometry-types=point,linestring", str(pbf)]
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, text=True)
        assert proc.stdout is not None
        for line in proc.stdout:
            if not line.strip():
                continue
            feat = json.loads(line)
            tags, g = feat["properties"], feat["geometry"]
            if g["type"] == "Point":
                if tags.get("railway") in ("level_crossing", "crossing"):
                    qx, qy = tr.transform(*g["coordinates"])
                    if np.hypot(le - qx, ln - qy).min() < 20:
                        lc_pts.append((qx, qy))
                continue
            if g["type"] != "LineString":
                continue
            wid = tags.get("@id")
            if wid in seen_ways:
                continue
            hw = tags.get("highway")
            cls = CLASSES.get(hw)
            if cls is None or tags.get("area") == "yes" or tags.get("service") in DRIVEWAY_SKIP or tags.get("covered") == "yes":
                continue
            surf = tags.get("surface")
            if cls in (5, 6) and (surf in SOFT_SURFACE or surf in GRAVEL_SURFACE):
                cls = TRACK_CLS
            ll = np.array(g["coordinates"], float)
            px, py = tr.transform(ll[:, 0], ll[:, 1])
            p = np.column_stack([px, py])
            # Long rural roads can cross the rail far from their midpoint; sample along the whole polyline.
            sample_p = p[:: max(1, len(p) // 16)]
            if min(np.hypot(*(coarse - pt).T).min() for pt in sample_p) > 1200:
                continue
            seen_ways.add(wid)
            try:
                layer = int(str(tags.get("layer", "0")).split(";")[0])
            except ValueError:
                layer = 0
            width_m = mapped_width(tags, cls)
            oneway = (surf in SOFT_SURFACE) if cls == TRACK_CLS else (tags.get("oneway") in ("yes", "1") or hw.startswith("motorway"))
            w = {
                "id": wid, "p": p, "ll": ll, "cls": cls, "half": width_m / 2.0,
                "name": tags.get("name", ""), "hw": hw, "oneway": oneway,
                "bridge": tags.get("bridge", "no") != "no",
                "tunnel": tags.get("tunnel", "no") != "no",
                "layer": layer,
            }
            ways.append(w)
            for end in (0, -1):
                nodes[key(ll[end])].append((w, end))
        proc.wait()

    # Memorial Drive is a single four-lane span over the Grand Junction.
    # The two OSM directions each carry the width of the entire pavement.
    # Combine the approaches up to the shared eastern node before walking
    # continuations, so neither direction doubles back along the other.
    memorial = None
    if leg == "north":
        by_id = {w["id"]: w for w in ways}
        pairs = [(1469311105, 1469311106), (1469311107, 1469311108)]
        points = []
        for index, (east, west) in enumerate(pairs):
            a, b = by_id[east]["p"], by_id[west]["p"][::-1]
            t = np.linspace(0, 1, max(len(a), len(b)))

            def resample(line):
                run = np.r_[0, np.cumsum(np.hypot(*np.diff(line, axis=0).T))]
                return np.column_stack([np.interp(t * run[-1], run, xy) for xy in line.T])

            points.extend(((resample(a) + resample(b)) / 2)[min(index, 1):])
        p = np.array(points)
        ll = np.column_stack(tr.transform(*p.T, direction="INVERSE"))
        # The two slip lanes join the main lanes on this span. The
        # eastern continuation is wider still. Estimate six 3.5 m lanes
        # between the sidewalks from the aerial and the mapped lane counts.
        memorial = dict(by_id[pairs[0][0]], p=p, ll=ll, layer=1, oneway=False, half=3 * LANE_M[1])
        replaced = {wid for pair in pairs for wid in pair}
        ways = [w for w in ways if w["id"] not in replaced] + [memorial]
        for wid in replaced:
            for end in (0, -1):
                nodes[key(by_id[wid]["ll"][end])].remove((by_id[wid], end))
        for end in (0, -1):
            nodes[key(ll[end])].append((memorial, end))

    lc_arr = np.array(lc_pts) if lc_pts else np.empty((0, 2))

    def place(p, near=None):
        out, k = [], near
        for q in p:
            lo, hi = (0, len(s_grid)) if k is None else (max(0, k - 60), min(len(s_grid), k + 60))
            k = lo + int(np.hypot(le[lo:hi] - q[0], ln[lo:hi] - q[1]).argmin())
            d = q - np.array([le[k], ln[k]])
            along = s_grid[k] + d[0] * te[k] + d[1] * tn[k]
            side = d[0] * tn[k] - d[1] * te[k]
            out.append((along, side))
        return np.array(out)

    def intersections(p):
        hits = []
        for i in range(len(p) - 1):
            a, b = p[i], p[i + 1]
            seg_len = math.hypot(*(b - a))
            if seg_len < 1e-4:
                continue
            eps_t = min(0.25, 0.8 / seg_len)
            mid = (a + b) / 2.0
            reach = seg_len / 2.0 + 9.0
            for k in np.flatnonzero(np.hypot(le[:-1] - mid[0], ln[:-1] - mid[1]) < reach):
                c = np.array([le[k], ln[k]])
                s_vec = np.array([le[k + 1] - le[k], ln[k + 1] - ln[k]])
                r_vec = b - a
                det = r_vec[0] * s_vec[1] - r_vec[1] * s_vec[0]
                if abs(det) < 1e-9:
                    continue
                q = c - a
                t = (q[0] * s_vec[1] - q[1] * s_vec[0]) / det
                u = (q[0] * r_vec[1] - q[1] * r_vec[0]) / det
                if -eps_t <= t <= 1.0 + eps_t and 0.0 <= u <= 1.0:
                    tc = max(0.0, min(1.0, t))
                    hits.append((float(s_grid[k] + (s_grid[k + 1] - s_grid[k]) * u), i, tc))
        return hits

    def soldiers_field(way):
        return leg == "north" and way["id"] in (807640154, 328015592)

    def walk(way, i, t, step):
        out, left, prev = [], REACH_M, way["p"][i] + (way["p"][i + 1] - way["p"][i]) * t
        # Keep the paired Soldiers Field Road approaches in the same
        # underpass profile up to the switch where the rail arms diverge.
        if soldiers_field(way) and (way["p"][i + 1, 0] - way["p"][i, 0]) * step < 0:
            left = 335.0
        k = i + 1 if step > 0 else i
        seen = {id(way)}
        heading = way["p"][i + 1] - way["p"][i]
        hn = math.hypot(*heading)
        heading = (heading / hn * step) if hn > 1e-6 else np.array([1.0, 0.0])
        while True:
            while 0 <= k < len(way["p"]):
                q = way["p"][k]
                d = math.hypot(*(q - prev))
                n = max(1, math.ceil(d / STEP_M))
                for j in range(1, n + 1):
                    if left <= d * j / n:
                        return out
                    out.append((prev + (q - prev) * j / n, way))
                left -= d
                if d > 0.01:
                    heading = (q - prev) / d
                prev, k = q, k + step
            if leg == "north" and way["id"] == 518381821:
                break  # Hand the pavement back at the mapped eastern junction.
            best, score = None, -0.2
            for other, end in nodes[key(way["ll"][-1 if step > 0 else 0])]:
                if id(other) in seen or len(other["p"]) < 2:
                    continue
                a, b = other["p"][end], other["p"][1 if end == 0 else -2]
                v = (b - a) / max(1e-6, math.hypot(*(b - a)))
                sc = float(v @ heading) + (0.3 if other["cls"] == way["cls"] else 0.0)
                if sc > score:
                    best, score = (other, end), sc
            if best is None:
                return out
            way, end = best
            seen.add(id(way))
            step = 1 if end == 0 else -1
            k = 1 if end == 0 else len(way["p"]) - 2

    def span_at(s_data):
        return next(((a, b) for a, b in rail_bridges if a - 12.0 <= s_data <= b + 12.0), None)

    found = []
    for w in ways:
        for s_data, i, t in intersections(w["p"]):
            # Stay inside the valid survey bounds (avoiding Allston yard west of toe)
            from_m = start_d + s_data
            if from_m < 25.0 or s_data > s_arr[-1] - 10.0:
                continue
            here_xy = w["p"][i] + (w["p"][i + 1] - w["p"][i]) * t
            span = span_at(s_data)
            near_lc = bool(len(lc_arr) and np.hypot(*(lc_arr - here_xy).T).min() < 22.0)

            # Check if this crossing is inside a station plan that ALREADY builds a road overbridge here
            st_here = next((st for st in station_info if abs(s_data - st["s_data"]) < 322.0), None)
            if w["bridge"] or (w["layer"] > 0 and not span):
                kind = OVER
            elif span or w["tunnel"] or w["layer"] < 0:
                kind = UNDER
            elif near_lc:
                kind = LEVEL
            else:
                # Inspect real 3DEP bare-earth ground elevation on both sides of the rail
                gl = ground_grid.ground_over_rail(from_m, -22.0)
                gr = ground_grid.ground_over_rail(from_m, 22.0)
                if min(gl, gr) >= 3.5 or (max(gl, gr) >= 4.5 and min(gl, gr) >= -0.2):
                    kind = OVER
                elif max(gl, gr) <= -1.2 and min(gl, gr) <= -2.0:
                    kind = UNDER
                else:
                    continue

            if kind == OVER and st_here and len(st_here["bridges_xy"]) and np.hypot(*(st_here["bridges_xy"] - here_xy).T).min() < 20.0:
                # Already built as a sculpted bridge inside the station plan!
                continue

            # For `north` near Allston (from_m < 100 m), skip Massachusetts Turnpike (already in r2-allston-viaduct)
            if leg == "north" and from_m < 100.0:
                continue

            # Deduplicate identical way/crossing within 2 m
            found.append({
                "s_data": s_data, "from_m": from_m, "i": i, "t": t, "way": w,
                "kind": kind, "span": span, "in_station": st_here is not None,
                "station_pack": st_here["pack"] if st_here else None,
            })

    # Deduplicate same road crossing at same s_data within 2 m (keep widest)
    found.sort(key=lambda c: (c["s_data"], -c["way"]["half"]))
    dedup = []
    for c in found:
        if any(abs(o["s_data"] - c["s_data"]) < 2.5 and o["kind"] == c["kind"] and o["way"]["name"] == c["way"]["name"] and o["way"]["cls"] == c["way"]["cls"] for o in dedup):
            continue
        dedup.append(c)

    rows = []
    for c in dedup:
        w, i, t = c["way"], c["i"], c["t"]
        here = w["p"][i] + (w["p"][i + 1] - w["p"][i]) * t
        a, b = walk(w, i, t, -1), walk(w, i, t, 1)
        mid = len(a)
        p = np.array([q for q, _ in reversed(a)] + [here] + [q for q, _ in b])
        way_seq = [q for _, q in reversed(a)] + [w] + [q for _, q in b]
        k0 = int(np.hypot(le - here[0], ln - here[1]).argmin())
        at = np.vstack([place(p[mid::-1], k0)[::-1][:-1], place(p[mid:], k0)])
        side = at[:, 1]
        off = np.abs(side)
        if side.min() > -4.0 or side.max() < 4.0:
            # Road doesn't actually cross both sides of the rail
            continue

        # Surveyed ground relative to rail at each point along the road
        h = np.array([ground_grid.ground_over_rail(start_d + s_v, lat_v) for s_v, lat_v in at])
        run = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        outside = (side < DECK_LEFT_M) | (side > DECK_RIGHT_M)
        if w is memorial:
            # Clear the bed with the entire skewed deck, including its corners.
            outside = (side < -14.0) | (side > 18.0)
        lo = hi = mid
        tag = {OVER: "bridge", UNDER: "tunnel"}.get(c["kind"])
        while lo > 0 and (not outside[lo] or (tag and way_seq[lo - 1][tag])):
            lo -= 1
        while hi < len(p) - 1 and (not outside[hi] or (tag and way_seq[hi + 1][tag])):
            hi += 1

        if c["kind"] == OVER:
            ends = [float(h[max(0, lo - 2) : lo + 1].max()), float(h[hi : hi + 3].max())]
            need = np.array([np.interp(idx, [lo, hi], ends) for idx in range(lo, hi + 1)])
            near = off[lo : hi + 1] < 7.0
            if hi > lo:
                da = np.gradient(at[lo : hi + 1, 0])
                dr = np.maximum(0.5, np.gradient(run[lo : hi + 1]))
                lateral = np.clip(np.abs(da / dr), 0.0, 1.0) * (w["half"] + 2.0)
            else:
                lateral = np.array([w["half"] + 2.0])
            near |= np.minimum(off[lo : hi + 1], np.abs(side[lo : hi + 1] - 4.2)) <= lateral + 1.8
            lift = max(0.0, DECK_MIN_M - float(need[near].min()))
            h[lo : hi + 1] = need
            away = np.where(run < run[lo], run[lo] - run, np.maximum(0.0, run - run[hi]))
            h += lift * np.clip(1.0 - away / DECK_RAMP_M, 0.0, 1.0)
            if leg == "north" and w["id"] == 262605757:
                # Run the south approach down to the Commonwealth Avenue
                # landing outside the arch, clear of Soldiers Field Road.
                # Keep the deck level through the southern arch bearing.
                # A ramp to the rail centre lowers the skew girder over track 2.
                h[:mid] = np.interp(run[:mid], [0, run[lo], run[mid]-32], [3.5, 3.7, h[mid]])
            if w is memorial:
                # Bare earth dips into the cut. Carry a level deck between
                # the abutments and grade continuously to the two tie-ins.
                # Way 518381821 is nearly straight. Off the rail its
                # nearest sample jumps at the curve. Interpolate between
                # the mapped tie-ins rather than folding the pavement.
                join = next(idx for idx in range(mid, len(p)) if way_seq[idx]["id"] == 518381821) - 1
                for axis in (0, 1):
                    at[join:, axis] = np.interp(run[join:], [run[join], run[-1]], [at[join, axis], at[-1, axis]])
                deck = max(DECK_MIN_M, *ends)
                h = np.interp(run, [0, run[lo], run[hi], run[-1]], [h[0], deck, deck, h[-1]])
        elif c["kind"] == UNDER:
            ends = [float(h[max(0, lo - 1) : lo + 1].min()), float(h[hi : hi + 2].min())]
            away = np.where(run < run[lo], run[lo] - run, np.maximum(0.0, run - run[hi]))
            ramp = np.clip(1.0 - away / DECK_RAMP_M, 0.0, 1.0)
            level = [min(e, min(ends) + UNDER_FALL_M) for e in ends]
            h -= np.where(run < run[mid], ends[0] - level[0], ends[1] - level[1]) * ramp
            h[lo : hi + 1] = np.interp(run[lo : hi + 1], [run[lo], run[hi]], level)
            h -= max(0.0, float(h[lo : hi + 1].max()) + UNDER_CLEAR_M) * ramp
            if soldiers_field(w):
                # Bare-earth samples inside the paired cut vary between lanes.
                # Keep a common low point, with smooth approaches on both sides.
                # The first 150 m out of the fork are the level yard apron.
                apron = int(np.argmin(np.abs(at[:, 0] + start_d - 150)))
                west = 0 if apron < mid else len(run) - 1
                knots = {0: h[0], len(run) - 1: h[-1], lo: -UNDER_CLEAR_M, hi: -UNDER_CLEAR_M,
                         west: -0.22, apron: -0.22}
                indices = sorted(knots)
                h = np.interp(run, run[indices], [knots[idx] for idx in indices])
            if c["span"] and (c["span"][1] - c["span"][0]) > 250.0:
                c["span"] = None
        else:
            # LEVEL crossing: road meets rail head smoothly at 0.0 m across the tracks
            if c["in_station"]:
                # Station plans are level at GROUND = -0.2 m, road surface at -0.11 m
                h[:] = -0.11
            h[lo : hi + 1] = np.interp(run[lo : hi + 1], [run[lo], run[mid], run[hi]], [h[lo], 0.0, h[hi]])

        max_side = STATION_SIDE_M if (c["in_station"] and c["kind"] != OVER) else SIDE_M
        first_i = max([0, *(idx + 1 for idx in range(mid) if off[idx] > max_side or (off[idx] < 14.0 and off[idx:mid].max() > 30.0))])
        end_i = min([len(p), *(idx for idx in range(mid + 1, len(p)) if off[idx] > max_side or (off[idx] < 14.0 and off[mid:idx].max() > 30.0))])
        turns = np.flatnonzero(np.abs(np.diff(at[:, 0])) > 4.0 * STEP_M)
        first_i = max([first_i, *(int(x) + 1 for x in turns[turns < mid])])
        end_i = min([end_i, *(int(x) + 1 for x in turns[turns >= mid])])
        lo = max(lo, first_i)
        hi = min(hi, end_i - 1)
        if end_i - first_i < 2 or not (first_i <= lo <= mid <= hi < end_i):
            continue
        # Ensure steps fit int8 encoding (<= 63.5 m per segment in along/side, <= 12.7 m in height)
        pick = [first_i + idx for idx in thin(np.column_stack([at[first_i:end_i, :2], h[first_i:end_i]]), {lo - first_i, mid - first_i, hi - first_i})]
        pts_out = np.column_stack([at[pick, :2], h[pick]])
        # Verify int8 diffs won't overflow
        q_chk = np.rint(pts_out / [UNIT_M, UNIT_M, HEIGHT_M]).astype(int)
        if len(q_chk) > 1 and np.abs(np.diff(q_chk, axis=0)).max() > 127:
            # Fall back to dense points without thinning
            pick = list(range(first_i, end_i))
            pts_out = np.column_stack([at[pick, :2], h[pick]])
        rows.append((c, {"pts": pts_out, "mid": pick.index(mid), "lo": pick.index(lo), "hi": pick.index(hi)}))

    first_m, raw, wide = encode_crossings(rows)
    extra = f"  wideSpans: {json.dumps(wide, separators=(',', ':'))},\n" if wide else ""
    # Bearing ranges in the north survey frame. Split oversized concrete
    # walls into capped columns without moving their bearing lines.
    if leg == "north":
        column_bents = [
            [37458, 37475], [85449, 85450],
        ]
        extra += f"  columnBents: {json.dumps(column_bents)},\n"
    # The BU through arch clears both the Grand Junction and the river.
    # Lateral bearing positions and rise are estimates from the aerial and
    # side elevation. The two outer piers support the approach spans.
    graded = [round(c["s_data"], 1) for c, _ in rows if soldiers_field(c["way"])]
    if graded:
        extra += f"  gradedCuts: {json.dumps(graded)},\n"
    for c, _ in rows:
        if c["way"] is memorial:
            extra += f"  singleSpans: [{c['s_data']:.1f}],\n"
        if leg == "north" and c["way"]["id"] == 262605757:
            mark = round(c["s_data"], 1)
            extra += f"  throughArches: [[{mark}, 20, -34, 11, 62, -60]],\n"
    ts = f"""// Generated by tools/station-refs/portland/crossings.py. Ground: USGS 3DEP 1 m. Streets: © OpenStreetMap contributors, ODbL 1.0.
export const CROSSINGS = {{
  firstM: {first_m:.1f}, alongM: {UNIT_M}, sideM: {UNIT_M}, heightM: {HEIGHT_M}, halfM: {HALF_UNIT_M},
  data: '{base64.b64encode(raw).decode()}',
{extra}  piers: [],
  legs: [],
  yards: [],
  mouths: []
}} as const
"""
    out_path = TOWNS_OUT / f"{leg}Crossings.ts"
    out_path.write_text(ts)
    kinds = Counter(["over", "under", "level"][c["kind"]] for c, _ in rows)
    print(f"[{leg}] {len(rows)} crossings ({dict(kinds)}), {len(ts) // 1024} KB raw, {len(gzip.compress(ts.encode())) // 1024} KB gzip -> {out_path.relative_to(ROOT)}")
    if leg == "coast":
        for c, r in rows:
            kname = ["over", "under", "level"][c["kind"]]
            h_mid = r["pts"][r["mid"], 2]
            print(f"  from={c['from_m']:7.1f} s={c['s_data']:8.1f} {kname:5} {c['way']['hw']:13} {c['way']['name'][:24]:24} h={h_mid:+5.1f}m {'[station]' if c['in_station'] else ''}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--leg", choices=["coast", "north", "all"], default="all")
    ap.add_argument("--pbf-dir", type=Path, default=None)
    args = ap.parse_args()

    pbf_dir = args.pbf_dir
    if pbf_dir is None:
        for cand in [
            ROOT / ".cache/geofabrik",
            Path("/Users/ruyyi/orca/workspaces/chill-window/cw-nec-realdata/.cache/geofabrik"),
            Path("/Users/ruyyi/orca/workspaces/chill-window/cw-nec-freeport/.cache/geofabrik"),
        ]:
            if (cand / "coast-0.osm.pbf").exists():
                pbf_dir = cand
                break
    if pbf_dir is None:
        raise FileNotFoundError("Could not find geofabrik piece PBFs; run towns.mjs --fetch or pass --pbf-dir")

    geom = load_route_geometry()
    legs = ["coast", "north"] if args.leg == "all" else [args.leg]
    for leg in legs:
        build_leg(leg, geom, pbf_dir)


if __name__ == "__main__":
    main()
