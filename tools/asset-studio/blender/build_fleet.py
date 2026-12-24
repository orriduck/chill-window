"""Player stock. Run npm run assets:build -- --only=fleet from the project root."""

import math
import os
import sys

import bmesh
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_train import build_power_roof, build_coach_shell
from fleet_furniture import seat, cafe, chinese_berth, bistro_booth
from build_interior import build_armchair, build_sleeper_berth
from foundry_common import (
    add_box,
    add_tube,
    add_cylinder,
    add_rounded_frame,
    add_rounded_pane,
    add_loft,
    add_wall_with_openings,
    make_group,
    make_socket,
    get_foundry_materials,
    finalize_bmesh,
    export_glb,
    reset_scene,
    make_pbr_material,
)

# Broadside picks in source pixels: X, top, bottom of the nose, fitted half-width
# in metres. See player-fleet.md for the exact photographs, raster sizes and
# the limits of fitting a silhouette without camera calibration.
PROFILE_TRACES = {
    "avelia": (
        620,
        360,
        3.58,
        [
            (113, 548, 579, 0.29),
            (114, 545, 581, 0.46),
            (117, 542, 582, 0.592),
            (124, 537, 583, 0.705),
            (140, 527, 585, 0.866),
            (158, 518, 591, 1.009),
            (184, 507, 600, 1.139),
            (207, 496, 601, 1.247),
            (233, 484, 601, 1.332),
            (259, 473, 596, 1.392),
            (285, 460, 592, 1.438),
            (316, 442, 586, 1.47),
            (353, 420, 581, 1.49),
            (392, 398, 579, 1.506),
            (423, 384, 579, 1.515),
            (454, 373, 580, 1.52),
            (485, 365, 581, 1.52),
            (517, 361, 582, 1.52),
            (534, 360, 582, 1.52),
        ],
    ),
    "inoui": (
        358,
        28,
        4.28,
        [
            (1026, 282, 312, 0.382),
            (1025, 278, 315, 0.520),
            (1021, 272, 318, 0.64),
            (1014, 266, 320, 0.76),
            (999, 257, 323, 0.907),
            (978, 245, 330, 1.043),
            (955, 234, 348, 1.166),
            (925, 219, 349, 1.28),
            (892, 203, 348, 1.363),
            (859, 186, 344, 1.414),
            (822, 166, 333, 1.454),
            (778, 141, 331, 1.485),
            (741, 122, 330, 1.498),
            (707, 104, 330, 1.51),
            (670, 85, 330, 1.515),
            (635, 68, 330, 1.52),
            (600, 54, 330, 1.52),
            (565, 42, 330, 1.52),
            (527, 33, 330, 1.52),
            (482, 28, 330, 1.52),
            (455, 28, 330, 1.52),
        ],
    ),
}
SECTIONS = {"cr220j": [(0, 3.95, 0.98, 1.52)]}
for name, (rail, roof_y, height, picks) in PROFILE_TRACES.items():
    scale = height / (rail - roof_y)
    SECTIONS[name] = [
        (abs(x - picks[0][0]) * scale, (rail - y) * scale, (rail - bottom) * scale, w)
        for x, y, bottom, w in picks
    ]


def section_at(model, u):
    """Monotone Hermite interpolation. Suppress overshoot at skirt and roof extrema."""
    keys = SECTIONS[model]
    for i, (a, b) in enumerate(zip(keys, keys[1:])):
        if u > b[0]:
            continue
        span = b[0] - a[0]
        t = (u - a[0]) / span

        def slope(j, k):
            left, mid = keys[max(0, j - 1)], keys[j]
            if j == len(keys) - 1:
                return 0
            right = keys[j + 1]
            after = (right[k] - mid[k]) / (right[0] - mid[0])
            if j == 0:
                return after
            before = (mid[k] - left[k]) / (mid[0] - left[0])
            return 2 * before * after / (before + after) if before * after > 0 else 0

        return tuple(
            a[k]
            + (b[k] - a[k]) * t * t * (3 - 2 * t)
            + span * t * (1 - t) * ((1 - t) * slope(i, k) - t * slope(i + 1, k))
            for k in (1, 2, 3)
        )
    return keys[-1][1:]


def cab_exponent(model, u):
    blend = min(1, u / 2.2)
    blend = blend * blend * (3 - 2 * blend)
    return (0.405 + 0.225 * blend) if model == "avelia" else (0.36 + 0.18 * blend)


def cab_surface(model, u, angle, offset=0):
    """One continuous surface for the skin, its glass, the seals and the access panels."""
    crown, base, breadth = section_at(model, u)
    exponent = cab_exponent(model, u)

    def corner(t):
        return math.copysign(abs(t) ** exponent, t)

    rise = corner(math.cos(angle))
    x = (breadth + offset) * corner(math.sin(angle)) * (1 - 0.11 * max(0, rise) ** 3)
    return x, base + (1 + rise) * 0.5 * (crown - base) + offset * rise


def lettering(model, parent, side, x, y, z, size, material, text=None):
    """Flat factory-applied service mark with metric UVs on the flank."""
    font = bpy.data.curves.new("service", "FONT")
    font.body = text or {"inoui": "inOUI", "avelia": "acela", "cr220j": "CR"}[model]
    font.resolution_u = 3
    font.align_x, font.align_y = "CENTER", "CENTER"
    font.shear = 0.18 if model == "cr220j" else 0
    font.size = size
    source = bpy.data.objects.new("outline", font)
    bpy.context.collection.objects.link(source)
    bm = bmesh.new()
    bm.from_mesh(source.to_mesh())
    source.to_mesh_clear()
    bpy.data.objects.remove(source, do_unlink=True)
    for v in bm.verts:
        u, h, _ = v.co
        v.co = (side * x, y + h, z - side * u)
    finalize_bmesh("service_mark", bm, material, parent=parent, smooth=False, recalc_normals=False)


def cab_fittings(model, hull, mats, tip):
    """Conform the glazing, bezels, light lenses and seals to the individual cab cross sections."""

    def point(u, angle, offset):
        x, y = cab_surface(model, u, angle, offset)
        return x, y, tip - u

    # Glazing and panel lines use the same registration as the loft.
    rail, roof, height, picks = PROFILE_TRACES[model]
    scale = height / (rail - roof)

    def side_point(x, y):
        u = abs(x - picks[0][0]) * scale
        top, base, _ = section_at(model, u)
        rise = 2 * ((rail - y) * scale - base) / (top - base) - 1
        angle = math.acos(math.copysign(min(1, abs(rise)) ** (1 / cab_exponent(model, u)), rise))
        return u, angle

    def side_outline(pixels):
        return [(*side_point(x, upper), side_point(x, lower)[1]) for x, upper, lower in pixels]

    def patch(name, outline, mat, offset, side=1, n=18):
        rows = []
        for (a, l, r), (b, ll, rr) in zip(outline, outline[1:]):
            steps = max(1, math.ceil((b - a) / 0.144))
            for j in range(steps):
                t = j / steps
                left, right = (1 - t) * l + t * ll, (1 - t) * r + t * rr
                rows.append(
                    [
                        point(a + (b - a) * t, side * (left + (right - left) * k / n), offset)
                        for k in range(n + 1)
                    ]
                )
        u, l, r = outline[-1]
        rows.append([point(u, side * (l + (r - l) * k / n), offset) for k in range(n + 1)])
        if side < 0:
            rows = [row[::-1] for row in rows]
        add_loft(
            name,
            rows,
            closed_ring=False,
            cap_start=False,
            cap_end=False,
            material=mats[mat],
            parent=hull,
            # The window shader draws the black border from pane UVs of 0 to 1.
            u_scale=1.0 if mat == "driver_glass" else 1.8,
            v_scale=1.0 if mat == "driver_glass" else outline[-1][0] - outline[0][0],
        )

    def mask(name, rows, mat, offset):
        patch(name, [(u, -w, w) for u, w in rows], mat, offset, n=24)

    # u measured back from the coupler cover. Angles around the shoulder start at the crown.
    if model == "avelia":
        mask(
            "blue_visor",
            [
                (1.91, 0.125),
                (2.29, 0.554),
                (2.72, 0.928),
                (3.19, 1.026),
                (3.62, 1.001),
                (4.34, 0.978),
                (5.10, 0.804),
            ],
            "ext_swiss_red",
            0.010,
        )
        mask(
            "black_chevron",
            [(1.83, 0.048), (2.04, 0.297), (2.63, 0.71), (3.6, 0.688), (4.34, 0.626)],
            "ext_slate_dark",
            0.018,
        )
        glazing = [(2.49, 0.445), (2.67, 0.626), (3.91, 0.59), (4.14, 0.506)]
        lamp = [(0.85, 0.742, 0.798), (0.998, 0.61, 0.961), (1.32, 0.727, 1.018), (2.17, 1.036, 1.085)]
        quarter = side_outline(
            [
                (345, 444, 448),
                (349, 439, 453),
                (358, 435, 460),
                (394, 424, 469),
                (405, 424, 469),
                (411, 429, 465),
            ]
        )
        mask("upper_signal", [(4.53, 0.109), (4.78, 0.163), (4.96, 0.122)], "ext_slate_dark", 0.037)
        mask("upper_lamp", [(4.6, 0.107), (4.72, 0.121)], "headlamp_lens", 0.052)
    else:
        mask(
            "black_brow",
            [(1.698, 0.077), (1.88, 0.382), (2.884, 0.753), (4.78, 0.68), (5.114, 0.627)],
            "ext_slate_dark",
            0.017,
        )
        glazing = [(2.704, 0.542), (2.855, 0.66), (4.72, 0.596), (4.875, 0.52)]
        lamp = [(1.035, 0.656, 0.706), (1.185, 0.537, 0.864), (1.61, 0.701, 0.961), (2.699, 1.016, 1.069)]
        quarter = side_outline(
            [
                (706, 143, 153),
                (701, 137, 160),
                (687, 130, 166),
                (625, 115, 175),
                (611, 116, 174),
                (602, 122, 169),
                (595, 133, 160),
            ]
        )
        mask(
            "high_light_cowl",
            [(5.21, 0.282), (5.45, 0.314), (5.65, 0.266), (5.69, 0.171)],
            "ext_dark_steel",
            0.026,
        )
        mask("upper_lamp", [(5.303, 0.234), (5.419, 0.213)], "headlamp_lens", 0.039)
    mask("windscreen_seal", glazing, "ext_rubber", 0.026)
    mask("windscreen", [(u, w - 0.04) for u, w in glazing], "driver_glass", 0.041)
    # Rounded coupler hatch. Its top seam crosses the crown ahead of the lamps.
    hatch = 0.513 if model == "avelia" else 0.585
    mask("hatch_top", [(hatch, 0.803), (hatch + 0.018, 0.803)], "ext_rubber", 0.018)
    for side in (-1, 1):
        # Project each inspection cover onto the curved shoulder. A planar
        # frame would disappear into the skin towards its upper corners.
        covers = (
            [(230, 540, 32, 42, -0.29), (262, 520, 24, 14, -0.25), (374, 548, 29, 17, 0.05)]
            if model == "avelia"
            else [(862, 263, 70, 57, 0.27), (809, 235, 33, 18, 0.26), (655, 272, 42, 23, -0.09)]
        )
        for cx, cy, width, depth, tilt in covers:
            edge = []
            for k in range(25):
                a = k * math.tau / 24
                dx = math.copysign(abs(math.cos(a)) ** 0.33, math.cos(a)) * width * 0.5
                dy = math.copysign(abs(math.sin(a)) ** 0.33, math.sin(a)) * depth * 0.5
                x = cx + dx * math.cos(tilt) - dy * math.sin(tilt)
                y = cy + dx * math.sin(tilt) + dy * math.cos(tilt)
                u, angle = side_point(x, y)
                edge.append(point(u, side * angle, 0.012))
            add_tube(
                "access_seal",
                edge,
                radius=0.0055,
                radial_segments=5,
                cap_ends=False,
                material=mats["ext_dark_steel"],
                parent=hull,
            )
        patch("cab_quarter", quarter, "ext_rubber", 0.019, side, 10)
        patch(
            "quarter_light",
            [(u, l + (r - l) * 0.13, r - (r - l) * 0.13) for u, l, r in quarter],
            "driver_glass",
            0.031,
            side,
            8,
        )
        patch("headlight_pocket", lamp, "ext_rubber", 0.026, side, 10)
        patch(
            "fairing_lens", [(u, l + 0.025, r - 0.025) for u, l, r in lamp], "ext_dark_steel", 0.036, side, 8
        )
        # The nose joint follows the narrow strip between the two hatches.
        seam = (
            [(224, 494), (229, 501), (235, 510), (241, 522), (246, 533), (252, 546), (257, 559), (262, 571)]
            if model == "avelia"
            else [
                (849, 187),
                (844, 199),
                (838, 212),
                (833, 224),
                (829, 236),
                (823, 250),
                (818, 265),
                (813, 280),
                (808, 292),
            ]
        )
        joint = []
        for x, y in seam:
            u, angle = side_point(x, y)
            joint.append(point(u, side * angle, 0.012))
        add_tube(
            "service_joint",
            joint,
            radius=0.006,
            radial_segments=5,
            material=mats["ext_rubber"],
            parent=hull,
        )
        for j in range(2):
            mid = lamp[j + 1][0]
            a = (lamp[j + 1][1] + lamp[j + 1][2]) / 2
            radius = 0.093 if j == 0 else 0.063
            patch(
                "projector",
                [
                    (mid + radius * math.sin(q), a - radius * math.cos(q), a + radius * math.cos(q))
                    for q in [-1.50, -0.86, -0.38, 0, 0.38, 0.86, 1.50]
                ],
                "headlamp_lens",
                0.052,
                side,
                6,
            )
        u0 = glazing[0][0] + 0.035
        add_tube(
            "wiper",
            [
                point(u0, side * 0.11, 0.055),
                point(u0 + 0.33, side * 0.24, 0.056),
                point(u0 + 0.55, side * 0.27, 0.056),
            ],
            radius=0.014,
            radial_segments=6,
            material=mats["ext_rubber"],
            parent=hull,
        )
        add_tube(
            "blade",
            [point(u0 + j * 0.109, side * (0.07 + 0.035 * j), 0.061) for j in range(11)],
            radius=0.012,
            radial_segments=6,
            material=mats["ext_rubber"],
            parent=hull,
        )
        add_tube(
            "hatch_joint",
            [
                point(hatch + 0.009, side * 0.795, 0.022),
                point(hatch + 0.025, side * 0.99, 0.024),
                point(hatch + 0.089, side * 1.227, 0.024),
                point(hatch + 0.16, side * 1.454, 0.024),
                point(hatch + 0.165, side * 1.57, 0.024),
                point(hatch + 0.144, side * 1.768, 0.024),
                point(hatch + 0.074, side * 2.019, 0.024),
                point(hatch - 0.028, side * 2.228, 0.024),
                point(hatch - 0.173, side * 2.501, 0.024),
                point(hatch - 0.226, side * 2.847, 0.024),
                point(hatch - 0.243, side * math.pi, 0.024),
            ],
            radius=0.009,
            radial_segments=6,
            material=mats["ext_rubber"],
            parent=hull,
        )


def tgv_power_flank(wall, side, mats):
    """SNCF production 1005 broadside. The service door is blind and the inlet follows the roof."""
    rot = (0, side * math.pi / 2, 0)
    steel, dark = mats["ext_dark_steel"], mats["ext_slate_dark"]

    def strip(name, x, y, z, w, h, length, mat):
        add_box(name, (w, h, length), (side * x, y, z), material=mat, parent=wall, bevel=0)

    def frame(name, x, y, z, length, h, mat):
        add_rounded_frame(
            name, length, h, 0.019, 0.024, min(0.082, h * 0.20), 3, (side * x, y, z), rot, mat, wall, 0
        )

    frame("service_door", 1.519, 2.29, 2.54, 0.623, 1.968, steel)
    for z in [2.09, 2.985]:
        strip("handhold_gutter", 1.523, 2.32, z, 0.019, 1.66, 0.077, steel)
        add_tube(
            "vertical_grip",
            [(side * x, y, z) for x, y in [(1.519, 1.52), (1.578, 1.6), (1.578, 3.04), (1.519, 3.12)]],
            radius=0.021,
            radial_segments=6,
            material=mats["ext_ivory"],
            parent=wall,
        )
    for y in [1.58, 2.48]:
        strip("lock", 1.543, y, 2.42, 0.036, 0.052, 0.183, dark)
    for y in [1.148, 0.897, 0.655]:
        strip("well", 1.38, y, 2.54, 0.10, 0.18, 0.575, dark)
        strip("step", 1.41, y - 0.08, 2.54, 0.132, 0.045, 0.571, mats["ext_ivory"])
    # A shallow charcoal sill with removable access panels below the white flank.
    strip("skirt", 1.344, 0.965, -2.34, 0.136, 0.511, 13.20, steel)
    strip("sill_joint", 1.435, 1.218, -2.34, 0.023, 0.023, 13.20, dark)
    for z in (-8.42, -6.43, -4.44, -2.45, -0.46, 1.53, 2.76):
        strip("break", 1.415, 0.965, z, 0.013, 0.501, 0.021, dark)
    for z in (-7.3, -5.4, -3.4, -1.36, 0.67, 2.13):
        strip("catch", 1.417, 1.053, z, 0.015, 0.033, 0.095, dark)
    # A single high register with regularly spaced aluminium louvres.
    for z in (-7.47, -4.95, -2.43, 0.09):
        length = 2.464
        for r in range(10):
            y = 3.592 + r * 0.050
            h = (y - 0.713) / (4.28 - 0.713)
            a = 2 * h - 1
            x = 1.52 * (1 - a ** (2 / 0.54)) ** (0.54 / 2) * (1 - 0.11 * a**3)
            strip("intake", x + 0.016, y, z, 0.031, 0.028, length, steel)
    lettering("inoui", wall, side, 1.534, 2.276, -0.79, 1.26, mats["ext_swiss_red"], "inOui")
    lettering("inoui", wall, side, 1.535, 2.83, -0.79 + side * 0.918, 0.412, mats["ext_swiss_red"], "TGV")


def power(model, root, mats):
    hull = make_group("chassis", parent=root)
    roof = make_group("roof", parent=root)
    panto = make_group("pantograph", parent=root)
    make_group("bogies", parent=root)  # shared Blender running gear attached at load
    make_group("floor_chassis", parent=root)
    if model == "cr220j":
        from fxd3d import build_fxd3d

        build_fxd3d(root, hull, roof, panto, mats)
        return
    build_power_roof(mats, roof, panto, giruno_shroud=False)
    crown = SECTIONS[model][-1][1]
    if crown > 3.58:
        roof.location.z = crown - 3.58
        panto.scale.z = (5.54 - crown) / (5.54 - 3.58)
        panto.location.z = 5.54 * (1 - panto.scale.z)
    # Continuous superelliptic skin. Share vertices across the wraparound windscreen,
    # brow, lower valance, cab glazing and side paint for seamless specular highlights.
    skin = bmesh.new()
    mats["pinstripe"] = make_pbr_material("pinstripe", "#c8102e", roughness=0.26)
    colors = ["ext_slate", "ext_slate_dark", "ext_swiss_red", "ext_ivory", "headlamp_lens", "pinstripe"]
    count = 56
    rings = []
    tip = 9.55
    mats["driver_glass"] = make_pbr_material(
        "driver_glass", "#34404b", roughness=0.204, metallic=0.27, coat_weight=0.56
    )
    cab_fittings(model, hull, mats, tip)
    # The auxiliary equipment lives between the power bogies. Each sloping skirt
    # is part of the cab itself, clear of the running gear and its central well.
    for side in (-1, 1):
        for i in range(5):
            add_box(
                "equipment_case",
                (0.56, 0.451, 1.042),
                (side * 1.105, 0.583, -2.27 + i * 1.073),
                material=mats["pinstripe" if model == "avelia" else "ext_dark_steel"],
                parent=hull,
                bevel=0.024,
                bevel_segments=1,
            )
            add_box(
                "handle",
                (0.015, 0.028, 0.167),
                (side * 1.39, 0.555, -2.27 + i * 1.073),
                material=mats["ext_ivory"],
                parent=hull,
                bevel=0,
            )
    # Keep the shaped end under the rubber diaphragm on curves and on straight track.
    joint = make_group("rear_collar", parent=hull)
    scale_y = crown / 3.58
    add_box(
        "seal",
        (2.55, 2.58 * scale_y, 0.715),
        (0, 2.236 * scale_y, -9.163),
        material=mats["ext_rubber"],
        parent=joint,
        bevel=0.097,
    )
    for i in range(5):
        add_rounded_frame(
            "diaphragm",
            2.42,
            2.2 * scale_y,
            0.145,
            0.064,
            0.282,
            3,
            (0, 2.26 * scale_y, -8.962 - i * 0.104),
            material=mats["ext_rubber"],
            parent=joint,
            bevel=0,
        )
    key_stations = {s[0] for s in SECTIONS[model]}
    # Avoid quantising adjacent rings onto each other in the Meshopt export.
    us = sorted(
        key_stations
        | {u for u in (i * 0.174 for i in range(42)) if min(abs(k - u) for k in key_stations) > 0.041}
        | {7.5, 17.25, 18.51}
    )
    # Pin two longitudinal edges to the painted skirt line. Interpolate
    # only the lower half of the ring, keeping glass and seals unchanged.
    rail, roof_y, height, picks = PROFILE_TRACES[model]
    marks = (
        [
            (158, 590),
            (207, 579),
            (258, 564),
            (316, 555),
            (360, 555),
            (392, 558),
            (425, 562),
            (464, 567),
            (500, 569),
        ]
        if model == "avelia"
        else [
            (978, 329),
            (955, 324),
            (925, 320),
            (892, 314),
            (859, 305),
            (822, 295),
            (778, 286),
            (741, 282),
            (707, 281),
            (670, 283),
            (635, 285),
            (600, 290),
            (565, 295),
            (455, 295),
        ]
    )
    scale = height / (rail - roof_y)
    octant = count // 8
    for u in us:
        ring = []
        border = (rail - marks[-1][1]) * scale
        for (x0, y0), (x1, y1) in zip(marks, marks[1:]):
            distance = abs(x0 - picks[0][0]) * scale
            t = (u - distance) / (abs(x1 - x0) * scale)
            if t <= 1:
                border = (rail - y0 + (y0 - y1) * max(t, 0)) * scale
                break
        top, base, _ = section_at(model, u)
        h = max(0.025, min(0.30, (border - base) / (top - base)))
        angle = math.asin((1 - 2 * h) ** (1 / cab_exponent(model, u)))
        for i in range(count):
            theta = math.pi / 2 - math.tau * i / count
            if i > count // 2:
                n = min(i - count // 2, count - i)
                turn = (
                    angle * n / octant
                    if n <= octant
                    else angle + (math.pi / 2 - angle) * (n - octant) / octant
                )
                theta = (-1 if i < 6 * octant else 1) * (math.pi / 2 + turn)
            x, y = cab_surface(model, u, theta)
            ring.append(skin.verts.new((x, y, tip - u)))
        rings.append(ring)
    for j, (front, back) in enumerate(zip(rings, rings[1:])):
        u = (us[j] + us[j + 1]) / 2
        for i in range(count):
            n = (i + 1) % count
            face = skin.faces.new((front[i], back[i], back[n], front[n]))
            y = face.calc_center_median().y
            top, base, _ = section_at(model, u)
            h = (y - base) / (top - base)
            trim = 0
            # Follow a single strip of the loft around the chin. A horizontal
            # world-height cutoff stair-steps across a changing cross-section.
            if 5 * octant <= i < 7 * octant and u > (0.62 if model == "avelia" else 0.635):
                trim = 5 if model == "avelia" and u > 5.23 else 1
            if model == "avelia" and h > 0.80 and u >= 4.34:
                trim = 2
            face.material_index = trim
    skin.faces.new(rings[0])
    skin.faces.new(list(reversed(rings[-1])))
    obj = finalize_bmesh(model + "_monocoque", skin, mats[colors[0]], parent=hull, smooth_angle_deg=52)
    for key in colors[1:]:
        obj.data.materials.append(mats[key])
    for side in (-1, 1):
        wall = make_group("wall_left" if side > 0 else "wall_right", parent=root)
        glass = make_group("window_left" if side > 0 else "window_right", parent=root)
        if model == "inoui":
            tgv_power_flank(wall, side, mats)
            continue
        # Sealed service door, framed cab quarter light and ventilation louvers.
        rot = (0, side * math.pi / 2, 0)
        add_rounded_frame(
            "cab_door",
            0.77,
            1.83,
            0.024,
            0.032,
            0.08,
            3,
            (side * 1.515, 2.08, 3.36),
            rot,
            mats["ext_dark_steel"],
            wall,
        )
        add_rounded_pane(
            "pane_cab", 0.45, 0.48, 0.07, 4, (side * 1.535, 2.50, 3.36), rot, mats["ext_slate_dark"], glass
        )
        add_tube(
            "recessed_grab",
            [
                (side * 1.52, 1.70, 3.06),
                (side * 1.56, 1.73, 3.06),
                (side * 1.56, 2.02, 3.06),
                (side * 1.52, 2.06, 3.06),
            ],
            radius=0.014,
            radial_segments=7,
            material=mats["ext_ivory"],
            parent=wall,
        )
        lettering(
            model,
            wall,
            side,
            1.526,
            1.91,
            -0.73,
            1.04,
            mats["ext_swiss_red"],
        )
        # Three separate tapered vanes. They sit ahead of the word on both sides.
        for i in range(3):
            vane = []
            for k in range(13):
                t = k / 12
                z = -0.73 + side * (1.22 + 0.89 * t)
                y = 2.76 - i * 0.25 - (0.59 - i * 0.11) * t - 0.29 * t * t
                half = 0.108 * math.sin(math.pi * t) ** 0.55 + 0.005
                vane.append([(side * 1.534, y + dy, z) for dy in (-half, half)])
            add_loft(
                "acela_fin",
                vane,
                closed_ring=False,
                cap_start=False,
                cap_end=False,
                material=mats["ext_swiss_red"],
                parent=wall,
                u_scale=0.21,
                v_scale=1.15,
            )
        for y, h, z, length, key, x in [
            (1.067, 0.055, -2.99, 11.8, "pinstripe", 1.482),
            (0.649, 0.185, -3.00, 11.82, "pinstripe", 1.288),
            (1.602, 0.447, -7.22, 3.41, "ext_swiss_red", 1.492),
        ]:
            add_box("rocker", (0.061, h, length), (side * x, y, z), material=mats[key], parent=wall)
        for k in range(3):
            add_box(
                "recess",
                (0.049, 0.047, 0.55),
                (side * 1.50, 0.72 + k * 0.16, 3.34),
                material=mats["ext_dark_steel"],
                parent=wall,
                bevel=0,
            )
        for z in (-6.4, -4.1, -1.8, 0.5):
            add_box(
                "intake",
                (0.055, 0.48, 2.08),
                (side * 1.47, crown - 0.64, z),
                material=mats["ext_slate_dark"],
                parent=wall,
                bevel=0.02,
                bevel_segments=1,
            )
            for row in range(6):
                add_box(
                    "louvre",
                    (0.036, 0.027, 2.01),
                    (side * 1.50, crown - 0.84 + row * 0.08, z),
                    rot=(0, 0, side * 0.27),
                    material=mats["ext_dark_steel"],
                    parent=wall,
                    bevel=0,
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


def coach(model, root, mats):
    floor = make_group("floor_chassis", parent=root)
    roof = make_group("roof", parent=root)
    make_group("gangway_bellows", parent=root)
    ends = make_group("end_bulkheads", parent=root)
    duplex = model == "inoui"
    crown = SECTIONS[model][-1][1]
    shoulder = crown - (0.34 if duplex else 0.42)
    make_group("bogies", parent=root)  # shared Blender running gear attached at load

    make_socket("interior_sockets", (0, 1.08, 0), parent=root)
    # Vaulted upper deck and rounded lower skirt, with continuous vestibule seals.
    for z in (-8.98, 8.98):
        add_box(
            "end_panel",
            (2.95, shoulder - 0.99, 0.055),
            (0, (shoulder + 0.99) / 2, z),
            material=mats["ext_slate_dark"],
            parent=ends,
            bevel=0.025,
        )

    # The Chinese roof has a pale crown and a blue shoulder that continues
    # the stripe on the cab. Keep the seam on the same section on every car.
    def arch(z, lo, hi):
        return [
            (1.52 * math.cos(i * math.pi / 48), shoulder + 0.42 * math.sin(i * math.pi / 48), z)
            for i in range(lo, hi + 1)
        ]

    segments = (
        [(0, 4, "ext_swiss_red"), (4, 44, "ext_slate"), (44, 48, "ext_swiss_red")]
        if model == "cr220j"
        else [(0, 48, "ext_swiss_red" if model == "avelia" else "ext_slate")]
    )
    for lo, hi, coat in segments:
        add_loft(
            "cant",
            [arch(-9, lo, hi), arch(9, lo, hi)],
            material=mats[coat],
            parent=roof,
            u_scale=3.28 * (hi - lo) / 48,
            v_scale=18,
        )
    for z in (-5.7, 5.7):
        add_box(
            "hvac", (1.3, 0.12, 2.8), (0, crown, z), material=mats["ext_dark_steel"], parent=roof, bevel=0.055
        )
        for i in range(12):
            add_box(
                "hvac_slot",
                (1.15, 0.025, 0.08),
                (0, crown + 0.062, z - 1.1 + i * 0.20),
                material=mats["ext_slate_dark"],
                parent=roof,
                bevel=0 if duplex else 0.008,
            )
    if duplex:
        tgv_underbody(root, mats)
        add_box(
            "interdeck",
            (2.9, 0.06, 17.9),
            (0, TGV_UPPER - 0.03, 0),
            material=mats["ext_dark_steel"],
            parent=floor,
        )
    rows = {
        "inoui": [(TGV_LOWER + 1.07, 0.64, 1.24), (TGV_UPPER + 1.07, 0.73, 1.32)],
        "avelia": [(2.34, 0.84, 1.83)],
        "cr220j": [(2.34, 0.91, 1.48)],
    }[model]
    make_group("window_right", parent=root)
    make_group("wall_right", parent=root)
    centres = [2.2 * i for i in range(-3, 4)]
    day = [(y, h, [(z, w) for z in centres if not duplex or y > 2 or abs(z) < 6]) for y, h, w in rows]
    coach_flank(model, root, mats, shoulder, day, "left")
    if model in ("cr220j", "avelia"):
        # Keep the same cantrail, door tooling and belt line. Berth and
        # suite openings are sized and centred on the actual roller blinds.
        kits = make_group("night_kit", parent=root)
        coach_flank(model, kits, mats, shoulder, [(2.13, 0.66, [(z, 1.08) for z in centres])], "berth")
        suite = [(z + dz, w) for z in (-5, 0, 5) for dz, w in ((-1.35, 1.88), (0.72, 1.62))]
        coach_flank(model, kits, mats, shoulder, [(2.32, 1.04, suite)], "suite")
        if model == "avelia":
            # The right wall rotates through pi at assembly. Mirror the
            # asymmetric openings so the two short rows meet the pod blinds.
            pods = [(-z + 0.14, 0.44) for z in (2.2, 4.4, 6.6)]
            coach_flank(
                model,
                kits,
                mats,
                shoulder,
                [(2.13, 0.66, [(-z, 1.08) for z in (-4.4, -2.2, 0)]), (1.82, 0.48, pods), (2.80, 0.48, pods)],
                "pods",
            )
    cabin_kit(model, root, mats, rows)


def coach_flank(model, root, mats, shoulder, rows, layout):
    duplex = model == "inoui"
    side = 1
    wall = make_group("wall_" + layout, parent=root)
    glass = make_group("window_" + layout, parent=root)
    rot = (0, math.pi / 2, 0)
    bottom = TGV_LOWER if duplex else 0.89
    door_z = TGV_ENTRY if duplex else 8.30
    door_y = TGV_STEP + 0.95 if duplex else 2.09
    mid = (shoulder + bottom) / 2
    # +90° around Y maps the wall builder's local X to negative car Z.
    holes = [(-z, y - mid, w, h) for y, h, bays in rows for z, w in bays]
    holes += [(z, door_y - mid, 0.84, 1.90) for z in (-door_z, door_z)]
    if duplex:
        # Open the two lower corners to the articulated running gear.
        holes += [(s * 8.235, 0.622 - mid, 1.53, 0.644) for s in (-1, 1)]
    add_wall_with_openings(
        "side",
        18,
        shoulder - bottom,
        0.09,
        holes,
        (1.47, mid, 0),
        rot,
        mats["ext_slate"],
        wall,
        1,
        0 if model == "avelia" else 0.003,
    )
    if model == "avelia" and layout != "left":
        add_wall_with_openings(
            "liner",
            15.52,
            2.08,
            0.054,
            [(-z, y - 2.12, w, h) for y, h, bays in rows for z, w in bays],
            (1.393, 2.12, 0),
            rot,
            mats["theme_wainscot"],
            wall,
            1,
            0,
        )
    for row, (y, h, bays) in enumerate(rows):
        band_y, band_h = (2.32, 1.10) if model == "cr220j" else (y, h + 0.11)
        if model == "cr220j":
            add_wall_with_openings(
                "mask",
                15.38,
                band_h,
                0.022,
                [(-z, y - band_y, w, h) for z, w in bays],
                (1.519, band_y, 0),
                rot,
                mats["ext_slate_dark"],
                wall,
                1,
                0.002,
            )
            add_wall_with_openings(
                "liner",
                15.52,
                2.11,
                0.054,
                [(-z, y - 2.135, w, h) for z, w in bays],
                (1.393, 2.135, 0),
                rot,
                mats["theme_wainscot"],
                wall,
                1,
                0.003,
            )
            add_box(
                "sill",
                (0.126, 0.029, 15.5),
                (1.36, y - h / 2 - 0.019, 0),
                material=mats["theme_brass"],
                parent=wall,
                bevel=0.005,
            )
        for i, (z, w) in enumerate(bays):
            add_rounded_frame(
                "gasket",
                w - 0.046,
                h - 0.046,
                0.037,
                0.056,
                0.093,
                2 if model == "avelia" else 3,
                (1.505, y, z),
                rot,
                mats["ext_rubber"],
                wall,
                0,
            )
            add_rounded_pane(
                f"pane_win_{layout}_{row}_{i}",
                w,
                h,
                0.085,
                5,
                (1.508, y, z),
                rot,
                mats["glass_window"],
                glass,
            )
    if model == "avelia":
        # Amtrak's production band runs below the individual windows.
        red = make_pbr_material("pinstripe", "#d51b30", roughness=0.26)
        for y, h, length, coat in [
            (3.05, 0.224, 15.62, mats["ext_swiss_red"]),
            (1.53, 0.467, 15.62, mats["ext_swiss_red"]),
            (1.36, 0.048, 15.62, red),
            (1.005, 0.23, 17.98, red),
        ]:
            # The sleeper has stacked capsule lights that cross both blue bands.
            cuts = [
                (-z, cy - y, w + 0.045, wh + 0.045)
                for cy, wh, bays in rows
                if abs(cy - y) < (h + wh + 0.045) / 2
                for z, w in bays
            ]
            if cuts:
                add_wall_with_openings("belt", length, h, 0.022, cuts, (1.524, y, 0), rot, coat, wall, 1, 0)
            else:
                add_box("belt", (0.022, h, length), (1.524, y, 0), material=coat, parent=wall)
    if model == "cr220j":
        add_box("ribbon", (0.027, 0.135, 18), (1.519, 1.73, 0), material=mats["ext_swiss_red"], parent=wall)
        add_box(
            "blue_cant",
            (0.023, 0.35, 18),
            (side * 1.519, 3.355, 0),
            material=mats["ext_swiss_red"],
            parent=wall,
        )
    if model != "avelia":
        lettering(
            model,
            wall,
            side,
            1.54,
            {"inoui": 2.23, "cr220j": 1.41}[model],
            4.4,
            0.33,
            mats["ext_swiss_red"],
        )
    for i, z in enumerate((-door_z, door_z)):
        # Body-coloured doors and individual glazed lights. The leaf is a
        # separate moving object, including its surround and window.
        coat = "ext_slate"
        leaf = make_group(f"vest_door_leaf_{layout}_{i}", parent=wall)
        add_box(
            "panel", (0.075, 1.905, 0.848), (1.509, door_y, z), material=mats[coat], parent=leaf, bevel=0.015
        )
        w, h = {"avelia": (0.425, 0.67), "inoui": (0.30, 0.86), "cr220j": (0.45, 0.64)}[model]
        add_rounded_frame(
            "seal", 0.85, 1.91, 0.021, 0.063, 0.049, 3, (1.53, door_y, z), rot, mats["ext_rubber"], wall, 0
        )
        add_rounded_pane(
            f"pane_vest_door_{layout}_{i}",
            w,
            h,
            0.085,
            5,
            (1.55, door_y + 0.3, z),
            rot,
            mats["ext_slate_dark"],
            glass,
        )
        add_cylinder(
            "release",
            0.033,
            0.02,
            (1.552, door_y - 0.26, z + 0.29),
            rot=(0, 0, math.pi / 2),
            segments=12,
            material=mats["door_ready_led"],
            parent=leaf,
        )


def cabin_kit(model, root, mats, rows):
    """Inner face of the same apertures used by the outer skin. Y is above rail."""
    kit = make_group("cabin_kit", parent=root)
    duplex = model == "inoui"
    for index, (cy, height, width) in enumerate(rows):
        base = (TGV_LOWER, TGV_UPPER)[index] if duplex else 1.08
        head = base + (1.82 if duplex else 2.10)
        for side in (-1, 1):
            rot = (0, side * math.pi / 2, 0)
            mid = (head + base) / 2
            entry = duplex and index == 0
            span = 2 if entry else 3
            holes = [(i * 2.2, cy - mid, width, height) for i in range(-span, span + 1)]
            if model != "cr220j":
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
            depth = {"avelia": 0.44, "cr220j": 0.365, "inoui": 0.27}[model]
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
                material=mats["bistro_aubergine" if duplex else "ext_dark_steel"],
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
                deck = TGV_UPPER
                for leaf in (-1, 1):
                    add_box(
                        "intercar_door",
                        (0.438, 1.775, 0.046),
                        (leaf * 0.227, deck + 0.894, side * 8.909),
                        material=mats["theme_ceiling"],
                        parent=kit,
                        bevel=0.018,
                    )
                    add_box(
                        "door_light",
                        (0.315, 0.82, 0.024),
                        (leaf * 0.227, deck + 1.175, side * 8.876),
                        material=mats["frosted_glass"],
                        parent=kit,
                        bevel=0.011,
                    )
                    add_box(
                        "door_pull",
                        (0.022, 0.33, 0.05),
                        (leaf * 0.089, deck + 0.94, side * 8.849),
                        material=mats["ext_dark_steel"],
                        parent=kit,
                        bevel=0.009,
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
    base = make_group("paired_plinth")
    add_box(
        "extension",
        (0.36, 0.065, 15.4),
        (0.40, 0.0325, 0),
        material=m["theme_floor"],
        parent=base,
        bevel=0.003,
    )
    add_box(
        "edge", (0.02, 0.066, 15.4), (0.222, 0.033, 0), material=m["theme_brass"], parent=base, bevel=0.003
    )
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
    for model in SECTIONS:
        for kind, build in [("power", power), ("coach", coach)]:
            reset_scene()
            build(model, make_group(model + "_" + kind), get_foundry_materials())
            export_glb(os.path.join(out_dir, "train", model + "-" + kind + ".glb"))

        for first in (True, False):
            seat(out_dir, model, first)
        cafe(out_dir, model)

    for tiers in (2, 3):
        chinese_berth(out_dir, tiers)
    for style in ("second", "quiet", "family"):
        build_armchair(out_dir, style)
    build_coach_shell(out_dir, "compartment-wall.glb", "compartments")
    build_sleeper_berth(out_dir, tiers=3)
    cabin_modules(out_dir)


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1])
