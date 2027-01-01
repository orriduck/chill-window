"""Pointe-au-Pic. Track-local dimensions from OSM 300631156 and Phil Richards' platform views."""
import json
import math
import random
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


def shore_stones(mesh):
    """Broken stone revetment along the mapped banks. Leave the pier landing clear."""
    rng = random.Random(300631156)
    bank = [(-138,-33.8),(-54,-36.9),(-25.2,-63.1),(.4,-64.8),(3,-79.2),
            (17,-80.7),(25,-64.6),(107.9,-67.9)]
    for (a,l),(b,r) in zip(bank,bank[1:]):
        n = math.ceil(math.hypot(b-a,r-l)/1.32)
        for i in range(n):
            t = (i+rng.random()*.45)/n
            z = a + (b-a)*t
            if 9 < z < 16:
                continue
            x = l + (r-l)*t + rng.uniform(-.52,.25)
            h = rng.uniform(-.48,.08)
            rx, rz = rng.uniform(.7,1.36), rng.uniform(.6,1.28)
            rings = []
            for y,scale in ((-2.0,1.28),(h-.38,1),(h,.55)):
                ring = []
                for k in range(5):
                    theta = k*math.tau/5 + rng.uniform(-.34,.34)
                    ring.append(mesh.verts.new((x + rx*scale*math.cos(theta), y+rng.uniform(-.14,.14),
                                               z + rz*scale*math.sin(theta))))
                rings.append(ring)
            for lo,hi in zip(rings,rings[1:]):
                for j in range(5):
                    mesh.faces.new((lo[j-1],hi[j-1],hi[j],lo[j]))
            mesh.faces.new(rings[-1][::-1])


def build(out):
    reset_scene()
    root = make_group("PointeAuPic")
    arch = json.loads((BLENDER.parents[2] / "docs/landscape/stations/arch/la-malbaie.arch.json").read_text())
    materials = get_station_materials()
    materials["pointe_cedar"] = make_pbr_material("pointe_cedar", "#d6a16b")
    materials["pointe_timber"] = make_pbr_material("pointe_timber", "#613724")
    keys = ["asphalt_platform","stone_ashlar","safety_tactile","pointe_cedar","pointe_timber",
            "roof_slate","iron_dark","window_glow","lamp_glow","sign_board","glass_ribbed"]
    meshes = [bmesh.new() for _ in keys]
    asphalt, stone, tactile, wall, wood, slate, iron, glass, lamp, sign, pane = meshes
    shore_stones(slate)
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
    # Tongue-and-groove end walls, double baggage doors and paired sash windows.
    for facing in (-1, 1):
        def panel(mesh, centre, half, bottom, top, depth):
            z = facing * (13.50 + depth)
            box(mesh, centre-half, centre+half, bottom, top, z-.025, z+.025)
        for i in range(23):
            y = .34 + i*.165
            panel(wall,-19.75,6.67,y,y+.156,.04)
            panel(wood,-19.75,6.67,y,y+.011,.066)
        for x in (-26.32,-13.18):
            panel(wood,x,.12,.32,4.21,.095)
        for x in (-24.15,-22.56,-19.75,-16.94,-15.35):
            door = x == -19.75
            base = .335 if door else 1.22
            w = 1.04 if door else .68
            panel(wood,x,w,base,3.41,.11)
            for side in (-1,1):
                col = x+side*(w-.14)*.52
                for row in range(2):
                    panel(glass if not door else pane,col,(w-.20)*.49,1.39+row*.93,2.26+row*.93,.15)
                if door:
                    panel(wall,col,.35,.48,1.14,.16)
                    panel(iron,x+side*.12,.028,1.12,1.45,.22)
            panel(wood,x,w+.10,3.39,3.53,.18)
            if not door:
                panel(wall,x,w+.08,1.15,1.27,.20)
            panel(wood,x,w+.075,3.32,3.40,.24)
        panel(wood,-19.75,6.65,3.87,4.20,.095)
        panel(wood,-19.75,6.65,.325,.42,.08)
        for x in (-21.15,-18.35):
            panel(iron,x,.15,2.73,3.16,.22)
            panel(lamp,x,.11,2.81,3.09,.27)
        for x in (-25.2,-14.35):
            z=facing*15.20
            box(wood,x-.13,x+.13,.30,4.14,z-.13,z+.13)
            box(stone,x-.24,x+.24,.31,.67,z-.24,z+.24)
            for side in (-1,1):
                beam(wood,(x,2.98,z),(x+side,4.04,z),.13,.13,True)
        z = facing * 15.20
        box(wood,-27,-10.5,3.91,4.18,z-.12,z+.12)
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

    # The mapped Rue du Quai crossing stands south of the train, clear of the platform ramp.
    # Recessed rubber crossing panels leave a flangeway beside each running rail.
    def paving(mesh, x0, x1, z0, z1, h0, h1, across=False):
        corners = [(x0,h0,z0),(x0,h0 if across else h1,z1),
                   (x1,h1,z1),(x1,h1 if across else h0,z0)]
        top = [mesh.verts.new(q) for q in corners]
        low = [mesh.verts.new((x,-.67,z)) for x,y,z in corners]
        mesh.faces.new(top)
        for i in range(4):
            mesh.faces.new((top[i-1],low[i-1],low[i],top[i]))
    for x0,x1 in ((-6.1,-5.04),(-4.78,-3.62),(-3.36,-.84),(-.58,.58),(.84,1.95)):
        box(asphalt,x0,x1,-.19,-.032,-143.55,-134.85)
    for x0,x1,h0,h1 in ((-18.8,-6.1,-.34,-.032),(1.95,16.6,-.032,-.34)):
        paving(asphalt,x0,x1,-143.55,-134.85,h0,h1,True)
    # Approach from the low end of the passenger ramp, porch and waterfront walk.
    paving(stone,2.30,4.58,-134.90,-111.38,-.042,.084)
    paving(stone,-11.35,-8.92,-134.90,-16.39,-.094,.319)
    paving(stone,-29,-26.5,16.39,21.6,.319,-.24)
    paving(stone,-33.8,-28.98,19.2,21.6,-.31,-.24,True)
    # A walk to each curb and a timber landing beside the end of the pier path.
    paving(stone,-46.9,-33.8,19.2,21.6,-.34,-.31,True)
    paving(stone,-63.5,-53.3,16.3,18.4,-.31,-.34,True)
    for i in range(20):
        x = -68.5 + i*.27
        box(wood,x,x+.255,-.57,-.28,14.3,18.5)
    for z in (14.5,18.3):
        for x in (-68.3,-66,-63.5):
            box(wood,x-.066,x+.066,-.5,.64,z-.066,z+.066)
        beam(wood,(-68.4,.65,z),(-63.4,.65,z),.11,.10,True)
    for x in (-8, 6.4):
        box(wood,x-.07,x+.07,-.5,3.02,-133.87,-133.73)
        for side in (-1,1):
            beam(wall,(x-.76,2.45+side*.59,-133.68),(x+.76,2.45-side*.59,-133.68),.17,.07,True)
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
