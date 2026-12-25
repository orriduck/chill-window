"""Rochester — Louise M. Slaughter Rochester Station (2017 modernized Beaux-Arts limestone, brick & barrel-vaulted patina-copper Amtrak station)."""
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

# Even station (index 156, platformSideInGame === 'right' / -1):
#   +Z = along (eastbound toward Fairport / Syracuse), +X = left (north), -X = right (south toward Central Ave & Louise M. Slaughter headhouse).
#   Track 1 swept envelope: x in [-1.62, +1.62], y in [0.05, 5.80].
#   Track 2 swept envelope (even station): x in [-10.38, -7.14] (-8.76 +/- 1.62) for z <= +55 m, S-curving to [-5.82, -2.58] for z > +55 m.
#   Player island platform (platform0): x in [-7.08, -1.68], z in [-156.0, +48.0] (clears both Track 1 & Track 2 + S-curve).
#   Louise M. Slaughter headhouse aligns directly to OSM relation/15654037:
#     - Main Beaux-Arts central hall & flanking bays: x in [-40.0, -11.4], z in [-24.5, +26.2]
#     - East concourse & administrative wing:         x in [-23.0, -12.6], z in [+26.2, +84.5]
#     - Enclosed glazed concourse bridge over Track 2 (y_soffit = 6.45 m >= 5.80 m) linking headhouse to island platform pavilion.
PLATFORMS = [
    (-7.08, -1.68, -156.0, 48.0),
]


def panel(mesh, points):
    mesh.faces.new([mesh.verts.new(p) for p in points])


def barrel_vault(mesh, x0, x1, z0, z1, y_base, rise, segs=10, ridge_along_x=True, thickness=0.35):
    """Segmented classical barrel-vaulted standing-seam roof spanning across the central concourse."""
    if ridge_along_x:
        zm = 0.5 * (z0 + z1)
        rz = 0.5 * (z1 - z0)
        outer = [(zm - rz * math.cos(math.pi * i / segs), y_base + rise * math.sin(math.pi * i / segs)) for i in range(segs + 1)]
        inner = [(zm - (rz - thickness) * math.cos(math.pi * i / segs), y_base + max(0.0, (rise - thickness) * math.sin(math.pi * i / segs))) for i in range(segs + 1)]
        for i in range(segs):
            za, ya = outer[i]
            zb, yb = outer[i + 1]
            panel(mesh, [(x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)])
            iza, iya = inner[i]
            izb, iyb = inner[i + 1]
            panel(mesh, [(x0, iyb, izb), (x1, iyb, izb), (x1, iya, iza), (x0, iya, iza)])
        # End-wall arch fascias at x0 and x1
        for xw, flip in [(x0, False), (x1, True)]:
            for i in range(segs):
                za, ya = outer[i]
                zb, yb = outer[i + 1]
                iza, iya = inner[i]
                izb, iyb = inner[i + 1]
                pts = [(xw, ya, za), (xw, yb, zb), (xw, iyb, izb), (xw, iya, iza)]
                panel(mesh, list(reversed(pts)) if flip else pts)
    else:
        xm = 0.5 * (x0 + x1)
        rx = 0.5 * (x1 - x0)
        outer = [(xm - rx * math.cos(math.pi * i / segs), y_base + rise * math.sin(math.pi * i / segs)) for i in range(segs + 1)]
        inner = [(xm - (rx - thickness) * math.cos(math.pi * i / segs), y_base + max(0.0, (rise - thickness) * math.sin(math.pi * i / segs))) for i in range(segs + 1)]
        for i in range(segs):
            xa, ya = outer[i]
            xb, yb = outer[i + 1]
            panel(mesh, [(xa, ya, z0), (xb, yb, z0), (xb, yb, z1), (xa, ya, z1)])
            ixa, iya = inner[i]
            ixb, iyb = inner[i + 1]
            panel(mesh, [(ixb, iyb, z0), (ixa, iya, z0), (ixa, iya, z1), (ixb, iyb, z1)])


def hipped_roof(mesh, x0, x1, z0, z1, y_eave, y_ridge, inset_x, inset_z):
    rx0, rx1 = x0 + inset_x, x1 - inset_x
    rz0, rz1 = z0 + inset_z, z1 - inset_z
    e = [(x0, y_eave, z0), (x1, y_eave, z0), (x1, y_eave, z1), (x0, y_eave, z1)]
    r = [(rx0, y_ridge, rz0), (rx1, y_ridge, rz0), (rx1, y_ridge, rz1), (rx0, y_ridge, rz1)]
    for i in range(4):
        j = (i + 1) % 4
        panel(mesh, [e[i], e[j], r[j], r[i]])
    panel(mesh, r)
    panel(mesh, list(reversed(e)))


def lunette_window(glazing, steel, xw, side, z_center, rz, y_base, rise, segs=8):
    """Semi-circular Beaux-Arts arched clerestory lunette window + radiating steel mullions."""
    gx0, gx1 = sorted([xw, xw + side * 0.14])
    mx0, mx1 = sorted([xw, xw + side * 0.26])
    # Stepped arch glazing fill inside the lunette
    for i in range(segs):
        a0 = math.pi * i / segs
        a1 = math.pi * (i + 1) / segs
        am = 0.5 * (a0 + a1)
        za = z_center - rz * math.cos(a0)
        zb = z_center - rz * math.cos(a1)
        yt = y_base + rise * math.sin(am)
        if yt > y_base + 0.2:
            box(glazing, gx0, gx1, y_base, yt, min(za, zb), max(za, zb))
    # Vertical and horizontal classical mullions inside the lunette
    box(steel, mx0, mx1, y_base - 0.12, y_base + 0.14, z_center - rz - 0.2, z_center + rz + 0.2)
    for frac in (-0.55, -0.18, 0.18, 0.55):
        zm = z_center + frac * rz
        ymax = y_base + rise * math.sqrt(max(0.0, 1.0 - frac * frac))
        box(steel, mx0, mx1, y_base, ymax, zm - 0.09, zm + 0.09)


def headhouse(stone, brick, steel, glazing, copper, roof):
    """Build the 2017 Louise M. Slaughter Rochester Station aligned to OSM relation/15654037."""
    # 1. Main Beaux-Arts Headhouse block (x in [-40.0, -11.4], z in [-24.5, +26.2])
    x0, x1 = -40.0, -11.4
    z0, z1 = -24.5, 26.2
    zm = 0.5 * (z0 + z1)  # +0.85

    # Deep rusticated granite/limestone base plinth plunging to -2.4 m
    box(stone, x0 - 0.45, x1 + 0.45, -2.4, 2.2, z0 - 0.45, z1 + 0.45)
    box(stone, x0 - 0.60, x1 + 0.60, 2.05, 2.45, z0 - 0.60, z1 + 0.60)

    # Lower side pavilions (z in [-24.5, -10.5] and [+12.2, +26.2]) in warm Rochester buff-limestone & brick inlay
    for pz0, pz1 in [(z0, -10.5), (12.2, z1)]:
        box(stone, x0, x1, 2.45, 9.8, pz0, pz1)
        box(brick, x0 + 0.35, x1 - 0.35, 3.0, 8.6, pz0 + 0.35, pz1 - 0.35)
        box(stone, x0 - 0.38, x1 + 0.38, 9.6, 10.4, pz0 - 0.38, pz1 + 0.38)
        hipped_roof(copper, x0 - 0.6, x1 + 0.6, pz0 - 0.6, pz1 + 0.6, 10.4, 12.6, 3.8, 3.5)

    # Monumental 3-story Central Vaulted Concourse Hall (x in [-40.6, -11.0], z in [-10.8, +12.5])
    cz0, cz1 = -10.8, 12.5
    box(stone, x0 - 0.6, x1 + 0.6, 2.45, 11.4, cz0, cz1)
    # Classical limestone pilasters & projecting entablature cornice
    box(stone, x0 - 0.95, x1 + 0.95, 11.1, 12.0, cz0 - 0.55, cz1 + 0.55)
    # Signature arched barrel-vaulted patina-copper standing-seam roof spanning across the concourse (ridge along X!)
    barrel_vault(copper, x0 - 1.1, x1 + 1.1, cz0 - 0.45, cz1 + 0.45, 11.8, 6.0, segs=12, ridge_along_x=True, thickness=0.45)
    # Rooftop standing-seam ridge skylight monitor crowning the barrel vault
    box(glazing, x0 + 4.0, x1 - 4.0, 17.5, 18.4, zm - 1.4, zm + 1.4)
    box(copper, x0 + 3.6, x1 - 3.6, 18.35, 18.75, zm - 1.7, zm + 1.7)

    # Grand Beaux-Arts arched window bays + monumental semi-circular clerestory lunettes on both trackside (+X) & Central Ave (-X)
    for xw, side in [(x1 + 0.6, 1), (x0 - 0.6, -1)]:
        # Semi-circular arched clerestory lunette filling the barrel-vault arch (y = 12.0..17.2 m)
        lunette_window(glazing, steel, xw, side, zm, 9.4, 12.0, 5.1, segs=10)
        # Five tall classical arched window & entry colonnade bays across the central hall
        for k in range(5):
            zc = cz0 + 2.3 + k * 4.65
            gx0, gx1 = sorted([xw, xw + side * 0.15])
            mx0, mx1 = sorted([xw, xw + side * 0.28])
            box(glazing, gx0, gx1, 2.8, 9.8, zc - 1.45, zc + 1.45)
            box(steel, mx0, mx1, 2.8, 9.8, zc - 0.08, zc + 0.08)
            box(steel, mx0, mx1, 6.2, 6.38, zc - 1.50, zc + 1.50)
            box(stone, mx0, mx1, 9.8, 10.2, zc - 1.65, zc + 1.65)
            # Flanking classical limestone pilaster piers
            if k < 4:
                zp = zc + 2.325
                px0, px1 = sorted([xw, xw + side * 0.36])
                box(stone, px0, px1, 2.45, 11.2, zp - 0.45, zp + 0.45)

        # Flanking side-pavilion windows (3 arched bays per pavilion)
        for pz_start in (-21.0, 15.2):
            for j in range(3):
                zc = pz_start + j * 3.8
                xw_side = x1 if side > 0 else x0
                gx0, gx1 = sorted([xw_side, xw_side + side * 0.14])
                mx0, mx1 = sorted([xw_side, xw_side + side * 0.26])
                box(glazing, gx0, gx1, 3.4, 8.2, zc - 1.1, zc + 1.1)
                box(steel, mx0, mx1, 3.4, 8.2, zc - 0.07, zc + 0.07)
                box(stone, mx0, mx1, 3.15, 3.45, zc - 1.25, zc + 1.25)

    # End-wall fenestration & limestone belt course on west (-Z) and east (+Z) pavilion walls
    for zw, side in [(z0, -1), (z1, 1)]:
        gz0, gz1 = sorted([zw, zw + side * 0.14])
        mz0, mz1 = sorted([zw, zw + side * 0.28])
        box(stone, x0 - 0.25, x1 + 0.25, 5.8, 6.15, mz0, mz1)
        for xc in (-36.0, -30.5, -25.0, -19.5, -14.8):
            if side > 0 and xc > -23.5:
                continue  # east wing adjoins here
            box(glazing, xc - 1.35, xc + 1.35, 3.2, 8.3, gz0, gz1)
            box(steel, xc - 0.08, xc + 0.08, 3.2, 8.3, mz0, mz1)
            box(steel, xc - 1.40, xc + 1.40, 5.85, 6.05, mz0, mz1)
            box(stone, xc - 1.55, xc + 1.55, 2.95, 3.25, mz0, mz1)
            box(stone, xc - 1.55, xc + 1.55, 8.30, 8.65, mz0, mz1)

    # Central Avenue (-X) Classical Entry Portico & glass canopy
    box(steel, x0 - 4.8, x0 - 0.6, 5.2, 5.65, -8.5, 10.2)
    box(glazing, x0 - 4.6, x0 - 0.8, 5.55, 5.72, -8.2, 9.9)
    for zp in (-7.6, -2.5, 2.6, 7.7):
        box(stone, x0 - 4.5, x0 - 3.9, -1.5, 1.0, zp - 0.32, zp + 0.32)
        box(steel, x0 - 4.4, x0 - 4.0, 1.0, 5.3, zp - 0.20, zp + 0.20)

    # 2. East Concourse & Service Wing along Central Ave (x in [-23.0, -12.6], z in [+26.2, +84.5], OSM relation/15654037)
    ex0, ex1, ez0, ez1 = -23.0, -12.6, 26.2, 84.5
    box(stone, ex0 - 0.30, ex1 + 0.30, -2.4, 1.8, ez0, ez1 + 0.30)
    box(brick, ex0, ex1, 1.8, 8.2, ez0, ez1)
    box(stone, ex0 - 0.28, ex1 + 0.28, 7.9, 8.55, ez0 - 0.1, ez1 + 0.28)
    hipped_roof(copper, ex0 - 0.5, ex1 + 0.5, ez0 - 0.2, ez1 + 0.5, 8.55, 10.6, 3.2, 4.0)
    # Rhythmic window bays along east wing facing Track 1 (+X) and Central Ave (-X)
    for zc in range(30, 82, 6):
        for xw, side in [(ex1, 1), (ex0, -1)]:
            gx0, gx1 = sorted([xw, xw + side * 0.14])
            mx0, mx1 = sorted([xw, xw + side * 0.24])
            box(glazing, gx0, gx1, 2.8, 6.8, zc - 1.35, zc + 1.35)
            box(steel, mx0, mx1, 2.8, 6.8, zc - 0.07, zc + 0.07)
            box(stone, mx0, mx1, 2.55, 2.85, zc - 1.5, zc + 1.5)

    # 3. Elevated Glazed Concourse Bridge crossing Track 2 (x in [-11.0, -6.5], y_soffit = 6.45 m >= 5.80 m!)
    # Connects headhouse (+X at x = -11.0) to Island Platform vertical-circulation pavilion (x in [-6.5, -2.2], z in [-10.0, -3.6])
    sb_z0, sb_z1 = -10.0, -3.6
    # Island platform vertical circulation pavilion (strictly inside platform0 x in [-7.08, -1.68])
    box(stone, -6.5, -2.2, -2.0, 1.0, sb_z0 - 0.25, sb_z1 + 0.25)
    box(stone, -6.4, -2.3, 0.96, 10.4, sb_z0, sb_z1)
    box(glazing, -6.48, -2.22, 3.0, 9.4, sb_z0 + 0.95, sb_z1 - 0.95)
    hipped_roof(copper, -6.7, -2.0, sb_z0 - 0.35, sb_z1 + 0.35, 10.4, 11.7, 1.4, 1.6)
    # Clear-span steel & glass concourse bridge over Track 2 (y >= 6.45 m)
    box(steel, -11.2, -6.4, 6.45, 7.05, sb_z0 - 0.15, sb_z1 + 0.15)
    box(glazing, -11.1, -6.5, 7.05, 9.75, sb_z0 + 0.10, sb_z1 - 0.10)
    for xm in (-10.2, -8.8, -7.4):
        box(steel, xm - 0.11, xm + 0.11, 7.0, 9.85, sb_z0 - 0.12, sb_z0 + 0.12)
        box(steel, xm - 0.11, xm + 0.11, 7.0, 9.85, sb_z1 - 0.12, sb_z1 + 0.12)
    box(steel, -11.3, -6.3, 9.80, 10.30, sb_z0 - 0.25, sb_z1 + 0.25)
    hipped_roof(copper, -11.3, -6.3, sb_z0 - 0.25, sb_z1 + 0.25, 10.30, 11.20, 1.2, 1.4)


def build(out: str):
    reset_scene()
    root = make_group("RochesterSlaughterStation")
    mats = get_station_materials()
    mats["roc_limestone"] = make_pbr_material("roc_limestone", "#d5cbb8", roughness=0.82)
    mats["roc_brick"] = make_pbr_material("roc_brick", "#9a503f", roughness=0.86)
    mats["roc_copper"] = make_pbr_material("roc_copper", "#557a6c", roughness=0.52, metallic=0.38)
    mats["roc_glass"] = make_pbr_material("roc_glass", "#2b4656", roughness=0.20, metallic=0.26, double_sided=True)
    names = [
        "roc_limestone",
        "roc_brick",
        "iron_dark",
        "roc_glass",
        "roc_copper",
        "roof_slate",
        "asphalt_platform",
        "safety_tactile",
    ]
    meshes = [bmesh.new() for _ in names]
    stone, brick, steel, glazing, copper, roof, paving, edge = meshes
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    headhouse(stone, brick, steel, glazing, copper, roof)
    assert min(v.co.y for v in stone.verts) <= -1.0, "Headhouse foundation must anchor below terrace"

    boxes = [
        dict(name="slaughter_headhouse", leftMin=-41.5, leftMax=-10.8, alongMin=-26.0, alongMax=27.5),
        dict(name="slaughter_east_wing", leftMin=-24.5, leftMax=-11.5, alongMin=25.0, alongMax=86.0),
    ]
    for i, (a, b, start, end) in enumerate(PLATFORMS):
        boxes.append(
            dict(
                name=f"platform{i}",
                leftMin=a,
                leftMax=b,
                alongMin=start,
                alongMax=end,
                role="player",
            )
        )
        add_platform_deck(paving, stone, edge, a, b, start, end, ("pos", "neg"), ramp_z0=False)
        mid = (a + b) * 0.5
        # Modern arched Amtrak steel & patina-copper island canopy splitting around circulation pavilion (z in [-10.4, -3.2])
        for lo, hi in [(-144.0, -10.5), (-3.1, 44.0)]:
            if hi - lo < 10.0:
                continue
            barrel_vault(copper, a + 0.25, b - 0.25, lo, hi, 4.90, 0.85, segs=6, ridge_along_x=False, thickness=0.14)
            for x in (a + 0.22, b - 0.22):
                box(steel, x - 0.08, x + 0.08, 4.78, 5.02, lo - 0.15, hi + 0.15)
            bays = max(1, math.ceil((hi - lo) / 11.0))
            for j in range(bays):
                z = lo + (j + 0.5) * (hi - lo) / bays
                box(steel, mid - 0.14, mid + 0.14, 0.96, 4.95, z - 0.14, z + 0.14)
                add_beam_between(steel, (mid, 4.10, z), (a + 0.50, 4.90, z), 0.13, 0.13)
                add_beam_between(steel, (mid, 4.10, z), (b - 0.50, 4.90, z), 0.13, 0.13)
                if j % 3 == 1:
                    v0 = len(steel.verts)
                    add_slatted_bench(steel, mid + 0.65, z + 2.8)
                    steel.verts.ensure_lookup_table()
                    assert abs(min(steel.verts[k].co.y for k in range(v0, len(steel.verts))) - 0.96) < 0.001

    # Photo-backed Amtrak Rochester hanging nameplates under island barrel-vault canopy (strictly mid-bay & disjoint!)
    # Columns on (-144, -10.5) sit at -138.8, -128.6, -118.3, -108.0, -97.8, -87.5, -77.2, -67.0, -56.7, -46.4, -36.2, -25.9, -15.6
    # Columns on (-3.1, 44.0) sit at +1.6, +11.0, +20.5, +29.9, +39.3
    for sz in (-123.5, -92.6, -61.8, -31.0, 6.3, 34.6):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, -3.35, 3.20, sz, width=2.45, height=0.60, rod_top_y=4.95, facing='x')
    for sz in (-72.1, -20.8, 15.8):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, -4.38, 3.55, sz, width=2.35, height=0.58, rod_top_y=5.12, facing='z')

    create_tier2_sockets(
        root,
        dict(
            platforms=boxes[2:],
            excludeBoxes=boxes,
            heroBoundsLocal=dict(alongMinM=-158, alongMaxM=88, leftMinM=-42, leftMaxM=0),
        ),
    )
    roles = {
        "roc_limestone": "concrete_arch_headhouse_plinth_and_decks",
        "iron_dark": "iron_dark_columns_benches_and_mullions",
    }
    for name, mesh in zip(names, meshes):
        if len(mesh.verts) == 0:
            continue
        finish_bm_mesh(roles.get(name, name), mesh, mats[name], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")
    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
