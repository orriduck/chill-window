"""CR220J FXD3D. Sections in rail coordinates, see player-fleet.md."""

import math

from foundry_common import (
    add_box,
    add_cylinder,
    add_loft,
    add_tube,
    add_rounded_frame,
    add_rounded_pane,
    make_group,
    make_pbr_material,
)

# Rail height, half breadth, distance to foremost point, distance to side tangent.
# Vertical profile measured against the Guiyang side view. The transition
# around the shoulder is fitted separately to the two CARS three-quarter views.
SECTIONS = [
    (0.265, 1.055, 0.205, 1.73),
    (0.315, 1.197, 0.107, 1.65),
    (0.46, 1.32, 0.042, 1.61),
    (0.65, 1.402, 0.014, 1.57),
    (0.90, 1.457, 0.000, 1.54),
    (1.01, 1.47, 0.000, 1.53),
    (1.26, 1.49, 0.003, 1.53),
    (1.385, 1.50, 0.018, 1.56),
    (1.50, 1.507, 0.063, 1.60),
    (1.625, 1.513, 0.154, 1.69),
    (1.755, 1.518, 0.268, 1.77),
    (1.96, 1.52, 0.464, 1.94),
    (2.18, 1.52, 0.694, 2.12),
    (2.41, 1.52, 0.977, 2.37),
    (2.64, 1.51, 1.292, 2.66),
    (2.88, 1.50, 1.62, 2.95),
    (3.08, 1.487, 1.947, 3.24),
    (3.25, 1.47, 2.263, 3.52),
    (3.42, 1.438, 2.62, 3.83),
    (3.56, 1.395, 2.91, 4.10),
    (3.67, 1.332, 3.21, 4.33),
    (3.77, 1.242, 3.59, 4.56),
    (3.86, 1.067, 3.90, 4.83),
    (3.92, 0.79, 4.30, 5.08),
    (3.95, 0.42, 4.77, 5.25),
]
TIP = 9.55


def section(y):
    for a, b in zip(SECTIONS, SECTIONS[1:]):
        if y <= b[0] + 1e-6:
            t = (y - a[0]) / (b[0] - a[0])
            return tuple(p + (q - p) * t for p, q in zip(a[1:], b[1:]))
    raise ValueError(y)


def surface(y, t, depth=0):
    w, nose, tangent = section(y)
    a = min(abs(t), 1) * math.pi / 2
    x = w * math.sin(a)
    u = tangent - (tangent - nose) * math.cos(a) ** 0.86 + max(0, abs(t) - 1)
    return (math.copysign(x + depth * math.sin(a), t), y, TIP - u + depth * math.cos(a))


def build_fxd3d(root, hull, roof, panto, m):
    white, blue, black, steel, seal, lens = [
        m[k]
        for k in (
            "ext_slate",
            "ext_swiss_red",
            "ext_slate_dark",
            "ext_dark_steel",
            "ext_rubber",
            "headlamp_lens",
        )
    ]
    collector = make_pbr_material("fxd_collector", "#a12b24", roughness=0.31, metallic=0.38)

    gold = make_pbr_material("cr_badge", "#b48c48", roughness=0.27, metallic=0.54)

    # The skirt ends in front of the three-axle truck. Its bottom stays
    # separate from the level underside behind the cab.
    def ring(row, back):
        y, w, _, _ = row
        return [(-w, y, TIP - back)] + [surface(y, i / 20) for i in range(-20, 21)] + [(w, y, TIP - back)]

    add_loft(
        "fxd_body",
        [ring(row, 18.51) for row in SECTIONS[5:]],
        material=white,
        parent=hull,
        u_scale=39,
        v_scale=3,
    )
    add_loft(
        "chin",
        [ring(r, b) for r, b in zip(SECTIONS[:6], [2.31, 2.48, 2.70, 2.98, 3.31, 3.54])],
        material=steel,
        parent=hull,
        u_scale=8,
        v_scale=0.8,
    )

    def patch(name, rows, mat, depth, side=1, n=12, owner=hull):
        grid = []
        for (y, l, r), (yy, ll, rr) in zip(rows, rows[1:]):
            for h in [y] + [s[0] for s in SECTIONS if y < s[0] < yy]:
                t = (h - y) / (yy - y)
                left, right = l + (ll - l) * t, r + (rr - r) * t
                # Add extra samples at the curve-to-flat transition.
                grid.append([surface(h, side * (left + (right - left) * j / n), depth) for j in range(n + 1)])
        y, l, r = rows[-1]
        grid.append([surface(y, side * (l + (r - l) * j / n), depth) for j in range(n + 1)])
        if side < 0:
            grid = [g[::-1] for g in grid]
        add_loft(
            name,
            grid,
            closed_ring=False,
            cap_start=False,
            cap_end=False,
            material=mat,
            parent=owner,
            u_scale=max(0.02, abs(r - l)),
            v_scale=y - rows[0][0],
        )

    def front(name, rows, mat, d):
        patch(name, [(y, -w, w) for y, w in rows], mat, d, n=30)

    def strip(name, points, material, r=0.009, owner=hull):
        add_tube(name, points, radius=r, radial_segments=6, material=material, parent=owner)

    front(
        "nose_white",
        [(0.62, 0.58), (0.66, 0.8), (0.745, 0.995), (0.75, 1.0), (1.01, 1.0)],
        white,
        0.011,
    )
    # Preserve the angular sample pitch on the curved nose. Extend the
    # white apron aft on a separate tangent panel, sharing the edge at t=1.
    for side in (-1, 1):
        patch(
            "side_apron",
            [(0.75, 1, 1.001), (0.803, 1, 1.304), (0.901, 1, 1.796), (1.01, 1, 2.904)],
            white,
            0.011,
            side,
            2,
        )
    front(
        "carbon_mask",
        [
            (1.985, 0.13),
            (2.018, 0.34),
            (2.08, 0.54),
            (2.45, 0.565),
            (3.25, 0.60),
            (3.6, 0.635),
            (3.77, 0.765),
            (3.86, 0.91),
            (3.95, 1.0),
        ],
        black,
        0.015,
    )
    front(
        "windscreen_rubber",
        [
            (2.205, 0.34),
            (2.23, 0.408),
            (2.29, 0.461),
            (2.39, 0.486),
            (3.04, 0.498),
            (3.11, 0.478),
            (3.16, 0.414),
            (3.18, 0.32),
        ],
        seal,
        0.031,
    )
    front(
        "laminated_windscreen",
        [
            (2.25, 0.33),
            (2.28, 0.405),
            (2.34, 0.444),
            (2.42, 0.459),
            (3.02, 0.469),
            (3.087, 0.445),
            (3.13, 0.366),
        ],
        m["glass_window"],
        0.048,
    )
    front("sun_filter", [(2.99, 0.459), (3.072, 0.422), (3.116, 0.35)], steel, 0.059)
    front("marker_housing", [(3.49, 0.108), (3.60, 0.11)], steel, 0.030)
    front("top_led_bar", [(3.505, 0.080), (3.572, 0.084)], lens, 0.043)
    # Pair of curved service doors following the convex front, plus the
    # China Railway relief crest on the white bridge between the projectors.
    strip("hatch_centre", [surface(y, 0, 0.022) for y in (0.375, 0.61, 0.98, 1.27, 1.378)], seal, 0.007)
    strip(
        "crest_ring",
        [
            surface(1.68 + 0.092 * math.sin(i * 0.22), 0.051 * math.cos(i * 0.22), 0.032)
            for i in range(-4, 20)
        ],
        gold,
        0.018,
    )
    for y, w in [(1.685, 0.029), (1.57, 0.046)]:
        strip("crest_rail", [surface(y, t, 0.032) for t in (-w, 0, w)], gold, 0.014)
    strip("crest_stem", [surface(y, 0, 0.032) for y in (1.58, 1.62, 1.68)], gold, 0.015)
    power = make_group("power_end", parent=root)
    control = make_group("control_end", parent=root)
    # The traction transformer hangs between the trucks. The apron stops
    # ahead of the wheelsets, leaving all six axleboxes visible in profile.
    add_box("transformer", (2.50, 0.57, 4.18), (0, 0.702, -0.70), material=steel, parent=power, bevel=0.087)
    add_box("subframe", (2.63, 0.15, 14.36), (0, 0.994, -1.73), material=steel, parent=power, bevel=0.026)
    # Three separate brush marks on the waist above the passenger band.
    characters = [
        [
            [(2, 9), (0, 7)],
            [(2, 8.4), (9, 8.4)],
            [(2, 7), (2, 4.4), (8, 4.4), (8, 7), (2, 7)],
            [(2, 5.7), (8, 5.7)],
            [(4, 4.4), (1, 2.5)],
            [(3, 3.1), (8, 3.1), (6, 1.45), (1, 0.15)],
            [(3, 2.75), (6, 1.2), (9, 0.12)],
        ],
        [
            [(0.7, 8), (2.8, 5.6)],
            [(4, 9), (5.1, 6.2)],
            [(8.7, 8.7), (6.7, 5.2)],
            [(0.25, 4.8), (9.4, 4.8)],
            [(3.55, 3.4), (0.55, 0.4)],
            [(6.1, 3.4), (9, 0.4)],
        ],
        [
            [(2, 8.7), (2, 6), (7.6, 6), (7.6, 8.7), (2, 8.7)],
            [(0.3, 4.4), (9.3, 4.4)],
            [(3, 4.3), (2, 2.95), (7.7, 2.95), (7, 0.3), (5.1, 0.5)],
        ],
    ]
    for s in (-1, 1):
        for k, glyph in enumerate(characters):
            for stroke in glyph:
                strip(
                    "fuxing",
                    [
                        (
                            s * 1.524,
                            2.812 + y * 0.033,
                            -0.96 - s * ((k - 1) * 0.56 + (x - 4.5 + y * 0.15) * 0.035),
                        )
                        for x, y in stroke
                    ],
                    gold,
                    0.016,
                )
        rot = (0, s * math.pi / 2, 0)
        strip(
            "hatch_seal",
            [
                surface(y, s * t, 0.022)
                for y, t in [
                    (0.398, 0.0),
                    (0.40, 0.25),
                    (0.424, 0.366),
                    (0.497, 0.424),
                    (0.746, 0.455),
                    (1.045, 0.454),
                    (1.26, 0.435),
                    (1.33, 0.409),
                    (1.37, 0.364),
                    (1.388, 0.28),
                    (1.388, 0.14),
                    (1.388, 0),
                ]
            ],
            seal,
            0.009,
        )
        strip(
            "wiper_motor",
            [
                surface(y, s * t, 0.079)
                for y, t in [(2.22, 0.062), (2.35, 0.241), (2.52, 0.306), (2.61, 0.321)]
            ],
            steel,
            0.016,
        )
        strip(
            "wiper_blade",
            [surface(2.29 + i * 0.057, s * (0.235 + i * 0.013), 0.083) for i in range(11)],
            seal,
            0.012,
        )
        # Separate the swept blue cant, white keyline and charcoal cab side.
        patch(
            "cab_cheek",
            [
                (1.49, 0.40, 0.47),
                (1.62, 0.389, 0.686),
                (1.905, 0.468, 1.065),
                (2.12, 0.58, 1.73),
                (2.46, 0.60, 2.67),
                (2.75, 0.61, 3.05),
                (3.132, 0.645, 3.70),
                (3.31, 0.682, 2.81),
                (3.60, 0.716, 1.55),
            ],
            black,
            0.020,
            s,
            23,
        )
        patch(
            "swept_blue",
            [
                (1.96, 0.55, 0.61),
                (2.12, 0.574, 0.821),
                (2.40, 0.595, 1.09),
                (2.87, 0.613, 1.31),
                (3.23, 0.66, 1.535),
                (3.56, 0.706, 1.548),
                (3.68, 0.81, 1.36),
                (3.75, 0.89, 1.08),
            ],
            blue,
            0.035,
            s,
            18,
        )
        patch(
            "roof_ribbon",
            [
                (3.18, 1.64, 15.05),
                (3.30, 1.42, 15.86),
                (3.53, 1.24, 15.46),
                (3.625, 1.25, 15.265),
                (3.742, 1.03, 1.17),
            ],
            blue,
            0.022,
            s,
            10,
        )
        patch(
            "headlight_bezel",
            [
                (1.485, 0.247, 0.413),
                (1.533, 0.236, 0.481),
                (1.905, 0.384, 0.597),
                (1.966, 0.427, 0.559),
                (1.978, 0.501, 0.535),
            ],
            seal,
            0.044,
            s,
        )
        patch(
            "lamp_bucket",
            [(1.524, 0.266, 0.411), (1.56, 0.265, 0.440), (1.901, 0.411, 0.544), (1.933, 0.45, 0.511)],
            steel,
            0.053,
            s,
        )
        for h, t, r in [(1.628, 0.349, 0.064), (1.811, 0.436, 0.086)]:
            for k, mat in [(1.22, m["ext_ivory"]), (0.9, lens)]:
                patch(
                    "projector",
                    [
                        (
                            h + r * k * math.sin(a),
                            t - r * k * 0.50 * math.cos(a),
                            t + r * k * 0.50 * math.cos(a),
                        )
                        for a in (-1.51, -1.04, -0.54, 0, 0.54, 1.04, 1.51)
                    ],
                    mat,
                    0.084 - k * 0.012,
                    s,
                    6,
                )
        # Two distinct quarter lights in the cab cheek.
        for polygon in [
            [(2.34, 1.50, 1.59), (2.43, 1.357, 1.954), (2.69, 1.593, 1.663)],
            [(2.554, 1.99, 2.11), (2.655, 1.828, 2.26), (2.96, 1.434, 1.973), (3.022, 1.73, 1.90)],
        ]:
            patch("quarter_seal", polygon, seal, 0.039, s, 5)
            patch(
                "quarter_light",
                [(y, l + 0.023, r - 0.023) for y, l, r in polygon],
                m["glass_window"],
                0.047,
                s,
                5,
            )
        strip(
            "fairing_joint",
            [
                surface(y, s * t, 0.034)
                for y, t in [
                    (0.39, 1.39),
                    (0.68, 1.58),
                    (1.08, 1.65),
                    (1.51, 1.49),
                    (1.885, 1.10),
                    (1.973, 0.62),
                ]
            ],
            steel,
            0.008,
        )

        # The aft edge of the black mask tapers to a fine point before the cab.
        def flank(name, path, mat, depth, owner):
            patch(
                name,
                [(y, 1 + u - section(y)[2], 1 + 18.51 - section(y)[2]) for y, u in path],
                mat,
                depth,
                s,
                2,
                owner,
            )

        flank(
            "equipment_band",
            [
                (1.912, 5.38),
                (1.955, 5.16),
                (2.03, 5.225),
                (2.395, 5.865),
                (2.63, 6.476),
                (2.73, 6.911),
                (2.747, 7.12),
            ],
            black,
            0.016,
            power,
        )
        flank(
            "control_band", [(1.91, 5.38), (1.995, 5.23), (2.66, 6.62), (2.75, 7.23)], black, 0.016, control
        )
        flank("blue_spear", [(1.678, 5.07), (1.748, 4.31), (1.806, 5.27)], blue, 0.017, hull)
        for u, owner in [(6.84, power), (14.64, power), (7.47, control)]:
            z = TIP - u
            add_rounded_frame(
                "access_door", 0.737, 1.868, 0.017, 0.025, 0.069, 3, (s * 1.544, 2.065, z), rot, steel, owner
            )
            for dz in (-0.38, 0.38):
                strip(
                    "steel_rail",
                    [
                        (s * 1.548, 1.3, z + dz),
                        (s * 1.581, 1.354, z + dz),
                        (s * 1.581, 2.674, z + dz),
                        (s * 1.548, 2.714, z + dz),
                    ],
                    m["ext_wheel_steel"],
                    0.014,
                    owner,
                )
            for j in range(3):
                add_box(
                    "recessed_step",
                    (0.04, 0.056, 0.47),
                    (s * 1.547, 0.62 + 0.185 * j, z),
                    material=steel,
                    parent=owner,
                )
        for j in range(6):
            z = TIP - 9.09 - 1.59 * j
            add_rounded_frame(
                "control_seal",
                1.23,
                0.714,
                0.032,
                0.037,
                0.082,
                4,
                (s * 1.548, 2.334, z),
                rot,
                seal,
                control,
                0,
            )
            add_rounded_pane(
                "control_glazing", 1.22, 0.70, 0.064, 4, (s * 1.56, 2.334, z), rot, m["glass_window"], control
            )
        for z in (-7.86, -6.91, -5.96, -5.01):
            add_box("roof_intake", (0.025, 0.242, 0.81), (s * 1.484, 3.328, z), material=steel, parent=power)
            for j in range(5):
                add_box(
                    "fin",
                    (0.03, 0.013, 0.79),
                    (s * 1.495, 3.236 + j * 0.044, z),
                    material=black,
                    parent=power,
                )
        for j in range(5):
            add_box(
                "transformer_panel",
                (0.047, 0.452, 0.755),
                (s * 1.259, 0.705, -2.29 + j * 0.795),
                material=black,
                parent=power,
                bevel=0.014,
            )
        for z in (-5.64, 4.22):
            x = s * 1.038
            add_box(
                "three_axle_frame",
                (0.14, 0.21, 3.84),
                (x, 0.648, z),
                material=steel,
                parent=power,
                bevel=0.034,
            )
            for offset in (-1.60, 0, 1.60):
                add_box(
                    "bearing_guide",
                    (0.15, 0.27, 0.285),
                    (x, 0.514, z + offset),
                    material=m["cast_iron"],
                    parent=power,
                    bevel=0.018,
                )
                add_cylinder(
                    "cap",
                    0.088,
                    0.077,
                    (x + s * 0.094, 0.44, z + offset),
                    rot=(0, 0, math.pi / 2),
                    segments=12,
                    material=m["ext_wheel_steel"],
                    parent=power,
                )
                for j in (-1, 1):
                    strip(
                        "spring",
                        [
                            (
                                x + 0.07 * math.sin(a * 0.77),
                                0.45 + a * 0.014,
                                z + offset + j * 0.25 + 0.07 * math.cos(a * 0.77),
                            )
                            for a in range(24)
                        ],
                        m["ext_wheel_steel"],
                        0.014,
                        power,
                    )
    for z in (-5.35, 2.405):
        add_box("insulator_bed", (1.11, 0.108, 1.76), (0, 4.017, z), material=steel, parent=panto)
        for x in (-0.376, 0.376):
            strip(
                "collector_arms",
                [(x, 4.076, z - 0.64), (x, 4.30, z + 0.73), (x, 4.398, z - 0.47)],
                collector,
                0.032,
                panto,
            )
        strip(
            "head",
            [
                (-0.849, 4.288, z - 0.47),
                (-0.62, 4.416, z - 0.47),
                (0.62, 4.416, z - 0.47),
                (0.849, 4.288, z - 0.47),
            ],
            steel,
            0.029,
            panto,
        )
