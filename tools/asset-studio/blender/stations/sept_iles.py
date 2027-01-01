"""Tshiuetin mile zero. OSM 72655232, dimensions in the passenger track frame."""
import json
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_beam_between as beam, add_platform_deck,
                            add_platform_hanging_sign, add_quad_box as box,
                            add_slatted_bench, export_glb, finish_bm_mesh,
                            get_station_materials, make_group, paint_bmesh_color, reset_scene)
from station_tier2 import create_tier2_sockets


def roof(mesh):
    # End gables and two pitches, ridge parallel to the platform.
    ends = []
    for z in (-19.7, 19.7):
        ends.append([mesh.verts.new((x, y, z)) for x, y in
                     ((10.1, 6.1), (47.9, 6.1), (47.9, 6.2), (29, 8.4), (10.1, 6.2))])
    a, b = ends
    mesh.faces.new(a[::-1])
    mesh.faces.new(b)
    for i in range(len(a)):
        mesh.faces.new((a[i-1], a[i], b[i], b[i-1]))


def build(out):
    reset_scene()
    root = make_group("Tshiuetin")
    arch = json.loads((BLENDER.parents[2] / "docs/landscape/stations/arch/sept-iles.arch.json").read_text())
    materials = get_station_materials()
    keys = ("asphalt_platform", "stone_ashlar", "safety_tactile", "steel_painted",
            "roof_slate", "iron_dark", "steel_brushed", "glass_ribbed", "window_glow",
            "lamp_glow", "sign_board")
    meshes = [bmesh.new() for _ in keys]
    asphalt, stone, tactile, wall, slate, iron, trim, pane, warm, light, sign = meshes
    uv = sign.loops.layers.uv.new("UVMap")
    p = arch["platforms"][0]
    add_platform_deck(asphalt, stone, tactile, p["leftMin"], p["leftMax"],
                      p["alongMin"], p["alongMax"], ("neg",))
    box(stone, 6.5, 47.2, -2.4, .96, -19.4, 19.4)
    box(wall, 11, 47, .96, 6.15, -19, 19)
    roof(slate)
    for x in (10.1, 47.9):
        box(trim, x-.07, x+.07, 5.91, 6.22, -19.74, 19.74)
        for z in (-18, 18):
            box(trim, x-.07, x+.07, .96, 6.05, z-.07, z+.07)
    # Raised seams and snow guards.
    for side in (-1, 1):
        for z in range(-19, 20):
            beam(trim, (29, 8.41, z), (29+side*18.9, 6.21, z), .045, .07, True)
        x = 29 + side*17
        box(trim, x-.055, x+.055, 6.4, 6.53, -19.6, 19.6)
    for x in (23, 34):
        box(slate, x-1.2, x+1.2, 7.2, 8.7, 9, 11)
        box(trim, x-1.35, x+1.35, 8.7, 8.87, 8.85, 11.15)

    # Both long faces have insulated doors between paired lights.
    for x, side in ((11, -1), (47, 1)):
        for i in range(-75, 76):
            z = i*.25
            box(wall, x-.038, x+.038, 1.02, 6.1, z-.024, z+.024)
        for i in range(-5, 6):
            z = i*3.32
            y = .96 if i in (-4, 0, 4) else 2.04
            mid = x + side*.11
            box(trim, mid-.065, mid+.065, y, 4.02, z-1.28, z+1.28)
            face = x + side*.2
            for dz in (-.6, .6):
                box(warm if i % 3 == 0 else pane, face-.035, face+.035,
                    max(1.36, y+.13), 3.88, z+dz-.55, z+dz+.55)
            box(trim, face-.05, face+.05, 3.31, 3.41, z-1.2, z+1.2)
            if y < 1:
                box(trim, face-.06, face+.06, 1.95, 2.04, z-1.2, z+1.2)
    # Street entrance on the west gable. The steps meet the service loop
    # at along -28, outside its 2 m half-width at -30.3.
    for side in (-1, 1):
        for i in range(1, 144):
            x = 11 + i*.25
            z = side*19
            box(wall, x-.02, x+.02, 1, 6.08, z-.035, z+.035)
        for x in (14, 17.5, 21, 24.5, 28, 31.5, 35, 38.5, 42, 45):
            z = side*19.1
            y = .96 if x in (28, 31.5) else 2.05
            box(trim, x-1.27, x+1.27, y, 4.05, z-.06, z+.06)
            z += side*.09
            for dx in (-.6, .6):
                box(warm if y < 1 else pane, x+dx-.55, x+dx+.55,
                    y+.14, 3.9, z-.035, z+.035)
    box(stone, 24, 35, -1.6, .96, -24, -19.4)
    for i in range(8):
        box(stone, 24, 35, -1.4, .80-i*.16, -24.5-i*.5, -24-i*.5)
    box(slate, 23.7, 35.3, 4.62, 4.87, -24.3, -19)
    for x in (24.3, 34.7):
        box(iron, x-.1, x+.1, .96, 4.64, -23.8, -23.6)
    # Continuous covered walk from the platform to the waiting room.
    box(slate, 4.3, 11.1, 4.96, 5.18, -19.3, 19.3)
    box(trim, 4.27, 4.39, 4.82, 5.2, -19.4, 19.4)
    for z in (-18, -12, -6, 6, 12, 18):
        box(iron, 5.5, 5.7, .96, 5, z-.1, z+.1)
        beam(iron, (5.6, 3.8, z), (7.2, 4.98, z), .14, .14, True)
        box(light, 7.2, 8.9, 4.87, 4.96, z-.12, z+.12)
    for z in (-184, -151, -118, -85, -52, 36):
        add_slatted_bench(iron, 5.12, z, 180)
        box(iron, 5.62, 5.78, .96, 5.24, z+2, z+2.16)
        box(iron, 4.22, 5.8, 5.1, 5.25, z+1.9, z+2.26)
        box(light, 4.29, 5.08, 5, 5.1, z+1.95, z+2.21)
    for z in (-166, -94, -32, 27):
        for dz in (-1.5, 1.5):
            box(iron, 5.13, 5.27, .96, 3.9, z+dz-.06, z+dz+.06)
        box(iron, 5.11, 5.29, 3.8, 3.94, z-1.61, z+1.61)
        add_platform_hanging_sign(sign, uv, iron, 5.2, 3.13, z, 2.78, .72, 3.86)
    paint_bmesh_color(wall, (.85, .33, .095, 1))
    for key, mesh in zip(keys, meshes):
        name = "hall_plinth" if mesh is stone else "bench_and_posts" if mesh is iron else key
        finish_bm_mesh(name, mesh, materials[key], root,
                       **({"uv_mode": "keep"} if mesh is sign else {"uv_scale": 1.0}))
    create_tier2_sockets(root, arch, 4.96)
    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
