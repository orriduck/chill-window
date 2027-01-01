"""Proposed Tadoussac bay pavilion. +X inland, +Z east along Rue des Pionniers."""
import json
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_beam_between as beam, add_platform_deck, add_platform_hanging_sign,
                            add_quad_box as box, add_slatted_bench, export_glb, finish_bm_mesh,
                            get_station_materials, make_group, make_pbr_material, reset_scene)
from station_tier2 import create_tier2_sockets


def gable(slate, trim, x, z0, z1, half, eave, peak):
    for side in (-1, 1):
        edge = x + side * half
        beam(slate, (x, peak, (z0+z1)/2), (edge, eave, (z0+z1)/2), z1-z0, .17, True)
        box(trim, edge-.09, edge+.09, eave-.26, eave, z0, z1)
        for z in (z0, z1):
            beam(trim, (x, peak, z), (edge, eave, z), .15, .26, True)
    box(slate, x-.12, x+.12, peak-.06, peak+.13, z0-.13, z1+.13)


def footbridge(wood, iron, stone):
    # Two flights with intermediate landings. The lowest beam over track 1 is at 6.35 m.
    box(wood, -5.4, 8.4, 6.35, 6.66, -22, -19)
    for z in (-21.94, -19.06):
        lo, hi = (-3, 6) if z < -20 else (-5, 8)
        for x in range(lo, hi+1):
            box(iron, x-.035, x+.035, 6.66, 7.8, z-.035, z+.035)
        for y in (7.15, 7.82):
            box(iron, lo, hi, y-.04, y+.04, z-.04, z+.04)
    for x in (-4.38, 7.38):
        for z in (-21.85, -19.15):
            for dx in (-.84, .84):
                box(wood, x+dx-.1, x+dx+.1, .96, 6.36, z-.11, z+.11)
        for j in range(2):
            z0 = -32.8 + j*5.4
            y0 = .96 + j*2.85
            for k in range(15):
                z = z0 + .27*k
                box(wood, x-.96, x+.96, y0+k*.19-.05, y0+(k+1)*.19, z, z+.27)
            box(wood, x-.96, x+.96, y0+2.62, y0+2.85, z0+4.05, z0+5.4)
            for side in (-1, 1):
                a = x + side*.9
                beam(wood, (a,y0,z0), (a,y0+2.7,z0+4.05), .14, .26, True)
                beam(iron, (a,y0+1.14,z0), (a,y0+3.99,z0+4.05), .07, .07, True)
                box(iron,a-.04,a+.04,y0+3.95,y0+4.03,z0+4.05,z0+5.4)
                for k in (0, 5, 10, 15):
                    z = z0+.27*k
                    box(iron,a-.035,a+.035,y0+.19*k,y0+.19*k+1.15,z-.035,z+.035)
                if not j:
                    box(wood,a-.09,a+.09,.96,3.61,z0+4.6,z0+4.8)
    box(stone, 6, 9, -1.2, .96, -35.8, -16)
    box(stone, 9, 23, -1.2, .96, -35.8, -33)
    box(stone, 20, 23, -1.2, .96, -33, -16)


def build(out):
    reset_scene()
    root = make_group("Tadoussac")
    arch = json.loads((BLENDER.parents[2] / "docs/landscape/stations/arch/tadoussac.arch.json").read_text())
    mats = get_station_materials()
    mats["cedar_warm"] = make_pbr_material("cedar_warm", "#c38755")
    mats["timber_dark"] = make_pbr_material("timber_dark", "#52311f")
    keys = ["asphalt_platform","stone_ashlar","safety_tactile","cedar_warm","timber_dark",
            "roof_slate","iron_dark","window_glow","lamp_glow","sign_board","limestone_warm"]
    meshes = [bmesh.new() for key in keys]
    asphalt, stone, tactile, cedar, wood, slate, iron, glass, lamp, sign, trim = meshes
    uv = sign.loops.layers.uv.new("UVMap")
    p = arch["platforms"][0]
    add_platform_deck(asphalt,stone,tactile,p["leftMin"],p["leftMax"],p["alongMin"],p["alongMax"],("neg","pos"))
    footbridge(wood, iron, stone)

    # Low granite base, two-sided veranda and broad street steps aligned to the curb.
    box(stone, 5.5, 24, -2.4, .96, -16, 16)
    for i in range(8):
        box(stone,24+i*.34,24+(i+1)*.34,-1.1,.96-(i+1)*.16,-2,2)
    box(stone,26.72,44.2,-1.1,-.32,-1.65,1.65)
    box(cedar,10,20,.96,5.1,-13,13)
    gable(slate,trim,15,-14,14,6.2,5.1,9.06)
    for side in (-1,1):
        x = 15 + side*5
        # Projecting lap siding, corner boards and trim around divided lights.
        for i in range(22):
            y = 1+i*.18
            box(cedar,x-.035,x+.035,y,y+.035,-13,13)
        for j in range(-4,5):
            z = 2.84*j
            sill = .96 if j == 0 else 1.82
            def face(mesh, depth, z0, z1, y0, y1):
                u = x + side*depth
                box(mesh,u-.035,u+.035,y0,y1,z0,z1)
            face(wood,.085,z-.98,z+.98,sill,3.96)
            for k in (-1,1):
                c = z+k*.43
                face(glass,.17,c-.385,c+.385,max(sill+.07,1.55),3.80)
                face(trim,.22,c-.02,c+.02,max(sill+.07,1.55),3.80)
                face(trim,.23,c-.4,c+.4,2.91,2.96)
            face(trim,.19,z-1.04,z+1.04,3.9,4.03)
            if j:
                face(trim,.19,z-1.04,z+1.04,sill-.06,sill+.05)
        for z in (-12.92,12.92):
            box(trim,x-.09,x+.09,.96,5.11,z-.09,z+.09)
        # Sheltered veranda with diagonal knee braces.
        post = 15+side*8.3
        beam(slate,(x,4.85,0),(post+side*.42,4.22,0),29,.13,True)
        box(wood,post-.13,post+.13,3.96,4.23,-14.45,14.45)
        for z in range(-14,15,4):
            box(wood,post-.11,post+.11,.96,4,z-.11,z+.11)
            for s in (-1,1):
                if abs(z+s)<14:
                    beam(wood,(post,3.12,z),(post,4,z+s*.84),.12,.14,True)
            box(lamp,post-.16,post+.16,3.46,3.62,z-.16,z+.16)
        end = 13*side
        for j in range(23):
            half = min(5,(9.06-5.1-j*.17)*6.2/3.96)
            box(cedar,15-half,15+half,5.1+j*.17,5.27+j*.17,end-.04,end+.04)
        for j in range(22):
            y = 1 + j*.18
            box(cedar,10,20,y,y+.034,end-.056,end+.056)
        for c in (12,15,18):
            box(trim,c-.86,c+.86,1.75,3.94,end-.1,end+.1)
            box(wood,c-.81,c+.81,1.79,3.9,end-.12,end+.12)
            box(glass,c-.73,c+.73,1.87,3.81,end-.13,end+.13)
            box(trim,c-.91,c+.91,1.69,1.8,end-.22,end+.22)
            box(trim,c-.75,c+.75,2.93,2.98,end-.16,end+.16)
            box(trim,c-.035,c+.035,1.86,3.82,end-.17,end+.17)
        for i in range(6):
            y=5.55+i*.18
            box(wood,14.1,15.9,y,y+.12,end-.13,end+.13)
    box(stone,16.5,17.4,-1.4,9.1,7.5,8.55)
    box(slate,16.35,17.55,9.1,9.35,7.38,8.67)

    gable(slate,trim,-4.38,-17.8,27,2.45,4.38,5.34)
    for z in range(-17,27,6):
        box(wood,-4.49,-4.27,.96,5.3,z-.11,z+.11)
        for x in (-6.55,-2.21):
            beam(wood,(-4.38,3.65,z),(x,4.44,z),.14,.16,True)
            box(lamp,x-.14,x+.14,4.12,4.27,z-.18,z+.18)
    benches = bmesh.new()
    for z in (-126,-96,-68,-44,-9,9,21,44):
        add_slatted_bench(benches,-4.38,z,0)
    for z in (-110,-56,-2,36):
        for dz in (-1.51,1.51):
            box(iron,-4.45,-4.31,.96,3.94,z+dz-.05,z+dz+.05)
        box(iron,-4.46,-4.30,3.87,3.99,z-1.62,z+1.62)
        add_platform_hanging_sign(sign,uv,iron,-4.38,3.27,z,2.78,.72,3.9)
    finish_bm_mesh("island_benches", benches, mats["iron_dark"], root, uv_scale=1.0)
    for key, mesh in zip(keys,meshes):
        finish_bm_mesh(key,mesh,mats[key],root,**({"uv_mode":"keep"} if mesh is sign else {"uv_scale":1.0}))
    create_tier2_sockets(root,arch,4.38)
    export_glb(out,merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--")+1])
