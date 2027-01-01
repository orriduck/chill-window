# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""Estimate the rail height on both sides of a stop where no rail survey exists: uv run tools/station-refs/stoprail.py <station>

Where the line lies on the ground, the ground model of the laser scan gives the height of the bed. On a bridge it does not:
there the height is the low part of the surface model, which is the deck without trains and wires. A short bridge is a straight grade.
Reads stops/<station>.json and osm/<station>.line.json, writes src/generated/stops/<station>.ts. Then run lib/stops.mjs.
With `trackside` in the settings it also measures the ground beside the line into the terrain file, like trackside.py. Run it after the terrain bake.
"""
import base64
import importlib
import json
import sys

import numpy as np

from line import ROOT, map_coordinates
from trackside import LINE_UNDERBRIDGE_M, OFFSETS, UNIT_M
from trackside import STEP_M as ROW_M

EARTH_M = 6371008.8
STEP_M, OUT_STEP_M, SMOOTH_M = 2, 100, 60
BRIDGE_NEAR_M, BRIDGE_PAD_M, DIP_M, SHORT_BRIDGE_M = 2.2, 14, 1.2, 120


def settings(station):
    return json.loads((ROOT / f"tools/station-refs/stops/{station}.json").read_text())


def stop_line(station, cfg, step=STEP_M, pad=300):
    """(along, east, north, [along, left] in the station frame) of the traced line, in the grid of the source."""
    osm = ROOT / "docs/landscape/stations/osm"
    legs = json.loads((osm / f"{station}.line.json").read_text())
    frame = json.loads((osm / f"{station}.json").read_text())["frame"]
    (lat, lon), b = frame["origin"], np.radians(frame["travelBearingDeg"])
    at, local = [], []
    for leg, sign in (("inbound", -1), ("outbound", 1)):
        p = np.array(legs[leg]["line"], float)
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        x = np.arange(0, min(d[-1], (cfg["toM"] if sign > 0 else -cfg["fromM"]) + pad), step)
        rows = np.c_[np.interp(x, d, p[:, 0]), np.interp(x, d, p[:, 1])]
        at.append(sign * x if sign > 0 else sign * x[:0:-1])
        local.append(rows if sign > 0 else rows[:0:-1])
    at, local = np.concatenate(at), np.vstack(local)
    e = local[:, 0] * np.sin(b) - local[:, 1] * np.cos(b)
    n = local[:, 0] * np.cos(b) + local[:, 1] * np.sin(b)
    to_map = map_coordinates(cfg["epsg"])[1]
    east, north = to_map(lon + np.degrees(e / (EARTH_M * np.cos(np.radians(lat)))), lat + np.degrees(n / EARTH_M))
    return at, np.asarray(east), np.asarray(north), local


def on_bridge(station, local):
    card = json.loads((ROOT / f"docs/landscape/stations/osm/{station}.json").read_text())
    out = np.zeros(len(local), bool)
    for rail in card["rails"]:
        if not rail.get("bridge"):
            continue
        p = np.array(rail["local"], float)
        for a, b in zip(p, p[1:]):
            t = np.clip(((local - a) @ (b - a)) / max(1e-6, (b - a) @ (b - a)), 0, 1)
            out |= np.hypot(*(local - a - t[:, None] * (b - a)).T) < BRIDGE_NEAR_M
    return out


def spread(mask, cells):
    return np.convolve(mask, np.ones(2 * cells + 1), "same") > 0


def windows(v, half):
    return np.lib.stride_tricks.sliding_window_view(np.pad(v, half, "edge"), 2 * half + 1)


def rail_height(station, cfg):
    """(along, east, north, height, bridge) with the smoothed height in the datum of the source."""
    source = importlib.import_module(f"{cfg['source']}.tiles")
    at, east, north, local = stop_line(station, cfg)
    points = list(zip(east, north))
    ground, surface = (np.array([height(*p) for p in points]) for height in (source.ground_at(station, points), source.ground_at(station, points, "dom")))
    bridge = on_bridge(station, local)
    dip = ground < np.median(windows(ground, 40), axis=1) - DIP_M
    raised = spread(bridge | (dip & (surface - ground > DIP_M)), BRIDGE_PAD_M // STEP_M)
    low = windows(np.where(raised, surface, np.nan), 15)
    deck = np.array([np.nanpercentile(w, 25) if r else 0 for w, r in zip(low, raised)])
    raw = np.where(raised, deck, ground)
    # A train or a tree can cover the whole of a short bridge: it takes a straight grade from bank to bank.
    edge = np.flatnonzero(np.diff(np.r_[0, raised.astype(int), 0])).reshape(-1, 2)
    for a, b in edge:
        if (b - a) * STEP_M < SHORT_BRIDGE_M and a > 0 and b < len(raw):
            raw[a:b] = np.interp(at[a:b], [at[a - 1], at[b]], [ground[a - 1], ground[b]])
    half = 3 * SMOOTH_M // STEP_M
    w = np.exp(-0.5 * (np.arange(-half, half + 1) * STEP_M / SMOOTH_M) ** 2)
    return at, east, north, windows(raw, half) @ (w / w.sum()), bridge, raw


def runs(at, mask, least=6):
    edge = np.flatnonzero(np.diff(np.r_[0, mask.astype(int), 0]))
    return [[int(at[a]), int(at[b - 1])] for a, b in edge.reshape(-1, 2) if at[b - 1] - at[a] >= least]


def crossings(at, local, ring):
    """Distances along the line at which it meets the polyline `ring`."""
    p, step, out = np.array(ring, float), np.diff(local, axis=0), []
    for a, b in zip(p, p[1:]):
        d, w = b - a, a - local[:-1]
        cross = step[:, 0] * d[1] - step[:, 1] * d[0]
        cross[cross == 0] = 1e-9
        t = (w[:, 0] * d[1] - w[:, 1] * d[0]) / cross
        u = (w[:, 0] * step[:, 1] - w[:, 1] * step[:, 0]) / cross
        out += [float(at[i] + t[i] * STEP_M) for i in np.flatnonzero((t >= 0) & (t < 1) & (u >= 0) & (u <= 1))]
    return out


def viaduct(station, span, at, local):
    """The long bridge `span`: its deck edges by the mapped bridge tracks, the streets under it, and the river."""
    card = json.loads((ROOT / f"docs/landscape/stations/osm/{station}.json").read_text())
    x = np.arange(span[0], span[1] + ROW_M, ROW_M)
    rows = np.c_[np.interp(x, at, local[:, 0]), np.interp(x, at, local[:, 1])]
    way = np.gradient(rows, axis=0)
    way /= np.hypot(*way.T)[:, None]
    edges = np.tile([0.0, -GAME_PAIR_M], (len(x), 1))
    for rail in card["rails"]:
        if not rail.get("bridge"):
            continue
        p = np.array(rail["local"], float)
        for a, b in zip(p, p[1:]):
            for q in np.linspace(a, b, max(2, int(np.hypot(*(b - a)) / 4))):
                d = q - rows
                near = np.argmin(np.hypot(*d.T))
                left = -d[near, 0] * way[near, 1] + d[near, 1] * way[near, 0]
                if abs(d[near] @ way[near]) < ROW_M and abs(left) < DECK_REACH_M:
                    edges[near] = max(edges[near, 0], left), min(edges[near, 1], left)
    wide = np.c_[windows(edges[:, 0], 2).max(axis=1), windows(edges[:, 1], 2).min(axis=1)]
    even = np.c_[windows(wide[:, 0], 2).mean(axis=1), windows(wide[:, 1], 2).mean(axis=1)]
    inside = (at >= span[0]) & (at <= span[1])
    streets = sorted(round(s) for r in card["roads"] for s in crossings(at[inside], local[inside], r["local"]))
    water = sorted(s for w in card.get("water", []) for ring in (w["local"] if isinstance(w["local"][0][0], list) else [w["local"]]) for s in crossings(at[inside], local[inside], ring))
    return dict(fromM=span[0], toM=span[1], left=np.rint(even[:, 0] * 10).astype(int).tolist(), right=np.rint(-even[:, 1] * 10).astype(int).tolist(),
                streets=streets, **({"river": [round(water[0]), round(water[-1])]} if water else {}))


GAME_PAIR_M, DECK_REACH_M, VIADUCT_MIN_M = 4.2, 20, 300
RIVER_STEP_M, RIVER_HALF_MAX_M, RIVER_SMOOTH = 25, 90, 4


def inside(ring, q):
    p = np.array(ring, float)
    a, b = p, np.roll(p, -1, axis=0)
    cut = (a[:, 1] > q[1]) != (b[:, 1] > q[1])
    return bool(np.count_nonzero(q[0] < (b[cut, 0] - a[cut, 0]) * (q[1] - a[cut, 1]) / (b[cut, 1] - a[cut, 1]) + a[cut, 0]) % 2)


def rivers(station, cfg, base):
    """Mapped rivers as rows of [along, left, half width in m, water level against the terrain datum in dm]."""
    card = json.loads((ROOT / f"docs/landscape/stations/osm/{station}.json").read_text())
    (lat, lon), b = card["frame"]["origin"], np.radians(card["frame"]["travelBearingDeg"])
    source, to_map = importlib.import_module(f"{cfg['source']}.tiles"), map_coordinates(cfg["epsg"])[1]
    nested = lambda w: isinstance(w["local"][0][0], list)
    outer = [w["local"][0] for w in card.get("water", []) if nested(w)]
    wet = lambda q: any(inside(r, q) for r in outer)

    def grid(a, l):
        e, n = a * np.sin(b) - l * np.cos(b), a * np.cos(b) + l * np.sin(b)
        return to_map(lon + np.degrees(e / (EARTH_M * np.cos(np.radians(lat)))), lat + np.degrees(n / EARTH_M))

    out = []
    for w in card.get("water", []):
        if w.get("waterway") != "river" or nested(w):
            continue
        p = np.array(w["local"], float)
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        x = np.linspace(0, d[-1], max(2, round(d[-1] / RIVER_STEP_M) + 1))
        q = np.c_[np.interp(x, d, p[:, 0]), np.interp(x, d, p[:, 1])]
        way = np.gradient(q, axis=0)
        way /= np.hypot(*way.T)[:, None]
        side, rows = np.c_[-way[:, 1], way[:, 0]], []
        for c, s in zip(q, side):
            reach = []
            for sign in (1, -1):
                r = 0
                while r < RIVER_HALF_MAX_M and wet(c + s * sign * (r + 2)):
                    r += 2
                reach.append(r)
            middle, half = c + s * (reach[0] - reach[1]) / 2, sum(reach) / 2
            if half < 3:
                rows.append(None)
                continue
            across = [middle + s * t for t in np.linspace(-half * 0.6, half * 0.6, 7)]
            ground = source.ground_at(station, [grid(*k) for k in across])
            rows.append([*middle, half, np.percentile([ground(*grid(*k)) for k in across], 30) - base])
        run = []
        for row in rows + [None]:
            if row:
                run.append(row)
            elif len(run) > 1:
                v = np.array(run)
                v[:, 3] = np.median(windows(v[:, 3], RIVER_SMOOTH), axis=1)
                v[:, 3] = windows(v[:, 3], RIVER_SMOOTH).mean(axis=1)
                out.append(np.rint(v * [1, 1, 1, 10]).astype(int).tolist())
                run = []
            else:
                run = []
    return out


def beside(station, cfg, at, east, north, z, bridge):
    """Ground beside the line against the estimated rail, as the `trackside` block of the terrain file."""
    side = cfg["trackside"]
    source = importlib.import_module(f"{cfg['source']}.tiles")
    ground = source.ground_at(station, list(zip(east, north)))
    local = stop_line(station, cfg)[3]
    de, dn = np.gradient(east, at), np.gradient(north, at)
    level = lambda x: [float(np.interp(x, at, v)) for v in (east, north, de, dn, z)]
    codes = []
    for x in range(side["fromM"], side["toM"] + 1, ROW_M):
        e, n, a, b, rail = level(x)
        codes += [ground(e - b * o * s, n + a * o * s) - rail for s in (1, -1) for o in OFFSETS[1:]]
    h = np.clip(np.rint(np.array(codes) / UNIT_M), -127, 127).astype("i1")
    spans = [r for r in runs(at, bridge) if r[0] > side["fromM"] and r[1] < side["toM"]]
    long = [r for r in spans if r[1] - r[0] >= VIADUCT_MIN_M]
    x = np.arange(side["fromM"], side["toM"] + 1)
    low = np.array([ground(*level(v)[:2]) - level(v)[4] for v in x]) < LINE_UNDERBRIDGE_M
    openings = []
    for a, b in runs(x, low, 4):
        near = [r for r in spans if r not in long and a < r[1] + 15 and b > r[0] - 15]
        if near:
            e, n, _, _, rail = level((a + b) / 2)
            openings.append([a, b, round(float(ground(e, n) - rail), 1)])
    file = ROOT / f"public/stations/{station}.terrain.json"
    terrain = json.loads(file.read_text())
    # Narrow crossings between survey rows: keep the measured floor and the mapped abutments.
    for a, b, depth in side.get("openings", []):
        openings = [o for o in openings if o[1] <= a or o[0] >= b] + [[a, b, depth]]
    openings.sort()
    terrain["trackside"] = dict(startM=side["fromM"], stepM=ROW_M, offsets=OFFSETS[1:], unitM=UNIT_M, openings=openings, gap=side["gap"], fadeM=side["fadeM"],
                                **({"viaduct": viaduct(station, long[0], at, local)} if long else {}), rivers=rivers(station, cfg, terrain["baseM"]), h=base64.b64encode(h.tobytes()).decode())
    if "viaduct" in side:
        terrain["trackside"]["viaduct"].update(side["viaduct"])
    for key in ("openingMarginM", "openingSlabM"):
        if key in side:
            terrain["trackside"][key] = side[key]
    if "passageCuts" in side:
        terrain["trackside"]["passageCuts"] = side["passageCuts"]
    file.write_text(json.dumps(terrain, ensure_ascii=False, separators=(",", ":")))
    print(len(h), "heights beside the line; openings", openings)
    print(terrain["trackside"].get("viaduct"), terrain["trackside"]["rivers"])


def main(station):
    cfg = settings(station)
    at, east, north, z, bridge, raw = rail_height(station, cfg)
    zero = float(np.interp(0, at, z))
    x = np.arange(cfg["fromM"], cfg["toM"] + 1, OUT_STEP_M)
    cm = np.rint((np.interp(x, at, z) - zero) * 100).astype(int)
    rows = ",\n".join("  " + ", ".join(map(str, cm[i:i + 25])) for i in range(0, len(cm), 25))
    out = ROOT / f"src/generated/stops/{station}.ts"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(f"""// Generated by tools/station-refs/stoprail.py. Do not edit.
// Estimated from the laser scan: ground model under the line, surface model on bridges. Heights {cfg['heightDatum']}.
// {cfg['credit']}. Line: © OpenStreetMap contributors (ODbL).

/** Rail height over the stop in cm, every 100 m from `fromM`. */
export const CM: readonly number[] = [
{rows}
]

/** Bridges of the line by the map, [start, end] in metres along from the stop. */
export const BRIDGES: readonly (readonly [number, number])[] = {json.dumps(runs(at, bridge))}
""")
    inside = (at >= cfg["fromM"]) & (at <= cfg["toM"])
    off, grade = (raw - z)[inside], np.abs(np.diff(cm)) / OUT_STEP_M * 10
    print(f"stop {zero:.2f} m, ends {cm[0] / 100:+.1f} and {cm[-1] / 100:+.1f} m, steepest {grade.max():.1f} per mille at {x[grade.argmax()]} m")
    print(f"raw against smoothed: p90 {np.percentile(np.abs(off), 90):.2f} m, max {np.abs(off).max():.2f} m at {at[inside][np.abs(off).argmax()]} m")
    print("bridges", runs(at, bridge))
    if "trackside" in cfg:
        beside(station, cfg, at, east, north, z, bridge)


if __name__ == "__main__":
    main(sys.argv[1])
