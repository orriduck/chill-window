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

dest = here.parents[1] / 'station-packs' / 'districtBays.json'
dest.write_text(json.dumps(bays, separators=(',', ':')) + '\n')
