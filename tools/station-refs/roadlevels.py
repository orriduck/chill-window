# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy", "laspy", "lazrs", "contourpy"]
# ///
"""Real levels of a road interchange beside the line: uv run tools/station-refs/roadlevels.py ID RAILS.json

RAILS.json comes from `node tools/station-refs/lib/levelRails.mjs ID RAILS.json`.
Reads tools/station-refs/levels/ID.json (boxes in the kit frame, point cloud, map box). Writes tools/station-refs/levels/ID.out.json.gz
(ground mesh, roads with a height at each point, tunnel mouths) and the `levels` grid in public/stations/ID.terrain.json.

The map says which way is a bridge or a tunnel. The point cloud gives each height: class 17 for decks, class 2 for ground and cuttings.
Every height is moved by the difference between the drawn and the surveyed rail at the nearest place on the line, so what a rider
sees beside, over and under the track keeps its true height against the rail.
"""
import base64, concurrent.futures as cf, gzip, io, json, math, os, re, sys, time, urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

import laspy
import numpy as np
from contourpy import contour_generator
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
ID, LINES = sys.argv[1], json.loads(Path(sys.argv[2]).read_text())
RAILS = LINES[0]             # the line of the survey; every line keeps its bed and its clearance
CFG = json.loads((ROOT / f"tools/station-refs/levels/{ID}.json").read_text())
CACHE = Path(os.environ.get("CHILL_REFS_CACHE_DIR", Path.home() / ".cache/chill-window/station-refs")) / "roadlevels" / ID
CACHE.mkdir(parents=True, exist_ok=True)
TERRAIN = ROOT / f"public/stations/{ID}.terrain.json"
BOXES, PAD = CFG["boxes"], 60
GROUND_BELOW_RAIL = 0.4
FLAT = -0.29                 # level ground of a kit under the rail of its stop
ROAD_LIFT = 0.18             # a street of a kit lies this high over it
RIM_M, FADE_M = 8.0, 45.0    # the rim lies under the flat ground, then the survey takes over
FADE_GRADE, FADE_MOST_M = 0.055, 130.0  # land far over or under the flat ground gets a longer way
TRACK_CLEAR_M, TRACK_BED, TRACK_HALF_M = 4.6, -0.36, 3.0
DECK_OVER_RAIL_M, RAISE_M = 6.45, 60.0
COVER_LAND_M, COVER_IN_M, COVER_OUT_M = 4.0, 3.3, 7.6   # land over a covered line; its walls to the left and to the right of the line
SECOND_M = -4.2              # the second track, right of the line
WALL_M, WALL_OFF_M, DEEP_M = 1.4, 0.9, 3.5
ROAD_CODES = ["motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "pedestrian", "service", "road"]
DRIVE = set(ROAD_CODES) - {"pedestrian"}
rnd = lambda v, n=2: round(float(v), n)


def fetch(url, name):
    p = CACHE / name.replace("/", "_")
    if not p.exists():
        for i in range(6):
            try:
                body = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "chill-window-tools/1.0"}), timeout=90).read()
                break
            except OSError:
                if i == 5: raise
                time.sleep(3)
        p.write_bytes(body)
    return p.read_bytes()


# --- frame of the kit: along the platform track, left of it
terrain = json.loads(TERRAIN.read_text())
lat0, lon0 = terrain["origin"]
az = math.radians(terrain["travelBearingDeg"])
EARTH = 6371008.8


def kit(lat, lon):
    e, n = math.radians(lon - lon0) * EARTH * math.cos(math.radians(lat0)), math.radians(lat - lat0) * EARTH
    return e * math.sin(az) + n * math.cos(az), -e * math.cos(az) + n * math.sin(az)


# --- point cloud
def points():
    base = CFG["ept"]
    ept = json.loads(fetch(base + "ept.json", "ept.json"))
    R, k = 6378137.0, math.cos(math.radians(lat0))
    x0, y0 = math.radians(lon0) * R, math.log(math.tan(math.pi / 4 + math.radians(lat0) / 2)) * R
    b, size = ept["bounds"], ept["bounds"][3] - ept["bounds"][0]

    def local(x, y):
        e, n = (x - x0) * k, (y - y0) * k
        return e * math.sin(az) + n * math.cos(az), -e * math.cos(az) + n * math.sin(az)

    wide = [(a0 - PAD, a1 + PAD, l0 - PAD, l1 + PAD) for a0, a1, l0, l1 in BOXES]

    def hit(key):
        d, x, y, z = map(int, key.split("-"))
        s = size / 2**d
        x, y, z = b[0] + x * s, b[1] + y * s, b[2] + z * s
        if z > 150 or z + s < -60: return False
        c = [local(x + i * s, y + j * s) for i in (0, 1) for j in (0, 1)]
        a, l = [p[0] for p in c], [p[1] for p in c]
        return any(min(a) < w[1] and max(a) > w[0] and min(l) < w[3] and max(l) > w[2] for w in wide)

    tiles = {}

    def walk(key):
        for q, n in json.loads(fetch(f"{base}ept-hierarchy/{key}.json", f"ept-hierarchy/{key}.json")).items():
            if not hit(q): continue
            if n == -1 and q != key: walk(q)
            elif n > 0 and int(q.split("-")[0]) <= CFG["depth"]: tiles[q] = n

    walk("0-0-0-0")

    def load(q):
        las = laspy.read(io.BytesIO(fetch(f"{base}ept-data/{q}.laz", f"ept-data/{q}.laz")))
        a, l = local(np.asarray(las.x), np.asarray(las.y))
        c = np.asarray(las.classification)
        m = np.zeros(len(a), bool)
        for w in wide: m |= (a > w[0]) & (a < w[1]) & (l > w[2]) & (l < w[3])
        m &= (c == 2) | (c == 17)
        return np.c_[a[m], l[m], np.asarray(las.z)[m] - CFG["datumM"], c[m]].astype(np.float32)

    with cf.ThreadPoolExecutor(12) as ex: return np.concatenate(list(ex.map(load, tiles)))


# --- map
def ways():
    maps = [ET.fromstring(fetch(f"https://api.openstreetmap.org/api/0.6/map?bbox={w},{s},{e},{n}", f"map-{i}.osm")) for i, (w, s, e, n) in enumerate(CFG["osmBoxes"])]
    nodes = {x.get("id"): kit(float(x.get("lat")), float(x.get("lon"))) for root in maps for x in root.iter("node")}
    out = []
    for x in {x.get("id"): x for root in maps for x in root.iter("way")}.values():
        tags = {t.get("k"): t.get("v") for t in x.findall("tag")}
        refs = [r.get("ref") for r in x.findall("nd")]
        out.append({"id": int(x.get("id")), "t": tags, "n": refs, "p": np.array([nodes[r] for r in refs])})
    return out


def inside(p, poly):
    a, l = p[..., 0], p[..., 1]
    r = np.zeros(a.shape, bool)
    for (a0, l0), (a1, l1) in zip(poly, np.roll(poly, -1, 0)):
        c = (l0 > l) != (l1 > l)
        r ^= c & (a < (a1 - a0) * (l - l0) / ((l1 - l0) or 1e-9) + a0)
    return r


P = points()
W = ways()
print(f"points {len(P)}, ways {len(W)}")

# --- 1 m rasters, row = along, column = left
A0, L0 = min(b[0] for b in BOXES) - PAD, min(b[2] for b in BOXES) - PAD
NA, NL = max(b[1] for b in BOXES) + PAD - A0 + 1, max(b[3] for b in BOXES) + PAD - L0 + 1
AA, LL = np.meshgrid(np.arange(NA) + A0, np.arange(NL) + L0, indexing="ij")
C = np.stack([AA, LL], -1).astype(np.float32)
g = P[P[:, 3] == 2]
i, j = np.rint(g[:, 0] - A0).astype(int), np.rint(g[:, 1] - L0).astype(int)
ok = (i >= 0) & (j >= 0) & (i < NA) & (j < NL)
total, count = np.zeros((NA, NL)), np.zeros((NA, NL))
np.add.at(total, (i[ok], j[ok]), g[ok, 2])
np.add.at(count, (i[ok], j[ok]), 1)
seen = count > 0
raw = np.where(seen, total / np.maximum(count, 1), np.nan)

mask = np.zeros((NA, NL), bool)
for a0, a1, l0, l1 in BOXES: mask |= (AA >= a0) & (AA <= a1) & (LL >= l0) & (LL <= l1)
# The rim of the survey is where another builder takes over. A bank is no rim: a deck or a ramp beside the water keeps its height.
rim = ndimage.distance_transform_edt(np.pad(mask, 1))[1:-1, 1:-1]
BORES = {ref for w in W if w["t"].get("highway") and w["t"].get("tunnel") not in (None, "no") for ref in (w["n"][0], w["n"][-1])}
into_bore = lambda w: w["t"].get("highway") and w["t"].get("tunnel") in (None, "no") and not BORES.isdisjoint((w["n"][0], w["n"][-1]))
beside_bore = np.ones((NA, NL), bool)
for w in W:
    if not into_bore(w): continue
    for p, q in zip(w["p"][:-1], w["p"][1:]):
        for f in np.linspace(0, 1, 2 + int(np.hypot(*(q - p)))):
            x, z = np.rint(p + (q - p) * f - [A0, L0]).astype(int)
            if 0 <= x < NA and 0 <= z < NL: beside_bore[x, z] = False
beside_bore = ndimage.distance_transform_edt(beside_bore) < 25


def bank(poly):
    wet = inside(C, poly)
    return np.where(beside_bore, wet, ndimage.binary_dilation(wet, iterations=5))


for w in W:
    if w["t"].get("natural") == "water" or w["t"].get("waterway") in ("riverbank", "dock") or w["t"].get("natural") == "bay":
        if len(w["p"]) > 3: mask &= ~bank(w["p"])
kit_file = json.loads((ROOT / f"public/stations/{ID}.json").read_text())
for rings in kit_file["water"]:
    r = np.array(rings[0], float).reshape(-1, 2) / 10
    if r[:, 0].max() < A0 or r[:, 0].min() > A0 + NA or r[:, 1].max() < L0 or r[:, 1].min() > L0 + NL: continue
    mask &= ~bank(r)
lab, n = ndimage.label(mask)
mask = lab == (np.argmax(np.bincount(lab.ravel())[1:]) + 1)
inset = ndimage.distance_transform_edt(np.pad(mask, 1))[1:-1, 1:-1]

# --- the drawn rail against the surveyed one
rails = np.array(RAILS)
rails = rails[np.logical_or.reduce([(rails[:, 0] > b[0]) & (rails[:, 0] < b[1]) & (rails[:, 1] > b[2]) & (rails[:, 1] < b[3] - 20) for b in BOXES])]
lift = []
for a, l, y, covered in rails:
    q = g[:0] if covered else g[(abs(g[:, 0] - a) < 4) & (abs(g[:, 1] - l) < 4)]
    q = q[np.hypot(q[:, 0] - a, q[:, 1] - l) < 2.6]
    lift.append(y - GROUND_BELOW_RAIL - np.median(q[:, 2]) if len(q) > 8 else np.nan)
lift = np.array(lift)
at = np.arange(len(lift))
lift = np.interp(at, at[~np.isnan(lift)], lift[~np.isnan(lift)])
lift = ndimage.gaussian_filter1d(lift, 6, mode="nearest")
print("drawn minus surveyed rail:", [(rnd(r[0], 0), rnd(r[1], 0), rnd(v, 1)) for r, v in list(zip(rails, lift))[::16]])
line = np.full((NA, NL), True)
val = np.zeros((NA, NL))
for (a, l, *_), v in zip(rails, lift):
    x, z = int(round(a - A0)), int(round(l - L0))
    if 0 <= x < NA and 0 <= z < NL: line[x, z], val[x, z] = False, v
dist, near = ndimage.distance_transform_edt(line, return_indices=True)
warp = ndimage.gaussian_filter(val[near[0], near[1]], 25)


def grid(m, a, l):
    a, l = np.asarray(a, float), np.asarray(l, float)
    return ndimage.map_coordinates(m, [np.atleast_1d(a) - A0, np.atleast_1d(l) - L0], order=1, mode="nearest").reshape(a.shape)


def fill(m, known):
    """Holes take the ground around them: under a deck the survey sees nothing."""
    idx = ndimage.distance_transform_edt(~known, return_distances=False, return_indices=True)
    out = m[idx[0], idx[1]]
    for sigma in (24, 12, 6, 3):
        w = ndimage.gaussian_filter(known.astype(float), sigma)
        s = ndimage.gaussian_filter(np.where(known, np.nan_to_num(m), 0), sigma) / np.maximum(w, 1e-6)
        out = np.where(~known & (w > 0.02), s, out)
    return out


ground = fill(raw, seen)
smooth = ndimage.median_filter(ground, 5)
# Cars, kerbs and planters are noise. A wall is a step that goes on.
ground = np.where(np.abs(ground - smooth) < 1.2, ndimage.gaussian_filter(smooth, 1.0), smooth)

high = ndimage.gaussian_filter(np.where(mask, np.abs(ground + warp - FLAT), 0), 40) / np.maximum(ndimage.gaussian_filter(mask.astype(float), 40), 0.05)
def fade(room):
    f = np.clip((room - RIM_M) / np.clip(high / FADE_GRADE, FADE_M, FADE_MOST_M), 0, 1)
    return f * f * (3 - 2 * f)


share, share_held = fade(inset), fade(rim)

# --- roads
cls = lambda t: ROAD_CODES.index(re.sub("_link$", "", t["highway"]))
no = lambda v: v in (None, "no")
roads = []
for w in W:
    t = w["t"]
    if re.sub("_link$", "", t.get("highway", "")) not in DRIVE or w["id"] in CFG["omitWays"] or t.get("area") == "yes": continue
    if t.get("service") in ("driveway", "parking_aisle") or len(w["p"]) < 2 or t.get("indoor") == "yes": continue
    if not (grid(mask.astype(float), w["p"][:, 0], w["p"][:, 1]) > 0.5).any() and not ((w["p"][:, 0] > A0) & (w["p"][:, 0] < A0 + NA) & (w["p"][:, 1] > L0) & (w["p"][:, 1] < L0 + NL)).any(): continue
    num = lambda k: float(re.match(r"[\d.]+", t[k]).group()) if k in t and re.match(r"[\d.]+", t[k]) else None
    link, c = t["highway"].endswith("_link"), cls(t)
    one = t.get("oneway") in ("yes", "1", "-1") or (c == 0 and t.get("oneway") != "no")
    lanes = num("lanes") or (1 if one else 2)
    half = (lanes * 3.65 + (4.2 if c == 0 and not link else 3.0 if link else 1.4)) / 2 if c < 5 else min(4.5, max(2.6, lanes * 1.6))
    p = w["p"][::-1] if t.get("oneway") == "-1" else w["p"]
    refs = w["n"][::-1] if t.get("oneway") == "-1" else w["n"]
    seg = np.hypot(*np.diff(p, axis=0).T)
    s = np.r_[0, np.cumsum(seg)]
    keep = np.r_[True, seg > 0.05]
    ss = np.unique(np.r_[s[keep], np.arange(0, s[-1], 5.0)])
    ss = ss[np.r_[True, np.diff(ss) > 0.4]]
    ss[-1] = s[-1]
    roads.append({"id": w["id"], "cls": c, "link": link, "half": half, "one": one, "bridge": not no(t.get("bridge")), "tunnel": not no(t.get("tunnel")),
                  "bore": bool(into_bore(w)), "layer": int(float(t.get("layer", 0))), "refs": refs, "s": ss, "p": np.c_[np.interp(ss, s, p[:, 0]), np.interp(ss, s, p[:, 1])]})

cell = lambda q: (np.floor(q[:, 0] / 4).astype(int) + 1000) * 4096 + np.floor(q[:, 1] / 4).astype(int) + 1000
decks = P[P[:, 3] == 17]
order = np.argsort(cell(decks))
decks, keys = decks[order], cell(decks)[order]


def around(p, r):
    out = []
    for u in range(-1, 2):
        lo = (int(np.floor(p[0] / 4)) + u + 1000) * 4096 + int(np.floor(p[1] / 4)) - 1 + 1000
        out.append(decks[np.searchsorted(keys, lo):np.searchsorted(keys, lo + 3)])
    q = np.concatenate(out)
    return np.sort(q[np.hypot(q[:, 0] - p[0], q[:, 1] - p[1]) < r, 2])


def levels(p, bridge, bore=False, covered=True):
    out = []
    x, y = int(round(p[0] - A0)), int(round(p[1] - L0))
    if 0 <= x < NA and 0 <= y < NL:
        box = raw[max(0, x - 1):x + 2, max(0, y - 1):y + 2]
        if np.isfinite(box).sum() > 3: out.append((float(np.nanmedian(box)), 1.5 if bridge else 0.0))
    # Many ramps have no bridge tag on their first spans: with no ground in sight and no mapped deck over them they lie on their deck.
    aloft = 0.0 if bridge else 0.5 if not out and (bore or not covered) else 1.5
    z = around(p, 2.2)
    if len(z) > 6:
        for part in np.split(z, np.where(np.diff(z) > 0.7)[0] + 1):
            if len(part) > 5: out.append((float(np.median(part)), aloft))
    return out


def solve(r, ends):
    """The smoothest road through the measured levels. A level that would need a cliff belongs to another deck."""
    n, NONE = len(r["s"]), 0.9
    cand = r["cand"]
    states = []
    for k in range(n):
        here = [(h, c) for h, c in cand[k]]
        if k in ends: here = [(ends[k], 0.0)]
        for h, c in here:
            best, prev = c + NONE * k, -1
            for m, (km, hm, cm, _) in enumerate(states):
                if km == k: continue
                run = r["s"][k] - r["s"][km]
                steep = max(0.0, abs(h - hm) - 0.075 * run - 0.12)
                cost = cm + c + NONE * (k - km - 1) + steep * 6 + abs(h - hm) / (run + 5) * 2
                if cost < best: best, prev = cost, m
            states.append((k, h, best, prev))
    if not states: return None
    m = min(range(len(states)), key=lambda q: states[q][2] + NONE * (n - 1 - states[q][0]))
    ks, hs = [], []
    while m >= 0:
        ks.append(states[m][0]); hs.append(states[m][1]); m = states[m][3]
    return np.interp(r["s"], r["s"][ks[::-1]], hs[::-1]), len(ks) / n


solid = [r for r in roads if not r["tunnel"]]


def under_deck(r):
    """Points of a road that the plan of another mapped bridge covers."""
    hit = np.zeros(len(r["p"]), bool)
    for o in solid:
        if o is r or not o["bridge"]: continue
        for p, q in zip(o["p"], o["p"][1:]):
            f = np.clip((r["p"] - p) @ (q - p) / max(1e-6, (q - p) @ (q - p)), 0, 1)
            hit |= np.hypot(*(r["p"] - p - f[:, None] * (q - p)).T) < o["half"] + 2
    return hit


for r in solid:
    r["cand"] = [levels(p, r["bridge"], r["bore"], c) for p, c in zip(r["p"], under_deck(r))]
    r["fit"] = solve(r, {})
pins = {}
for turn in range(3):
    votes = {}
    for r in solid:
        if r["fit"] is None: continue
        for k, ref in ((0, r["refs"][0]), (-1, r["refs"][-1])):
            votes.setdefault(ref, []).append((r["fit"][0][k], r["fit"][1] * min(1, len(r["s"]) / 8) * (2 if any(c for c in [r["cand"][k]]) else 0.5)))
    pins = {}
    for ref, v in votes.items():
        v.sort()
        w = np.array([max(x[1], 1e-3) for x in v])
        pins[ref] = v[int(np.searchsorted(np.cumsum(w), w.sum() / 2))][0]
    for r in solid:
        ends = {k: pins[ref] for k, ref in ((0, r["refs"][0]), (len(r["s"]) - 1, r["refs"][-1])) if ref in pins}
        r["fit"] = solve(r, ends)
for r in solid:
    h = r["fit"][0] if r["fit"] else grid(ground, r["p"][:, 0], r["p"][:, 1])
    s = r["s"]
    smooth = np.array([np.average(h, weights=np.exp(-((s - x) / 9.0) ** 2)) for x in s])
    fix = np.array([h[0] - smooth[0], h[-1] - smooth[-1]])
    t = np.exp(-(s - s[0]) / 12), np.exp(-(s[-1] - s) / 12)
    r["h"] = smooth + fix[0] * t[0] + fix[1] * t[1]
    r["grade"] = float(np.max(np.abs(np.diff(r["h"]) / np.maximum(np.diff(s), 0.5)))) if len(s) > 1 else 0
print("steep:", [(r["id"], rnd(r["grade"]), rnd(r["s"][-1], 0)) for r in solid if r["grade"] > 0.11 and r["cls"] < 5])

# The map leaves the bridge tag off many ramps. Where the survey sees the road as a deck and no ground beside it, it stands on piers.
DECK_RUN_M = 18.0
ROOFED = np.array([row[:2] for t in LINES for row in t if row[3]]).reshape(-1, 2)


def on_deck(p, h):
    # The roof of a covered line looks the same from above, but it carries land.
    if len(ROOFED) and np.hypot(ROOFED[:, 0] - p[0], ROOFED[:, 1] - p[1]).min() < 12: return False
    if not (np.abs(around(p, 2.2) - h) < 0.6).sum() > 12: return False
    x, y = int(round(p[0] - A0)), int(round(p[1] - L0))
    near = raw[max(0, x - 2):x + 3, max(0, y - 2):y + 3]
    return not (np.abs(near[np.isfinite(near)] - h) < 0.8).sum() > 3


DECK_NODES = {ref for r in solid if r["bridge"] for ref in (r["refs"][0], r["refs"][-1])}


def spans(r):
    if r["bridge"] or r["cls"] > 4: return [r]
    up = np.array([on_deck(p, h) for p, h in zip(r["p"], r["h"])])
    up = ndimage.binary_closing(np.pad(up, 2), iterations=2)[2:-2]
    # The few metres between two decks are deck too: decks above hide them from the survey.
    if up.any():
        first, last = np.argmax(up), len(up) - 1 - np.argmax(up[::-1])
        if r["refs"][0] in DECK_NODES and r["s"][first] < DECK_RUN_M: up[:first] = True
        if r["refs"][-1] in DECK_NODES and r["s"][-1] - r["s"][last] < DECK_RUN_M: up[last:] = True
    cuts, k = [], 0
    while k < len(up):
        e = k
        while e + 1 < len(up) and up[e + 1] == up[k]: e += 1
        if up[k] and r["s"][e] - r["s"][k] >= DECK_RUN_M: cuts.append((k, e))
        k = e + 1
    if not cuts: return [r]
    print("deck without a bridge tag:", r["id"], [(tuple(rnd(v, 0) for v in r["p"][k]), rnd(r["s"][e] - r["s"][k], 0)) for k, e in cuts])
    marks = sorted({0, len(up) - 1, *(i for c in cuts for i in c)})
    name = lambda i: r["refs"][0] if i == 0 else r["refs"][-1] if i == len(up) - 1 else f'{r["id"]}:{i}'
    return [{**r, "s": r["s"][k:e + 1] - r["s"][k], "p": r["p"][k:e + 1], "h": r["h"][k:e + 1], "refs": [name(k), name(e)], "bridge": (k, e) in cuts} for k, e in zip(marks, marks[1:])]


solid = [part for r in solid for part in spans(r)]

# Under a deck the survey sees no ground: the low land beside the piers goes on, not the bank at its end.
under = np.zeros((NA, NL), bool)
for r in solid:
    if not r["bridge"]: continue
    for a, l in np.concatenate([r["p"][:1], *[p + (q - p) * f for p, q in zip(r["p"][:-1], r["p"][1:]) for f in [np.linspace(0, 1, 6)[1:, None]]]]):
        x, z = int(round(a - A0)), int(round(l - L0))
        if 0 <= x < NA and 0 <= z < NL: under[x, z] = True
under = (ndimage.distance_transform_edt(~under) < 9) & (ndimage.uniform_filter(seen.astype(float), 3) < 0.4)
ground = np.where(under, ndimage.gaussian_filter(ndimage.minimum_filter(ground, size=19), 1.5), ground)

# The floor of a road cut ends at its walls and at the mouth of its bore. Where decks hide the land there, the survey would smear the floor.
BORE_M, CUT_EDGE_M = 45.0, 2.5
open_ends, by_half = {}, {}
for r in solid:
    for k in (0, -1): open_ends.setdefault(r["refs"][k], []).append(r["half"])
    if r["bridge"]: continue
    free = by_half.setdefault(r["half"], np.full((NA, NL), True))
    for p, q in zip(r["p"][:-1], r["p"][1:]):
        for f in np.linspace(0, 1, 6):
            x, z = np.rint(p + (q - p) * f - [A0, L0]).astype(int)
            if 0 <= x < NA and 0 <= z < NL: free[x, z] = False
beside_road = np.min([ndimage.distance_transform_edt(free) - half for half, free in by_half.items()], axis=0)
hidden = ~seen & (beside_road > CUT_EDGE_M)
for r in roads:
    if not r["tunnel"] or r["cls"] > 4: continue
    for k, flip in ((0, 1), (-1, -1)):
        if r["refs"][k] not in open_ends: continue
        s, way = (r["s"], r["p"]) if flip > 0 else (r["s"][-1] - r["s"][::-1], r["p"][::-1])
        steps = np.arange(0, min(BORE_M, s[-1]), 1.0)
        at = np.c_[np.interp(steps, s, way[:, 0]), np.interp(steps, s, way[:, 1])]
        if len(at) < 4: continue
        half = max(*open_ends[r["refs"][k]], r["half"])
        lo, hi = np.maximum(np.floor(at.min(0) - half - 3 - [A0, L0]).astype(int), 0), np.minimum(np.ceil(at.max(0) + half + 3 - [A0, L0]).astype(int) + 1, [NA, NL])
        if (hi <= lo).any(): continue
        sl = np.s_[lo[0]:hi[0], lo[1]:hi[1]]
        gap = np.hypot(*np.moveaxis(C[sl][..., None, :] - at, -1, 0))
        first = gap.argmin(-1)
        hidden[sl] |= (first > 1) & (gap.min(-1) < half + 3) & ~seen[sl]
land = fill(raw, seen & (beside_road > CUT_EDGE_M))
# Only up to the common level of the area: the bank at the end of a deck does not go on below it.
common = ndimage.median_filter(land[::8, ::8], size=15)
common = ndimage.zoom(common, (NA / common.shape[0], NL / common.shape[1]), order=1, mode="nearest", grid_mode=True)[:NA, :NL]
land = np.minimum(land, common)
ground = np.where(hidden & (land > ground + 1.5), land, ground)

# --- heights of the game: against the drawn rail, flat at the rim
deck_ends = {ref for r in solid if r["bridge"] for ref in (r["refs"][0], r["refs"][-1])}
for r in solid: r["held"] = r["bridge"] or r["bore"] or not deck_ends.isdisjoint((r["refs"][0], r["refs"][-1]))


def shift(r):
    a, l = r["p"].T
    r["share"] = grid(share_held if r["held"] else share, a, l)
    return (r["h"] + grid(warp, a, l)) * r["share"] + (FLAT + ROAD_LIFT) * (1 - r["share"])


drawn = (ground + warp) * share + FLAT * (1 - share)
road_at = np.full((NA, NL), np.inf)
road_w = np.full((NA, NL), 99.0)
for r in solid: r["y"] = shift(r)
# A deck keeps its clearance over the highest line under it. The road before and behind it rises with it.
line_rows = np.concatenate([np.array(t) for t in LINES])
low = []
for r in solid:
    if not r["bridge"]: continue
    for (a, l), y in zip(r["p"], r["y"]):
        under = line_rows[np.hypot(line_rows[:, 0] - a, line_rows[:, 1] - l) < r["half"] + 5]
        if len(under) and under[:, 2].max() + 3 < y < under[:, 2].max() + DECK_OVER_RAIL_M: low.append((a, l, y, under[:, 2].max() + DECK_OVER_RAIL_M - y))
covers = []
for t in LINES:
    run = []
    for k, (a, l, y, covered) in enumerate(t):
        land = float(grid(drawn, a, l))
        roofed = covered and land > y + COVER_LAND_M and grid(inset, a, l) > RIM_M
        if roofed:
            u = np.array(t[min(k + 1, len(t) - 1)][:2]) - np.array(t[max(k - 1, 0)][:2])
            u /= np.hypot(*u)
            run.append([a, l, u[0], u[1], y])
            low.append((a, l, land, max(0.0, y + DECK_OVER_RAIL_M + 0.15 - land)))
        if run and (not roofed or k == len(t) - 1):
            if len(run) > 3: covers.append(run)
            run = []
low = np.array([x for x in low if x[3] > 0]).reshape(-1, 4)
print("decks raised for the train:", [tuple(rnd(v, 1) for v in x) for x in low[np.argsort(-low[:, 3])][:6]])
for r in solid:
    if not len(low): break
    d = np.hypot(r["p"][:, 0, None] - low[:, 0], r["p"][:, 1, None] - low[:, 1])
    up = np.where(np.abs(r["y"][:, None] - low[:, 2]) < 3, low[:, 3] * np.clip(1.2 - d / RAISE_M, 0, 1), 0).max(1)
    r["y"] = r["y"] + up * r["share"]
# Roads that share a node meet there: the lower one climbs to it.
JOIN_GRADE = 0.06
for _ in range(3):
    node = {}
    for r in solid:
        for k in (0, -1): node.setdefault(r["refs"][k], []).append(r["y"][k])
    for r in solid:
        gap = [max(node[r["refs"][k]]) - r["y"][k] for k in (0, -1)]
        run = r["s"], r["s"][-1] - r["s"]
        up = [g * np.clip(1 - d / max(30.0, g / JOIN_GRADE), 0, 1) for g, d in zip(gap, run)]
        r["y"] = r["y"] + np.maximum(*up)
        for k in (0, -1):
            if gap[k] > 1: print("joined:", r["id"], tuple(rnd(v, 0) for v in r["p"][k]), rnd(gap[k], 1), "of", rnd(r["s"][-1], 0), "m")
if len(low):
    lift_land = np.zeros((NA, NL))
    for a, l, y, need in low:
        i0, i1, j0, j1 = int(max(0, a - A0 - 75)), int(min(NA, a - A0 + 75)), int(max(0, l - L0 - 75)), int(min(NL, l - L0 + 75))
        if i1 <= i0 or j1 <= j0: continue
        sl = np.s_[i0:i1, j0:j1]
        lift_land[sl] = np.maximum(lift_land[sl], np.where(np.abs(drawn[sl] - y) < 2, need * np.clip(1.2 - np.hypot(AA[sl] - a, LL[sl] - l) / RAISE_M, 0, 1), 0))
    drawn = drawn + ndimage.gaussian_filter(lift_land, 1.5) * share
for r in sorted(solid, key=lambda r: -r["cls"]):
    if r["bridge"]: continue
    reach = r["half"] + 3
    for k in range(len(r["s"]) - 1):
        p, q = r["p"][k], r["p"][k + 1]
        lo, hi = np.floor(np.minimum(p, q) - reach - [A0, L0]).astype(int), np.ceil(np.maximum(p, q) + reach - [A0, L0]).astype(int) + 1
        lo, hi = np.maximum(lo, 0), np.minimum(hi, [NA, NL])
        if (hi <= lo).any(): continue
        sl = np.s_[lo[0]:hi[0], lo[1]:hi[1]]
        c, d = C[sl] - p, q - p
        f = np.clip((c @ d) / max(1e-6, d @ d), 0, 1)
        off = np.hypot(*np.moveaxis(c - f[..., None] * d, -1, 0)) - r["half"]
        y = r["y"][k] + (r["y"][k + 1] - r["y"][k]) * f
        m = (off < 3) & ((off < road_w[sl]) | ((off < 0.8) & (y < road_at[sl])))
        road_at[sl] = np.where(m, y, road_at[sl])
        road_w[sl] = np.where(m, np.minimum(off, road_w[sl]), road_w[sl])
on = np.clip((road_w - 0.9) / 1.6, 0, 1)
drawn = np.where(np.isfinite(road_at), (np.where(np.isfinite(road_at), road_at, 0) - 0.16) * (1 - on) + drawn * on, drawn)

# --- retaining walls: where the land beside a road steps up or down at once, the step stands on the road edge
walls = []
for r in solid:
    if r["bridge"] or r["cls"] > 7: continue
    n = np.gradient(r["p"], axis=0)
    n /= np.hypot(n[:, 0], n[:, 1])[:, None] + 1e-9
    for f in (1, -1):
        out = np.c_[-n[:, 1], n[:, 0]] * f
        at = lambda off: r["p"] + out * (r["half"] + off)
        beyond = np.median([grid(drawn, *at(o).T) for o in (4.0, 5.0, 6.0)], axis=0)
        close = grid(drawn, *at(3.0).T)
        rise, run = beyond - r["y"], close - r["y"]
        # Another road right beside this one takes the place of the land. The lower of the two carries the wall.
        free = grid(road_w, *at(1.0).T) > 0.4
        higher = ~free & (rise > WALL_M)
        # No earth bank stands this high this near: under the decks the survey only smears the wall of a deep cut.
        lip = np.median([grid(drawn, *at(o).T) for o in (6.0, 7.0, 8.0)], axis=0)
        deep = free & (lip - r["y"] > DEEP_M) & (rise > DEEP_M / 2)
        beyond = np.where(deep, np.maximum(lip, beyond), beyond)
        wall = (higher | deep | (np.abs(rise) > WALL_M) & (run * np.sign(rise) > 0.6 * np.abs(rise)) & free) & (grid(inset, *at(1.0).T) > (1 if r["bore"] else RIM_M))
        k = 0
        while k < len(wall):
            if not wall[k]: k += 1; continue
            e = k
            while e + 1 < len(wall) and (wall[e + 1] or (e + 2 < len(wall) and wall[e + 2])): e += 1
            if r["s"][e] - r["s"][k] > 8:
                ids = np.arange(k, e + 1)
                top = ndimage.gaussian_filter1d(beyond[ids], 1.0, mode="nearest")
                base = np.where(higher[ids, None], at(0.2)[ids], at(WALL_OFF_M)[ids])
                walls.append([[*base[m], r["y"][ids[m]], top[m], *out[ids[m]]] for m in range(len(ids))])
            k = e + 1


def stand(drawn, walls, foot=0.0):
    """The step of the land lies behind the wall, on the high side, where the verge covers it."""
    wide = drawn.copy()
    for w in walls:
        for p, q in zip(w[:-1], w[1:]):
            p, q = np.array(p), np.array(q)
            lo, hi = np.floor(np.minimum(p[:2], q[:2]) - 6 - [A0, L0]).astype(int), np.ceil(np.maximum(p[:2], q[:2]) + 6 - [A0, L0]).astype(int) + 1
            lo, hi = np.maximum(lo, 0), np.minimum(hi, [NA, NL])
            sl = np.s_[lo[0]:hi[0], lo[1]:hi[1]]
            c, e = C[sl] - p[:2], q[:2] - p[:2]
            t = (c @ e) / max(1e-6, e @ e)
            side = c @ ((p[4:] + q[4:]) / 2)
            up = 1 if p[3] > p[2] else -1
            near, t = (t > -0.15) & (t < 1.15), np.clip(t, 0, 1)
            base, land = p[2] + (q[2] - p[2]) * t, p[3] + (q[3] - p[3]) * t
            edge = 1.3 * up
            wide[sl] = np.where(near & (side > edge) & (side < 5) & (road_w[sl] > 0.3), land - (0.12 if up > 0 else 0), wide[sl])
            wide[sl] = np.where(near & (side <= edge) & (side > -2) & (road_w[sl] < 5 if not foot else True), base - (foot or 0.16), wide[sl])
    return wide


drawn = stand(drawn, walls)
# A steep face without a wall is a slope: no cliffs of single cells.
walled = np.zeros((NA, NL), bool)
for w in walls:
    for p in np.array(w):
        x, z = int(round(p[0] - A0)), int(round(p[1] - L0))
        if 0 <= x < NA and 0 <= z < NL: walled[x, z] = True
free = np.clip((ndimage.distance_transform_edt(~walled) - 6) / 4, 0, 1) * np.clip((road_w - 0.5) / 2, 0, 1)
drawn = ndimage.gaussian_filter(drawn, 2.0) * free + drawn * (1 - free)
print(f"walls {len(walls)}, {sum(math.hypot(w[-1][0] - w[0][0], w[-1][1] - w[0][1]) for w in walls):.0f} m")

# --- tracks the game draws keep their bed
# Over the cover of a line the land stays.
beds = [np.array(t) for t in LINES]
for t in LINES:
    t = np.array(t)
    u = np.gradient(t[:, :2], axis=0)
    u /= np.hypot(u[:, 0], u[:, 1])[:, None]
    beds.append(np.c_[t[:, :2] + np.c_[-u[:, 1], u[:, 0]] * SECOND_M, t[:, 2:]])
extra = ROOT / "src/world/boston/terminalTracks.json"
if ID == "boston-south": beds += [np.array(t, float)[:, [2, 0, 1]] for t in json.loads(extra.read_text())]
bed = np.full((NA, NL), 1e9)
bed_y = np.zeros((NA, NL))
for t in beds:
    for a, b in zip(t[:-1], t[1:]):
        for f in np.arange(0, 1, 1 / max(1, np.hypot(*(b - a)[:2]))):
            p = a + (b - a) * f
            x, z = int(round(p[0] - A0)), int(round(p[1] - L0))
            if 0 <= x < NA and 0 <= z < NL: bed_y[x, z], bed[x, z] = p[2] if bed[x, z] else min(p[2], bed_y[x, z]), 0
d, near = ndimage.distance_transform_edt(bed > 0, return_indices=True)
floor = bed_y[near[0], near[1]]
# Two lines on one bed have two heights: the land lies under the lower one.
low_bed = ndimage.minimum_filter(np.where(bed > 0, 99.0, bed_y), size=9)
floor = np.where(low_bed < 99, np.minimum(floor, low_bed), floor) + TRACK_BED
under_roads = drawn.copy()
drawn = np.where(d < 40, np.minimum(drawn, floor + np.maximum(0, d - TRACK_CLEAR_M - 0.6) * 8), drawn)
drawn = np.where(d < TRACK_HALF_M, floor, drawn)   # a track over a road cutting stands on its cover

# --- the banks beside a line: a step gets a wall, everything else the slope of the land
beside = []
for t in LINES:
    t = np.array(t)
    u = np.gradient(t[:, :2], axis=0)
    u /= np.hypot(u[:, 0], u[:, 1])[:, None]
    for f, first in ((1, 0.0), (-1, -SECOND_M)):
        out = np.c_[-u[:, 1], u[:, 0]] * f
        offs = first + np.arange(4.4, 15.1, 0.5)
        h = np.stack([grid(drawn, *(t[:, :2] + out * o).T) for o in offs], 1)
        step = h[:, 4:] - h[:, :-4]            # over 2 m
        k = np.argmax(step > 0.9, 1)
        has = (step > 0.9).any(1) & (grid(inset, t[:, 0], t[:, 1]) > RIM_M + 4) & (t[:, 3] < 0.5)
        run = []
        for m in range(len(t) + 1):
            ok = m < len(t) and has[m]
            if ok and run and abs(k[m] - k[run[-1]]) > 4: ok = None
            if ok: run.append(m); continue
            if len(run) > 2:
                off = ndimage.gaussian_filter1d(ndimage.median_filter(offs[k[run]] + 1.0, 5, mode="nearest"), 1, mode="nearest")
                base = t[run, :2] + out[run] * off[:, None]
                foot = np.array([grid(drawn, *(t[m, :2] + out[m] * (o - 1.3))) for m, o in zip(run, off)])
                top = np.array([max(grid(drawn, *(t[m, :2] + out[m] * (o + g))) for g in (1.5, 2.5)) for m, o in zip(run, off)])
                if np.median(top - foot) > 0.7: beside.append([[*base[q], foot[q], max(top[q], foot[q] + 0.3), *out[run[q]]] for q in range(len(run))])
            run = [m] if ok is None else []

drawn = stand(drawn, beside, 0.05)
walls += beside

# --- the other faces of a deep cut: a cliff of the land that no road carries gets a wall on its middle line
def cliffs(drawn, walls):
    hi, lo = ndimage.maximum_filter(drawn, 5), ndimage.minimum_filter(drawn, 5)
    near = np.ones((NA, NL), bool)
    for w in walls:
        for p, q in zip(w[:-1], w[1:]):
            for f in np.linspace(0, 1, 4):
                x, z = int(round(p[0] + (q[0] - p[0]) * f - A0)), int(round(p[1] + (q[1] - p[1]) * f - L0))
                if 0 <= x < NA and 0 <= z < NL: near[x, z] = False
    face = (hi - lo > DEEP_M) & (ndimage.distance_transform_edt(near) > 4) & (road_w > 0.4) & (inset > RIM_M) & (d > TRACK_CLEAR_M)
    level = ndimage.gaussian_filter(drawn - (ndimage.maximum_filter(drawn, 9) + ndimage.minimum_filter(drawn, 9)) / 2, 1.0)
    found = []
    for line in contour_generator(z=level.T).lines(0.0):
        ok = grid(face.astype(float), line[:, 0] + A0, line[:, 1] + L0) > 0.5
        k = 0
        while k < len(ok):
            if not ok[k]: k += 1; continue
            e = k
            while e + 1 < len(ok) and ok[e + 1:e + 4].any(): e += 1
            run = line[k:e + 1]
            k = e + 1
            if len(run) < 4: continue
            s = np.r_[0, np.cumsum(np.hypot(*np.diff(run, axis=0).T))]
            if s[-1] < 8: continue
            t = np.linspace(0, s[-1], max(3, int(s[-1] / 2)))
            pts = np.c_[[ndimage.gaussian_filter1d(np.interp(t, s, run[:, c]), 2.0, mode="nearest") for c in (0, 1)]].T + [A0, L0]
            u = np.gradient(pts, axis=0)
            u /= np.hypot(*u.T)[:, None] + 1e-9
            out = np.c_[-u[:, 1], u[:, 0]]
            if np.median(grid(drawn, *(pts + out * 3).T) - grid(drawn, *(pts - out * 3).T)) < 0: out = -out
            top = ndimage.gaussian_filter1d(np.median([grid(drawn, *(pts + out * o).T) for o in (3, 4, 5)], axis=0), 1.0, mode="nearest")
            base = ndimage.gaussian_filter1d(np.median([grid(drawn, *(pts - out * o).T) for o in (2, 3, 4)], axis=0), 1.0, mode="nearest")
            # A short piece only fills the gap between two walls. An end near a wall meets it.
            ends = [min(((np.hypot(q[0] - e[0], q[1] - e[1]), q) for w in walls for q in (w[0], w[-1])), key=lambda c: c[0]) for e in (pts[0], pts[-1])]
            if s[-1] < 18 and max(e[0] for e in ends) > 9: continue
            if s[-1] < 18 and np.hypot(*(pts[-1] - pts[0])) < s[-1] / 2: continue
            for m, (far, q) in ((0, ends[0]), (-1, ends[1])):
                if far < 9: pts[m], top[m], base[m] = q[:2], q[3], q[2]
            if np.median(top - base) > DEEP_M: found.append([[*pts[m], base[m], max(top[m], base[m] + 0.3), *out[m]] for m in range(len(pts))])
    return found


faces = cliffs(drawn, walls)
print(f"faces {len(faces)}:", [(tuple(rnd(v, 0) for v in w[len(w) // 2][:2]), rnd(w[len(w) // 2][3] - w[len(w) // 2][2], 1), 2 * len(w)) for w in faces][:24])
drawn = stand(drawn, faces)
walls += faces

# --- a cover: the land over a line lies on a roof. Below it the bed goes on, with a wall behind and an arcade towards the open side
roofs, roofed_at = [], np.zeros((NA, NL), bool)
for run in covers:
    run = np.array(run)
    side = np.c_[-run[:, 3], run[:, 2]]
    tops = np.maximum(grid(drawn, run[:, 0], run[:, 1]), run[:, 4] + DECK_OVER_RAIL_M)
    left = np.array([grid(drawn, *(run[:, :2] + side * (COVER_IN_M + g)).T) for g in (3, 5)]).min(0)
    right = np.array([grid(drawn, *(run[:, :2] - side * (COVER_OUT_M + g)).T) for g in (3, 5)]).min(0)
    roofs.append([[*p[:2], *n, p[4], t, x < p[4] + 3, z < p[4] + 3] for p, n, t, x, z in zip(run, side, tops, left, right)])
    for q in range(len(run) - 1):
        p, e = run[q, :2], run[q + 1, :2]
        lo, hi = np.floor(np.minimum(p, e) - 12 - [A0, L0]).astype(int), np.ceil(np.maximum(p, e) + 12 - [A0, L0]).astype(int) + 1
        sl = np.s_[max(0, lo[0]):hi[0], max(0, lo[1]):hi[1]]
        v = C[sl] - p
        along, across = v @ (e - p) / np.dot(e - p, e - p), v @ side[q]
        m = (along > -0.05) & (along < 1.05) & (across < COVER_IN_M + 0.6) & (across > -COVER_OUT_M - 0.6)
        drawn[sl] = np.where(m, run[q, 4] + TRACK_BED, drawn[sl])
        roofed_at[sl] |= m
        for open_side, sign, edge in ((roofs[-1][q][6], 1, COVER_IN_M), (roofs[-1][q][7], -1, COVER_OUT_M)):
            if open_side: drawn[sl] = np.where((along > -0.05) & (along < 1.05) & (across * sign > edge) & (across * sign < edge + 5), np.minimum(drawn[sl], run[q, 4] + 0.6), drawn[sl])
# The hall of a station has its own walls: no land stands inside it.
for hall in CFG.get("halls", []):
    t = np.array(LINES[hall["line"]])
    past = np.r_[0, np.cumsum(np.hypot(*np.diff(t[:, :2], axis=0).T))]
    past = past[-1] - past
    for q in np.where((past > hall["fromStopM"][0]) & (past < hall["fromStopM"][1]))[0][:-1]:
        p, e = t[q, :2], t[q + 1, :2]
        lo, hi = np.floor(np.minimum(p, e) - 20 - [A0, L0]).astype(int), np.ceil(np.maximum(p, e) + 20 - [A0, L0]).astype(int) + 1
        sl = np.s_[max(0, lo[0]):max(0, hi[0]), max(0, lo[1]):max(0, hi[1])]
        v, w = C[sl] - p, (e - p) / np.hypot(*(e - p))
        along, across = v @ w, v @ np.array([-w[1], w[0]])
        m = (along > -1) & (along < 6.5) & (across < hall["left"]) & (across > -hall["right"])
        drawn[sl] = np.where(m, np.minimum(drawn[sl], t[q, 2] + TRACK_BED), drawn[sl])
drawn -= np.where(inset < RIM_M, 0.35 * (1 - np.clip(inset / RIM_M, 0, 1)) + 0.05, 0.0)

# A ridge of one or two metres is what two cuts leave of the survey between them, never land.
flat = ndimage.grey_opening(drawn, size=3)
drawn = np.where(drawn - flat > 0.8, flat, drawn)

# --- classes of ground: 0 land, 1 grass, 2 road edge, 3 track bed
kind = np.zeros((NA, NL), np.uint8)
for w in W:
    t = w["t"]
    if (t.get("landuse") in ("grass", "meadow", "village_green", "recreation_ground", "forest") or t.get("natural") in ("grassland", "scrub", "wood") or t.get("leisure") in ("park", "garden")) and len(w["p"]) > 3:
        kind[inside(C, w["p"])] = 1
kind[(road_w < 1.6)] = 2
kind[d < TRACK_CLEAR_M + 1.5] = 3

# --- mesh: right triangles, small where the ground bends or changes, none where it is flat
N = 1 << math.ceil(math.log2(max(NA, NL) - 1))
H = np.pad(drawn, ((0, N + 1 - NA), (0, N + 1 - NL)), mode="edge").astype(np.float32)
K = np.pad(kind, ((0, N + 1 - NA), (0, N + 1 - NL)), mode="edge")
M = np.pad(mask, ((0, N + 1 - NA), (0, N + 1 - NL)))
E = np.zeros_like(H)
KIND_COST = 0.6
# Fine beside the line, coarser away from it.
FINE = np.pad(np.where(d < TRACK_CLEAR_M, 4, np.clip(1.15 - dist / 400, 0.42, 1)), ((0, N + 1 - NA), (0, N + 1 - NL)), mode="edge")
s = 1
while s <= N // 2:
    odd, even = np.arange(s, N, 2 * s), np.arange(0, N + 1, 2 * s)
    for ax in (0, 1):
        x, y = np.meshgrid(odd, even, indexing="ij") if ax == 0 else np.meshgrid(even, odd, indexing="ij")
        dx, dy = (s, 0) if ax == 0 else (0, s)
        e = np.abs(H[x, y] - (H[x - dx, y - dy] + H[x + dx, y + dy]) / 2)
        if s >= 4: e = np.maximum(e, KIND_COST * ((K[x, y] != K[x - dx, y - dy]) | (K[x, y] != K[x + dx, y + dy])))
        e *= FINE[x, y]
        e = np.where(M[x, y] | M[x - dx, y - dy] | M[x + dx, y + dy], e, 0)
        if s > 1:
            for u in (-s // 2, s // 2):
                for v in (-s // 2, s // 2):
                    X, Y = x + u, y + v
                    good = (X >= 0) & (Y >= 0) & (X <= N) & (Y <= N)
                    e = np.maximum(e, np.where(good, E[np.clip(X, 0, N), np.clip(Y, 0, N)], 0))
        E[x, y] = np.maximum(E[x, y], e)
    x, y = np.meshgrid(odd, odd, indexing="ij")
    px, py = np.where((x + s) % (4 * s) == 2 * s, x + s, x - s), np.where((y + s) % (4 * s) == 2 * s, y + s, y - s)
    if s == N // 2: px, py = np.zeros_like(x), np.zeros_like(y)
    qx, qy = 2 * x - px, 2 * y - py
    e = np.abs(H[x, y] - (H[px, py] + H[qx, qy]) / 2)
    if s >= 4: e = np.maximum(e, KIND_COST * ((K[x, y] != K[px, py]) | (K[x, y] != K[qx, qy])))
    e *= FINE[x, y]
    e = np.where(M[x, y] | M[px, py] | M[qx, qy], e, 0)
    for u, v in ((s, 0), (-s, 0), (0, s), (0, -s)): e = np.maximum(e, E[x + u, y + v])
    E[x, y] = e
    s *= 2
TOL = 0.3
verts, tris, kinds = {}, [], []
stack = [((0, 0), (N, N), (N, 0)), ((N, N), (0, 0), (0, N))]
while stack:
    a, b, c = stack.pop()
    m = ((a[0] + b[0]) // 2, (a[1] + b[1]) // 2)
    size = max(abs(a[0] - c[0]) + abs(a[1] - c[1]), 1)
    whole = M[m] and M[a] and M[b] and M[c]
    some = whole or M[max(0, min(a[0], b[0], c[0])):max(a[0], b[0], c[0]) + 1, max(0, min(a[1], b[1], c[1])):max(a[1], b[1], c[1]) + 1].any()
    if not some: continue
    if size > 1 and (E[m] > TOL or (not whole and size > 8)):
        stack += [(c, a, m), (b, c, m)]
        continue
    if not whole: continue
    ids = [verts.setdefault(v, len(verts)) for v in (a, b, c)]
    x, y = (a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3
    kinds.append(int(K[int(round(x)), int(round(y))]))
    tris.append(ids)
V = np.array([(v[0] + A0, v[1] + L0, H[v]) for v in verts])
print(f"ground: {len(V)} vertices, {len(tris)} triangles, {rnd(V[:, 2].min(), 1)} to {rnd(V[:, 2].max(), 1)} m")

# --- roads: cut at the rim, thinned, with the joint at each cut on the flat street outside
out = []
for r in solid:
    ins = grid(inset, r["p"][:, 0], r["p"][:, 1]) > 1.0 if not r["held"] else grid(rim, r["p"][:, 0], r["p"][:, 1]) > 1.0
    # A street that goes on over the cut is a deck, whatever the map calls it.
    air = (r["y"] - grid(drawn, *r["p"].T) > 2.5) & (grid(roofed_at.astype(float), *r["p"].T) < 0.5)
    deck = r["bridge"] | ndimage.binary_dilation(air, iterations=1)
    k = 0
    while k < len(ins):
        if not ins[k]: k += 1; continue
        e = k
        while e + 1 < len(ins) and ins[e + 1] and (deck[e] == deck[k] or e == k): e += 1
        bridge = bool(deck[k + 1] if e > k else deck[k])
        pts = np.c_[r["p"][k:e + 1], r["y"][k:e + 1]]
        if len(pts) > 1:
            keep = {0, len(pts) - 1}

            def thin(lo, hi):
                if hi - lo < 2: return
                f = np.linspace(0, 1, hi - lo + 1)[1:-1, None]
                run = np.r_[0, np.cumsum(np.hypot(*np.diff(pts[lo:hi + 1, :2], axis=0).T))]
                f = (run / run[-1])[1:-1, None]
                off = np.abs(pts[lo + 1:hi] - (pts[lo] + (pts[hi] - pts[lo]) * f)) / [0.12, 0.12, 0.05]
                m = int(np.argmax(off.max(1)))
                if off.max() > 1 or run[-1] > 60:
                    m = m if off.max() > 1 else (hi - lo) // 2 - 1
                    keep.add(lo + 1 + m); thin(lo, lo + 1 + m); thin(lo + 1 + m, hi)

            thin(0, len(pts) - 1)
            out.append([r["cls"], int(r["one"]) | (2 if bridge else 0), rnd(r["half"], 1), *[rnd(v) for x in sorted(keep) for v in pts[x]]])
        k = e + 1 if e == k or e + 1 >= len(ins) or not ins[e + 1] else e

# --- tunnel mouths: where an open road goes on in a bore
mouths = []
open_end = {}
for r in solid:
    for k, ref in ((0, r["refs"][0]), (len(r["s"]) - 1, r["refs"][-1])): open_end.setdefault(ref, []).append((r, k))
for r in roads:
    if not r["tunnel"] or r["cls"] > 4: continue
    for k, step in ((0, 1), (len(r["s"]) - 1, -1)):
        ref = r["refs"][0 if k == 0 else -1]
        if ref not in open_end: continue
        p = r["p"][k]
        if grid(rim, p[0], p[1]) < (RIM_M if open_end[ref][0][0]["y"][open_end[ref][0][1]] < -1.5 else RIM_M + FADE_M): continue
        u = r["p"][min(max(k + 2 * step, 0), len(r["s"]) - 1)] - p
        u /= np.hypot(*u) or 1
        o, ko = open_end[ref][0]
        y = o["y"][ko]
        top = max(float(grid(drawn, *(p + u * t))) for t in (4, 8, 12, 18))
        mouths.append([rnd(p[0]), rnd(p[1]), rnd(math.degrees(math.atan2(u[1], u[0])), 1), rnd(max(r["half"], o["half"]) + 0.6, 1), rnd(y), rnd(top)])
print(f"roads {len(out)}, mouths {len(mouths)}, walls {len(walls)}, covers {[len(r) for r in roofs]}")


# No wall stands on a track, and none floats where the bed of a line took the land behind it away.
road_top = np.where(road_w < 2, road_at, -np.inf)


def carries(p):
    side = np.array(p[4:]) * (1 if p[3] > p[2] else -1)
    at = np.array(p[:2]) + side * np.arange(1, 7)[:, None]
    x, z = np.clip(np.rint(at - [A0, L0]).astype(int), 0, [NA - 1, NL - 1]).T
    return max(drawn[x, z].max(), road_top[x, z].max()) > max(p[2], p[3]) - 1.5


clear = []
for w in walls:
    run = []
    for p in [*w, None]:
        if p is not None and grid(d, p[0], p[1]) > 2.6 and carries(p): run.append(p); continue
        if len(run) > 1: clear.append(run)
        run = []
walls = clear


def wall_row(w):
    high = np.sign(w[0][3] - w[0][2])
    row = [v for a, l, road, land, na, nl in w for v in (a, l, min(road, land), max(road, land), na * high, nl * high)]
    return [*map(rnd, row), int(high > 0)]


body = {
    "id": ID, "attribution": "USGS 3DEP lidar (public domain); © OpenStreetMap contributors, ODbL 1.0", "pierM": CFG["piers"],
    "ground": {"v": [rnd(x) for v in V for x in v], "t": [int(x) for t in tris for x in t], "k": "".join(map(str, kinds))},
    "roads": out, "mouths": mouths, "walls": [list(w) for w in dict.fromkeys(tuple(wall_row(w)) for w in walls)],
    "covers": [[rnd(float(v)) for p in r for v in p] for r in roofs],
}
(ROOT / f"tools/station-refs/levels/{ID}.out.json.gz").write_bytes(gzip.compress(json.dumps(body, separators=(",", ":")).encode(), 9, mtime=0))

# --- the same land for terrain, houses and trees: decimetres on an 8 m grid, 127 outside
STEP = 8
ga, gl = np.arange(0, NA, STEP), np.arange(0, NL, STEP)
h8 = drawn[np.ix_(ga, gl)]
m8 = (inset[np.ix_(ga, gl)] > RIM_M)
cells = np.where(m8, np.clip(np.rint(h8 * 10), -126, 126), 127).astype(np.int8)
terrain["levels"] = {"along0": rnd(A0, 0), "left0": rnd(L0, 0), "cellM": STEP, "rows": len(ga), "columns": len(gl), "h": base64.b64encode(cells.tobytes()).decode()}
TERRAIN.write_text(json.dumps(terrain, separators=(",", ":"), ensure_ascii=False) + ("\n" if TERRAIN.read_text().endswith("\n") else ""))
np.savez_compressed(CACHE / "debug.npz", drawn=drawn, mask=mask, kind=kind, a0=A0, l0=L0)
