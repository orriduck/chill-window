# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pyproj==3.8.0", "rasterio==1.5.2"]
# ///
"""Rebuild only Rochester's seven rail bridges and four road tunnels after a full leg bake.

uv run tools/station-refs/rochester.py
Uses the original Geofabrik NY legs (including water.geojsonl, not just rivers).
The two open-line traces meet on a different track from the station anchor.
Register OSM to the platform track in this window without moving the train.
"""
import base64
import importlib
import json
import math
import os
from pathlib import Path
import re

import numpy as np

import legcrossings as lc
from crossing_windows import merge_windows
from line import ROOT, map_coordinates, output

CACHE = Path(os.environ.get("CHILL_REFS_CACHE_DIR", Path.home() / ".cache/chill-window/station-refs"))
STATION = json.loads((ROOT / "docs/landscape/stations/osm/rochester.line.json").read_text())


def register(line, inbound):
    # track.mjs retains the station centreline at 25 m intervals, in metres
    # along and left of its surveyed bearing. Use the same sphere as geo.mjs.
    frame = STATION["frame"]
    lat, lon = frame["origin"]
    b = math.radians(frame["travelBearingDeg"])
    deg = math.pi * 6371008.8 / 180
    project = map_coordinates(line.cfg["epsg"])[1]
    track = np.array(STATION["inbound" if inbound else "outbound"]["line"])
    distance = abs(line.at - (line.cfg["legM"] if inbound else 0))
    local = distance < 1550
    a, l = [np.interp(distance[local], np.arange(len(track)) * 25, col) for col in track.T]
    line.e[local], line.n[local] = project(
        lon + (a * math.sin(b) - l * math.cos(b)) / (deg * math.cos(math.radians(lat))),
        lat + (a * math.cos(b) + l * math.sin(b)) / deg,
    )
    te, tn = np.gradient(line.e), np.gradient(line.n)
    line.te, line.tn = te / np.hypot(te, tn), tn / np.hypot(te, tn)


def bake(name, inbound, start, end, expected):
    folder = CACHE / "legs" / name
    line = lc.Line(name, folder / "profile.json.gz")
    register(line, inbound)
    project = map_coordinates(line.cfg["epsg"])[1]
    spans = []
    for tags, ll in lc.read(folder / "rails.geojsonl"):
        if not tags.get("bridge") or tags.get("name") != "CSX Rochester Subdivision":
            continue
        p = line.place(np.column_stack(project(*ll.T)))
        if start < p[0, 0] < end and max(abs(p[:, 1])) < 2.5:
            spans.append(sorted(round(x) for x in p[[0, -1], 0]))
    spans.sort()
    if len(spans) != expected:
        raise ValueError(f"{name}: check station alignment {spans}")
    line.bridges = spans
    # USGS ground is measured. The rail profile is smoothed Terrarium,
    # so retain minimum estimated relief under the mapped openings.
    line.cfg["crossings"].update(under=[[start, end]], over=[], underM=dict(street=5.6, lane=5.2, water=3.5, path=3))
    crossings, _, _ = lc.trace(line, folder / "roads.geojsonl", folder / "water.geojsonl")
    ground = importlib.import_module("3dep.tiles").ground_at(name, [tuple(p) for c in crossings for p in c["p"]])
    rows = []
    for c in crossings:
        if c["way"]["name"] == "Brown's Race":
            # Width between the mapped banks of the mill race here.
            c["way"]["half"] = 7.5
        r = lc.shape(line, c, ground, [])
        if c["way"]["name"] == "Genesee River":
            # High Falls drops away just downstream. End this reach at the
            # lip, before the downstream canyon can cut through the banks.
            pts = r["pts"]
            crest = pts[r["mid"], 2]
            drop = np.flatnonzero(pts[:, 2] < crest - 3)
            if not len(drop) or drop[0] <= r["hi"]:
                raise ValueError("Check the Genesee bridge and the falls")
            r["pts"] = pts[:drop[0]]
        # Stop the lower roadway before trace.walk follows the first turn
        # into a parallel street (Mill Street turns west along the bank).
        if c["kind"] == lc.UNDER:
            pts, mid = r["pts"], r["mid"]
            reach = np.abs(pts[:, 1])
            lo, hi = mid, mid
            while lo > 0 and reach[lo] < reach[lo - 1] <= 85:
                lo -= 1
            while hi + 1 < len(pts) and reach[hi] < reach[hi + 1] <= 85:
                hi += 1
            if c["way"]["name"] == "Mill Street":
                # The lane runs parallel to the tracks beyond its elbow.
                # Its continuation belongs to the station road network.
                lo = mid - 1
                r["lo"] = lo
            r["pts"] = pts[lo:hi + 1]
            for key in ("lo", "mid", "hi"):
                r[key] -= lo
            if not 0 <= r["lo"] < r["mid"] < r["hi"] < len(r["pts"]):
                raise ValueError(f"Check the approaches at {c['s']}")
        if c["way"]["name"] in ("Saint Paul Street", "North Clinton Avenue", "Joseph Avenue"):
            # Ormond Street already has short portals and needs no trimming.
            # The tunnel tags extend to junctions beyond the ballast. Keep
            # only the independent lanes, stopping before their shared turn.
            pts = r["pts"]
            if inbound:
                # Both divided streets merge at about 58 m on the north side.
                i = np.argmin(pts[:, 1])
                if pts[i, 1] > -54:
                    raise ValueError("Check the divided street junction")
                step = 1 if i == 0 else -1
                while pts[i + step, 1] < -54:
                    i += step
                pts[i] += (-54 - pts[i, 1]) / (pts[i + step, 1] - pts[i, 1]) * (pts[i + step] - pts[i])
                pts = pts[i:] if step == 1 else pts[:i + 1]
            # Use the bore elevation across the tracks only. The approaches
            # then follow the ground as the cut fades into the station kit.
            m = np.argmin(abs(pts[:, 1]))

            def shoulder(q):
                if abs(pts[q, 1]) <= 12.5:
                    raise ValueError("Check the tunnel shoulders")
                t = 12 / abs(pts[q, 1])
                return pts[m] + t * (pts[q] - pts[m])

            pts = np.concatenate((pts[:m], [shoulder(m - 1), pts[m], shoulder(m + 1)], pts[m + 1:]))
            r.update(pts=pts, lo=m, mid=m + 1, hi=m + 2)
        print(name, c["way"]["name"], c["span"], r["pts"][r["mid"]])
        rows.append((c, r))
    if {tuple(c["span"]) for c, _ in rows if c["span"]} != set(map(tuple, spans)):
        raise ValueError(f"{name}: missing street or stream")
    tunnels = sorted(c["way"]["name"] for c, _ in rows if not c["span"])
    expected_tunnels = ["North Clinton Avenue", "Saint Paul Street"] * 2 if inbound else ["Joseph Avenue", "Ormond Street"]
    if tunnels != sorted(expected_tunnels):
        raise ValueError(f"{name}: check the road tunnels {tunnels}")
    first, raw, wide = lc.encode(rows, 0)
    yards = [[round(c["s"], 1), -1] for c, _ in rows]
    # Left edge of the common deck, including the outer mapped siding
    # and its shoulder. North Clinton also carries the station apron.
    edge = {"North Plymouth Avenue": 12, "State Street": 13, "Mill Street": 16,
            "Brown's Race": 21, "Genesee River": 21, "Saint Paul Street": 17,
            "North Clinton Avenue": 33, "Joseph Avenue": 26, "Ormond Street": 19,
            "Hudson Avenue": 16, "North Street": 14}
    decks = [[round(c["s"], 1), edge[c["way"]["name"]]] for c, _ in rows]
    patch = (f"  firstM: {first}, alongM: {lc.UNIT_M},\n"
             f"  data: '{base64.b64encode(raw).decode()}',\n"
             f"  yardDecks: {json.dumps(decks)},\n"
             f"  yards: {json.dumps(yards)},\n"
             f"  wideSpans: {json.dumps(wide)},\n")
    path = output(name, "crossings")
    path.write_text(merge_windows(path.read_text(), patch, f"{start}:{end}"))
    # Keep the mapped extents and the physical openings on the same axis.
    path = output(name, "profile")
    text = path.read_text()
    old = re.search(r"export const BRIDGES[^=]+= (.*)", text)[1]
    others = [p for p in json.loads(old) if not start < p[0] < end]
    path.write_text(text.replace(old, json.dumps(sorted(others + spans), separators=(",", ":"))))


if __name__ == "__main__":
    bake("buffalo-rochester", True, 96800, 97900, 5)
    bake("rochester-syracuse", False, 75, 900, 2)
