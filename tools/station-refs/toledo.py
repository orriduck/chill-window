# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5"]
# ///
"""Restore the Maumee opening after a leg bake with uv run tools/station-refs/toledo.py."""
import base64
import json
import numpy as np

from crossing_windows import merge_windows
from legcrossings import WATER, UNIT_M, encode
from line import output


def maumee():
    # The kit owns the banks and water polygon, the landmark owns both
    # through tracks. Cut the bed only across the double-track trough.
    # Surveyed abutments from BRIDGES (Chicago Line ways 192358573–575).
    # Estimated rail-to-water relief from the Toledo area card.
    span = [954, 1187]
    mid = sum(span) / 2
    way = dict(cls=0, half=(span[1] - span[0]) / 2, oneway=False, path=False)
    points = np.array([[mid, side, -7] for side in (-10, 0, 10)])
    crossing = dict(kind=WATER, way=way, s=mid, span=span)
    shape = dict(pts=points, mid=1, lo=0, hi=2, stairs=(False, False))
    first, data, wide = encode([(crossing, shape)], 0)
    patch = (f"  firstM: {first}, alongM: {UNIT_M},\n"
             f"  data: '{base64.b64encode(data).decode()}',\n"
             f"  wideSpans: {json.dumps(wide)},\n"
             f"  yardDecks: [[{mid},8]],\n")
    path = output("toledo-cleveland", "crossings")
    path.write_text(merge_windows(path.read_text(), patch, "954:1187"))


if __name__ == "__main__":
    maumee()
