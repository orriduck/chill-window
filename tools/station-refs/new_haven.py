"""Restore the four New Haven tidal openings after a line bake.

Run with python3 tools/station-refs/new_haven.py. Keep the rest of each
survey (including the NEC lidar corrections) byte-for-byte intact apart
from the distance delta of the following crossing.
"""
from base64 import b64encode
from pathlib import Path
from struct import pack
import re

from crossing_windows import merge_windows

LINES = Path(__file__).resolve().parents[2] / "src/generated/lines"


def river(line, start, end, half_width, course, yard_left=None):
    path = LINES / line / "crossings.ts"
    source = path.read_text()
    middle = (start + end) / 2
    # Same units as legcrossings.py. No point cloud over the water here.
    # Use the legs' 3.5 m minimum water relief under the surveyed rail.
    points = [(round(2 * along), round(2 * right)) for along, right in course]
    mid = points.index((0, 0))
    first = middle + points[0][0] / 2
    raw = pack("<7BbbHhh", 3, 0, round(half_width * 4), len(points), mid, mid - 1, mid + 1,
               start - end, end - start, 0, points[0][1], -35)
    for (a, l), (b, r) in zip(points, points[1:]):
        raw += pack("bbb", b - a, r - l, 0)
    patch = f"  firstM: {first}, alongM: 0.5,\n  data: '{b64encode(raw).decode()}',\n"
    if yard_left:
        patch += f"  yardDecks: [[{middle},{yard_left}]],\n"
    # Keep the original formatting and order of all non-water metadata.
    merged = merge_windows(source, patch, f"{start}:{end}")
    data = re.search(r"data: '[^']+'", merged)[0]
    updated = re.sub(r"data: '[^']+'", data, source)
    if yard_left:
        decks = re.search(r"  yardDecks: .*\n", merged)[0]
        if "  yardDecks:" in updated:
            updated = re.sub(r"  yardDecks: .*\n", decks, updated)
        else:
            updated = updated.replace("  yards:", decks + "  yards:")
    path.write_text(updated)


if __name__ == "__main__":
    # Profile bridge ends in survey metres. OSM channel courses [along
    # from midspan, right] in the local rail frame, widths from NAIP.
    # West River (41247749), including the two yard tracks to the left.
    river("penn-new-haven", 119185, 119226, 16, [(8, -42), (0, -15), (0, 0), (0, 15), (1, 38)], 11)
    # Mill River (49991382) bends north at the edge of the cut.
    river("new-haven-providence", 2482, 2539, 15, [(54, -25), (22, -21), (8, -12), (0, 0), (-9, 14), (-28, 43), (-45, 65)])
    # Quinnipiac River (41765701).
    river("new-haven-providence", 4240, 4304, 28, [(24, -60), (10, -39), (0, 0), (-4, 40), (4, 70)])
    # Little River (1180923791).
    river("new-haven-providence", 4965, 4978, 5.5, [(3, -55), (1, -20), (0, 0), (0, 20), (-4, 48)])
