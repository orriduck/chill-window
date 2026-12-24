"""Every player train: the power car and the coach, from one section function.

The roofline and the paint lines run through the whole train. The cabs are in cabs_regional.py and cabs_flagship.py.
"""

import math
import os
import sys

import bmesh
import bpy

from foundry_common import (
    add_box,
    add_cylinder,
    add_loft,
    add_rounded_frame,
    add_rounded_pane,
    add_tube,
    add_wall_with_openings,
    export_glb,
    finalize_bmesh,
    get_foundry_materials,
    make_group,
    make_pbr_material,
    make_socket,
    reset_scene,
)
from build_fleet import TGV_ENTRY, TGV_LOWER, TGV_STEP, TGV_UPPER, cabin_kit, tgv_underbody
from cabin_ends import end_wall
from cabs_flagship import (
    AVELIA_BELT,
    AVELIA_BLUE,
    AVELIA_SILL,
    CR220J_BAND,
    CR220J_BLUE,
    CR220J_LINE,
    CR220J_SILL,
    FLAGSHIP_CABS,
    GIRUNO_BAND,
    GIRUNO_RED,
    GIRUNO_SILL,
    pixels,
    sbb_sign,
)
from cabs_regional import (
    ACELA_SILL,
    BF_BAND,
    BF_STRIPES,
    E5_BELT,
    LYRIA_STRIPE,
    cab_acela,
    cab_cr400bf,
    cab_e5,
    cab_lyria,
)
from train_body import (
    BAYS,
    CABS,
    HALF_W,
    PAIRS,
    REAR,
    TIP,
    Body,
    bellows,
    feathers,
    flat_side,
    lettering,
    paint,
    smooth,
    straight,
)

DUPLEX = ("lyria", "inoui")
CAB_BUILDERS = {"cr400bf": cab_cr400bf, "e5": cab_e5, "acela": cab_acela, "lyria": cab_lyria, **FLAGSHIP_CABS}


def power(model, root, mats):
    parts = {"hull": make_group("chassis", parent=root), "roof": make_group("roof", parent=root), "panto": make_group("pantograph", parent=root)}
    make_group("bogies", parent=root)
    make_group("floor_chassis", parent=root)
    mats["driver_glass"] = make_pbr_material("driver_glass", "#222b34", roughness=0.16, metallic=0.25, coat_weight=0.5)
    mats["cab_night_glass"] = make_pbr_material("cab_night_glass", "#10151b", roughness=0.14, metallic=0.1)
    # Lit at the front only, and at the rear only. `headlamp_lens` turns red at the rear.
    mats["headlamp_white"] = make_pbr_material("headlamp_white", "#f6f9ff", roughness=0.1, metallic=0.1)
    mats["taillamp_red"] = make_pbr_material("taillamp_red", "#c22026", roughness=0.14, metallic=0.1)
    parts["walls"] = [(side, make_group("wall_left" if side > 0 else "wall_right", parent=root)) for side in (1, -1)]
    CAB_BUILDERS[model](root, parts, mats)
    bellows(Body(model), make_group("rear_collar", parent=parts["hull"]), mats, TIP - REAR)


# ---------------------------------------------------------------- Coaches


def coach_spec(model, mats):
    """Window rows, doors and the paint from the bottom up as (upper edge, material)."""
    white, dark, accent, body = mats["ext_swiss_white"], mats["ext_slate_dark"], mats["ext_swiss_red"], mats["ext_slate"]
    steel, rubber = mats["ext_dark_steel"], mats["ext_rubber"]
    if model == "cr400bf":
        (a0, a1), (b0, b1) = BF_STRIPES
        return dict(rows=[(2.28, 0.76, [(z, 1.52) for z in BAYS])], radius=0.13, gasket=rubber, door=(0.42, 0.70),
                    paint=[(b0, body), (b1, accent), (a0, body), (a1, accent), (BF_BAND[0], body), (BF_BAND[1], dark), (9, body)])
    if model == "e5":
        return dict(rows=[(2.32, 0.66, [(z, 0.62) for z in PAIRS])], radius=0.16, gasket=mats["ext_ivory"], door=(0.32, 0.60),
                    paint=[(E5_BELT[0], white), (E5_BELT[1], accent), (9, body)])
    if model == "acela":
        return dict(rows=[(2.32, 0.76, [(z, 0.90) for z in PAIRS[1:]])], radius=0.08, gasket=rubber, door=(0.34, 0.80),
                    paint=[(ACELA_SILL, dark), (ACELA_SILL + 0.045, paint("#d3202c", "liv_red")), (9, body)])
    if model == "lyria":
        return dict(rows=[(1.37, 0.60, [(z, 1.34) for z in BAYS if abs(z) < 6]), (3.32, 0.70, [(z, 0.94) for z in PAIRS])],
                    radius=0.10, gasket=rubber, door=(0.28, 0.80), leaf=accent,
                    paint=[(0.84, steel), (LYRIA_STRIPE[0], dark), (LYRIA_STRIPE[1], accent), (9, body)])
    if model == "giruno":
        return dict(rows=[(2.34, 0.92, [(z, 1.62) for z in BAYS])], radius=0.06, gasket=rubber, door=(0.42, 1.10), leaf=accent, truck=9.42,
                    paint=[(GIRUNO_SILL, steel), (GIRUNO_BAND[0], body), (GIRUNO_BAND[1], dark), (GIRUNO_RED[0], body), (GIRUNO_RED[1], accent), (9, dark)])
    if model == "avelia":
        return dict(rows=[(2.34, 0.84, [(z, 1.83) for z in BAYS])], radius=0.10, gasket=rubber, door=(0.36, 0.76), leaf=body, truck=9.42, cover="ext_swiss_red",
                    paint=[(AVELIA_SILL, paint("#c8242f", "liv_red")), (AVELIA_BELT[0], steel), (AVELIA_BELT[1], paint("#123a63", "liv_navy")), (AVELIA_BLUE, body), (9, accent)])
    if model == "inoui":
        return dict(rows=[(TGV_LOWER + 1.07, 0.64, [(z, 1.24) for z in BAYS if abs(z) < 6]), (TGV_UPPER + 1.07, 0.73, [(z, 1.32) for z in BAYS])],
                    radius=0.12, gasket=rubber, door=(0.28, 0.80), leaf=accent, cover="ext_slate",
                    paint=[(0.80, paint("#5b616a", "liv_skirt", 0.3, 0.1)), (9, body)], facet=(-7.0, 0.80, 4.5, 3.96, body, paint("#d3d6da", "liv_facet")))
    return dict(rows=[(2.34, 0.91, [(z, 1.48) for z in BAYS])], radius=0.10, gasket=rubber, door=(0.42, 0.64),
                paint=[(CR220J_SILL, paint("#767d86", "liv_belly", 0.3, 0.1)), (CR220J_LINE[0], body), (CR220J_LINE[1], accent), (CR220J_BAND[0], body),
                       (CR220J_BAND[1], dark), (CR220J_BLUE[0], body), (CR220J_BLUE[1], accent), (9, paint("#4b525c", "liv_mask", 0.28, 0.15))])


def paint_and_bend(body, group, layers, door=None, reveal=None, facet=None):
    """Cut the flat panels at every paint edge, colour them, then curve them to the section of the body."""
    for obj in [o for o in group.children_recursive if o.type == "MESH"]:
        coat = obj.data.materials[0].name if obj.data.materials else ""
        painted = coat.startswith("ext_slate") and not obj.name.startswith(("pane_", "keep"))
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bottom, top = min(v.co.z for v in bm.verts), max(v.co.z for v in bm.verts)
        bends = {0.45 + 0.21 * i for i in range(20)} | {edge for edge, _ in layers[:-1]}
        for edge in sorted(bends):
            if bottom + 0.02 < edge < top - 0.02 and any(v.co.x > 1.40 for v in bm.verts):
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, edge), plane_no=(0, 0, 1), dist=1e-5)
        if painted:
            slots = [m for _, m in layers]
            if facet:
                z0, y0, z1, y1, plain, tint = facet
                slots.append(tint)
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, -z0, y0), plane_no=(0, y1 - y0, z1 - z0), dist=1e-5)
            is_door = door and obj.parent.name.startswith("vest_door_leaf")
            obj.data.materials.clear()
            for material in ([door] if is_door else slots + ([reveal] if reveal else [])):
                obj.data.materials.append(material)
            bm.normal_update()
            low, high = min(v.co.z for v in bm.verts), max(v.co.z for v in bm.verts)
            for face in bm.faces:
                at = face.calc_center_median()
                inside = reveal and abs(face.normal.x) < 0.5 and at.x < 1.51 and abs(at.y) < 8.95 and low + 0.01 < at.z < high - 0.01
                layer = next(i for i, (edge, _) in enumerate(layers) if at.z <= edge)
                if facet and slots[layer] == plain and at.z < y0 + (-at.y - z0) * (y1 - y0) / (z1 - z0):
                    layer = len(slots) - 1
                face.material_index = 0 if is_door else len(slots) if inside else layer
        for v in bm.verts:
            if v.co.x > 1.40:
                v.co.x += max(-0.10, body.half_width(v.co.z) - HALF_W + 0.004)
        bm.to_mesh(obj.data)
        bm.free()
        if painted:
            split_by_material(obj)


def split_by_material(obj):
    """One mesh per paint, so the exporter can join each paint across the car."""
    used = {p.material_index for p in obj.data.polygons}
    if len(used) < 2:
        only = obj.data.materials[used.pop()] if used else None
        if only:
            obj.data.materials.clear()
            obj.data.materials.append(only)
            for p in obj.data.polygons:
                p.material_index = 0
        return
    for index in sorted(used):
        part = obj.copy()
        part.data = obj.data.copy()
        bpy.context.collection.objects.link(part)
        bm = bmesh.new()
        bm.from_mesh(part.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != index], context="FACES")
        for f in bm.faces:
            f.material_index = 0
        bm.to_mesh(part.data)
        bm.free()
        material = obj.data.materials[index]
        part.data.materials.clear()
        part.data.materials.append(material)
    bpy.data.objects.remove(obj, do_unlink=True)


def corner_fill(w, h, r, y, z, x0, x1, material, parent):
    """Round the corners of a square opening through the thickness of the wall."""
    for sz in (-1, 1):
        for sy in (-1, 1):
            arc = [(r - r * math.sin(a), r - r * math.cos(a)) for a in (i * math.pi / 10 for i in range(6))]
            points = [(-0.004, -0.004)] + arc
            rings = [[(x, y + sy * (h / 2 - q), z + sz * (w / 2 - p)) for p, q in points] for x in (x0, x1)]
            add_loft("corner", rings if sz * sy > 0 else [ring[::-1] for ring in rings], material=material, parent=parent, smooth=False)


def flank(model, root, mats, spec, layout, rows, lined=True):
    """One side of a coach. The Giruno shells keep their own lining (`lined=False`)."""
    body = Body(model)
    duplex = model in DUPLEX
    if "cab_night_glass" not in mats:
        mats["cab_night_glass"] = make_pbr_material("cab_night_glass", "#10151b", roughness=0.14, metallic=0.1)
    wall = make_group("wall_" + layout, parent=root)
    glass = make_group("window_" + layout, parent=root)
    rot = (0, math.pi / 2, 0)
    shoulder = body.crown - (0.34 if duplex else 0.46)
    bottom = TGV_LOWER if duplex else 0.92
    door_z, door_y = (TGV_ENTRY, TGV_STEP + 0.95) if duplex else (8.30, 2.09)
    mid = (shoulder + bottom) / 2
    holes = [(-z, y - mid, w, h) for y, h, bays in rows for z, w in bays]
    holes += [(z, door_y - mid, 0.84, 1.90) for z in (-door_z, door_z)]
    if duplex:
        holes += [(s * 8.235, 0.622 - mid, 1.53, 0.644) for s in (-1, 1)]
    add_wall_with_openings("side", 18, shoulder - bottom, 0.09, holes, (1.47, mid, 0), rot, mats["ext_slate"], wall, 1, 0)
    if lined and not duplex:
        cuts = [(-z, y - 2.12, w, h) for y, h, bays in rows for z, w in bays]
        add_wall_with_openings("liner", 15.52, 2.08, 0.054, cuts, (1.393, 2.12, 0), rot, mats["theme_wainscot"], wall, 1, 0)
    for row, (y, h, bays) in enumerate(rows):
        for i, (z, w) in enumerate(bays):
            r = spec["radius"]
            corner_fill(w, h, r, y, z, 1.424, 1.515, mats["ext_slate"], wall)
            if lined and not duplex:
                corner_fill(w, h, r, y, z, 1.366, 1.424, mats["theme_wainscot"], wall)
                add_box("sill", (0.126, 0.029, w + 0.16), (1.36, y - h / 2 - 0.019, z), material=mats["theme_brass"], parent=wall, bevel=0.005)
            add_rounded_frame("gasket", w - 0.046, h - 0.046, 0.037, 0.050, r, 6, (1.492, y, z), rot, spec["gasket"], wall, 0)
            add_rounded_pane(f"pane_win_{layout}_{row}_{i}", w, h, r, 6, (1.511, y, z), rot, mats["glass_window"], glass)
    for i, z in enumerate((-door_z, door_z)):
        leaf = make_group(f"vest_door_leaf_{layout}_{i}", parent=wall)
        add_box("panel", (0.075, 1.905, 0.848), (1.477, door_y, z), material=mats["ext_slate"], parent=leaf, bevel=0.0)
        w, h = spec["door"]
        add_rounded_frame("seal", 0.846, 1.906, 0.018, 0.040, 0.049, 5, (1.498, door_y, z), rot, mats["ext_rubber"], wall, 0)
        add_rounded_pane(f"pane_vest_door_{layout}_{i}", w, h, min(w, h) * 0.4, 6, (1.519, door_y + 0.36, z), rot, mats["cab_night_glass"], glass)
        add_cylinder("release", 0.033, 0.02, (1.510, door_y - 0.26, z + 0.31), rot=(0, 0, math.pi / 2), segments=12,
                     material=mats["door_ready_led"], parent=leaf)
    paint_and_bend(body, wall, spec["paint"], spec.get("leaf"), None if duplex else mats["theme_wainscot"], spec.get("facet"))
    paint_and_bend(body, glass, spec["paint"])
    # Marks on the straight side.
    if model == "cr400bf":
        add_box("destination", (0.02, 0.15, 0.62), (body.half_width(3.0) - 0.005, 3.02, -7.35), material=mats["ext_slate_dark"], parent=wall, bevel=0.01)
    elif model == "e5":
        add_box("destination", (0.02, 0.17, 0.66), (body.half_width(2.92) - 0.005, 2.92, 7.3), material=mats["ext_slate_dark"], parent=wall, bevel=0.01)
        for z in (-8.94, 8.94):
            rings = [[(body.half_width(y) + t, y, z + d) for t, d in ((0.008, -0.06), (0.008, 0.06), (-0.03, 0.06), (-0.03, -0.06))]
                     for y in (0.93, 1.3, 1.75, 2.2, 2.7, shoulder)]
            add_loft("end_band", rings, material=paint("#0b6f60", "liv_end_green"), parent=wall)
    elif model == "acela":
        for blade in feathers(-7.22, 2.36, 0.62, -1):
            flat_side(body, wall, "blade", blade, 1, paint("#2fa3cf", "liv_teal"))
        lettering(body, wall, "AMTRAK", 1, 1.42, 0, 0.13, mats["ext_swiss_red"], bold=0.003)
    elif model == "avelia":
        pixels(body, wall, 1, -7.80, -6.95, AVELIA_BELT[1], 3.1, paint("#123a63", "liv_navy"), 90)
        lettering(body, wall, "AMTRAK", 1, 3.38, -6.2, 0.15, mats["ext_swiss_white"], bold=0.003)
        lettering(body, wall, "3401", 1, 3.02, 7.35, 0.13, paint("#123a63", "liv_navy"), bold=0.003)
    elif model == "inoui":
        lettering(body, wall, "inOui", 1, 2.32, 5.95, 0.34, mats["ext_swiss_red"], bold=0.006)
    elif model == "cr220j":
        lettering(body, wall, "CR", 1, 1.33, 6.6, 0.22, mats["ext_swiss_red"], 0.35, 0.012)
        lettering(body, wall, "CR220J", 1, 1.33, -6.4, 0.14, mats["ext_slate_dark"], bold=0.003)
    elif model == "giruno":
        sbb_sign(body, wall, 1, -4.6, mats)
    elif model == "lyria":
        flat_side(body, wall, "tag", straight([(4.86, 1.92), (4.86, 2.36), (5.66, 2.36), (5.66, 1.92)], 0.4), 1, mats["ext_swiss_red"])
        lettering(body, wall, "TGV Lyria", 1, 2.14, 5.26, 0.17, mats["ext_swiss_white"])


def coach_roof(model, roof, mats, spec):
    body = Body(model)
    duplex = model in DUPLEX
    shoulder = body.crown - (0.34 if duplex else 0.46)
    edges = [edge for edge, _ in spec["paint"] if shoulder < edge < body.crown]
    heights = sorted({shoulder + (body.crown - shoulder) * math.sin(i * math.pi / 28) for i in range(14)} | set(edges))
    right = [(body.half_width(y) + 0.003, y) for y in heights]
    right += [(right[-1][0] * 0.5, body.crown - 0.002), (0.0, body.crown)]
    arc = right + [(-x, y) for x, y in reversed(right[:-1])]
    coats = [next(m for edge, m in spec["paint"] if (a[1] + b[1]) / 2 < edge) for a, b in zip(arc, arc[1:])]
    start = 0
    for i in range(1, len(coats) + 1):
        if i == len(coats) or coats[i] != coats[start]:
            strip = arc[start:i + 1]
            add_loft("cant", [[(x, y, z) for x, y in reversed(strip)] for z in (9, -9)], closed_ring=False, material=coats[start], parent=roof, u_scale=3.3, v_scale=18)
            start = i
    bm = bmesh.new()
    for z in (8.985, -8.985):
        bm.faces.new([bm.verts.new((x, y, z)) for x, y in (arc if z > 0 else arc[::-1])])
    finalize_bmesh("cant_end", bm, mats["ext_slate_dark"], parent=roof, smooth=False)
    if model == "acela":
        for z in (-5.9, 5.9):
            add_box("hvac_cowl", (1.72, 0.22, 3.6), (0, body.crown + 0.02, z), material=mats["ext_slate"], parent=roof, bevel=0.09)
        roof_slots(roof, mats, body.crown + 0.13, (-5.9, 5.9), 2.8)
    elif model == "e5":
        for z in (-8.2, 8.2):
            add_box("cable_cover", (0.5, 0.09, 1.3), (0.35, body.crown + 0.005, z), material=mats["ext_slate"], parent=roof, bevel=0.03)
        roof_slots(roof, mats, body.crown + 0.004, (0,), 1.5)
    else:
        for z in ((-5.6, 5.6) if duplex else (-6.4, 6.4)):
            add_box("hvac", (1.36, 0.10, 2.9), (0, body.crown - 0.008, z), material=mats[spec.get("cover", "ext_dark_steel")], parent=roof, bevel=0.04)
        roof_slots(roof, mats, body.crown + 0.045, (-5.6, 5.6) if duplex else (-6.4, 6.4), 2.4)
        if model == "cr400bf":
            for x in (-0.55, 0.55):
                add_box("roof_rail", (0.10, 0.05, 9.4), (x, body.crown + 0.004, 0), material=mats["ext_ivory"], parent=roof, bevel=0.015)


def roof_slots(roof, mats, y, centres, length):
    for z in centres:
        for i in range(11):
            add_box("slot", (1.10, 0.02, 0.08), (0, y, z - length / 2 + i * length / 10), material=mats["ext_slate_dark"], parent=roof, bevel=0)


def coach_skirt(model, floor, mats, spec):
    """Curved fairing below the side panels, open over the bogies."""
    body = Body(model)
    half, open_y = {"cr400bf": (1.62, 0.86), "e5": (1.50, 0.62), "acela": (1.85, 0.93), "cr220j": (1.75, 0.90)}.get(model, (2.45, 0.91))
    low = {"acela": 0.52, "cr220j": 0.62}.get(model, 0.36)
    truck = spec.get("truck", 6.2)
    zs = [-9.0, 9.0, 0.0]
    for c in (-truck, truck):
        zs += [z for z in (c + s * (half + d) for s in (-1, 1) for d in (-0.17, 0, 0.17)) if abs(z) < 9]
    rings = {1: [], -1: []}
    for z in sorted(set(zs)):
        t = max(smooth((half - abs(z - c)) / 0.34 + 0.5) for c in (-truck, truck))
        edge = low + (open_y - low) * t
        for side in (1, -1):
            row = [(side * (body.half_width(y) + 0.004), y, z) for y in (0.925 + (edge - 0.925) * i / 6 for i in range(7))]
            rings[side].append(row + [(side * (abs(row[-1][0]) - 0.10), edge + 0.02, z)])
    coat = spec["paint"][0][1]
    for side in (1, -1):
        add_loft("ext_skirt", rings[side] if side < 0 else rings[side][::-1], closed_ring=False, cap_start=False, cap_end=False, material=coat, parent=floor, u_scale=0.6, v_scale=18)
        for z in (-3.6, -1.8, 0, 1.8, 3.6):
            add_tube("ext_joint", [(side * (body.half_width(y) + 0.008), y, z) for y in (0.90, 0.72, 0.56, low + 0.04)], radius=0.006, radial_segments=4, material=mats["ext_rubber"], parent=floor)
            for i in range(6):
                add_box("ext_vent", (0.02, 0.20, 0.03), (side * (body.half_width(0.64) + 0.004), 0.66, z * 0.9 + 0.3 + i * 0.065), material=mats["ext_dark_steel"], parent=floor, bevel=0)
    add_box("ext_pan", (2.3, 0.10, 8.4), (0, low + 0.08, 0), material=mats["ext_dark_steel"], parent=floor, bevel=0.02)
    add_box("ext_frame", (2.7, 0.14, 17.9), (0, 0.95, 0), material=mats["ext_dark_steel"], parent=floor, bevel=0.02)


def saloon_kit(model, root, mats):
    """Ceiling, lights and luggage space, by the photographs of each saloon. The wall liner belongs to the flank."""
    kit = make_group("cabin_kit", parent=root)
    head, length = 3.18, 15.4

    def trough(name, outline, material, side):
        add_loft(name, [[(side * x, y, z) for x, y in outline[::side]] for z in (length / 2, -length / 2)], material=mats[material],
                 parent=kit, u_scale=1.2, v_scale=length)

    add_box("ceiling", (2.86, 0.052, 17.94), (0, head + 0.026, 0), material=mats["theme_ceiling"], parent=kit)
    for side in (-1, 1):
        if model == "cr400bf":
            # Curved white rack, warm light behind its lip, bright strip along the ceiling.
            under = [(1.38, 2.84), (1.18, 2.83), (1.02, 2.85), (0.93, 2.90), (0.915, 2.95), (0.94, 2.955), (1.04, 2.905), (1.20, 2.88), (1.38, 2.885)]
            trough("rack", under, "theme_ceiling", side)
            add_box("rack_light", (0.05, 0.016, length), (side * 1.24, 2.825, 0), material=mats["cove_led_warm"], parent=kit)
            add_box("strip", (0.10, 0.022, length), (side * 0.50, head - 0.018, 0), material=mats["cove_led_warm"], parent=kit, bevel=0.006)
            for z in BAYS:
                add_tube("rail", [(side * 0.925, 2.95, z - 0.95), (side * 0.925, 3.01, z - 0.90), (side * 0.925, 3.01, z + 0.90), (side * 0.925, 2.95, z + 0.95)],
                         radius=0.012, radial_segments=6, material=mats["theme_brass"], parent=kit)
        elif model == "e5":
            # Light thrown up the ceiling from a long cove, thin shelf with a mesh floor.
            trough("cove", [(0.94, 3.10), (0.88, 2.98), (0.80, 2.95), (0.78, 2.99), (0.86, 3.06), (0.90, 3.16), (0.94, 3.16)], "theme_ceiling", side)
            add_box("cove_light", (0.05, 0.018, length), (side * 0.83, 3.015, 0), material=mats["cove_led_warm"], parent=kit)
            add_box("shelf", (0.44, 0.026, length), (side * 1.16, 2.845, 0), material=mats["theme_ceiling"], parent=kit, bevel=0.01)
            add_tube("shelf_edge", [(side * 0.93, 2.86, -length / 2), (side * 0.93, 2.86, length / 2)], radius=0.022, radial_segments=8,
                     material=mats["theme_brass"], parent=kit)
            for z in PAIRS:
                add_box("reading_light", (0.10, 0.014, 0.20), (side * 1.12, 2.826, z), material=mats["cove_led_warm"], parent=kit)
        else:
            # Closed aircraft lockers.
            trough("locker", [(1.38, 2.76), (1.10, 2.75), (0.92, 2.79), (0.80, 2.90), (0.76, 3.04), (0.80, 3.18), (1.38, 3.18)], "theme_ceiling", side)
            for z in [-7.7 + 1.1 * i for i in range(15)]:
                add_tube("locker_gap", [(side * x, y, z) for x, y in ((1.10, 2.75), (0.92, 2.79), (0.80, 2.90), (0.76, 3.04), (0.80, 3.18))],
                         radius=0.0025, radial_segments=4, material=mats["matte_slate"], parent=kit)
            for z in PAIRS:
                add_box("latch", (0.03, 0.04, 0.16), (side * 0.822, 2.865, z), material=mats["theme_brass"], parent=kit, bevel=0.008)
            add_box("strip", (0.12, 0.022, length), (side * 0.52, head - 0.018, 0), material=mats["cove_led_warm"], parent=kit, bevel=0.006)
            add_box("wall_wash", (0.03, 0.02, length), (side * 1.33, 2.745, 0), material=mats["cove_led_warm"], parent=kit)


def coach(model, root, mats):
    body = Body(model)
    duplex = model in DUPLEX
    spec = coach_spec(model, mats)
    floor = make_group("floor_chassis", parent=root)
    roof = make_group("roof", parent=root)
    for name in ("gangway_bellows", "bogies", "window_right", "wall_right"):
        make_group(name, parent=root)
    for end in (-9.0, 9.0):
        bellows(body, bpy.data.objects["gangway_bellows"], mats, end)
    ends = make_group("end_bulkheads", parent=root)
    make_socket("interior_sockets", (0, 1.08, 0), parent=root)
    shoulder = body.crown - (0.34 if duplex else 0.46)
    for z in (-8.98, 8.98):
        add_box("end_panel", (2 * body.half_width(shoulder) - 0.10, shoulder - 0.99, 0.055), (0, (shoulder + 0.99) / 2, z), material=mats["ext_slate_dark"], parent=ends, bevel=0.025)
    coach_roof(model, roof, mats, spec)
    flank(model, root, mats, spec, "left", spec["rows"])
    if duplex:
        tgv_underbody(root, mats)
        add_box("interdeck", (2.9, 0.06, 17.9), (0, TGV_UPPER - 0.03, 0), material=mats["ext_dark_steel"], parent=floor)
    else:
        coach_skirt(model, floor, mats, spec)
        kits = make_group("night_kit", parent=root)
        if model not in ("cr400bf", "cr220j"):
            # Three compartments and three stacks of capsules, on the right side of the sleeper.
            pods = [(-z + 0.14, 0.44) for z in (2.2, 4.4, 6.6)]
            flank(model, kits, mats, spec, "pods", [(2.13, 0.66, [(-z, 1.08) for z in (-4.4, -2.2, 0)]), (1.82, 0.48, pods), (2.80, 0.48, pods)])
        flank(model, kits, mats, spec, "berth", [(2.13, 0.66, [(z, 1.08) for z in BAYS])])
        suite = [(z + dz, w) for z in (-5, 0, 5) for dz, w in ((-1.35, 1.88), (0.72, 1.62))]
        flank(model, kits, mats, spec, "suite", [(2.32, 1.04, suite)])
    if duplex or model in ("avelia", "cr220j"):
        cabin_kit(model, root, mats, spec["rows"])
    else:
        saloon_kit(model, root, mats)
    end_wall(model, root, mats)


def build(out_dir):
    for model in CABS:
        for kind, make in (("power", power), ("coach", coach)):
            if model == "giruno" and kind == "coach":
                continue  # four saloons, in build_train.py
            reset_scene()
            make(model, make_group(model + "_" + kind), get_foundry_materials())
            export_glb(os.path.join(out_dir, "train", f"{model}-{kind}.glb"))


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
