"""100 Guest Street. Coordinates and operating assumptions in providence-boston.md."""
from collections import defaultdict
import json
import math
from pathlib import Path
import sys

import bmesh

studio = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(studio))
from station_common import (add_beam_between as beam, add_quad_box as box, export_glb,
                            finish_bm_mesh, make_group, make_pbr_material, merge_bmeshes_with_colors, reset_scene)

plan = studio.parents[2] / 'src/world/boston/portland/stationPlans/r2-boston-landing.json'
outline = next(b['p'] for b in json.loads(plan.read_text())['buildings'] if b.get('frontage') == 659429605)
# The long north edge faces the railway. Work westward from its eastern end.
x0, z0 = outline[4:6]
dx, dz = outline[10] - x0, outline[11] - z0
length = math.hypot(dx, dz)
assert 146 < length < 149 and dx > 0 and dz > 0
reset_scene()
root = make_group('Guest_Street_100')
metal, glass = defaultdict(bmesh.new), defaultdict(bmesh.new)
rim, mullion, shade = metal['cbc9c0'], metal['374950'], metal['526467']
panel, dark = metal['98958d'], metal['313b41']

# Two service podiums leave a passage under the western cantilever.
for start, end, back in [(1, 97.5, -35), (116.2, 147, -31.8)]:
    box(panel, start, end, -1.2, 4.8, back, -.48)
    box(rim, start-.1, end+.1, 4.8, 5.18, back, -.25)
    box(dark, start+.5, end-.5, .24, 3.73, -1, -.36)
    # Raised service walk and recessed ventilated screens facing the track.
    box(metal['888780'], start, end, -.65, -.055, -.48, 1.15)
    box(rim, start, end, -.33, -.03, 1.10, 1.24)
    n = round((end-start)/3.1)
    for i in range(n):
        a = start+(end-start)*i/n
        if start == 1 and i in (12, 13, 21, 22):
            continue
        box(metal['878889' if start == 1 else '708e93'], a+.14, a+(end-start)/n-.14, .26, 3.62, -.4, -.27)
        box(rim, a, a+.14, .08, 4.5, -.48, -.21)
        if start == 1 and i not in (6, 7, 8, 9):
            for k in range(1, 6):
                x = a+(end-start)/n*k/6
                box(shade, x-.04, x+.04, .32, 3.58, -.28, -.15)
    for h in (3.84, 4.17, 4.50):
        box(shade, start, end, h, h+.085, -.61, -.18)

# Recessed entry, glazed lobby and the colonnade on the raised terrace.
def soffit(x):
    return 9.32 + 1.35*max(0, 1-x/33)**2


for x in range(6, 97, 3):
    box(glass['41606b'], x, min(x+3, 97), 5.18, soffit(x)+.28, -28, -4.4)
for x in range(7, 97, 3):
    for z in (-28.07, -4.4):
        box(mullion, x, x+.1, 5.18, soffit(x)+.28, z, z+.12)
for x in (87, 89, 91, 93):
    box(rim, x, x+.12, 5.18, 8.28, -29, -28)
box(shade, 85, 95, 8.18, 8.38, -31, -27)
for z in (-2.8, -29.7):
    for x in [*range(12, 97, 9), 119, 128, 137]:
        box(rim, x-.28, x+.28, 5.12, soffit(x)+.3, z-.28, z+.28)
    for x, lean in [(6, -1.15), (141, 1.15)]:
        beam(rim, (x, 5, z), (x+lean, soffit(x+lean)+.35, z), 1.45, 1.15, True)

# Four continuous glazed storeys. Rake both short ends, curving the sill up
# at the eastern bow and the roof down at the western end.
def corner(x, y, z):
    t = min(1, max(0, (y-9.35)/15.6))
    east = max(0, 1-x/33)**2
    west = max(0, 1-(length-x)/30)**2
    return (x+(1-2*x/length)*2.7*(1-t), y+1.35*east*(1-t)-1.7*west*t, z)


def band(mesh, x1, x2, y1, y2, z1, z2):
    v = [mesh.verts.new(corner(x, y, z)) for y in (y1, y2) for z in (z1, z2) for x in (x1, x2)]
    for face in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6),
                 (0, 2, 6, 4), (1, 5, 7, 3)):
        mesh.faces.new([v[i] for i in face])


for i in range(24):
    a, b = length*i/24, length*(i+1)/24
    band(rim, a, b, 9.32, 10.1, -32.2, -.2)
    band(metal['c0c3c3'], a, b, 24.62, 25, -32.2, -.2)
    for floor in range(4):
        y = 10.1 + floor*3.63
        band(glass[['3c5a60', '43656b', '496970', '52757a'][floor]], a, b, y, y+3.05, -32, -.4)
        band(mullion, a, b, y+3.02, y+3.10, -.42, -.22)
        band(glass['729093'], a, b, y+3.05, y+3.63, -32, -.4)
        # Projecting solar shades are on Guest Street only.
        if floor:
            band(shade, a, b, y+.26, y+.4, -33.3, -31.8)
for i in range(97):
    x = length*i/96
    for z in (-32.08, -.4):
        band(mullion, x-.047, x+.047, 10.1, 24.68, z, z+.15)
for end in (0, length):
    for i in range(11):
        z = -31.7+i*3.08
        band(shade, end-.32, end+.32, 10.05, 24.7, z, z+.27)

# Rounded louvred mechanical screen, set back from the parapet.
for h, radius, height, mesh in [(24.8, 6, 3.85, panel), *[(25.3+i*.47, 6.08, .11, shade) for i in range(7)]]:
    for z in (-16-radius, -16+radius):
        box(mesh, 23, 124, h, h+height, z-.08, z+.08)
    for x, sign in [(23, -1), (124, 1)]:
        def point(t):
            return (x+sign*radius*math.sin(t), h+height/2, -16+radius*math.cos(t))
        for k in range(10):
            beam(mesh, point(k*math.pi/10), point((k+1)*math.pi/10), .22, height)
for x in (34, 98):
    box(shade, x, x+9, 25, 29.1, -19.5, -12.5)
    for u in range(3):
        box(metal['b4b6b4'], x+.2+3*u, x+2.8+3*u, 29.1, 29.44, -19, -13)

for name, palette, roughness in [('Landing_metal', metal, .67), ('Landing_glazing', glass, .22)]:
    merged = merge_bmeshes_with_colors([(bm, (*[v/255 for v in bytes.fromhex(rgb)], 1)) for rgb, bm in palette.items()])
    for v in merged.verts:
        x, y, z = v.co
        v.co = (x0+(x*dx-z*dz)/length, y, z0+(x*dz+z*dx)/length)
    mat = make_pbr_material(name, '#ffffff', roughness=roughness, metallic=.12)
    vertex = mat.node_tree.nodes.new('ShaderNodeVertexColor')
    mat.node_tree.links.new(vertex.outputs['Color'], mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
    obj = finish_bm_mesh(name, merged, mat, root, uv_scale=1)
    obj.data.color_attributes.render_color_index = obj.data.color_attributes.find('Col')
export_glb(sys.argv[sys.argv.index('--')+1], merge_by_material=False)
