"""Québec Central and the St Lawrence crossing. Local +Z follows the railway."""
from pathlib import Path
import sys
import math

import bmesh

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
from station_common import (add_beam_between as beam, add_mansard_roof as hip,
                            add_quad_box as box, export_glb, finish_bm_mesh,
                            make_group, make_pbr_material, reset_scene)
from jackman_me_saint_georges_qc_landmarks import (
    add_cylinder, add_icebreaker_pier, apply_metric_box_uv, add_warren_truss_span,
)

MATERIALS = {
    "pont_graphite": ("#3e474b", .66), "sillery_sandstone": ("#b9aea1", 0),
    "levis_pier": ("#a6a396", 0), "cap_diamant": ("#776d65", 0),
    "vert_de_gris": ("#588c83", .42), "palais_ochre": ("#9a674a", 0),
    "beauce_whitewash": ("#b2b09f", 0), "quay_timber": ("#77553c", 0),
    "recess": ("#263940", .18), "ochre": ("#dab370", .2),
    "laporte_tower": ("#b8bcb6", .32), "laporte_cable": ("#313a42", .68),
}


def pont(m):
    """987 m overall. The 549 m clear span carries a 195 m suspended truss.
    Each tower supports the cantilever at a main pier, with the short
    approach girders outside the anchor arms. No duplicate rail or bed.
    """
    steel, rock, concrete = m["pont_graphite"], m["cap_diamant"], m["levis_pier"]
    left, right = -14.6, 12.2
    # Chord control sections (longitudinal distance, lower and upper heights).
    sections = [(0,-3,26), (97.5,-3,15), (127,-4,17), (186,-8,26),
                (245,-15,52), (274.5,-19,70), (305,-15,52),
                (366,-8,26), (427,-3,10)]
    stations = []
    for (a,lo,hi),(b,l,h) in zip(sections,sections[1:]):
        n = round((b-a)/15)
        for j in range(n):
            t = j/n
            stations.append((a+(b-a)*t,lo+(l-lo)*t,hi+(h-hi)*t))
    stations.append(sections[-1])
    stations = [(-z,l,h) for z,l,h in stations[:0:-1]] + stations
    for i,(z,lo,hi) in enumerate(stations):
        w = 1.8 if abs(z)==274.5 else .64
        for x in (left,right):
            box(steel,x-w/2,x+w/2,lo,hi,z-w/2,z+w/2)
            for y in (lo,hi):
                box(steel,x-.61,x+.61,y-.95,y+.95,z-1.3,z+1.3)
        beam(steel,(left,hi,z),(right,hi,z),.58,.62)
        box(steel,left,right,-2.25,-1.18,z-.46,z+.46)
        if i == 0:
            continue
        a,l,h = stations[i-1]
        for x in (left,right):
            for y,v in ((l,lo),(h,hi)):
                beam(steel,(x,y,a),(x,v,z),1.15,1.22)
            # Double diagonal lattice, subdivided at the high main frames.
            mid = (x,(h+hi+l+lo)/4,(a+z)/2)
            for p in [(x,l,a),(x,lo,z),(x,h,a),(x,hi,z)]:
                beam(steel,p,mid,.46,.49)
            if hi-lo>30:
                for p in [(x,(l+h)/2,a),(x,(lo+hi)/2,z)]:
                    beam(steel,p,mid,.36,.39)
        for x,y in [(left,right),(right,left)]:
            beam(steel,(x,h,a),(y,hi,z),.30,.32)
            beam(steel,(x,l,a),(y,lo,z),.35,.36)
    for s in (-1,1):
        for z,bottom,top,r in [(274.5,-70,-19,7),(427,-64,-3,4),(492,-65,-3,5)]:
            add_icebreaker_pier(rock,s*z,left-1,right+1,top,bottom,half_z=r)
            box(concrete,left-2,right+2,top-1.65,top+.3,s*z-r-1,s*z+r+1)
        a,b=sorted((427*s,493.5*s))
        for x in (left,-7,3,right):
            box(steel,x-.5,x+.5,-4,-.85,a,b)
    for i in range(47):
        z = -493.5+i*21
        box(concrete,left,right,-1.19,-.72,z,z+21)
        # Roadway alongside the railway, separated by a riveted barrier.
        box(m["recess"],3,right-.4,-.71,-.36,z,z+21)
        for x in (2.9,right-.4,left+.4):
            box(steel,x-.09,x+.09,.62,.78,z,z+21)
            for j in range(7):
                box(steel,x-.085,x+.085,-.74,.68,z+j*3,z+j*3+.13)
        for x in (6.5,10.1):
            for j in range(3):
                box(m["ochre"],x-.06,x+.06,-.36,-.34,z+j*7,z+j*7+3)


def pont_pierre_laporte(m):
    """Pont Pierre-Laporte (Autoroute 73) twin-tower suspension bridge (~192 m west of Pont de Québec).
    668 m main span (towers at z = ±334 m), 224 m side spans to anchorages at z = ±558 m.
    Anchored to railhead (y=0); A-73 twin road decks (2474/2475) sit near y = -3.1 m.
    River surface sits ~52 m below railhead; pier bases plunge to y = -70 m.
    """
    tower_mat = m["laporte_tower"]
    cable_mat = m["laporte_cable"]
    truss_mat = m["pont_graphite"]
    rock_mat = m["cap_diamant"]
    conc_mat = m["levis_pier"]

    z_tower = 334.0
    z_anchor = 558.0
    x_plane = 13.2
    x_truss = 12.8
    deck_top = -3.15
    truss_bot = -10.2
    saddle_y = 64.6
    mid_sag_y = 1.8
    anchor_y = -1.5

    def main_cable_y(z):
        az = abs(z)
        if az <= z_tower:
            t = az / z_tower
            return mid_sag_y + (saddle_y - mid_sag_y) * t * t
        t = (az - z_tower) / (z_anchor - z_tower)
        # Concave side-span curve from tower saddle down to shore anchorage.
        return anchor_y + (saddle_y - anchor_y) * (1.0 - t) ** 1.38

    def arched_portal_strut(z_pos, y_spring, y_crown, y_top, half_x):
        segs = 10
        for i in range(segs):
            t0, t1 = i / segs, (i + 1) / segs
            x0 = -half_x + 2.0 * half_x * t0
            x1 = -half_x + 2.0 * half_x * t1
            u0 = 2.0 * t0 - 1.0
            u1 = 2.0 * t1 - 1.0
            arch0 = y_spring + (y_crown - y_spring) * math.sqrt(max(0.0, 1.0 - u0 * u0))
            arch1 = y_spring + (y_crown - y_spring) * math.sqrt(max(0.0, 1.0 - u1 * u1))
            y_lo = min(arch0, arch1)
            box(tower_mat, x0, x1, y_lo, y_top, z_pos - 1.8, z_pos + 1.8)
            # Subtle flange cornice along bottom arch rim
            beam(tower_mat, (x0, arch0, z_pos - 1.95), (x1, arch1, z_pos - 1.95), .42, .42)
            beam(tower_mat, (x0, arch0, z_pos + 1.95), (x1, arch1, z_pos + 1.95), .42, .42)

    # Twin steel portal towers with stone masonry pier pedestals grounded to y = -70 m.
    tiers = [(-42.5, -10.0, 2.25, 2.75), (-10.0, 28.0, 1.95, 2.40), (28.0, 64.0, 1.68, 2.05)]
    for s in (-1, 1):
        tz = s * z_tower
        for side in (-1, 1):
            tx = side * x_plane
            # Stone masonry pier pedestal + concrete cap
            add_icebreaker_pier(rock_mat, tz, tx - 4.0, tx + 4.0, -44.2, -70.0, half_z=5.6)
            box(conc_mat, tx - 3.6, tx + 3.6, -44.5, -42.5, tz - 4.8, tz + 4.8)
            # Tapered box-section steel tower leg with outer flange ribs
            for y0, y1, hx, hz in tiers:
                box(tower_mat, tx - hx, tx + hx, y0, y1, tz - hz, tz + hz)
                # Recessed shadow seam / vertical flange relief on front and back faces
                for fz in (-hz, hz):
                    box(tower_mat, tx - hx * 0.85, tx - hx * 0.55, y0, y1, tz + fz - 0.18, tz + fz + 0.18)
                    box(tower_mat, tx + hx * 0.55, tx + hx * 0.85, y0, y1, tz + fz - 0.18, tz + fz + 0.18)
            # Cable saddle cap
            box(truss_mat, tx - 1.95, tx + 1.95, 64.0, 65.5, tz - 2.6, tz + 2.6)
        # Lower arched portal strut (below deck, matching Pont Pierre-Laporte silhouette)
        arched_portal_strut(tz, -24.5, -13.2, -10.2, x_plane - 1.5)
        # Upper arched portal strut (iconic crown portal)
        arched_portal_strut(tz, 47.0, 58.2, 63.8, x_plane - 1.2)

    # Massive concrete shore anchorages grounded deep into both riverbanks.
    for s in (-1, 1):
        az0, az1 = sorted((s * z_anchor, s * (z_anchor + 24.0)))
        box(conc_mat, -16.5, 16.5, -70.0, 2.2, az0, az1)
        box(rock_mat, -17.2, 17.2, -70.0, -36.0, az0 - 0.6, az1 + 0.6)

    # Twin catenary main cables (swept quad beams for reliable visibility at 200 m).
    z_steps = 60
    cable_zs = [-z_anchor + (2.0 * z_anchor) * i / z_steps for i in range(z_steps + 1)]
    for side in (-1, 1):
        cx = side * x_plane
        for i in range(len(cable_zs) - 1):
            z0, z1 = cable_zs[i], cable_zs[i + 1]
            y0, y1 = main_cable_y(z0), main_cable_y(z1)
            beam(cable_mat, (cx, y0, z0), (cx, y1, z1), .86, .86)

    # Vertical suspender cables dropping from main cables to stiffening truss top chord.
    suspender_zs = []
    # Main span suspenders every 18.5 m
    n_main = 35
    for i in range(1, n_main):
        suspender_zs.append(-z_tower + (2.0 * z_tower) * i / n_main)
    # Side span suspenders every 22.4 m
    n_side = 10
    for s in (-1, 1):
        for i in range(1, n_side):
            suspender_zs.append(s * (z_tower + (z_anchor - z_tower) * i / n_side))
    for sz in suspender_zs:
        cy = main_cable_y(sz)
        if cy <= deck_top + 1.0:
            continue
        for side in (-1, 1):
            cx = side * x_plane
            beam(cable_mat, (cx, cy, sz), (cx, deck_top, sz), .24, .24)

    # Deep dark-slate Warren stiffening truss running continuously under the twin A-73 decks.
    n_bays = 60
    bay_len = (2.0 * z_anchor) / n_bays
    for i in range(n_bays):
        z0 = -z_anchor + i * bay_len
        z1 = z0 + bay_len
        zm = (z0 + z1) * 0.5
        for side in (-1, 1):
            tx = side * x_truss
            # Top & bottom chords
            beam(truss_mat, (tx, deck_top, z0), (tx, deck_top, z1), .68, .68)
            beam(truss_mat, (tx, truss_bot, z0), (tx, truss_bot, z1), .72, .72)
            # Vertical post at bay start
            beam(truss_mat, (tx, truss_bot, z0), (tx, deck_top, z0), .44, .44)
            # Alternating Warren diagonal
            if i % 2 == 0:
                beam(truss_mat, (tx, truss_bot, z0), (tx, deck_top, z1), .48, .48)
            else:
                beam(truss_mat, (tx, deck_top, z0), (tx, truss_bot, z1), .48, .48)
        # Transverse floor beams connecting left and right trusses cleanly under road decks (no z-fighting).
        beam(truss_mat, (-x_truss, deck_top - 1.35, z0), (x_truss, deck_top - 1.35, z0), .62, .68)
        beam(truss_mat, (-x_truss, truss_bot + 0.35, z0), (x_truss, truss_bot + 0.35, z0), .42, .46)
        # Subtle lower lateral cross-bracing
        if i % 2 == 0:
            beam(truss_mat, (-x_truss, truss_bot + 0.35, z0), (x_truss, truss_bot + 0.35, z1), .28, .28)
        else:
            beam(truss_mat, (x_truss, truss_bot + 0.35, z0), (-x_truss, truss_bot + 0.35, z1), .28, .28)
        # Mid-bay transverse floor beam
        beam(truss_mat, (-x_truss, deck_top - 1.35, zm), (x_truss, deck_top - 1.35, zm), .42, .48)
    # Final vertical posts & floor beam at z = +z_anchor
    for side in (-1, 1):
        tx = side * x_truss
        beam(truss_mat, (tx, truss_bot, z_anchor), (tx, deck_top, z_anchor), .44, .44)
    beam(truss_mat, (-x_truss, deck_top - 1.35, z_anchor), (x_truss, deck_top - 1.35, z_anchor), .62, .68)


def river_bridge(m, span, bays):
    metal = m["pont_graphite"]
    for i in range(bays):
        z = -span/2+i*span/bays
        add_warren_truss_span(metal,z,z+span/bays,-7.3,3.1,-1,9.2,8)
        box(metal,-7.3,3.1,-1.7,-.8,z,z+span/bays)
    for i in range(bays+1):
        add_icebreaker_pier(m["sillery_sandstone"],-span/2+i*span/bays,-7.7,3.5,-1.2,-48,half_z=2.6)


def block(m, wall, cx, cz, width, depth, height, floors):
    a,b=cx-width/2,cx+width/2
    c,d=cz-depth/2,cz+depth/2
    box(m["sillery_sandstone"],a-.2,b+.2,-7,1.5,c-.2,d+.2)
    box(m[wall],a,b,1.5,height,c,d)
    hip(m["vert_de_gris"],a-.55,b+.55,c-.55,d+.55,height,height+depth*.4,width*.24,depth*.35)
    for j in range(floors):
        y=2+j*(height-2)/floors
        for k in range(int(width/3.2)):
            x=a+2+k*3.2
            for z in (c,d):
                box(m["recess"],x-.62,x+.62,y,y+1.84,z-.09,z+.09)
                box(m["sillery_sandstone"],x-.78,x+.78,y-.18,y,z-.15,z+.15)
        for z in range(round(c+2),round(d-1),4):
            for x in (a,b):
                box(m["recess"],x-.1,x+.1,y,y+1.84,z-.7,z+.7)


def frontenac(m):
    block(m,"palais_ochre",0,0,96,26,28,7)
    block(m,"palais_ochre",-35,25,24,45,32,8)
    block(m,"palais_ochre",35,25,24,45,32,8)
    block(m,"palais_ochre",0,7,33,29,61,15)
    for x,z,y,r in [(-46,-12,32,4.8),(46,-12,32,4.8),(-16,-7,62,3),(16,-7,62,3),(-46,47,35,5),(46,47,35,5)]:
        add_cylinder(m["palais_ochre"],x,-5,z,r,r,y+5,segs=16)
        add_cylinder(m["vert_de_gris"],x,y,z,r+.65,.14,14,segs=16)
        for i in range(2,y-1,4):
            add_cylinder(m["sillery_sandstone"],x,i,z,r+.1,r+.1,.25,segs=16)


def silos(m):
    for i in range(15):
        for j in range(3):
            add_cylinder(m["levis_pier"],(i-7)*7,-6,(j-1)*7,3.48,3.48,41,segs=16)
    box(m["levis_pier"],-53,53,35,38,-11,11)
    box(m["beauce_whitewash"],-52,52,38,43,-3,3)
    box(m["levis_pier"],-60,-43,-5,55,-12,12)
    for x in range(-58,-45,3):
        box(m["recess"],x,x+1,43,49,12,12.2)
    for x in range(-60,55,4):
        box(m["quay_timber"],x,x+1.8,-9,2,13,16)


def depot(m):
    block(m,"sillery_sandstone",0,0,38,12,8.2,2)
    block(m,"beauce_whitewash",0,-5,9,5,11.2,2)
    box(m["vert_de_gris"],-20,20,4.3,4.63,-10,-5)
    for x in range(-18,19,4):
        box(m["quay_timber"],x-.15,x+.15,-1,4.3,-9.4,-9.1)
        beam(m["quay_timber"],(x,3,-9.3),(x,4.3,-7),.16,.16)


def chateau(m):
    block(m,"palais_ochre",0,0,27,15,12,3)
    for x in (-12,12):
        add_cylinder(m["sillery_sandstone"],x,-4,-7,2.7,2.7,18,segs=8)
        add_cylinder(m["vert_de_gris"],x,14,-7,3,.1,7,segs=8)


def main(folder):
    for name,draw in [
        ("pont-de-quebec",pont), ("pont-pierre-laporte",pont_pierre_laporte),
        ("beauce-chaudiere",lambda m: river_bridge(m,157,3)),
        ("levis-chaudiere",lambda m: river_bridge(m,233,4)),
        ("saint-charles",lambda m: river_bridge(m,148,3)),
        ("vallee-jonction",depot), ("chateau-beauce",chateau),
        ("chateau-frontenac",frontenac), ("bassin-louise-silos",silos),
    ]:
        reset_scene()
        root = make_group(name)
        meshes = {key:bmesh.new() for key in MATERIALS}
        draw(meshes)
        for key,bm in meshes.items():
            if not bm.verts:
                bm.free()
                continue
            color,metal = MATERIALS[key]
            mat = make_pbr_material(key,color,roughness=.62 if metal else .83,metallic=metal)
            apply_metric_box_uv(bm,.25)
            finish_bm_mesh(key,bm,mat,root,uv_mode="keep")
        export_glb(str(folder / (name+".raw.glb")),merge_by_material=False)


if __name__ == "__main__":
    main(Path(sys.argv[sys.argv.index("--")+1]))
