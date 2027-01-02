#!/usr/bin/env python3
"""
Chill Window 2.0 — Reykjavík Nordic Modern Coastal Terminal Hero (Blender 5.3)

Unmistakably Icelandic Nordic modern heated railway terminal (inspired by modern
Icelandic basalt/timber/standing-seam architecture & corrugated-iron vernacular):
  - Canonical Track-Local Frame: +X = flatLeft, +Y = up, +Z = forward (bearing 100° E)
  - Track 1 clear envelope: X in [-1.62, +1.62], Y in [0.05, 5.80], Z in [-110, +110]
  - Track 2 clear envelope: X in [-5.82, -2.58], Y in [0.05, 5.80], Z in [-110, +110]
  - Platform 1 (left/+X): X in [+1.68, +7.60], Z in [-100, +100], top Y = 0.96 m
  - Ground datum (Klambratún/Miklabraut pad): Y = -1.30 m (rail 22.0 m vs pad 20.7 m MSL)
  - Basalt plinth footing skirt plunge: Y = -2.40 m (strictly <= -2.0 m, zero floating!)

Usage:
  blender -b -t 3 --factory-startup --python-exit-code 1 \
    -P tools/asset-studio/blender/reykjavik_station.py -- <out.glb> <tex_dir> [preview_dir]
"""

from __future__ import annotations

import math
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

GROUND_Y = -1.30


def build_reykjavik_station(tex_dir: str) -> bpy.types.Object:
    rng = random.Random(6413)
    root = bpy.data.objects.new("ReykjavikStation", None)
    bpy.context.collection.objects.link(root)

    # ── True PBR Materials (embedded WebP Albedo + MR + Normal in optimizer) ──
    m_basalt = make_pbr_material("BasaltStone", tex_dir, "basalt", normal_strength=0.95)
    m_roof = make_pbr_material("StandingSeamMetal", tex_dir, "standing_seam", normal_strength=0.90)
    m_cedar = make_pbr_material("NordicCedarTimber", tex_dir, "nordic_cedar", normal_strength=0.80)
    m_paving = make_pbr_material("PlatformBasaltPaving", tex_dir, "platform_paving", normal_strength=0.75)
    m_corrug = make_pbr_material("CorrugatedIcelandMetal", tex_dir, "corrugated_iron", normal_strength=1.05)
    m_steel = make_pbr_material("DarkNordicSteel", tex_dir, "dark_steel", normal_strength=0.55)
    m_glass = make_glass_material("TripleGlazing")
    m_glow = make_glow_material("HeatedInteriorGlow", strength=2.8)
    m_snow = make_pbr_material("SnowDrift", tex_dir, "snow_drift", normal_strength=0.85)
    m_sign = make_sign_material("ReykjavikSignAtlas", os.path.join(tex_dir, "reykjavik_signs.png"))

    # 11 concise draw calls (<= 12 cap; furniture isolated at exact PLATFORM_TOP_Y = 0.96 m)
    basalt = MeshBucket("ReykjavikBasaltHeadhouse", m_basalt, uv_tile_m=2.2)
    roof = MeshBucket("ReykjavikStandingSeamRoof", m_roof, uv_tile_m=2.0)
    cedar = MeshBucket("ReykjavikNordicCedar", m_cedar, uv_tile_m=1.6)
    paving = MeshBucket("ReykjavikPlatformDeck", m_paving, uv_tile_m=2.4)
    corrug = MeshBucket("ReykjavikCorrugatedAccents", m_corrug, uv_tile_m=1.2)
    steel = MeshBucket("ReykjavikSteelStructure", m_steel, uv_tile_m=1.0)
    glass = MeshBucket("ReykjavikTripleGlazing", m_glass, uv_tile_m=2.0, recalc_normals=False)
    glow = MeshBucket("ReykjavikHeatedGlow", m_glow, uv_tile_m=1.0)
    snow = MeshBucket("ReykjavikSnowDrifts", m_snow, uv_tile_m=2.0)
    furniture = MeshBucket("ReykjavikPlatformFurniture", m_cedar, uv_tile_m=1.2)
    signs = MeshBucket("ReykjavikSignsAndBoards", m_sign, uv_tile_m=1.0, recalc_normals=False)

    # ── Icelandic Nordic Architectural Palette ────────────────────────────────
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
    C_PAVING_TERRACE = srgb("#5E636B")
    C_TACTILE_YEL = srgb("#E8B91C")
    C_WHITE_LINE = srgb("#E4E6E8")
    C_FAXAFLOI_BLUE = srgb("#285E9E")   # Iconic Reykjavík corrugated-iron vernacular accent
    C_CORRUG_SLATE = srgb("#3A4452")
    C_STEEL_DARK = srgb("#1B2026")
    C_STEEL_MID = srgb("#2B313B")
    C_GLASS_COOL = srgb("#9DC5D4")
    C_INT_WALL_WARM = srgb("#E6D2B8")   # Warm Nordic birch-plaster interior visible through glass
    C_INT_FLOOR = srgb("#C8BAA8")
    C_GLOW_AMBER = srgb("#FFC672")
    C_GLOW_HEATER = srgb("#FF9B42")

    # ═════════════════════════════════════════════════════════════════════════
    # 1. PLATFORM 1 (+X LEFT SIDE, 200 m LONG) & DEEP BASALT FOOTING PLINTH
    # ═════════════════════════════════════════════════════════════════════════
    PLAT_X0, PLAT_X1 = 1.68, 7.60
    PLAT_Z0, PLAT_Z1 = -100.0, 100.0

    # Deep volcanic basalt retaining plinth plunging continuously to Y = -2.40 m
    basalt.box(PLAT_X0 + 0.06, PLAT_X1, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.14, PLAT_Z0, PLAT_Z1, C_BASALT_DARK)
    # Recessed basalt track-edge overhang kickplate (standard clearance behind coping)
    basalt.box(PLAT_X0, PLAT_X1, PLATFORM_TOP_Y - 0.14, PLATFORM_TOP_Y - 0.02, PLAT_Z0, PLAT_Z1, C_BASALT_MID)
    # Platform surface wearing deck at exact PLATFORM_TOP_Y = 0.96 m
    paving.box(PLAT_X0 + 0.36, PLAT_X1, PLATFORM_TOP_Y - 0.02, PLATFORM_TOP_Y, PLAT_Z0, PLAT_Z1, C_PAVING_MAIN)
    # Dressed lighter basalt coping stone along Track 1 edge
    paving.box(PLAT_X0, PLAT_X0 + 0.36, PLATFORM_TOP_Y - 0.02, PLATFORM_TOP_Y, PLAT_Z0, PLAT_Z1, C_PAVING_COPING)
    # Crisp white edge safety strip
    paving.box(PLAT_X0 + 0.36, PLAT_X0 + 0.48, PLATFORM_TOP_Y - 0.005, PLATFORM_TOP_Y + 0.006, PLAT_Z0 + 0.5, PLAT_Z1 - 0.5, C_WHITE_LINE)
    # Continuous yellow tactile guidance strip (0.40 m wide, clear of coping)
    paving.box(PLAT_X0 + 0.56, PLAT_X0 + 0.96, PLATFORM_TOP_Y - 0.004, PLATFORM_TOP_Y + 0.009, PLAT_Z0 + 0.5, PLAT_Z1 - 0.5, C_TACTILE_YEL)

    # Low sculpted basalt wind-parapet along outer platform edges outside main hall (Z < -26 and Z > +26)
    for (pz0, pz1) in ((PLAT_Z0, -25.5), (25.5, PLAT_Z1)):
        basalt.box(PLAT_X1 - 0.38, PLAT_X1 + 0.08, PLINTH_BOT_Y, PLATFORM_TOP_Y + 0.52, pz0, pz1, C_BASALT_MID)
        basalt.box(PLAT_X1 - 0.42, PLAT_X1 + 0.12, PLATFORM_TOP_Y + 0.52, PLATFORM_TOP_Y + 0.62, pz0, pz1, C_BASALT_CAP)
        # Sleek dark-steel wind guardrail atop parapet
        steel.box(PLAT_X1 - 0.18, PLAT_X1 - 0.12, PLATFORM_TOP_Y + 1.06, PLATFORM_TOP_Y + 1.11, pz0 + 0.4, pz1 - 0.4, C_STEEL_DARK)
        for rz in range(int(pz0) + 2, int(pz1), 4):
            steel.box(PLAT_X1 - 0.18, PLAT_X1 - 0.12, PLATFORM_TOP_Y + 0.60, PLATFORM_TOP_Y + 1.08, rz - 0.025, rz + 0.025, C_STEEL_DARK)

    # Platform end safety transition slopes (Z = -100..-96 and +96..+100)
    basalt.box(PLAT_X0 + 0.1, PLAT_X1, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.14, PLAT_Z0 - 2.0, PLAT_Z0, C_BASALT_DARK)
    basalt.box(PLAT_X0 + 0.1, PLAT_X1, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.14, PLAT_Z1, PLAT_Z1 + 2.0, C_BASALT_DARK)

    # ═════════════════════════════════════════════════════════════════════════
    # 2. HEAVY VOLCANIC BASALT HEADHOUSE PLINTH, BUTTRESS WALLS & FORECOURT
    # ═════════════════════════════════════════════════════════════════════════
    HALL_X0, HALL_X1 = 7.60, 18.80
    HALL_Z0, HALL_Z1 = -24.5, 24.5

    # Continuous deep volcanic basalt foundation raft under entire hall + forecourt terrace (down to -2.40 m!)
    basalt.box(HALL_X0, HALL_X1 + 0.40, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.02, HALL_Z0 - 1.0, HALL_Z1 + 1.0, C_BASALT_DARK)
    # City-side elevated basalt forecourt terrace (X in [18.8..22.4], Z in [-22..+22])
    basalt.box(HALL_X1, 22.40, PLINTH_BOT_Y, PLATFORM_TOP_Y - 0.04, -22.5, 22.5, C_BASALT_DARK)
    paving.box(HALL_X1, 22.40, PLATFORM_TOP_Y - 0.04, PLATFORM_TOP_Y, -22.5, 22.5, C_PAVING_TERRACE)

    # Grand basalt entrance steps descending from forecourt terrace (Y=0.96) toward city datum (Y=-1.30)
    n_steps = 11
    step_dx = 0.42
    step_dy = (PLATFORM_TOP_Y - GROUND_Y) / n_steps
    for i in range(n_steps):
        sx0 = 22.40 + i * step_dx
        sx1 = sx0 + step_dx + 0.02
        sy1 = PLATFORM_TOP_Y - i * step_dy
        basalt.box(sx0, sx1, PLINTH_BOT_Y, sy1 - 0.03, -6.2, 6.2, C_BASALT_MID)
        paving.box(sx0, sx1, sy1 - 0.03, sy1, -6.2, 6.2, C_PAVING_COPING)
    # Basalt cheek walls flanking the grand entrance steps
    for (cz0, cz1) in ((-6.8, -6.2), (6.2, 6.8)):
        basalt.box(22.35, 22.40 + n_steps * step_dx + 0.25, PLINTH_BOT_Y, PLATFORM_TOP_Y + 0.42, cz0, cz1, C_BASALT_MID)
        basalt.box(22.30, 22.40 + n_steps * step_dx + 0.30, PLATFORM_TOP_Y + 0.42, PLATFORM_TOP_Y + 0.50, cz0 - 0.04, cz1 + 0.04, C_BASALT_CAP)
    # Center & side stainless/dark-steel handrails down the forecourt stairs
    for hz in (-6.0, 0.0, 6.0):
        steel.beam((22.45, PLATFORM_TOP_Y + 0.92, hz), (22.40 + n_steps * step_dx, GROUND_Y + 0.92, hz), 0.042, 0.042, C_STEEL_DARK)
        for st_i in (0, 5, 10):
            px = 22.45 + st_i * step_dx
            py = PLATFORM_TOP_Y - st_i * step_dy
            steel.cylinder_y(px, hz, py, py + 0.92, 0.024, 0.024, 6, C_STEEL_DARK)

    # Accessible 1:12 concrete/basalt ramp descending cleanly from south forecourt terrace (Z=+6.8..+24.0)
    add_accessible_ramp_z(
        paving, basalt, steel,
        x0=22.40, x1=24.60,
        z_top=6.8, y_top=PLATFORM_TOP_Y,
        z_bot=24.0, y_bot=GROUND_Y + 0.15,
        plinth_bot_y=PLINTH_BOT_Y,
    )
    # Bottom accessible landing pad at ground grade
    basalt.box(22.35, 25.40, PLINTH_BOT_Y, GROUND_Y + 0.13, 24.0, 26.8, C_BASALT_DARK)
    paving.box(22.35, 25.40, GROUND_Y + 0.13, GROUND_Y + 0.16, 24.0, 26.8, C_PAVING_TERRACE)

    def _wing_roof_y(x: float) -> float:
        x_pe, y_pe, x_rg, y_rg, x_ce, y_ce = 2.25, 4.68, 11.60, 7.88, 20.10, 4.05
        if x <= x_rg:
            return y_pe + (y_rg - y_pe) * (x - x_pe) / (x_rg - x_pe)
        return y_rg + (y_ce - y_rg) * (x - x_rg) / (x_ce - x_rg)

    # Sculpted heavy volcanic basalt end buttress walls (north Z=-24.5..-19.6 & south Z=+19.6..+24.5)
    # Profiled cleanly below the sloped wing roof so ZERO masonry ever pierces the standing-seam roof!
    for sign_z in (-1, 1):
        za = sign_z * 19.6
        zb = sign_z * 24.6
        z_min, z_max = min(za, zb), max(za, zb)
        bx0, bx1 = HALL_X0 + 0.20, HALL_X1 + 0.35
        x_rg = 11.60
        # Sloped basalt monolith following roof soffit tightly (top <= _wing_roof_y(x) - 0.14)
        y_b0 = _wing_roof_y(bx0) - 0.18
        y_bg = _wing_roof_y(x_rg) - 0.22
        y_b1 = _wing_roof_y(bx1) - 0.18
        ring_a = [(bx0, PLINTH_BOT_Y, z_min), (bx1, PLINTH_BOT_Y, z_min), (bx1, y_b1, z_min), (x_rg, min(y_bg, 6.20), z_min), (bx0, min(y_b0, 6.10), z_min)]
        ring_b = [(bx0, PLINTH_BOT_Y, z_max), (bx1, PLINTH_BOT_Y, z_max), (bx1, y_b1, z_max), (x_rg, min(y_bg, 6.20), z_max), (bx0, min(y_b0, 6.10), z_max)]
        basalt.prism_quad(ring_a, ring_b, C_BASALT_DARK, cap_a=True, cap_b=True)

        # Stepped columnar basalt pilaster ribs on the outer gable face (clamped safely below roof slope!)
        for k in range(5):
            px = HALL_X0 + 0.8 + k * 2.2
            roof_cap = min(_wing_roof_y(px), _wing_roof_y(px + 0.72)) - 0.28
            step_h = min(roof_cap, 4.45 + (k % 3) * 0.55)
            z_out = z_max + 0.28 if sign_z > 0 else z_min - 0.28
            z_in = z_max if sign_z > 0 else z_min
            basalt.box(px, px + 0.72, PLINTH_BOT_Y, step_h, min(z_out, z_in), max(z_out, z_in), C_BASALT_MID)

        # Heavy basalt wing-wall plinth along lower curtain wall (Y = 0.96 .. 1.62 m)
        basalt.box(HALL_X0 + 0.15, HALL_X1 + 0.25, PLINTH_BOT_Y, PLATFORM_TOP_Y + 0.62, sign_z * 14.2, sign_z * 19.6, C_BASALT_MID)
        basalt.box(HALL_X0 + 0.10, HALL_X1 + 0.30, PLATFORM_TOP_Y + 0.62, PLATFORM_TOP_Y + 0.70, sign_z * 14.2, sign_z * 19.6, C_BASALT_CAP)

        # Subtle Icelandic corrugated-iron service & vernacular gable accent panels inset in basalt end blocks!
        c_panel = C_FAXAFLOI_BLUE if sign_z > 0 else C_CORRUG_SLATE
        corrug.box(HALL_X0 + 0.05, HALL_X0 + 0.24, PLATFORM_TOP_Y + 0.70, min(5.20, _wing_roof_y(HALL_X0) - 0.35), min(sign_z * 20.4, sign_z * 23.8), max(sign_z * 20.4, sign_z * 23.8), C_FAXAFLOI_BLUE)
        corrug.box(HALL_X1 + 0.26, HALL_X1 + 0.44, PLATFORM_TOP_Y + 0.70, _wing_roof_y(HALL_X1 + 0.35) - 0.28, min(sign_z * 20.4, sign_z * 23.8), max(sign_z * 20.4, sign_z * 23.8), c_panel)
        # End gable triangular corrugated-iron infill cleanly tucked under the folded wing roof!
        z_gable = sign_z * 24.55
        p_g0 = (HALL_X0 + 0.30, 6.08, z_gable)
        p_g1 = (HALL_X1 + 0.25, y_b1, z_gable)
        p_g2 = (x_rg, _wing_roof_y(x_rg) - 0.10, z_gable)
        if sign_z > 0:
            corrug.face([p_g0, p_g1, p_g2], C_FAXAFLOI_BLUE)
        else:
            corrug.face([p_g1, p_g0, p_g2], C_FAXAFLOI_BLUE)

    # Low volcanic basalt base knee-wall along glazed curtain walls (protects glazing from driven snow & splash)
    for (kz0, kz1) in ((-19.6, -2.6), (2.6, 10.2), (13.8, 19.6)):
        basalt.box(HALL_X0 + 0.20, HALL_X0 + 0.62, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.42, kz0, kz1, C_BASALT_MID)
    for (kz0, kz1) in ((-19.6, -3.2), (3.2, 19.6)):
        basalt.box(HALL_X1 - 0.38, HALL_X1 + 0.10, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.42, kz0, kz1, C_BASALT_MID)

    # ═════════════════════════════════════════════════════════════════════════
    # 3. DRAMATIC FOLDED / PITCHED MATTE CHARCOAL STANDING-SEAM METAL ROOF
    #    & WARM OILED NORDIC CEDAR / LARCH ACOUSTIC SOFFIT CEILING
    # ═════════════════════════════════════════════════════════════════════════
    # Signature 3-bay Icelandic volcanic-origami folded roofline:
    #   - Central soaring atrium peak (Z in [-10.5, +10.5]): ridge at X=11.8, Y=9.75 m
    #   - North & South folded wing peaks (Z in [-28.0, -10.5] and [+10.5, +28.0]): ridge at X=11.6, Y=7.85 m
    #   - Platform cantilever sweeps cleanly to X = +2.10 m (eave Y = 4.78 m -> 0.48 m clear of Track 1!)
    #   - Windward city slope sweeps steeply down to X = +20.40 m (eave Y = 4.05 m) shedding North Atlantic gales!

    roof_bays = [
        # (z0, z1, x_plat_eave, y_plat_eave, x_ridge, y_ridge, x_city_eave, y_city_eave, rib_step)
        (-28.0, -10.4, 2.25, 4.68, 11.60, 7.88, 20.10, 4.05, 1.35),
        (-10.5,  10.5, 2.08, 4.92, 11.90, 9.75, 20.45, 4.18, 1.20),
        ( 10.4,  28.0, 2.25, 4.68, 11.60, 7.88, 20.10, 4.05, 1.35),
    ]

    for (rz0, rz1, x_pe, y_pe, x_rg, y_rg, x_ce, y_ce, r_step) in roof_bays:
        # Platform-side pitched standing-seam roof slope (sheds rain back/away or smoothly into hidden fascia gutter)
        roof.slope_slab_z(
            x_pe, y_pe, x_rg, y_rg, rz0, rz1,
            thickness=0.26, color_top=C_ROOF_CHAR, color_edge=C_ROOF_TRIM,
            seam_ribs=True, rib_spacing=r_step, rib_height=0.06, rib_width=0.044,
        )
        # City-side steep gale-shedding standing-seam roof slope
        roof.slope_slab_z(
            x_rg, y_rg, x_ce, y_ce, rz0, rz1,
            thickness=0.26, color_top=C_ROOF_CHAR, color_edge=C_ROOF_TRIM,
            seam_ribs=True, rib_spacing=r_step, rib_height=0.06, rib_width=0.044,
        )
        # Crisp folded charcoal standing-seam ridge cap beam
        roof.box(x_rg - 0.18, x_rg + 0.18, y_rg + 0.18, y_rg + 0.42, rz0 - 0.04, rz1 + 0.04, C_ROOF_TRIM, bottom=True)
        # Clean angular fascia rain-gutter lip at both eaves
        steel.box(x_pe - 0.08, x_pe + 0.10, y_pe - 0.08, y_pe + 0.28, rz0, rz1, C_STEEL_DARK, bottom=True)
        steel.box(x_ce - 0.10, x_ce + 0.08, y_ce - 0.08, y_ce + 0.24, rz0, rz1, C_STEEL_DARK, bottom=True)

        # Warm oiled Nordic cedar/larch slatted acoustic ceiling & platform overhanging soffit!
        cedar.soffit_plane_z(x_pe + 0.12, y_pe - 0.02, x_rg - 0.04, y_rg - 0.04, rz0 + 0.06, rz1 - 0.06, C_CEDAR_WARM, thickness=0.07)
        cedar.soffit_plane_z(x_rg + 0.04, y_rg - 0.04, x_ce - 0.12, y_ce - 0.02, rz0 + 0.06, rz1 - 0.06, C_CEDAR_RICH, thickness=0.07)

        # Exposed architectural glulam/cedar acoustic ceiling ribs underneath the roof deck (every 4.0 m)
        n_ribs = max(2, int(round((rz1 - rz0) / 4.2)))
        for k in range(n_ribs + 1):
            bz = rz0 + 0.4 + (rz1 - rz0 - 0.8) * (k / n_ribs)
            cedar.beam((x_pe + 0.25, y_pe - 0.08, bz), (x_rg, y_rg - 0.14, bz), 0.14, 0.22, C_CEDAR_RICH)
            cedar.beam((x_rg, y_rg - 0.14, bz), (x_ce - 0.25, y_ce - 0.08, bz), 0.14, 0.22, C_CEDAR_RICH)

    # Clerestory glazed step-gable transitions between central soaring atrium & flanking wings (Z = ±10.5 m)
    for sign_z in (-1, 1):
        zc_t = sign_z * 10.48
        # Steel mullion frame along step transition
        for cx in (4.5, 8.0, 11.8, 15.2, 18.6):
            # Interpolate wing height & atrium height at cx
            def roof_y_at(x, x_pe, y_pe, x_rg, y_rg, x_ce, y_ce):
                if x <= x_rg:
                    return y_pe + (y_rg - y_pe) * (x - x_pe) / (x_rg - x_pe)
                return y_rg + (y_ce - y_rg) * (x - x_rg) / (x_ce - x_rg)
            y_lo = roof_y_at(cx, 2.25, 4.68, 11.60, 7.88, 20.10, 4.05) + 0.10
            y_hi = roof_y_at(cx, 2.08, 4.92, 11.90, 9.75, 20.45, 4.18) - 0.06
            if y_hi > y_lo + 0.15:
                steel.box(cx - 0.05, cx + 0.05, y_lo, y_hi, zc_t - 0.05, zc_t + 0.05, C_STEEL_DARK)
        # Glowing warm clerestory glazing strip between wing roof and central atrium peak
        glass.quad((3.0, 5.15, zc_t), (11.8, 8.05, zc_t), (11.9, 9.65, zc_t), (3.0, 5.40, zc_t), C_GLASS_COOL)
        glass.quad((11.8, 8.05, zc_t), (19.4, 4.50, zc_t), (19.4, 4.72, zc_t), (11.9, 9.65, zc_t), C_GLASS_COOL)

    # Sculptural Nordic dark-steel V-columns supporting the cantilevered platform roof (X = +5.65 m)
    # Spaced cleanly every 8.0 m (Z = -24, -16, -8, 0? NO! Keep Z=0 open for main entrance: use -24, -16, -8, +8, +16, +24!)
    for col_z in (-24.0, -16.0, -8.0, 8.0, 16.0, 24.0):
        in_atrium = abs(col_z) <= 10.2
        y_soffit = (4.92 + (9.75 - 4.92) * (5.65 - 2.08) / (11.90 - 2.08)) if in_atrium else (4.68 + (7.88 - 4.68) * (5.65 - 2.25) / (11.60 - 2.25))
        # Chamfered basalt column pedestal on platform
        basalt.box(5.32, 5.98, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.36, col_z - 0.34, col_z + 0.34, C_BASALT_MID)
        # Twin angled dark-steel V-struts rising gracefully from pedestal to roof beam
        steel.beam((5.65, PLATFORM_TOP_Y + 0.34, col_z), (4.65, y_soffit - 0.12, col_z - 0.55), 0.18, 0.18, C_STEEL_DARK)
        steel.beam((5.65, PLATFORM_TOP_Y + 0.34, col_z), (6.55, y_soffit + 0.25, col_z + 0.55), 0.18, 0.18, C_STEEL_DARK)
        # Horizontal tie collar
        steel.beam((4.65, y_soffit - 0.12, col_z - 0.55), (6.55, y_soffit + 0.25, col_z + 0.55), 0.12, 0.14, C_STEEL_MID)

    # Secondary steel ridge/portal columns along city forecourt eave (X = +18.75 m, clamped cleanly under roof!)
    for col_z in (-16.0, -8.0, 8.0, 16.0):
        in_atrium = abs(col_z) <= 10.2
        y_col_top = (9.75 + (4.18 - 9.75) * (18.75 - 11.90) / (20.45 - 11.90)) if in_atrium else _wing_roof_y(18.75)
        steel.box(18.60, 18.88, PLATFORM_TOP_Y, y_col_top - 0.10, col_z - 0.14, col_z + 0.14, C_STEEL_DARK)

    # ═════════════════════════════════════════════════════════════════════════
    # 4. FULL ENCLOSED TRIPLE-GLAZED HEATED WAITING HALL (INTERIOR + MULLIONS)
    # ═════════════════════════════════════════════════════════════════════════
    GLAZE_Z0, GLAZE_Z1 = -19.5, 19.5
    WALL_PLAT_X = 7.95
    WALL_CITY_X = 18.55

    def _roof_under_y(x: float, z: float) -> float:
        if abs(z) <= 10.45:
            x_pe, y_pe, x_rg, y_rg, x_ce, y_ce = 2.08, 4.92, 11.90, 9.75, 20.45, 4.18
        else:
            x_pe, y_pe, x_rg, y_rg, x_ce, y_ce = 2.25, 4.68, 11.60, 7.88, 20.10, 4.05
        if x <= x_rg:
            return y_pe + (y_rg - y_pe) * (x - x_pe) / (x_rg - x_pe) - 0.10
        return y_rg + (y_ce - y_rg) * (x - x_rg) / (x_ce - x_rg) - 0.10

    # Platform-side & City-side Triple-Glazed Curtain Walls with real 3D charcoal mullions & transoms
    for wx, is_plat in ((WALL_PLAT_X, True), (WALL_CITY_X, False)):
        mullion_zs = [GLAZE_Z0 + i * 2.4375 for i in range(17)]
        for i, mz in enumerate(mullion_zs):
            top_y = _roof_under_y(wx, mz)
            # Vertical structural mullion
            steel.box(wx - 0.06, wx + 0.06, PLATFORM_TOP_Y, top_y, mz - 0.055, mz + 0.055, C_STEEL_DARK)
            if i < len(mullion_zs) - 1:
                nz = mullion_zs[i + 1]
                mid_z = 0.5 * (mz + nz)
                top_mid = min(_roof_under_y(wx, mz), _roof_under_y(wx, nz))
                # Upper & door-head horizontal transoms
                steel.box(wx - 0.055, wx + 0.055, 3.62, 3.74, mz, nz, C_STEEL_DARK)
                if top_mid > 5.75:
                    steel.box(wx - 0.055, wx + 0.055, 5.55, 5.66, mz, nz, C_STEEL_DARK)
                steel.box(wx - 0.06, wx + 0.06, top_mid - 0.10, top_mid + 0.04, mz, nz, C_STEEL_DARK)
                # Triple-glazed pane (doorway bays stay clear down to floor; knee-wall bays start at Y=1.38)
                is_door = abs(mid_z) < 2.6 or (is_plat and 10.2 < mid_z < 14.0)
                y_pane_lo = PLATFORM_TOP_Y + 0.04 if is_door else PLATFORM_TOP_Y + 0.42
                if is_plat:
                    glass.quad((wx, y_pane_lo, mz + 0.05), (wx, y_pane_lo, nz - 0.05),
                               (wx, top_mid - 0.08, nz - 0.05), (wx, top_mid - 0.08, mz + 0.05), C_GLASS_COOL)
                else:
                    glass.quad((wx, y_pane_lo, nz - 0.05), (wx, y_pane_lo, mz + 0.05),
                               (wx, top_mid - 0.08, mz + 0.05), (wx, top_mid - 0.08, nz - 0.05), C_GLASS_COOL)

    # Recessed Automatic Sliding Glass Door Vestibules (Platform Z=0, Platform Z=+12.0, City Z=0)
    def add_sliding_door_portal(wx: float, zc: float, sign_out: int):
        # Projecting oiled-cedar & dark-steel wind-lock portal surround
        steel.box(wx - 0.28, wx + 0.28, 3.55, 3.85, zc - 2.55, zc + 2.55, C_STEEL_DARK, bottom=True)
        cedar.box(wx - 0.22, wx + 0.22, 3.48, 3.56, zc - 2.48, zc + 2.48, C_CEDAR_WARM, bottom=True)
        for dz in (-2.50, -1.15, 1.15, 2.50):
            steel.box(wx - 0.22, wx + 0.22, PLATFORM_TOP_Y, 3.56, zc + dz - 0.06, zc + dz + 0.06, C_STEEL_DARK)
        # Double sliding glass leaves with brushed-steel push bars
        for leaf_z in (-0.56, 0.56):
            steel.box(wx + sign_out * 0.04, wx + sign_out * 0.09, PLATFORM_TOP_Y + 0.02, 3.46, zc + leaf_z - 0.54, zc + leaf_z - 0.48, C_STEEL_MID)
            steel.box(wx + sign_out * 0.04, wx + sign_out * 0.09, PLATFORM_TOP_Y + 0.02, 3.46, zc + leaf_z + 0.48, zc + leaf_z + 0.54, C_STEEL_MID)
            # Horizontal stainless handle bar
            steel.box(wx + sign_out * 0.10, wx + sign_out * 0.15, PLATFORM_TOP_Y + 1.02, PLATFORM_TOP_Y + 1.07, zc + leaf_z - 0.42, zc + leaf_z + 0.42, srgb("#B5BCC4"))
        # Warm glowing entrance threshold light strip
        glow.box(wx - 0.08, wx + 0.08, 3.44, 3.48, zc - 2.20, zc + 2.20, C_GLOW_AMBER, bottom=True)

    add_sliding_door_portal(WALL_PLAT_X, 0.0, -1)
    add_sliding_door_portal(WALL_PLAT_X, 12.18, -1)
    add_sliding_door_portal(WALL_CITY_X, 0.0, +1)

    # ── Warm Glowing Heated Waiting Hall Interior (vividly visible through Triple Glazing!) ──
    # Warm pale honed Nordic floor inside waiting hall (exact PLATFORM_TOP_Y = 0.96 m)
    paving.box(WALL_PLAT_X + 0.06, WALL_CITY_X - 0.06, PLATFORM_TOP_Y - 0.02, PLATFORM_TOP_Y + 0.008, GLAZE_Z0 + 0.1, GLAZE_Z1 - 0.1, C_INT_FLOOR)
    # Warm acoustic cedar interior end walls (sloped cleanly below _wing_roof_y so zero timber pierces roof!)
    for sign_z in (-1, 1):
        za = GLAZE_Z0 + 0.02 if sign_z < 0 else GLAZE_Z1 - 0.28
        zb = GLAZE_Z0 + 0.28 if sign_z < 0 else GLAZE_Z1 - 0.02
        ix0, ix1, ix_rg = WALL_PLAT_X + 0.10, WALL_CITY_X - 0.10, 11.60
        iy0 = min(6.20, _wing_roof_y(ix0) - 0.22)
        iy_rg = min(6.20, _wing_roof_y(ix_rg) - 0.24)
        iy1 = min(6.20, _wing_roof_y(ix1) - 0.22)
        ra = [(ix0, PLATFORM_TOP_Y, za), (ix1, PLATFORM_TOP_Y, za), (ix1, iy1, za), (ix_rg, iy_rg, za), (ix0, iy0, za)]
        rb = [(ix0, PLATFORM_TOP_Y, zb), (ix1, PLATFORM_TOP_Y, zb), (ix1, iy1, zb), (ix_rg, iy_rg, zb), (ix0, iy0, zb)]
        cedar.prism_quad(ra, rb, C_CEDAR_INT, cap_a=True, cap_b=True)

    # Central Nordic timber & honed-basalt Service/Ticket Island + Acoustic Feature Wall (Z in [-5.8..+5.8])
    paving.box(14.2, 16.4, PLATFORM_TOP_Y, 4.10, -5.2, 5.2, C_INT_WALL_WARM)
    cedar.box(13.9, 14.3, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 1.05, -4.8, 4.8, C_CEDAR_WARM)
    basalt.box(13.75, 14.45, PLATFORM_TOP_Y + 1.05, PLATFORM_TOP_Y + 1.13, -4.9, 4.9, C_BASALT_CAP)
    # Warm backlit recessed cove light along the interior feature wall
    glow.box(14.08, 14.22, 4.02, 4.14, -5.0, 5.0, C_GLOW_AMBER, bottom=True)

    # Interior Oiled Nordic Cedar Bench Clusters (6 heated hall benches)
    for bz in (-14.5, -9.5, 9.5, 14.5):
        add_nordic_bench(cedar, steel, 10.6, PLATFORM_TOP_Y, bz, length_z=3.0, back_side_x=1)
        add_nordic_bench(cedar, steel, 15.8, PLATFORM_TOP_Y, bz, length_z=3.0, back_side_x=-1)

    # Continuous Warm 2700K Interior Ceiling LED Light Strips (visible from exterior & platform!)
    for lx in (9.6, 12.6, 15.8):
        ly_hi = _roof_under_y(lx, 0.0) - 0.26
        ly_wing = _roof_under_y(lx, 15.0) - 0.24
        # Central atrium linear luminaires
        steel.box(lx - 0.09, lx + 0.09, ly_hi, ly_hi + 0.10, -9.6, 9.6, C_STEEL_DARK, bottom=True)
        glow.box(lx - 0.06, lx + 0.06, ly_hi - 0.03, ly_hi + 0.01, -9.4, 9.4, C_GLOW_AMBER, bottom=True)
        # Flanking wing linear luminaires
        for (lz0, lz1) in ((-18.6, -11.2), (11.2, 18.6)):
            steel.box(lx - 0.09, lx + 0.09, ly_wing, ly_wing + 0.10, lz0, lz1, C_STEEL_DARK, bottom=True)
            glow.box(lx - 0.06, lx + 0.06, ly_wing - 0.03, ly_wing + 0.01, lz0 + 0.2, lz1 - 0.2, C_GLOW_AMBER, bottom=True)

    # Overhead Infrared Radiant Heater Bands inside waiting hall + over Platform 1 boarding apron!
    add_radiant_heater(steel, glow, 9.2, 4.35, -16.5, -11.5)
    add_radiant_heater(steel, glow, 9.2, 4.35, 11.5, 16.5)
    add_radiant_heater(steel, glow, 4.2, 4.35, -21.5, -17.0)
    add_radiant_heater(steel, glow, 4.2, 4.35, 17.0, 21.5)

    # Platform overhanging soffit continuous warm architectural linear light strip
    glow.box(4.85, 4.98, 5.18, 5.24, -26.5, 26.5, C_GLOW_AMBER, bottom=True)

    # ═════════════════════════════════════════════════════════════════════════
    # 5. CRISP MINIMAL REYKJAVÍK ENAMEL SIGNAGE, DEPARTURE BOARD & CLOCK
    #    (STRICTLY ZERO BEAM / COLUMN CLIPPING!)
    # ═════════════════════════════════════════════════════════════════════════
    # A. Primary Platform Fascia Minimal Enamel Sign (X = +2.02 m, proud of eave fascia at Z = 0!)
    add_sign_board_x(signs, steel, x_face=1.96, yc=5.32, zc=0.0, width_z=5.6, height_y=0.84, facing_sign=-1, rect=UV_MAIN_SIGN)
    # B. City Forecourt Entrance Fascia Sign (X = +20.52 m, centered over grand steps at Z = 0!)
    add_sign_board_x(signs, steel, x_face=20.54, yc=4.68, zc=0.0, width_z=5.2, height_y=0.78, facing_sign=+1, rect=UV_MAIN_SIGN)
    # C. Double-sided Suspended Platform Canopy Signs at mid-bays Z = -12.0 m and Z = +12.0 m
    #    (columns are at -16, -8, +8, +16 -> strictly column-free!)
    for sz in (-12.0, 12.0):
        add_sign_board_z(signs, steel, xc=4.20, yc=3.68, z_face=sz + 0.04, width_x=2.25, height_y=0.70, facing_sign=+1, rect=UV_HANG_SIGN, double_sided=True)
        # Twin slim suspension rods up to soffit
        y_sof = _roof_under_y(4.20, sz)
        for rx in (3.35, 5.05):
            steel.cylinder_y(rx, sz, 4.04, y_sof, 0.016, 0.016, 6, C_STEEL_DARK)
    # D. Heated Waiting Hall Glowing Amber LED Departure Board (mounted on interior feature wall facing platform glass!)
    add_sign_board_x(signs, steel, x_face=14.14, yc=3.15, zc=0.0, width_z=3.40, height_y=1.06, facing_sign=-1, rect=UV_DEPARTURE_BOARD)
    # Secondary platform departure board mounted beside main platform entrance
    add_sign_board_x(signs, steel, x_face=7.84, yc=2.65, zc=-4.8, width_z=2.10, height_y=0.68, facing_sign=-1, rect=UV_DEPARTURE_BOARD)
    # E. Freestanding Timetable & Wayfinding Kiosks (inside vestibule + on platform)
    for kx, kz in ((10.8, 4.2), (6.55, -20.5), (6.55, 20.5)):
        target_f = furniture if kx < 7.6 else cedar
        steel.box(kx - 0.14, kx + 0.14, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 2.18, kz - 0.68, kz + 0.68, C_STEEL_DARK)
        target_f.box(kx - 0.16, kx + 0.16, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.10, kz - 0.72, kz + 0.72, C_CEDAR_RICH)
        add_sign_board_x(signs, steel, x_face=kx - 0.16, yc=PLATFORM_TOP_Y + 1.45, zc=kz, width_z=1.16, height_y=0.82, facing_sign=-1, rect=UV_TIMETABLE, depth=0.05)
    # F. Minimal Nordic Station Clock suspended cleanly at Z = +4.0 m, X = +4.2 m (mid-bay!)
    add_sign_board_z(signs, steel, xc=4.20, yc=3.95, z_face=4.04, width_x=0.78, height_y=0.78, facing_sign=+1, rect=UV_CLOCK, double_sided=True)
    steel.cylinder_y(4.20, 4.0, 4.35, _roof_under_y(4.20, 4.0), 0.022, 0.022, 6, C_STEEL_DARK)
    # G. Platform 1 Open-Air Running-In Board & BRAUT 1 Totem Badges (Z = -58 m, +58 m)
    for rz in (-58.0, 58.0):
        steel.cylinder_y(6.45, rz - 1.55, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 2.55, 0.055, 0.055, 8, C_STEEL_DARK)
        steel.cylinder_y(6.45, rz + 1.55, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 2.55, 0.055, 0.055, 8, C_STEEL_DARK)
        add_sign_board_x(signs, steel, x_face=6.38, yc=PLATFORM_TOP_Y + 2.10, zc=rz, width_z=3.40, height_y=0.68, facing_sign=-1, rect=UV_MAIN_SIGN, double_sided=True)
    for bz in (-30.0, 30.0):
        steel.box(6.62, 6.74, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 2.40, bz - 0.06, bz + 0.06, C_STEEL_DARK)
        add_sign_board_x(signs, steel, x_face=6.58, yc=PLATFORM_TOP_Y + 1.95, zc=bz, width_z=0.92, height_y=0.62, facing_sign=-1, rect=UV_TRACK_BADGE)

    # ═════════════════════════════════════════════════════════════════════════
    # 6. PLATFORM FURNITURE (GROUNDED STRICTLY AT PLATFORM_TOP_Y = 0.96 m),
    #    WIND-BREAK GLASS SCREENS, BINS, LAMPS & WINDWARD SNOW DRIFTS
    # ═════════════════════════════════════════════════════════════════════════
    # Platform benches (in dedicated `furniture` bucket -> exact minY = 0.96 m!)
    for bz in (-21.0, -7.2, 7.2, 21.0):
        add_nordic_bench(furniture, steel, 6.55, PLATFORM_TOP_Y, bz, length_z=2.5, back_side_x=1)
    # 3-compartment Icelandic Nordic recycling/trash bins along platform
    for bz in (-15.5, 15.5, 36.5, -36.5):
        add_sorting_bin(steel, furniture, 6.65, PLATFORM_TOP_Y, bz)
    # Forecourt sorting bins
    add_sorting_bin(steel, cedar, 21.6, PLATFORM_TOP_Y, -7.8)
    add_sorting_bin(steel, cedar, 21.6, PLATFORM_TOP_Y, 7.8)

    # Sculpted triple-glazed wind-break shelters along open platform ends
    add_wind_break_shelter(steel, glass, furniture, glow, x0=5.15, x1=7.05, base_y=PLATFORM_TOP_Y, zc=-42.0, length_z=5.6, open_side_x=-1)
    add_wind_break_shelter(steel, glass, furniture, glow, x0=5.15, x1=7.05, base_y=PLATFORM_TOP_Y, zc=44.0, length_z=5.6, open_side_x=-1)
    add_wind_break_shelter(steel, glass, furniture, glow, x0=5.15, x1=7.05, base_y=PLATFORM_TOP_Y, zc=-76.0, length_z=4.8, open_side_x=-1)

    # Sleek Nordic dark-steel platform pole lamps (facing Track 1)
    for lz in (-90.0, -68.0, -49.0, -32.0, 32.0, 51.0, 70.0, 90.0):
        add_pole_lamp(steel, glow, 6.75, PLATFORM_TOP_Y, lz, height=4.55, arm_dir_x=-1)
    # Architectural glowing dark-steel bollard lamps along forecourt terrace & accessible ramp
    for lz in (-18.0, -12.0, -7.2, 7.2, 12.5, 18.5):
        add_bollard_lamp(steel, glow, 21.95, PLATFORM_TOP_Y, lz, height=0.92)
    for lz in (24.6, 26.4):
        add_bollard_lamp(steel, glow, 25.10, GROUND_Y + 0.15, lz, height=0.92)

    # Low sculpted wind-blown North Atlantic snow drift banks tucked along windward eaves & plinth bases
    add_snow_drift_bank(snow, x0=19.8, x1=22.1, base_y=PLATFORM_TOP_Y, peak_h=0.42, z0=-22.2, z1=-8.2, crest_bias_x=0.22)
    add_snow_drift_bank(snow, x0=8.2, x1=18.5, base_y=GROUND_Y, peak_h=0.72, z0=-27.2, z1=-24.6, crest_bias_x=0.55)
    add_snow_drift_bank(snow, x0=8.2, x1=18.5, base_y=GROUND_Y, peak_h=0.58, z0=24.6, z1=27.0, crest_bias_x=0.45)
    add_snow_drift_bank(snow, x0=7.65, x1=9.2, base_y=GROUND_Y, peak_h=0.62, z0=-62.0, z1=-28.0, crest_bias_x=0.25)
    add_snow_drift_bank(snow, x0=7.65, x1=9.2, base_y=GROUND_Y, peak_h=0.55, z0=28.0, z1=62.0, crest_bias_x=0.25)

    # Finalize all 11 draw calls
    for bucket in (basalt, roof, cedar, paving, corrug, steel, glass, glow, snow, furniture, signs):
        bucket.finalize(root)

    # ── Required Chill Window Sockets (matches permanent 2-PointLight pool cap) ──
    add_socket(root, "socket_sign_0", 1.96, 5.32, 0.0)
    add_socket(root, "socket_sign_1", 4.20, 3.68, 12.0)
    add_socket(root, "socket_clock_0", 4.20, 3.95, 4.0)
    add_socket(root, "socket_canopy_light_0", 4.80, 4.95, -10.0)
    add_socket(root, "socket_canopy_light_1", 4.80, 4.95, 10.0)
    for i, tz in enumerate((-18.0, -6.0, 6.0, 18.0)):
        add_socket(root, f"socket_traveler_{i}", 4.35, PLATFORM_TOP_Y, tz)
    # Integration helper sockets for forecourt street connector (Miklabraut / Klambratún)
    add_socket(root, "socket_forecourt_entry", 27.10, GROUND_Y, 0.0)
    add_socket(root, "socket_ramp_landing", 24.00, GROUND_Y + 0.15, 25.4)

    return root


def render_reykjavik_previews(preview_dir: str):
    os.makedirs(preview_dir, exist_ok=True)
    add_iceland_preview_context(
        ground_y=GROUND_Y,
        track2_x=-4.20,
        z_span=(-100.0, 100.0),
        ground_hex="#2E3238",
        moss_hex="#4A5835",
        interior_lights=[
            (11.5, 4.8, 0.0, 4200.0),
            (11.5, 4.4, -12.0, 2800.0),
            (11.5, 4.4, 12.0, 2800.0),
            (15.5, 3.8, -6.0, 2200.0),
            (15.5, 3.8, 6.0, 2200.0),
            (4.6, 4.2, 0.0, 1200.0),
        ],
    )
    scene, cam_obj, cam_data = setup_iceland_cycles_scene(sun_elevation_deg=15.0, sun_rotation_deg=126.0, exposure=-1.65)

    # 01: Dramatic 3/4 exterior from trackside showing folded charcoal standing-seam roof, cedar soffit, basalt plinth & REYKJAVÍK sign
    shoot_preview(scene, cam_obj, cam_data, os.path.join(preview_dir, "reykjavik_01_exterior_3q.jpg"),
                  eye=(-19.5, 8.8, 38.0), target=(8.5, 3.8, -2.0), lens=28.0)
    # 02: Platform eye-level view looking cleanly into warm glowing heated waiting hall, departure board, benches, clock & REYKJAVÍK sign
    shoot_preview(scene, cam_obj, cam_data, os.path.join(preview_dir, "reykjavik_02_platform_heated_hall.jpg"),
                  eye=(3.35, 2.50, 9.6), target=(10.2, 2.75, -5.5), lens=26.0)
    # 03: Forecourt / gable architectural detail (steps, accessible ramp, basalt buttresses, corrugated blue accent, snow drift)
    shoot_preview(scene, cam_obj, cam_data, os.path.join(preview_dir, "reykjavik_03_gable_detail.jpg"),
                  eye=(36.5, 5.2, 24.5), target=(15.5, 3.6, 4.0), lens=32.0)
    # 04: Orthographic top-down footprint (rotated horizontally so 200 m platform + hall + ramp read crisply)
    shoot_preview(scene, cam_obj, cam_data, os.path.join(preview_dir, "reykjavik_04_topdown_footprint.jpg"),
                  eye=(10.0, 130.0, 0.0), target=(10.0, 0.0, 0.0), ortho_scale=216.0, roll_90=True)


def main():
    argv = sys.argv
    args = argv[argv.index("--") + 1:] if "--" in argv else []
    if len(args) < 2:
        raise SystemExit("Usage: reykjavik_station.py -- <out.glb> <tex_dir> [preview_dir]")
    out_glb, tex_dir = args[0], args[1]
    preview_dir = args[2] if len(args) >= 3 else None

    clear_scene()
    build_reykjavik_station(tex_dir)
    export_glb(out_glb)

    if preview_dir:
        render_reykjavik_previews(preview_dir)


if __name__ == "__main__":
    main()
