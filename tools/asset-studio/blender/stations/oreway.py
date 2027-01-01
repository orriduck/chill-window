"""Oreway boarding platform: mapped plan, estimated small weather shelter.

No hall or canopy is mapped. Keep the neighbouring OSM camp buildings.
The extended 0.96 m accessible platform and furniture are game adaptations.
"""
import json
import sys
from pathlib import Path

import bmesh
from mathutils import Matrix

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_platform_deck, add_platform_hanging_sign,
                            add_quad_box as box, add_slatted_bench,
                            export_glb, finish_bm_mesh, get_station_materials,
                            make_group, paint_bmesh_color, reset_scene)
from station_tier2 import create_tier2_sockets


def build(out):
    reset_scene()
    root = make_group("Oreway")
    arch = json.loads((BLENDER.parents[2] / "docs/landscape/stations/arch/oreway.arch.json").read_text())
    mats = get_station_materials()
    keys = ("asphalt_platform", "stone_ashlar", "safety_tactile", "steel_painted",
            "roof_slate", "iron_dark", "glass_ribbed", "lamp_glow", "sign_board",
            "sandstone_warm", "swiss_red", "steel_brushed")
    meshes = [bmesh.new() for _ in keys]
    asphalt, stone, tactile, wall, slate, iron, pane, light, sign, timber, red, metal = meshes
    uv = sign.loops.layers.uv.new("UVMap")
    add_platform_deck(asphalt, stone, tactile, -7.08, -1.68, -205, 48, ("pos",))
    # Low insulated refuge, open to the train, with a pitched snow roof.
    box(stone, -6.5, -2.4, -1.5, .96, -105, -85)
    box(wall, -6.45, -6.25, .96, 3.5, -104.8, -85.2)
    for z in (-104.7, -85.3):
        box(wall, -6.3, -2.65, .96, 1.8, z-.1, z+.1)
        box(pane, -6.25, -2.7, 1.8, 3.4, z-.05, z+.05)
    for x in (-6.25, -2.8):
        for z in (-104.4, -95, -85.6):
            box(iron, x-.065, x+.065, .96, 3.5, z-.065, z+.065)
    for x0, x1, y0, y1 in ((-6.8, -4.5, 3.45, 4.2), (-4.5, -2.15, 4.2, 3.45)):
        a = [slate.verts.new(v) for v in ((x0,y0,-105.2),(x1,y1,-105.2),(x1,y1,-84.8),(x0,y0,-84.8))]
        slate.faces.new(a)
        b = [slate.verts.new((v.co.x,v.co.y-.14,v.co.z)) for v in a]
        slate.faces.new(b[::-1])
        for i in range(4): slate.faces.new((a[i-1],a[i],b[i],b[i-1]))
    for z in (-101, -89, -160, -30, 25):
        add_slatted_bench(iron, -5.5, z, 0)
    for z in (-160, -94, -30, 25):
        for dz in (-1.5, 1.5): box(iron, -6.05, -5.95, .96, 3.95, z+dz-.06, z+dz+.06)
        add_platform_hanging_sign(sign, uv, iron, -6, 3.1, z, 2.8, .7, 3.9)
    for z in (-101, -89): box(light, -5.8, -3.2, 3.39, 3.46, z-.1, z+.1)
    # Timber lining with a darker kick board and reveal joints under the sign.
    for i in range(65):
        z = -104.75 + .3*i
        box(timber, -6.245, -6.16, 1.21, 3.43, z, z+.285)
    box(slate, -6.25, -6.14, .96, 1.21, -104.8, -85.2)
    for z in (-97.7, -90.3):
        box(slate, -6.16, -6.1, 1.75, 2.99, z-.95, z+.95)
        for dz in (-.43, .43):
            box(pane, -6.10, -6.08, 1.85, 2.89, z+dz-.4, z+dz+.4)
        box(timber, -6.17, -5.99, 1.69, 1.76, z-1, z+1)

    # Two modest utility buildings facing the railway, with sunk footings,
    # metal roofing, board siding, a glazed door and a louvred equipment vent.
    for x, z, side in ((15, -72, -1), (-24, 10, 1)):
        face = x + 2.5*side
        box(stone, x-2.6, x+2.6, -2, .25, z-4.1, z+4.1)
        box(wall, x-2.5, x+2.5, .25, 3.1, z-4, z+4)
        for i in range(20):
            k = z-4 + i*.4
            box(timber, face-.03, face+.03, .32, 3.1, k, k+.375)
        for i in range(2):
            end = z + (i*2-1)*4
            box(red, x-2.52, x+2.52, 2.77, 3.08, end-.04, end+.04)
            box(slate, x-.9, x+.9, 1.24, 2.45, end-.04, end+.04)
            for dx in (-.41, .41):
                box(pane, x+dx-.37, x+dx+.37, 1.32, 2.37, end-.06, end+.06)
        box(slate, x-2.95, x+2.95, 3.08, 3.33, z-4.4, z+4.4)
        box(red, face-.08, face+.08, .26, 2.55, z-2.8, z-1.5)
        box(pane, face-.11, face+.11, 1.45, 2.31, z-2.66, z-1.64)
        box(stone, face-.85, face+.85, -1, .21, z-3, z-1.3)
        for dz in (0, 1):
            box(slate, face-.08, face+.08, 1.32, 2.51, z+dz-.5, z+dz+.5)
            box(pane, face-.11, face+.11, 1.41, 2.42, z+dz-.41, z+dz+.41)
        for i in range(6):
            box(slate, face-.1, face+.1, 2+i*.12, 2.07+i*.12, z+2.64, z+3.46)
        box(metal, x-.17, x+.17, 3.3, 4.4, z+2.4, z+2.74)
        box(slate, x-.25, x+.25, 4.4, 4.51, z+2.32, z+2.82)

    # Horizontal diesel tank, saddle supports, retaining straps and filler.
    for z in (-64, -61):
        box(stone, 13.6, 16.4, -2, .73, z-.25, z+.25)
    for mesh, z, radius, length in ((metal, -62.5, 1.12, 4.8),
                                    (slate, -64, 1.15, .14), (slate, -61, 1.15, .14)):
        bmesh.ops.create_cone(mesh, segments=20, radius1=radius, radius2=radius,
                              depth=length, cap_ends=True, matrix=Matrix.Translation((15, 1.62, z)))
    box(red, 14.75, 15.25, 2.7, 2.94, -62.8, -62.2)
    paint_bmesh_color(wall, (.72, .72, .65, 1))
    for key, mesh in zip(keys, meshes):
        name = "hall_plinth" if mesh is stone else "bench_and_posts" if mesh is iron else key
        finish_bm_mesh(name, mesh, mats[key], root,
                       **({"uv_mode":"keep"} if mesh is sign else {"uv_scale":1.0}))
    create_tier2_sockets(root, arch, 3.5)
    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
