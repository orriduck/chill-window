"""Player stock. Run npm run assets:build -- --only=fleet from the project root."""

import math
import os
import sys

import bmesh
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_train import build_power_roof, build_coach_shell, _add_sbb_plug_door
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
    'avelia': [
        (0, 1.93, 1.77, 0.08),
        (0.09, 2.02, 1.63, 0.46),
        (0.34, 2.2, 1.20, 0.82),
        (0.5, 2.31, 0.45, 0.99),
        (0.85, 2.50, 0.45, 1.18),
        (1.4, 2.82, 0.45, 1.35),
        (2.2, 3.24, 0.48, 1.48),
        (2.6, 3.49, 0.95, 1.51),
        (3.2, 3.54, 0.96, 1.52),
        (4.17, 3.58, 0.96, 1.52),
    ],
    'inoui': [
        (0, 1.43, 1.21, 0.09),
        (0.08, 1.59, 1, 0.4),
        (0.25, 1.85, 0.88, 0.68),
        (0.61, 2.25, 0.81, 1.03),
        (1.02, 2.60, 0.75, 1.24),
        (1.84, 3.26, 0.66, 1.46),
        (2.6, 3.74, 0.63, 1.50),
        (3, 3.96, 0.92, 1.51),
        (3.9, 4.23, 0.92, 1.52),
        (4.7, 4.28, 0.92, 1.52),
    ],
    'cr220j': [
        (0, 1.37, 1.11, 0.08),
        (0.08, 1.57, 0.37, 0.78),
        (0.27, 1.76, 0.28, 1.12),
        (0.46, 1.95, 0.28, 1.28),
        (0.98, 2.41, 0.27, 1.47),
        (1.62, 2.88, 0.26, 1.52),
        (2.26, 3.25, 0.27, 1.52),
        (2.91, 3.56, 0.28, 1.52),
        (3.6, 3.77, 0.3, 1.52),
        (3.9, 3.86, 0.98, 1.52),
        (4.77, 3.95, 0.98, 1.52),
    ],
}


def section_at(model, u):
    keys = SECTIONS[model]
    for a, b in zip(keys, keys[1:]):
        if u <= b[0]:
            return tuple(v + (w - v) * (u - a[0]) / (b[0] - a[0]) for v, w in zip(a[1:], b[1:]))
    return keys[-1][1:]


def lettering(model, parent, side, x, y, z, size, material):
    """Flat factory-applied service mark with metric UVs on the flank."""
    font = bpy.data.curves.new('service', 'FONT')
    font.body = {'inoui': 'inOUI', 'avelia': 'Acela', 'cr220j': 'CR'}[model]
    font.resolution_u = 3
    font.align_x, font.align_y = 'CENTER', 'CENTER'
    font.shear = 0.18 if model != 'inoui' else 0
    font.size = size
    source = bpy.data.objects.new('outline', font)
    bpy.context.collection.objects.link(source)
    bm = bmesh.new()
    bm.from_mesh(source.to_mesh())
    source.to_mesh_clear()
    bpy.data.objects.remove(source, do_unlink=True)
    for v in bm.verts:
        u, h, _ = v.co
        v.co = (side * x, y + h, z - side * u)
    finalize_bmesh('service_mark', bm, material, parent=parent, smooth=False, recalc_normals=False)


def power(model, root, mats):
    hull = make_group('chassis', parent=root)
    roof = make_group('roof', parent=root)
    panto = make_group('pantograph', parent=root)
    make_group('bogies', parent=root)  # shared Blender running gear attached at load
    make_group('floor_chassis', parent=root)
    build_power_roof(mats, roof, panto)
    crown = SECTIONS[model][-1][1]
    if crown > 3.58:
        roof.location.z = crown - 3.58
        panto.scale.z = (5.54 - crown) / (5.54 - 3.58)
        panto.location.z = 5.54 * (1 - panto.scale.z)
    # Continuous superelliptic skin. Share vertices across the wraparound windscreen,
    # brow, lower valance, cab glazing and side paint for seamless specular highlights.
    skin = bmesh.new()
    mats['pinstripe'] = make_pbr_material('pinstripe', '#c8102e', roughness=0.26)
    colors = ['ext_slate', 'ext_slate_dark', 'ext_swiss_red', 'ext_ivory', 'headlamp_lens', 'pinstripe']
    count = 56
    rings = []
    tip = 9.55
    us = sorted({i * 0.13 for i in range(42)} | {s[0] for s in SECTIONS[model]} | {6.35, 6.42, 17.25, 18.51})
    for u in us:
        top, base, width = section_at(model, u)
        ring = []
        for i in range(count):
            a = math.tau * i / count

            def curve(t):
                return math.copysign(abs(t) ** (0.50 if model == 'cr220j' else 0.58), t)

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
            if y < 0.97:
                trim = 1
            if model == 'avelia':
                if h > 0.77:
                    trim = 2
                if 0.48 < u < 2.55 and h > 0.80 - 0.12 * abs(x):
                    trim = 1
                if 0.095 < h < 0.155 and u > 0.45:
                    trim = 5
            elif model == 'inoui':
                if h < 0.19:
                    trim = 3
                if 0.19 <= h < 0.27:
                    trim = 2
                if 0.23 < u < 3.85 and h > 0.49 + 0.38 * (u / 3.85) ** 4:
                    trim = 1
            else:
                # The blue cant descends towards the paired projector clusters.
                lo = min(3.08, 1.70 + 0.64 * u)
                if 1.9 < y < 2.62 and u > 3.8:
                    trim = 1
                if u < 3.8 and y > 1.42 + min(0.48, 0.27 * u) and (y < lo or abs(x) < 0.94):
                    trim = 1
                if lo <= y < lo + min(0.54, 0.14 + 0.1 * u) and (u > 3.8 or abs(x) > 0.94):
                    trim = 2
                if u > 2.2 and 1.6 < y < 1.82:
                    trim = 2
                if 0.12 < u < 0.46 and 0.55 < abs(x) < 1.05 and 1.46 < y < 1.69:
                    trim = 4
            if 0.56 < h < 0.78 and 3.9 < u < 5.05:
                trim = 1
            if model != 'cr220j' and 0.30 < u < 0.71 and 0.46 < abs(x) < 0.92 and 0.69 < h < 0.84:
                trim = 4
            face.material_index = trim
    skin.faces.new(rings[0])
    skin.faces.new(list(reversed(rings[-1])))
    obj = finalize_bmesh(model + '_monocoque', skin, mats[colors[0]], parent=hull, smooth_angle_deg=52)
    for key in colors[1:]:
        obj.data.materials.append(mats[key])
    for side in (-1, 1):
        wall = make_group('wall_left' if side > 0 else 'wall_right', parent=root)
        glass = make_group('window_left' if side > 0 else 'window_right', parent=root)
        # Sealed service door, framed cab quarter light and ventilation louvers.
        rot = (0, side * math.pi / 2, 0)
        add_rounded_frame(
            'cab_door',
            0.77,
            1.83,
            0.024,
            0.032,
            0.08,
            3,
            (side * 1.515, 2.08, 3.36),
            rot,
            mats['ext_dark_steel'],
            wall,
        )
        add_rounded_pane(
            'pane_cab', 0.45, 0.48, 0.07, 4, (side * 1.535, 2.50, 3.36), rot, mats['ext_slate_dark'], glass
        )
        add_tube(
            'recessed_grab',
            [
                (side * 1.52, 1.70, 3.06),
                (side * 1.56, 1.73, 3.06),
                (side * 1.56, 2.02, 3.06),
                (side * 1.52, 2.06, 3.06),
            ],
            radius=0.014,
            radial_segments=7,
            material=mats['ext_ivory'],
            parent=wall,
        )
        lettering(
            model,
            wall,
            side,
            1.526,
            1.94 if model != 'cr220j' else 2.23,
            1.32,
            0.49,
            mats['ext_slate'] if model == 'cr220j' else mats['ext_swiss_red'],
        )
        for z in (-6.3, -3.8, -1.3):
            add_box(
                'intake',
                (0.055, 0.48, 2.08),
                (side * 1.49, 2.56, z),
                material=mats['ext_slate_dark'],
                parent=wall,
                bevel=0.02,
            )
            for row in range(6):
                add_box(
                    'louvre',
                    (0.036, 0.027, 2.01),
                    (side * 1.52, 2.36 + row * 0.08, z),
                    rot=(0, 0, side * 0.27),
                    material=mats['ext_dark_steel'],
                    parent=wall,
                    bevel=0.005,
                )


def coach(model, root, mats):
    floor = make_group('floor_chassis', parent=root)
    roof = make_group('roof', parent=root)
    make_group('gangway_bellows', parent=root)
    ends = make_group('end_bulkheads', parent=root)
    duplex = model == 'inoui'
    crown = SECTIONS[model][-1][1]
    shoulder = crown - 0.42
    make_group('bogies', parent=root)  # shared Blender running gear attached at load

    make_socket('interior_sockets', (0, 1.08, 0), parent=root)
    # Vaulted upper deck and rounded lower skirt, with continuous vestibule seals.
    for z in (-8.98, 8.98):
        add_box(
            'end_panel',
            (2.95, shoulder - 0.99, 0.055),
            (0, (shoulder + 0.99) / 2, z),
            material=mats['ext_slate_dark'],
            parent=ends,
            bevel=0.025,
        )

    def arch(z):
        return [
            (1.52 * math.cos(i * math.pi / 24), shoulder + 0.42 * math.sin(i * math.pi / 24), z) for i in range(25)
        ]

    add_loft(
        'cant',
        [arch(-9), arch(9)],
        material=mats['ext_swiss_red' if model == 'avelia' else 'ext_slate'],
        parent=roof,
        u_scale=3.28,
        v_scale=18,
    )
    for z in (-5.7, 5.7):
        add_box('hvac', (1.3, 0.12, 2.8), (0, crown, z), material=mats['ext_dark_steel'], parent=roof, bevel=0.055)
        for i in range(12):
            add_box(
                'hvac_slot',
                (1.15, 0.025, 0.08),
                (0, crown + 0.062, z - 1.1 + i * 0.20),
                material=mats['ext_slate_dark'],
                parent=roof,
                bevel=0.008,
            )
    if duplex:
        add_box('interdeck', (2.9, 0.06, 17.9), (0, 2.26, 0), material=mats['ext_dark_steel'], parent=floor)
    rows = [(1.44, 0.64, 1.24), (3.32, 0.73, 1.32)] if duplex else [(2.34, 0.87, 1.60)]
    # Left and right sides are rotationally identical, so store one copy.
    side = 1
    wall = make_group('wall_left', parent=root)
    glass = make_group('window_left', parent=root)
    make_group('window_right', parent=root)
    make_group('wall_right', parent=root)
    rot = (0, side * math.pi / 2, 0)
    centers = [2.2 * i for i in range(-3, 4)]
    bottom = 0.89
    mid = (shoulder + bottom) / 2
    holes = [(z, y - mid, w, h) for y, h, w in rows for z in centers]
    holes += [(z, 2.09 - mid, 0.84, 1.90) for z in (-8.3, 8.3)]
    add_wall_with_openings(
        'side', 18, shoulder - bottom, 0.09, holes, (1.47 * side, mid, 0), rot, mats['ext_slate'], wall, 1, 0.003
    )
    for row, (y, h, w) in enumerate(rows):
        add_wall_with_openings(
            'mask',
            15.38,
            h + 0.11,
            0.022,
            [(z, 0, w, h) for z in centers],
            (1.519 * side, y, 0),
            rot,
            mats['ext_slate_dark'],
            wall,
            1,
            0.002,
        )
        for i, z in enumerate(centers):
            add_rounded_frame(
                'gasket',
                w - 0.046,
                h - 0.046,
                0.037,
                0.056,
                0.093,
                3,
                (1.505 * side, y, z),
                rot,
                mats['ext_rubber'],
                wall,
                0,
            )
            add_rounded_pane(
                f'pane_win_{row}_{side}_{i}',
                w,
                h,
                0.085,
                5,
                (1.508 * side, y, z),
                rot,
                mats['glass_window'],
                glass,
            )
    if duplex:
        add_box(
            'silver_waist', (0.018, 0.54, 15.42), (side * 1.519, 2.23, 0), material=mats['ext_ivory'], parent=wall
        )
    stripe_y = {'avelia': 3.01, 'inoui': 2.59, 'cr220j': 1.73}[model]
    add_box(
        'ribbon',
        (0.027, 0.28 if model == 'avelia' else 0.135, 18),
        (side * 1.519, stripe_y, 0),
        material=mats['ext_swiss_red'],
        parent=wall,
    )
    if model == 'avelia':
        add_box(
            'pinstripe',
            (0.02, 0.055, 18),
            (side * 1.519, 1.38, 0),
            material=make_pbr_material('pinstripe', '#c8102e', roughness=0.26),
            parent=wall,
        )
    if model == 'cr220j':
        add_box(
            'blue_cant', (0.023, 0.46, 18), (side * 1.519, 3.29, 0), material=mats['ext_swiss_red'], parent=wall
        )
    lettering(
        model,
        wall,
        side,
        1.54,
        {'inoui': 2.23, 'cr220j': 1.41, 'avelia': 1.66}[model],
        4.4,
        0.33,
        mats['ext_swiss_red'],
    )
    for i, z in enumerate((-8.30, 8.30)):
        door = {**mats, 'ext_swiss_red': mats['ext_slate']} if model == 'cr220j' else mats
        _add_sbb_plug_door(door, wall, glass, side, i, z, side * 1.52, '2')


def cabin_modules(out_dir):
    """Local coordinates relative to the passenger floor. Only one copy of each fitting."""
    reset_scene()
    m = get_foundry_materials()
    base = make_group('paired_plinth')
    add_box(
        'extension', (0.36, 0.065, 15.4), (0.40, 0.0325, 0), material=m['theme_floor'], parent=base, bevel=0.003
    )
    add_box('edge', (0.02, 0.066, 15.4), (0.222, 0.033, 0), material=m['theme_brass'], parent=base, bevel=0.003)
    play = make_group('family_bay')
    # A rounded play island with stitched stools, book rack, and three captive bead tracks.
    for side in (-1, 1):
        add_cylinder(
            'ottoman_base',
            0.238,
            0.265,
            (0, 0.1325, side * 0.61),
            segments=20,
            material=m['theme_acoustic_panel'],
            parent=play,
        )
        add_cylinder(
            'ottoman_pad',
            0.248,
            0.074,
            (0, 0.302, side * 0.61),
            segments=24,
            material=m['theme_upholstery_primary'],
            parent=play,
            bevel=0.018,
        )
    add_cylinder('pedestal', 0.099, 0.492, (0, 0.246, 0), segments=16, material=m['theme_brass'], parent=play)
    add_cylinder(
        'activity_table',
        0.35,
        0.038,
        (0, 0.511, 0),
        segments=32,
        material=m['giruno_table_grey'],
        parent=play,
        bevel=0.014,
    )
    for row, mat in enumerate(('theme_headrest_accent', 'theme_upholstery_secondary', 'theme_brass')):
        z = (row - 1) * 0.106
        path = [
            (0.20 * math.cos(i * math.pi / 16), 0.528 + 0.14 * math.sin(i * math.pi / 16), z) for i in range(17)
        ]
        add_tube('counting_wire', path, radius=0.005, radial_segments=6, material=m['theme_brass'], parent=play)
        for idx in (2 + row, 4 + row, 13):
            add_cylinder(
                'bead',
                0.026,
                0.035,
                path[idx],
                rot=(0, 0, idx * math.pi / 16),
                segments=10,
                material=m[mat],
                parent=play,
                bevel=0.006,
            )
    add_box('book_rack', (0.17, 0.46, 1.45), (0.435, 0.23, 0), material=m['theme_wood'], parent=play, bevel=0.025)
    for i in range(15):
        add_box(
            'book',
            (0.12, 0.22 + (i % 3) * 0.028, 0.052),
            (0.426, 0.55, i * 0.062 - 0.43),
            material=m[('theme_headrest_accent', 'theme_upholstery_primary', 'ext_swiss_white')[i % 3]],
            parent=play,
            bevel=0.006,
        )
    # A screened two-bay family room connects the play table and the facing seats.
    room = make_group('family_room')
    for z in (-3.30, 1.10):
        add_box(
            'felt_divider',
            (1.09, 0.87, 0.047),
            (0.796, 0.435, z),
            material=m['theme_acoustic_panel'],
            parent=room,
            bevel=0.017,
        )
        add_box(
            'frosted_top',
            (1.044, 0.59, 0.014),
            (0.796, 1.18, z),
            material=m['frosted_glass'],
            parent=room,
            bevel=0.005,
        )
        add_tube(
            'screen_edge',
            [(0.255, 0.085, z), (0.255, 1.425, z), (0.28, 1.478, z), (0.34, 1.493, z), (1.31, 1.493, z)],
            radius=0.018,
            radial_segments=8,
            material=m['theme_brass'],
            parent=room,
        )
        for i in range(5):
            add_cylinder(
                'dot',
                0.042,
                0.019,
                (0.38 + 0.172 * i, 1.12, z),
                rot=(math.pi / 2, 0, 0),
                segments=14,
                material=m['theme_headrest_accent' if i % 2 else 'theme_upholstery_primary'],
                parent=room,
            )
    # A full-height privacy panel either side of the first-class sleeper sliding door.
    lining = make_group('compartment_lining')
    for side in (-1, 1):
        add_box(
            'panel',
            (0.029, 1.95, 0.638),
            (0.54, 0.98, 0.741 * side),
            material=m['theme_wood'],
            parent=lining,
            bevel=0.006,
        )
        add_box(
            'threshold',
            (0.037, 0.089, 0.635),
            (0.54, 0.048, 0.741 * side),
            material=m['ext_ivory'],
            parent=lining,
            bevel=0.004,
        )
        add_box(
            'number_plate',
            (0.012, 0.107, 0.167),
            (0.56, 1.62, 0.741 * side),
            material=m['theme_upholstery_primary'],
            parent=lining,
            bevel=0.004,
        )
    aisle = make_group('corridor_perch')
    add_box(
        'jumpseat',
        (0.093, 0.38, 0.395),
        (1.301, 0.376, 0.47),
        material=m['theme_upholstery_primary'],
        parent=aisle,
        bevel=0.033,
    )
    add_box(
        'wall_table',
        (0.27, 0.034, 0.48),
        (1.224, 0.734, 0),
        material=m['bistro_table_white'],
        parent=aisle,
        bevel=0.016,
    )
    add_tube(
        'table_support',
        [(1.35, 0.435, 0), (1.13, 0.721, 0)],
        radius=0.018,
        radial_segments=8,
        material=m['theme_brass'],
        parent=aisle,
    )
    export_glb(os.path.join(out_dir, 'interior', 'cabin-modules.glb'))


def main(out_dir):
    for model in SECTIONS:
        for kind, build in [('power', power), ('coach', coach)]:
            reset_scene()
            build(model, make_group(model + '_' + kind), get_foundry_materials())
            export_glb(os.path.join(out_dir, 'train', model + '-' + kind + '.glb'))

    build_coach_shell(out_dir, 'compartment-wall.glb', 'compartments')
    for style in ('second', 'quiet', 'family', 'avelia', 'inoui', 'cr220j'):
        build_armchair(out_dir, style)
    build_sleeper_berth(out_dir, tiers=3)
    cabin_modules(out_dir)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1])
