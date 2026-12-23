# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""Estimate the rail height on both sides of a stop where no rail survey exists: uv run tools/station-refs/stoprail.py <station>

Where the line lies on the ground, the ground model of the laser scan gives the height of the bed. On a bridge it does not:
there the height is the low part of the surface model, which is the deck without trains and wires. A short bridge is a straight grade.
Reads stops/<station>.json and osm/<station>.line.json, writes src/generated/stops/<station>.ts. Then run lib/stops.mjs.
"""
import importlib
import json
import sys

import numpy as np

from line import ROOT, map_coordinates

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


def main(station):
    cfg = settings(station)
    at, _, _, z, bridge, raw = rail_height(station, cfg)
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


if __name__ == "__main__":
    main(sys.argv[1])
