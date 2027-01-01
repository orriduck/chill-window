# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5"]
# ///
"""Restore Omaha's four station openings after a leg bake: uv run tools/station-refs/omaha.py.

Each section is (metres from the boarding stop, metres right, NAVD88 road m).
Station road graph setbacks projected with makePlacer.track, USGS 1 m bare
earth at the road centre. Interpolate across the yard roof on 7th using the
open cuts at -146, -87, -20 and +26 m. Rail datum interpolated from the
banks either side of each gap, not the low DEM pixel under the bridge.
"""
import base64
import json
import re

import numpy as np

import legcrossings as lc
from crossing_windows import merge_windows
from line import load_line, output


def passage(rows, rail, span, width, cls, sections, walks=(), divided=False):
    points = np.array(sections, dtype=float)
    points[:, 2] -= rail
    for offset in (0, *walks):
        # The mapped sidewalks follow the same grade and share the opening.
        pts = points.copy()
        pts[:, 0] += offset
        path = offset != 0
        mid = int(np.argmin(abs(pts[:, 1])))
        assert pts[mid, 1] == 0 and span[0] < pts[mid, 0] < span[1]
        way = dict(cls=lc.PATH_CLASS if path else cls, half=1 if path else width / 2,
                   oneway=divided and not path, path=path)
        rows.append((dict(kind=lc.UNDER, way=way, span=span, s=pts[mid, 0]),
                     dict(pts=pts, mid=mid, lo=0, hi=len(pts)-1, stairs=(False, False))))


def write(name, rows, start, end, origin=0, cross_streets=()):
    for c, r in rows:
        r["pts"][:, 0] += origin
        c["s"] += origin
        c["span"] = [v + origin for v in c["span"]]
    first, raw, wide = lc.encode(rows, 0)
    assert not wide
    # Only the adjacent siding shares the BNSF deck. Beyond it each
    # freight track gets its own narrow deck from the station track graph.
    decks = [[c["s"], 7, max(-r["pts"][:, 1])] for c, r in rows if not c["way"]["path"]]
    patch = (f"  firstM: {first}, alongM: {lc.UNIT_M},\n"
             f"  data: '{base64.b64encode(raw).decode()}',\n"
             f"  yardDecks: {json.dumps(decks)},\n"
             f"  yards: {json.dumps([[d[0], -1] for d in decks])},\n")
    path = output(name, "crossings")
    text = merge_windows(path.read_text(), patch, f"{start}:{end}")
    # A cut ends at a junction, where the road does not rise to the bank.
    # Keep the grade across both curbs and the coarse terrain triangles.
    grades = []
    # Apply side streets first so their shoulders cannot raise the
    # depressed through lanes immediately before the intersection.
    for rail, sections in cross_streets:
        pts = np.array(sections, dtype=float)
        pts[:, 2] -= rail + 0.25
        grades.append([8, 23, *pts.round(2).ravel().tolist()])
    for c, r in rows:
        if c["way"]["path"]:
            continue
        flat = 10 if c["way"]["oneway"] else c["way"]["half"] + 5
        pts = r["pts"].copy()
        pts[:, 2] -= 0.25
        grades.append([flat, flat + 28, *pts.round(2).ravel().tolist()])
    block = re.search(r"  roadGrades: \[\n(.*?)  \],\n", text, re.S)
    previous = block[1].splitlines() if block else []
    keep = [line for line in previous if not start < json.loads(line.strip().rstrip(","))[2] < end]
    lines = [f"    {json.dumps(g)}," for g in grades] + keep
    replacement = "  roadGrades: [\n" + "\n".join(lines) + "\n  ],\n"
    if block:
        text = text[:block.start()] + replacement + text[block.end():]
    else:
        text = text.replace("  yards:", replacement + "  yards:")
    path.write_text(text)
    path = output(name, "profile")
    text = path.read_text()
    old = re.search(r"export const BRIDGES[^=]+= (.*)", text)[1]
    spans = [p for p in json.loads(old) if not start < p[0] < end]
    spans.extend(map(list, {tuple(c["span"]) for c, _ in rows}))
    path.write_text(text.replace(old, json.dumps(sorted(spans), separators=(",", ":"))))


if __name__ == "__main__":
    west = []
    # South 14th Street and South 13th Street, including both sidewalks.
    passage(west, 319.9, [-531, -506], 6.6, 6, [
        (-476, -80, 312.3), (-483, -62, 311.9), (-491, -45, 312.2),
        (-500, -28, 312.4), (-510.5, -11, 312.4), (-518, 0, 312.6),
        (-522, 5.5, 312.5), (-528, 13.5, 312.6)])
    passage(west, 318.7, [-409, -377], 13, 2, [
        (-382, -94, 311.3), (-384.5, -64, 311.8), (-388.5, -34, 312.6),
        (-391, -14.5, 312.5), (-393, 0, 312.9), (-395, 15.5, 313.6),
        (-398, 35, 314.8), (-402, 55, 315.7)], walks=(-11.5, 10))
    write("lincoln-ne-omaha", west, 87750, 88000, load_line("lincoln-ne-omaha")["legM"])

    east = []
    # South 7th Street, divided beneath the UP freight yard, then Pierce.
    passage(east, 315.1, [275, 304], 6.5, 4, [
        (219, -163.5, 304.7), (224, -146, 305.1), (249.5, -86.5, 307),
        (277.5, -22, 308.5), (286.5, 0, 308.9), (296, 24, 309.9),
        (302.5, 35.5, 310.6), (306.5, 43, 311.2)], walks=(-7,), divided=True)
    passage(east, 315.1, [275, 304], 6.5, 4, [
        (307.5, 42.5, 311.2), (303.5, 26, 309.9), (294, 0, 309),
        (284, -24.5, 308.3), (257, -88, 307.1), (231, -147, 305.2),
        (226, -156.5, 304.8), (221, -164, 304.7)], divided=True)
    passage(east, 314.0, [581, 622], 6, 6, [
        (642.5, -60, 303.5), (632, -44.5, 304.8), (616, -21, 306.7),
        (600, 0, 308.2), (592.5, 9.5, 308.9), (580, 24, 310.3)])
    # The street through the south junction climbs more slowly than
    # the bank. Continue the measured cut to the flat shoulders on both
    # sides so the terrain does not cover the east arm beyond the lights.
    cross_street = (315.1, [
        (253.3, 67.8, 314.8), (266.3, 62.5, 314), (282, 55.2, 312.7),
        (301.5, 48.4, 311.5), (307, 46, 311.3), (312.5, 44.8, 311.5),
        (329.3, 39.1, 311.7), (347.1, 33.7, 312), (356.7, 30.6, 312.2),
        (365.6, 27.7, 312.6), (376.9, 24.7, 313.1), (385.4, 20.9, 313.6),
        (393.9, 17.2, 314.2)])
    write("omaha-osceola", east, 200, 700, cross_streets=[cross_street])
