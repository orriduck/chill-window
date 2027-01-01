"""Proposed passenger hall on the town side of the Cartier ore line."""
import json
from pathlib import Path
import sys

import bmesh
import bpy

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_beam_between as beam, add_mondaine_clock, add_platform_deck,
                            add_platform_hanging_sign, add_quad_box as box, add_slatted_bench,
                            export_glb, finish_bm_mesh, get_station_materials, make_group, reset_scene)
from station_tier2 import create_tier2_sockets


def build(out):
    reset_scene()
    root = make_group("PortCartier")
    spec = BLENDER.parents[2] / "docs/landscape/stations/arch/port-cartier.arch.json"
    arch = json.loads(spec.read_text())
    materials = get_station_materials()
    keys = ["asphalt_platform", "concrete_arch", "safety_tactile", "steel_painted", "steel_brushed",
            "iron_dark", "swiss_red", "window_glow", "glass_ribbed", "lamp_glow", "sign_board", "clock_face"]
    meshes = [bmesh.new() for _ in keys]
    asphalt, base, tactile, benches, zinc, iron, red, warm, glass, lamp, sign, clock = meshes
    sign_uv, clock_uv = [m.loops.layers.uv.new("UVMap") for m in (sign, clock)]
    p = arch["platforms"][0]
    add_platform_deck(asphalt, base, tactile, p["leftMin"], p["leftMax"],
                      p["alongMin"], p["alongMax"], ("neg", "pos"))
    # Boulevard frontage. The footpath finishes at the near edge of service way 1523586528.
    box(base, -34, -11.5, -2.4, .28, -29, 24)
    box(base, -76.7, -34, -1.6, .08, -1.8, 1.8)
    box(base, -35, -34, -.3, .18, -2, 2)
    box(base, -31, -17, .28, 5.8, -20, 20)
    for x, side in ((-31, -1), (-17, 1)):
        # Ribbed steel bays with recessed paired panes and projecting drip edges.
        for i in range(-78, 79):
            z = i * .25
            box(zinc, x-.04, x+.04, .42, 5.65, z-.025, z+.025)
        for i in range(-4, 5):
            z = 4.4*i
            lo = .29 if i == 0 else 1.32
            face = x + side*.12
            box(iron, face-.07, face+.07, lo, 4.55, z-1.68, z+1.68)
            for j in (-1, 1):
                mid = z+j*.8
                a = face+side*.095
                box(warm if i % 3 else glass, a-.03, a+.03, lo+.09, 3.77, mid-.73, mid+.73)
                box(glass, a-.03, a+.03, 3.87, 4.44, mid-.73, mid+.73)
            box(red, x-.4, x+.4, 4.58, 4.69, z-1.82, z+1.82)
        box(red, x-.18, x+.18, 5.15, 5.61, -20.18, 20.18)
        beam(zinc, (x+side, 5.72, 0), (-24, 8.2, 0), 42, .23, True)
        for z in range(-21, 22, 2):
            beam(iron, (x+side, 5.86, z), (-24, 8.34, z), .07, .08, True)
    for side in (-1, 1):
        z = side*20
        # Stepped gable infill under the pitch and a band of clerestory windows.
        for i in range(-13, 14):
            x = -24 + i*.5
            box(base, x-.25, x+.25, 5.8, 8.16-abs(i)*.155, z-.12, z+.12)
        for x in range(-30, -17, 2):
            box(iron, x-.95, x+.95, 1.3, 4.5, z-.17, z+.17)
            a = z+side*.21
            box(warm, x-.83, x+.83, 1.45, 4.35, a-.05, a+.05)
        box(red, -31.18, -16.82, 5.15, 5.61, z-.18, z+.18)
    box(zinc, -33.9, -31, 4.74, 4.93, -3.3, 3.3)
    for z in (-3, 3):
        box(iron, -33.65, -33.47, .28, 4.8, z-.1, z+.1)

    # Enclosed transfer above track 2. Both stair runs reach the same 6.76 m landing.
    for x, bottom in ((-13.9, .28), (-4.4, .96)):
        for i in range(36):
            z = -9.2 - i*.3
            top = bottom + (6.76-bottom)*(i+1)/36
            box(base, x-1.14, x+1.14, bottom-.02, top, z-.3, z)
        for edge in (x-1.1, x+1.1):
            beam(iron, (edge, bottom+1.12, -9.2), (edge, 7.88, -20), .085, .085, True)
            for i in range(0, 36, 4):
                z = -9.35 - i*.3
                y = bottom+(6.76-bottom)*(i+1)/36
                box(iron, edge-.035, edge+.035, y, y+1.12, z-.04, z+.04)
            box(iron, edge-.09, edge+.09, bottom, 6.65, -22.9, -22.72)
    box(base, -15.15, -3.15, 6.35, 6.76, -23, -20)
    box(zinc, -15.38, -2.92, 9.32, 9.55, -23.2, -19.8)
    for z in (-22.93, -20.07):
        a, b = (-15.15, -3.15) if z < -21 else (-12.74, -5.56)
        box(glass, a, b, 6.76, 9.32, z-.06, z+.06)
        box(red, a, b, 7.41, 7.63, z-.09, z+.09)
        for i in range(7):
            x = a + (b-a)*i/6
            box(iron, x-.05, x+.05, 6.76, 9.32, z-.1, z+.1)
    for x in (-15.1, -3.2):
        box(glass, x-.05, x+.05, 6.76, 9.32, -23, -20)

    # Two sheltered waiting areas leave the footbridge and its stairs open.
    for a, b in ((-106, -26), (-6, 34)):
        box(zinc, -6.78, -1.96, 5.02, 5.18, a, b)
        for x in (-6.77, -1.97):
            box(red, x-.06, x+.06, 4.87, 5.2, a, b)
        for z in range(a+4, b, 8):
            box(iron, -4.51, -4.25, .96, 5.05, z-.13, z+.13)
            for x in (-6.48, -2.28):
                beam(iron, (-4.38, 3.96, z), (x, 5, z), .12, .15, True)
                box(lamp, x-.06, x+.06, 4.92, 5.03, z+1, z+3)
    for z in (-97, -65, -41, 2, 18, 26):
        add_slatted_bench(benches, -4.38, z)
    for z in (-88, -56, -32, .6, 16, 30):
        add_platform_hanging_sign(sign, sign_uv, iron, -3.44, 3.82, z, 3.5, .79, 5.05)
    add_mondaine_clock(clock, clock_uv, iron, -4.36, 3.88, 9, rod_top_y=5.05)
    for key, mesh in zip(keys, meshes):
        label = {"steel_painted": "benches", "concrete_arch": "hall_plinth"}.get(key, key)
        finish_bm_mesh("PortCartier_" + label, mesh, materials[key], root,
                       uv_mode="keep" if mesh in (sign, clock) else "cubic", uv_scale=1)
    create_tier2_sockets(root, arch, canopy_eave_h=5.02)
    for i, z in enumerate((-56, -3, 12, 28)):
        bpy.data.objects[f"socket_traveler_{i}"].location = (-3.08, -z, .96)
    bpy.data.objects["socket_canopy_light_0"].location = (-3.68, 38, 4.65)
    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--")+1])
