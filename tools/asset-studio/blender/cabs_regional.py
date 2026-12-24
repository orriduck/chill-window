"""Cabs of the CR400BF, the E5, the first Acela and the TGV Lyria."""

import math

from foundry_common import (
    add_box,
    add_cylinder,
    add_loft,
    add_tube,
)
from train_body import (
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
    oval,
    paint,
    panel_outline,
    pantograph,
    pchip,
    railway_badge,
    roof_deck,
    skirt_joints,
    smooth,
    straight,
    wiper,
)

# ---------------------------------------------------------------- CR400BF


BF_BAND = (1.80, 2.78)
BF_STRIPES = ((1.70, 1.76), (1.52, 1.56))


def cab_cr400bf(root, parts, mats):
    body = Body("cr400bf")
    skin = Skin(body, parts["hull"])
    white, dark, gold = mats["ext_slate"], mats["ext_slate_dark"], mats["ext_swiss_red"]
    glass, rubber = mats["driver_glass"], mats["ext_rubber"]
    skin.hull([white], [], 96)
    # The black mask runs from the badge over the windscreen to a rounded end on the roof.
    edge = curve([(0.36, 1.53), (0.75, 1.68), (1.40, 1.86), (2.15, 2.10), (2.89, 2.32), (3.63, 2.56), (4.38, 2.82),
                  (5.12, 3.08), (5.86, 3.33), (6.42, 3.51), (6.72, 3.63)], 0.14)
    rim = skin.side(edge)
    rim = skin.top(curve([(0.34, 0.20), (0.50, 0.36), (0.80, 0.56), (1.15, 0.78)], 0.12)) + rim[next(i for i, (u, _) in enumerate(edge) if u > 1.45):]
    front = [(0.28, 0.0), (0.29, 0.07)]
    back = [(6.84, rim[-1][1] * 0.55), (6.88, 0.0)]
    mask = skin.mirrored(front + rim + back)
    wide = skin.mirrored([(0.235, 0.0), (0.245, 0.10)] + [(u - 0.03 * (u < 0.6), a + 0.05) for u, a in rim] + [(6.93, rim[-1][1] * 0.6), (6.98, 0.0)])
    skin.decal("mask_edge", wide, gold, 0.008)
    skin.decal("mask", mask, dark, 0.017)
    skin.decal("windscreen_seal", skin.mirrored(skin.top(curve([(1.28, 0.0), (1.33, 0.40), (1.58, 0.68), (2.2, 0.83), (3.1, 0.88), (3.9, 0.76), (4.25, 0.46), (4.34, 0.0)]))),
               rubber, 0.026)
    skin.decal("windscreen", skin.mirrored(skin.top(curve([(1.36, 0.0), (1.41, 0.38), (1.64, 0.62), (2.2, 0.77), (3.1, 0.82), (3.84, 0.70), (4.16, 0.42), (4.25, 0.0)]))),
               glass, 0.036)
    wiper(skin, 1.36, 0.05, 2.45, 0.42, rubber)
    wiper(skin, 1.36, -0.05, 2.45, -0.42, rubber)
    # Badge ring on the tip of the mask.
    railway_badge(skin, 0.72, gold, 0.12)
    nose_split(skin, 0.12, 0.34, rubber)
    # White lamps low in the mask, a red strip along its edge behind them.
    pocket = skin.side(curve([(1.62, 2.02), (2.15, 2.18), (2.62, 2.33), (2.74, 2.45), (2.45, 2.48), (2.02, 2.33), (1.68, 2.13)], 0.1, closed=True))
    skin.decal("headlight_pocket", pocket, mats["ext_ivory"], 0.028, (1, -1))
    for u, y, r in ((2.42, 2.36, 0.088), (2.12, 2.24, 0.070), (1.87, 2.14, 0.052)):
        a = body.angle_at_height(u, y)
        lamp(skin, u, a, r, mats["headlamp_lens" if r > 0.08 else "headlamp_white"], 0.040)
    red = curve([(2.86, 2.40), (3.55, 2.61), (4.30, 2.86), (5.05, 3.12), (5.65, 3.33)], 0.12)
    low = skin.side(red)
    skin.decal("tail_strip", low + [(u, a - 0.040) for u, a in reversed(low)], mats["taillamp_red"], 0.030, (1, -1))
    # Coupler cover.
    hatch = skin.side(curve([(0.16, 1.50), (0.33, 1.36), (0.42, 1.10), (0.42, 0.86), (0.36, 0.70)], 0.08))
    skin.line("hatch_joint", [(0.12, 0.0)] + hatch, rubber, 0.007, 0.006, (1, -1))
    skin.line("nose_joint", skin.side(straight([(1.22, 1.72), (1.21, 1.30), (1.20, 0.80), (1.18, 0.45)], 0.08, False)), rubber, 0.007, 0.006, (1, -1))
    # The gold flash and the quarter light inside it.
    flash = [(1.62, 1.55), (2.12, 1.86), (2.72, 2.10), (3.60, 2.33), (4.35, 2.50), (4.98, 2.62), (4.62, 2.36), (4.25, 2.02),
             (3.92, 1.76), (3.55, 1.62), (3.05, 1.56), (2.3, 1.55)]
    skin.decal("flash", skin.side(straight(flash)), gold, 0.010, (1, -1))
    pane = [(2.34, 1.83), (2.62, 2.02), (3.18, 2.19), (3.78, 2.30), (4.02, 2.28), (4.02, 2.10), (3.80, 1.84), (3.48, 1.68), (3.05, 1.63), (2.60, 1.68)]
    skin.decal("quarter_frame", skin.side(curve(pane, 0.1, True)), rubber, 0.020, (1, -1))
    inner = [(3.22 + (u - 3.22) * 0.80, 1.94 + (y - 1.94) * 0.76) for u, y in pane]
    skin.decal("quarter_light", skin.side(curve(inner, 0.1, True)), glass, 0.030, (1, -1))
    # Window band and the two gold lines, at the heights of the coaches behind.
    low, high = BF_BAND
    band = [(4.02, low), (4.42, 2.20), (4.78, 2.56), (5.02, 2.72), (5.30, high)]
    skin.decal("window_band", skin.side(straight(band + [(REAR, high), (REAR, low)], 0.3)), dark, 0.010, (1, -1))
    skin.decal("line", skin.side(straight([(4.0, BF_STRIPES[0][0]), (4.03, BF_STRIPES[0][1]), (REAR, BF_STRIPES[0][1]), (REAR, BF_STRIPES[0][0])], 0.3)),
               gold, 0.010, (1, -1))
    skin.decal("line", skin.side(straight([(1.75, 1.45), (4.6, BF_STRIPES[1][1]), (REAR, BF_STRIPES[1][1]), (REAR, BF_STRIPES[1][0]), (4.6, BF_STRIPES[1][0])], 0.3)),
               gold, 0.010, (1, -1))
    for side, wall in parts["walls"]:
        for z in (3.62, 1.98, -2.2, -4.4, -6.6):
            flush_pane(skin, side, z, 2.28, 1.22 if z > 0 else 1.46, 0.74, 0.13, mats["cab_night_glass"], rubber)
        cab_door(skin, side, 0.42, 2.03, 0.84, 1.96, rubber, mats["cab_night_glass"], (0.42, 0.66, 0.38))
        kai_lettering(body, wall, side, 3.12, -2.05, 0.36, 0.62, dark)
        lettering(body, wall, "CR", side, 2.29, -8.12, 0.30, mats["ext_ivory"], 0.35, 0.012)
        lettering(body, wall, "CR400BF", side, 1.33, 1.95, 0.17, dark, bold=0.004)
        add_box("destination", (0.02, 0.16, 0.50), (side * (body.half_width(3.1) - 0.005), 3.10, -0.85), material=dark, parent=wall, bevel=0.01)
        for z in (2.7, 0.9, -1.1, -3.0):
            for i in range(7):
                add_box("vent", (0.02, 0.24, 0.035), (side * (body.half_width(0.62) - 0.006), 0.62, z + i * 0.07), material=mats["ext_dark_steel"], parent=wall, bevel=0)
        skirt_joints(body, wall, side, mats, (2.95, 1.2, -0.6, -2.4, -4.0), 1.04)
    roof_deck(body, parts["roof"], mats, ((-0.6, 0.5), (-2.2, -0.9)), 1.3)
    pantograph(parts["panto"], mats, -5.6, body.crown, mats["ext_dark_steel"])


# ---------------------------------------------------------------- E5


E5_BELT = (1.76, 1.87)


def cab_e5(root, parts, mats):
    body = Body("e5")
    skin = Skin(body, parts["hull"])
    green, white, pink = mats["ext_slate"], mats["ext_swiss_white"], mats["ext_swiss_red"]
    glass, rubber = mats["driver_glass"], mats["ext_rubber"]
    # Green over white. The white shoulder rises behind the bill, the pink line grows along its edge.
    edge = [(0, 1.16), (1.2, 1.18), (2.3, 1.19), (2.9, 1.23), (3.4, 1.38), (4.0, 1.53), (5.0, 1.65), (6.5, 1.71), (8.5, 1.75), (10.4, E5_BELT[0])]
    width = [(0, 0.008), (3.3, 0.010), (4.2, 0.05), (5.6, 0.10), (10.4, E5_BELT[1] - E5_BELT[0])]
    skin.hull([green, pink, white], [lambda u, x: pchip(edge, u, 1) + pchip(width, u, 1), lambda u, x: pchip(edge, u, 1)], 96)
    # Nose cover joint: an oval round the bill.
    oval_ = [(1.18, 0.0), (1.14, 0.5), (1.02, 1.0), (0.86, 1.4), (0.80, 1.62), (0.86, 1.95), (1.02, 2.4), (1.12, 2.8), (1.14, math.pi)]
    skin.line("nose_joint", curve(oval_, 0.06), rubber, 0.007, 0.006, (1, -1))
    # Windscreen in the canopy, with the lamp bar behind its upper edge.
    screen = [(4.36, 0.0), (4.38, 0.24), (4.50, 0.46), (4.80, 0.68), (5.25, 0.84), (5.80, 0.93), (6.20, 0.92), (6.36, 0.82), (6.28, 0.62), (6.10, 0.36), (6.03, 0.0)]
    skin.decal("windscreen_seal", skin.mirrored(skin.top(curve(screen, 0.12))), rubber, 0.012)
    skin.decal("windscreen", skin.mirrored(skin.top(curve([(5.26 + (u - 5.26) * 0.95, x * 0.95) for u, x in screen], 0.12))), glass, 0.022)
    for x in (0.10, 0.27):
        lamp(skin, 5.72, body.angle_at_width(5.72, x), 0.062, mats["headlamp_white"], 0.030)
    lamp(skin, 5.86, body.angle_at_width(5.86, 0.52), 0.055, mats["taillamp_red"], 0.030, stretch=0.7)
    wiper(skin, 4.42, 0.04, 5.15, 0.30, rubber)
    wiper(skin, 4.42, -0.04, 5.15, -0.30, rubber)
    # Snow plough lip under the bill.
    lip = [(math.cos(i * math.pi / 14), max(0.0, math.sin(i * math.pi / 14)) ** 0.55) for i in range(15)]
    add_loft("plough", [[(x * w, 0.56 - y * d, z) for x, y in lip] for z, w, d in
                        ((8.02, 0.30, 0.02), (7.86, 0.62, 0.20), (7.55, 0.84, 0.33), (7.0, 1.02, 0.37), (6.2, 1.12, 0.37), (5.2, 1.18, 0.34))],
             closed_ring=False, material=white, parent=parts["hull"])
    add_box("plough_slot", (0.62, 0.17, 0.30), (0, 0.33, 7.66), material=mats["ext_dark_steel"], parent=parts["hull"], bevel=0.04)
    for side, wall in parts["walls"]:
        for z, w, h in ((-0.35, 0.50, 1.94), (-1.62, 0.78, 1.96)):
            cab_door(skin, side, z, 2.02, w, h, rubber, mats["cab_night_glass"], (0.30, 0.56, 0.42))
        for i in range(6):
            flush_pane(skin, side, -2.75 - 1.1 * i, 2.32, 0.60, 0.64, 0.16, mats["cab_night_glass"], mats["ext_ivory"], 0.022)
        grab(body, wall, side, 0.02, 1.35, 1.95, mats["ext_ivory"])
        e5_mark(body, wall, side, 2.62, -7.95 if side > 0 else -7.95, mats)
        for z in (-0.6, -2.4, -4.0):
            for i in range(8):
                add_box("vent", (0.02, 0.26, 0.03), (side * (body.half_width(0.60) - 0.006), 0.60, z + i * 0.065), material=mats["ext_dark_steel"], parent=wall, bevel=0)
        skirt_joints(body, wall, side, mats, (1.4, -0.2, -2.0, -3.6, -4.4), 0.98)
    roof_deck(body, parts["roof"], mats, ((-2.4, -1.2),), 1.2, "ext_slate")
    pantograph(parts["panto"], mats, -5.6, body.crown, paint("#c5262e", "liv_collector", 0.4, 0.2), plates=mats["ext_ivory"])


def e5_mark(body, parent, side, y, z, mats):
    """The peregrine: a body with two swept wings."""
    silver = mats["ext_ivory"]
    shapes = [
        [(-0.40, -0.06), (-0.05, 0.05), (0.30, 0.03), (0.44, -0.02), (0.26, -0.06), (-0.05, -0.05)],
        [(-0.02, 0.04), (-0.30, 0.20), (-0.44, 0.34), (-0.12, 0.27), (0.18, 0.06)],
        [(0.00, -0.05), (-0.20, -0.16), (-0.30, -0.30), (-0.02, -0.22), (0.16, -0.06)],
    ]
    for shape in shapes:
        flat_side(body, parent, "peregrine", curve([(z + a, y + b) for a, b in shape], 0.08, True), side, silver)


# ---------------------------------------------------------------- Acela


ACELA_SILL = 1.02


def cab_acela(root, parts, mats):
    body = Body("acela")
    skin = Skin(body, parts["hull"])
    silver, dark, blue = mats["ext_slate"], mats["ext_slate_dark"], mats["ext_swiss_red"]
    red, teal = paint("#d3202c", "liv_red"), paint("#2fa3cf", "liv_teal")
    grey = paint("#5f6b78", "liv_cab_grey", 0.3, 0.3)
    glass, rubber = mats["driver_glass"], mats["ext_rubber"]
    sill = [(0, 0.97), (0.4, 0.95), (1.2, 0.95), (3.0, 0.99), (5.0, ACELA_SILL)]
    skin.hull([silver, red, dark], [lambda u, x: pchip(sill, u, 1) + 0.045, lambda u, x: pchip(sill, u, 1)], 96)
    # The dark cab roof, then the blue visor that hangs under the windscreen like a smile.
    roof_edge = skin.side(curve([(1.95, 2.30), (2.65, 2.42), (3.35, 2.55), (4.00, 2.82), (4.50, 3.24), (4.95, 3.58), (5.35, 3.86)], 0.12))
    skin.decal("cab_roof", skin.mirrored([(1.80, 0.0), (1.82, 0.45)] + roof_edge + [(5.60, 0.42), (5.68, 0.0)]), grey, 0.009)
    visor = skin.side(curve([(1.42, 2.06), (2.05, 2.02), (2.70, 2.12), (3.30, 2.36), (3.85, 2.78), (4.22, 3.05)], 0.12))
    upper = skin.side(curve([(4.10, 2.96), (3.42, 2.68), (2.72, 2.54), (2.20, 2.42)], 0.12))
    skin.decal("visor", skin.mirrored([(1.18, 0.0), (1.20, 0.45)] + visor + upper + [(2.02, 0.50), (1.99, 0.0)]), blue, 0.014)
    # Two flat windscreens with a centre post, and two quarter lights on each side.
    for name, grow, material, offset in (("windscreen_seal", 0.035, rubber, 0.020), ("windscreen", 0.0, glass, 0.030)):
        pane = skin.top(straight([(2.06 - grow, 0.045 - grow), (2.06 - grow, 0.80 + grow), (3.12 + grow, 0.70 + grow), (3.12 + grow, 0.045 - grow)], 0.12))
        skin.decal(name, pane, material, offset, (1, -1))
        for quad in ([(3.10, 2.72), (3.50, 2.74), (3.62, 3.20), (3.30, 3.12)], [(3.62, 2.76), (4.02, 2.92), (4.24, 3.30), (3.98, 3.42), (3.76, 3.24)]):
            cu, cy = (sum(p[k] for p in quad) / len(quad) for k in (0, 1))
            wide = [(u + math.copysign(grow, u - cu), y + math.copysign(grow, y - cy)) for u, y in quad]
            skin.decal("quarter", skin.side(straight(wide, 0.12)), material, offset, (1, -1))
    wiper(skin, 2.08, 0.10, 2.75, 0.36, rubber)
    wiper(skin, 2.08, -0.10, 2.75, -0.36, rubber)
    for x in (0.19, 0.56):
        a = body.angle_at_width(1.64, x)
        lamp(skin, 1.64, a, 0.125, mats["ext_ivory"], 0.022, name="bezel")
        lamp(skin, 1.64, a, 0.098, dark, 0.027, name="bezel")
        lamp(skin, 1.64, a, 0.080, mats["headlamp_lens" if x > 0.5 else "headlamp_white"], 0.032)
    # Coupler cover and the low marker lamps.
    cover = [(0.98, 0.0), (0.98, 0.50), (0.93, 0.78), (0.80, 1.05), (0.62, 1.40), (0.52, 1.75), (0.46, 2.1)]
    skin.line("hatch_joint", curve(cover, 0.06), rubber, 0.007, 0.006, (1, -1))
    marker = skin.side(curve([(0.70, 1.10), (1.02, 1.12), (1.20, 1.22), (0.98, 1.36), (0.74, 1.28)], 0.08, True))
    skin.decal("marker_frame", marker, dark, 0.012, (1, -1))
    lamp(skin, 0.90, body.angle_at_height(0.90, 1.21), 0.055, mats["headlamp_white"], 0.024)
    front_text(skin, parts["hull"], "2030", 3.50, 0.0, 0.30, mats["ext_ivory"])
    front_text(skin, parts["hull"], "AMTRAK", 0.62, 0.0, 0.16, blue, 0.006)
    add_loft("plough", [[(x, y, z) for x, y in ((-w, 0.20), (w, 0.20), (w, 0.62), (-w, 0.62))] for z, w in ((8.86, 0.86), (8.5, 1.10), (7.0, 1.14))],
             material=mats["ext_dark_steel"], parent=parts["hull"])
    for side, wall in parts["walls"]:
        # Cab door between two deep handrail wells.
        cab_door(skin, side, 3.62, 2.16, 0.62, 1.96, mats["ext_dark_steel"], glass, (0.34, 0.34, 0.42))
        for z in (3.12, 4.12):
            add_box("rail_well", (0.03, 1.34, 0.11), (side * (body.half_width(2.0) - 0.006), 2.0, z), material=dark, parent=wall, bevel=0.01)
            grab(body, wall, side, z, 1.42, 2.58, mats["ext_ivory"])
        for i in range(3):
            add_box("step", (0.10, 0.035, 0.52), (side * 1.42, 0.52 + 0.20 * i, 3.62), material=mats["ext_ivory"], parent=wall, bevel=0.005)
        # The long ribbed air intake.
        skin.decal("intake", panel_outline(skin, -0.30, 2.36, 6.0, 1.02, 0.03), mats["ext_dark_steel"], 0.014, (side,))
        for i in range(60):
            skin.decal("rib", panel_outline(skin, -3.22 + i * 0.099, 2.36, 0.03, 0.98, 0.004), mats["ext_slate_dark"], 0.020, (side,))
        add_tube("cant_rail", [(side * (body.half_width(3.36) + 0.004), 3.36, z) for z in (4.4, -8.95)], radius=0.018, radial_segments=6,
                 material=mats["ext_ivory"], parent=wall)
        for blade in feathers(-5.35, 2.02, 1.18, side * -1):
            flat_side(body, wall, "blade", blade, side, teal)
        lettering(body, wall, "acela", side, 1.72, -7.45, 0.92, blue)
        for blade in feathers(5.18, 2.04, 0.27, side * -1):
            zs = [(TIP - z, y) for z, y in blade]
            skin.decal("blade", skin.side(zs), teal, 0.012, (side,))
        nose_text(skin, wall, "acela", side, TIP - 5.18, 1.64, 0.24, dark, 0.018)
        lettering(body, wall, "2030", side, 1.38, 1.6, 0.34, dark)
        lettering(body, wall, "AMTRAK", side, 1.36, -1.4, 0.15, blue, bold=0.004)
        for z in (-0.2, -1.9):
            add_box("battery_box", (0.42, 0.42, 1.5), (side * 1.12, 0.62, z), material=mats["ext_dark_steel"], parent=wall, bevel=0.02)
    # Blue roof spine with the resistor grid, cooling hatches and the red collector.
    roof = parts["roof"]
    add_box("spine", (1.62, 0.16, 11.6), (0, body.crown + 0.03, -2.6), material=blue, parent=roof, bevel=0.06)
    for i in range(9):
        add_box("hatch", (1.30, 0.03, 0.42), (0, body.crown + 0.115, 2.6 - i * 0.56), material=mats["ext_dark_steel"], parent=roof, bevel=0.008)
    for x in (-0.62, 0.62):
        add_tube("bus_bar", [(x, body.crown + 0.24, 1.9), (x, body.crown + 0.24, -4.2)], radius=0.016, radial_segments=6, material=mats["ext_copper"], parent=roof)
        for i in range(5):
            add_cylinder("insulator", 0.05, 0.16, (x, body.crown + 0.17, 1.8 - i * 1.45), segments=10, material=mats["ext_ceramic"], parent=roof)
    pantograph(parts["panto"], mats, -5.9, body.crown + 0.10, paint("#b3282d", "liv_collector", 0.4, 0.2))


# ---------------------------------------------------------------- TGV Lyria


LYRIA_STRIPE = (2.50, 2.60)


def cab_lyria(root, parts, mats):
    body = Body("lyria")
    skin = Skin(body, parts["hull"])
    white, red, dark, grey = mats["ext_swiss_white"], mats["ext_swiss_red"], mats["ext_slate_dark"], mats["ext_slate"]
    steel, glass, rubber = mats["ext_dark_steel"], mats["driver_glass"], mats["ext_rubber"]
    plum = paint("#c4245c", "liv_magenta")
    skirt = [(0, 0.86), (0.5, 0.66), (3.2, 0.66), (4.0, 1.06), (REAR, 1.06)]
    skin.hull([white, white, steel], [lambda u, x: min(3.60, pchip(body.keys, u, 1) * 0.84), lambda u, x: pchip(skirt, u, 1)], 96,
              (5.0, [grey, red, steel]))
    # Dark face from the lamps over the windscreen to the roof, with the red blade on its edge.
    side_edge = skin.side(curve([(0.78, 1.74), (1.35, 2.02), (1.95, 2.42), (2.65, 2.90), (3.40, 3.38), (4.20, 3.78), (5.10, 4.04)], 0.13))
    face = curve([(0.10, 0.0), (0.112, 0.30), (0.17, 0.60), (0.32, 0.84), (0.52, 0.93), side_edge[0]], 0.06)[:-1] + side_edge + [(5.75, 0.36), (5.95, 0.0)]
    last = len(side_edge) - 1
    blade = [(u, a + 0.03 + 0.17 * smooth(i / last * 9) * (1 - i / last) ** 0.7) for i, (u, a) in enumerate(side_edge)]
    skin.decal("red_blade", side_edge + blade[::-1], red, 0.009, (1, -1))
    skin.decal("dark_face", skin.mirrored(face), dark, 0.016)
    skin.line("face_edge", side_edge, plum, 0.012, 0.018, (1, -1))
    for name, grow, material, offset in (("windscreen_seal", 0.04, rubber, 0.024), ("windscreen", 0, glass, 0.036)):
        screen = [(1.86 - grow, 0.0), (1.87 - grow, 0.60 + grow), (1.98, 0.76 + grow), (3.36, 0.66 + grow), (3.52 + grow, 0.52 + grow), (3.55 + grow, 0.0)]
        skin.decal(name, skin.mirrored(skin.top(straight(screen, 0.12, closed=False))), material, offset)
    skin.decal("destination", skin.mirrored(skin.top([(4.02, 0.0), (4.02, 0.24), (4.42, 0.24), (4.42, 0.0)])), glass, 0.026)
    wiper(skin, 1.90, -0.06, 2.75, 0.18, rubber)
    # Lamp strip with the grille between the clusters.
    strip = skin.top(curve([(0.64, 0.42), (0.64, 0.80), (0.74, 1.00), (0.88, 0.98), (0.88, 0.70), (0.86, 0.42)], 0.1, True))
    skin.decal("headlight_pocket", strip, mats["ext_ivory"], 0.024, (1, -1))
    for x, r in ((0.55, 0.080), (0.80, 0.088)):
        lamp(skin, 0.76, body.angle_at_width(0.76, x), r, mats["headlamp_lens" if x < 0.6 else "headlamp_white"], 0.036)
    for i in range(9):
        x = -0.30 + 0.075 * i
        a = math.copysign(body.angle_at_width(0.70, abs(x)), x) if abs(x) > 1e-6 else 0
        b = math.copysign(body.angle_at_width(0.90, abs(x)), x) if abs(x) > 1e-6 else 0
        skin.line("grille", [(0.62, a), (0.76, (a + b) / 2), (0.92, b)], steel, 0.011, 0.024)
    # Coupler doors and the panels on the nose.
    skin.line("hatch_joint", skin.side(curve([(0.52, 1.60), (0.70, 1.36), (0.76, 1.02), (0.70, 0.74), (0.56, 0.56)], 0.06)), rubber, 0.007, 0.006, (1, -1))
    nose_split(skin, 0.50, 0.50, rubber)
    skin.line("service_panel", skin.side(straight([(1.72, 1.02), (1.72, 1.62), (2.02, 1.96), (2.34, 1.92), (2.52, 1.40), (2.50, 1.02)], 0.1)), rubber, 0.007, 0.006, (1, -1))
    quarter = [(3.74, 2.72), (3.90, 3.12), (4.10, 3.20), (4.46, 3.02), (4.42, 2.62), (4.00, 2.54)]
    skin.decal("quarter_frame", skin.side(straight(quarter, 0.1)), rubber, 0.014, (1, -1))
    skin.decal("quarter_light", skin.side(straight([(4.10 + (u - 4.10) * 0.84, 2.87 + (y - 2.87) * 0.84) for u, y in quarter], 0.1)), glass, 0.024, (1, -1))
    add_loft("obstacle_guard", [[(x, y, z) for x, y in ((-w, 0.20), (w, 0.20), (w, 0.50), (-w, 0.50))] for z, w in ((8.72, 0.72), (8.36, 1.12), (7.3, 1.26), (6.6, 1.28))],
             material=steel, parent=parts["hull"])
    # The screen of dots where the white turns red.
    for row in range(17):
        for col in range(4):
            r = 0.045 - 0.009 * col
            y = 1.16 + 0.145 * row + 0.07 * (col % 2)
            u = 4.97 - 0.105 * col
            a = body.angle_at_height(u, y)
            skin.decal("dot", oval(u, a, r, r / 1.3, 6), red, 0.010, (1, -1))
    for side, wall in parts["walls"]:
        skin.decal("machine_panel", panel_outline(skin, -2.75, 2.20, 10.4, 1.10, 0.03), dark, 0.016, (side,))
        for z in (-7.9, -5.85, -3.8, -1.75, 0.3, 2.35):
            skin.decal("panel_joint", panel_outline(skin, z, 2.20, 0.014, 1.08, 0.002), rubber, 0.021, (side,))
        cab_door(skin, side, 3.62, 2.12, 0.66, 1.98, rubber, None, leaf=red)
        for z in (3.20, 4.06):
            grab(body, wall, side, z, 1.36, 2.98, mats["ext_ivory"])
        for i in range(3):
            add_box("step", (0.10, 0.035, 0.52), (side * 1.42, 0.52 + 0.20 * i, 3.62), material=mats["ext_ivory"], parent=wall, bevel=0.005)
        for k in range(8):
            z = 2.35 - k * 0.92
            xx = body.half_width(3.72)
            add_box("intake", (0.05, 0.40, 0.80), (side * (xx - 0.004), 3.74, z), rot=(0, 0, side * 0.12), material=dark, parent=wall, bevel=0.01)
            for r in range(5):
                add_box("louvre", (0.05, 0.022, 0.78), (side * (body.half_width(3.58 + r * 0.075) + 0.02), 3.59 + r * 0.075, z), material=steel, parent=wall, bevel=0)
        lettering(body, wall, "France <> Suisse", side, 3.10, -0.4, 0.62, white, bold=-0.004)
        lettering(body, wall, "Schweiz <> Frankreich", side, 1.36, -5.4, 0.36, white, bold=-0.003)
        tag = [(4.96, 1.78), (4.96, 2.40), (6.04, 2.40), (6.04, 1.78)]
        skin.decal("lyria_tag", skin.side(straight([(TIP - z, y) for z, y in tag], 0.15)), red, 0.012, (side,))
        nose_text(skin, wall, "TGV Lyria", side, TIP - 5.50, 2.09, 0.235, white)
        nose_text(skin, wall, "4727", side, TIP - 6.75, 1.62, 0.19, dark, 0.016)
        for i in range(5):
            add_box("equipment_case", (0.50, 0.44, 1.02), (side * 1.12, 0.62, -2.7 + i * 1.06), material=steel, parent=wall, bevel=0.02)
    roof_deck(body, parts["roof"], mats, ((-1.6, 0.4), (-4.0, -2.0)), 1.5)
    pantograph(parts["panto"], mats, -6.0, body.crown, mats["ext_dark_steel"])
