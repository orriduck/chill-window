"""Dedicated per-leg California Zephyr / BNSF Hastings Subdivision landmarks (McCook <-> Hastings, NE).

Generates 13 richly sculpted Meshopt-ready GLBs into src/generated/lines/mccook-hastings-ne/landmarks/:
  Bridges (6 real BNSF Hastings Subdivision creek/valley spans, anchor='rail', clearing Track 1 & Track 2):
    1. red-willow-creek-bridge.glb          -- 84 m CB&Q riveted steel deck plate-girder viaduct (pastM 12325)
    2. coon-creek-indianola-bridge.glb      -- 78 m CB&Q riveted steel through plate-girder bridge (pastM 18011)
    3. medicine-creek-cambridge-bridge.glb  -- 82 m historic CB&Q steel Pratt truss + girder approaches (pastM 41466)
    4. muddy-creek-arapahoe-bridge.glb      -- 84 m CB&Q weathering-steel deck plate-girder bridge (pastM 62966)
    5. turkey-creek-oxford-bridge.glb       -- 56 m CB&Q steel through plate-girder bridge (pastM 87783)
    6. sand-creek-kenesaw-bridge.glb        -- 64 m BNSF steel deck plate-girder bridge (pastM 194676)

  Southern Nebraska / Republican River Valley Regional Architecture & Rail-Side Compounds (anchor='ground'):
    7. concrete-grain-elevator-complex.glb  -- 8-bin slip-form concrete shuttle grain elevator, 42 m headhouse,
                                               loading spouts, catwalk & drive-through truck dump shed
    8. coop-steel-silo-battery.glb          -- 5 ribbed conical-roof galvanized steel farm co-op bins, central
                                               lattice grain leg tower, overhead augers & scale house
    9. nebraska-brick-main-st-block.glb     -- 3-building early-1900s red & buff brick Main Street commercial row
                                               (McCook / Cambridge / Arapahoe / Holdrege / Minden downtowns)
   10. bnsf-yard-shop-and-hoppers.glb       -- BNSF division yard diesel/car shop with clerestory monitor roof,
                                               tie stacks & coupled string of 4 grain covered hoppers / tank cars
   11. plains-ranch-farmstead.glb           -- Republican River valley gambrel-roof red timber barn, corrugated
                                               Quonset implement shed, harvestore silo, lattice windmill & corral
   12. plains-water-tower.glb               -- 38 m Great Plains elevated ellipsoidal municipal steel water tower
                                               on 4 battered cross-braced tubular legs with catwalk balcony
   13. plains-utility-substation.glb        -- NPPD / BNSF high-voltage electrical substation: galvanized steel
                                               A-frame gantries, busbars, 3 radiator transformers & control house

All structural materials use 1 m metric UVs and semantic material names bound at runtime to lazy per-leg
2048x2048 UASTC KTX2 PBR maps (`src/generated/lines/mccook-hastings-ne/landmarks/textures/*.ktx2`).

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound McCook -> Indianola -> Cambridge -> Arapahoe -> Oxford -> Holdrege -> Hastings)
  +X = left of rail (+flatLeft, North side)
  -X = right of rail (-flatLeft, South side; Track 2 at x = -4.20 m)
  +Y = up (0 at railhead for anchor='rail'; foundations plunge -5.5 m for anchor='ground' slope seating)
"""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (
    add_beam_between,
    add_quad_box as box,
    export_glb,
    finish_bm_mesh,
    make_group,
    make_pbr_material,
    reset_scene,
)


def make_mats():
    """Create semantic PBR materials whose names bind to lazy per-leg KTX2 PBR texture families."""
    return {
        "ne_bridge_steel": make_pbr_material("ne_bridge_steel", "#585c60", roughness=0.72, metallic=0.45),
        "ne_bridge_concrete": make_pbr_material("ne_bridge_concrete", "#b4aea2", roughness=0.88),
        "ne_bridge_deck": make_pbr_material("ne_bridge_deck", "#4b4742", roughness=0.90),
        "ne_silo_concrete": make_pbr_material("ne_silo_concrete", "#d8d4ca", roughness=0.84),
        "ne_corrugated_steel": make_pbr_material("ne_corrugated_steel", "#bfc5ca", roughness=0.52, metallic=0.65),
        "ne_red_brick": make_pbr_material("ne_red_brick", "#8a4234", roughness=0.86),
        "ne_buff_brick": make_pbr_material("ne_buff_brick", "#c7a982", roughness=0.84),
        "ne_limestone_trim": make_pbr_material("ne_limestone_trim", "#d9d0be", roughness=0.80),
        "ne_barn_wood": make_pbr_material("ne_barn_wood", "#8c3329", roughness=0.88),
        "ne_roof_gravel": make_pbr_material("ne_roof_gravel", "#5c5750", roughness=0.90),
        "ne_yard_ballast": make_pbr_material("ne_yard_ballast", "#8a8275", roughness=0.94),
        "ne_hopper_steel": make_pbr_material("ne_hopper_steel", "#7d4534", roughness=0.62, metallic=0.35),
        "ne_water_tower_paint": make_pbr_material("ne_water_tower_paint", "#c7d4dc", roughness=0.55, metallic=0.25),
        "ne_plains_ground": make_pbr_material("ne_plains_ground", "#a69878", roughness=0.94),
        "ne_dark_iron": make_pbr_material("ne_dark_iron", "#35393e", roughness=0.58, metallic=0.55),
        "ne_window_glass": make_pbr_material("ne_window_glass", "#2b3d4f", roughness=0.18, metallic=0.15),
    }


def add_cylinder(bm, cx, cz, y0, y1, r, segs=16, cap_top=True, cap_bot=True):
    r0 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y0, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    r1 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y1, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    if cap_bot:
        bm.faces.new(tuple(reversed(r0)))
    if cap_top:
        bm.faces.new(tuple(r1))


def add_cone(bm, cx, cz, y0, y1, r0, r1=0.0, segs=16):
    ring0 = [bm.verts.new((cx + r0 * math.cos(2 * math.pi * i / segs), y0, cz + r0 * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    if r1 <= 0.02:
        apex = bm.verts.new((cx, y1, cz))
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((ring0[i], ring0[j], apex))
    else:
        ring1 = [bm.verts.new((cx + r1 * math.cos(2 * math.pi * i / segs), y1, cz + r1 * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
        bm.faces.new(tuple(ring1))
    bm.faces.new(tuple(reversed(ring0)))


def add_ellipsoid_tank(bm, cx, cz, cy, rx, ry, segs=20, rings=8):
    """Smooth revolved ellipsoidal steel water tank."""
    lat_rings = []
    for ir in range(1, rings):
        phi = -math.pi * 0.5 + math.pi * ir / rings
        r = rx * math.cos(phi)
        y = cy + ry * math.sin(phi)
        lat_rings.append([bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)])
    bot = bm.verts.new((cx, cy - ry, cz))
    top = bm.verts.new((cx, cy + ry, cz))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((bot, lat_rings[0][j], lat_rings[0][i]))
        bm.faces.new((lat_rings[-1][i], lat_rings[-1][j], top))
    for ir in range(len(lat_rings) - 1):
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((lat_rings[ir][i], lat_rings[ir][j], lat_rings[ir + 1][j], lat_rings[ir + 1][i]))


def add_gable_roof(bm, x0, x1, z0, z1, y_eave, y_ridge, ridge_axis="z", thick=0.22):
    if ridge_axis == "z":
        xm = 0.5 * (x0 + x1)
        for sign, xe in ((-1, x0), (1, x1)):
            p = [(xe, y_eave, z0), (xm, y_ridge, z0), (xm, y_ridge, z1), (xe, y_eave, z1)]
            q = [(xe, y_eave - thick, z0), (xm, y_ridge - thick, z0), (xm, y_ridge - thick, z1), (xe, y_eave - thick, z1)]
            if sign < 0:
                bm.faces.new([bm.verts.new(v) for v in (p[0], p[3], p[2], p[1])])
                bm.faces.new([bm.verts.new(v) for v in (q[0], q[1], q[2], q[3])])
                bm.faces.new([bm.verts.new(v) for v in (q[0], q[3], p[3], p[0])])
            else:
                bm.faces.new([bm.verts.new(v) for v in (p[1], p[2], p[3], p[0])])
                bm.faces.new([bm.verts.new(v) for v in (q[3], q[2], q[1], q[0])])
                bm.faces.new([bm.verts.new(v) for v in (p[0], p[3], q[3], q[0])])
        # Gable end triangles
        for ze, rev in ((z0, False), (z1, True)):
            vs = [bm.verts.new((x0, y_eave, ze)), bm.verts.new((x1, y_eave, ze)), bm.verts.new((xm, y_ridge, ze))]
            bm.faces.new(tuple(reversed(vs)) if rev else tuple(vs))
    else:
        zm = 0.5 * (z0 + z1)
        for sign, ze in ((-1, z0), (1, z1)):
            p = [(x0, y_eave, ze), (x0, y_ridge, zm), (x1, y_ridge, zm), (x1, y_eave, ze)]
            q = [(x0, y_eave - thick, ze), (x0, y_ridge - thick, zm), (x1, y_ridge - thick, zm), (x1, y_eave - thick, ze)]
            if sign < 0:
                bm.faces.new([bm.verts.new(v) for v in (p[0], p[1], p[2], p[3])])
                bm.faces.new([bm.verts.new(v) for v in (q[3], q[2], q[1], q[0])])
            else:
                bm.faces.new([bm.verts.new(v) for v in (p[3], p[2], p[1], p[0])])
                bm.faces.new([bm.verts.new(v) for v in (q[0], q[1], q[2], q[3])])
        for xe, rev in ((x0, True), (x1, False)):
            vs = [bm.verts.new((xe, y_eave, z0)), bm.verts.new((xe, y_eave, z1)), bm.verts.new((xe, y_ridge, zm))]
            bm.faces.new(tuple(reversed(vs)) if rev else tuple(vs))


# =============================================================================
# 1-6. BRIDGES (CB&Q / BNSF Hastings Subdivision steel creek & river spans)
# =============================================================================

def add_river_pier(bm_conc, x_left, x_right, z_center, pier_depth=16.0, half_z=1.45, cap_y=-2.95):
    box(bm_conc, x_right - 1.4, x_left + 1.4, -pier_depth, cap_y, z_center - half_z, z_center + half_z)
    box(bm_conc, x_right - 1.85, x_left + 1.85, cap_y - 0.62, cap_y + 0.16, z_center - half_z - 0.30, z_center + half_z + 0.30)
    add_cylinder(bm_conc, x_left + 1.4, z_center, -pier_depth, cap_y - 0.50, r=half_z * 0.92, segs=12)
    add_cylinder(bm_conc, x_right - 1.4, z_center, -pier_depth, cap_y - 0.50, r=half_z * 0.92, segs=12)


def add_abutment(bm_conc, x_left, x_right, z_face, direction, depth=14.0, len_z=5.4):
    za, zb = (z_face - len_z, z_face) if direction < 0 else (z_face, z_face + len_z)
    box(bm_conc, x_right - 2.6, x_left + 2.6, -depth, -1.05, za, zb)
    box(bm_conc, x_right - 3.1, x_right - 1.3, -depth, 0.95, za, zb)
    box(bm_conc, x_left + 1.3, x_left + 3.1, -depth, 0.95, za, zb)


def add_deck_plate_girder(bm_steel, x_left, x_right, za, zb, y_bot=-3.15, y_top=-1.05, stiff_step=5.2):
    for gx in (x_left - 1.05, x_left - 3.25, x_right + 3.25, x_right + 1.05):
        box(bm_steel, gx - 0.22, gx + 0.22, y_bot, y_top, za, zb)
        box(bm_steel, gx - 0.36, gx + 0.36, y_top - 0.14, y_top, za, zb)
        box(bm_steel, gx - 0.36, gx + 0.36, y_bot - 0.12, y_bot + 0.08, za, zb)
    for xs in (x_left + 0.20, x_right - 0.20):
        box(bm_steel, xs - 0.15, xs + 0.15, y_bot + 0.25, y_top + 0.18, za, zb)
        box(bm_steel, xs - 0.05, xs + 0.05, 1.00, 1.10, za, zb)
        box(bm_steel, xs - 0.04, xs + 0.04, 0.45, 0.53, za, zb)
        zc = za + stiff_step * 0.5
        while zc < zb - 1.5:
            box(bm_steel, xs - 0.07, xs + 0.07, y_top - 0.10, 1.10, zc - 0.07, zc + 0.07)
            box(bm_steel, x_right - 0.10, x_left + 0.10, y_bot + 0.20, y_bot + 0.50, zc - 0.14, zc + 0.14)
            add_beam_between(bm_steel, (x_right + 1.05, y_bot + 0.35, zc), (x_left - 1.05, y_top - 0.20, zc), 0.10, 0.12)
            zc += stiff_step


def add_through_plate_girder(bm_steel, x_left, x_right, za, zb, y_bot=-2.40, y_top=1.85, stiff_step=4.6):
    for xs in (x_left + 0.28, x_right - 0.28):
        box(bm_steel, xs - 0.28, xs + 0.28, y_bot, y_top, za, zb)
        box(bm_steel, xs - 0.46, xs + 0.46, y_top - 0.15, y_top + 0.10, za, zb)
        box(bm_steel, xs - 0.46, xs + 0.46, y_bot - 0.12, y_bot + 0.10, za, zb)
        zc = za + stiff_step * 0.5
        while zc < zb - 1.5:
            box(bm_steel, xs - 0.38, xs + 0.38, y_bot + 0.08, y_top - 0.08, zc - 0.13, zc + 0.13)
            add_beam_between(bm_steel, (xs, -1.05, zc), (xs + (-0.45 if xs > 0 else 0.45), 1.60, zc), 0.12, 0.14)
            zc += stiff_step


def add_pratt_truss_span(bm_steel, x_left, x_right, za, zb, y_bot=-1.20, y_top=7.85, panels=6):
    """Historic CB&Q riveted steel through Pratt truss with overhead portal & sway X-bracing (y >= 6.8 m clear!)."""
    dz = (zb - za) / panels
    xs_pair = (x_left + 0.35, x_right - 0.35)
    # Bottom chords + top chords (top chords taper down at end portals)
    for xs in xs_pair:
        box(bm_steel, xs - 0.26, xs + 0.26, y_bot - 0.25, y_bot + 0.22, za, zb)
        box(bm_steel, xs - 0.28, xs + 0.28, y_top - 0.26, y_top + 0.24, za + dz, zb - dz)
        # Inclined end posts
        add_beam_between(bm_steel, (xs, y_bot, za), (xs, y_top, za + dz), 0.32, 0.36)
        add_beam_between(bm_steel, (xs, y_bot, zb), (xs, y_top, zb - dz), 0.32, 0.36)
        # Vertical posts & Pratt diagonals
        for i in range(1, panels):
            zp = za + i * dz
            box(bm_steel, xs - 0.20, xs + 0.20, y_bot, y_top, zp - 0.20, zp + 0.20)
            if i < panels - 1:
                zn = za + (i + 1) * dz
                if i < panels // 2:
                    add_beam_between(bm_steel, (xs, y_top, zp), (xs, y_bot, zn), 0.18, 0.22)
                    add_beam_between(bm_steel, (xs, y_bot, zp), (xs, y_top, zn), 0.10, 0.12)
                else:
                    add_beam_between(bm_steel, (xs, y_bot, zp), (xs, y_top, zn), 0.18, 0.22)
                    add_beam_between(bm_steel, (xs, y_top, zp), (xs, y_bot, zn), 0.10, 0.12)
    # Overhead portal & sway struts (all y >= 6.85 m, well above 5.8 m kinematic clearance!)
    xl, xr = xs_pair
    for i in range(1, panels):
        zp = za + i * dz
        box(bm_steel, xr, xl, y_top - 0.28, y_top + 0.18, zp - 0.22, zp + 0.22)
        box(bm_steel, xr, xl, y_top - 1.05, y_top - 0.85, zp - 0.12, zp + 0.12)
        # Overhead knee braces
        add_beam_between(bm_steel, (xl, y_top - 1.55, zp), (xl - 1.35, y_top - 0.20, zp), 0.14, 0.16)
        add_beam_between(bm_steel, (xr, y_top - 1.55, zp), (xr + 1.35, y_top - 0.20, zp), 0.14, 0.16)
        if i < panels - 1:
            zn = za + (i + 1) * dz
            add_beam_between(bm_steel, (xl, y_top, zp), (xr, y_top, zn), 0.12, 0.12)
            add_beam_between(bm_steel, (xr, y_top, zp), (xl, y_top, zn), 0.12, 0.12)
    # Under-deck floor beams
    for i in range(panels + 1):
        zp = za + i * dz
        box(bm_steel, xr - 0.2, xl + 0.2, y_bot - 0.85, y_bot + 0.10, zp - 0.22, zp + 0.22)


def build_bridge(out_path: Path, name: str, half_len: float, pier_zs: tuple[float, ...], style: str):
    reset_scene()
    root = make_group(name)
    mats = make_mats()
    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.90, -8.10
    z_min, z_max = -half_len, half_len

    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.95, -1.05, z_min, z_max)
    if style == "deck":
        add_deck_plate_girder(bm_steel, x_left, x_right, z_min, z_max)
        cap_y = -3.05
    elif style == "through":
        add_through_plate_girder(bm_steel, x_left, x_right, z_min, z_max)
        cap_y = -2.35
    elif style == "truss":
        # Central 44 m Pratt truss flanked by deck plate-girder approach spans
        add_pratt_truss_span(bm_steel, x_left, x_right, -22.0, 22.0, panels=6)
        add_deck_plate_girder(bm_steel, x_left, x_right, z_min, -22.0)
        add_deck_plate_girder(bm_steel, x_left, x_right, 22.0, z_max)
        cap_y = -2.65

    for pz in pier_zs:
        add_river_pier(bm_conc, x_left, x_right, pz, pier_depth=16.0, half_z=1.42, cap_y=cap_y)
    add_abutment(bm_conc, x_left, x_right, z_min, -1, depth=14.0, len_z=5.4)
    add_abutment(bm_conc, x_left, x_right, z_max, 1, depth=14.0, len_z=5.4)

    finish_bm_mesh(f"{name}_Steel", bm_steel, mats["ne_bridge_steel"], root, uv_scale=0.35)
    finish_bm_mesh(f"{name}_Concrete", bm_conc, mats["ne_bridge_concrete"], root, uv_scale=0.25)
    finish_bm_mesh(f"{name}_Deck", bm_deck, mats["ne_bridge_deck"], root, uv_scale=0.4)
    export_glb(str(out_path), merge_by_material=False)


# =============================================================================
# 7. CONCRETE GRAIN ELEVATOR COMPLEX (Iconic Nebraska Shuttle-Train Terminal)
# =============================================================================

def build_concrete_grain_elevator(out_path: Path):
    reset_scene()
    root = make_group("Nebraska_Concrete_Grain_Elevator")
    mats = make_mats()
    bm_conc = bmesh.new()
    bm_steel = bmesh.new()
    bm_iron = bmesh.new()
    bm_roof = bmesh.new()
    bm_ground = bmesh.new()

    # Compacted gravel & concrete foundation apron plunging -5.5 m for clean slope seating
    box(bm_ground, -18.0, 18.0, -5.5, 0.35, -34.0, 34.0)
    box(bm_conc, -11.5, 11.5, -5.5, 1.40, -28.0, 28.0)

    # 2x5 bank of towering 32 m slip-form concrete cylindrical grain silos (radius 4.1 m)
    for row_x in (-4.2, 4.2):
        for z_idx, cz in enumerate((-20.5, -12.3, -4.1, 10.5, 18.7)):
            add_cylinder(bm_conc, row_x, cz, 0.5, 31.5, r=4.15, segs=20)
            # Slip-form concrete collar band near top
            add_cylinder(bm_conc, row_x, cz, 30.8, 31.9, r=4.30, segs=20)

    # Continuous enclosed head-gallery conveyor penthouse running atop the silo banks
    box(bm_conc, -3.2, 3.2, 31.2, 36.0, -24.0, 22.0)
    box(bm_roof, -3.45, 3.45, 35.9, 36.4, -24.3, 22.3)

    # Monumental 44 m central concrete elevator headhouse tower (z in [0.0..6.8])
    box(bm_conc, -6.2, 6.2, 0.0, 42.5, -0.5, 6.8)
    box(bm_conc, -4.4, 4.4, 42.5, 47.2, 0.4, 5.9)  # distributor cupola
    box(bm_roof, -4.7, 4.7, 47.1, 47.7, 0.1, 6.2)
    # Recessed industrial headhouse window bands
    for wy in (16.0, 24.0, 34.0, 44.2):
        box(bm_iron, -6.32, 6.32, wy, wy + 1.35, 0.8, 5.5)

    # Steel grain loading spouts & telescoping railcar loadout boom extending toward -X (track side!)
    box(bm_steel, -12.5, -6.0, 22.0, 25.2, 1.2, 5.0)
    add_beam_between(bm_iron, (-6.2, 31.5, 2.0), (-12.0, 25.0, 2.0), 0.18, 0.18)
    add_beam_between(bm_iron, (-6.2, 31.5, 4.2), (-12.0, 25.0, 4.2), 0.18, 0.18)
    add_beam_between(bm_steel, (-11.0, 22.2, 3.1), (-15.2, 10.5, 3.1), 0.42, 0.42)  # main loading chute
    add_beam_between(bm_steel, (-6.0, 36.0, -8.0), (-12.5, 22.0, 2.0), 0.35, 0.35)  # dust pipe

    # Corrugated galvanized steel truck dump & scale house shed on +X side
    box(bm_steel, 8.2, 16.5, 0.2, 7.6, -9.5, 11.5)
    add_gable_roof(bm_steel, 7.8, 16.9, -9.8, 11.8, 7.6, 10.2, ridge_axis="z")
    # Drive-through portal openings
    box(bm_iron, 10.2, 14.5, 0.3, 5.4, -9.62, -9.40)
    box(bm_iron, 10.2, 14.5, 0.3, 5.4, 11.40, 11.62)

    # Tall exterior caged maintenance ladder & rooftop catwalk railings
    for lz in (-23.8, 21.8):
        box(bm_iron, -3.3, 3.3, 36.4, 37.5, lz - 0.08, lz + 0.08)
    for lx in (-3.3, 3.3):
        box(bm_iron, lx - 0.08, lx + 0.08, 36.4, 37.5, -23.8, 21.8)
    # Annex corrugated steel storage bin beside main complex
    add_cylinder(bm_steel, 0.0, 28.0, 0.2, 19.5, r=6.8, segs=22)
    add_cone(bm_steel, 0.0, 28.0, 19.5, 25.0, r0=6.95, r1=0.7, segs=22)
    add_beam_between(bm_iron, (0.0, 35.0, 22.0), (0.0, 25.0, 28.0), 0.55, 0.75)  # overhead auger bridge

    finish_bm_mesh("Elevator_Concrete_Silos", bm_conc, mats["ne_silo_concrete"], root, uv_scale=0.18)
    finish_bm_mesh("Elevator_Galvanized_Steel", bm_steel, mats["ne_corrugated_steel"], root, uv_scale=0.35)
    finish_bm_mesh("Elevator_Iron_Structural", bm_iron, mats["ne_dark_iron"], root, uv_scale=0.5)
    finish_bm_mesh("Elevator_Roofs", bm_roof, mats["ne_roof_gravel"], root, uv_scale=0.3)
    finish_bm_mesh("Elevator_Pad_Ground", bm_ground, mats["ne_yard_ballast"], root, uv_scale=0.25)
    export_glb(str(out_path), merge_by_material=False)


# =============================================================================
# 8. FARM CO-OP CORRUGATED STEEL SILO BATTERY
# =============================================================================

def build_coop_silo_battery(out_path: Path):
    reset_scene()
    root = make_group("Nebraska_Coop_Silo_Battery")
    mats = make_mats()
    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_iron = bmesh.new()
    bm_ground = bmesh.new()

    box(bm_ground, -16.0, 16.0, -5.5, 0.30, -28.0, 28.0)

    # 5 large corrugated galvanized steel grain bins with conical roofs & vertical stiffener ribs
    bins = [
        (-5.5, -17.0, 5.6, 17.5),
        (-5.5, -4.5, 6.2, 20.0),
        (-5.5, 9.0, 6.2, 20.0),
        (6.8, -10.5, 5.0, 15.5),
        (6.8, 3.0, 5.0, 15.5),
    ]
    for bx, bz, rad, h in bins:
        add_cylinder(bm_conc, bx, bz, -5.5, 1.1, r=rad + 0.35, segs=20)
        add_cylinder(bm_steel, bx, bz, 1.0, h, r=rad, segs=22)
        add_cone(bm_steel, bx, bz, h, h + rad * 0.62, r0=rad + 0.25, r1=0.65, segs=22)
        # Exterior vertical wind-stiffener ribs around bin perimeter
        for k in range(8):
            ang = 2 * math.pi * k / 8
            rx, rz = bx + (rad + 0.10) * math.cos(ang), bz + (rad + 0.10) * math.sin(ang)
            box(bm_iron, rx - 0.10, rx + 0.10, 1.0, h, rz - 0.10, rz + 0.10)

    # Central 34 m lattice steel grain leg tower + catwalk bridge + angled filling chutes to every bin!
    tx, tz = 1.2, -3.5
    box(bm_conc, tx - 2.2, tx + 2.2, -5.5, 1.2, tz - 2.2, tz + 2.2)
    corners = [(tx - 1.35, tz - 1.35), (tx + 1.35, tz - 1.35), (tx + 1.35, tz + 1.35), (tx - 1.35, tz + 1.35)]
    for cx, cz in corners:
        box(bm_iron, cx - 0.12, cx + 0.12, 1.0, 34.5, cz - 0.12, cz + 0.12)
    for tier in range(9):
        ya = 1.5 + tier * 3.6
        yb = ya + 3.6
        for k in range(4):
            kn = (k + 1) % 4
            add_beam_between(bm_iron, (corners[k][0], yb, corners[k][1]), (corners[kn][0], yb, corners[kn][1]), 0.08, 0.08)
            add_beam_between(bm_iron, (corners[k][0], ya, corners[k][1]), (corners[kn][0], yb, corners[kn][1]), 0.06, 0.06)
    # Top distributor head & catwalk
    box(bm_steel, tx - 1.8, tx + 1.8, 33.5, 36.8, tz - 1.8, tz + 1.8)
    for bx, bz, rad, h in bins:
        add_beam_between(bm_steel, (tx, 34.0, tz), (bx, h + rad * 0.62, bz), 0.32, 0.32)

    # Co-op steel scale house / office shed at south end
    box(bm_conc, 1.5, 11.5, -5.5, 0.8, 14.5, 24.5)
    box(bm_steel, 2.0, 11.0, 0.8, 5.4, 15.0, 24.0)
    add_gable_roof(bm_steel, 1.6, 11.4, 14.6, 24.4, 5.4, 7.2, ridge_axis="z")

    finish_bm_mesh("Coop_Galvanized_Bins", bm_steel, mats["ne_corrugated_steel"], root, uv_scale=0.35)
    finish_bm_mesh("Coop_Concrete_Pads", bm_conc, mats["ne_silo_concrete"], root, uv_scale=0.25)
    finish_bm_mesh("Coop_Lattice_Tower", bm_iron, mats["ne_dark_iron"], root, uv_scale=0.5)
    finish_bm_mesh("Coop_Gravel_Yard", bm_ground, mats["ne_yard_ballast"], root, uv_scale=0.25)
    export_glb(str(out_path), merge_by_material=False)


# =============================================================================
# 9. HISTORIC NEBRASKA RED & BUFF BRICK MAIN STREET COMMERCIAL BLOCK
# =============================================================================

def build_nebraska_brick_main_st(out_path: Path):
    reset_scene()
    root = make_group("Nebraska_Historic_Brick_Main_St")
    mats = make_mats()
    bm_red = bmesh.new()
    bm_buff = bmesh.new()
    bm_stone = bmesh.new()
    bm_roof = bmesh.new()
    bm_iron = bmesh.new()
    bm_win = bmesh.new()
    bm_ground = bmesh.new()

    # Sidewalk & lot foundation plunging -5.5 m
    box(bm_ground, -13.0, 13.0, -5.5, 0.25, -24.0, 24.0)
    box(bm_stone, -10.5, 10.5, -5.5, 0.85, -22.5, 22.5)

    # 3 distinct attached early-1900s Nebraska commercial storefronts (red brick, buff brick, tall corner bank/hotel)
    buildings = [
        # (z0, z1, x0, x1, h_main, h_parapet, bm_wall)
        (-21.5, -8.5, -8.5, 8.5, 9.6, 11.2, bm_red),    # Building A: 2-story Red Brick Hardware / Mercantile
        (-8.5, 5.5, -8.2, 8.2, 8.4, 9.8, bm_buff),      # Building B: 2-story Buff Pressed-Brick Dry Goods
        (5.5, 21.5, -8.8, 8.8, 12.2, 14.0, bm_red),     # Building C: 3-story Corner Brick Opera / Bank Block
    ]
    for z0, z1, x0, x1, hm, hp, bmw in buildings:
        box(bmw, x0, x1, 0.80, hm, z0, z1)
        # Parapet front & side walls
        box(bmw, x0, x0 + 0.65, hm, hp, z0, z1)
        box(bmw, x1 - 0.65, x1, hm, hp - 0.4, z0, z1)
        box(bmw, x0, x1, hm, hp - 0.5, z0, z0 + 0.55)
        box(bmw, x0, x1, hm, hp - 0.5, z1 - 0.55, z1)
        # Stepped central parapet pediment on track-facing (-X) front
        zm = 0.5 * (z0 + z1)
        box(bmw, x0 - 0.12, x0 + 0.72, hp, hp + 1.15, zm - 3.2, zm + 3.2)
        # Limestone cornice, dentil band & parapet cap
        box(bm_stone, x0 - 0.42, x0 + 0.75, hm - 0.22, hm + 0.35, z0 - 0.12, z1 + 0.12)
        box(bm_stone, x0 - 0.24, x0 + 0.78, hp - 0.12, hp + 0.20, z0 - 0.12, z1 + 0.12)
        box(bm_stone, x0 - 0.28, x0 + 0.78, hp + 1.10, hp + 1.40, zm - 3.35, zm + 3.35)
        box(bm_stone, x0 - 0.18, x1 + 0.18, 4.15, 4.55, z0 - 0.08, z1 + 0.08)  # storefront lintel beam
        # Tar-and-gravel flat roof + rooftop HVAC/skylight curb
        box(bm_roof, x0 + 0.55, x1 - 0.55, hm - 0.35, hm - 0.10, z0 + 0.50, z1 - 0.50)
        box(bm_iron, -2.0, 2.5, hm - 0.10, hm + 1.25, zm - 2.2, zm + 2.2)

        # Ground-floor storefront display windows + iron pilasters + sloped storefront awning on -X front
        span = z1 - z0
        nbays = max(3, int(span / 3.4))
        dz = (span - 1.2) / nbays
        for i in range(nbays):
            bz = z0 + 0.6 + (i + 0.5) * dz
            # Ground-floor storefront glazing & brick/iron bulkhead
            box(bm_win, x0 - 0.08, x0 + 0.08, 1.45, 3.95, bz - dz * 0.38, bz + dz * 0.38)
            box(bm_iron, x0 - 0.14, x0 + 0.08, 0.85, 4.15, bz - dz * 0.48, bz - dz * 0.40)
            # Upper-floor tall sash windows with limestone lintels & sills (both -X and +X faces)
            floors = [5.4, 8.8] if hm > 11.0 else [5.3]
            for fy in floors:
                for fx, sgn in ((x0, -1), (x1, 1)):
                    box(bm_win, fx + min(-0.04, sgn * 0.08), fx + max(0.04, sgn * 0.08), fy, fy + 2.25, bz - 0.68, bz + 0.68)
                    box(bm_stone, fx + min(0, sgn * 0.20), fx + max(0, sgn * 0.20), fy - 0.16, fy + 0.02, bz - 0.82, bz + 0.82)
                    box(bm_stone, fx + min(0, sgn * 0.20), fx + max(0, sgn * 0.20), fy + 2.22, fy + 2.48, bz - 0.84, bz + 0.84)
        # Sloped metal storefront canopy awning along -X front
        box(bm_iron, x0 - 2.10, x0, 3.85, 4.05, z0 + 0.45, z1 - 0.45)
        for tz in (z0 + 1.8, zm, z1 - 1.8):
            add_beam_between(bm_iron, (x0, 5.10, tz), (x0 - 1.95, 4.02, tz), 0.05, 0.05)

    finish_bm_mesh("MainSt_Red_Brick", bm_red, mats["ne_red_brick"], root, uv_scale=0.35)
    finish_bm_mesh("MainSt_Buff_Brick", bm_buff, mats["ne_buff_brick"], root, uv_scale=0.35)
    finish_bm_mesh("MainSt_Limestone_Trim", bm_stone, mats["ne_limestone_trim"], root, uv_scale=0.4)
    finish_bm_mesh("MainSt_Flat_Roofs", bm_roof, mats["ne_roof_gravel"], root, uv_scale=0.3)
    finish_bm_mesh("MainSt_Storefront_Iron", bm_iron, mats["ne_dark_iron"], root, uv_scale=0.5)
    finish_bm_mesh("MainSt_Windows", bm_win, mats["ne_window_glass"], root, uv_scale=0.5)
    finish_bm_mesh("MainSt_Sidewalk_Ground", bm_ground, mats["ne_plains_ground"], root, uv_scale=0.25)
    export_glb(str(out_path), merge_by_material=False)


# =============================================================================
# 10. BNSF DIVISION YARD SHOP, SHED & COUPLED GRAIN HOPPERS / TANK CARS
# =============================================================================

def add_covered_hopper(bm_body, bm_iron, cx, cz, length=15.4):
    """Detailed BNSF 3-bay cylindrical/ribbed grain covered hopper car on bogie trucks."""
    hl = length * 0.5
    # Bogie trucks & wheelsets
    for tz in (cz - hl + 2.1, cz + hl - 2.1):
        box(bm_iron, cx - 1.42, cx + 1.42, 0.35, 1.05, tz - 1.35, tz + 1.35)
        for wz in (tz - 0.85, tz + 0.85):
            add_cylinder(bm_iron, cx, wz, 0.05, 0.95, r=0.46, segs=10)
    # Underframe sill & couplers
    box(bm_iron, cx - 1.48, cx + 1.48, 0.98, 1.32, cz - hl - 0.45, cz + hl + 0.45)
    # Tapered hopper bays underneath
    for bz in (cz - 4.2, cz, cz + 4.2):
        box(bm_body, cx - 1.25, cx + 1.25, 0.72, 1.65, bz - 1.65, bz + 1.65)
    # Main ribbed grain hopper body
    box(bm_body, cx - 1.52, cx + 1.52, 1.55, 4.35, cz - hl + 0.85, cz + hl - 0.85)
    box(bm_body, cx - 1.38, cx + 1.38, 4.35, 4.62, cz - hl + 0.95, cz + hl - 0.95)  # curved roof crown
    # Exterior vertical side ribs & rooftop loading hatch walkway
    for i in range(-5, 6):
        rz = cz + i * 1.25
        box(bm_body, cx - 1.60, cx + 1.60, 1.60, 4.30, rz - 0.09, rz + 0.09)
    box(bm_iron, cx - 0.45, cx + 0.45, 4.62, 4.74, cz - hl + 0.4, cz + hl - 0.4)


def add_tank_car(bm_iron, bm_steel, cx, cz, length=15.0):
    """BNSF black cylindrical freight tank car (matching McCook yard photo june2022.jpg!)."""
    hl = length * 0.5
    box(bm_iron, cx - 1.40, cx + 1.40, 0.95, 1.28, cz - hl - 0.45, cz + hl + 0.45)
    for tz in (cz - hl + 2.1, cz + hl - 2.1):
        box(bm_iron, cx - 1.38, cx + 1.38, 0.35, 1.00, tz - 1.30, tz + 1.30)
    # Horizontal cylinder tank along Z (octagonal/12-sided prism along Z)
    segs = 14
    rad = 1.48
    cy = 2.85
    za, zb = cz - hl + 0.8, cz + hl - 0.8
    r0 = [bm_iron.verts.new((cx + rad * math.cos(2 * math.pi * i / segs), cy + rad * math.sin(2 * math.pi * i / segs), za)) for i in range(segs)]
    r1 = [bm_iron.verts.new((cx + rad * math.cos(2 * math.pi * i / segs), cy + rad * math.sin(2 * math.pi * i / segs), zb)) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm_iron.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm_iron.faces.new(tuple(reversed(r0)))
    bm_iron.faces.new(tuple(r1))
    # Top manway dome & safety handrails
    add_cylinder(bm_steel, cx, cz, cy + rad - 0.1, cy + rad + 0.55, r=0.55, segs=10)
    box(bm_steel, cx - 0.72, cx + 0.72, cy + rad + 0.45, cy + rad + 0.55, cz - 1.4, cz + 1.4)


def build_bnsf_yard_shop_and_hoppers(out_path: Path):
    reset_scene()
    root = make_group("BNSF_Yard_Shop_And_Hoppers")
    mats = make_mats()
    bm_brick = bmesh.new()
    bm_steel = bmesh.new()
    bm_roof = bmesh.new()
    bm_iron = bmesh.new()
    bm_hopper = bmesh.new()
    bm_win = bmesh.new()
    bm_ballast = bmesh.new()

    # Ballasted yard pad plunging -5.5 m
    box(bm_ballast, -18.0, 18.0, -5.5, 0.25, -42.0, 42.0)

    # 1. Historic CB&Q / BNSF locomotive & car maintenance shop (+X side of yard pad)
    box(bm_brick, 1.5, 16.5, -2.5, 4.2, -24.0, 12.0)        # lower brick wainscot
    box(bm_steel, 1.6, 16.4, 4.2, 10.6, -24.0, 12.0)        # corrugated steel upper walls
    add_gable_roof(bm_roof, 1.0, 17.0, -24.5, 12.5, 10.6, 13.4, ridge_axis="z")
    # Clerestory monitor roof running down shop ridge
    box(bm_steel, 6.2, 11.8, 12.5, 15.2, -21.0, 9.0)
    box(bm_roof, 5.8, 12.2, 15.1, 15.5, -21.4, 9.4)
    box(bm_win, 6.12, 11.88, 13.4, 14.6, -20.2, 8.2)
    # Rolling locomotive bay doors on end walls & industrial sash windows along side
    for dx in (5.2, 12.8):
        box(bm_iron, dx - 2.1, dx + 2.1, 0.2, 6.2, -24.15, -23.90)
        box(bm_iron, dx - 2.1, dx + 2.1, 0.2, 6.2, 11.90, 12.15)
    for wz in range(-20, 10, 5):
        box(bm_win, 1.48, 1.68, 4.8, 8.2, wz - 1.5, wz + 1.5)
        box(bm_win, 16.32, 16.52, 4.8, 8.2, wz - 1.5, wz + 1.5)

    # 2. Yard sand/fuel tank & stacked timber ties
    add_cylinder(bm_steel, 9.0, 22.0, 0.2, 11.5, r=2.6, segs=16)
    add_cylinder(bm_iron, 9.0, 22.0, -2.5, 0.6, r=2.85, segs=16)
    box(bm_iron, 3.0, 14.0, 0.2, 1.8, 28.0, 36.0)  # timber tie & rail stacks

    # 3. Coupled string of 2 BNSF grain covered hoppers + 2 black tank cars on yard tracks (-X side!)
    # Yard rail beams underneath the coupled cars
    for rx_track in (-6.5, -12.2):
        box(bm_iron, rx_track - 0.78, rx_track - 0.66, 0.22, 0.36, -40.0, 40.0)
        box(bm_iron, rx_track + 0.66, rx_track + 0.78, 0.22, 0.36, -40.0, 40.0)
    add_covered_hopper(bm_hopper, bm_iron, -6.5, -25.0)
    add_covered_hopper(bm_hopper, bm_iron, -6.5, -8.5)
    add_covered_hopper(bm_hopper, bm_iron, -6.5, 8.0)
    add_covered_hopper(bm_hopper, bm_iron, -6.5, 24.5)
    add_tank_car(bm_iron, bm_steel, -12.2, -16.5)
    add_tank_car(bm_iron, bm_steel, -12.2, 0.0)
    add_tank_car(bm_iron, bm_steel, -12.2, 16.5)

    finish_bm_mesh("Yard_Shop_Brick", bm_brick, mats["ne_red_brick"], root, uv_scale=0.35)
    finish_bm_mesh("Yard_Shop_Steel", bm_steel, mats["ne_corrugated_steel"], root, uv_scale=0.35)
    finish_bm_mesh("Yard_Shop_Roof", bm_roof, mats["ne_roof_gravel"], root, uv_scale=0.3)
    finish_bm_mesh("Yard_Iron_TankCars", bm_iron, mats["ne_dark_iron"], root, uv_scale=0.45)
    finish_bm_mesh("Yard_BNSF_Hoppers", bm_hopper, mats["ne_hopper_steel"], root, uv_scale=0.4)
    finish_bm_mesh("Yard_Shop_Windows", bm_win, mats["ne_window_glass"], root, uv_scale=0.5)
    finish_bm_mesh("Yard_Ballast_Pad", bm_ballast, mats["ne_yard_ballast"], root, uv_scale=0.25)
    export_glb(str(out_path), merge_by_material=False)


# =============================================================================
# 11. SOUTHERN NEBRASKA RANCH & FARMSTEAD COMPOUND
# =============================================================================

def add_gambrel_barn(bm_wood, bm_roof, bm_trim, bm_conc, cx, cz, w=11.0, l=16.5, h_wall=5.2):
    """Authentic Great Plains red-timber gambrel-roof hay barn with white trim & hayloft hood."""
    hw, hl = w * 0.5, l * 0.5
    box(bm_conc, cx - hw - 0.25, cx + hw + 0.25, -5.5, 0.75, cz - hl - 0.25, cz + hl + 0.25)
    box(bm_wood, cx - hw, cx + hw, 0.75, h_wall, cz - hl, cz + hl)
    # Gambrel roof profile (2-slope broken pitch on each side)
    y_kn = h_wall + 2.95
    y_rd = h_wall + 4.95
    x_kn = hw * 0.56
    pts_prof = [(-hw - 0.45, h_wall - 0.15), (-x_kn, y_kn), (0.0, y_rd), (x_kn, y_kn), (hw + 0.45, h_wall - 0.15)]
    for i in range(len(pts_prof) - 1):
        xa, ya = pts_prof[i]
        xb, yb = pts_prof[i + 1]
        p = [bm_roof.verts.new((cx + xa, ya, cz - hl - 0.45)),
             bm_roof.verts.new((cx + xa, ya, cz + hl + 0.45)),
             bm_roof.verts.new((cx + xb, yb, cz + hl + 0.45)),
             bm_roof.verts.new((cx + xb, yb, cz - hl - 0.45))]
        bm_roof.faces.new(p)
        q = [bm_roof.verts.new((cx + xa, ya - 0.18, cz - hl - 0.45)),
             bm_roof.verts.new((cx + xb, yb - 0.18, cz - hl - 0.45)),
             bm_roof.verts.new((cx + xb, yb - 0.18, cz + hl + 0.45)),
             bm_roof.verts.new((cx + xa, ya - 0.18, cz + hl + 0.45))]
        bm_roof.faces.new(q)
    # Gable end walls filled up to gambrel profile
    for ze, rev in ((cz - hl, False), (cz + hl, True)):
        vs = [bm_wood.verts.new((cx - hw, h_wall, ze)), bm_wood.verts.new((cx + hw, h_wall, ze)),
              bm_wood.verts.new((cx + x_kn, y_kn, ze)), bm_wood.verts.new((cx, y_rd, ze)),
              bm_wood.verts.new((cx - x_kn, y_kn, ze))]
        bm_wood.faces.new(tuple(reversed(vs)) if rev else tuple(vs))
    # White corner trim boards, sliding barn door X-braces, hayloft hood & twin roof cupolas
    for sx in (-hw, hw):
        for sz in (-hl, hl):
            box(bm_trim, cx + sx - 0.16, cx + sx + 0.16, 0.75, h_wall, cz + sz - 0.16, cz + sz + 0.16)
    # Double sliding barn doors on front (-Z) end
    box(bm_trim, cx - 2.35, cx + 2.35, 0.80, 4.35, cz - hl - 0.16, cz - hl + 0.05)
    box(bm_wood, cx - 2.15, cx + 2.15, 0.95, 4.18, cz - hl - 0.18, cz - hl - 0.02)
    add_beam_between(bm_trim, (cx - 2.1, 1.0, cz - hl - 0.20), (cx + 2.1, 4.1, cz - hl - 0.20), 0.14, 0.06)
    add_beam_between(bm_trim, (cx + 2.1, 1.0, cz - hl - 0.20), (cx - 2.1, 4.1, cz - hl - 0.20), 0.14, 0.06)
    # Rooftop ventilator cupolas
    for qz in (cz - 3.6, cz + 3.6):
        box(bm_trim, cx - 0.75, cx + 0.75, y_rd - 0.1, y_rd + 1.35, qz - 0.75, qz + 0.75)
        add_cone(bm_roof, cx, qz, y_rd + 1.35, y_rd + 2.25, r0=1.05, r1=0.0, segs=4)


def build_plains_ranch_farmstead(out_path: Path):
    reset_scene()
    root = make_group("Nebraska_Plains_Ranch_Farmstead")
    mats = make_mats()
    bm_wood = bmesh.new()
    bm_trim = bmesh.new()
    bm_steel = bmesh.new()
    bm_roof = bmesh.new()
    bm_conc = bmesh.new()
    bm_iron = bmesh.new()
    bm_ground = bmesh.new()

    # Graded ranch yard pad plunging -5.5 m
    box(bm_ground, -22.0, 22.0, -5.5, 0.25, -28.0, 28.0)

    # 1. Classic red gambrel-roof hay barn
    add_gambrel_barn(bm_wood, bm_roof, bm_trim, bm_conc, -7.5, -8.5)

    # 2. Adjacent farm grain/silage silo (stave concrete + galvanized dome)
    add_cylinder(bm_conc, -1.0, -14.5, -5.5, 14.5, r=2.65, segs=16)
    add_cone(bm_steel, -1.0, -14.5, 14.5, 17.0, r0=2.75, r1=0.2, segs=16)

    # 3. Corrugated galvanized steel Quonset / machine implement shed (+X side)
    box(bm_conc, 3.5, 16.5, -5.5, 0.55, 2.0, 18.5)
    box(bm_steel, 4.0, 16.0, 0.55, 5.2, 2.5, 18.0)
    add_gable_roof(bm_steel, 3.6, 16.4, 2.2, 18.3, 5.2, 7.6, ridge_axis="z")
    box(bm_iron, 7.5, 12.5, 0.55, 4.4, 2.35, 2.58)  # wide tractor bay door

    # 4. Iconic Great Plains lattice steel farm windmill (14 m tall with multi-blade wheel & vane!)
    wx, wz = 9.5, -13.5
    w_bot = [(wx - 1.4, wz - 1.4), (wx + 1.4, wz - 1.4), (wx + 1.4, wz + 1.4), (wx - 1.4, wz + 1.4)]
    w_top = [(wx - 0.35, wz - 0.35), (wx + 0.35, wz - 0.35), (wx + 0.35, wz + 0.35), (wx - 0.35, wz + 0.35)]
    for (bx0, bz0), (bx1, bz1) in zip(w_bot, w_top):
        add_beam_between(bm_iron, (bx0, -1.5, bz0), (bx1, 13.2, bz1), 0.08, 0.08)
    for ti in range(5):
        f = (ti + 1) / 5
        y = 13.2 * f
        ps = [(w_bot[k][0] * (1 - f) + w_top[k][0] * f, y, w_bot[k][1] * (1 - f) + w_top[k][1] * f) for k in range(4)]
        for k in range(4):
            add_beam_between(bm_iron, ps[k], ps[(k + 1) % 4], 0.05, 0.05)
    # Multi-blade windmill rotor wheel + tail vane
    for bi in range(12):
        ang = 2 * math.pi * bi / 12
        add_beam_between(bm_steel, (wx - 0.6, 13.6, wz), (wx - 0.6, 13.6 + 1.95 * math.sin(ang), wz + 1.95 * math.cos(ang)), 0.16, 0.04)
    box(bm_steel, wx + 0.2, wx + 2.8, 13.1, 14.3, wz - 0.06, wz + 0.06)  # tail vane

    # 5. Wooden rail cattle corral fence enclosure on SW quadrant
    for fx in range(-18, -1, 3):
        box(bm_wood, fx - 0.08, fx + 0.08, -0.5, 1.65, 5.0, 5.16)
        box(bm_wood, fx - 0.08, fx + 0.08, -0.5, 1.65, 21.0, 21.16)
    for fz in range(5, 22, 3):
        box(bm_wood, -18.0, -17.84, -0.5, 1.65, fz - 0.08, fz + 0.08)
        box(bm_wood, -1.5, -1.34, -0.5, 1.65, fz - 0.08, fz + 0.08)
    for ry in (0.65, 1.12, 1.55):
        box(bm_wood, -18.0, -1.4, ry, ry + 0.11, 5.02, 5.14)
        box(bm_wood, -18.0, -1.4, ry, ry + 0.11, 21.02, 21.14)
        box(bm_wood, -17.98, -17.86, ry, ry + 0.11, 5.0, 21.1)
        box(bm_wood, -1.48, -1.36, ry, ry + 0.11, 5.0, 21.1)

    finish_bm_mesh("Farm_Barn_Wood", bm_wood, mats["ne_barn_wood"], root, uv_scale=0.4)
    finish_bm_mesh("Farm_White_Trim", bm_trim, mats["ne_limestone_trim"], root, uv_scale=0.5)
    finish_bm_mesh("Farm_Galvanized_Shed", bm_steel, mats["ne_corrugated_steel"], root, uv_scale=0.35)
    finish_bm_mesh("Farm_Roofs", bm_roof, mats["ne_roof_gravel"], root, uv_scale=0.35)
    finish_bm_mesh("Farm_Concrete", bm_conc, mats["ne_silo_concrete"], root, uv_scale=0.3)
    finish_bm_mesh("Farm_Windmill_Iron", bm_iron, mats["ne_dark_iron"], root, uv_scale=0.5)
    finish_bm_mesh("Farm_Yard_Ground", bm_ground, mats["ne_plains_ground"], root, uv_scale=0.25)
    export_glb(str(out_path), merge_by_material=False)


# =============================================================================
# 12. GREAT PLAINS MUNICIPAL ELEVATED WATER TOWER (38 m)
# =============================================================================

def build_plains_water_tower(out_path: Path):
    reset_scene()
    root = make_group("Nebraska_Municipal_Water_Tower")
    mats = make_mats()
    bm_paint = bmesh.new()
    bm_iron = bmesh.new()
    bm_conc = bmesh.new()

    # Concrete pier footings plunging -5.5 m
    add_cylinder(bm_conc, 0.0, 0.0, -5.5, 1.2, r=1.85, segs=12)
    leg_bot_r = 6.2
    leg_top_r = 4.6
    y_tank_bot = 25.5
    bot_pts = []
    top_pts = []
    for k in range(4):
        ang = math.pi * 0.25 + k * math.pi * 0.5
        bx, bz = leg_bot_r * math.cos(ang), leg_bot_r * math.sin(ang)
        tx, tz = leg_top_r * math.cos(ang), leg_top_r * math.sin(ang)
        bot_pts.append((bx, bz))
        top_pts.append((tx, tz))
        box(bm_conc, bx - 1.15, bx + 1.15, -5.5, 1.1, bz - 1.15, bz + 1.15)
        add_beam_between(bm_paint, (bx, 0.8, bz), (tx, y_tank_bot + 1.5, tz), 0.52, 0.52)

    # Central frost-jacketed riser pipe
    add_cylinder(bm_paint, 0.0, 0.0, 0.8, y_tank_bot + 0.5, r=1.05, segs=16)

    # 3 tiers of horizontal steel struts + diagonal tension X-rod bracing
    for tier in range(3):
        f0 = tier / 3.0
        f1 = (tier + 1) / 3.0
        ya = 1.0 + (y_tank_bot - 1.0) * f0
        yb = 1.0 + (y_tank_bot - 1.0) * f1
        p0 = [(bot_pts[k][0] * (1 - f0) + top_pts[k][0] * f0, ya, bot_pts[k][1] * (1 - f0) + top_pts[k][1] * f0) for k in range(4)]
        p1 = [(bot_pts[k][0] * (1 - f1) + top_pts[k][0] * f1, yb, bot_pts[k][1] * (1 - f1) + top_pts[k][1] * f1) for k in range(4)]
        for k in range(4):
            kn = (k + 1) % 4
            add_beam_between(bm_paint, p1[k], p1[kn], 0.24, 0.24)
            add_beam_between(bm_iron, p0[k], p1[kn], 0.08, 0.08)
            add_beam_between(bm_iron, p0[kn], p1[k], 0.08, 0.08)

    # Classic ellipsoidal riveted steel water tank + conical roof + catwalk balcony ring
    add_ellipsoid_tank(bm_paint, 0.0, 0.0, cy=y_tank_bot + 5.2, rx=6.6, ry=4.6, segs=24, rings=10)
    add_cone(bm_paint, 0.0, 0.0, y_tank_bot + 8.6, y_tank_bot + 12.6, r0=5.8, r1=0.35, segs=24)
    # Catwalk balcony ring & safety handrail
    add_cylinder(bm_iron, 0.0, 0.0, y_tank_bot + 4.4, y_tank_bot + 4.6, r=7.55, segs=24)
    for k in range(16):
        ang = 2 * math.pi * k / 16
        ang2 = 2 * math.pi * ((k + 1) % 16) / 16
        r_rail = 7.45
        p_a = (r_rail * math.cos(ang), y_tank_bot + 5.65, r_rail * math.sin(ang))
        p_b = (r_rail * math.cos(ang2), y_tank_bot + 5.65, r_rail * math.sin(ang2))
        add_beam_between(bm_iron, (p_a[0], y_tank_bot + 4.55, p_a[2]), p_a, 0.06, 0.06)
        add_beam_between(bm_iron, p_a, p_b, 0.06, 0.06)

    finish_bm_mesh("WaterTower_Painted_Tank", bm_paint, mats["ne_water_tower_paint"], root, uv_scale=0.22)
    finish_bm_mesh("WaterTower_Steel_Bracing", bm_iron, mats["ne_dark_iron"], root, uv_scale=0.4)
    finish_bm_mesh("WaterTower_Footings", bm_conc, mats["ne_bridge_concrete"], root, uv_scale=0.3)
    export_glb(str(out_path), merge_by_material=False)


# =============================================================================
# 13. REGIONAL ELECTRICAL UTILITY SUBSTATION
# =============================================================================

def build_plains_utility_substation(out_path: Path):
    reset_scene()
    root = make_group("Nebraska_Utility_Substation")
    mats = make_mats()
    bm_steel = bmesh.new()
    bm_iron = bmesh.new()
    bm_conc = bmesh.new()
    bm_ballast = bmesh.new()

    # Crushed limestone gravel substation yard pad plunging -5.5 m
    box(bm_ballast, -16.0, 16.0, -5.5, 0.30, -18.0, 18.0)

    # 2 tall galvanized steel H-frame / A-frame dead-end transmission gantries
    for gz in (-11.0, 10.0):
        for gx in (-10.0, 0.0, 10.0):
            box(bm_conc, gx - 0.65, gx + 0.65, -2.5, 0.65, gz - 0.65, gz + 0.65)
            for dx in (-0.38, 0.38):
                box(bm_steel, gx + dx - 0.09, gx + dx + 0.09, 0.60, 11.2, gz - 0.35, gz + 0.35)
            for ty in range(2, 11, 2):
                add_beam_between(bm_steel, (gx - 0.38, ty, gz - 0.30), (gx + 0.38, ty + 1.8, gz + 0.30), 0.06, 0.06)
        # Upper horizontal truss cross-beam
        box(bm_steel, -10.8, 10.8, 9.6, 10.5, gz - 0.35, gz + 0.35)
        box(bm_steel, -10.8, 10.8, 6.4, 6.8, gz - 0.25, gz + 0.25)

    # Overhead tubular aluminum busbars & vertical insulator stacks connecting the gantries
    for bx in (-7.5, -2.5, 2.5, 7.5):
        box(bm_steel, bx - 0.07, bx + 0.07, 9.8, 9.94, -11.0, 10.0)
        box(bm_steel, bx - 0.06, bx + 0.06, 6.5, 6.62, -11.0, 10.0)
        for iz in (-5.0, 0.0, 5.0):
            add_cylinder(bm_iron, bx, iz, 0.3, 3.8, r=0.14, segs=8)
            add_cylinder(bm_conc, bx, iz, 3.8, 5.6, r=0.20, segs=8)  # ceramic insulator stack

    # 3 heavy finned-radiator power transformers on concrete oil-containment pads
    for tx in (-7.5, 0.0, 7.5):
        box(bm_conc, tx - 2.6, tx + 2.6, -2.5, 0.65, -3.5, 3.5)
        box(bm_iron, tx - 1.65, tx + 1.65, 0.65, 4.10, -1.95, 1.95)
        # Cooling radiator fin banks
        for fz in (-1.4, -0.5, 0.5, 1.4):
            box(bm_steel, tx - 2.25, tx - 1.65, 1.15, 3.75, fz - 0.14, fz + 0.14)
            box(bm_steel, tx + 1.65, tx + 2.25, 1.15, 3.75, fz - 0.14, fz + 0.14)
        # High-voltage bushings rising from transformer top
        for dz in (-0.95, 0.0, 0.95):
            add_beam_between(bm_conc, (tx, 4.10, dz), (tx, 6.20, dz + 0.25), 0.16, 0.16)

    # Precast concrete substation control relay house at corner
    box(bm_conc, -14.2, -7.8, -2.5, 3.85, 12.0, 16.5)
    box(bm_iron, -14.4, -7.6, 3.80, 4.05, 11.8, 16.7)

    # Perimeter security fence posts & top/mid rails
    for fx in range(-15, 16, 3):
        box(bm_iron, fx - 0.05, fx + 0.05, 0.2, 2.75, -17.5, -17.4)
        box(bm_iron, fx - 0.05, fx + 0.05, 0.2, 2.75, 17.4, 17.5)
    for fz in range(-17, 18, 3):
        box(bm_iron, -15.5, -15.4, 0.2, 2.75, fz - 0.05, fz + 0.05)
        box(bm_iron, 15.4, 15.5, 0.2, 2.75, fz - 0.05, fz + 0.05)
    for fy in (1.45, 2.68):
        box(bm_iron, -15.5, 15.5, fy, fy + 0.07, -17.5, -17.4)
        box(bm_iron, -15.5, 15.5, fy, fy + 0.07, 17.4, 17.5)
        box(bm_iron, -15.5, -15.4, fy, fy + 0.07, -17.5, 17.5)
        box(bm_iron, 15.4, 15.5, fy, fy + 0.07, -17.5, 17.5)

    finish_bm_mesh("Substation_Galvanized_Gantries", bm_steel, mats["ne_corrugated_steel"], root, uv_scale=0.4)
    finish_bm_mesh("Substation_Transformers_Iron", bm_iron, mats["ne_dark_iron"], root, uv_scale=0.45)
    finish_bm_mesh("Substation_Concrete_House", bm_conc, mats["ne_bridge_concrete"], root, uv_scale=0.35)
    finish_bm_mesh("Substation_Gravel_Yard", bm_ballast, mats["ne_yard_ballast"], root, uv_scale=0.25)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1-6. Real BNSF Hastings Subdivision creek/valley bridges
    build_bridge(out_dir / "red-willow-creek-bridge.raw.glb", "Red_Willow_Creek_Bridge",
                 half_len=42.0, pier_zs=(-21.0, 0.0, 21.0), style="deck")
    build_bridge(out_dir / "coon-creek-indianola-bridge.raw.glb", "Coon_Creek_Indianola_Bridge",
                 half_len=39.0, pier_zs=(-18.0, 0.0, 18.0), style="through")
    build_bridge(out_dir / "medicine-creek-cambridge-bridge.raw.glb", "Medicine_Creek_Cambridge_Bridge",
                 half_len=41.0, pier_zs=(-22.0, 22.0), style="truss")
    build_bridge(out_dir / "muddy-creek-arapahoe-bridge.raw.glb", "Muddy_Creek_Arapahoe_Bridge",
                 half_len=42.0, pier_zs=(-21.0, 0.0, 21.0), style="deck")
    build_bridge(out_dir / "turkey-creek-oxford-bridge.raw.glb", "Turkey_Creek_Oxford_Bridge",
                 half_len=28.0, pier_zs=(-11.0, 11.0), style="through")
    build_bridge(out_dir / "sand-creek-kenesaw-bridge.raw.glb", "Sand_Creek_Kenesaw_Bridge",
                 half_len=32.0, pier_zs=(-13.0, 13.0), style="deck")

    # 7-13. Southern Nebraska / Republican River Valley landmarks & compounds
    build_concrete_grain_elevator(out_dir / "concrete-grain-elevator-complex.raw.glb")
    build_coop_silo_battery(out_dir / "coop-steel-silo-battery.raw.glb")
    build_nebraska_brick_main_st(out_dir / "nebraska-brick-main-st-block.raw.glb")
    build_bnsf_yard_shop_and_hoppers(out_dir / "bnsf-yard-shop-and-hoppers.raw.glb")
    build_plains_ranch_farmstead(out_dir / "plains-ranch-farmstead.raw.glb")
    build_plains_water_tower(out_dir / "plains-water-tower.raw.glb")
    build_plains_utility_substation(out_dir / "plains-utility-substation.raw.glb")


if __name__ == "__main__":
    main()
