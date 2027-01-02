"""Real streets beside an open line, as rows of points in line coordinates.

usage: legroads.py LINE PROFILE.json.gz ROADS.geojsonl [FROM:TO,...]

LINE and PROFILE are those of legscape.py; the result is src/generated/lines/<LINE>/roads.ts in the format of src/world/stations/legRoads.ts. Optional survey-distance windows preserve every road outside the reviewed area. ROADS holds the OSM streets and level crossings of the same extract:
  osmium tags-filter leg.osm.pbf w/highway n/railway=level_crossing -o roads.osm.pbf
  osmium export roads.osm.pbf --geometry-types=point,linestring -f geojsonseq -o ROADS.geojsonl
The station kits draw their own streets within KIT_M of a stop, and the bridges over the line with KIT_APPROACH_M of street behind each end.
legcrossings.py holds the streets that cross the line on the open part, with their heights: run it first, this file leaves them out.
A street goes on over a tunnel of the line and at a level crossing of the map. At every other place it stops at the bed,
also where it passes under the line: paint on the bed would read as a level crossing.
With `signs` in the line settings the file also holds the furniture of the motorways that the map knows: the ends of their tunnels, their noise walls and
the names of their exits (`w/wall=noise_barrier w/barrier=noise_barrier n/highway=motorway_junction` in the filter above). Needs numpy, and pyproj outside Switzerland.
Then run node tools/station-refs/lib/lines.mjs, and bake the packs of both stops: their painted streets leave out what this file holds.
"""
import base64
import gzip
import json
import math
import sys
from collections import Counter, defaultdict

import numpy as np

from line import with_scenery_registration, ROOT, load_line, map_coordinates, output
from trace_index import TraceIndex

# Class of the station kits (ROAD_CODES in lib/kit.mjs). A ramp is a narrow street in one direction.
CLASSES = {"motorway": 0, "trunk": 1, "primary": 2, "secondary": 3, "tertiary": 4, "unclassified": 5, "residential": 6, "living_street": 7, "pedestrian": 8, "service": 9,
           "motorway_link": 5, "trunk_link": 5, "primary_link": 5, "secondary_link": 5, "tertiary_link": 5}


def highway_of(tags, keep_existing=False):
    kind = tags.get("highway")
    if keep_existing and kind == "construction" and (tags.get("bridge", "no") != "no" or tags.get("condition")):
        # Existing roads closed for rehabilitation retain their physical surface.
        return tags.get("construction")
    return kind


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
# The deck of a motorway over a tunnel mouth of the line goes on this far in front of it.
MOUTH_M = 25
# A road right beside the line keeps on when it is this much nearer than BESIDE_M allows.
WALLED_M = 4
SEARCH = 60
LOST_M = 700
# Two streets this near to each other meet.
JOIN_M = 2
# Motorway tunnels: a shorter one is a passage under a street or a bridge for deer, and stays open.
OPEN_TUNNEL_M = 90
# A noise wall belongs to a motorway this near, and stands this far from the line. Its height where the map has none is estimated.
WALL_ROAD_M, WALL_LINE_M, WALL_REACH_M, WALL_HIGH_M = 32, 14, 420, 3.5
EXIT_REACH_M, EXIT_AHEAD_M = 400, 1000
SAME_STREET_M, LAP_M = 1.6, 4
# Between the two carriageways of a motorway: the median with its guard rails, how far apart they still belong together, and the narrowest lane.
MEDIAN_M, MEDIAN_REACH_M, MEDIAN_STEP_M, NARROW_LANE_M = 1.6, 30, 12, 3.25
STEP_M, KEEP_M, FLAT_M, UNIT_M, MIN_M, LINK_M, JUMP_M = 4, 60, 0.6, 0.5, 12, 1.5, 250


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


def separate_split(ways, cfg):
    """The inner branch of a divided motorway can have only a directional lane count.
    Keep the forward-only branch clear of the opposing through lanes in both bakes.
    Project in metres before clipping at the crossing/approach hand-off."""
    spec = cfg.get("splitMedian")
    if not spec:
        return
    west, south, east, north = spec["bounds"]
    def inside(ll):
        return (ll[:, 0] >= west) & (ll[:, 0] <= east) & (ll[:, 1] >= south) & (ll[:, 1] <= north)
    near = [w for w in ways if w["cls"] == 0 and w["oneway"] and w["name"] == spec["name"] and inside(w["ll"]).any()]
    # Segment direction distinguishes the opposite roadway from a parallel branch.
    pairs = [(a, b, w["lanes"]) for w in near if not w.get("forward") and "lanes" in w for a, b in zip(w["p"], w["p"][1:])]
    for w in near:
        if not (lanes := w.get("forward")):
            continue
        half = 1.75 * lanes + 0.25
        if "half" in w:
            w["half"] = half
        else:
            w["own"] = 2 * half
        p = w["p"]
        tangent = np.gradient(p, axis=0)
        for i in np.flatnonzero(inside(w["ll"])):
            v = tangent[i] / max(1e-6, np.linalg.norm(tangent[i]))
            best, offset = math.inf, 0
            for a, b, other in pairs:
                d = b - a
                n = np.linalg.norm(d)
                if n < 0.01 or v @ d > -0.9 * n:
                    continue
                t = np.clip((p[i] - a) @ d / (n * n), 0, 1)
                delta = p[i] - (a + t * d)
                distance = np.linalg.norm(delta)
                if distance < best:
                    best = distance
                    clear = half + 1.75 * other + 0.5 + spec["medianM"]
                    offset = max(0, clear - distance) * delta / max(distance, 1e-6)
            p[i] += offset


def keep_apart(ways):
    """Narrows the carriageways of a motorway so that a median stays between them. `ways` holds (points on the map, width, lanes); the result is the widths."""
    mid, way, index = [], [], []
    for k, (p, _, _) in enumerate(ways):
        for a, b in zip(p, p[1:]):
            size = math.hypot(*(b - a))
            n = max(1, round(size / MEDIAN_STEP_M))
            for t in (np.arange(n) + 0.5) / n:
                mid.append(a + (b - a) * t)
                way.append((b - a) / max(size, 1e-9))
                index.append(k)
    out = [w for _, w, _ in ways]
    if not mid:
        return out
    mid, way, index, cells = np.array(mid), np.array(way), np.array(index), defaultdict(list)
    for i, c in enumerate(np.floor(mid / MEDIAN_REACH_M).astype(int)):
        cells[tuple(c)].append(i)
    gaps = defaultdict(list)
    for (x, y), here in cells.items():
        there = np.array([i for a in (-1, 0, 1) for b in (-1, 0, 1) for i in cells.get((x + a, y + b), ())])
        for i in here:
            d = mid[there] - mid[i]
            side = np.abs(d[:, 0] * way[i][1] - d[:, 1] * way[i][0])
            beside = (way[there] @ way[i] < -0.95) & (np.abs(d @ way[i]) < MEDIAN_STEP_M) & (side < MEDIAN_REACH_M) & (index[there] != index[i])
            if beside.any():
                gaps[index[i]].append(side[beside].min())
    for k, gap in gaps.items():
        _, width, lanes = ways[k]
        out[k] = min(width, max(lanes * NARROW_LANE_M + EDGE_M, float(np.percentile(gap, 25)) - MEDIAN_M))
    return out


def track_of(tags):
    surface, grade = tags.get("surface"), tags.get("tracktype")
    if surface in PAVED or surface is None and grade == "grade1":
        return SERVICE, False
    return TRACK, surface in SOFT or surface is None and grade in ("grade4", "grade5")


def tunnel_chains(ways):
    """The length of the whole tunnel that each motorway tunnel way is a part of, by its index."""
    at, group = defaultdict(list), {}
    tunnels = [i for i, w in enumerate(ways) if w["tunnel"] and w["high"]]
    for i in tunnels:
        for c in (ways[i]["ll"][0], ways[i]["ll"][-1]):
            at[key(c)].append(i)
    for i in tunnels:
        if i in group:
            continue
        chain, work = {i}, [i]
        while work:
            for c in (ways[(j := work.pop())]["ll"][0], ways[j]["ll"][-1]):
                fresh = set(at[key(c)]) - chain
                chain |= fresh
                work += fresh
        size = sum(np.hypot(*np.diff(ways[j]["p"], axis=0).T).sum() for j in chain)
        group.update(dict.fromkeys(chain, size))
    return group


def key(p):
    return round(p[0], 6), round(p[1], 6)


def simplify(p, place=None):
    """Drops points on the line between their neighbours. A point stays every KEEP_M, on the map and in `place` (metres along the line and to its right):
    on the inner side of a bend a short way goes far along the line."""
    out, i = [0], 0
    while i < len(p) - 1:
        j = i + 1
        for k in range(i + 2, len(p)):
            d = p[k] - p[i]
            n = math.hypot(*d)
            q = p[i + 1:k] - p[i]
            if n > KEEP_M or (place is not None and np.abs(place[k] - place[i]).max() > KEEP_M) or (np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) > FLAT_M * n).any():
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
            # and a motorway/trunk is never covered by a lower-class ramp/street crossing beneath it, nor such a street by its deck.
            if bridge and kind in (1, 2):
                continue
            if (cls <= 1) != (c_cls <= 1) and (cls <= 1 or kind == 0):
                continue
        else:
            s, c_cls = item, cls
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
        # A street of another class under a skew deck is not the street on the deck.
        aligned = np.abs((q_dir * s_dir).sum(1)) > (0.85 if cls == c_cls else 0.985)
        with_next = same[:-1] & same[1:] & aligned
        on |= np.concatenate([with_next, [False]]) | np.concatenate([[False], with_next])
    return on


def beside_bed(side, half, cls=9, slack=0):
    """Moves each stretch of a street that only touches the clearance of the bed to its edge."""
    out = side.copy()
    for sign, bed_edge in ((1, CLEAR_RIGHT_M), (-1, CLEAR_LEFT_M)):
        clear = bed_edge + half
        # Parallel motorways/trunks that stay strictly on one side of the tracks (never entering the rail bed)
        # nudge cleanly to the clearance line instead of being chopped into a dead-end wall.
        min_keep = min(clear - BESIDE_M, bed_edge + 1.5 - slack) if cls <= 1 else clear - BESIDE_M - slack
        away = side * sign
        for a, b in runs((np.abs(side) < clear) if sign > 0 else (away < clear) & (away > -CLEAR_RIGHT_M - half)):
            if away[a:b].min() >= min_keep:
                out[a:b] = sign * (clear + UNIT_M)
    return out


def exit_signs(exits, high, place, cfg):
    """[metres along, metres right, colours of the country, number, name, metres to the exit] of the signs at an exit and before it."""
    starts, ends, through = defaultdict(list), defaultdict(list), defaultdict(list)
    for w in high:
        if w["cls"] == 0:
            ends[key(w["ll"][-1])].append(w)
            for i, c in enumerate(w["ll"]):
                through[key(c)].append((w, i))
        elif w["cls"] == 5:
            starts[key(w["ll"][0])].append(w)
    out = []
    for c, name, ref in exits:
        here = next(iter(through[key(c)]), None)
        if here is None or not starts[key(c)]:
            continue
        w, i = here
        q, left, spots = w["p"][i], EXIT_AHEAD_M, [(w["p"][i], 0)]
        while True:
            if i == 0:
                before = next((o for o in ends[key(w["ll"][0])] if o is not w), None)
                if before is None:
                    break
                w, i = before, len(before["p"]) - 1
                continue
            d = np.hypot(*(w["p"][i - 1] - q))
            if d >= left:
                spots.append((q + (w["p"][i - 1] - q) * left / d, EXIT_AHEAD_M))
                break
            left, q, i = left - d, w["p"][i - 1], i - 1
        for p, ahead in spots:
            _, along, side = place(np.array([p]))
            if 14 < abs(side[0]) < EXIT_REACH_M and cfg["fromM"] < along[0] < cfg["toM"]:
                land = [k for a, k in cfg["signs"] if a <= along[0]][-1]
                out.append([round(float(along[0])), round(float(side[0])), land, ref, name, ahead])
    return out


def drop_loose(rows, streets, first, last):
    """Leaves out each service street and track that ends in the open, and then the one that led to it, until none is left.
    Between `first` and `last` (metres along the line) no station kit goes on with a street. The street behind a bridge over the line stays: a deck may not end in the air."""
    cells = defaultdict(set)
    def mark(k, pts):
        for a, b in zip(pts, pts[1:]):
            n = max(1, math.ceil(math.hypot(*(b - a)) / JOIN_M))
            for q in a + (b - a) * np.linspace(0, 1, n + 1)[:, None]:
                cells[int(q[0] // JOIN_M), int(q[1] // JOIN_M)].add(k)
    lines = [np.array(pts, float) * UNIT_M for _, pts in rows]
    for k, pts in enumerate(lines + [np.asarray(s[0] if isinstance(s, tuple) else s, float) for s in streets]):
        mark(k, pts)
    gone = set()
    def loose(k):
        for q in (lines[k][0], lines[k][-1]):
            i, j = int(q[0] // JOIN_M), int(q[1] // JOIN_M)
            if first < q[0] < last and not any(o != k and o not in gone for a in (-1, 0, 1) for b in (-1, 0, 1) for o in cells.get((i + a, j + b), ())):
                return True
        return False
    from legcrossings import OVER
    ends = [s[0][i] for s in streets if isinstance(s, tuple) and s[1] == OVER for i in (0, -1)]
    behind = lambda k: any(np.hypot(*(np.subtract(e, q))) < LAP_M + JOIN_M for e in ends for q in (lines[k][0], lines[k][-1]) if abs(e[0] - q[0]) < 9)
    small = [k for k, (head, _) in enumerate(rows) if head & 15 in (SERVICE, TRACK) and not behind(k)]
    while fresh := [k for k in small if k not in gone and loose(k)]:
        gone.update(fresh)
    return [r for k, r in enumerate(rows) if k not in gone], len(gone)


def main(name, profile, roads, windows=None):
    from legcrossings import held

    line, streets = load_line(name), held(name, meta=True)
    cfg, lead = line["roads"], line["leadM"]
    _, to_map = map_coordinates(line["epsg"])
    data = json.load(gzip.open(profile) if profile.endswith(".gz") else open(profile))
    if "points" in data:
        # A retained source rail trace is sufficient for this two-dimensional
        # projection. No elevation is read or invented for a street here.
        dist, e, n = (np.array([r[k] for r in data["points"]], float) for k in ("s", "e", "n"))
    else:
        s = [r for r in data["samples"] if r[5] is not None]
        dist, e, n = (np.array([r[k] for r in s], float) for k in (0, 3, 4))
    at = np.arange(0, dist[-1], 5.0)
    le, ln = np.interp(at, dist, e), np.interp(at, dist, n)
    te, tn = np.gradient(le), np.gradient(ln)
    norm = np.hypot(te, tn)
    te, tn = te / norm, tn / norm
    stops = []
    for stop in (line["from"], line["to"]):
        frame = ROOT / f"docs/landscape/stations/osm/{stop}.json"
        # A proposed approach can precede its station kit on a closed line.
        if not frame.exists():
            frame = frame.with_suffix(".line.json")
        lat, lon = json.loads(frame.read_text())["frame"]["origin"]
        stops.append(to_map(lon, lat))
    text = output(name, "profile").read_text()
    spans = {k: json.loads(text.split(f"export const {k}")[1].split("=", 1)[1].split("\n")[0]) for k in ("TUNNELS", "BRIDGES")}
    if line.get("crossings", {}).get("gradeSeparatedRoadsOnly"):
        # Only the separately baked underpasses cut through the bed. A bridge
        # tag alone cannot establish clearance for a street painted at grade.
        spans["BRIDGES"] = []
    reach = np.interp(at, *zip(*cfg["reachM"]))

    skip_service = SERVICE_SKIP | (DRIVEWAY_SKIP if cfg.get("skipDriveways") else set())
    # Some imported widths include the entire right of way. Match the reviewed
    # end node as well as the name so another street never inherits the section.
    pavement = {(street, lon, lat): width for street, lon, lat, width in cfg.get("pavementWidths", [])}
    matched = set()
    separated_motorway = bool(line.get("crossings", {}).get("gradeSeparatedRoadsOnly")) and not cfg.get("hardShoulders")
    ways, seen, crossings, screens, exits = [], set(), [], [], []
    for row in open(roads):
        f = json.loads(row.lstrip("\x1e"))
        tags, g = f["properties"], f["geometry"]
        if g["type"] == "Point":
            if tags.get("railway") == "level_crossing":
                q = np.array(to_map(*g["coordinates"]))
                if np.hypot(le - q[0], ln - q[1]).min() < 8:
                    crossings.append(q)
            elif tags.get("highway") == "motorway_junction" and tags.get("name") and not tags["name"].startswith(("Parkplatz", "Rast")) and "signs" in cfg:
                exits.append((np.array(g["coordinates"], float), tags["name"].split(";")[0], tags.get("ref", "")))
            continue
        if g["type"] != "LineString":
            continue
        if "signs" in cfg and "noise_barrier" in (tags.get("wall"), tags.get("barrier")):
            c = np.array(g["coordinates"], float)
            screens.append((np.column_stack(to_map(c[:, 0], c[:, 1])), number(tags.get("height", 0)) or WALL_HIGH_M))
            continue
        cls, soft = CLASSES.get(highway_of(tags, separated_motorway)), False
        track = tags.get("highway") == "track" and "tracksM" in cfg
        if track:
            cls, soft = track_of(tags)
        elif cls in (5, 6, 9) and cfg.get("widths") == "mapped":
            surf = tags.get("surface")
            if surf in SOFT or surf in UNPAVED_GRAVEL:
                cls, soft = TRACK, surf in SOFT
        # A gallery of a motorway (covered=yes) reads as a tunnel with two mouths.
        # Open-sided customs booths carry the mapped lanes through the canopy.
        # Match the OSM node as well as the road name, never a tunnel.
        canopy = (tags.get("covered") == "yes" and tags.get("tunnel", "no") == "no"
                  and any(tags.get("name") == name and node in g["coordinates"]
                          for name, node in cfg.get("openCanopies", [])))
        gallery = tags.get("covered") == "yes" and not canopy
        if cls is None or tags.get("area") == "yes" or tags.get("service") in skip_service or gallery and not ("signs" in cfg and cls <= 1):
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
                     "own": width_of(tags, cls, separated_motorway) if cfg.get("widths") == "mapped" else None, "bare": tags.get("lane_markings") == "no", "bridge": tags.get("bridge", "no") != "no", "tunnel": gallery or tags.get("tunnel", "no") != "no",
                     "high": tags["highway"].startswith(("motorway", "trunk")), "name": tags.get("name"), "ll": c, "p": np.column_stack([x, y])})
        if cfg.get("splitMedian") and cls == 0 and not tags.get("lanes"):
            ways[-1]["forward"] = int(number(tags.get("lanes:forward", 0)))
        ways[-1]["unsized"] = not tags.get("width") and not tags.get("lanes")
        # Some MassGIS widths describe both carriageways on each one-way way.
        if ways[-1]["oneway"] and tags.get("name") in cfg.get("dividedWidths", {}):
            ways[-1]["own"] = cfg["dividedWidths"][tags["name"]]
        if pavement:
            for end in (c[0], c[-1]):
                control = (tags.get("name"), *end)
                if control in pavement:
                    if control in matched or not 1.5 <= pavement[control] <= 25:
                        raise ValueError(f"Ambiguous or invalid pavement width at {control}")
                    ways[-1]["own"] = pavement[control]
                    matched.add(control)

        if ways[-1]["own"] and cls <= 1 and ways[-1]["oneway"]:
            ways[-1]["lanes"] = int(number(tags.get("lanes", 0))) or 2
    separate_split(ways, cfg)
    if "signs" in cfg:
        twins = [w for w in ways if "lanes" in w]
        for w, width in zip(twins, keep_apart([(w["p"], w["own"], w["lanes"]) for w in twins])):
            w["own"] = width

    # Where three or more arms meet, a marked street loses its paint for the width of the widest other arm.
    arms, widest = Counter(), defaultdict(list)
    for w in ways:
        for i, c in enumerate(w["ll"]):
            arms[key(c)] += 1 if i in (0, len(w["ll"]) - 1) else 2
            widest[key(c)].append(w)
    if missing := pavement.keys() - matched:
        raise ValueError(f"Unmatched pavement widths: {missing}")
    # A short unsized continuation carries the full viaduct width to the fork.
    # Leave tagged widths and the individual branches beyond the fork alone.
    bridge_forks = set()
    if limit := cfg.get("matchBridgeApproachesM"):
        for w in ways:
            if not w["unsized"] or w["bridge"] or w["oneway"] or w["cls"] > MARKED_CLASS:
                continue
            if np.hypot(*np.diff(w["p"], axis=0).T).sum() > limit:
                continue
            for end in (0, -1):
                at_end = key(w["ll"][end])
                if arms[at_end] != 2 or arms[key(w["ll"][-1 - end])] < 3:
                    continue
                for span in widest[at_end]:
                    if span["bridge"] and span["cls"] == w["cls"] and not span["oneway"] and span["own"]:
                        w["own"] = span["own"]
                        bridge_forks.add(key(w["ll"][-1 - end]))
    if cfg.get("skipDeadEndService"):
        ways = [w for w in ways if w["cls"] != SERVICE or
                (cfg.get("keepNamedService") and (w["name"] or w["bridge"])) or
                (arms[key(w["ll"][0])] > 1 and arms[key(w["ll"][-1])] > 1)]

    source_index = TraceIndex(le, ln) if line.get("sceneryRegistration") else None

    def place(p):
        if source_index:
            k = np.array([source_index.nearest(q) for q in p])
            d = p - np.column_stack([le[k], ln[k]])
            return k, at[k] + d[:, 0] * te[k] + d[:, 1] * tn[k] + lead, d[:, 0] * tn[k] - d[:, 1] * te[k]
        k = [int(np.hypot(le - p[0][0], ln - p[0][1]).argmin())]
        for q in p[1:]:
            i = max(0, k[-1] - SEARCH)
            near = np.hypot(le[i:k[-1] + SEARCH] - q[0], ln[i:k[-1] + SEARCH] - q[1])
            # A street that comes back from far away can meet another part of a line that bends.
            if near.min() > LOST_M:
                i = max(0, SEARCH * int(np.hypot(le[::SEARCH] - q[0], ln[::SEARCH] - q[1]).argmin()) - SEARCH)
                near = np.hypot(le[i:i + 2 * SEARCH] - q[0], ln[i:i + 2 * SEARCH] - q[1])
            k.append(i + int(near.argmin()))
        k = np.array(k)
        d = p - np.column_stack([le[k], ln[k]])
        return k, at[k] + d[:, 0] * te[k] + d[:, 1] * tn[k] + lead, d[:, 0] * tn[k] - d[:, 1] * te[k]

    prepared, approach, under_past = [], {}, []
    chains = tunnel_chains(ways) if "signs" in cfg else {}
    inside = Counter(key(c) for i in chains for c in (ways[i]["ll"][0], ways[i]["ll"][-1]))
    portals = []
    for i, w in enumerate(ways):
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
        # Keep the full width of a mapped boulevard beside restored double
        # track. The real single track leaves more room at its inner kerb.
        for street, start, end in cfg.get("rightSetbacks", []):
            if w["name"] == street:
                near = (along >= start) & (along <= end) & (side > 0)
                side[near] = np.maximum(side[near], CLEAR_RIGHT_M + half + UNIT_M)
        side = beside_bed(side, half, w["cls"], WALLED_M if "signs" in cfg else cfg.get("parallelClearanceM", 0))
        past = at[k] + lead
        free = np.zeros(len(p), bool)
        for a, b in spans["TUNNELS"]:
            over = PORTAL_M - (MOUTH_M if w["high"] and "signs" in cfg else 0)
            free |= (past > a + lead + over) & (past < b + lead - over)
        in_kit = min(r[len(r) // 2] for r in radius) < KIT_LINE_M
        run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        under = [] if w["bridge"] else [i for i in np.flatnonzero(side[:-1] * side[1:] <= 0) if abs(side[i]) < 8 and any(a + lead - BRIDGE_M < past[i] < b + lead + BRIDGE_M for a, b in spans["BRIDGES"])]
        if i in chains:
            if chains[i] < OPEN_TUNNEL_M:
                w["tunnel"] = False
            else:
                portals += [(round(along[k]), round(side[k])) for k, c in ((0, w["ll"][0]), (-1, w["ll"][-1])) if inside[key(c)] == 1 and arms[key(c)] > 1 and abs(side[k]) < reach.max()]
        # Here the hill of the game is thicker than the real one, and the highway stays in its tunnel.
        for a, b in cfg.get("boredM", []) if w["high"] else []:
            hidden = keep & (along > a) & (along < b)
            keep &= ~hidden
            portals += [(round(along[m]), round(side[m])) for i0, i1 in runs(hidden) for m, o in ((i0, i0 - 1), (i1 - 1, i1)) if 0 <= o < len(p) and keep[o]]
        # The map calls a short passage under the line a tunnel. Every other tunnel is out of sight.
        # A mapped short tunnel under a separate highway deck is open
        # beneath that deck in the game. Preserve its surveyed endpoints.
        under_deck = any(w["name"] == street and lo <= along.min() and along.max() <= hi
                         for street, lo, hi in cfg.get("underDecks", []))
        if w["tunnel"] and not under_deck and (not under or run[-1] > 2 * UNDER_M):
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

    walls, high = [], [w for w in prepared if w["high"]]
    if screens and high:
        road = np.vstack([w["pts"] for w in high])
        for p, tall in screens:
            run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
            at_m = np.linspace(0, run[-1], max(2, math.ceil(run[-1] / STEP_M) + 1))
            q = np.column_stack([np.interp(at_m, run, p[:, 0]), np.interp(at_m, run, p[:, 1])])
            if np.hypot(le[::40] - q[len(q) // 2, 0], ln[::40] - q[len(q) // 2, 1]).min() > 1500:
                continue
            _, along, side = place(q)
            near = np.array([np.hypot(*(road - v).T).min() < WALL_ROAD_M for v in q])
            keep = near & (np.abs(side) > WALL_LINE_M) & (np.abs(side) < WALL_REACH_M) & (along > cfg["fromM"]) & (along < cfg["toM"])
            for a, b in runs(keep):
                if b - a < 3:
                    continue
                part = np.column_stack([along[a:b], side[a:b]])
                walls.append([round(tall * 10), *(round(v / UNIT_M) for k in simplify(part) for v in part[k])])
    signs = exit_signs(exits, [w for w in ways if w["high"]], place, cfg) if exits else []

    # A rail-side service deck can end inside the cut of the cross street.
    # Carry its grade to dry ground along the two mapped, unbranched approaches.
    for start, end, distance in cfg.get("serviceDeckApproaches", []):
        for deck in prepared:
            if deck["cls"] != SERVICE or not deck["bridge"] or not start <= deck["along"].mean() <= end:
                continue
            for tip in (0, -1):
                joint = key(deck["ll"][tip])
                if arms[joint] != 2:
                    continue
                for arm in widest[joint]:
                    if arm is deck or arm["bridge"] or arm["cls"] != SERVICE or "keep" not in arm:
                        continue
                    order = np.arange(len(arm["run"]))
                    if key(arm["ll"][-1]) == joint:
                        order = order[::-1]
                    path = order[np.abs(arm["run"][order] - arm["run"][order[0]]) <= distance]
                    if len(path) < 2 or len(path) == len(order) or not arm["keep"][path].all():
                        continue
                    for field in ("pts", "along", "side", "keep"):
                        extra = arm[field][path[1:]]
                        deck[field] = np.concatenate([extra[::-1], deck[field]] if tip == 0 else [deck[field], extra])
                    arm["keep"][path[:-1]] = False
                    deck["run"] = np.r_[0, np.cumsum(np.hypot(*np.diff(deck["pts"], axis=0).T))]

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
            scrap = w["high"] and "signs" in cfg and np.abs(w["side"][a:b]).max() < 40
            if run[b - 1] - run[a] < (LINK_M if link and not scrap else MIN_M):
                continue
            cuts = [a, *(i for i in range(a + 1, b - 1) if plain[i] != plain[i + 1 if plain[i] else i - 1]), b - 1]
            # The inbound carriageway loses paint at the end of its way.
            # The normal outgoing cuts above miss that final unpainted run.
            if w["oneway"] and key(w["ll"][-1]) in bridge_forks and b == len(p):
                cuts.extend(i for i in range(a + 1, b - 1) if plain[i] and not plain[i - 1])
            # Continue an existing bridge over a submerged approach in the coarse lake grid.
            extensions = [(lo, hi) for name, lo, hi in cfg.get("bridgeApproaches", []) if w["name"] == name]
            for lo, hi in extensions:
                for m in (lo, hi):
                    if min(w["along"][a], w["along"][b - 1]) < m < max(w["along"][a], w["along"][b - 1]):
                        cuts.append(a + int(np.argmin(np.abs(w["along"][a:b] - m))))
            fills = [(lo, hi) for name, lo, hi in cfg.get("bridgeFillSides", []) if w["name"] == name]
            for lo, hi in fills:
                for side in (lo, hi):
                    if min(w["side"][a], w["side"][b - 1]) < side < max(w["side"][a], w["side"][b - 1]):
                        cuts.append(a + int(np.argmin(np.abs(w["side"][a:b] - side))))
            cuts = sorted(set(cuts))
            for i, j in zip(cuts, cuts[1:]):
                part = np.arange(i, j + 1)
                pick = part[simplify(p[part], np.column_stack([w["along"], w["side"]])[part])]
                head = w["cls"] + (ONEWAY if w["oneway"] else 0) + (JUNCTION if plain[(i + j) // 2] else 0) + (BRIDGE if w["bridge"] else 0)
                if any(lo <= w["along"][(i + j) // 2] <= hi for lo, hi in extensions) or any(lo <= w["side"][(i + j) // 2] <= hi for lo, hi in fills):
                    head |= BRIDGE
                if w["own"]:
                    head += OWN_WIDTH + (min(255, round(w["own"] / WIDTH_UNIT_M)) << 8)
                rows.append((head, [(round(w["along"][q] / UNIT_M), round(w["side"][q] / UNIT_M)) for q in pick]))
            km += (run[b - 1] - run[a]) / 1000

    trimmed = 0
    if cfg.get("skipDeadEndService") and "signs" in cfg:
        rows, trimmed = drop_loose(rows, streets, max(cfg["fromM"], KIT_M) + 100, min(cfg["toM"], dist[-1] - KIT_M) - 100)

    parts, direct = [], []
    for head, pts in rows:
        # On the inside of the Pawtucket bend, two adjacent OSM points on
        # I-95 project to rail arms over 190 m apart. Keep the original chord.
        direct_link = head & ONEWAY and head & 15 in (0, 5) and any(
            lo <= min(a[0], b[0]) * UNIT_M and max(a[0], b[0]) * UNIT_M <= hi
            and abs(b[0] - a[0]) * UNIT_M > KEEP_M
            for lo, hi in cfg.get("directLinkWindows", []) for a, b in zip(pts, pts[1:]))
        if direct_link or (line.get("sceneryRegistration") and any(max(abs(b[k] - a[k]) for k in (0, 1)) > JUMP_M / UNIT_M for a, b in zip(pts, pts[1:]))):
            # The closest arm of a curved railway can change by hundreds of
            # route metres across a four-metre street segment. Preserve its
            # world-space chord: inserting line-coordinate deltas would take
            # a detour around the railway bend, and splitting would lose it.
            direct.append([head & 255, head >> 8, *[v * UNIT_M for p in pts for v in p]])
            continue
        # A road is drawn by the tile containing its first rail kilometre.
        # Share the boundary point so long roads survive when that tile unloads.
        reach = cfg.get("maxRoadRunM") if not head & BRIDGE else None
        out = [[pts[0]]]
        for a, b in zip(pts, pts[1:]):
            # On the inner side of a bend two near points can lie far apart along the line. The street goes on over a short jump, and a new row starts after a long one.
            jump = max(abs(b[0] - a[0]), abs(b[1] - a[1]))
            if jump > JUMP_M / UNIT_M:
                out.append([b])
                continue
            n = math.ceil(jump / 127) or 1
            for q in ([round(u + (v - u) * k / n) for u, v in zip(a, b)] for k in range(1, n + 1)):
                if len(out[-1]) == 255 or (reach and abs(q[0] - out[-1][0][0]) * UNIT_M > reach):
                    out.append([out[-1][-1]])
                out[-1].append(q)
        parts += [(head, q) for q in out if len(q) > 1]
    # At the join with a stop survey a road can be cut into stubs either side of the rail.
    # Replace only the clipped approaches between the two original junctions, keeping both nodes.
    for road in cfg.get("viaductRoads", []):
        for ends in road["approaches"]:
            start, end = [tuple(round(v / UNIT_M) for v in p) for p in ends]
            matches = [i for i, (head, points) in enumerate(parts) if head & 15 == road["class"]
                       and tuple(points[0]) == start and tuple(points[-1]) == end]
            if len(matches) != 1:
                raise ValueError(f'Check {road["name"]} approaches against the new survey')
            parts.pop(matches[0])
        direct.append([road["class"] | OWN_WIDTH, round(road["widthM"] / WIDTH_UNIT_M),
                       *[v for point in road["points"] for v in point]])
    parts.sort(key=lambda q: q[1][0][0])
    first = last = parts[0][1][0][0] if parts else 0
    raw = bytearray()
    for head, pts in parts:
        gap = pts[0][0] - last
        # Settlements can be more than 65535 half-metres apart. The direct
        # format preserves the next road without adding dummy segments.
        if gap > 65535:
            direct.append([head & 255, head >> 8, *[v * UNIT_M for p in pts for v in p]])
            continue
        last = pts[0][0]
        raw += bytes([head & 255, *([head >> 8] if head & OWN_WIDTH else []), len(pts)]) + gap.to_bytes(2, "little") + pts[0][1].to_bytes(2, "little", signed=True)
        for a, b in zip(pts, pts[1:]):
            raw += bytes([(b[0] - a[0]) & 255, (b[1] - a[1]) & 255])
    extra = "" if "signs" not in cfg else "".join(f",\n  {k}: {json.dumps(sorted(v), separators=(',', ':'), ensure_ascii=False)}" for k, v in (("portals", set(portals)), ("walls", walls), ("exits", signs)))
    if continuous := cfg.get("continuousGradesM"):
        extra += f",\n  continuousGradesM: {json.dumps(continuous, separators=(',', ':'))}"
    if direct:
        extra += f",\n  direct: {json.dumps(direct, separators=(',', ':'))}"
    ts = f"""// Generated by tools/station-refs/legroads.py. Rail: {line["railCredit"]}. Streets: © OpenStreetMap contributors, ODbL 1.0.
export const ROADS = {{
  firstM: {first * UNIT_M:.1f}, alongM: {UNIT_M}, sideM: {UNIT_M},
  data: '{base64.b64encode(raw).decode()}',
  levelM: {json.dumps(sorted(level), separators=(',', ':'))}{extra}
}} as const
"""
    path = output(name, "roads")
    if windows:
        from crossing_windows import merge_road_windows
        ts = merge_road_windows(path.read_text(), ts, windows)
    path.write_text(with_scenery_registration(ts, line))
    print(len(parts), "rows,", round(km), "km,", len(ts) // 1024, "KB,", len(gzip.compress(ts.encode())) // 1024, "KB gzip;", len(approach) // 2, "bridges left to the kits; streets under the line at", sorted(under_past), "level crossings:", len(crossings), f"loose ends left out: {trimmed}, motorway tunnel mouths: {len(set(portals))}, noise walls: {len(walls)}, exit signs: {len(signs)}")


if __name__ == "__main__":
    main(*sys.argv[1:])
