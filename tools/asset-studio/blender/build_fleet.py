"""Seats, cafes, cabin kits and night modules of the player trains. The outsides are in train_fleet.py.

Run npm run assets:build -- --only=fleet from the project root.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fleet_furniture import seat, cafe, chinese_berth, bistro_booth, regional_cafe, regional_seat
from build_interior import build_armchair, build_sleeper_berth
from foundry_common import (
    add_box,
    add_tube,
    add_cylinder,
    add_loft,
    add_wall_with_openings,
    make_group,
    get_foundry_materials,
    export_glb,
    reset_scene,
)

# Fitted to the reference sections. Heights are metres above the rail head.
# The door threshold and the lower saloon floor are two different levels.
TGV_LOWER, TGV_UPPER = 0.30, 2.25
TGV_STEP, TGV_ENTRY = 0.617, 6.93


def tgv_underbody(root, mats):
    """Suspended trough between the two Jacobs trucks. Both ends rise clear of the axle boxes."""
    tub = make_group("lower_tub", parent=root)
    profile = [
        (-1.516, 0.30),
        (-1.498, 0.267),
        (-1.424, 0.219),
        (-1.272, 0.197),
        (1.272, 0.197),
        (1.424, 0.219),
        (1.498, 0.267),
        (1.516, 0.30),
    ]
    rings = []
    for z, rise in [
        (-8.99, 0.80),
        (-7.72, 0.80),
        (-7.52, 0.38),
        (-7.32, 0),
        (7.32, 0),
        (7.52, 0.38),
        (7.72, 0.80),
        (8.99, 0.80),
    ]:
        rings.append([(x, y + rise, z) for x, y in profile])
    add_loft(
        "well", rings, material=mats["ext_dark_steel"], parent=tub, u_scale=3.12, v_scale=18, closed_ring=True
    )
    for s in (-1, 1):
        add_box(
            "step_nosing",
            (0.16, 0.044, 0.92),
            (s * 1.457, TGV_STEP - 0.022, TGV_ENTRY),
            material=mats["ext_ivory"],
            parent=tub,
        )
        add_box(
            "step_nosing",
            (0.16, 0.044, 0.92),
            (s * 1.457, TGV_STEP - 0.022, -TGV_ENTRY),
            material=mats["ext_ivory"],
            parent=tub,
        )
        add_box(
            "solebar",
            (0.038, 0.18, 14.74),
            (s * 1.51, 0.38, 0),
            material=mats["ext_dark_steel"],
            parent=tub,
            bevel=0.016,
        )


def cabin_kit(model, root, mats, rows):
    """Inner face of the same apertures used by the outer skin. Y is above rail."""
    kit = make_group("cabin_kit", parent=root)
    duplex = model in ("inoui", "lyria")
    for index, (cy, height, bays) in enumerate(rows):
        base = (TGV_LOWER, TGV_UPPER)[index] if duplex else 1.08
        head = base + (1.82 if duplex else 2.10)
        for side in (-1, 1):
            rot = (0, side * math.pi / 2, 0)
            mid = (head + base) / 2
            entry = duplex and index == 0
            span = 2 if entry else 3
            centres = bays if isinstance(bays, list) else [(i * 2.2, bays) for i in range(-span, span + 1)]
            holes = [(z, cy - mid, width, height) for z, width in centres]
            if duplex:
                add_wall_with_openings(
                    "liner",
                    12.26 if entry else 15.52,
                    head - base,
                    0.054,
                    holes,
                    (1.393 * side, mid, 0),
                    rot,
                    mats["theme_wainscot"],
                    kit,
                    1,
                    0.003,
                )
                if duplex and not entry:
                    for end in (-1, 1):
                        add_box(
                            "vestibule_return",
                            (0.063, head - base, 1.22),
                            (1.393 * side, mid, 8.37 * end),
                            material=mats["theme_wainscot"],
                            parent=kit,
                        )
                add_box(
                    "sill",
                    (0.126, 0.029, 12.24 if entry else 15.5),
                    (side * 1.36, cy - height / 2 - 0.019, 0),
                    material=mats["theme_brass"],
                    parent=kit,
                    bevel=0.005,
                )
            depth = {"avelia": 0.44, "cr220j": 0.365, "inoui": 0.27, "lyria": 0.31}[model]
            shelf = head - (0.22 if duplex else 0.27)
            add_box(
                "shelf",
                (depth, 0.038, 15.4),
                (side * (1.38 - depth / 2), shelf, 0),
                material=mats["frosted_glass" if model == "avelia" else "theme_ceiling"],
                parent=kit,
                bevel=0.012,
            )
            add_box(
                "fascia",
                (0.035, 0.084, 15.4),
                (side * (1.38 - depth), shelf + 0.018, 0),
                material=mats[{"inoui": "bistro_aubergine", "lyria": "theme_brass"}.get(model, "ext_dark_steel")],
                parent=kit,
                bevel=0.011,
            )
            if model == "cr220j":
                for x in (0.34, 0.83):
                    add_box(
                        "cantrail",
                        (0.112, 0.025, 15.35),
                        (side * x, head - 0.025, 0),
                        material=mats["cove_led_warm" if x > 0.4 else "frosted_glass"],
                        parent=kit,
                        bevel=0.008,
                    )
            else:
                add_box(
                    "diffuser",
                    (0.064, 0.024, 15.5),
                    (side * (0.74 if duplex else 0.52), head - 0.026, 0),
                    material=mats["cove_led_warm"],
                    parent=kit,
                    bevel=0.009,
                )
            for z in [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5]:
                add_tube(
                    "support",
                    [
                        (side * (1.38 - depth), shelf, z),
                        (side * (1.4 - depth), shelf + 0.089, z),
                        (side * 1.35, head - 0.02, z),
                    ],
                    radius=0.016,
                    radial_segments=6,
                    material=mats["theme_brass"],
                    parent=kit,
                )
        if not duplex or index == 1:
            add_box(
                "ceiling",
                (2.86, 0.052, 17.94),
                (0, head + 0.026, 0),
                material=mats["theme_ceiling"],
                parent=kit,
            )
        if not duplex:
            continue
        if index == 0:
            add_box(
                "floor", (2.91, 0.068, 14.70), (0, base - 0.034, 0), material=mats["theme_floor"], parent=kit
            )
            for side in (-1, 1):
                for z in (-TGV_ENTRY, TGV_ENTRY):
                    add_box(
                        "landing_step",
                        (0.37, TGV_STEP - base, 0.91),
                        (side * 1.235, (base + TGV_STEP) / 2, z),
                        material=mats["theme_floor"],
                        parent=kit,
                    )
                    add_box(
                        "lower_step",
                        (0.268, (TGV_STEP - base) / 2, 0.91),
                        (side * 0.916, base + (TGV_STEP - base) / 4, z),
                        material=mats["theme_floor"],
                        parent=kit,
                    )
                add_box(
                    "end_wall",
                    (2.92, 3.075, 0.048),
                    (0, 2.535, side * 8.965),
                    material=mats["theme_wainscot"],
                    parent=kit,
                )
                # The lower saloon ends before the articulated wheel housing.
                add_box(
                    "well_front",
                    (2.89, 0.91, 0.056),
                    (0, 0.75, side * 7.332),
                    material=mats["theme_wainscot"],
                    parent=kit,
                    bevel=0.006,
                )
                add_box(
                    "wheel_housing",
                    (2.84, 0.165, 1.64),
                    (0, 1.116, side * 8.175),
                    material=mats["theme_wainscot"],
                    parent=kit,
                    bevel=0.035,
                )
            continue
        # Opening on the left, treads ascending towards the end vestibule.
        for kind, z in [("saloon", 6.54), ("bar", -5.5)]:
            stair = make_group("stairs_" + kind, parent=root)
            add_box(
                "soffit",
                (1.96, 0.012, 17.96),
                (0.458, base - 0.066, 0),
                material=mats["theme_ceiling"],
                parent=stair,
            )
            add_box(
                "aisle_floor",
                (1.96, 0.06, 17.96),
                (0.458, base - 0.03, 0),
                material=mats["theme_floor"],
                parent=stair,
            )
            for start, end in [(-8.98, z - 1.24), (z + 1.24, 8.98)]:
                add_box(
                    "soffit",
                    (0.92, 0.012, end - start),
                    (-0.981, base - 0.066, (start + end) * 0.5),
                    material=mats["theme_ceiling"],
                    parent=stair,
                )
                add_box(
                    "landing",
                    (0.92, 0.06, end - start),
                    (-0.981, base - 0.03, (start + end) * 0.5),
                    material=mats["theme_floor"],
                    parent=stair,
                )
            for j in range(10):
                sz = z - 1.116 + j * 0.248
                y = TGV_LOWER + (j + 1) * (TGV_UPPER - TGV_LOWER) / 10
                add_box(
                    "tread",
                    (0.879, 0.043, 0.25),
                    (-0.976, y - 0.0215, sz),
                    material=mats["theme_acoustic_panel"],
                    parent=stair,
                )
                add_box(
                    "nosing",
                    (0.875, 0.018, 0.022),
                    (-0.976, y - 0.009, sz - 0.12),
                    material=mats["theme_brass"],
                    parent=stair,
                )
                add_box(
                    "riser",
                    (0.879, 0.15, 0.024),
                    (-0.976, y - 0.116, sz - 0.105),
                    material=mats["theme_wainscot"],
                    parent=stair,
                )
            add_tube(
                "stair_rail",
                [(-1.31, 1.30, z - 1.20), (-1.31, 3.04, z + 1.12), (-1.31, 3.04, z + 1.32)],
                radius=0.024,
                radial_segments=8,
                material=mats["ext_dark_steel"],
                parent=stair,
            )
            if kind == "saloon":
                add_box(
                    "guard",
                    (0.04, 0.88, 2.48),
                    (-0.546, base + 0.44, z),
                    material=mats["frosted_glass"],
                    parent=stair,
                )
                add_box(
                    "handrail",
                    (0.06, 0.05, 2.52),
                    (-0.546, base + 0.895, z),
                    material=mats["ext_dark_steel"],
                    parent=stair,
                    bevel=0.014,
                )
            else:
                # Sales area on the lower floor opposite the staircase.
                add_box(
                    "checkout",
                    (0.69, 0.959, 2.84),
                    (0.97, 0.78, z),
                    material=mats["bistro_aubergine"],
                    parent=stair,
                    bevel=0.043,
                )
                add_box(
                    "bistro_top",
                    (0.81, 0.045, 2.91),
                    (0.96, 1.282, z),
                    material=mats["bistro_table_white"],
                    parent=stair,
                    bevel=0.02,
                )
                for j in range(3):
                    add_box(
                        "display",
                        (0.3, 0.026, 1.92),
                        (1.225, 1.36 + 0.242 * j, z),
                        material=mats["theme_brass"],
                        parent=stair,
                        bevel=0,
                    )
                    shelf = 1.373 + 0.242 * j
                    for k in range(8):
                        x, depth = 1.175, z - 0.784 + 0.224 * k
                        if j == 0 or (j == 2 and k < 4):
                            for part, r, r2, h, y, finish in (
                                ("bottle", 0.041, 0.041, 0.143, 0.0715, "frosted_glass"),
                                ("shoulder", 0.041, 0.017, 0.034, 0.16, "frosted_glass"),
                                ("cap", 0.018, 0.018, 0.019, 0.1865, "bistro_aubergine"),
                                (
                                    "label",
                                    0.042,
                                    0.042,
                                    0.056,
                                    0.084,
                                    "ceramic_cream" if k < 4 else "pastry_golden",
                                ),
                            ):
                                add_cylinder(
                                    part,
                                    r,
                                    h,
                                    (x, shelf + y, depth),
                                    radius_top=r2,
                                    segments=8,
                                    material=mats[finish],
                                    parent=stair,
                                )
                        else:
                            height = 0.108 if k < 5 else 0.143
                            add_box(
                                "packet",
                                (0.112, height, 0.15),
                                (x, shelf + height / 2, depth),
                                material=mats["pastry_golden" if k < 5 else "bistro_aubergine"],
                                parent=stair,
                                bevel=0.009,
                                bevel_segments=1,
                            )
                            add_box(
                                "label",
                                (0.003, height * 0.49, 0.097),
                                (x - 0.056, shelf + height * 0.51, depth),
                                material=mats["ceramic_cream"],
                                parent=stair,
                                bevel=0,
                            )
                add_box(
                    "till_base",
                    (0.243, 0.039, 0.21),
                    (0.809, 1.324, z - 1.113),
                    material=mats["ext_dark_steel"],
                    parent=stair,
                    bevel=0.012,
                )
                add_box(
                    "till",
                    (0.06, 0.22, 0.261),
                    (0.843, 1.422, z - 1.113),
                    rot=(0, 0, -0.419),
                    material=mats["ext_dark_steel"],
                    parent=stair,
                    bevel=0.016,
                )
                add_box(
                    "till_screen",
                    (0.008, 0.185, 0.226),
                    (0.814, 1.438, z - 1.113),
                    rot=(0, 0, -0.419),
                    material=mats["glass_window"],
                    parent=stair,
                )


def cabin_modules(out_dir):
    """Local coordinates relative to the passenger floor. Only one copy of each fitting."""
    reset_scene()
    m = get_foundry_materials()
    bistro_booth(m)
    base = make_group("level_floor")
    add_box("floor", (2.76, 0.075, 15.4), (0, 0.0375, 0), material=m["theme_floor"], parent=base, bevel=0)
    play = make_group("family_bay")
    # A rounded play island with stitched stools, book rack, and three captive bead tracks.
    for side in (-1, 1):
        add_cylinder(
            "ottoman_base",
            0.238,
            0.265,
            (0, 0.1325, side * 0.61),
            segments=20,
            material=m["theme_acoustic_panel"],
            parent=play,
        )
        add_cylinder(
            "ottoman_pad",
            0.248,
            0.074,
            (0, 0.302, side * 0.61),
            segments=24,
            material=m["theme_upholstery_primary"],
            parent=play,
            bevel=0.018,
        )
    add_cylinder("pedestal", 0.099, 0.492, (0, 0.246, 0), segments=16, material=m["theme_brass"], parent=play)
    add_cylinder(
        "activity_table",
        0.35,
        0.038,
        (0, 0.511, 0),
        segments=32,
        material=m["giruno_table_grey"],
        parent=play,
        bevel=0.014,
    )
    for row, mat in enumerate(("theme_headrest_accent", "theme_upholstery_secondary", "theme_brass")):
        z = (row - 1) * 0.106
        path = [
            (0.20 * math.cos(i * math.pi / 16), 0.528 + 0.14 * math.sin(i * math.pi / 16), z)
            for i in range(17)
        ]
        add_tube(
            "counting_wire", path, radius=0.005, radial_segments=6, material=m["theme_brass"], parent=play
        )
        for idx in (2 + row, 4 + row, 13):
            add_cylinder(
                "bead",
                0.026,
                0.035,
                path[idx],
                rot=(0, 0, idx * math.pi / 16),
                segments=10,
                material=m[mat],
                parent=play,
                bevel=0.006,
            )
    add_box(
        "book_rack", (0.17, 0.46, 1.45), (0.435, 0.23, 0), material=m["theme_wood"], parent=play, bevel=0.025
    )
    for i in range(15):
        add_box(
            "book",
            (0.12, 0.22 + (i % 3) * 0.028, 0.052),
            (0.426, 0.55, i * 0.062 - 0.43),
            material=m[("theme_headrest_accent", "theme_upholstery_primary", "ext_swiss_white")[i % 3]],
            parent=play,
            bevel=0.006,
        )
    # A screened two-bay family room connects the play table and the facing seats.
    room = make_group("family_room")
    for z in (-3.30, 1.10):
        add_box(
            "felt_divider",
            (1.09, 0.87, 0.047),
            (0.796, 0.435, z),
            material=m["theme_acoustic_panel"],
            parent=room,
            bevel=0.017,
        )
        add_box(
            "frosted_top",
            (1.044, 0.59, 0.014),
            (0.796, 1.18, z),
            material=m["frosted_glass"],
            parent=room,
            bevel=0.005,
        )
        add_tube(
            "screen_edge",
            [(0.255, 0.085, z), (0.255, 1.425, z), (0.28, 1.478, z), (0.34, 1.493, z), (1.31, 1.493, z)],
            radius=0.018,
            radial_segments=8,
            material=m["theme_brass"],
            parent=room,
        )
        for i in range(5):
            add_cylinder(
                "dot",
                0.042,
                0.019,
                (0.38 + 0.172 * i, 1.12, z),
                rot=(math.pi / 2, 0, 0),
                segments=14,
                material=m["theme_headrest_accent" if i % 2 else "theme_upholstery_primary"],
                parent=room,
            )
    # A full-height privacy panel either side of the first-class sleeper sliding door.
    aisle = make_group("corridor_perch")
    add_box(
        "jumpseat",
        (0.093, 0.38, 0.395),
        (1.301, 0.376, 0.47),
        material=m["theme_upholstery_primary"],
        parent=aisle,
        bevel=0.033,
    )
    add_box(
        "wall_table",
        (0.27, 0.034, 0.48),
        (1.224, 0.734, 0),
        material=m["bistro_table_white"],
        parent=aisle,
        bevel=0.016,
    )
    add_tube(
        "table_support",
        [(1.35, 0.435, 0), (1.13, 0.721, 0)],
        radius=0.018,
        radial_segments=8,
        material=m["theme_brass"],
        parent=aisle,
    )
    export_glb(os.path.join(out_dir, "interior", "cabin-modules.glb"))


def main(out_dir):
    from sleeper_rooms import build_rooms
    build_rooms(out_dir)
    if "--sleepers" in sys.argv:
        return
    for model in ("avelia", "inoui", "cr220j"):
        for first in (True, False):
            seat(out_dir, model, first)
        cafe(out_dir, model)

    for model in ("lyria", "acela"):
        for first in (True, False):
            regional_seat(out_dir, model, first)
        regional_cafe(out_dir, model)

    for tiers in (2, 3):
        chinese_berth(out_dir, tiers)
    for style in ("second", "quiet", "family"):
        build_armchair(out_dir, style)
    build_sleeper_berth(out_dir, tiers=3)
    cabin_modules(out_dir)


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1])
