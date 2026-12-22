"""Blender 5.3. Export repeatable station steelwork into the existing Ring A bake.

blender -b -t 2 --factory-startup --python-exit-code 1 -P tools/asset-studio/blender/district_bays.py
One convex solid per member. Keep the foundry's track-local X left, Y up, Z along.
"""
import json
import math
from pathlib import Path
import sys

import bmesh

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
from station_common import add_beam_between  # noqa: E402

bays = {}


def beam(name, color, start, end, width, depth):
    mesh = bmesh.new()
    add_beam_between(mesh, start, end, width, depth, cap_ends=True)
    mesh.verts.index_update()
    assert len(mesh.faces) == 6 and all(edge.is_manifold for edge in mesh.edges)
    points = [[round(x, 4) for x in v.co] for v in mesh.verts]
    faces = [[v.index for v in face.verts] for face in mesh.faces]
    mesh.free()
    if 'faces' in bays:
        assert bays['faces'] == faces
    bays['faces'] = faces
    bays.setdefault(name, []).append([color, points])


# Forked steel capitals and open webs above the Shanghai platform islands.
for sign in [-1, 1]:
    beam('fork', 0xB6C2C4, (0, 5.2, 0), (sign * 3.3, 9.3, 0), .38, .36)
    beam('fork', 0x899699, (0, 7.25, 0), (sign * 1.63, 7.25, 0), .22, .18)
for i in range(8):
    beam('web', 0xCCD5D3, (i * 2.75, 9.2 + i % 2 * 1.25, 0),
         ((i + 1) * 2.75, 9.2 + (i + 1) % 2 * 1.25, 0), .17, .16)

# Segmental heads in the upper lights of Hall 1.
def arc(i):
    angle = math.pi * i / 8
    return (0, 11.8 + 1.05 * math.sin(angle), 3.45 * math.cos(angle))


for i in range(8):
    beam('arch', 0xD2C4A9, arc(i), arc(i + 1), .45, .34)

# Brackets on both sides of Penn's riveted platform columns.
for sign in [-1, 1]:
    beam('haunch', 0x525D61, (0, 6.15, 0), (sign * 2.35, 8.45, 0), .36, .42)
    beam('haunch', 0x758083, (0, 7.55, 0), (sign * 1.35, 7.55, 0), .25, .16)

# The existing Jinghu hall at Suzhou North. A paired V stands immediately
# inside each long screen. Each half reaches the next transverse roof rib.
for sign in [-1, 1]:
    beam('screenBrace', 0xBCC4C5, (0, .84, sign * .54), (0, 9.48, sign * 4.9), .58, .62)
    beam('screenBrace', 0x657477, (0, 8.98, sign * 4.65), (0, 9.33, sign * 6), .24, .26)

# Paired escalators with sloping side plates and inset dark handrails.
# Ground landing z=0 at y=.96, upper landing z=21.12 at the 13.15 m deck.
for x in [-1.05, 0, 1.05]:
    beam('flight', 0xA7B3B8, (x, 1.23, 0), (x, 13.42, 21.12), .12, 1.44)
    beam('flight', 0x263137, (x, 1.98, 0), (x, 14.17, 21.12), .14, .13)

dest = here.parents[1] / 'station-packs' / 'districtBays.json'
dest.write_text(json.dumps(bays, separators=(',', ':')) + '\n')
