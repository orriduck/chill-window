"""Sleeper EMUs. Cab and window landmarks are listed in player-fleet.md."""
import math

from foundry_common import add_box, add_cylinder, add_loft, add_tube, finalize_bmesh, make_group
from train_body import (BAYS, TIP, Body, Skin, cab_door, curve, flush_pane, grab, lamp,
                        lettering, nose_split, outline_text, oval, paint, pantograph,
                        railway_badge, roof_deck, smooth, straight, wiper)


def sunrise(root, parts, m):
    body = Body("jr285")
    hull = parts["hull"]
    skin = Skin(body, hull)
    cream, red, black = m["ext_slate"], m["ext_swiss_red"], m["ext_rubber"]
    gold, steel = paint("#a47c3a", "liv_pin"), m["ext_ivory"]
    glass = m["driver_glass"]
    # The red upper panel stops behind the crew door. The skirt lip ends there too.
    skin.hull([cream, cream, cream, red], [lambda u, x: 2.425, lambda u, x: 2.38, lambda u, x: 1.02],
              88, tail=(3.28, [red, gold, cream, cream]))
    # A high pair of raked screens above a full-height coupling door.
    for side, wall in parts["walls"]:
        wind = [(0.24, .014), (.25, .64), (.34, .86), (.65, .87),
                (1.06, .77), (1.10, .52), (.99, .014)]
        skin.decal("windscreen", straight(wind), glass, .025, (side,))
        skin.decal("quarter", skin.side(curve([(1.03, 3.43), (1.37, 3.75), (1.96, 3.47)], .08, True)), glass, .022, (side,))
        wiper(skin, .25, side * .14, .62, side * .54, black)
        cab_door(skin, side, 7.24, 2.05, .60, 1.91, black, glass, (.22, .70, .31))
        grab(body, wall, side, 7.0, 1.46, 1.90, steel)
        for i in range(8):
            half = .42 * math.sqrt(1 - ((i - 3.5) / 4.2)**2)
            skin.decal("sun", skin.side(oval(2.92, 2.98 - .052*i, half*.72, .022 - i*.002, 14, 3)), red, .024, (side,))
        lettering(body, wall, "SUNRISE EXPRESS", side, 2.49, 6.69, .091, gold)
        for z in BAYS[1:-1]:
            for y, h in ((1.39, .69), (3.12, .84)):
                flush_pane(skin, side, z, y, 1.34, h, .062, glass, black)
        flush_pane(skin, side, -6.35, 2.30, .72, .82, .06, glass, black)
        cab_door(skin, side, -8.24, 2.06, .83, 1.9, black, glass, (.30, .45, .43))
        # Circular twin lamps and a narrow recessed marker below.
        for x in (.925, 1.165):
            for r, mat, lift in ((.122, black, .018), (.092, steel, .024), (.073, m["headlamp_white"], .033)):
                skin.front("projector", oval(side*x, 1.37, r, r, 20), mat, lift)
        skin.front("marker", oval(side*1.05, 1.15, .25, .041, 18, 6), black, .021)
        # Split red snowplough around the exposed coupling head.
        rings = [[(side*x, y, TIP-u) for x, u in ((.39, d), (1.04, d), (1.30, d+.28),
                                                  (1.37, 1.32), (.40, 1.32))]
                 for y, d in ((.23, .16), (.29, .18), (.42, .34), (.81, .31))]
        add_loft("pilot", rings, material=red, parent=hull)
    for width, depth, mat, lift in ((.129, .076, gold, .02), (.104, .053, glass, .029)):
        top = skin.top([(1.118+depth*math.cos(a), width*math.sin(a)) for a in (math.pi*i/14 for i in range(15))])
        skin.decal("upper_marker", skin.mirrored(top), mat, lift)
    for x in (-.68, 0, .68):
        add_box("gangway_seam", (.009, 2.13, .006), (x, 2.12, TIP+.005), material=black, parent=hull)
    for y in (1.055, 3.185):
        add_box("gangway_seam", (1.36, .009, .006), (0, y, TIP+.005), material=black, parent=hull)
    for i in range(9):
        w = .77 * math.sqrt(1 - ((i-4)/4.65)**2)
        add_box("rising_sun", (w, .039-.0037*i, .009), (0, 2.89-i*.052, TIP+.013), material=red, parent=hull, bevel=.003)
    mark = outline_text("SUNRISE EXPRESS", .137, .001)
    for v in mark.verts:
        v.co = (v.co.x, 2.34+v.co.y, TIP+.018)
    finalize_bmesh("name", mark, gold, parent=hull, smooth=False, recalc_normals=False)
    add_box("coupling", (.43, .43, .81), (0, .69, TIP-.30), material=steel, parent=hull, bevel=.038)
    add_box("knuckle", (.17, .14, .20), (.075, .75, TIP+.06), material=black, parent=hull, bevel=.018)
    for y in (.37, .48):
        add_cylinder("socket", .055, .34, (0, y, TIP+.03), rot=(0, 0, math.pi/2), material=steel, parent=hull)
    roof_deck(body, parts["roof"], m, [(-8.6, -6.4)], 1.32)


def longitudinal(root, parts, m):
    body = Body("crh2e")
    skin = Skin(body, parts["hull"])
    white, band, blue = m["ext_slate"], m["ext_slate_dark"], m["ext_swiss_red"]
    glass, rubber = m["driver_glass"], m["ext_rubber"]
    grey = paint("#808b9b", "liv_brow", .27, .18)
    # The two ribbons converge on the cab side, where a diagonal white bar cuts them.
    def edge(y):
        return lambda u, x: 2.46 + (y - 2.46) * (1 - .48 * smooth((6.6-u)/3.0))
    shell = skin.hull([white] * 7 + [m["ext_ivory"]],
              [edge(y) for y in (3.46, 2.65, 2.32, 1.45, 1.30, 1.22, .99)], 88,
              tail=(3.67, [white, band, white, band, white, blue, white, m["ext_ivory"]]))
    # Keep the closed hull independent of the open white applique meshes.
    shell.name = "keep_crh2e_monocoque"
    mask = skin.side(curve([(.24, 1.55), (.75, 1.60), (1.70, 1.96), (2.92, 2.44),
                            (3.80, 2.80), (4.28, 3.16), (4.75, 3.67)], .09))
    skin.decal("slate_brow", skin.mirrored([(.10, 0), *mask, (4.82, 0)]), grey, .012)
    for grow, mat, lift in ((.07, rubber, .025), (0, glass, .034)):
        pane = skin.top(curve([(1.79-grow, 0), (1.86-grow, .52), (2.12, .72+grow),
                               (2.91, .79+grow), (3.20+grow, .47), (3.26+grow, 0)], .08))
        skin.decal("screen", skin.mirrored(pane), mat, lift)
    for side, wall in parts["walls"]:
        wiper(skin, 1.91, side*.12, 2.66, side*.46, rubber)
        # Ivory cheek rising from the centre fairing to the quarter light.
        cheek = [(.33, 1.56), (1.30, 1.50), (3.38, 1.87),
                 (5.47, 2.89), (5.63, 2.99), (5.49, 3.08), (5.30, 3.00), (3.55, 2.26),
                 (1.70, 1.75), (.64, 1.73), (.24, 1.61)]
        skin.decal("cheek", skin.side(straight(cheek, .09)), white, .022, (side,))
        skin.decal("quarter", skin.side(straight([(3.41, 2.57), (4.58, 2.92), (5.19, 2.90),
                                                   (4.92, 2.66), (3.82, 2.36)])), glass, .026, (side,))
        for u, a in ((1.11, .37), (1.34, .44)):
            lamp(skin, u, a, .114, rubber, .024, (side,), stretch=1.19)
            lamp(skin, u, a, .084, m["headlamp_white"], .031, (side,))
        lettering(body, wall, "CRH", side, 1.94, 2.77, .29, m["ext_swiss_white"], .26, .004)
        lettering(body, wall, "CRH2E-2463", side, 1.10, -5.8, .127, band)
        for z in [1.1, -1.1, -3.3, -5.5]:
            for y in (1.875, 3.05):
                flush_pane(skin, side, z, y, 1.40, .59, .10, glass, rubber, .026)
        cab_door(skin, side, -8.29, 2.09, .84, 1.91, rubber, glass, (.38, .62, .36), white)
    railway_badge(skin, .73, m["ext_ivory"], .11)
    nose_split(skin, 1.14, .56, rubber)
    roof_deck(body, parts["roof"], m, [(-8.8, -6.5)], 1.60, "ext_slate")



SLEEPERS = {"jr285": sunrise, "crh2e": longitudinal}


def sleeper_spec(model, m):
    body, accent, dark = m["ext_slate"], m["ext_swiss_red"], m["ext_slate_dark"]
    if model == "jr285":
        rooms = [(z, 1.34) for z in BAYS if abs(z) < 6]
        return dict(rows=[(1.39, .69, rooms), (3.12, .84, rooms), (2.26, .78, [(-6.6, .76), (6.6, .76)])],
                    liner=(.41, 3.85), radius=.062, gasket=m["ext_rubber"], door=(.30, .45),
                    paint=[(2.38, body), (2.425, paint("#a47c3a", "liv_pin")), (9, accent)])
    bays = [(z, 1.40) for z in BAYS]
    return dict(rows=[(1.875, .59, bays), (3.05, .59, bays)], liner=(1.08, 3.74), radius=.10,
                gasket=m["ext_rubber"], door=(.38, .62), leaf=body,
                paint=[(.99, m["ext_ivory"]), (1.22, body), (1.30, accent), (1.45, body),
                       (2.32, dark), (2.65, body), (3.46, dark), (9, body)])


def sleeper_equipment(model, roof, m, crown):
    # Only the powered intermediate cars raise collectors. Keep the assembly
    # separate so it follows that car's bogies on bends and reversals.
    raised = make_group("raised_collector", parent=roof.parent)
    pantograph(raised, m, -4.65 if model == "jr285" else -5.75, crown, m["ext_dark_steel"])
    if model == "jr285":
        for z in (-7.3, 7.3):
            add_box("vent", (1.34, .095, 1.80), (0, crown, z), material=m["ext_dark_steel"], parent=roof, bevel=.035)
            for i in range(9):
                add_box("blade", (1.17, .02, .058), (0, crown+.05, z-.62+.15*i), material=m["ext_ivory"], parent=roof)
    else:
        for x in (-.65, .65):
            add_box("duct", (.14, .072, 17.75), (x, crown-.01, 0), material=m["ext_slate"], parent=roof, bevel=.027)
        for z in (-8, 8):
            for x in (-.33, .33):
                add_cylinder("fan", .23, .054, (x, crown, z), material=m["ext_dark_steel"], parent=roof)


def sleeper_lining(model, root, m):
    kit = make_group("cabin_kit", parent=root)
    japan = model == "jr285"
    for y in ([.41, 2.18] if japan else [1.08]):
        add_box("deck", (2.81, .054, 15.5), (0, y-.027, 0), material=m["theme_rug"], parent=kit)
    head = 3.85 if japan else 3.74
    add_box("ceiling", (2.80, .062, 17.94), (0, head+.031, 0), material=m["theme_ceiling"], parent=kit)
    if japan:
        for y in (2.11, 3.83):
            for x in (-.30, .30):
                add_box("cove", (.046, .018, 15.4), (x, y, 0), material=m["cove_led_warm"], parent=kit)
    else:
        for z in BAYS:
            ring = [(.174*math.cos(i*math.pi/16), head-.024, z+.174*math.sin(i*math.pi/16)) for i in range(33)]
            add_tube("halo", ring, radius=.023, radial_segments=7, material=m["cove_led_warm"], parent=kit)
