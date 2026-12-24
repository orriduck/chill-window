"""Passenger furniture in metres. Local +Z points forward, floor Y = 0."""

import math
import os
from foundry_common import (
    add_box,
    add_cylinder,
    add_loft,
    add_tube,
    export_glb,
    get_foundry_materials,
    make_group,
    make_socket,
    reset_scene,
)


def fittings(parent, m):
    def box(name, dims, xyz, material, bevel=0, rot=(0, 0, 0)):
        return add_box(
            name, dims, xyz, material=m[material], parent=parent, bevel=bevel, bevel_segments=2, rot=rot
        )

    def tube(name, path, radius, material):
        return add_tube(name, path, radius=radius, radial_segments=8, material=m[material], parent=parent)

    def pad(name, sections, material, exponent=0.48):
        # Horizontal sections through the upholstered shell. Width, lumbar bulge,
        # recline and shoulder profile are independent of the trim and tray.
        def signed(t):
            return math.copysign(abs(t) ** exponent, t)

        rings = [
            [
                (w * signed(math.cos(a)), y, z + d * signed(math.sin(a)))
                for a in (i * math.pi / 10 for i in range(20))
            ]
            for y, w, z, d in sections
        ]
        return add_loft(
            name,
            rings,
            material=m[material],
            parent=parent,
            u_scale=1.24,
            v_scale=sections[-1][0] - sections[0][0],
        )

    return box, tube, pad


def seat(out_dir, model, first):
    reset_scene()
    m = get_foundry_materials()
    root = make_group(model + ("_first" if first else "_standard"))
    box, tube, pad = fittings(root, m)
    cloth, accent = "theme_upholstery_primary", "theme_headrest_accent"
    metal, dark, ivory = "theme_brass", "matte_slate", "bistro_table_white"
    if model == "avelia":
        w = 0.242 if first else 0.219
        # Acela shells are swept back at the base, with a forward projecting
        # light pod at the temple and a deep boxed arm carrier.
        for s in (-1, 1):
            tube(
                "sled",
                [
                    (s * 0.17, 0.023, 0.20),
                    (s * 0.17, 0.023, -0.15),
                    (s * 0.17, 0.34, -0.075),
                    (s * 0.17, 0.34, 0.20),
                ],
                0.022,
                dark,
            )
            box(
                "arm_carrier",
                (0.054, 0.18, 0.34),
                (s * (w + 0.013), 0.477, 0.017),
                dark,
                0.023,
                (-0.14, 0, 0),
            )
            box("arm_cap", (0.064, 0.059, 0.404), (s * (w + 0.013), 0.592, 0.017), metal, 0.026)
            box(
                "reading_pod",
                (0.074, 0.15, 0.125),
                (s * (w - 0.034), 1.074, -0.117),
                dark,
                0.034,
                (-0.12, s * 0.38, 0),
            )
            box("lens", (0.037, 0.018, 0.022), (s * (w - 0.034), 1.075, -0.052), ivory, 0.008)
            tube(
                "piping",
                [
                    (s * (w - 0.05), 0.43, -0.039),
                    (s * (w - 0.04), 0.63, -0.081),
                    (s * (w - 0.038), 0.93, -0.139),
                ],
                0.005,
                accent,
            )
        pad(
            "acela_cradle",
            [
                (0.31, w - 0.03, -0.105, 0.061),
                (0.43, w, -0.116, 0.09),
                (0.65, w, -0.158, 0.079),
                (0.98, w - 0.006, -0.226, 0.071),
                (1.145, w, -0.218, 0.077),
                (1.19, w - 0.045, -0.217, 0.054),
            ],
            dark,
        )
        pad(
            "acela_lumbar",
            [
                (0.405, w - 0.026, -0.096, 0.069),
                (0.53, w - 0.01, -0.088, 0.08),
                (0.83, w - 0.015, -0.157, 0.06),
                (0.94, w - 0.018, -0.153, 0.071),
                (0.98, w - 0.03, -0.17, 0.045),
            ],
            cloth,
        )
        box("crescent", (0.317 if first else 0.285, 0.21, 0.102), (0, 1.06, -0.145), accent, 0.05)
        if first:
            box("leg_support", (0.43, 0.21, 0.086), (0, 0.259, 0.244), cloth, 0.04, (-0.27, 0, 0))
            box("control_panel", (0.065, 0.046, 0.129), (0.253, 0.557, 0.116), dark, 0.012)
        else:
            tube(
                "foot_rest",
                [(-0.16, 0.24, -0.172), (-0.16, 0.155, -0.27), (0.16, 0.155, -0.27), (0.16, 0.24, -0.172)],
                0.013,
                metal,
            )
        for i in range(4):
            box("elastic", (0.32, 0.009, 0.013), (0, 0.56 + 0.05 * i, -0.25 - 0.01 * i), dark, 0.004)
    elif model == "inoui":
        w = 0.243 if first else 0.22
        # SNCF: curved side blades carry the arms, with a horizontal break in
        # the upholstery and a wide floating pillow above the shoulder panel.
        for s in (-1, 1):
            tube(
                "blade",
                [
                    (s * 0.208, 0.028, -0.13),
                    (s * 0.22, 0.245, -0.064),
                    (s * (w + 0.01), 0.402, -0.195),
                    (s * (w + 0.01), 0.586, -0.14),
                ],
                0.033,
                dark,
            )
            box("return_arm", (0.048, 0.075, 0.405), (s * (w + 0.012), 0.589, 0.026), cloth, 0.022)
            if first:
                box("privacy_fin", (0.027, 0.56, 0.21), (s * w, 0.836, -0.163), ivory, 0.012, (-0.13, 0, 0))
                box("temple_switch", (0.035, 0.065, 0.028), (s * (w - 0.006), 1.055, -0.056), metal, 0.012)
        pad(
            "sncf_shell",
            [
                (0.315, 0.17, -0.169, 0.042),
                (0.495, w, -0.163, 0.052),
                (0.96, w, -0.226, 0.056),
                (1.136, w, -0.229, 0.053),
                (1.196, w - 0.036, -0.23, 0.041),
            ],
            ivory if first else dark,
        )
        pad(
            "sncf_seatback",
            [
                (0.403, w - 0.02, -0.107, 0.06),
                (0.525, w - 0.012, -0.087, 0.077),
                (0.81, w - 0.008, -0.154, 0.067),
                (0.85, w - 0.014, -0.161, 0.049),
            ],
            cloth,
        )
        box(
            "shoulder",
            (2 * w - 0.022, 0.272, 0.092),
            (0, 0.985, -0.165),
            cloth if first else metal,
            0.041,
            (-0.12, 0, 0),
        )
        pad(
            "sncf_cushion",
            [
                (0.974, 0.139, -0.099, 0.036),
                (1.01, 0.175, -0.101, 0.058),
                (1.135, 0.188, -0.117, 0.059),
                (1.172, 0.147, -0.126, 0.04),
            ],
            accent if first else ivory,
            0.71,
        )
    else:
        w = 0.237 if first else 0.211
        box("mount", (0.16, 0.292, 0.162), (0, 0.146, -0.04), dark, 0.012)
        box("crossbeam", (0.439, 0.067, 0.22), (0, 0.31, 0.017), metal, 0.008)
        pad(
            "railway_back",
            [
                (0.334, w - 0.042, -0.115, 0.058),
                (0.451, w, -0.11, 0.076),
                (0.692, w, -0.144, 0.082),
                (1.105, w, -0.198, 0.073),
                (1.146, w - 0.036, -0.197, 0.059),
            ],
            cloth,
            0.30,
        )
        for s in (-1, 1):
            box("hinge", (0.038, 0.223, 0.095), (s * w, 0.448, -0.115), metal, 0.012)
            box("arm", (0.056 if first else 0.036, 0.05, 0.344), (s * w, 0.569, 0.021), dark, 0.014)
            if first:
                box(
                    "wing",
                    (0.066, 0.265, 0.143),
                    (s * 0.188, 0.993, -0.113),
                    cloth,
                    0.029,
                    (-0.1, s * 0.24, 0),
                )
        # The white cloth runs over the crown and behind the tray, not just
        # a coloured rectangular decal on the front of the headrest.
        width = 0.337 if first else 0.29
        for y, z, h, tilt in [(1.056, -0.117, 0.18, -0.12), (1.057, -0.278, 0.18, -0.10)]:
            box("linen_drop", (width, h, 0.016), (0, y, z), ivory, 0.006, (tilt, 0, 0))
        box("linen_fold", (width, 0.015, 0.177), (0, 1.149, -0.198), ivory, 0.006)
        box("linen_stripe", (width, 0.014, 0.005), (0, 1.001, -0.104), accent)
        if first:
            box("footrest", (0.386, 0.102, 0.198), (0, 0.219, 0.18), dark, 0.022)
    box("pan", (w * 2, 0.116, 0.471), (0, 0.38, 0.05), cloth, 0.045)
    box("tray", (0.371, 0.234, 0.029), (0, 0.754, -0.265), ivory, 0.013, (-0.132, 0, 0))
    box("latch", (0.075, 0.03, 0.026), (0, 0.873, -0.291), metal, 0.006)
    for x in (-0.145, 0.145):
        box("tray_hinge", (0.029, 0.06, 0.036), (x, 0.638, -0.25), dark, 0.008)
    make_socket(
        "socket_throw",
        (0, 0.438, 0),
        parent=root,
        extras={"hostSurface": "pan", "surfaceBounds": [-w, w, -0.18, 0.28, 0.438]},
    )
    suffix = "" if first else "-standard"
    export_glb(os.path.join(out_dir, "interior", "seat-" + model + suffix + ".glb"))


def bistro_booth(m):
    """Le Bistro upper deck. Tub back wraps around the seat pan on three sides."""
    root = make_group("inoui_booth")
    box, tube, pad = fittings(root, m)
    cloth = "theme_upholstery_primary"
    pad(
        "rounded_base",
        [(0.10, 0.18, 0, 0.18), (0.15, 0.245, 0, 0.23), (0.35, 0.302, 0, 0.289), (0.421, 0.30, 0, 0.288)],
        cloth,
        0.76,
    )
    pad(
        "squab",
        [(0.402, 0.285, 0.016, 0.272), (0.45, 0.297, 0.016, 0.28), (0.476, 0.272, 0.016, 0.255)],
        "theme_headrest_accent",
        0.8,
    )
    # Swept cushion with a radiused crown and closed end caps.
    sections = []
    for j in range(25):
        a = (j - 12) * math.pi / 23
        top = 0.615 + 0.316 * math.cos(a)
        sections.append(
            [
                (r * math.sin(a), y, -r * math.cos(a))
                for r, y in [
                    (0.23, 0.41),
                    (0.244, top - 0.045),
                    (0.252, top - 0.013),
                    (0.282, top),
                    (0.312, top - 0.014),
                    (0.323, top - 0.042),
                    (0.312, 0.39),
                    (0.285, 0.306),
                ]
            ]
        )
    add_loft("curved_back", sections, material=m[cloth], parent=root, u_scale=1.1, v_scale=0.98)
    tube(
        "welt",
        [
            (
                0.314 * math.sin(j * math.pi / 23),
                0.601 + 0.316 * math.cos(j * math.pi / 23),
                -0.314 * math.cos(j * math.pi / 23),
            )
            for j in range(-12, 13)
        ],
        0.005,
        "theme_headrest_accent",
    )
    for x in (-0.17, 0.17):
        box("foot", (0.042, 0.165, 0.34), (x, 0.082, 0), "matte_slate", 0.014)


def cafe(out_dir, model):
    reset_scene()
    root = make_group(model + "_galley")
    m = get_foundry_materials()
    box, tube, pad = fittings(root, m)
    steel, dark, white = "espresso_chrome", "matte_slate", "bistro_table_white"
    if model == "avelia":
        box("cold_case", (0.778, 1.835, 1.275), (0, 0.918, -1.281), dark, 0.04)
        for j in range(4):
            h = 0.41 + j * 0.308
            box("aluminium_shelf", (0.38, 0.028, 1.19), (0.212, h, -1.281), steel, 0.009)
            for i in range(7):
                add_cylinder(
                    "chilled_drink",
                    0.052,
                    0.181,
                    (0.31, h + 0.106, -1.76 + i * 0.16),
                    material=m[["bistro_aubergine", "ceramic_cream", "pastry_golden"][(i + j) % 3]],
                    segments=10,
                    parent=root,
                )
        box("cooler_door", (0.014, 1.29, 1.17), (0.417, 1.004, -1.28), "glass_clear")
        tube(
            "pull",
            [(0.417, 0.69, -0.79), (0.468, 0.69, -0.79), (0.468, 1.22, -0.79), (0.417, 1.22, -0.79)],
            0.015,
            steel,
        )
        box("point_of_sale", (0.83, 0.956, 2.536), (0.029, 0.478, 0.675), "bistro_aubergine", 0.045)
        for z in (-0.32, 0.32, 0.96, 1.60):
            box("panel", (0.022, 0.768, 0.61), (0.452, 0.51, z), "bistro_granite", 0.009)
        box("counter", (0.955, 0.053, 2.57), (0.047, 0.9825, 0.665), white, 0.022)
        box("pos_base", (0.195, 0.29, 0.18), (0.045, 1.153, 0.12), steel, 0.01)
        box("payment_screen", (0.062, 0.235, 0.382), (0.15, 1.307, 0.12), dark, 0.018, (0, 0, 0.21))
    elif model == "inoui":
        # Upper level: reeded balustrade around the stair opening.
        box("balustrade", (0.066, 0.962, 3.69), (0.35, 0.481, 0), "frosted_glass", 0.024)
        for i in range(46):
            box("reed", (0.035, 0.905, 0.018), (0.388, 0.466, -1.785 + 0.079 * i), "theme_brass", 0.008)
        tube(
            "rail",
            [(0.35, 0.08, -1.862), (0.35, 0.972, -1.862), (0.35, 0.972, 1.838), (-0.25, 0.972, 1.838)],
            0.032,
            dark,
        )
        box("landing_shelf", (0.82, 0.05, 0.494), (0.072, 0.984, 1.704), white, 0.024)
    else:
        # Rounded CR200J sales counter, pale veneer front and curved bumper rails.
        for y, w, h, mat in [
            (0.485, 0.432, 0.97, "theme_wood"),
            (0.982, 0.054 + 0.432, 0.054, white),
            (0.167, 0.445, 0.029, steel),
            (0.817, 0.445, 0.029, steel),
        ]:
            rings = [
                [
                    (
                        w
                        * math.copysign(abs(math.cos(i * math.pi / 24)) ** 0.46, math.cos(i * math.pi / 24)),
                        yy,
                        1.942
                        * math.copysign(abs(math.sin(i * math.pi / 24)) ** 0.46, math.sin(i * math.pi / 24)),
                    )
                    for i in range(48)
                ]
                for yy in (y - h / 2, y + h / 2)
            ]
            add_loft("curved_service_desk", rings, material=m[mat], parent=root, u_scale=9, v_scale=h)
        box("veneer_cupboard", (0.42, 1.84, 1.03), (-0.199, 0.92, -1.37), "theme_wood", 0.025)
        for j in range(3):
            box("shelf", (0.416, 0.027, 0.972), (0.035, 1.089 + 0.239 * j, -1.37), white, 0.011)
        for j in range(8):
            box(
                "wrapped_snack",
                (0.304, 0.048, 0.173),
                (0.024, 1.049, -0.53 + 0.224 * j),
                "pastry_golden",
                0.021,
            )
    make_socket(
        "socket_lantern",
        (0.202, 1.009, 1.647),
        rot_y=0.18,
        scale=0.72,
        parent=root,
        extras={"hostSurface": model + "_service", "surfaceBounds": [0.062, 0.341, 1.511, 1.79, 1.009]},
    )
    export_glb(os.path.join(out_dir, "interior", "cafe-" + model + ".glb"))


def chinese_berth(out_dir, tiers):
    """CR200J WY with flush veneer doors, or open WE with three levels."""
    reset_scene()
    m = get_foundry_materials()
    root = make_group("WY" if tiers == 2 else "WE")
    box, tube, _ = fittings(root, m)
    wood, steel, blue = "theme_wood", "theme_brass", "theme_upholstery_primary"
    levels = [0.43, 1.378] if tiers == 2 else [0.43, 0.988, 1.581]
    for side in (-1, 1):
        z = side * 0.71
        box("veneer_divider", (1.925, 2.118, 0.044), (0, 1.059, side * 1.078), wood, 0.008)
        box("edge", (0.036, 2.10, 0.074), (0.941, 1.05, side * 1.057), steel, 0.008)
        for j, h in enumerate(levels):
            box("base", (1.83, 0.073, 0.67), (-0.018, h - 0.084, z), "nightjet_collar_grey", 0.012)
            box("mattress", (1.78, 0.105, 0.66), (-0.02, h, z), blue, 0.029)
            box("pillow", (0.368, 0.088, 0.485), (-0.672, h + 0.093, z), "nordic_duvet", 0.041)
            box("folded_duvet", (0.404, 0.094, 0.563), (-0.249, h + 0.1, z), "nordic_duvet", 0.042)
            if j:
                tube(
                    "guard",
                    [
                        (0.44, h - 0.06, z - side * 0.33),
                        (0.44, h + 0.154, z - side * 0.33),
                        (0.405, h + 0.201, z - side * 0.33),
                        (-0.565, h + 0.201, z - side * 0.33),
                        (-0.601, h + 0.154, z - side * 0.33),
                        (-0.601, h - 0.06, z - side * 0.33),
                    ],
                    0.014,
                    steel,
                )
            box("reading_unit", (0.027, 0.098, 0.181), (-0.92, h + 0.265, z), "bistro_table_white", 0.011)
            box("reading_lens", (0.014, 0.047, 0.094), (-0.901, h + 0.272, z), "cove_led_warm", 0.006)
            box("socket", (0.015, 0.018, 0.034), (-0.90, h + 0.237, z + 0.052), "matte_slate", 0.003)
        if tiers == 3:
            tube(
                "ladder_rail",
                [(0.879, 0.112, z - side * 0.297), (0.879, 1.75, z - side * 0.297)],
                0.014,
                steel,
            )
            for i in range(5):
                box(
                    "stirrup",
                    (0.094, 0.024, 0.284),
                    (0.872, 0.241 + i * 0.28, z - side * 0.158),
                    steel,
                    0.009,
                )
        else:
            box("door_pocket", (0.042, 2.115, 0.661), (0.928, 1.057, side * 0.73), wood, 0.008)
    if tiers == 2:
        leaf = make_group("comp_door_leaf_a", parent=root)
        panel, handle, _ = fittings(leaf, m)
        panel("solid_leaf", (0.031, 1.982, 0.82), (0.963, 0.997, 0), wood, 0.012)
        panel("recess", (0.012, 0.202, 0.066), (0.983, 1.017, -0.318), "matte_slate", 0.005)
        handle(
            "pull",
            [(0.976, 0.94, -0.314), (1.011, 0.955, -0.314), (1.011, 1.114, -0.314), (0.976, 1.13, -0.314)],
            0.009,
            steel,
        )
        box("lintel", (0.067, 0.124, 0.843), (0.94, 2.052, 0), wood, 0.008)
    box("cantilever", (0.572, 0.028, 0.41), (-0.46, 0.667, 0), "bistro_table_white", 0.013)
    tube("bracket", [(-0.936, 0.377, 0), (-0.50, 0.645, 0), (-0.218, 0.645, 0)], 0.017, steel)
    box("shelf", (0.36, 0.028, 0.642), (-0.75, 1.674, 0), wood, 0.012)
    for name, x, y, z, scale, host, bounds in [
        ("tea_service", -0.46, 0.681, 0.08, 0.62, "table", [-0.746, -0.174, -0.205, 0.205, 0.681]),
        ("journal", -0.34, 0.681, -0.08, 0.56, "table", [-0.746, -0.174, -0.205, 0.205, 0.681]),
        ("fern", -0.42, 0.681, 0, 0.6, "table", [-0.746, -0.174, -0.205, 0.205, 0.681]),
        ("lantern", -0.71, 1.688, 0.18, 0.48, "shelf", [-0.93, -0.57, -0.321, 0.321, 1.688]),
        ("speaker", -0.71, 1.688, -0.14, 0.54, "shelf", [-0.93, -0.57, -0.321, 0.321, 1.688]),
        ("throw", 0.50, 0.4825, 0.72, 0.78, "lower", [-0.91, 0.87, 0.38, 1.04, 0.4825]),
        ("laptop", 0.06, 0.4825, -0.70, 0.80, "lower", [-0.91, 0.87, -1.04, -0.38, 0.4825]),
    ]:
        make_socket(
            "socket_" + name,
            (x, y, z),
            scale=scale,
            parent=root,
            extras={"hostSurface": host, "surfaceBounds": bounds},
        )
    if tiers == 2:
        make_socket(
            "socket_corridor_curtain",
            (0.895, 1.965, 1.02),
            parent=root,
            extras={"hostSurface": "WY_rail", "spanZ": 2.04, "height": 1.62},
        )
    export_glb(os.path.join(out_dir, "interior", "cr200j-" + ("wy" if tiers == 2 else "we") + ".glb"))


# Back profile as (height, half width, z, half depth) from the seat pan to the crown.
REGIONAL_SEATS = {
    "cr400bf": {
        True: [(0.40, 0.225, -0.10, 0.075), (0.56, 0.24, -0.095, 0.088), (0.82, 0.238, -0.15, 0.075), (1.02, 0.236, -0.185, 0.075), (1.16, 0.215, -0.20, 0.066), (1.205, 0.165, -0.205, 0.045)],
        False: [(0.40, 0.20, -0.10, 0.066), (0.56, 0.214, -0.10, 0.078), (0.82, 0.212, -0.148, 0.066), (1.04, 0.208, -0.185, 0.064), (1.13, 0.185, -0.196, 0.055), (1.165, 0.14, -0.20, 0.036)],
    },
    "e5": {
        True: [(0.40, 0.235, -0.10, 0.078), (0.58, 0.246, -0.095, 0.092), (0.84, 0.244, -0.15, 0.078), (1.08, 0.24, -0.195, 0.076), (1.20, 0.20, -0.21, 0.06), (1.23, 0.15, -0.212, 0.036)],
        False: [(0.40, 0.205, -0.10, 0.06), (0.56, 0.216, -0.10, 0.072), (0.84, 0.214, -0.150, 0.058), (1.06, 0.21, -0.19, 0.058), (1.155, 0.17, -0.20, 0.046), (1.18, 0.12, -0.20, 0.028)],
    },
    "acela": {
        True: [(0.40, 0.235, -0.10, 0.08), (0.55, 0.25, -0.092, 0.098), (0.80, 0.248, -0.148, 0.082), (1.04, 0.244, -0.188, 0.082), (1.15, 0.225, -0.20, 0.07), (1.185, 0.18, -0.205, 0.045)],
        False: [(0.40, 0.205, -0.10, 0.072), (0.55, 0.219, -0.094, 0.088), (0.80, 0.217, -0.146, 0.074), (1.04, 0.214, -0.186, 0.074), (1.14, 0.196, -0.196, 0.062), (1.175, 0.15, -0.20, 0.04)],
    },
    "lyria": {
        True: [(0.40, 0.23, -0.10, 0.07), (0.56, 0.242, -0.096, 0.084), (0.84, 0.236, -0.152, 0.068), (0.98, 0.215, -0.175, 0.062), (1.14, 0.205, -0.195, 0.066), (1.19, 0.16, -0.20, 0.042)],
        False: [(0.40, 0.20, -0.10, 0.06), (0.56, 0.214, -0.098, 0.072), (0.84, 0.208, -0.150, 0.056), (0.96, 0.18, -0.17, 0.05), (1.10, 0.172, -0.188, 0.055), (1.145, 0.13, -0.192, 0.034)],
    },
}


def regional_seat(out_dir, model, first):
    """The seats of the CR400BF, E5, first Acela and TGV Lyria, each from photographs of its own saloon."""
    reset_scene()
    m = get_foundry_materials()
    root = make_group(model + ("_first" if first else "_standard"))
    box, tube, pad = fittings(root, m)
    cloth, accent, trim = "theme_upholstery_primary", "theme_headrest_accent", "theme_brass"
    dark, white = "matte_slate", "bistro_table_white"
    back = REGIONAL_SEATS[model][first]
    w = max(ring[1] for ring in back)
    shell = {"cr400bf": "theme_wood" if first else dark, "e5": "theme_wood", "acela": dark, "lyria": white if first else dark}[model]
    pad("back_shell", [(y, half + 0.008, z - 0.034, depth) for y, half, z, depth in back], shell, 0.42)
    pad("back_cushion", back, cloth, 0.42)

    def cover(low, high, half, material, thick=0.012):
        """A cloth or pillow that follows the front of the back."""
        rings = []
        for i in range(6):
            y = low + (high - low) * i / 5
            k = next(j for j in range(len(back) - 1) if back[j + 1][0] >= y)
            a, b = back[k], back[k + 1]
            t = (y - a[0]) / (b[0] - a[0])
            z, depth = a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t
            swell = thick * math.sin(math.pi * (0.12 + 0.76 * i / 5)) + 0.003
            rings.append([(x * half, y, z + depth * (1 - 0.10 * abs(x) ** 3) + dz) for x, dz in
                          ((-1, -0.03), (-1, 0.0), (-0.6, swell), (0, swell), (0.6, swell), (1, 0.0), (1, -0.03))])
        add_loft("cover", rings, material=m[material], parent=root, u_scale=0.4, v_scale=high - low)

    for s in (-1, 1):
        arm = w + 0.022
        if model == "cr400bf":
            box("arm_panel", (0.036, 0.30, 0.36), (s * arm, 0.42, 0.005), shell, 0.016)
            box("arm_top", (0.056 if first else 0.042, 0.034, 0.36), (s * arm, 0.588, 0.02), trim if first else dark, 0.014)
            box("wing", (0.04, 0.25, 0.115), (s * (w - 0.028), 1.03, -0.125), cloth, 0.018, (-0.12, s * 0.28, 0))
        elif model == "e5":
            box("arm_panel", (0.032, 0.25, 0.40), (s * arm, 0.45, 0.005), shell, 0.014)
            box("arm_top", (0.048, 0.03, 0.40), (s * arm, 0.590, 0.01), cloth if first else dark, 0.013)
            if first:
                box("wing", (0.05, 0.22, 0.12), (s * (w - 0.03), 1.06, -0.12), cloth, 0.022, (-0.12, s * 0.30, 0))
                box("reading_lamp", (0.022, 0.05, 0.028), (s * (w - 0.004), 1.10, -0.055), white, 0.008)
        elif model == "acela":
            tube("arm_loop", [(s * arm, 0.36, -0.14), (s * arm, 0.545, -0.15), (s * arm, 0.572, -0.10), (s * arm, 0.572, 0.17), (s * arm, 0.53, 0.20)], 0.016, trim)
            box("arm_top", (0.058, 0.042, 0.32), (s * arm, 0.592, 0.03), dark, 0.018)
            box("bolster", (0.05, 0.42, 0.05), (s * (w - 0.036), 0.70, -0.062), cloth, 0.022, (-0.20, 0, 0))
        else:
            box("arm_panel", (0.028, 0.20, 0.10), (s * arm, 0.47, -0.12), dark, 0.012)
            box("arm_top", (0.046, 0.04, 0.36), (s * arm, 0.585, 0.0), dark, 0.018)
            box("wing", (0.03, 0.19, 0.12), (s * (w - 0.05), 1.05, -0.12), accent, 0.013, (-0.1, s * 0.34, 0))
        for z in (-0.13, 0.17):
            if model in ("cr400bf", "acela"):
                tube("leg", [(s * 0.15, 0.31, z * 0.6), (s * 0.17, 0.02, z), (s * 0.17, 0.02, z + 0.02)], 0.018, trim)
    if model in ("e5", "lyria"):
        box("pedestal", (0.24, 0.27, 0.20), (0, 0.16, -0.01), dark, 0.03)
        box("foot", (0.34, 0.03, 0.34), (0, 0.016, 0.0), trim, 0.01)
    else:
        box("beam", (2 * w - 0.04, 0.05, 0.26), (0, 0.30, 0.02), dark, 0.012)
    if model == "cr400bf":
        cover(0.98, 1.155 if first else 1.12, w - 0.045, white)
        box("cloth_fold", (2 * w - 0.10, 0.012, 0.10), (0, back[-1][0] + 0.002, -0.205), white, 0.005)
        if first:
            cover(0.99, 1.10, w - 0.09, accent, 0.045)
    elif model == "e5":
        cover(0.93, 1.13 if not first else 1.17, w - 0.028, accent if not first else white)
        if first:
            cover(0.99, 1.13, w - 0.075, accent, 0.05)
        for i in range(3):
            box("stitch", (2 * w - 0.10, 0.006, 0.006), (0, 0.55 + 0.11 * i, 0.0 - 0.055 * i - 0.004), dark, 0)
    elif model == "acela":
        cover(0.47, 0.93, w * 0.54, accent, 0.010)
        cover(0.97, 1.13, w - 0.055, cloth if first else accent, 0.036)
    else:
        cover(0.965, 1.125, w - 0.05 if first else w - 0.055, accent, 0.03)
        box("seam", (2 * w - 0.05, 0.008, 0.008), (0, 0.80, -0.072 if first else -0.082), accent, 0)
    if first:
        rest = {"cr400bf": (0.40, 0.045, 0.16), "e5": (0.44, 0.075, 0.27), "acela": (0.40, 0.045, 0.14), "lyria": (0.36, 0.04, 0.13)}[model]
        box("leg_rest", rest, (0, 0.27, 0.268), cloth, 0.02, (-0.9 if model == "e5" else -0.35, 0, 0))
    pad("pan_shell", [(0.305, w - 0.02, 0.045, 0.225), (0.35, w, 0.05, 0.245)], shell, 0.4)
    pad("pan", [(0.345, w - 0.008, 0.052, 0.238), (0.40, w, 0.054, 0.247), (0.432, w - 0.018, 0.052, 0.228), (0.438, w - 0.06, 0.05, 0.19)], cloth, 0.4)
    if model != "e5":
        box("tray", (0.36, 0.23, 0.024), (0, 0.756, -0.278), white if model != "acela" else dark, 0.011, (-0.17, 0, 0))
    else:
        box("tray", (0.38, 0.25, 0.022), (0, 0.76, -0.274), "theme_wood", 0.010, (-0.17, 0, 0))
    box("latch", (0.07, 0.026, 0.024), (0, 0.885, -0.302), trim, 0.006)
    tube("magazine_net", [(-0.15, 0.60, -0.22), (-0.15, 0.50, -0.235), (0.15, 0.50, -0.235), (0.15, 0.60, -0.22)], 0.006, trim)
    make_socket("socket_throw", (0, 0.438, 0), parent=root,
                extras={"hostSurface": "pan", "surfaceBounds": [-w, w, -0.18, 0.28, 0.438]})
    export_glb(os.path.join(out_dir, "interior", "seat-" + model + ("" if first else "-standard") + ".glb"))


def regional_cafe(out_dir, model):
    reset_scene()
    root = make_group(model + "_galley")
    m = get_foundry_materials()
    box, tube, _ = fittings(root, m)
    steel, dark, white = "espresso_chrome", "matte_slate", "bistro_table_white"

    def desk(name, low, high, half_x, half_z, material, power=0.5, shift=0.0):
        def lobe(t):
            return math.copysign(abs(t) ** power, t)

        rings = [[(shift + half_x * lobe(math.cos(a)), y, half_z * lobe(math.sin(a))) for a in (i * math.pi / 24 for i in range(48))]
                 for y in (low, high)]
        add_loft(name, rings, material=m[material], parent=root, u_scale=9, v_scale=max(0.05, high - low))

    if model == "cr400bf":
        # Rounded sales point: pale base, two steel bumper rails, veneer back wall with a lit canopy.
        desk("base", 0.0, 0.93, 0.42, 1.88, "theme_ceiling", 0.62)
        desk("top", 0.955, 1.009, 0.475, 1.94, white, 0.62)
        for y in (0.52, 0.80):
            desk("bumper", y - 0.035, y + 0.035, 0.445, 1.91, steel, 0.62)
        desk("kick", 0.0, 0.10, 0.428, 1.89, dark, 0.62)
        box("veneer", (0.10, 1.84, 1.7), (-0.33, 0.92, -0.95), "theme_wood", 0.02)
        box("menu", (0.012, 0.52, 0.36), (-0.272, 1.46, -1.3), white, 0.004)
        for j in range(4):
            box("menu_row", (0.006, 0.035, 0.30), (-0.262, 1.64 - 0.11 * j, -1.3), ["bistro_aubergine", "theme_headrest_accent", "matte_slate", "pastry_golden"][j], 0)
        box("steel_door", (0.02, 1.05, 0.62), (-0.272, 1.40, -0.55), steel, 0.01)
        for j in range(12):
            box("snack", (0.17, 0.11, 0.028), (0.20 + 0.03 * (j % 2), 1.055, -0.92 + 0.115 * j),
                ["pastry_golden", "ceramic_cream", "bistro_aubergine"][j % 3], 0.008, (0.45, 0.2, 0))
    elif model == "e5":
        # The real E5 has no buffet: a quiet corner in its Green car finish.
        box("desk", (0.72, 0.93, 3.70), (0.0, 0.465, 0), "theme_wood", 0.05)
        box("plinth", (0.70, 0.10, 3.66), (0.03, 0.05, 0), dark, 0.01)
        box("top", (0.82, 0.054, 3.82), (0.03, 0.982, 0), white, 0.022)
        for z in (-1.38, -0.46, 0.46, 1.38):
            box("reveal", (0.014, 0.70, 0.86), (0.362, 0.50, z), "theme_wainscot", 0.006)
            box("wash_light", (0.012, 0.012, 0.80), (0.374, 0.875, z), "cove_led_warm")
        box("tower", (0.40, 1.86, 1.05), (-0.20, 0.93, -1.32), "theme_wood", 0.03)
        for j in range(3):
            box("niche", (0.02, 0.21, 0.88), (0.005, 1.17 + 0.25 * j, -1.32), "theme_wainscot", 0.006)
            for k in range(6):
                add_cylinder("tea", 0.032, 0.15, (0.055, 1.145 + 0.25 * j, -1.65 + 0.13 * k), segments=10,
                             material=m[["ceramic_cream", "pastry_golden", "theme_headrest_accent"][(j + k) % 3]], parent=root)
            box("ledge", (0.12, 0.02, 0.90), (0.06, 1.06 + 0.25 * j, -1.32), "theme_brass", 0.004)
        box("kettle_base", (0.20, 0.03, 0.20), (0.04, 1.024, -0.35), dark, 0.01)
        add_cylinder("kettle", 0.075, 0.17, (0.04, 1.12, -0.35), radius_top=0.05, segments=16, material=m[steel], parent=root)
    elif model == "acela":
        # Black counter on a maple front, glass cooler, brushed uprights.
        box("front", (0.70, 0.94, 2.50), (0.02, 0.47, 0.66), "theme_wood", 0.03)
        for z in (-0.18, 0.24, 0.66, 1.08, 1.50):
            box("rib", (0.02, 0.90, 0.03), (0.376, 0.47, z), steel, 0.006)
        box("kick", (0.70, 0.12, 2.48), (0.035, 0.06, 0.66), dark, 0.01)
        box("counter", (0.92, 0.056, 2.60), (0.04, 0.981, 0.66), dark, 0.024)
        tube("rail", [(0.44, 0.74, -0.54), (0.49, 0.74, -0.50), (0.49, 0.74, 1.82), (0.44, 0.74, 1.86)], 0.018, steel)
        box("cooler", (0.74, 1.86, 1.24), (0.0, 0.93, -1.28), dark, 0.03)
        for j in range(4):
            y = 0.44 + 0.33 * j
            box("wire_shelf", (0.30, 0.018, 1.10), (0.225, y, -1.28), steel, 0.004)
            for k in range(7):
                add_cylinder("bottle", 0.042, 0.20, (0.30, y + 0.11, -1.75 + 0.157 * k), segments=10,
                             material=m[["glass_clear", "pastry_golden", "bistro_aubergine", "ceramic_cream"][(j * 2 + k) % 4]], parent=root)
        box("cooler_door", (0.014, 1.42, 1.16), (0.385, 1.03, -1.28), "glass_clear")
        tube("pull", [(0.392, 0.72, -0.76), (0.43, 0.72, -0.76), (0.43, 1.30, -0.76), (0.392, 1.30, -0.76)], 0.014, steel)
        box("register", (0.24, 0.12, 0.30), (0.0, 1.07, 0.10), dark, 0.02)
        box("register_screen", (0.03, 0.20, 0.28), (0.06, 1.22, 0.10), steel, 0.012, (0, 0, 0.3))
    else:
        # Upper deck: smoked guard round the stairs with a red band and a narrow standing shelf.
        box("guard", (0.05, 0.90, 3.66), (0.35, 0.45, 0), "frosted_glass", 0.018)
        for z in (-1.80, -0.90, 0.0, 0.90, 1.80):
            tube("post", [(0.35, 0.0, z), (0.35, 0.94, z)], 0.024, steel)
        box("band", (0.056, 0.12, 3.62), (0.35, 0.70, 0), "theme_headrest_accent", 0.01)
        tube("rail", [(0.35, 0.95, -1.84), (0.35, 0.95, 1.83), (-0.25, 0.95, 1.83)], 0.028, dark)
        box("landing_shelf", (0.82, 0.05, 0.494), (0.072, 0.984, 1.704), white, 0.024)
    make_socket("socket_lantern", (0.202, 1.009, 1.647), rot_y=0.18, scale=0.72, parent=root,
                extras={"hostSurface": model + "_service", "surfaceBounds": [0.062, 0.341, 1.511, 1.79, 1.009]})
    export_glb(os.path.join(out_dir, "interior", "cafe-" + model + ".glb"))

