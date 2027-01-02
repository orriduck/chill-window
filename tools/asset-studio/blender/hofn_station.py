#!/usr/bin/env python3
"""
Chill Window 2.0 — Höfn Coastal Glacier-Coast Halt Hero (Blender 5.3)

Compact sister design to `reykjavik_station_hero.glb`, sharing the same authentic
Icelandic Nordic material kit (volcanic basalt plinth, steep asymmetric charcoal
standing-seam roof, warm oiled Nordic cedar alcove & soffit, enclosed heated
triple-glazed waiting cube, Hornafjörður harbour-red corrugated-iron accent):
  - Canonical Track-Local Frame: +X = flatLeft, +Y = up, +Z = forward (bearing 165° SSE)
  - Track 1 clear envelope: X in [-1.62, +1.62], Y in [0.05, 5.80], Z in [-65, +65]
  - Track 2 clear envelope (even station, platformSide = -1): X in [-10.38, -7.14], Y in [0.05, 5.80]
  - Platform 1 (right/-X): X in [-7.08, -1.68] (5.40 m wide), Z in [-60, +60], top Y = 0.96 m
  - Plinth footing skirt plunge: Y = -2.40 m (strictly <= -2.0 m, zero floating on coastal embankment!)

Usage:
  blender -b -t 3 --factory-startup --python-exit-code 1 \
    -P tools/asset-studio/blender/hofn_station.py -- <out.glb> <tex_dir> [preview_dir]
"""

from __future__ import annotations

import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from iceland_station_common import (
    PLATFORM_TOP_Y,
    PLINTH_BOT_Y,
    UV_CLOCK,
    UV_DEPARTURE_BOARD,
    UV_HANG_SIGN,
    UV_MAIN_SIGN,
    UV_TIMETABLE,
    UV_TRACK_BADGE,
    MeshBucket,
    add_accessible_ramp_z,
    add_bollard_lamp,
    add_iceland_preview_context,
    add_nordic_bench,
    add_pole_lamp,
    add_radiant_heater,
    add_sign_board_x,
    add_sign_board_z,
    add_snow_drift_bank,
    add_socket,
    add_sorting_bin,
    add_wind_break_shelter,
    clear_scene,
    export_glb,
    make_glass_material,
    make_glow_material,
    make_pbr_material,
    make_sign_material,
    setup_iceland_cycles_scene,
    shoot_preview,
    srgb,
)

GROUND_Y = -1.10


def build_hofn_station(tex_dir: str) -> bpy.types.Object:
    _rng = random.Random(6426)
    root = bpy.data.objects.new("HofnStationHalt", None)
    bpy.context.collection.objects.link(root)

    # ── Shared Icelandic Nordic PBR Material Kit ──────────────────────────────
    m_basalt = make_pbr_material("BasaltStone", tex_dir, "basalt", normal_strength=0.95)
    m_roof = make_pbr_material("StandingSeamMetal", tex_dir, "standing_seam", normal_strength=0.90)
    m_cedar = make_pbr_material("NordicCedarTimber", tex_dir, "nordic_cedar", normal_strength=0.80)
    m_paving = make_pbr_material("PlatformBasaltPaving", tex_dir, "platform_paving", normal_strength=0.75)
    m_corrug = make_pbr_material("CorrugatedIcelandMetal", tex_dir, "corrugated_iron", normal_strength=1.05)
    m_steel = make_pbr_material("DarkNordicSteel", tex_dir, "dark_steel", normal_strength=0.55)
    m_glass = make_glass_material("TripleGlazing")
    m_glow = make_glow_material("HeatedInteriorGlow", strength=2.8)
    m_snow = make_pbr_material("SnowDrift", tex_dir, "snow_drift", normal_strength=0.85)
    m_sign = make_sign_material("HofnSignAtlas", os.path.join(tex_dir, "hofn_signs.png"))

    # 11 concise draw calls (<= 12 cap; furniture isolated at exact PLATFORM_TOP_Y = 0.96 m)
    basalt = MeshBucket("HofnBasaltPlinth", m_basalt, uv_tile_m=2.2)
    roof = MeshBucket("HofnStandingSeamRoof", m_roof, uv_tile_m=2.0)
    cedar = MeshBucket("HofnNordicCedar", m_cedar, uv_tile_m=1.6)
    paving = MeshBucket("HofnPlatformDeck", m_paving, uv_tile_m=2.4)
    corrug = MeshBucket("HofnCorrugatedAccents", m_corrug, uv_tile_m=1.2)
    steel = MeshBucket("HofnSteelStructure", m_steel, uv_tile_m=1.0)
    glass = MeshBucket("HofnTripleGlazing", m_glass, uv_tile_m=2.0, recalc_normals=False)
    glow = MeshBucket("HofnHeatedGlow", m_glow, uv_tile_m=1.0)
    snow = MeshBucket("HofnSnowDrifts", m_snow, uv_tile_m=2.0)
    furniture = MeshBucket("HofnPlatformFurniture", m_cedar, uv_tile_m=1.2)
    signs = MeshBucket("HofnSignsAndBoards", m_sign, uv_tile_m=1.0, recalc_normals=False)

    # ── Palette (Sister to Reykjavík with Hornafjörður Harbour Red accent) ────
    C_BASALT_DARK = srgb("#30343B")
    C_BASALT_MID = srgb("#3D424B")
    C_BASALT_CAP = srgb("#525862")
    C_ROOF_CHAR = srgb("#262B32")
    C_ROOF_TRIM = srgb("#1A1E24")
    C_CEDAR_WARM = srgb("#D49152")
    C_CEDAR_RICH = srgb("#BD793D")
    C_CEDAR_INT = srgb("#E0A568")
    C_PAVING_MAIN = srgb("#545961")
    C_PAVING_COPING = srgb("#757B84")
    C_TACTILE_YEL = srgb("#E8B91C")
    C_WHITE_LINE = srgb("#E4E6E8")
    C_HARBOUR_RED = srgb("#B43B31")     # Hornafjörður Harbour Red (#B9382D vernacular)
    C_STEEL_DARK = srgb("#1B2026")
    C_STEEL_MID = srgb("#2B313B")
    C_GLASS_COOL = srgb("#9DC5D4")
    C_INT_FLOOR = srgb("#C6BBAE")
    C_GLOW_AMBER = srgb("#FFC672")

    # ═════════════════════════════════════════════════════════════════════════
    # 1. PLATFORM 1 (-X RIGHT SIDE, 120 m LONG) & DEEP VOLCANIC BASALT PLINTH
    #    Clears BOTH Track 1 [-1.62, +1.62] AND Track 2 [-10.38, -7.14]!
    # ═════════════════════════════════════════════════════════════════════════
    PLAT_X0, PLAT_X1 = -7.08, -1.68
    PLAT_Z0, PLAT_Z1 = -60.0, 60.0

    # Deep volcanic basalt plinth plunging continuously to Y = -2.40 m (zero floating!)
    # Recessed notch in outer half X in [-7.08..-4.55], Z in [+14.5..+27.5] cleanly houses the accessible ramp!
    for (pz0, pz1) in ((PLAT_Z0, 14.5), (27.5, PLAT_Z1)):
        basalt.box(PLAT_X0, PLAT_X1 - 0.06, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.14, pz0, pz1, C_BASALT_DARK)
        basalt.box(PLAT_X0, PLAT_X1, PLATFORM_TOP_Y - 0.14, PLATFORM_TOP_Y - 0.02, pz0, pz1, C_BASALT_MID)
        paving.box(PLAT_X0 + 0.36, PLAT_X1 - 0.36, PLATFORM_TOP_Y - 0.02, PLATFORM_TOP_Y, pz0, pz1, C_PAVING_MAIN)
        paving.box(PLAT_X0, PLAT_X0 + 0.36, PLATFORM_TOP_Y - 0.02, PLATFORM_TOP_Y, pz0, pz1, C_PAVING_COPING)
    # Continuous Track-1 boarding apron across ramp zone (X in [-4.58..-1.68], Z in [+14.5..+27.5])
    basalt.box(-4.58, PLAT_X1 - 0.06, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.14, 14.5, 27.5, C_BASALT_DARK)
    basalt.box(-4.58, PLAT_X1, PLATFORM_TOP_Y - 0.14, PLATFORM_TOP_Y - 0.02, 14.5, 27.5, C_BASALT_MID)
    paving.box(-4.58, PLAT_X1 - 0.36, PLATFORM_TOP_Y - 0.02, PLATFORM_TOP_Y, 14.5, 27.5, C_PAVING_MAIN)
    # Lower ramp landing pad at Z in [25.5..27.5] (Y = 0.02 m) with deep basalt base
    basalt.box(PLAT_X0, -4.58, PLINTH_BOT_Y, 0.00, 25.5, 27.5, C_BASALT_DARK)
    paving.box(PLAT_X0, -4.58, 0.00, 0.03, 25.5, 27.5, C_PAVING_COPING)
    # Dressed coping along continuous Track 1 (+X edge)
    paving.box(PLAT_X1 - 0.36, PLAT_X1, PLATFORM_TOP_Y - 0.02, PLATFORM_TOP_Y, PLAT_Z0, PLAT_Z1, C_PAVING_COPING)
    # Crisp white safety line & continuous yellow tactile strip along Track 1 boarding edge
    paving.box(PLAT_X1 - 0.48, PLAT_X1 - 0.36, PLATFORM_TOP_Y - 0.005, PLATFORM_TOP_Y + 0.006, PLAT_Z0 + 0.5, PLAT_Z1 - 0.5, C_WHITE_LINE)
    paving.box(PLAT_X1 - 0.96, PLAT_X1 - 0.56, PLATFORM_TOP_Y - 0.004, PLATFORM_TOP_Y + 0.009, PLAT_Z0 + 0.5, PLAT_Z1 - 0.5, C_TACTILE_YEL)

    # Low protective basalt wind-curb along outer (-X) platform edge outside the pavilion & ramp bay
    for (pz0, pz1) in ((PLAT_Z0, -12.6), (27.5, PLAT_Z1)):
        basalt.box(PLAT_X0, PLAT_X0 + 0.36, PLINTH_BOT_Y, PLATFORM_TOP_Y + 0.46, pz0, pz1, C_BASALT_MID)
        basalt.box(PLAT_X0 - 0.02, PLAT_X0 + 0.40, PLATFORM_TOP_Y + 0.46, PLATFORM_TOP_Y + 0.54, pz0, pz1, C_BASALT_CAP)
        steel.box(PLAT_X0 + 0.14, PLAT_X0 + 0.20, PLATFORM_TOP_Y + 1.02, PLATFORM_TOP_Y + 1.07, pz0 + 0.3, pz1 - 0.3, C_STEEL_DARK)
        for rz in range(int(pz0) + 2, int(pz1), 4):
            steel.box(PLAT_X0 + 0.14, PLAT_X0 + 0.20, PLATFORM_TOP_Y + 0.54, PLATFORM_TOP_Y + 1.04, rz - 0.025, rz + 0.025, C_STEEL_DARK)

    # ═════════════════════════════════════════════════════════════════════════
    # 2. STEEP ASYMMETRIC CHARCOAL STANDING-SEAM ROOF & BASALT WIND-WALLS
    # ═════════════════════════════════════════════════════════════════════════
    # Roof spans Z in [-13.2, +13.2] (26.4 m long), X in [-6.84, -2.02] (outer roof normal stays >= -7.05 m!)
    # Strictly inside [-7.08, -1.68] -> ZERO intrusion into Track 1 [-1.62,+1.62] or Track 2 [-10.38,-7.14]!
    RX_WIND, RY_WIND = -6.84, 3.22   # Low steep windward eave shedding glacier katabatic winds
    RX_RIDGE, RY_RIDGE = -4.25, 6.28 # Sharp dramatic asymmetric knife-edge Nordic ridge
    RX_PLAT, RY_PLAT = -2.02, 4.38   # Cantilevered platform boarding eave
    RZ0, RZ1 = -13.2, 13.2

    def _hofn_roof_y(x: float) -> float:
        if x <= RX_RIDGE:
            return RY_WIND + (RY_RIDGE - RY_WIND) * (x - RX_WIND) / (RX_RIDGE - RX_WIND)
        return RY_RIDGE + (RY_PLAT - RY_RIDGE) * (x - RX_RIDGE) / (RX_PLAT - RX_RIDGE)

    # Steep windward standing-seam slope (with sculpted 3D standing-seam ribs!)
    roof.slope_slab_z(
        RX_WIND, RY_WIND, RX_RIDGE, RY_RIDGE, RZ0, RZ1,
        thickness=0.22, color_top=C_ROOF_CHAR, color_edge=C_ROOF_TRIM,
        seam_ribs=True, rib_spacing=1.20, rib_height=0.055, rib_width=0.042,
    )
    # Platform-side standing-seam slope
    roof.slope_slab_z(
        RX_RIDGE, RY_RIDGE, RX_PLAT, RY_PLAT, RZ0, RZ1,
        thickness=0.22, color_top=C_ROOF_CHAR, color_edge=C_ROOF_TRIM,
        seam_ribs=True, rib_spacing=1.20, rib_height=0.055, rib_width=0.042,
    )
    # Sharp ridge cap beam & angular gutter fascia lips
    roof.box(RX_RIDGE - 0.14, RX_RIDGE + 0.14, RY_RIDGE + 0.14, RY_RIDGE + 0.34, RZ0 - 0.04, RZ1 + 0.04, C_ROOF_TRIM, bottom=True)
    steel.box(RX_PLAT - 0.08, RX_PLAT + 0.06, RY_PLAT - 0.06, RY_PLAT + 0.24, RZ0, RZ1, C_STEEL_DARK, bottom=True)
    steel.box(RX_WIND - 0.04, RX_WIND + 0.08, RY_WIND - 0.08, RY_WIND + 0.20, RZ0, RZ1, C_STEEL_DARK, bottom=True)

    # Warm oiled Nordic cedar/larch slatted acoustic ceiling & soffit lining entire underside!
    cedar.soffit_plane_z(RX_WIND + 0.10, RY_WIND - 0.02, RX_RIDGE - 0.03, RY_RIDGE - 0.03, RZ0 + 0.06, RZ1 - 0.06, C_CEDAR_RICH, thickness=0.06)
    cedar.soffit_plane_z(RX_RIDGE + 0.03, RY_RIDGE - 0.03, RX_PLAT - 0.10, RY_PLAT - 0.02, RZ0 + 0.06, RZ1 - 0.06, C_CEDAR_WARM, thickness=0.06)

    # Exposed acoustic timber/steel portal rafters every 3.8 m
    for bz in (-12.0, -8.2, -4.4, -0.6, 3.2, 7.0, 10.8):
        cedar.beam((RX_WIND + 0.18, RY_WIND - 0.06, bz), (RX_RIDGE, RY_RIDGE - 0.12, bz), 0.12, 0.18, C_CEDAR_RICH)
        cedar.beam((RX_RIDGE, RY_RIDGE - 0.12, bz), (RX_PLAT - 0.18, RY_PLAT - 0.06, bz), 0.12, 0.18, C_CEDAR_RICH)

    # Heavy volcanic basalt rear wind-buttress wall anchoring the steep windward slope (X in [-6.88..-6.44])
    # Articulated with rhythmic basalt buttress pilasters + upper clerestory glow slits + harbour-red accent!
    basalt.box(-6.88, -6.44, PLINTH_BOT_Y, RY_WIND - 0.04, -12.5, 12.5, C_BASALT_DARK)
    for pz in (-12.2, -8.2, -4.2, -0.2, 3.8, 7.8, 11.8):
        basalt.box(-6.98, -6.84, PLINTH_BOT_Y, RY_WIND - 0.06, pz - 0.28, pz + 0.28, C_BASALT_MID)
    # Windward architectural Hornafjörður harbour-red corrugated-iron cladding inset panels + warm transom light strip
    corrug.box(-6.93, -6.85, PLATFORM_TOP_Y + 0.45, RY_WIND - 0.18, -11.6, -8.6, C_HARBOUR_RED)
    corrug.box(-6.93, -6.85, PLATFORM_TOP_Y + 0.45, RY_WIND - 0.18, 8.4, 11.4, C_HARBOUR_RED)
    # Narrow frost-proof horizontal clerestory strip along rear waiting-cube wall letting amber glow read from outside!
    for (wz0, wz1) in ((-3.6, -0.8), (0.4, 3.2), (4.4, 7.2)):
        steel.box(-6.93, -6.84, 2.38, 2.94, wz0, wz1, C_STEEL_DARK)
        glow.box(-6.94, -6.89, 2.44, 2.88, wz0 + 0.06, wz1 - 0.06, C_GLOW_AMBER)

    # Sculpted basalt end piers cleanly sloped BELOW _hofn_roof_y(x) so ZERO basalt pokes through the roof!
    for (z_a, z_b, x_in) in ((-12.6, -11.4, -4.10), (11.4, 12.6, -5.60)):
        y_w = _hofn_roof_y(-6.84) - 0.10
        y_r = _hofn_roof_y(x_in) - 0.12
        r_a = [(-6.84, PLINTH_BOT_Y, z_a), (x_in, PLINTH_BOT_Y, z_a), (x_in, min(y_r, 4.10), z_a), (-6.84, y_w, z_a)]
        r_b = [(-6.84, PLINTH_BOT_Y, z_b), (x_in, PLINTH_BOT_Y, z_b), (x_in, min(y_r, 4.10), z_b), (-6.84, y_w, z_b)]
        basalt.prism_quad(r_a, r_b, C_BASALT_MID, cap_a=True, cap_b=True)

    # North gable infill in Hornafjörður Harbour-Red Icelandic corrugated iron (cleanly under roof!)
    corrug.face([(-6.80, 3.22, -12.55), (-4.25, 6.18, -12.55), (-4.15, 3.22, -12.55)], C_HARBOUR_RED)
    corrug.face([(-4.25, 6.18, -12.55), (-2.15, 4.35, -12.55), (-4.15, 4.35, -12.55)], C_HARBOUR_RED)
    # South gable subtle upper corrugated red accent above heated glass cube (clean horizontal base at 3.22 m!)
    corrug.face([(-6.80, 3.22, 12.55), (-4.25, 3.22, 12.55), (-4.25, 6.18, 12.55)], C_HARBOUR_RED)

    # Steel portal columns supporting platform overhang cleanly at X = -3.45 m
    for cz in (-11.6, -5.2, 8.2, 11.8):
        steel.box(-3.55, -3.38, PLATFORM_TOP_Y, _hofn_roof_y(-3.46) - 0.08, cz - 0.085, cz + 0.085, C_STEEL_DARK)

    # ═════════════════════════════════════════════════════════════════════════
    # 3. WARM NORDIC WOOD ALCOVE (Z in [-11.4, -5.2]) & CORRUGATED SERVICE BAY
    # ═════════════════════════════════════════════════════════════════════════
    # Deep sheltered oiled-cedar timber alcove on the north side of the waiting cube
    cedar.box(-6.50, -6.28, PLATFORM_TOP_Y, 3.80, -11.4, -5.2, C_CEDAR_WARM)
    cedar.box(-6.50, -4.12, PLATFORM_TOP_Y, 4.10, -11.42, -11.24, C_CEDAR_RICH)
    # Hornafjörður Harbour Red corrugated-iron service/utility cabinet inset on north wind-wall
    corrug.box(-6.52, -5.85, PLATFORM_TOP_Y, 3.25, -11.20, -9.20, C_HARBOUR_RED)
    steel.box(-5.86, -5.82, PLATFORM_TOP_Y + 0.05, PLATFORM_TOP_Y + 2.15, -10.75, -9.65, C_STEEL_DARK)
    # Sheltered timber bench + warm overhead radiant heater bar inside the cedar alcove
    add_nordic_bench(furniture, steel, -5.65, PLATFORM_TOP_Y, -7.2, length_z=2.8, back_side_x=-1)
    add_radiant_heater(steel, glow, -4.85, 3.72, -9.0, -5.6)

    # ═════════════════════════════════════════════════════════════════════════
    # 4. ENCLOSED HEATED TRIPLE-GLAZED WAITING CUBE (Z in [-5.0, +8.0])
    # ═════════════════════════════════════════════════════════════════════════
    CUBE_X0, CUBE_X1 = -6.48, -3.48
    CUBE_Z0, CUBE_Z1 = -5.0, 8.0
    CUBE_TOP = 3.92

    # Warm honed stone interior floor + oiled Nordic cedar slat rear wall & ceiling
    paving.box(CUBE_X0 + 0.04, CUBE_X1 - 0.04, PLATFORM_TOP_Y - 0.02, PLATFORM_TOP_Y + 0.008, CUBE_Z0 + 0.04, CUBE_Z1 - 0.04, C_INT_FLOOR)
    cedar.box(CUBE_X0, CUBE_X0 + 0.14, PLATFORM_TOP_Y, CUBE_TOP, CUBE_Z0, CUBE_Z1, C_CEDAR_INT)
    cedar.box(CUBE_X0 + 0.05, CUBE_X1 - 0.05, CUBE_TOP - 0.10, CUBE_TOP, CUBE_Z0 + 0.05, CUBE_Z1 - 0.05, C_CEDAR_WARM, bottom=True)
    # Dark-steel perimeter cube roof fascia cap
    steel.box(CUBE_X0 - 0.04, CUBE_X1 + 0.04, CUBE_TOP, CUBE_TOP + 0.12, CUBE_Z0 - 0.04, CUBE_Z1 + 0.04, C_STEEL_DARK, bottom=True)

    # Low basalt protective plinth base along glazed cube walls
    for (kz0, kz1) in ((CUBE_Z0, 0.2), (2.4, CUBE_Z1)):
        basalt.box(CUBE_X1 - 0.26, CUBE_X1 + 0.04, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.36, kz0, kz1, C_BASALT_MID)
    basalt.box(CUBE_X0 + 0.10, CUBE_X1, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.36, CUBE_Z0 - 0.04, CUBE_Z0 + 0.20, C_BASALT_MID)
    basalt.box(CUBE_X0 + 0.10, CUBE_X1, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.36, CUBE_Z1 - 0.20, CUBE_Z1 + 0.04, C_BASALT_MID)

    # Platform-facing Triple-Glazed Curtain Wall (X = -3.48) with mullions & sliding glass door (Z in [0.2..2.4])
    mull_zs = [-5.0, -2.6, 0.2, 2.4, 5.2, 8.0]
    for i, mz in enumerate(mull_zs):
        steel.box(CUBE_X1 - 0.055, CUBE_X1 + 0.055, PLATFORM_TOP_Y, CUBE_TOP, mz - 0.05, mz + 0.05, C_STEEL_DARK)
        if i < len(mull_zs) - 1:
            nz = mull_zs[i + 1]
            is_door = (mz >= 0.1 and nz <= 2.5)
            steel.box(CUBE_X1 - 0.05, CUBE_X1 + 0.05, 3.22, 3.32, mz, nz, C_STEEL_DARK)
            y_lo = PLATFORM_TOP_Y + 0.04 if is_door else PLATFORM_TOP_Y + 0.36
            glass.quad((CUBE_X1, y_lo, nz - 0.05), (CUBE_X1, y_lo, mz + 0.05),
                       (CUBE_X1, CUBE_TOP - 0.06, mz + 0.05), (CUBE_X1, CUBE_TOP - 0.06, nz - 0.05), C_GLASS_COOL)

    # Sliding glass door frame + stainless push bar at Z = 1.3 m
    steel.box(CUBE_X1 + 0.04, CUBE_X1 + 0.09, PLATFORM_TOP_Y + 0.02, 3.22, 0.25, 0.31, C_STEEL_MID)
    steel.box(CUBE_X1 + 0.04, CUBE_X1 + 0.09, PLATFORM_TOP_Y + 0.02, 3.22, 2.29, 2.35, C_STEEL_MID)
    steel.box(CUBE_X1 + 0.10, CUBE_X1 + 0.14, PLATFORM_TOP_Y + 1.02, PLATFORM_TOP_Y + 1.07, 0.72, 1.88, srgb("#B5BCC4"))
    # Warm glowing door header light strip
    glow.box(CUBE_X1 - 0.06, CUBE_X1 + 0.06, 3.16, 3.21, 0.32, 2.28, C_GLOW_AMBER, bottom=True)

    # North & South end glass walls of heated cube
    for ez, f_sign in ((CUBE_Z0, -1), (CUBE_Z1, +1)):
        steel.box(-5.05, -4.95, PLATFORM_TOP_Y, CUBE_TOP, ez - 0.05, ez + 0.05, C_STEEL_DARK)
        steel.box(CUBE_X0 + 0.12, CUBE_X1, 3.22, 3.32, ez - 0.05, ez + 0.05, C_STEEL_DARK)
        if f_sign > 0:
            glass.quad((CUBE_X0 + 0.16, PLATFORM_TOP_Y + 0.36, ez), (CUBE_X1 - 0.06, PLATFORM_TOP_Y + 0.36, ez),
                       (CUBE_X1 - 0.06, CUBE_TOP - 0.06, ez), (CUBE_X0 + 0.16, CUBE_TOP - 0.06, ez), C_GLASS_COOL)
        else:
            glass.quad((CUBE_X1 - 0.06, PLATFORM_TOP_Y + 0.36, ez), (CUBE_X0 + 0.16, PLATFORM_TOP_Y + 0.36, ez),
                       (CUBE_X0 + 0.16, CUBE_TOP - 0.06, ez), (CUBE_X1 - 0.06, CUBE_TOP - 0.06, ez), C_GLASS_COOL)

    # Heated Cube Interior Furnishings (vivid amber glow, cedar benches, LED ceiling strips, radiant heater, bin!)
    add_nordic_bench(cedar, steel, -5.82, PLATFORM_TOP_Y, -2.2, length_z=3.4, back_side_x=-1)
    add_nordic_bench(cedar, steel, -5.82, PLATFORM_TOP_Y, 4.9, length_z=3.2, back_side_x=-1)
    add_sorting_bin(steel, cedar, -5.85, PLATFORM_TOP_Y, 7.2)
    # Warm 2700K interior linear ceiling LED strips + radiant heater bar
    glow.box(-5.35, -5.22, CUBE_TOP - 0.14, CUBE_TOP - 0.09, CUBE_Z0 + 0.6, CUBE_Z1 - 0.6, C_GLOW_AMBER, bottom=True)
    glow.box(-4.25, -4.12, CUBE_TOP - 0.14, CUBE_TOP - 0.09, CUBE_Z0 + 0.6, CUBE_Z1 - 0.6, C_GLOW_AMBER, bottom=True)
    add_radiant_heater(steel, glow, -4.75, CUBE_TOP - 0.42, -3.5, 6.2)
    # Platform overhanging soffit continuous warm light strip
    glow.box(-2.95, -2.84, 4.86, 4.92, -12.4, 12.4, C_GLOW_AMBER, bottom=True)

    # ═════════════════════════════════════════════════════════════════════════
    # 5. CRISP MINIMAL HÖFN ENAMEL SIGNAGE, DEPARTURE BOARD & CLOCK
    # ═════════════════════════════════════════════════════════════════════════
    # A. Primary Platform Fascia Minimal Enamel Sign (X = -1.96 m, proud of eave fascia facing Track 1!)
    add_sign_board_x(signs, steel, x_face=-1.94, yc=4.74, zc=1.2, width_z=4.2, height_y=0.72, facing_sign=+1, rect=UV_MAIN_SIGN)
    # B. Double-Sided Suspended Alcove Canopy Sign (Z = -8.2 m, mid-bay, zero column clipping!)
    add_sign_board_z(signs, steel, xc=-3.55, yc=3.48, z_face=-8.16, width_x=2.0, height_y=0.62, facing_sign=+1, rect=UV_HANG_SIGN, double_sided=True)
    for rx in (-4.25, -2.85):
        steel.cylinder_y(rx, -8.2, 3.80, _hofn_roof_y(rx) - 0.06, 0.015, 0.015, 6, C_STEEL_DARK)
    # C. Heated Waiting Cube Glowing Amber Departure Board (mounted on interior cedar back wall facing glass!)
    add_sign_board_x(signs, steel, x_face=-6.28, yc=2.72, zc=1.3, width_z=2.60, height_y=0.84, facing_sign=+1, rect=UV_DEPARTURE_BOARD)
    # D. Timetable & Glacier-Coast Wayfinding Poster (inside alcove + south platform kiosk)
    add_sign_board_x(signs, steel, x_face=-6.22, yc=2.30, zc=-7.2, width_z=1.30, height_y=0.92, facing_sign=+1, rect=UV_TIMETABLE, depth=0.05)
    # E. Minimal Nordic Station Clock suspended cleanly at Z = 9.8 m, X = -3.55 m
    add_sign_board_z(signs, steel, xc=-3.55, yc=3.62, z_face=9.84, width_x=0.70, height_y=0.70, facing_sign=+1, rect=UV_CLOCK, double_sided=True)
    steel.cylinder_y(-3.55, 9.8, 3.98, _hofn_roof_y(-3.55) - 0.06, 0.020, 0.020, 6, C_STEEL_DARK)
    # F. Freestanding HÖFN Running-In Board & BRAUT 1 Badge on Open Platform
    for rz in (-34.0, 36.0):
        steel.cylinder_y(-6.15, rz - 1.35, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 2.40, 0.05, 0.05, 8, C_STEEL_DARK)
        steel.cylinder_y(-6.15, rz + 1.35, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 2.40, 0.05, 0.05, 8, C_STEEL_DARK)
        add_sign_board_x(signs, steel, x_face=-6.08, yc=PLATFORM_TOP_Y + 1.98, zc=rz, width_z=2.90, height_y=0.60, facing_sign=+1, rect=UV_MAIN_SIGN, double_sided=True)
    steel.box(-6.22, -6.10, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 2.30, 10.6 - 0.05, 10.6 + 0.05, C_STEEL_DARK)
    add_sign_board_x(signs, steel, x_face=-6.06, yc=PLATFORM_TOP_Y + 1.88, zc=10.6, width_z=0.84, height_y=0.58, facing_sign=+1, rect=UV_TRACK_BADGE)

    # ═════════════════════════════════════════════════════════════════════════
    # 6. ACCESSIBLE RAMP WITH HANDRAILS, PLATFORM AMENITIES, LAMPS & SNOW DRIFTS
    # ═════════════════════════════════════════════════════════════════════════
    # Accessible 1:12 concrete/basalt ramp cleanly recessed in south pavilion bay (Z in [+14.5..+25.5], inside [-7.04, -4.60]!)
    add_accessible_ramp_z(
        paving, basalt, steel,
        x0=-6.96, x1=-4.68,
        z_top=14.5, y_top=PLATFORM_TOP_Y,
        z_bot=25.5, y_bot=0.02,
        plinth_bot_y=PLINTH_BOT_Y,
    )
    # Platform-level sorting bins & open-air wind-break glass screen (in `furniture` bucket at exact Y=0.96 m!)
    add_sorting_bin(steel, furniture, -6.18, PLATFORM_TOP_Y, 9.6)
    add_sorting_bin(steel, furniture, -6.18, PLATFORM_TOP_Y, -14.2)
    add_wind_break_shelter(steel, glass, furniture, glow, x0=-6.75, x1=-5.05, base_y=PLATFORM_TOP_Y, zc=-24.5, length_z=4.6, open_side_x=+1)

    # Sleek Nordic dark-steel coastal pole lamps & glowing architectural bollards
    for lz in (-52.0, -38.0, -18.0, 29.0, 44.0, 56.0):
        add_pole_lamp(steel, glow, -6.32, PLATFORM_TOP_Y, lz, height=4.40, arm_dir_x=+1)
    for lz in (13.6, 19.5, 25.8):
        add_bollard_lamp(steel, glow, -4.35, PLATFORM_TOP_Y, lz, height=0.88)

    # Low sculpted wind-blown snow drifts tucked along windward (-X) eaves & basalt buttress corners
    add_snow_drift_bank(snow, x0=-6.95, x1=-5.65, base_y=PLATFORM_TOP_Y, peak_h=0.38, z0=-17.5, z1=-12.7, crest_bias_x=0.25)
    add_snow_drift_bank(snow, x0=-6.95, x1=-5.85, base_y=PLATFORM_TOP_Y, peak_h=0.34, z0=28.0, z1=35.0, crest_bias_x=0.22)
    add_snow_drift_bank(snow, x0=-6.95, x1=-5.85, base_y=PLATFORM_TOP_Y, peak_h=0.34, z0=-48.0, z1=-39.0, crest_bias_x=0.22)

    # Finalize all 11 draw calls
    for bucket in (basalt, roof, cedar, paving, corrug, steel, glass, glow, snow, furniture, signs):
        bucket.finalize(root)

    # ── Required Chill Window Sockets (strict <= 2 canopy light pool cap) ────
    add_socket(root, "socket_sign_0", -1.94, 4.74, 1.2)
    add_socket(root, "socket_sign_1", -3.55, 3.48, -8.2)
    add_socket(root, "socket_clock_0", -3.55, 3.62, 9.8)
    add_socket(root, "socket_canopy_light_0", -2.90, 4.75, -5.5)
    add_socket(root, "socket_canopy_light_1", -2.90, 4.75, 6.5)
    for i, tz in enumerate((-10.0, -3.0, 4.5, 11.5)):
        add_socket(root, f"socket_traveler_{i}", -2.75, PLATFORM_TOP_Y, tz)
    # Integration helper socket for Hafnarvegur access ramp landing
    add_socket(root, "socket_ramp_landing", -5.82, 0.02, 26.5)

    return root


def render_hofn_previews(preview_dir: str):
    os.makedirs(preview_dir, exist_ok=True)
    add_iceland_preview_context(
        ground_y=GROUND_Y,
        track2_x=-8.76,
        z_span=(-60.0, 60.0),
        ground_hex="#282B30",
        moss_hex="#4D5C38",
        interior_lights=[
            (-4.9, 3.4, 1.5, 2800.0),
            (-4.9, 3.4, -2.5, 2200.0),
            (-4.9, 3.4, 5.5, 2200.0),
            (-4.6, 3.6, -7.8, 1200.0),
        ],
    )
    scene, cam_obj, cam_data = setup_iceland_cycles_scene(sun_elevation_deg=14.0, sun_rotation_deg=232.0, exposure=-1.65)

    # 01: Dramatic 3/4 exterior from trackside showing steep asymmetric standing-seam roof, basalt plinth & HÖFN sign
    shoot_preview(scene, cam_obj, cam_data, os.path.join(preview_dir, "hofn_01_exterior_3q.jpg"),
                  eye=(12.5, 6.2, 23.5), target=(-4.5, 2.8, 0.0), lens=30.0)
    # 02: Platform close-up looking cleanly past columns into warm glowing heated glass cube, departure board, timber alcove & benches
    shoot_preview(scene, cam_obj, cam_data, os.path.join(preview_dir, "hofn_02_platform_heated_hall.jpg"),
                  eye=(-2.45, 2.32, 10.6), target=(-5.2, 2.28, -0.8), lens=26.0)
    # 03: Windward gable, articulated basalt buttresses, harbour-red corrugated accents, amber clerestory & snow drift
    shoot_preview(scene, cam_obj, cam_data, os.path.join(preview_dir, "hofn_03_gable_detail.jpg"),
                  eye=(-18.5, 4.8, -22.0), target=(-4.8, 2.9, -2.5), lens=32.0)
    # 04: Orthographic top-down footprint (rotated horizontally showing 120 m island platform cleanly between Track 1 & 2)
    shoot_preview(scene, cam_obj, cam_data, os.path.join(preview_dir, "hofn_04_topdown_footprint.jpg"),
                  eye=(-4.4, 90.0, 0.0), target=(-4.4, 0.0, 0.0), ortho_scale=130.0, roll_90=True)


def main():
    argv = sys.argv
    args = argv[argv.index("--") + 1:] if "--" in argv else []
    if len(args) < 2:
        raise SystemExit("Usage: hofn_station.py -- <out.glb> <tex_dir> [preview_dir]")
    out_glb, tex_dir = args[0], args[1]
    preview_dir = args[2] if len(args) >= 3 else None

    clear_scene()
    build_hofn_station(tex_dir)
    export_glb(out_glb)

    if preview_dir:
        render_hofn_previews(preview_dir)


if __name__ == "__main__":
    main()
