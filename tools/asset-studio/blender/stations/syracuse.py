"""Syracuse — William F. Walsh Regional Transportation Center (1998 modern Central NY red-brick & glass atrium intermodal hub)."""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
ROOT = BLENDER.parents[2]
sys.path.insert(0, str(BLENDER))
from station_common import (
    add_beam_between,
    add_platform_deck,
    add_platform_hanging_sign,
    add_quad_box as box,
    add_slatted_bench,
    export_glb,
    finish_bm_mesh,
    get_station_materials,
    make_group,
    make_pbr_material,
    reset_scene,
)
from station_tier2 import create_tier2_sockets

# Odd station (index 157, platformSideInGame === 'left' / +1):
#   +Z = along (northeast toward DeWitt / Albany), +X = left (northwest toward Onondaga Lake), -X = right (southeast toward Walsh RTC).
#   Track 1 swept envelope: x in [-1.62, +1.62], y in [0.05, 5.80].
#   Track 2 swept envelope: x in [-5.82, -2.58], y in [0.05, 5.80].
#   Platform 1 (boarding platform beside Track 1, +X): x in [+1.68, +7.20], z in [-160.0, +48.0].
#   Platform 2 (headhouse-side platform beside Track 2, -X): x in [-12.0, -5.92], z in [-140.0, +60.0].
#   Walsh RTC headhouse aligns directly to OSM way/108167225 (x in [-110.0, -44.6], z in [-31.6, +13.4])
#   connected to Platform 2 via the glazed concourse neck (x in [-44.6, -12.0], z in [-6.0, +2.0])
#   and over Track 1 & Track 2 via an enclosed glazed pedestrian skybridge (y_soffit = 6.45 m >= 5.80 m).
PLATFORMS = [
    (1.68, 7.20, -160.0, 48.0),
    (-12.00, -5.92, -140.0, 60.0),
]


def panel(mesh, points):
    mesh.faces.new([mesh.verts.new(p) for p in points])


def gable_roof(mesh, x0, x1, z0, z1, y_eave, y_ridge, ridge_along_x=True, overhang=0.6):
    """Pitched gabled roof with wide Central NY snow-shedding eaves."""
    ax0, ax1 = x0 - overhang, x1 + overhang
    az0, az1 = z0 - overhang, z1 + overhang
    if ridge_along_x:
        zm = 0.5 * (az0 + az1)
        e = [(ax0, y_eave, az0), (ax1, y_eave, az0), (ax1, y_eave, az1), (ax0, y_eave, az1)]
        r0, r1 = (ax0, y_ridge, zm), (ax1, y_ridge, zm)
        panel(mesh, [e[0], e[1], r1, r0])
        panel(mesh, [e[2], e[3], r0, r1])
        panel(mesh, [e[0], r0, e[3]])
        panel(mesh, [e[1], e[2], r1])
        panel(mesh, [e[3], e[2], e[1], e[0]])
    else:
        xm = 0.5 * (ax0 + ax1)
        e = [(ax0, y_eave, az0), (ax1, y_eave, az0), (ax1, y_eave, az1), (ax0, y_eave, az1)]
        r0, r1 = (xm, y_ridge, az0), (xm, y_ridge, az1)
        panel(mesh, [e[0], e[3], r1, r0])
        panel(mesh, [e[2], e[1], r0, r1])
        panel(mesh, [e[0], r0, e[1]])
        panel(mesh, [e[2], r1, e[3]])
        panel(mesh, [e[3], e[2], e[1], e[0]])


def hipped_roof(mesh, x0, x1, z0, z1, y_eave, y_ridge, inset_x, inset_z):
    rx0, rx1 = x0 + inset_x, x1 - inset_x
    rz0, rz1 = z0 + inset_z, z1 - inset_z
    e = [(x0, y_eave, z0), (x1, y_eave, z0), (x1, y_eave, z1), (x0, y_eave, z1)]
    r = [(rx0, y_ridge, rz0), (rx1, y_ridge, rz0), (rx1, y_ridge, rz1), (rx0, y_ridge, rz1)]
    for i in range(4):
        j = (i + 1) % 4
        panel(mesh, [e[i], e[j], r[j], r[i]])
    panel(mesh, [r[0], r[1], r[2], r[3]])
    panel(mesh, [e[3], e[2], e[1], e[0]])


def headhouse(brick, stone, steel, glazing, roof, trim):
    """Build the 1998 William F. Walsh Regional Transportation Center aligned to OSM way/108167225."""
    # 1. Main central atrium terminal hall (x in [-91.2, -44.6], z in [-17.2, +13.4])
    x0, x1 = -91.2, -44.6
    z0, z1 = -17.2, 13.4
    # Deep concrete/limestone plinth plunging cleanly to -2.4 m
    box(stone, x0 - 0.35, x1 + 0.35, -2.4, 1.85, z0 - 0.35, z1 + 0.35)
    box(stone, x0 - 0.50, x1 + 0.50, 1.75, 2.05, z0 - 0.50, z1 + 0.50)
    # Red-brick terminal walls with limestone horizontal belt course
    box(brick, x0, x1, 2.05, 10.2, z0, z1)
    box(stone, x0 - 0.22, x1 + 0.22, 5.8, 6.15, z0 - 0.22, z1 + 0.22)
    box(stone, x0 - 0.35, x1 + 0.35, 10.0, 10.6, z0 - 0.35, z1 + 0.35)

    # Tall center-gabled standing-seam roof spanning across the terminal (ridge along X, signature Walsh RTC profile)
    gable_roof(roof, x0, x1, z0, z1, 10.6, 17.6, ridge_along_x=True, overhang=1.4)
    # Raised clerestory glass lantern / dormer monitor along the central ridge
    box(glazing, x0 + 6.0, x1 - 6.0, 15.8, 18.2, -4.2, 0.4)
    for xm in range(-84, -49, 5):
        box(steel, xm - 0.14, xm + 0.14, 15.8, 18.3, -4.35, 0.55)
    gable_roof(trim, x0 + 5.5, x1 - 5.5, -4.4, 0.6, 18.2, 19.6, ridge_along_x=True, overhang=0.5)

    # Monumental glazed gable-end curtain wall facing the tracks (+X at x = -44.6) & west bus plaza (-X at x = -91.2)
    for xw, side in [(x1, 1), (x0, -1)]:
        gx0, gx1 = sorted([xw, xw + side * 0.14])
        box(glazing, gx0, gx1, 2.4, 9.6, -11.5, 7.8)
        for zm in (-11.5, -8.3, -5.1, -1.9, 1.3, 4.5, 7.8):
            mx0, mx1 = sorted([xw, xw + side * 0.26])
            box(steel, mx0, mx1, 2.2, 9.8, zm - 0.11, zm + 0.11)
        for ym in (4.8, 7.3, 9.6):
            mx0, mx1 = sorted([xw, xw + side * 0.24])
            box(steel, mx0, mx1, ym - 0.09, ym + 0.09, -11.6, 7.9)
        # Glazed gable clerestory above eave
        tx0, tx1 = sorted([xw, xw + side * 0.16])
        box(glazing, tx0, tx1, 10.8, 15.4, -7.2, 3.4)
        for zm in (-5.0, -1.9, 1.2):
            mx0, mx1 = sorted([xw, xw + side * 0.25])
            box(steel, mx0, mx1, 10.7, 15.5, zm - 0.10, zm + 0.10)

    # Rhythmic brick piers & tall window bays along north (+Z) and south (-Z) elevations
    for zw, side in [(z0, -1), (z1, 1)]:
        for xc in (-85.0, -77.5, -70.0, -62.5, -55.0, -49.0):
            gz0, gz1 = sorted([zw, zw + side * 0.12])
            box(glazing, xc - 2.2, xc + 2.2, 2.8, 8.8, gz0, gz1)
            mz0, mz1 = sorted([zw, zw + side * 0.24])
            box(steel, xc - 0.09, xc + 0.09, 2.8, 8.8, mz0, mz1)
            box(stone, xc - 2.4, xc + 2.4, 2.6, 2.85, mz0, mz1)

    # 2. South/West Centro & Greyhound bus bay wing (x in [-109.8, -91.2], z in [-31.4, +12.8])
    bx0, bx1, bz0, bz1 = -109.8, -91.2, -31.4, 12.8
    box(stone, bx0 - 0.25, bx1 + 0.25, -2.4, 1.4, bz0 - 0.25, bz1 + 0.25)
    box(brick, bx0 + 3.0, bx1, 1.4, 6.8, bz0 + 2.0, bz1 - 2.0)
    hipped_roof(roof, bx0 - 0.8, bx1 + 0.4, bz0 - 0.8, bz1 + 0.8, 6.8, 9.8, 5.5, 6.0)
    for zb in range(-28, 12, 6):
        box(stone, bx0 + 0.50, bx0 + 1.10, -1.5, 0.96, zb - 0.28, zb + 0.28)
        box(steel, bx0 + 0.60, bx0 + 1.00, 0.96, 6.8, zb - 0.20, zb + 0.20)

    # 3. Glazed concourse connector neck from Walsh RTC toward Platform 2 (x in [-44.6, -12.0], z in [-14.8, -6.8])
    nx0, nx1, nz0, nz1 = -44.6, -12.0, -14.8, -6.8
    box(stone, nx0, nx1, -2.4, 1.5, nz0, nz1)
    box(brick, nx0, nx1, 1.5, 4.2, nz0, nz1)
    box(glazing, nx0 + 1.5, nx1 - 1.5, 4.2, 7.6, nz0 - 0.08, nz1 + 0.08)
    for xm in range(-42, -13, 4):
        box(steel, xm - 0.12, xm + 0.12, 1.5, 7.8, nz0 - 0.16, nz0 + 0.16)
        box(steel, xm - 0.12, xm + 0.12, 1.5, 7.8, nz1 - 0.16, nz1 + 0.16)
    gable_roof(roof, nx0 - 0.3, nx1 + 0.3, nz0 - 0.3, nz1 + 0.3, 7.8, 10.1, ridge_along_x=True, overhang=0.6)

    # 4. Elevated glazed pedestrian skybridge crossing Track 1 & Track 2 (y_soffit = 6.45 m >= 5.80 m!)
    sb_z0, sb_z1 = -14.0, -7.6
    # Platform 2 vertical circulation tower (x in [-11.6, -6.3], clears Track 2 [-5.82, -2.58])
    box(stone, -11.6, -6.3, -2.0, 1.0, sb_z0 - 0.3, sb_z1 + 0.3)
    box(brick, -11.5, -6.4, 0.96, 10.6, sb_z0, sb_z1)
    box(glazing, -11.58, -6.32, 3.2, 9.6, sb_z0 + 1.1, sb_z1 - 1.1)
    gable_roof(trim, -11.8, -6.1, sb_z0 - 0.3, sb_z1 + 0.3, 10.6, 12.2, ridge_along_x=True, overhang=0.4)
    # Platform 1 vertical circulation tower (x in [+2.4, +6.7], clears Track 1 [-1.62, +1.62])
    box(stone, 2.4, 6.7, -2.0, 1.0, sb_z0 - 0.3, sb_z1 + 0.3)
    box(brick, 2.5, 6.6, 0.96, 10.6, sb_z0, sb_z1)
    box(glazing, 2.42, 6.68, 3.2, 9.6, sb_z0 + 1.1, sb_z1 - 1.1)
    gable_roof(trim, 2.2, 6.9, sb_z0 - 0.3, sb_z1 + 0.3, 10.6, 12.2, ridge_along_x=True, overhang=0.4)
    # Clear-span steel & glass bridge deck over Track 1 & Track 2 (y >= 6.45 m)
    box(steel, -6.5, 2.6, 6.45, 7.05, sb_z0 - 0.15, sb_z1 + 0.15)
    box(glazing, -6.4, 2.5, 7.05, 9.85, sb_z0 + 0.10, sb_z1 - 0.10)
    for xm in (-5.0, -3.2, -1.4, 0.4, 2.0):
        box(steel, xm - 0.11, xm + 0.11, 7.0, 9.95, sb_z0 - 0.12, sb_z0 + 0.12)
        box(steel, xm - 0.11, xm + 0.11, 7.0, 9.95, sb_z1 - 0.12, sb_z1 + 0.12)
    box(steel, -6.6, 2.7, 9.90, 10.40, sb_z0 - 0.25, sb_z1 + 0.25)
    gable_roof(trim, -6.6, 2.7, sb_z0 - 0.25, sb_z1 + 0.25, 10.40, 11.45, ridge_along_x=True, overhang=0.35)


def build(out: str):
    reset_scene()
    root = make_group("SyracuseWalshRTC")
    mats = get_station_materials()
    mats["syr_brick"] = make_pbr_material("syr_brick", "#8d4335", roughness=0.86)
    mats["syr_limestone"] = make_pbr_material("syr_limestone", "#cfc8ba", roughness=0.84)
    mats["syr_trim"] = make_pbr_material("syr_trim", "#4f6b64", roughness=0.56, metallic=0.34)
    mats["syr_glass"] = make_pbr_material("syr_glass", "#2e4858", roughness=0.22, metallic=0.24, double_sided=True)
    names = [
        "syr_brick",
        "syr_limestone",
        "iron_dark",
        "syr_glass",
        "roof_slate",
        "syr_trim",
        "asphalt_platform",
        "safety_tactile",
    ]
    meshes = [bmesh.new() for _ in names]
    brick, stone, steel, glazing, roof, trim, paving, edge = meshes
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    headhouse(brick, stone, steel, glazing, roof, trim)
    assert min(v.co.y for v in stone.verts) <= -1.0, "Headhouse foundation must anchor below terrace"

    boxes = [
        dict(name="walsh_rtc", leftMin=-111.5, leftMax=-2.5, alongMin=-33.0, alongMax=15.5),
    ]
    for i, (a, b, start, end) in enumerate(PLATFORMS):
        boxes.append(
            dict(
                name=f"platform{i}",
                leftMin=a,
                leftMax=b,
                alongMin=start,
                alongMax=end,
                role="player" if i == 0 else "island",
            )
        )
        tactile_sides = ("neg",) if i == 0 else ("pos",)
        add_platform_deck(paving, stone, edge, a, b, start, end, tactile_sides, ramp_z0=False)
        mid = (a + b) * 0.5
        # Standing-seam pitched Amtrak platform canopies splitting cleanly around skybridge towers (z in [-14.6, -7.0])
        canopy_runs = [(-132.0, -14.8), (-6.8, 42.0)] if i == 0 else [(-112.0, -14.8), (-6.8, 48.0)]
        for lo, hi in canopy_runs:
            if hi - lo < 10.0:
                continue
            gable_roof(roof, a + 0.35, b - 0.35, lo, hi, 4.95, 5.72, ridge_along_x=False, overhang=0.20)
            for x in (a + 0.25, b - 0.25):
                box(trim, x - 0.08, x + 0.08, 4.78, 5.05, lo - 0.15, hi + 0.15)
            bays = max(1, math.ceil((hi - lo) / 11.0))
            for j in range(bays):
                z = lo + (j + 0.5) * (hi - lo) / bays
                box(steel, mid - 0.14, mid + 0.14, 0.96, 4.95, z - 0.14, z + 0.14)
                add_beam_between(steel, (mid, 4.15, z), (a + 0.55, 4.90, z), 0.13, 0.13)
                add_beam_between(steel, (mid, 4.15, z), (b - 0.55, 4.90, z), 0.13, 0.13)
                if j % 3 == 1:
                    v0 = len(steel.verts)
                    add_slatted_bench(steel, mid + (0.65 if i == 0 else -0.65), z + 2.8)
                    steel.verts.ensure_lookup_table()
                    assert abs(min(steel.verts[k].co.y for k in range(v0, len(steel.verts))) - 0.96) < 0.001

    # Photo-backed Amtrak Syracuse Walsh RTC hanging nameplates (clear of skybridge towers [-14.6, -7.0])
    for sz in (-112.0, -80.0, -48.0, -24.0, 8.0, 28.0):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, 3.35, 3.20, sz, width=2.45, height=0.60, rod_top_y=5.02, facing='x')
    for sz in (-72.0, -32.0, 14.0):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, -7.50, 3.20, sz, width=2.45, height=0.60, rod_top_y=5.02, facing='x')
    for sz in (-62.0, -20.0, 18.0):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, 4.44, 3.60, sz, width=2.35, height=0.58, rod_top_y=5.35, facing='z')

    create_tier2_sockets(
        root,
        dict(
            platforms=boxes[1:],
            excludeBoxes=boxes,
            heroBoundsLocal=dict(alongMinM=-162, alongMaxM=62, leftMinM=-112, leftMaxM=9),
        ),
    )
    roles = {
        "syr_limestone": "concrete_arch_headhouse_plinth_and_decks",
        "iron_dark": "iron_dark_columns_benches_and_mullions",
    }
    for name, mesh in zip(names, meshes):
        finish_bm_mesh(roles.get(name, name), mesh, mats[name], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")
    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
