"""The end wall of the saloon of each train, with its door and its passenger screens.

One wall per coach file, at z = 0. It faces the saloon (-z) and stands on the cabin floor (y = 0).
The runtime puts one at each end and moves `aisle_door` over the aisle of the coach; the panels
`aisle_side_*` stretch from the side walls to meet it. Ceiling screens stay in the middle. Screens are quads with the materials `screen_main` and `screen_sign`.
"""

import math

from foundry_common import add_box, add_cylinder, add_loft, add_rounded_frame, add_rounded_pane, add_tube, make_group, make_pbr_material

HALF = 1.385
FACE = -0.032
TURN = (0, math.pi, 0)

# head, door width and height, wall colour, wall roughness, frame colour
WALLS = {
    "cr400bf": (2.10, 0.80, 1.80, "#54372a", 0.42, "#c9c6be"),
    "e5": (2.10, 0.78, 1.84, "#a9a196", 0.60, "#d9d5cb"),
    "acela": (2.10, 0.82, 1.80, "#d3d7d8", 0.55, "#3b434c"),
    "avelia": (2.10, 0.78, 1.84, "#20242a", 0.40, "#8f9498"),
    "cr220j": (2.10, 0.80, 1.82, "#a08a70", 0.50, "#c4c8ca"),
    "inoui": (1.82, 0.78, 1.72, "#ddd3c8", 0.60, "#23262b"),
    "lyria": (1.82, 0.80, 1.72, "#c6c8cc", 0.60, "#d7dadb"),
}


def end_wall(model, root, mats):
    wall = make_group("saloon_end", parent=root)
    head, door_w, door_h, colour, rough, frame_colour = WALLS[model]
    panel = make_pbr_material("endwall_panel", colour, roughness=rough)
    frame = make_pbr_material("endwall_frame", frame_colour, roughness=0.35)
    black = make_pbr_material("endwall_black", "#0d0f12", roughness=0.32)
    pale = make_pbr_material("endwall_pale", "#dedad1", roughness=0.6)
    main = make_pbr_material("screen_main", "#1d3557", roughness=0.4)
    sign = make_pbr_material("screen_sign", "#101010", roughness=0.4)

    side_w = HALF - door_w / 2
    door = make_group("aisle_door", parent=wall)
    for s in (-1, 1):
        side = make_group("aisle_side_l" if s > 0 else "aisle_side_r", (s * HALF, 0, 0), wall)
        side["width"] = side_w
        add_box("side", (side_w, head, 0.06), (-s * side_w / 2, head / 2, 0), material=panel, parent=side, bevel=0)
        add_box("jamb", (0.045, door_h, 0.10), (s * (door_w / 2 - 0.012), door_h / 2, 0), material=frame, parent=door, bevel=0.008)
    add_box("header", (door_w, head - door_h, 0.06), (0, (head + door_h) / 2, 0), material=panel, parent=door, bevel=0)
    add_box("lintel", (door_w + 0.02, 0.045, 0.10), (0, door_h - 0.012, 0), material=frame, parent=door, bevel=0.008)

    def screen(x, y, z, w, h, material=main, bezel=0.022, corner=0.02, depth=0.03, parent=wall):
        """A panel with a black edge. Its face looks at the saloon."""
        add_box("bezel", (w + 2 * bezel, h + 2 * bezel, depth), (x, y, z - depth / 2), material=black, parent=parent, bevel=min(corner, depth * 0.4))
        add_rounded_pane("screen", w, h, 0.006, 2, (x, y, z - depth - 0.002), TURN, material, parent)

    def leaf(material, x=0.0, w=door_w - 0.06):
        add_box("leaf", (w, door_h - 0.05, 0.035), (x, door_h / 2 - 0.01, 0.012), material=material, parent=door, bevel=0.006)

    def glass_door(leaves, bar):
        """Framed glass leaves with a rail at the foot and a pull bar."""
        w = (door_w - 0.06) / leaves
        for i in range(leaves):
            x = (i - (leaves - 1) / 2) * w
            add_rounded_frame("door_frame", w - 0.10, door_h - 0.22, 0.05, 0.034, 0.05, 4, (x, door_h / 2 + 0.03, 0.01), material=frame, parent=door, bevel=0.004)
            add_box("door_rail", (w, 0.12, 0.034), (x, 0.07, 0.01), material=frame, parent=door, bevel=0.004)
            add_rounded_pane("door_glass", w - 0.09, door_h - 0.21, 0.05, 4, (x, door_h / 2 + 0.03, 0.01), TURN, mats["glass_clear"], door)
            grip = x + (w / 2 - 0.10) * (1 if i == 0 else -1) if leaves == 2 else x + w / 2 - 0.11
            add_cylinder("pull", 0.011, 0.44, (grip, 1.02, -0.035), segments=8, material=bar, parent=door)

    steel = mats["theme_brass"]
    if model == "cr400bf":
        glass_door(1, steel)
        # White arch over the door, with the small sign in it.
        arch = [(HALF * math.sin(a), 1.80 + 0.16 * math.cos(a) ** 0.6) for a in (i * math.pi / 24 - math.pi / 2 for i in range(25))]
        outline = arch + [(HALF, head), (-HALF, head)]
        add_loft("arch", [[(x, y, z) for x, y in outline] for z in (FACE - 0.05, FACE)], material=pale, parent=wall)
        screen(0, 1.935 + 0.075, FACE - 0.05, 0.30, 0.15, sign, 0.014, parent=door)
        for s in (-1, 1):
            screen(s * 0.91, 1.42, FACE, 0.46, 0.27)
        # The television hangs from the ceiling over the aisle.
        add_box("tv_case", (0.78, 0.44, 0.05), (0, 1.88, -3.86), material=frame, parent=wall, bevel=0.012)
        screen(0, 1.88, -3.885, 0.68, 0.36, main, 0.02, 0.008, 0.008)
    elif model == "e5":
        # A pale sliding door with one narrow window beside its edge.
        leaf(frame)
        add_rounded_pane("door_window", 0.13, 1.12, 0.03, 4, (0.17, 1.12, -0.008), TURN, black, door)
        add_box("grip", (0.03, 0.42, 0.02), (0.29, 1.02, -0.014), material=black, parent=door, bevel=0.006)
        # Rounded brown lintel with the long text sign.
        add_box("soffit", (2.0, 0.20, 0.10), (0, 1.965, FACE - 0.05), material=make_pbr_material("endwall_lintel", "#4d3b2e", roughness=0.4), parent=wall, bevel=0.045)
        screen(0, 1.965, FACE - 0.10, 1.16, 0.135, sign, 0.012, 0.01, 0.012)
        for s in (-1, 1):
            add_rounded_frame("poster_frame", 0.40, 0.29, 0.02, 0.016, 0.01, 2, (s * 0.88, 1.42, FACE - 0.006), material=steel, parent=wall, bevel=0.002)
            add_rounded_pane("poster", 0.40, 0.29, 0.01, 2, (s * 0.88, 1.42, FACE - 0.004), TURN, make_pbr_material("endwall_poster", "#7b2f2c", roughness=0.5), wall)
    elif model == "acela":
        leaf(make_pbr_material("endwall_door", "#aeb4b8", roughness=0.4))
        add_rounded_pane("door_window", 0.34, 0.72, 0.06, 5, (0, 1.24, -0.008), TURN, mats["cab_night_glass"], door)
        add_box("push", (0.09, 0.16, 0.016), (-0.27, 1.02, -0.014), material=steel, parent=door, bevel=0.004)
        screen(0, 1.945, FACE, 0.72, 0.18, sign, 0.03, 0.01, 0.13, door)
        for s in (-1, 1):
            add_box("lamp_plate", (0.085, 0.31, 0.014), (s * 0.56, 1.45, FACE - 0.007), material=black, parent=door, bevel=0.004)
            add_cylinder("lamp", 0.02, 0.008, (s * 0.56, 1.52, FACE - 0.016), rot=(math.pi / 2, 0, 0), segments=10, material=mats["door_ready_led"], parent=door)
    elif model == "avelia":
        leaf(make_pbr_material("endwall_door", "#a7abad", roughness=0.4))
        add_rounded_pane("door_window", 0.40, 0.66, 0.14, 6, (0, 1.36, -0.008), TURN, mats["cab_night_glass"], door)
        add_box("push", (0.05, 0.26, 0.016), (0.29, 1.02, -0.014), material=steel, parent=door, bevel=0.004)
        screen(0.90, 1.50, FACE, 0.46, 0.27, main, 0.03, 0.02)
        # Black pods with cut corners hang along the middle of the ceiling.
        for z in (-1.92, -5.52):
            pod = [(-0.36, 1.90), (-0.28, 1.72), (0.28, 1.72), (0.36, 1.90), (0.33, 2.02), (0.22, 2.09), (-0.22, 2.09), (-0.33, 2.02)]
            add_loft("pod", [[(x, y, z + dz) for x, y in pod] for dz in (-0.04, 0.05)], material=black, parent=wall)
            add_rounded_pane("screen", 0.48, 0.27, 0.006, 2, (0, 1.90, z - 0.043), TURN, main, wall)
    elif model == "cr220j":
        glass_door(1, steel)
        # A pale curved soffit over the door holds the narrow sign.
        soffit = [(0.72 * math.cos(a) ** 0.7 if a < math.pi / 2 else -0.72 * abs(math.cos(a)) ** 0.7, 1.86 + 0.20 * math.sin(a)) for a in (i * math.pi / 16 for i in range(17))]
        add_loft("soffit", [[(x, y, z) for x, y in soffit] for z in (FACE - 0.07, FACE)], material=pale, parent=door)
        screen(0, 1.945, FACE - 0.07, 0.52, 0.085, sign, 0.016, 0.01, 0.012, door)
        for s in (-1, 1):
            for x in (0.72, 1.06):
                add_tube("panel_gap", [(s * x, 0.05, FACE - 0.001), (s * x, 1.98, FACE - 0.001)], radius=0.003, radial_segments=4, material=black, parent=wall)
    elif model == "inoui":
        glass_door(2, steel)
        screen(0, 1.40, FACE, 0.50, 0.28, main, 0.03, 0.025, parent=make_group("wall_screen", (0.92, 0, 0), wall))
        add_box("way_out", (0.20, 0.10, 0.012), (0, 1.77, FACE - 0.006), material=make_pbr_material("endwall_exit", "#1d8a56", roughness=0.4), parent=door, bevel=0.003)
    elif model == "lyria":
        glass_door(2, steel)
        screen(0, 1.34, FACE, 0.38, 0.29, main, 0.018, 0.015, parent=make_group("wall_screen", (-0.88, 0, 0), wall))
        add_box("way_out", (0.16, 0.09, 0.012), (0.62, 1.70, FACE - 0.006), material=make_pbr_material("endwall_exit", "#1d8a56", roughness=0.4), parent=door, bevel=0.003)
