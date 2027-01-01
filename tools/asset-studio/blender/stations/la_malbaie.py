"""Pointe-au-Pic. Track-local dimensions from OSM 300631156 and Phil Richards' platform views."""
import json
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_beam_between as beam, add_platform_deck, add_platform_hanging_sign,
                            add_quad_box as box, add_slatted_bench, export_glb, finish_bm_mesh,
                            get_station_materials, make_group, make_pbr_material, reset_scene)
from station_tier2 import create_tier2_sockets


def hip(mesh, x, z, width, length, eave, peak, end):
    """Closed four-pitch roof, with separate soffit and narrow ridge."""
    base = [(x + i * width, eave, z + j * length) for i, j in ((-1,-1),(1,-1),(1,1),(-1,1))]
    top = [(x + i * .06, peak, z + j * (length-end)) for i, j in ((-1,-1),(1,-1),(1,1),(-1,1))]
    b, t = [[mesh.verts.new(v) for v in vs] for vs in (base, top)]
    mesh.faces.new(b)
    mesh.faces.new(t[::-1])
    for i in range(4):
        mesh.faces.new((b[i-1], t[i-1], t[i], b[i]))
    box(mesh, x-width, x+width, eave-.15, eave, z-length, z+length)


def build(out):
    reset_scene()
    root = make_group("PointeAuPic")
    arch = json.loads((BLENDER.parents[2] / "docs/landscape/stations/arch/la-malbaie.arch.json").read_text())
    materials = get_station_materials()
    materials["pointe_concrete"] = make_pbr_material("pointe_concrete", "#ede7d9")
    materials["pointe_bronze"] = make_pbr_material("pointe_bronze", "#694337")
    keys = ["asphalt_platform","stone_ashlar","safety_tactile","pointe_concrete","pointe_bronze",
            "roof_slate","iron_dark","window_glow","lamp_glow","sign_board","glass_ribbed"]
    meshes = [bmesh.new() for _ in keys]
    asphalt, stone, tactile, wall, wood, slate, iron, glass, lamp, sign, pane = meshes
    uv = sign.loops.layers.uv.new("UVMap")
    p = arch["platforms"][0]
    add_platform_deck(asphalt, stone, tactile, p["leftMin"], p["leftMax"], p["alongMin"], p["alongMax"], ("neg",))

    # The game boards on the left. Keep the mapped hall and its promenade on the river side.
    box(stone, -27.6, -8.4, -2.4, .32, -16.4, 16.4)
    box(wall, -26.4, -13.1, .32, 4.22, -13.5, 13.5)
    hip(slate, -18.85, 0, 9.1, 16.1, 4.24, 7.68, 5.2)
    for x, outward in ((-13.1, 1), (-26.4, -1)):
        for j in range(-60,61):
            z = j * .22
            box(wall, x-.04, x+.04, .34, 4.1, z-.019, z+.019)
        for j in range(-4,5):
            z = j * 2.94
            y0 = .33 if j in (-3,0,3) else 1.91
            depth = x + outward*.10
            box(wood, depth-.06, depth+.06, y0, 3.46, z-.87, z+.87)
            face = depth + outward*.085
            for side in (-1,1):
                c = z + side*.4
                box(glass if j%2 else pane, face-.028, face+.028, max(y0+.1,1.29), 3.34, c-.352, c+.352)
            box(wood, face-.055, face+.055, 2.92, 2.98, z-.8, z+.8)
            box(wall, face-.12, face+.12, y0-.08, y0, z-.94, z+.94)
    for x in (-10.55,-27.05):
        box(wood, x-.14, x+.14, 3.87, 4.11, -15.7,15.7)
        for z in range(-14,15,4):
            box(stone,x-.23,x+.23,.32,.68,z-.23,z+.23)
            box(wood,x-.12,x+.12,.68,3.91,z-.12,z+.12)
            for side in (-1,1):
                beam(wood,(x,2.98,z),(x,3.92,z+side*.94),.13,.13,True)
            box(lamp,x-.18,x+.18,3.66,3.87,z+.58,z+.94)
    # Track-facing gables and small louvred ventilation lantern.
    for z in (-9,9):
        for side in (-1,1):
            beam(slate,(-14.2,4.24,z+side*4.2),(-14.2,6.55,z),9.25,.20,True)
            beam(wall,(-9.52,4.19,z+side*4.2),(-9.52,6.5,z),.18,.18,True)
        for j in range(-18,19):
            box(wood,-9.95,-9.78,4.11,6.43-abs(j)*.12,z+j*.22-.11,z+j*.22+.11)
    box(wall,-19.94,-17.76,6.94,8.74,-1.09,1.09)
    for i in range(6):
        y=7.78+i*.14
        box(wood,-17.82,-17.68,y,y+.069,-.78,.78)
        box(wood,-19.58,-18.12,y,y+.069,-1.14,1.14)
    hip(slate,-18.85,0,1.4,1.4,8.8,9.46,1.34)

    for z in (-78,-44,-14,14,44,78):
        add_slatted_bench(iron,4.47,z,180)
        x=4.8
        box(iron,x-.07,x+.07,.96,4.64,z-2.07,z-1.93)
        for i in range(8):
            def arc(k):
                angle = math.pi*k/8
                return (x-.48+.48*math.cos(angle),4.64+.48*math.sin(angle),z-2)
            beam(iron,arc(i),arc(i+1),.052,.052,True)
        hip(iron,x-.96,z-2,.23,.23,4.46,4.65,.17)
        box(lamp,x-1.1,x-.82,4.36,4.46,z-2.14,z-1.86)
    for z in (-62,0,62):
        for dz in (-1.51,1.51):
            box(iron,4.53,4.63,.96,3.78,z+dz-.05,z+dz+.05)
        box(iron,4.51,4.65,3.70,3.81,z-1.62,z+1.62)
        add_platform_hanging_sign(sign,uv,iron,4.58,3.12,z,2.78,.72,3.75)
    for key, mesh in zip(keys, meshes):
        name = "pointe_plinth" if mesh is stone else "bench_and_lamp_posts" if mesh is iron else key
        finish_bm_mesh(name, mesh, materials[key], root, **({"uv_mode":"keep"} if mesh is sign else {"uv_scale":1.0}))
    create_tier2_sockets(root,arch,4.24)
    export_glb(out,merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
