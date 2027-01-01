# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5"]
# ///
"""Restore the Cuyahoga opening after a Toledo leg bake with uv run tools/station-refs/cleveland.py."""
import base64
import re
import json

import numpy as np

import legcrossings as lc
from crossing_windows import merge_windows
from line import load_line, output, river_width


def main():
    name = "toledo-cleveland"
    cfg = load_line(name)
    # Survey metres, before the game's 11 m registration offset. The existing
    # Iron Curtain landmark owns the truss, deck and both tower piers.
    profile = output(name, "profile").read_text()
    spans = json.loads(re.search(r"export const BRIDGES[^=]+= (.*)", profile)[1])
    span, = [s for s in spans if s[0] < 170784 < s[1]]
    middle = sum(span) / 2
    half = river_width(cfg["towns"], "Cuyahoga River", middle) / 2
    way = dict(cls=0, half=half, oneway=False, path=False)
    # The shipping channel runs square to the tracks at the lift. Use
    # the kit's mapped banks beyond the deck, with Lake Erie's local datum.
    lake, = [l for l in load_line("cleveland-erie")["scape"]["lakes"] if "Lake Erie" in l["names"]]
    pts = np.array([[middle, offset, lake["overStopM"] + 0.2] for offset in (-40, 0, 40)])
    crossing = dict(kind=lc.WATER, way=way, span=span, s=middle)
    row = dict(pts=pts, mid=1, lo=0, hi=2, stairs=(False, False))
    first, raw, wide = lc.encode([(crossing, row)], 0)
    assert not wide
    patch = (f"  firstM: {first}, alongM: {lc.UNIT_M},\n"
             f"  yardDecks: [[{middle},3]],\n"
             f"  data: '{base64.b64encode(raw).decode()}',\n")
    path = output(name, "crossings")
    path.write_text(merge_windows(path.read_text(), patch, f"{span[0]}:{span[1]}"))


if __name__ == "__main__":
    main()
