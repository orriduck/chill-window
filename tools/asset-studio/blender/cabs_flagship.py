"""Cabs of the Giruno, the Avelia Liberty, the TGV M and the CR220J."""

import math
import random

import bmesh

from foundry_common import (
    add_box,
    add_cylinder,
    add_loft,
    add_tube,
    finalize_bmesh,
    make_group,
)
from train_body import (
    BAYS,
    REAR,
    TIP,
    Body,
    Skin,
    cab_door,
    curve,
    feathers,
    flat_side,
    flush_pane,
    front_text,
    grab,
    kai_lettering,
    lamp,
    lettering,
    nose_split,
    nose_text,
    paint,
    panel_outline,
    pantograph,
    pchip,
    railway_badge,
    roof_deck,
    skirt_joints,
    straight,
    wiper,
)


def border(points):
    return lambda u, x=0: pchip(points, u, 1)


def half(skin, points, step=0.12):
    """A closed shape across the centre line, from (u, x) picks of its left half."""
    return skin.mirrored(skin.top(curve(points, step)))


# ---------------------------------------------------------------- Giruno

GIRUNO_RED = (3.50, 3.65)
GIRUNO_BAND = (1.80, 2.90)
GIRUNO_SILL = 1.007


def sbb_sign(body, parent, side, z, mats):
    """The double arrow on red and the three names, centred on z."""
    y, scale = 1.40, 0.35 / 78
    box = z + side * 0.92
    flat_side(body, parent, "sign", straight([(box - 0.585, y - 0.175), (box + 0.585, y - 0.175), (box + 0.585, y + 0.175), (box - 0.585, y + 0.175)], 0.4), side, mats["ext_swiss_red"])
    half_arrow = [(-30, -8), (-16, -8), (-30, -26), (-12, -26), (8, 0), (-12, 26), (-30, 26), (-16, 8), (-30, 8)]
    for turn in (1, -1):
        flat_side(body, parent, "sign_arrow", [(box + turn * (a + 36) * scale, y + b * scale) for a, b in half_arrow], side, mats["ext_ivory"], 0.017)
    flat_side(body, parent, "sign_arrow", [(box + a * scale, y + b * scale) for a, b in ((-14, -8), (14, -8), (14, 8), (-14, 8))], side, mats["ext_ivory"], 0.017)
    lettering(body, parent, "SBB CFF FFS", side, y, z - side * 0.62, 0.30, mats["ext_slate_dark"], bold=0.007)


def cab_giruno(root, parts, mats):
    body = Body("giruno")
    skin = Skin(body, parts["hull"])
    white, dark, red = mats["ext_slate"], mats["ext_slate_dark"], mats["ext_swiss_red"]
    glass, rubber = mats["driver_glass"], mats["ext_rubber"]
    # Red mask over white. Its edge falls from the roof to the corners of the nose cover.
    red_edge = [(0.28, 1.635), (0.56, 1.916), (0.90, 2.23), (1.50, 2.627), (1.96, 2.93),
                (2.43, 3.186), (2.90, 3.35), (3.36, 3.454), (4.0, GIRUNO_RED[0]), (REAR, GIRUNO_RED[0])]
    sill = [(0, 0.40), (0.33, 0.60), (0.80, 0.80), (1.17, 0.89), (1.95, 0.984), (2.75, GIRUNO_SILL), (REAR, GIRUNO_SILL)]
    black = mats["ext_dark_steel"]

    def red_low(u, x=0):
        return 9 if u < 0.279 else pchip(red_edge, u, 1)

    def roof_edge(u, x=0):
        low, top = red_low(u), pchip(body.keys, u, 1)
        return max(low, min(GIRUNO_RED[1], low + 0.55 * (top - low)))

    skin.hull([red, red, white, black], [roof_edge, red_low, border(sill)], 96, (4.0, [dark, red, white, black]))
    # On the nose cover the red ends in a wide curve.
    corner = body.angle_at_height(0.32, 1.672)
    upper = [body.xy(0.32, corner * (1 - i / 12)) for i in range(25)]
    reach = upper[0][0]
    skin.front("nose_red", upper + [(-reach + reach * i / 12, 1.17 + 0.502 * abs(1 - i / 12) ** 3.4) for i in range(1, 24)], red, 0.010, 0.03)
    # The dark roof runs forward round the windscreen.
    side_edge = [(u, body.angle_at_height(u, roof_edge(u))) for u in (2.75, 3.0, 3.25, 3.5, 3.75, 4.16)]
    mask = skin.top(curve([(1.16, 0.0), (1.20, 0.42), (1.40, 0.80), (1.80, 0.95), (2.30, 1.02)], 0.12)) + side_edge
    skin.decal("roof_mask", skin.mirrored(mask + [(4.16, 0.0)]), dark, 0.010)
    for name, grow, material, offset in (("windscreen_seal", 0.035, rubber, 0.018), ("windscreen", 0.0, glass, 0.028)):
        screen = [(1.40 - grow, 0.0), (1.44 - grow, 0.44), (1.64 - grow * 0.6, 0.74 + grow), (2.15, 0.83 + grow), (2.70, 0.84 + grow), (2.98 + grow, 0.70 + grow), (3.06 + grow, 0.40), (3.08 + grow, 0.0)]
        skin.decal(name, half(skin, screen), material, offset)
    wiper(skin, 1.42, -0.06, 2.20, 0.34, rubber)
    wiper(skin, 1.42, 0.10, 2.05, 0.46, rubber)
    # Lamp clusters in the red mask: dark glass with the white and the red lamps inside.
    skin.decal("lamp_glass", skin.top(curve([(0.32, 0.60), (0.33, 0.88), (0.42, 0.97), (0.78, 1.03), (0.88, 0.98), (0.84, 0.84), (0.60, 0.66), (0.42, 0.58)], 0.08, True)), dark, 0.012, (1, -1))
    for u, x, r in ((0.50, 0.80, 0.066), (0.68, 0.90, 0.054)):
        lamp(skin, u, body.angle_at_width(u, x), r, mats["headlamp_lens" if r > 0.06 else "headlamp_white"], 0.020)
    lamp(skin, 0.40, body.angle_at_width(0.40, 0.70), 0.040, mats["taillamp_red"], 0.020)
    for u in (0.92, 0.985, 1.05):
        for x in (-0.21, -0.07, 0.07, 0.21):
            a, b = (math.copysign(body.angle_at_width(u, abs(q)), q) for q in (x - 0.05, x + 0.05))
            skin.line("grille", [(u, a), (u, b)], dark, 0.016, 0.004)
    # The double arrow with the cross.
    ivory = mats["ext_ivory"]
    for s in (1, -1):
        skin.line("arrow", [(0.66, s * 0.05), (0.66, s * 0.15)], ivory, 0.011, 0.008)
        skin.line("arrow", [(0.61, s * 0.10), (0.66, s * 0.155), (0.71, s * 0.10)], ivory, 0.011, 0.008)
    skin.line("arrow", [(0.61, 0), (0.71, 0)], ivory, 0.011, 0.008)
    skin.line("arrow", [(0.66, -0.045), (0.66, 0.045)], ivory, 0.011, 0.008)
    # Nose cover, its opening for the rescue coupler, and the body joints.
    cover = skin.top([(0.27, 0.0), (0.28, 0.35), (0.30, 0.62)]) + skin.side([(0.40, 1.66), (0.50, 1.30), (0.52, 0.90), (0.45, 0.62)])
    skin.line("hatch_joint", curve(cover, 0.06), rubber, 0.009, 0.010, (1, -1))
    # The cover is one piece: an arched opening for the rescue hook, on the joint of its lower lip.
    lip = [body.at(u, body.angle_at_height(u, 0.862 + 0.26 * u * u), 0.004) for u in (0.36, 0.30, 0.24, 0.18, 0.14, 0.10, 0.07, 0.04, 0.02, 0.01)]
    for turn in (1, -1):
        add_tube("lip_joint", [(turn * x, y, z) for x, y, z in lip + [(0.70, 0.865, TIP + 0.004), (0.085, 0.868, TIP + 0.004)]], radius=0.006, radial_segments=5, material=rubber, parent=parts["hull"])
    arch = [(-0.085, 0.865), (0.085, 0.865), (0.085, 0.95)] + [(0.085 * math.cos(a), 0.95 + 0.085 * math.sin(a)) for a in (i * math.pi / 8 for i in range(1, 8))] + [(-0.085, 0.95)]
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, y, TIP + 0.004)) for x, y in arch])
    finalize_bmesh("hook_opening", bm, black, parent=parts["hull"], smooth=False)
    add_tube("rescue_hook", [(0, 0.95, TIP - 0.05), (0, 0.90, TIP + 0.05), (0, 0.80, TIP + 0.12)], radius=0.022, radial_segments=8, material=mats["ext_ivory"], parent=parts["hull"])
    joints = [[(4.01, 3.84), (3.9, 3.62), (2.895, 1.345), (2.755, 1.02), (2.56, 0.50)], [(0.90, 2.21), (1.11, 1.135), (1.26, 0.58)],
              [(2.895, 1.345), (1.963, 1.275), (1.11, 1.135), (0.36, 0.896)],
              [(2.86, 1.78), (2.74, 1.80), (2.24, 1.77), (2.16, 1.70), (1.97, 1.28)], [(2.86, 1.78), (2.70, 1.34)]]
    for i, points in enumerate(joints):
        skin.line("body_joint", skin.side(straight(points, 0.12, False)), rubber, 0.011 if i == 0 else 0.006, 0.003, (1, -1))
    quarter = [(3.41, 3.05), (3.33, 3.08), (2.68, 2.99), (2.57, 2.93), (2.565, 2.58), (2.62, 2.53), (3.15, 2.53), (3.20, 2.57)]
    skin.decal("quarter_frame", skin.side(straight(quarter, 0.1)), rubber, 0.010, (1, -1))
    skin.decal("quarter_light", skin.side(straight([(3.09, 2.94), (2.66, 2.89), (2.65, 2.62), (3.11, 2.60)], 0.1)), glass, 0.016, (1, -1))
    for side, wall in parts["walls"]:
        cab_door(skin, side, TIP - 4.49, 2.14, 0.62, 1.72, rubber)
        for u in (4.05, 4.93):
            skin.decal("rail_well", panel_outline(skin, TIP - u, 1.89, 0.12, 1.36, 0.03), mats["ext_ivory"], 0.008, (side,))
            grab(body, wall, side, TIP - u, 1.28, 2.50, mats["ext_ivory"])
        skin.decal("window_band", skin.side(straight([(5.60, 1.80), (5.60, 2.90), (REAR, 2.90), (REAR, 1.80)], 0.3)), dark, 0.010, (side,))
        for z in (2.75, 0.55, -1.65, -3.85, -6.05):
            flush_pane(skin, side, z, 2.34, 1.62, 0.92, 0.06, mats["cab_night_glass"], rubber)
        cab_door(skin, side, -7.75, 2.09, 0.86, 1.92, mats["ext_ivory"], mats["cab_night_glass"], (0.42, 1.10, 0.18), leaf=red)
        lettering(body, wall, "STADLER", side, 1.41, TIP - 3.55, 0.155, dark, bold=0.006)
        sbb_sign(body, wall, side, 1.2, mats)
        skirt_joints(body, wall, side, mats, (2.2, 0.4, -1.4, -3.2, -5.0), 0.96)
    roof = parts["roof"]
    roof_deck(body, roof, mats, ((1.6, 3.6), (-3.6, -0.6)), 1.7)
    pantograph(parts["panto"], mats, -6.4, body.crown, mats["ext_dark_steel"])


# ---------------------------------------------------------------- the Alstom cab shared by the TGV M and the Avelia Liberty

ALSTOM_QUARTER = [(5.17, 2.90), (5.10, 3.15), (4.85, 3.27), (4.40, 3.20), (3.98, 2.92), (3.84, 2.74), (4.05, 2.62), (4.50, 2.56), (5.00, 2.62)]


def alstom_side(skin, glass, rubber, lift=0.012):
    """The rounded quarter light."""
    skin.decal("quarter_frame", skin.side(curve(ALSTOM_QUARTER, 0.1, True)), rubber, lift, (1, -1))
    pane = [(4.60 + (u - 4.60) * 0.74, 2.90 + (y - 2.90) * 0.74) for u, y in ALSTOM_QUARTER]
    skin.decal("quarter_light", skin.side(curve(pane, 0.1, True)), glass, lift + 0.008, (1, -1))


def ploughshare(parent, material, front=8.72):
    add_loft("obstacle_guard", [[(x, y, z) for x, y in ((-w, 0.20), (w, 0.20), (w, 0.52), (-w, 0.52))] for z, w in
                                ((front, 0.72), (front - 0.36, 1.10), (front - 1.4, 1.24), (front - 2.1, 1.26))], material=material, parent=parent)


# ---------------------------------------------------------------- Avelia Liberty

AVELIA_BLUE = 3.19
AVELIA_BELT = (1.10, 1.80)
AVELIA_SILL = 1.04


def cab_avelia(root, parts, mats):
    body = Body("avelia")
    skin = Skin(body, parts["hull"])
    white, blue, dark = mats["ext_slate"], mats["ext_swiss_red"], mats["ext_slate_dark"]
    red, navy, grey = paint("#c8242f", "liv_red"), paint("#123a63", "liv_navy"), paint("#4a525c", "liv_cab_grey", 0.3, 0.1)
    glass, rubber = mats["driver_glass"], mats["ext_rubber"]
    sill = [(0, 0.44), (0.5, 0.55), (1.5, 0.74), (2.9, 0.98), (4.2, 1.14), (4.9, 1.14), (6.0, AVELIA_SILL), (REAR, AVELIA_SILL)]
    cant = [(0, 1.0), (0.5, 1.40), (2.0, 1.95), (3.5, 2.75), (4.6, 3.12), (5.4, AVELIA_BLUE), (REAR, AVELIA_BLUE)]
    skin.hull([white, white, grey, grey], [border(cant), border(sill), lambda u, x: 0.60], 96, (7.2, [blue, white, red, mats["ext_dark_steel"]]))
    # The blue hood: a point over each lamp, up over the quarter light and along the roof.
    side_edge = skin.side(curve([(1.92, 2.06), (2.5, 2.37), (3.1, 2.70), (3.7, 3.00), (4.4, 3.17), (5.4, AVELIA_BLUE), (7.45, AVELIA_BLUE)], 0.13))
    skin.decal("hood", skin.mirrored(skin.top([(1.56, 0.0), (1.58, 0.36), (1.72, 0.70)]) + side_edge + [(7.45, 0.0)]), blue, 0.009)
    screen = [(1.60, 0.0), (1.62, 0.40), (1.86, 0.62), (2.30, 0.82), (3.0, 0.86), (3.7, 0.80), (4.22, 0.64), (4.34, 0.42), (4.38, 0.0)]
    skin.decal("windscreen_seal", half(skin, screen), dark, 0.018)
    skin.decal("windscreen", half(skin, [(2.26, 0.0), (2.28, 0.60), (2.44, 0.76), (3.0, 0.79), (3.7, 0.73), (4.14, 0.58), (4.25, 0.36), (4.28, 0.0)]), glass, 0.028)
    front_text(skin, parts["hull"], "2116", 1.92, 0.0, 0.24, mats["headlamp_white"], 0.008)
    front_text(skin, parts["hull"], "AMTRAK", 1.24, 0.0, 0.105, blue, 0.004, 0.010)
    for s in (1, -1):
        skin.line("arrow", [(1.36, s * 0.02), (1.40, s * 0.20)], blue, 0.011, 0.006)
    wiper(skin, 2.30, -0.04, 3.10, 0.24, rubber)
    # The marker window under the roof.
    skin.decal("marker_window", half(skin, [(4.78, 0.0), (4.80, 0.30), (4.90, 0.40), (5.10, 0.36), (5.26, 0.20), (5.30, 0.0)], 0.08), glass, 0.020)
    for x in (0.0, 0.14):
        lamp(skin, 4.98, body.angle_at_width(4.98, x) if x else 0.0, 0.055, mats["headlamp_white"], 0.028)
    # Eye lamps.
    eye = [(0.86, 0.60), (0.92, 0.86), (1.16, 1.06), (1.58, 1.19), (1.56, 1.06), (1.32, 0.86), (1.04, 0.63), (0.92, 0.56)]
    skin.decal("eye", skin.top(curve(eye, 0.08, True)), dark, 0.012, (1, -1))
    lamp(skin, 1.08, body.angle_at_width(1.08, 0.80), 0.085, mats["headlamp_lens"], 0.020)
    lamp(skin, 1.28, body.angle_at_width(1.28, 0.99), 0.050, mats["headlamp_white"], 0.020)
    lamp(skin, 0.98, body.angle_at_width(0.98, 0.69), 0.034, mats["taillamp_red"], 0.020)
    # Nose cover: a dark joint all round and the split down the middle.
    cover = skin.top([(0.72, 0.0), (0.72, 0.40), (0.76, 0.72)]) + skin.side([(0.88, 1.40), (0.86, 1.05), (0.76, 0.74), (0.62, 0.56)])
    skin.line("hatch_joint", curve(cover, 0.06), rubber, 0.013, 0.002, (1, -1))
    nose_split(skin, 0.72, 0.60, rubber)
    alstom_side(skin, glass, dark, 0.018)
    ploughshare(parts["hull"], mats["ext_dark_steel"], 8.62)
    skin.line("service_panel", skin.side(straight([(2.35, 1.30), (2.35, 1.72), (2.95, 1.84), (3.05, 1.40)], 0.1)), rubber, 0.006, 0.003, (1, -1))
    for side, wall in parts["walls"]:
        cab_door(skin, side, TIP - 6.62, 2.16, 0.58, 1.86, rubber, mats["cab_night_glass"], (0.26, 0.34, 0.52))
        for u in (6.18, 7.06):
            skin.decal("rail_well", panel_outline(skin, TIP - u, 1.98, 0.10, 1.40, 0.03), dark, 0.010, (side,))
            grab(body, wall, side, TIP - u, 1.34, 2.62, mats["ext_ivory"])
        for i in range(2):
            add_box("step", (0.10, 0.035, 0.50), (side * 1.42, 0.56 + 0.22 * i, TIP - 6.62), material=mats["ext_ivory"], parent=wall, bevel=0.005)
        for blade in feathers(TIP - 9.05, 2.18, 0.82, side * -1):
            flat_side(body, wall, "blade", blade, side, navy)
        lettering(body, wall, "acela", side, 1.80, TIP - 10.85, 0.86, navy, bold=0.004)
        # The flag behind the quarter light.
        for i in range(5):
            y = 1.92 - i * 0.034
            skin.decal("flag", skin.side([(5.36, y), (5.68, y), (5.68, y - 0.017), (5.36, y - 0.017)]), red, 0.010, (side,))
        skin.decal("flag", skin.side([(5.55, 1.93), (5.68, 1.93), (5.68, 1.84), (5.55, 1.84)]), navy, 0.014, (side,))
        lettering(body, wall, "2116", side, 2.96, -8.35, 0.17, navy, bold=0.004)
        # White breaks into blue towards the coaches.
        skin.decal("belt", skin.side(straight([(17.55, AVELIA_BELT[0]), (17.55, AVELIA_BELT[1]), (REAR, AVELIA_BELT[1]), (REAR, AVELIA_BELT[0])], 0.3)), navy, 0.010, (side,))
        pixels(body, wall, side, TIP - 17.6, TIP - 13.2, AVELIA_BELT[0], AVELIA_BELT[1] + 0.12, navy, 420)
        skirt_joints(body, wall, side, mats, (1.9, 0.4, -1.0, -2.4), 0.96)
    roof = parts["roof"]
    roof_deck(body, roof, mats, ((-0.4, 2.0), (-3.2, -0.7)), 1.7, "ext_swiss_red")
    pantograph(parts["panto"], mats, -5.8, body.crown, paint("#b3282d", "liv_collector", 0.4, 0.2))


def pixels(body, parent, side, z0, z1, low, high, material, count, seed=7, size=0.055):
    """Squares that thin out from z0 to z1."""
    spread = random.Random(seed)
    bm = bmesh.new()
    used = set()
    for _ in range(count):
        t = spread.random() ** 1.9
        i, j = int((z0 + (z1 - z0) * t) / size), int((low + (high - low) * spread.random() * (1 - 0.35 * t)) / size)
        if (i, j) in used:
            continue
        used.add((i, j))
        quad = [(i * size, j * size), ((i + 0.9) * size, j * size), ((i + 0.9) * size, (j + 0.9) * size), (i * size, (j + 0.9) * size)]
        bm.faces.new([bm.verts.new((side * (body.half_width(y) + 0.011), y, z)) for z, y in (quad if side < 0 else quad[::-1])])
    bm.normal_update()
    for face in list(bm.faces):
        if face.normal.x * side < 0:
            face.normal_flip()
    finalize_bmesh("pixels", bm, material, parent=parent, smooth=False, recalc_normals=False)


# ---------------------------------------------------------------- TGV M

INOUI_SKIRT = 1.10


def cab_inoui(root, parts, mats):
    body = Body("inoui")
    skin = Skin(body, parts["hull"])
    white, dark, carmine = mats["ext_slate"], mats["ext_slate_dark"], mats["ext_swiss_red"]
    steel, grey = paint("#5b616a", "liv_skirt", 0.3, 0.1), paint("#d3d6da", "liv_facet")
    glass, rubber = mats["driver_glass"], mats["ext_rubber"]
    skirt = [(0, 0.48), (0.5, 0.70), (1.5, 0.93), (2.9, 1.11), (4.2, 1.26), (4.8, 1.25), (5.9, INOUI_SKIRT), (REAR, INOUI_SKIRT)]
    skin.hull([white, steel], [border(skirt)], 96)
    # The black oval from the nose cover to the marker window on the roof.
    oval = [(0.055, 0.0), (0.09, 0.34), (0.22, 0.62), (0.52, 0.84), (1.0, 0.97), (1.6, 1.04), (2.3, 1.07), (3.0, 1.06), (3.7, 1.00), (4.3, 0.89), (4.8, 0.70), (5.18, 0.42), (5.32, 0.0)]
    skin.decal("mask", half(skin, oval, 0.1), dark, 0.010)
    screen = [(1.72, 0.0), (1.73, 0.66), (1.80, 0.76), (2.5, 0.80), (3.3, 0.78), (3.96, 0.68), (4.04, 0.60), (4.06, 0.0)]
    skin.decal("windscreen_edge", half(skin, [(u + (-0.03 if u < 2 else 0.03 if u > 3.5 else 0), x + 0.03 * (x > 0)) for u, x in screen]), mats["ext_dark_steel"], 0.018)
    skin.decal("windscreen", half(skin, screen), glass, 0.026)
    skin.decal("marker_window", half(skin, [(4.36, 0.0), (4.38, 0.36), (4.50, 0.48), (4.74, 0.40), (4.90, 0.22), (4.95, 0.0)], 0.08), glass, 0.020)
    lamp(skin, 4.62, 0.0, 0.070, mats["headlamp_white"], 0.028)
    wiper(skin, 1.76, 0.0, 2.75, -0.30, rubber)
    badge = [(1.25, -0.15), (1.25, 0.12), (1.41, 0.15), (1.41, -0.12)]
    skin.decal("badge", [(u, math.copysign(body.angle_at_width(u, abs(x)), x)) for u, x in badge], carmine, 0.018)
    front_text(skin, parts["hull"], "SNCF", 1.33, 0.0, 0.11, mats["ext_ivory"], 0.004)
    # Lamps: clear diamonds low in the oval.
    eye = [(0.46, 0.50), (0.50, 0.66), (0.72, 0.84), (1.02, 0.90), (1.06, 0.80), (0.92, 0.58), (0.68, 0.46)]
    skin.decal("lamp_glass", skin.top(curve(eye, 0.07, True)), mats["ext_dark_steel"], 0.016, (1, -1))
    lamp(skin, 0.74, body.angle_at_width(0.74, 0.68), 0.068, mats["headlamp_lens"], 0.024)
    lamp(skin, 0.94, body.angle_at_width(0.94, 0.81), 0.040, mats["headlamp_white"], 0.024)
    lamp(skin, 0.56, body.angle_at_width(0.56, 0.58), 0.036, mats["taillamp_red"], 0.024)
    cover = skin.top([(0.36, 0.0), (0.36, 0.40), (0.40, 0.70)]) + skin.side([(0.66, 1.42), (0.70, 1.05), (0.62, 0.78), (0.50, 0.66)])
    skin.line("hatch_joint", curve(cover, 0.06), rubber, 0.009, 0.005, (1, -1))
    nose_split(skin, 0.36, 0.48, rubber)
    alstom_side(skin, glass, dark)
    ploughshare(parts["hull"], mats["ext_dark_steel"], 8.62)
    skin.line("body_joint", skin.side(straight([(5.47, 4.0), (5.47, 1.28)], 0.12, False)), rubber, 0.007, 0.003, (1, -1))
    skin.line("service_panel", skin.side(straight([(1.62, 1.12), (1.50, 1.62), (1.98, 1.78), (2.22, 1.26)], 0.1)), rubber, 0.006, 0.003, (1, -1))
    # The light grey facet that starts under the mark and widens to the coaches.
    skin.decal("facet", skin.side(straight([(9.2, INOUI_SKIRT), (REAR, 3.30), (REAR, INOUI_SKIRT)], 0.3)), grey, 0.011, (1, -1))
    for side, wall in parts["walls"]:
        cab_door(skin, side, TIP - 6.535, 2.43, 0.56, 1.70, rubber, mats["cab_night_glass"], (0.24, 0.16, 0.44))
        for u in (6.10, 6.98):
            skin.decal("rail_well", panel_outline(skin, TIP - u, 2.33, 0.10, 1.40, 0.03), mats["ext_ivory"], 0.010, (side,))
            grab(body, wall, side, TIP - u, 1.70, 2.96, mats["ext_ivory"])
        for i in range(3):
            add_box("step", (0.10, 0.035, 0.46), (side * 1.42, 0.56 + 0.22 * i, TIP - 6.535), material=mats["ext_ivory"], parent=wall, bevel=0.005)
        # The mark: TGV over inOui, the first letter upside down and a large O.
        zc = TIP - 9.35
        lettering(body, wall, "TGV", side, 2.90, zc + side * 0.86, 0.36, carmine, bold=0.002)
        for text, dx, size in (("n", -0.74, 0.88), ("u", 0.72, 0.88), ("i", 1.13, 0.88)):
            lettering(body, wall, text, side, 2.29 if text != "i" else 2.36, zc - side * dx, size, carmine, bold=0.022)
        ring = [(zc + 0.44 * math.cos(a), 2.28 + 0.44 * math.sin(a)) for a in (i * math.tau / 32 for i in range(33))]
        inner = [(zc + 0.30 * math.cos(a), 2.28 + 0.30 * math.sin(a)) for a in (i * math.tau / 32 for i in range(33))]
        for a, b, c, d in zip(ring, ring[1:], inner[1:], inner):
            flat_side(body, wall, "mark", [a, b, c, d], side, carmine, 0.016)
        zi = zc + side * 1.16
        flat_side(body, wall, "mark", [(zi - 0.065, 2.20), (zi + 0.065, 2.20), (zi + 0.065, 2.62), (zi - 0.065, 2.62)], side, carmine, 0.016)
        flat_side(body, wall, "mark", [(zi + 0.08 * math.cos(a), 2.02 + 0.08 * math.sin(a)) for a in (i * math.tau / 14 for i in range(14))], side, carmine, 0.016)
        tag = [(4.66, 1.99), (4.70, 2.17), (4.24, 2.19), (4.20, 2.01)]
        skin.decal("sncf_tag", skin.side(straight(tag, 0.12)), carmine, 0.012, (side,))
        nose_text(skin, wall, "SNCF", side, 4.45, 2.09, 0.14, mats["ext_ivory"], 0.017)
        nose_text(skin, wall, "1005", side, 0.92, 1.43, 0.13, dark, 0.012)
        # Long louvred intakes in the shoulder of the roof.
        for k in range(4):
            z = TIP - 8.05 - 2.42 * k
            skin.decal("intake", panel_outline(skin, z, 3.86, 2.30, 0.50, 0.03), grey, 0.008, (side,))
            for r in range(9):
                y = 3.655 + 0.051 * r
                skin.line("louvre", skin.side(straight([(TIP - z - 1.10, y), (TIP - z + 1.10, y)], 0.4, False)), mats["ext_dark_steel"], 0.009, 0.010, (side,), 0.8)
        skirt_joints(body, wall, side, mats, (1.9, 0.4, -1.0, -2.4), 0.98)
    roof_deck(body, parts["roof"], mats, ((-0.6, 1.4), (-3.4, -1.2)), 1.5, "ext_slate")
    pantograph(parts["panto"], mats, -6.0, body.crown, mats["ext_dark_steel"])


# ---------------------------------------------------------------- CR220J

CR220J_BLUE = (3.42, 3.76)
CR220J_BAND = (1.86, 2.84)
CR220J_LINE = (1.66, 1.80)
CR220J_SILL = 1.0
CR220J_TRUCKS = (-5.64, 4.22)


def cab_cr220j(root, parts, mats):
    """One cab for both ends. `power_end` is the FXD3D locomotive, `control_end` the car with seats."""
    body = Body("cr220j")
    skin = Skin(body, parts["hull"])
    white, dark, blue = mats["ext_slate"], mats["ext_slate_dark"], mats["ext_swiss_red"]
    grey, belly, gold = paint("#4b525c", "liv_mask", 0.28, 0.15), paint("#767d86", "liv_belly", 0.3, 0.1), paint("#8d7440", "liv_gold", 0.35, 0.5)
    glass, rubber = mats["driver_glass"], mats["ext_rubber"]
    sill = [(0, 0.70), (0.6, 0.78), (1.3, 0.87), (2.5, 0.97), (4.0, CR220J_SILL), (REAR, CR220J_SILL)]

    def share(u, height):
        return min(height, pchip(body.keys, u, 1) * height / body.crown)

    skin.hull([white, white, white, belly], [lambda u, x: share(u, CR220J_BLUE[1]), lambda u, x: share(u, CR220J_BLUE[0]), border(sill)], 96,
              (5.6, [grey, blue, white, belly]))
    # Grey cap over the windscreen and the roof, a white line under it, then the blue flash.
    cap = [(1.22, 0.0), (1.25, 0.42), (1.45, 0.76), (1.95, 0.99), (2.7, 1.07), (3.5, 1.08), (4.4, 1.07), (5.80, 1.06)]
    skin.decal("cap", skin.mirrored(skin.top(curve(cap, 0.12)) + [(5.80, 0.0)]), grey, 0.010)
    upper = [(1.02, 2.10), (1.5, 2.36), (2.2, 2.75), (3.0, 3.14), (3.7, 3.44), (4.5, 3.66), (5.80, CR220J_BLUE[1])]
    lower = [(1.02, 1.96), (1.6, 2.13), (2.4, 2.46), (3.4, 2.94), (4.4, 3.27), (5.80, CR220J_BLUE[0])]
    skin.decal("flash", skin.side(curve(upper, 0.13) + curve(lower, 0.13)[::-1]), blue, 0.010, (1, -1))
    under = [(1.10, 1.86), (1.9, 1.90), (3.0, 2.08), (4.2, 2.30), (5.0, 2.55), (5.9, 3.03), (7.10, 3.42)]
    skin.decal("wedge", skin.side(curve(lower, 0.13) + [(6.4, CR220J_BLUE[0])] + curve(under, 0.13)[::-1]), grey, 0.012, (1, -1))
    for pane in ([(3.28, 2.42), (4.02, 2.46), (3.98, 2.80), (3.64, 2.76), (3.24, 2.56)], [(4.14, 2.50), (4.78, 2.70), (5.00, 3.00), (4.72, 3.06), (4.12, 2.86)]):
        cu, cy = (sum(p[k] for p in pane) / len(pane) for k in (0, 1))
        skin.decal("quarter_frame", skin.side(straight(pane, 0.1)), rubber, 0.020, (1, -1))
        skin.decal("quarter_light", skin.side(straight([(cu + (u - cu) * 0.82, cy + (y - cy) * 0.80) for u, y in pane], 0.1)), glass, 0.028, (1, -1))
    for name, grow, material, offset in (("windscreen_seal", 0.035, rubber, 0.018), ("windscreen", 0.0, glass, 0.028)):
        screen = [(1.52 - grow, 0.0), (1.56 - grow, 0.52), (1.76 - grow, 0.80 + grow), (2.25, 0.90 + grow), (2.72, 0.86 + grow), (2.98 + grow, 0.64 + grow), (3.06 + grow, 0.0)]
        skin.decal(name, half(skin, screen), material, offset)
    wiper(skin, 1.56, 0.02, 2.35, -0.30, rubber)
    wiper(skin, 1.56, 0.20, 2.10, 0.05, rubber)
    skin.decal("roof_lamp", half(skin, [(3.72, 0.0), (3.72, 0.16), (4.02, 0.16), (4.02, 0.0)]), mats["ext_ivory"], 0.018)
    pocket = [(0.54, 0.62), (0.56, 0.84), (0.66, 0.94), (1.20, 1.10), (1.26, 1.02), (1.16, 0.84), (0.90, 0.72)]
    skin.decal("lamp_bezel", skin.top(curve(pocket, 0.07, True)), grey, 0.014, (1, -1))
    for u, x, r, key in ((0.72, 0.80, 0.080, "headlamp_lens"), (0.92, 0.89, 0.066, "headlamp_white"), (1.10, 0.98, 0.046, "taillamp_red")):
        lamp(skin, u, body.angle_at_width(u, x), r * 1.18, mats["ext_ivory"], 0.018, name="bezel")
        lamp(skin, u, body.angle_at_width(u, x), r, mats[key], 0.023)
    railway_badge(skin, 0.82, gold)
    # Eight-sided nose cover with the split down the middle.
    cover = skin.top([(0.40, 0.0), (0.40, 0.50)]) + skin.side([(0.52, 1.62), (0.62, 1.40), (0.62, 0.86), (0.50, 0.62), (0.44, 0.44)])
    skin.line("hatch_joint", straight(cover, 0.08, False), rubber, 0.008, 0.003, (1, -1))
    nose_split(skin, 0.40, 0.44, rubber)
    skin.line("body_joint", skin.side(curve([(1.12, 1.90), (1.42, 1.60), (1.50, 1.20), (1.38, 0.70), (1.2, 0.34)], 0.1)), rubber, 0.007, 0.003, (1, -1))
    ploughshare(parts["hull"], mats["ext_dark_steel"], 8.55)
    power, control = make_group("power_end", parent=root), make_group("control_end", parent=root)
    band = [(5.52, 2.02), (5.60, 2.30), (6.0, 2.58), (6.8, 2.78), (7.6, CR220J_BAND[1]), (REAR, CR220J_BAND[1]), (REAR, CR220J_BAND[0]), (5.70, CR220J_BAND[0])]
    skin.decal("window_band", skin.side(straight(band, 0.3)), dark, 0.010, (1, -1))
    skin.decal("line", skin.side(straight([(3.9, 1.72), (6.4, CR220J_LINE[1]), (REAR, CR220J_LINE[1]), (REAR, CR220J_LINE[0]), (6.4, CR220J_LINE[0])], 0.3)), blue, 0.010, (1, -1))
    ends = {"power": Skin(body, power), "control": Skin(body, control)}
    for side, _ in parts["walls"]:
        # Locomotive: two doors, blue shoulder with its cooling grilles, no windows.
        for u in (8.5, 17.2):
            cab_door(ends["power"], side, TIP - u, 2.06, 0.64, 1.86, rubber)
            for du in (-0.42, 0.42):
                grab(body, power, side, TIP - u - du, 1.30, 2.70, mats["ext_ivory"])
        for i in range(5):
            u = 7.3 + 1.42 * i
            ends["power"].decal("grille", panel_outline(skin, TIP - u, 3.585, 1.26, 0.27, 0.03), dark, 0.014, (side,))
            for r in range(5):
                y = 3.49 + 0.047 * r
                ends["power"].line("fin", skin.side([(u - 0.6, y), (u, y), (u + 0.6, y)]), mats["ext_dark_steel"], 0.007, 0.017, (side,), 0.7)
        lettering(body, power, "FXD3D-J0001", side, 1.33, 1.6, 0.17, dark, bold=0.004)
        for j in range(5):
            add_box("transformer_panel", (0.047, 0.452, 0.755), (side * 1.259, 0.58, -2.29 + j * 0.795), material=dark, parent=power, bevel=0.014)
        three_axle_truck(power, side, mats)
        # Control car: the windows and doors of the coaches.
        for z in BAYS[:5]:
            flush_pane(ends["control"], side, z - 0.35, 2.34, 1.48, 0.76, 0.12, mats["cab_night_glass"], rubber)
        cab_door(ends["control"], side, -7.0 - 0.95, 2.09, 0.84, 1.90, rubber, mats["cab_night_glass"], (0.42, 0.64, 0.34))
        cab_door(ends["control"], side, TIP - 7.6, 2.09, 0.66, 1.86, rubber, mats["cab_night_glass"], (0.30, 0.52, 0.38))
        kai_lettering(body, control, side, 3.12, -0.35, 0.36, 0.62, dark)
        lettering(body, control, "CR", side, 1.36, -4.0, 0.24, blue, 0.35, 0.012)
        lettering(body, control, "CR220J", side, 1.34, 1.9, 0.17, dark, bold=0.004)
        for j in range(4):
            add_box("equipment_case", (0.44, 0.40, 1.1), (side * 1.16, 0.60, -2.4 + j * 1.25), material=mats["ext_dark_steel"], parent=control, bevel=0.02)
    roof_deck(body, parts["roof"], mats, ((-2.2, 0.0), (-4.4, -2.5)), 1.4)
    pantograph(parts["panto"], mats, -6.6, body.crown, paint("#b3282d", "liv_collector", 0.4, 0.2))


def three_axle_truck(parent, side, mats):
    steel, wheel = mats["ext_dark_steel"], mats["ext_wheel_steel"]
    x = side * 1.038
    for z in CR220J_TRUCKS:
        add_box("three_axle_frame", (0.14, 0.21, 3.84), (x, 0.648, z), material=steel, parent=parent, bevel=0.034)
        for offset in (-1.60, 0, 1.60):
            add_box("bearing_guide", (0.15, 0.27, 0.285), (x, 0.514, z + offset), material=mats["cast_iron"], parent=parent, bevel=0.018)
            add_cylinder("cap", 0.088, 0.077, (x + side * 0.094, 0.44, z + offset), rot=(0, 0, math.pi / 2), segments=12, material=wheel, parent=parent)
            for j in (-1, 1):
                add_tube("spring", [(x + 0.07 * math.sin(a * 0.77), 0.45 + a * 0.014, z + offset + j * 0.25 + 0.07 * math.cos(a * 0.77)) for a in range(24)],
                         radius=0.014, radial_segments=5, material=wheel, parent=parent)


FLAGSHIP_CABS = {"giruno": cab_giruno, "avelia": cab_avelia, "inoui": cab_inoui, "cr220j": cab_cr220j}
