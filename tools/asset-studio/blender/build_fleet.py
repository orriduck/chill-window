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

# Stationed sections (metres aft of tip, crown, chin, half breadth). The first two are
# sampled from the side traces in docs/landscape/train/refs/passing. Fit the common
# 18 m underframe without scaling wheels, sockets or the pantograph contact height.
SECTIONS = {
    "avelia": [
        (0, 1.21, 0.86, 0.12),
        (0.035, 1.32, 0.67, 0.35),
        (0.13, 1.40, 0.54, 0.59),
        (0.35, 1.52, 0.48, 0.81),
        (0.68, 1.69, 0.47, 0.998),
        (1.0, 1.85, 0.47, 1.138),
        (1.52, 2.09, 0.52, 1.317),
        (2.19, 2.42, 0.64, 1.44),
        (2.91, 2.91, 0.814, 1.49),
        (3.34, 3.22, 0.925, 1.51),
        (3.94, 3.49, 0.96, 1.52),
        (4.68, 3.58, 0.96, 1.52),
    ],
    "inoui": [
        (0, 1.34, 0.89, 0.23),
        (0.052, 1.49, 0.70, 0.489),
        (0.14, 1.602, 0.632, 0.691),
        (0.38, 1.727, 0.593, 0.89),
        (0.754, 1.932, 0.591, 1.061),
        (1.25, 2.17, 0.634, 1.251),
        (1.84, 2.52, 0.72, 1.39),
        (2.57, 3.08, 0.80, 1.474),
        (3.22, 3.682, 0.955, 1.512),
        (3.67, 3.99, 0.96, 1.52),
        (4.21, 4.196, 0.96, 1.52),
        (5.275, 4.28, 0.96, 1.52),
    ],
    # The FXD3D has a dedicated horizontal-section loft below.
    "cr220j": [(0, 3.95, 0.98, 1.52)],
}


def section_at(model, u):
    keys = SECTIONS[model]
    for a, b in zip(keys, keys[1:]):
        if u <= b[0]:
            return tuple(v + (w - v) * (u - a[0]) / (b[0] - a[0]) for v, w in zip(a[1:], b[1:]))
    return keys[-1][1:]


def lettering(model, parent, side, x, y, z, size, material):
    """Flat factory-applied service mark with metric UVs on the flank."""
    font = bpy.data.curves.new("service", "FONT")
    font.body = {"inoui": "inOUI", "avelia": "acela", "cr220j": "CR"}[model]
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
    exponent = {"avelia": 0.63, "inoui": 0.54}[model]

    def point(u, angle, offset):
        crown, base, breadth = section_at(model, u)
        sx = math.sin(angle)
        sy = math.cos(angle)
        rise = math.copysign(abs(sy) ** exponent, sy)
        h = (1 + rise) / 2
        x = (breadth + offset) * math.copysign(abs(sx) ** exponent, sx) * (1 - 0.11 * max(0, rise) ** 3)
        return (x, base + h * (crown - base) + offset * rise, tip - u + offset * 0.3)

    def patch(name, outline, mat, offset, side=1, n=18):
        rows = []
        for (a, l, r), (b, ll, rr) in zip(outline, outline[1:]):
            steps = 1 if a > 4.2 else max(1, math.ceil((b - a) / 0.115))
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
            u_scale=1.8,
            v_scale=outline[-1][0] - outline[0][0],
        )

    def mask(name, rows, mat, offset):
        patch(name, [(u, -w, w) for u, w in rows], mat, offset, n=24)

    # u measured back from the coupler cover. Angles around the shoulder start at the crown.
    if model == "avelia":
        mask(
            "blue_visor",
            [(1.89, 0.19), (2.22, 0.666), (2.46, 1.03), (2.88, 1.11), (3.54, 1.09), (4.46, 0.91)],
            "ext_swiss_red",
            0.010,
        )
        mask(
            "black_chevron",
            [(1.615, 0.061), (1.725, 0.295), (2.225, 0.74), (3.0, 0.732), (3.58, 0.632)],
            "ext_slate_dark",
            0.018,
        )
        glazing = [(2.09, 0.412), (2.23, 0.623), (3.17, 0.604), (3.33, 0.53)]
        lamp = [(0.882, 0.743, 0.855), (0.994, 0.629, 0.986), (1.30, 0.725, 1.058), (1.972, 1.007, 1.094)]
        quarter = [(3.12, 1.225, 1.32), (3.49, 1.076, 1.391), (4.18, 1.02, 1.386), (4.23, 1.08, 1.321)]
        mask("upper_signal", [(3.672, 0.132), (3.766, 0.179), (3.87, 0.14)], "ext_slate_dark", 0.037)
        mask("upper_lamp", [(3.714, 0.107), (3.785, 0.121)], "headlamp_lens", 0.052)
    else:
        mask(
            "black_brow",
            [(1.571, 0.09), (1.725, 0.386), (2.196, 0.709), (3.153, 0.709), (3.514, 0.643)],
            "ext_slate_dark",
            0.017,
        )
        glazing = [(2.137, 0.453), (2.286, 0.614), (3.209, 0.583), (3.41, 0.519)]
        lamp = [(0.87, 0.677, 0.751), (0.99, 0.599, 0.897), (1.316, 0.71, 0.957), (1.986, 0.951, 1.03)]
        quarter = [(3.52, 1.22, 1.251), (3.85, 1.072, 1.326), (4.544, 0.962, 1.349), (4.62, 1.042, 1.292)]
        mask("high_light_cowl", [(3.697, 0.292), (3.813, 0.241), (3.889, 0.107)], "ext_dark_steel", 0.026)
        mask("upper_lamp", [(3.729, 0.228), (3.785, 0.211)], "headlamp_lens", 0.039)
    mask("windscreen_seal", glazing, "ext_rubber", 0.026)
    mask("windscreen", [(u, w - 0.04) for u, w in glazing], "glass_window", 0.047)
    # Rounded coupler hatch. Its top seam crosses the crown ahead of the lamps.
    hatch = 0.65 if model == "avelia" else 0.61
    mask("hatch_top", [(hatch, 0.803), (hatch + 0.018, 0.803)], "ext_rubber", 0.018)
    for side in (-1, 1):
        patch("cab_quarter", quarter, "ext_slate_dark", 0.016, side, 10)
        patch("headlight_pocket", lamp, "ext_rubber", 0.026, side, 10)
        patch(
            "fairing_lens", [(u, l + 0.025, r - 0.025) for u, l, r in lamp], "ext_dark_steel", 0.036, side, 8
        )
        add_tube(
            "service_joint",
            [
                point(2.14 + 0.34 * math.sin(t), side * t, 0.023)
                for t in (0.87, 1.02, 1.24, 1.49, 1.57, 1.72, 1.98, 2.21)
            ],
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
            [point(u0 + j * 0.072, side * (0.07 + 0.035 * j), 0.061) for j in range(11)],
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
    build_power_roof(mats, roof, panto)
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
    cab_fittings(model, hull, mats, tip)
    us = sorted({i * 0.18 for i in range(31)} | {s[0] for s in SECTIONS[model]} | {6.35, 6.42, 17.25, 18.51})
    for u in us:
        top, base, width = section_at(model, u)
        ring = []
        for i in range(count):
            a = math.tau * i / count

            def curve(t):
                return math.copysign(abs(t) ** ({"avelia": 0.63, "inoui": 0.54}[model]), t)

            h = (1 + curve(math.sin(a))) / 2
            x = width * curve(math.cos(a)) * (1 - 0.11 * max(0, 2 * h - 1) ** 3)
            ring.append(skin.verts.new((x, base + h * (top - base), tip - u)))
        rings.append(ring)
    for j, (front, back) in enumerate(zip(rings, rings[1:])):
        u = (us[j] + us[j + 1]) / 2
        for i in range(count):
            n = (i + 1) % count
            face = skin.faces.new((front[i], back[i], back[n], front[n]))
            x, y, z = face.calc_center_median()
            top, base, w = section_at(model, u)
            h = (y - base) / (top - base)
            trim = 0
            # Follow a single strip of the loft around the chin. A horizontal
            # world-height cutoff stair-steps across a changing cross-section.
            if h < 0.084 and u > 0.69:
                trim = 1
            if model == "avelia":
                if h > 0.80 and u >= 3.27:
                    trim = 2
                if 0.073 < h < 0.11 and u > 5.52:
                    trim = 5
            elif model == "inoui":
                if h < 0.119 and u > 0.56:
                    trim = 3
            face.material_index = trim
    skin.faces.new(rings[0])
    skin.faces.new(list(reversed(rings[-1])))
    obj = finalize_bmesh(model + "_monocoque", skin, mats[colors[0]], parent=hull, smooth_angle_deg=52)
    for key in colors[1:]:
        obj.data.materials.append(mats[key])
    for side in (-1, 1):
        wall = make_group("wall_left" if side > 0 else "wall_right", parent=root)
        glass = make_group("window_left" if side > 0 else "window_right", parent=root)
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
            1.91 if model == "avelia" else 2.18,
            -0.73 if model == "avelia" else 1.37,
            1.04 if model == "avelia" else 0.64,
            mats["ext_swiss_red"],
        )
        if model == "avelia":
            for i in range(3):
                add_tube(
                    "acela_fin",
                    [
                        (side * 1.538, 2.53 - i * 0.185 - 0.48 * t, 1.52 - 0.21 * i - 0.80 * t + 0.24 * t * t)
                        for t in (0, 0.25, 0.50, 0.75, 1)
                    ],
                    radius=0.047,
                    radial_segments=6,
                    material=mats["ext_swiss_red"],
                    parent=wall,
                )
            add_box(
                "red_keyline",
                (0.023, 0.042, 11.64),
                (side * 1.507, 1.495, -2.56),
                material=mats["pinstripe"],
                parent=wall,
            )
        else:
            for i in range(18):
                add_box(
                    "upper_grille",
                    (0.045, 0.29, 0.032),
                    (side * 1.392, 3.905, -6.71 + i * 0.308),
                    rot=(0, 0, side * 0.38),
                    material=mats["ext_dark_steel"],
                    parent=wall,
                )
        for k in range(3):
            add_box(
                "recess",
                (0.049, 0.047, 0.55),
                (side * 1.50, 0.72 + k * 0.16, 3.34),
                material=mats["ext_dark_steel"],
                parent=wall,
            )
        # Different equipment bays and ventilation paths along the two power cars.
        vents = {"avelia": (-6.4, -4.1, -1.8, 0.5), "inoui": (-6.15, -1.24)}
        for z in vents[model]:
            add_box(
                "intake",
                (0.055, 0.48, 2.08),
                (side * 1.47, crown - 0.64, z),
                material=mats["ext_slate_dark"],
                parent=wall,
                bevel=0.02,
            )
            for row in range(6):
                add_box(
                    "louvre",
                    (0.036, 0.027, 2.01),
                    (side * 1.50, crown - 0.84 + row * 0.08, z),
                    rot=(0, 0, side * 0.27),
                    material=mats["ext_dark_steel"],
                    parent=wall,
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
            )
    if duplex:
        add_box("interdeck", (2.9, 0.06, 17.9), (0, 2.26, 0), material=mats["ext_dark_steel"], parent=floor)
    rows = {
        "inoui": [(1.44, 0.64, 1.24), (3.32, 0.73, 1.32)],
        "avelia": [(2.34, 0.84, 1.83)],
        "cr220j": [(2.34, 0.91, 1.48)],
    }[model]
    make_group("window_right", parent=root)
    make_group("wall_right", parent=root)
    centres = [2.2 * i for i in range(-3, 4)]
    day = [(y, h, [(z, w) for z in centres]) for y, h, w in rows]
    coach_flank(model, root, mats, shoulder, day, "left")
    if model == "cr220j":
        # Keep the same cantrail, door tooling and belt line. Berth and
        # suite openings are sized and centred on the actual roller blinds.
        kits = make_group("night_kit", parent=root)
        coach_flank(model, kits, mats, shoulder, [(2.13, 0.66, [(z, 1.08) for z in centres])], "berth")
        suite = [(z + dz, w) for z in (-5, 0, 5) for dz, w in ((-1.35, 1.88), (0.72, 1.62))]
        coach_flank(model, kits, mats, shoulder, [(2.32, 1.04, suite)], "suite")
    cabin_kit(model, root, mats, rows)


def coach_flank(model, root, mats, shoulder, rows, layout):
    duplex = model == "inoui"
    side = 1
    wall = make_group("wall_" + layout, parent=root)
    glass = make_group("window_" + layout, parent=root)
    rot = (0, math.pi / 2, 0)
    bottom = 0.34 if duplex else 0.89
    mid = (shoulder + bottom) / 2
    holes = [(z, y - mid, w, h) for y, h, bays in rows for z, w in bays]
    holes += [(z, 2.09 - mid, 0.84, 1.90) for z in (-8.3, 8.3)]
    add_wall_with_openings(
        "side", 18, shoulder - bottom, 0.09, holes, (1.47, mid, 0), rot, mats["ext_slate"], wall, 1, 0.003
    )
    for row, (y, h, bays) in enumerate(rows):
        band_y, band_h = (2.32, 1.10) if model == "cr220j" else (y, h + 0.11)
        add_wall_with_openings(
            "mask",
            15.38,
            band_h,
            0.022,
            [(z, y - band_y, w, h) for z, w in bays],
            (1.519, band_y, 0),
            rot,
            mats["ext_slate_dark"],
            wall,
            1,
            0.002,
        )
        if model == "cr220j":
            add_wall_with_openings(
                "liner",
                15.52,
                2.11,
                0.054,
                [(z, y - 2.135, w, h) for z, w in bays],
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
                3,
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
    if duplex:
        add_box(
            "silver_waist",
            (0.018, 0.54, 15.42),
            (side * 1.519, 2.23, 0),
            material=mats["ext_ivory"],
            parent=wall,
        )
    stripe_y = {"avelia": 3.01, "inoui": 2.59, "cr220j": 1.73}[model]
    add_box(
        "ribbon",
        (0.027, 0.28 if model == "avelia" else 0.135, 18),
        (side * 1.519, stripe_y, 0),
        material=mats["ext_swiss_red"],
        parent=wall,
    )
    if model == "avelia":
        add_box(
            "pinstripe",
            (0.02, 0.055, 18),
            (side * 1.519, 1.38, 0),
            material=make_pbr_material("pinstripe", "#c8102e", roughness=0.26),
            parent=wall,
        )
    if model == "cr220j":
        add_box(
            "blue_cant",
            (0.023, 0.35, 18),
            (side * 1.519, 3.355, 0),
            material=mats["ext_swiss_red"],
            parent=wall,
        )
    lettering(
        model,
        wall,
        side,
        1.54,
        {"inoui": 2.23, "cr220j": 1.41, "avelia": 1.66}[model],
        4.4,
        0.33,
        mats["ext_swiss_red"],
    )
    for i, z in enumerate((-8.30, 8.30)):
        # Body-coloured doors and individual glazed lights. The leaf is a
        # separate moving object, including its surround and window.
        coat = "ext_swiss_red" if duplex else "ext_slate"
        leaf = make_group(f"vest_door_leaf_{layout}_{i}", parent=wall)
        add_box(
            "panel", (0.075, 1.905, 0.848), (1.509, 2.09, z), material=mats[coat], parent=leaf, bevel=0.015
        )
        w, h = {"avelia": (0.425, 0.67), "inoui": (0.30, 0.86), "cr220j": (0.45, 0.64)}[model]
        add_rounded_frame(
            "seal", 0.85, 1.91, 0.021, 0.063, 0.049, 3, (1.53, 2.09, z), rot, mats["ext_rubber"], wall, 0
        )
        add_rounded_pane(
            f"pane_vest_door_{layout}_{i}",
            w,
            h,
            0.085,
            5,
            (1.55, 2.39, z),
            rot,
            mats["ext_slate_dark"],
            glass,
        )
        add_cylinder(
            "release",
            0.033,
            0.02,
            (1.552, 1.83, z + 0.29),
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
        base = (0.37 + index * 1.88) if duplex else 1.08
        head = base + (1.82 if duplex else 2.10)
        for side in (-1, 1):
            rot = (0, side * math.pi / 2, 0)
            mid = (head + base) / 2
            holes = [(i * 2.2, cy - mid, width, height) for i in range(-3, 4)]
            if model != "cr220j":
                add_wall_with_openings(
                    "liner",
                    15.52,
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
                if duplex:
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
                    (0.126, 0.029, 15.5),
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
                "floor", (2.91, 0.068, 17.98), (0, base - 0.034, 0), material=mats["theme_floor"], parent=kit
            )
            for side in (-1, 1):
                add_box(
                    "lower_skirt",
                    (0.11, 0.57, 17.94),
                    (side * 1.469, 0.63, 0),
                    material=mats["theme_wainscot"],
                    parent=kit,
                )
                add_box(
                    "end_wall",
                    (2.92, 3.70, 0.048),
                    (0, 2.22, side * 8.965),
                    material=mats["theme_wainscot"],
                    parent=kit,
                )
                # The lower saloon ends before the articulated wheel housing.
                add_box(
                    "wheel_housing",
                    (2.84, 0.74, 1.10),
                    (0, 0.74, side * 8.405),
                    material=mats["theme_wainscot"],
                    parent=kit,
                    bevel=0.035,
                )
                for deck in (0.37, 2.25):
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
                y = 0.37 + (j + 1) * 0.188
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
                    (0.97, 0.85, z),
                    material=mats["bistro_aubergine"],
                    parent=stair,
                    bevel=0.043,
                )
                add_box(
                    "bistro_top",
                    (0.81, 0.045, 2.91),
                    (0.96, 1.352, z),
                    material=mats["bistro_table_white"],
                    parent=stair,
                    bevel=0.02,
                )
                for j in range(3):
                    add_box(
                        "display",
                        (0.3, 0.026, 1.92),
                        (1.225, 1.43 + 0.242 * j, z),
                        material=mats["theme_brass"],
                        parent=stair,
                    )
                    for k in range(8):
                        add_box(
                            "stock",
                            (0.18, 0.151, 0.15),
                            (1.18, 1.52 + 0.242 * j, z - 0.8 + 0.22 * k),
                            material=mats["pastry_golden" if (j + k) % 2 else "ceramic_cream"],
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
