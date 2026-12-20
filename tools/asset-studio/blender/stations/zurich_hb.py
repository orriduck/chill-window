"""
Chill Window 2.0 — Zürich HB (`zurich-hb`) Sculpted Hero Station Foundry (`zurich_hb.py`).

Driven by `docs/landscape/stations/arch/zurich-hb.arch.json`, OSM `relation/5708936` (1871 Wanner
Neo-Renaissance Hauptbau + Bahnhofplatz Triumphal Arch), and Zürich HB's 5-nave cast-iron & glass
Gleishalle. Runs headless in Blender 5.3 via `tools/asset-studio/build-station-hero.mjs`.

Strict Invariants:
  - Track-local coordinates: +X = left (north/Landesmuseum), +Y = up, +Z = forward (east/Bahnhofplatz)
  - Track 1 (x=0) & Track 2 (x=-4.20) kinematic envelope ([-1.68,+1.68] & [-5.88,-2.52], y in [0,6.2])
    100% clear up to terminusEndZ = 30.5 m.
  - Platform 1/2/3 boarding decks at exact PLATFORM_TOP_Y = 0.96 m (Swiss dark asphalt + granite coping
    + SBB white tactile safety strip; ZERO timber planks).
  - Headhouse plinth plunges to y = -1.8 m (>= 1.0 m below y = 0).
  - Shared canonical PBR material names only (0 embedded textures, <= 12 draw calls total).
  - Named `socket_*` Empties as the single source of truth for signs, clocks, 2 canopy lights, and 4 travelers.
"""

import json
import math
import os
import sys
import bmesh

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_common import (  # noqa: E402
    PLATFORM_TOP_Y,
    add_arch_opening_strip,
    add_beam_between,
    add_buffer_stop,
    add_glass_windbreak,
    add_mansard_roof,
    add_mondaine_clock,
    add_open_canopy_run,
    add_parabolic_truss_bay,
    add_platform_deck,
    add_quad_box,
    add_sbb_hanging_sign,
    add_slatted_bench,
    add_underpass_kiosk,
    add_vault_roof_strip,
    add_west_fanlight_screen,
    export_glb,
    finish_bm_mesh,
    get_station_materials,
    make_group,
    make_socket,
    merge_bmeshes_with_colors,
    reset_scene,
)

TERMINUS_END_Z = 30.5
ACTIVE_TRACK_XS = (0.0, -4.20, -12.96, -17.16, -25.72, -29.92)


def build_headhouse(bm_sand, bm_stone, bm_slate, bm_glass, bm_glow, bm_iron):
    """
    1871 Jakob Friedrich Wanner Neo-Renaissance Hauptbau:
      - Central Wannerhalle (z in [34.5, 148.0], x in [-20.0, 24.0], eave 20 m, mansard 24.8 m)
      - North Wing / Nordtrakt (z in [16.0, 148.0], x in [24.0, 63.0], eave 16.5 m, mansard 19.6 m)
      - South Wing / Südtrakt (z in [34.5, 148.0] x [-62,-20] + west return z in [16.0, 34.5] x [-62,-34.2])
      - 4 Corner Pavilions rising to 22.8 m with steep pyramidal slate caps
      - Iconic Bahnhofplatz Triumphal Arch Portal (east facade at z = 148..155.2 m, x = +2 m)
      - West Querbahnsteig Concourse Arcade Wall (z = 34.5 m) facing the train platforms
      - Bahnhofplatz Granite Forecourt Apron (z in [154.0, 166.5])
    """
    plinth_y0 = -1.80
    plinth_y1 = 5.40

    # --- 1. Central Wannerhalle Massing ---
    cx0, cx1, cz0, cz1 = -20.0, 24.0, 34.5, 148.0
    add_quad_box(bm_stone, cx0 - 0.35, cx1 + 0.35, plinth_y0, plinth_y1, cz0 - 0.35, cz1 + 0.35)
    add_quad_box(bm_sand, cx0, cx1, plinth_y1, 20.0, cz0, cz1)
    # Moulded horizontal sandstone belt courses & cornice parapet
    for by, bh, bo in ((5.4, 0.55, 0.50), (12.6, 0.50, 0.45), (19.3, 0.85, 0.72)):
        add_quad_box(bm_sand, cx0 - bo, cx1 + bo, by, by + bh, cz0 - bo, cz1 + bo)
    add_quad_box(bm_sand, cx0 - 0.25, cx1 + 0.25, 20.0, 21.4, cz0 - 0.25, cz1 + 0.25)
    add_mansard_roof(bm_slate, cx0 - 0.1, cx1 + 0.1, cz0 - 0.1, cz1 + 0.1, 20.0, 24.8, inset_x=4.5, inset_z=4.5)
    # Central Wannerhalle roof clerestory skylight lantern
    add_quad_box(bm_iron, -7.5, 11.5, 24.5, 25.1, 48.0, 134.0)
    add_quad_box(bm_glass, -6.8, 10.8, 25.0, 26.2, 49.0, 133.0)
    add_quad_box(bm_slate, -7.2, 11.2, 26.1, 26.6, 48.5, 133.5)

    # --- 2. North Wing (Nordtrakt, facing Landesmuseum / Museumstrasse) ---
    nx0, nx1, nz0, nz1 = 24.0, 63.0, 16.0, 148.0
    add_quad_box(bm_stone, nx0, nx1 + 0.35, plinth_y0, plinth_y1, nz0 - 0.35, nz1 + 0.35)
    add_quad_box(bm_sand, nx0, nx1, plinth_y1, 16.5, nz0, nz1)
    for by, bh, bo in ((5.4, 0.48, 0.45), (11.2, 0.42, 0.40), (15.9, 0.72, 0.65)):
        add_quad_box(bm_sand, nx0, nx1 + bo, by, by + bh, nz0 - bo, nz1 + bo)
    add_mansard_roof(bm_slate, nx0, nx1 + 0.1, nz0 - 0.1, nz1 + 0.1, 16.5, 19.6, inset_x=3.2, inset_z=3.2)

    # --- 3. South Wing (Südtrakt, facing Bahnhofquai / Bahnhofstrasse) ---
    # Main east block behind Querbahnsteig
    sx0, sx1, sz0, sz1 = -62.0, -20.0, 34.5, 148.0
    add_quad_box(bm_stone, sx0 - 0.35, sx1, plinth_y0, plinth_y1, sz0 - 0.35, sz1 + 0.35)
    add_quad_box(bm_sand, sx0, sx1, plinth_y1, 16.5, sz0, sz1)
    for by, bh, bo in ((5.4, 0.48, 0.45), (11.2, 0.42, 0.40), (15.9, 0.72, 0.65)):
        add_quad_box(bm_sand, sx0 - bo, sx1, by, by + bh, sz0 - bo, sz1 + bo)
    add_mansard_roof(bm_slate, sx0 - 0.1, sx1, sz0 - 0.1, sz1 + 0.1, 16.5, 19.6, inset_x=3.2, inset_z=3.2)

    # West return of South Wing (strictly south of Track 6 clearance x <= -34.2!)
    add_quad_box(bm_stone, -62.35, -34.2, plinth_y0, plinth_y1, 15.65, 34.6)
    add_quad_box(bm_sand, -62.0, -34.2, plinth_y1, 16.5, 16.0, 34.6)
    add_mansard_roof(bm_slate, -62.1, -34.2, 15.9, 34.6, 16.5, 19.6, inset_x=2.6, inset_z=2.6)

    # --- 4. Four Corner Pavilions (signature Wanner skyline silhouette) ---
    pavilions = [
        (50.0, 64.2, 136.0, 149.2),   # NE (Bahnhofplatz / Landesmuseum)
        (50.0, 64.2, 15.2, 28.4),     # NW (Landesmuseum / Sihlquai)
        (-63.2, -49.0, 136.0, 149.2), # SE (Bahnhofplatz / Bahnhofstrasse)
        (-63.2, -49.0, 15.2, 28.4),   # SW (Südtrakt / Sihlpost)
    ]
    for px0, px1, pz0, pz1 in pavilions:
        add_quad_box(bm_stone, px0 - 0.25, px1 + 0.25, plinth_y0, plinth_y1, pz0 - 0.25, pz1 + 0.25)
        add_quad_box(bm_sand, px0, px1, plinth_y1, 18.8, pz0, pz1)
        add_quad_box(bm_sand, px0 - 0.55, px1 + 0.55, 18.2, 19.0, pz0 - 0.55, pz1 + 0.55)
        add_mansard_roof(bm_slate, px0 - 0.15, px1 + 0.15, pz0 - 0.15, pz1 + 0.15, 18.8, 23.0, inset_x=3.8, inset_z=3.8)
        # Crown finial ridge
        add_quad_box(bm_iron, 0.5 * (px0 + px1) - 1.8, 0.5 * (px0 + px1) + 1.8, 22.9, 23.5, 0.5 * (pz0 + pz1) - 1.8, 0.5 * (pz0 + pz1) + 1.8)

    # --- 5. Iconic Bahnhofplatz Triumphal Arch Portal (East Facade, +Z = 148..155.4 m) ---
    axc = 2.0
    az0, az1 = 147.8, 155.0
    # Twin monumental rusticated piers
    for sx0, sx1 in ((axc - 13.5, axc - 5.5), (axc + 5.5, axc + 13.5)):
        add_quad_box(bm_stone, sx0 - 0.35, sx1 + 0.35, plinth_y0, 6.2, az0, az1 + 0.35)
        add_quad_box(bm_sand, sx0, sx1, 6.2, 19.8, az0, az1)
        # Paired classical pilasters on front (+Z) face
        for pil_x in (sx0 + 1.1, sx1 - 1.1):
            add_quad_box(bm_sand, pil_x - 0.75, pil_x + 0.75, 5.8, 19.4, az1 - 0.1, az1 + 0.85)
            add_quad_box(bm_stone, pil_x - 0.95, pil_x + 0.95, 5.4, 6.2, az1 - 0.1, az1 + 1.05)
            add_quad_box(bm_sand, pil_x - 0.95, pil_x + 0.95, 18.8, 19.6, az1 - 0.1, az1 + 1.05)
    # Proud attic entablature & stepped pediment crowning the triumphal arch
    add_quad_box(bm_sand, axc - 14.4, axc + 14.4, 19.4, 20.5, az0 - 0.2, az1 + 1.15)
    add_quad_box(bm_sand, axc - 13.8, axc + 13.8, 20.5, 24.4, az0, az1 + 0.55)
    add_quad_box(bm_sand, axc - 14.2, axc + 14.2, 24.2, 25.0, az0 - 0.1, az1 + 0.90)
    add_quad_box(bm_sand, axc - 7.8, axc + 7.8, 25.0, 26.4, az0 + 0.6, az1 + 0.65)
    # Semicircular stone spandrel arch spanning the 11 m opening (spring y = 11.5, crown y = 17.0)
    o_half = 5.5
    spring_y = 11.5
    segs = 14
    for i in range(segs):
        t0 = -1.0 + 2.0 * (i / segs)
        t1 = -1.0 + 2.0 * ((i + 1) / segs)
        x_a, x_b = axc + o_half * t0, axc + o_half * t1
        tm = max(abs(t0), abs(t1))
        y_arch = spring_y + o_half * math.sqrt(max(0.0, 1.0 - tm * tm))
        if y_arch < 19.4:
            add_quad_box(bm_sand, x_a, x_b, y_arch, 19.5, az0, az1 + 0.25)
    # Recessed warm-illuminated arch glazing mounted strictly IN FRONT of backing wall (+0.4 m ahead of az0!)
    add_quad_box(bm_glow, axc - 5.35, axc + 5.35, 0.2, 16.8, az1 - 2.6, az1 - 2.2)
    # Iron mullions across triumphal arch glazing
    for mx in (axc - 3.6, axc - 1.8, axc, axc + 1.8, axc + 3.6):
        add_quad_box(bm_iron, mx - 0.12, mx + 0.12, 0.2, 16.6, az1 - 2.22, az1 - 1.98)
    for my in (4.8, 9.2, 11.5, 14.2):
        add_quad_box(bm_iron, axc - 5.4, axc + 5.4, my - 0.14, my + 0.14, az1 - 2.22, az1 - 1.98)

    # --- 6. Neo-Renaissance Arched Fenestration & Arcades on ALL 4 Elevations ---
    # East Bahnhofplatz facade (+Z = 148.0, flanking Triumphal Arch)
    east_xs = [-54, -46, -38, -30, -22, 22, 30, 38, 46, 54]
    for wx in east_xs:
        add_arch_opening_strip(bm_sand, bm_glow, 'z', 148.0, wx - 1.8, wx + 1.8, 0.4, 3.6, 1.7, 0.3, +1, segs=4)
        add_arch_opening_strip(bm_sand, bm_glow, 'z', 148.0, wx - 1.5, wx + 1.5, 6.8, 9.4, 1.4, 0.3, +1, segs=4)
        add_arch_opening_strip(bm_sand, bm_glow, 'z', 148.0, wx - 1.3, wx + 1.3, 12.2, 14.0, 1.2, 0.25, +1, segs=4)

    # North (Museumstrasse, +X = 63.0) & South (Bahnhofquai, -X = -62.0) long elevations
    for side_x, out_sign in ((63.0, +1), (-62.0, -1)):
        z_cur = 34.0
        while z_cur <= 130.0:
            add_arch_opening_strip(bm_sand, bm_glow, 'x', side_x, z_cur - 1.8, z_cur + 1.8, 0.4, 3.6, 1.7, 0.3, out_sign, segs=4)
            add_arch_opening_strip(bm_sand, bm_glow, 'x', side_x, z_cur - 1.45, z_cur + 1.45, 6.8, 9.4, 1.35, 0.3, out_sign, segs=4)
            add_arch_opening_strip(bm_sand, bm_glow, 'x', side_x, z_cur - 1.25, z_cur + 1.25, 12.2, 14.0, 1.15, 0.25, out_sign, segs=4)
            # Projecting pier between bays
            p_xa, p_xb = sorted((side_x, side_x + out_sign * 0.42))
            add_quad_box(bm_sand, p_xa, p_xb, 5.4, 16.0, z_cur + 5.2, z_cur + 6.2)
            z_cur += 12.0

    # West Querbahnsteig Concourse Arcade Wall (-Z = 34.5, facing the platforms & parked train!)
    west_xs = [-28, -18, -10, -2, 6, 14, 22]
    for wx in west_xs:
        add_arch_opening_strip(bm_sand, bm_glow, 'z', 34.5, wx - 2.6, wx + 2.6, PLATFORM_TOP_Y + 0.1, 6.2, 2.4, 0.35, -1, segs=6)
        if -18 <= wx <= 22:
            add_arch_opening_strip(bm_sand, bm_glow, 'z', 34.5, wx - 2.0, wx + 2.0, 12.2, 15.8, 1.9, 0.35, -1, segs=6)

    # --- 7. Bahnhofplatz Granite Forecourt Apron (+Z = 154..166.5 m) ---
    add_quad_box(bm_stone, -64.0, 65.0, -1.20, -0.28, 154.0, 166.5)
    add_quad_box(bm_stone, -16.0, 20.0, -0.28, 0.12, 154.0, 158.2)


def build_gleishalle(bm_iron_gnd, bm_stone, bm_iron_oh, bm_glass_oh, bm_slate_oh, bm_glow_oh):
    """
    5-Nave Cast-Iron & Glass Gleishalle (z in [-158.0, +34.5]):
      Colonnade rows at x = [-58.0, -34.2, -8.58, +14.0, +36.5, +58.5]
      Every column sits cleanly on a platform or outside the 6-track active yard.
      All overhead arches, purlins, vault cladding, skylights, and fanlight screens keep y >= 7.2 m!
    """
    rows = (-58.0, -34.2, -8.58, 14.0, 36.5, 58.5)
    z0, z1 = -158.0, 34.5
    y_spring = 9.6
    truss_zs = [z for z in range(-156, 32, 20)]  # 10 monumental truss bays (-156 .. +24) + +32

    # 1. Cast-iron colonnade columns + stone plinths + longitudinal spandrel girders
    for rx in rows:
        for z in truss_zs + [32.0]:
            # Octagonal-profile stone plinth resting cleanly on platform / ground
            plinth_base = PLATFORM_TOP_Y if rx in (-8.58, 14.0) else -0.40
            add_quad_box(bm_stone, rx - 0.38, rx + 0.38, plinth_base, PLATFORM_TOP_Y + 0.92, z - 0.38, z + 0.38)
            add_quad_box(bm_iron_gnd, rx - 0.24, rx + 0.24, PLATFORM_TOP_Y + 0.90, y_spring, z - 0.24, z + 0.24)
            # Decorative capital collar
            add_quad_box(bm_iron_gnd, rx - 0.40, rx + 0.40, y_spring - 0.45, y_spring + 0.08, z - 0.40, z + 0.40)
        # Longitudinal cast-iron eaves girder (overhead, y >= 8.9 m)
        add_quad_box(bm_iron_oh, rx - 0.28, rx + 0.28, y_spring - 0.65, y_spring + 0.15, z0, z1)

    # 2. Five arched naves (central hero nave over Tracks 1 & 2 rises 1.0 m prouder!)
    for ni in range(len(rows) - 1):
        nx0, nx1 = rows[ni], rows[ni + 1]
        crown = 17.2 if ni == 2 else 16.2
        t_segs = 8 if ni in (1, 2, 3) else 6
        use_lattice = ni in (1, 2)
        for tz in truss_zs:
            add_parabolic_truss_bay(bm_iron_oh, nx0, nx1, tz, y_spring, crown, depth=0.72, segs=t_segs, lattice=use_lattice)
        add_vault_roof_strip(bm_slate_oh, bm_glass_oh, bm_iron_oh, nx0, nx1, z0, z1, y_spring, crown, skylight_frac=0.58, segs=8)
        add_west_fanlight_screen(bm_iron_oh, bm_glass_oh, nx0, nx1, z0, y_spring, crown, segs=8)

    # 3. Suspended linear warm-LED Gleishalle platform luminaires over Platforms 1, 2, 3
    for lx in (4.5, -8.58, -21.44):
        for lz in range(-150, 26, 12):
            add_quad_box(bm_iron_oh, lx - 0.16, lx + 0.16, 6.95, 7.12, lz - 2.4, lz + 2.4)
            add_quad_box(bm_glow_oh, lx - 0.12, lx + 0.12, 6.86, 6.96, lz - 2.3, lz + 2.3)
            for dz in (-2.0, 2.0):
                add_quad_box(bm_iron_oh, lx - 0.025, lx + 0.025, 7.12, 9.75, lz + dz - 0.025, lz + dz + 0.025)


def build_platforms_and_canopies(bm_asphalt, bm_stone, bm_tactile, bm_iron_gnd, bm_iron_oh, bm_glass_oh, bm_glow_oh):
    """
    Swiss dark poured-asphalt platforms with dressed granite coping & SBB white tactile lines,
    Querbahnsteig cross-concourse, outer visual flank platforms, open-platform canopies, and friction buffers.
    """
    # Active Game Yard Platforms 1, 2, 3 (exact PLATFORM_TOP_Y = 0.96 m!)
    # Platform 1: player boarding platform (+X side, generous Zurich promenade out to +13.6 m)
    add_platform_deck(bm_asphalt, bm_stone, bm_tactile, 1.68, 13.60, -277.0, 34.5, coping_edges=('neg',), ramp_z0=True)
    # Platform 2: Island between Track 2 (-4.20) & Track 3 (-12.96)
    add_platform_deck(bm_asphalt, bm_stone, bm_tactile, -11.28, -5.88, -258.0, 34.5, coping_edges=('neg', 'pos'), ramp_z0=True)
    # Platform 3: Island between Track 4 (-17.16) & Track 5 (-25.72)
    add_platform_deck(bm_asphalt, bm_stone, bm_tactile, -24.04, -18.84, -238.0, 34.5, coping_edges=('neg', 'pos'), ramp_z0=True)

    # Querbahnsteig cross-platform concourse joining all platforms to the Wannerhalle portals (past terminusEndZ = 30.5!)
    add_quad_box(bm_stone, -59.0, 59.5, -0.65, PLATFORM_TOP_Y - 0.04, 31.6, 37.8)
    add_quad_box(bm_asphalt, -59.0, 59.5, PLATFORM_TOP_Y - 0.045, PLATFORM_TOP_Y, 31.6, 37.8)
    add_quad_box(bm_tactile, -33.0, 14.0, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 0.012, 31.8, 32.1)

    # Outer flank platforms under Naves 1, 4, 5 (visual multi-platform Zurich HB realism in aerial/exterior views)
    add_platform_deck(bm_asphalt, bm_stone, bm_tactile, -36.5, -32.2, -196.0, 34.5, coping_edges=('pos',), ramp_z0=True)
    add_platform_deck(bm_asphalt, bm_stone, bm_tactile, -58.5, -45.5, -162.0, 34.5, coping_edges=('pos',), ramp_z0=True)
    add_platform_deck(bm_asphalt, bm_stone, bm_tactile, 22.0, 34.0, -196.0, 34.5, coping_edges=('neg', 'pos'), ramp_z0=True)
    add_platform_deck(bm_asphalt, bm_stone, bm_tactile, 43.0, 58.8, -162.0, 34.5, coping_edges=('neg',), ramp_z0=True)

    # Open-platform glass & steel canopy extensions beyond Gleishalle (z in [-262, -158])
    add_open_canopy_run(bm_iron_gnd, bm_glass_oh, bm_glow_oh, 5.20, 2.30, 8.20, -262.0, -158.0, pitch=16.0)
    add_open_canopy_run(bm_iron_gnd, bm_glass_oh, bm_glow_oh, -8.58, -10.85, -6.30, -246.0, -158.0, pitch=16.0)
    add_open_canopy_run(bm_iron_gnd, bm_glass_oh, bm_glow_oh, -21.44, -23.60, -19.28, -226.0, -158.0, pitch=16.0)

    # Sculpted SBB Friction Buffer Stops on all 6 active tracks at terminusEndZ = 30.5 m
    for tx in ACTIVE_TRACK_XS:
        add_buffer_stop(bm_iron_gnd, bm_tactile, tx, TERMINUS_END_Z)


def build_furniture_and_signage(bm_furn_iron, bm_furn_glass, bm_furn_glow, bm_sign, uv_sign, bm_clock, uv_clock, bm_iron_oh):
    """
    SBB slatted benches, frameless glass windbreaks, ShopVille underpass stair kiosks,
    SBB cobalt-blue hanging signs, and SBB Mondaine station clocks.
    All resting platform furniture starts at exact PLATFORM_TOP_Y = 0.96 m!
    """
    # 1. SBB Slatted Benches (Platform 1, 2, 3)
    for bz in (-185.0, -135.0, -82.0, -40.0, -14.0, 6.0, 20.0):
        add_slatted_bench(bm_furn_iron, 5.65, bz, yaw_deg=0.0)
    for bz in (-145.0, -86.0, -22.0, 16.0):
        add_slatted_bench(bm_furn_iron, -8.58, bz, yaw_deg=0.0)
    for bz in (-120.0, -40.0, 10.0):
        add_slatted_bench(bm_furn_iron, -21.44, bz, yaw_deg=0.0)

    # 2. Frameless Glass Waiting Windbreaks (Platform 1 & 2)
    for wz in (-56.0, -112.0, -196.0):
        add_glass_windbreak(bm_furn_iron, bm_furn_glass, 5.65, wz, length_z=5.6, width_x=1.55)
    for wz in (-52.0, -118.0):
        add_glass_windbreak(bm_furn_iron, bm_furn_glass, -8.58, wz, length_z=5.2, width_x=1.40)

    # 3. ShopVille Underpass Stair / Escalator Kiosks (Platform 1 & 2)
    add_underpass_kiosk(bm_furn_iron, bm_furn_glass, bm_furn_glow, 8.60, -28.0, width_x=3.2, length_z=11.0)
    add_underpass_kiosk(bm_furn_iron, bm_furn_glass, bm_furn_glow, 8.60, -102.0, width_x=3.2, length_z=11.0)
    add_underpass_kiosk(bm_furn_iron, bm_furn_glass, bm_furn_glow, -8.58, -36.0, width_x=2.4, length_z=9.6)

    # 4. SBB Cobalt-Blue Hanging Platform & Sector Signs (both window-facing & platform-axis!)
    # Window-facing signs on Platform 1 (z = -17.5 and z = -1.5 sit cleanly in Car 02 / Car 01 window views!)
    for sz in (-124.0, -68.0, -34.0, -17.5, -1.5, 14.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron_oh, 5.20, 3.02, sz, width=2.45, height=0.58, rod_top_y=9.6, facing='x')
    # Cross-platform sector signs (directly readable in platform eye-level shot looking +Z!)
    for sz in (-42.0, -10.0, 18.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron_oh, 5.10, 4.05, sz, width=2.55, height=0.62, rod_top_y=9.6, facing='z')
    for sz in (-74.0, -18.0, 10.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron_oh, -8.58, 3.95, sz, width=2.35, height=0.58, rod_top_y=9.6, facing='z')

    # 5. SBB Mondaine Station Clocks (double-sided circular dials!)
    add_mondaine_clock(bm_clock, uv_clock, bm_iron_oh, 4.15, 3.95, 7.4, radius=0.46, rod_top_y=9.6, facing='z')
    add_mondaine_clock(bm_clock, uv_clock, bm_iron_oh, 4.15, 3.65, -14.2, radius=0.46, rod_top_y=9.6, facing='x')
    add_mondaine_clock(bm_clock, uv_clock, bm_iron_oh, -8.58, 4.05, 6.0, radius=0.46, rod_top_y=9.6, facing='z')
    # Monumental West Concourse Wall Clock Medallion facing down the Gleishalle
    add_mondaine_clock(bm_clock, uv_clock, bm_iron_oh, 2.0, 9.8, 34.10, radius=1.18, rod_top_y=None, facing='z')


def create_sockets(root):
    """Named socket_* Empties as the single coordinate source of truth for runtime wiring & CI."""
    sock_grp = make_group('station_sockets', (0.0, 0.0, 0.0), parent=root)

    # Signage sockets
    make_socket('socket_sign_0', (3.95, 3.85, 0.6), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_station_sign'})
    make_socket('socket_sign_1', (3.95, 3.85, 14.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_station_sign'})
    make_socket('socket_sign_2', (-8.58, 3.95, 10.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_sector_sign'})

    # Mondaine clock sockets
    make_socket('socket_clock_0', (4.15, 4.10, 7.4), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_mondaine'})
    make_socket('socket_clock_1', (-8.58, 4.10, 6.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_mondaine'})

    # Departure board socket
    make_socket('socket_departure_board_0', (5.10, 4.15, 18.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_departure'})

    # Permanent 2-PointLight canopy pool sockets (strictly <= 2!)
    make_socket('socket_canopy_light_0', (4.35, 4.60, -17.0), parent=sock_grp, extras={'kind': 'canopy_light'})
    make_socket('socket_canopy_light_1', (4.35, 4.60, 10.0), parent=sock_grp, extras={'kind': 'canopy_light'})

    # Permanent 4-instance animated traveler pool sockets (exact PLATFORM_TOP_Y = 0.96 m!)
    make_socket('socket_traveler_0', (3.95, PLATFORM_TOP_Y, -16.2), rot_y=-1.45, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_1', (4.85, PLATFORM_TOP_Y, -4.5), rot_y=-1.65, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_2', (3.85, PLATFORM_TOP_Y, 12.5), rot_y=-1.25, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_3', (-7.45, PLATFORM_TOP_Y, -4.0), rot_y=1.45, parent=sock_grp, extras={'kind': 'traveler'})

    # Ground footprint corner sockets (for exclusion & CI bounds audit)
    make_socket('socket_ground_footprint_0', (-64.0, 0.0, -284.0), parent=sock_grp)
    make_socket('socket_ground_footprint_1', (65.0, 0.0, -284.0), parent=sock_grp)
    make_socket('socket_ground_footprint_2', (65.0, 0.0, 167.0), parent=sock_grp)
    make_socket('socket_ground_footprint_3', (-64.0, 0.0, 167.0), parent=sock_grp)


def build_zurich_hb(out_path):
    reset_scene()
    mats = get_station_materials()
    root = make_group('ZurichHB_HeroRoot')
    grp_struct = make_group('hero_structure', parent=root)
    grp_detail = make_group('hero_detail', parent=root)

    # Pre-bucketed bmeshes -> guarantees <= 10 draw calls AND exact overhead/furniture separation!
    bm_sand = bmesh.new()
    bm_stone = bmesh.new()
    bm_asphalt = bmesh.new()
    bm_slate = bmesh.new()
    bm_iron = bmesh.new()
    bm_glass = bmesh.new()
    bm_glow = bmesh.new()
    bm_tactile = bmesh.new()

    # Detail furniture bmeshes (checked directly by CI for minY == PLATFORM_TOP_Y = 0.96 m!)
    bm_furn_iron = bmesh.new()

    # UV-mapped live CanvasTexture signage & clocks
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.verify()

    build_headhouse(bm_sand, bm_stone, bm_slate, bm_glass, bm_glow, bm_iron)
    build_gleishalle(bm_iron, bm_stone, bm_iron, bm_glass, bm_slate, bm_glow)
    build_platforms_and_canopies(bm_asphalt, bm_stone, bm_tactile, bm_iron, bm_iron, bm_glass, bm_glow)
    build_furniture_and_signage(bm_furn_iron, bm_glass, bm_glow, bm_sign, uv_sign, bm_clock, uv_clock, bm_iron)

    # Merge warm sandstone & cool granite stone with vertex color tinting -> 1 draw call for all masonry!
    bm_masonry = merge_bmeshes_with_colors([
        (bm_sand, (1.00, 0.94, 0.80, 1.0)),   # Sunlit 1871 Swiss sandstone (#cdbf9f over mineral PBR)
        (bm_stone, (0.68, 0.66, 0.63, 1.0)),  # Dressed granite plinths, coping & Bahnhofplatz paving
    ])

    # Finalize structural meshes (7 draw calls)
    finish_bm_mesh('headhouse_and_plinth_stone', bm_masonry, mats['sandstone_warm'], grp_struct, uv_scale=0.35)
    finish_bm_mesh('platforms_asphalt', bm_asphalt, mats['asphalt_platform'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('roofs_and_haunches_slate', bm_slate, mats['roof_slate'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('gleishalle_and_canopies_iron', bm_iron, mats['iron_dark'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('skylights_and_canopies_glass', bm_glass, mats['glass_canopy'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('windows_and_luminaires_glow', bm_glow, mats['window_glow'], grp_struct, uv_scale=0.40)
    finish_bm_mesh('platforms_safety_tactile', bm_tactile, mats['safety_tactile'], grp_struct, uv_scale=0.50)

    # Finalize detail furniture & live CanvasTexture meshes (3 draw calls -> 10 draw calls total!)
    finish_bm_mesh('furniture_benches_kiosks', bm_furn_iron, mats['iron_dark'], grp_detail, uv_scale=0.60)
    finish_bm_mesh('sbb_station_signs', bm_sign, mats['sign_board'], grp_detail, uv_mode='keep')
    finish_bm_mesh('sbb_mondaine_clocks', bm_clock, mats['clock_face'], grp_detail, uv_mode='keep')

    create_sockets(root)
    export_glb(out_path, merge_by_material=False)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..', 'public', 'stations', 'zurich-hb.hero.glb'))
    build_zurich_hb(out)
