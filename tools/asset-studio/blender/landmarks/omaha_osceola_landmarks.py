"""Dedicated per-leg California Zephyr / BNSF Omaha & Creston Subdivision landmarks (Omaha <-> Osceola).

Generates Meshopt-ready GLBs directly into src/generated/lines/omaha-osceola/landmarks/:
  1. platte-river-rail-bridge.glb          -- 452 m BNSF Omaha Subdivision Platte River rail bridge near
                                              La Platte / Oreapolis, NE (pastM 25747): 110 m riveted steel
                                              Warren through-truss over the main south channel (25877 m) +
                                              long steel deck plate-girder viaduct across the braided Platte
                                              sandbars on battered concrete piers
  2. plattsmouth-missouri-river-bridge.glb -- 512 m iconic BNSF Plattsmouth Missouri River Rail Bridge (2013)
                                              linking Plattsmouth, NE & Pacific Junction, IA (pastM 35521,
                                              photo-verified via File:Plattsmouth_Railroad_Bridge.jpg):
                                              122 m (400 ft) weathering Cor-Ten steel curved-top Camelback/
                                              Parker through-truss main navigation span centered over the
                                              Missouri River channel (35439 m), deep weathering-steel deck
                                              plate-girder approaches, and twin-column concrete piers with
                                              heavy pier caps
  3. east-nishnabotna-river-bridge.glb     -- 146 m riveted BNSF Creston Subdivision steel Warren through-truss
                                              & plate-girder bridge over East Nishnabotna River at Red Oak, IA
                                              (pastM 93150)
  4. west-nodaway-river-bridge.glb         -- 128 m riveted BNSF Creston Subdivision steel Warren through-truss
                                              & plate-girder bridge over West Nodaway River near Villisca, IA
                                              (pastM 116755)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Omaha -> Plattsmouth -> Osceola)
  +X = left of rail (+flatLeft, N/E side)
  -X = right of rail (-flatLeft, S/W side; Track 2 at x = -4.20 m)
  +Y = up (0 at railhead for anchor='rail'; deck <= -1.05 m, overhead portals >= +10.2 m)
"""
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


def add_warren_truss_span(bm_steel, x_left, x_right, za, zb, y_top=10.8, panels=8, curved_top=False, arch_rise=3.4):
    """Double-track Warren/Camelback through-truss clearing Track 1 (0) and Track 2 (-4.20)."""
    length = zb - za
    dz = length / panels

    def top_y(i):
        if not curved_top:
            return y_top
        u = (i / panels) * 2.0 - 1.0
        return y_top + arch_rise * (1.0 - 0.72 * u * u)

    for xs in (x_left + 0.35, x_right - 0.35):
        box(bm_steel, xs - 0.32, xs + 0.32, -2.05, 1.52, za, zb)
        add_beam_between(bm_steel, (xs, 1.48, za), (xs, top_y(1), za + dz), 0.56, 0.56)
        add_beam_between(bm_steel, (xs, top_y(panels - 1), zb - dz), (xs, 1.48, zb), 0.56, 0.56)
        for i in range(1, panels - 1):
            z0 = za + i * dz
            z1 = za + (i + 1) * dz
            add_beam_between(bm_steel, (xs, top_y(i), z0), (xs, top_y(i + 1), z1), 0.52, 0.52)
        for i in range(1, panels):
            zi = za + i * dz
            add_beam_between(bm_steel, (xs, 1.48, zi), (xs, top_y(i), zi), 0.28, 0.28)
            if i < panels - 1:
                z_next = za + (i + 1) * dz
                if i % 2 == 1:
                    add_beam_between(bm_steel, (xs, 1.48, zi), (xs, top_y(i + 1), z_next), 0.26, 0.26)
                else:
                    add_beam_between(bm_steel, (xs, top_y(i), zi), (xs, 1.48, z_next), 0.26, 0.26)

    for i in range(1, panels):
        zi = za + i * dz
        yt = top_y(i)
        add_beam_between(bm_steel, (x_right - 0.35, yt, zi), (x_left + 0.35, yt, zi), 0.34, 0.34)
        add_beam_between(bm_steel, (x_right - 0.35, yt - 1.20, zi), (x_left + 0.35, yt - 1.20, zi), 0.22, 0.22)
        if i < panels - 1:
            z_next = za + (i + 1) * dz
            yt_n = top_y(i + 1)
            add_beam_between(bm_steel, (x_right - 0.35, yt, zi), (x_left + 0.35, yt_n, z_next), 0.16, 0.16)
            add_beam_between(bm_steel, (x_left + 0.35, yt, zi), (x_right - 0.35, yt_n, z_next), 0.16, 0.16)


def add_twin_column_pier(bm_conc, x_left, x_right, z_center, pier_depth=22.0, half_z=1.7, cap_y=-3.10):
    """Photo-verified 2013 BNSF Plattsmouth twin-column concrete pier with heavy rectangular pier cap & base plinth."""
    # Heavy concrete pier cap supporting steel girders/truss bearings
    box(bm_conc, x_right - 2.2, x_left + 2.2, cap_y - 1.35, cap_y + 0.15, z_center - half_z - 0.35, z_center + half_z + 0.35)
    # Twin robust cylindrical/octagonal-style concrete pier columns
    cx_l = x_left - 0.4
    cx_r = x_right + 0.4
    for cx in (cx_l, cx_r):
        box(bm_conc, cx - 1.25, cx + 1.25, -pier_depth + 5.0, cap_y - 1.30, z_center - half_z * 0.85, z_center + half_z * 0.85)
    # Solid lower river-ice cutwater base pedestal
    box(bm_conc, x_right - 2.4, x_left + 2.4, -pier_depth, -pier_depth + 6.5, z_center - half_z * 1.05, z_center + half_z * 1.05)


def add_river_pier(bm_conc, x_left, x_right, z_center, pier_depth=18.0, half_z=1.75, cap_y=-2.0):
    """Battered concrete river pier with upstream/downstream cutwater noses."""
    box(bm_conc, x_right - 1.7, x_left + 1.7, -pier_depth, cap_y, z_center - half_z, z_center + half_z)
    box(bm_conc, x_right - 2.1, x_left + 2.1, cap_y - 0.65, cap_y + 0.15, z_center - half_z - 0.35, z_center + half_z + 0.35)
    box(bm_conc, x_left + 1.7, x_left + 3.0, -pier_depth, cap_y - 0.75, z_center - half_z * 0.62, z_center + half_z * 0.62)
    box(bm_conc, x_right - 3.0, x_right - 1.7, -pier_depth, cap_y - 0.75, z_center - half_z * 0.62, z_center + half_z * 0.62)


def add_plate_girder_approach(bm_steel, x_left, x_right, za, zb, y_bot=-3.40, y_top=1.42, stiff_step=7.5):
    """Riveted/welded steel deck plate-girder approach span with top/bottom flanges and vertical web stiffeners."""
    for xs in (x_left + 0.22, x_right - 0.22):
        box(bm_steel, xs - 0.28, xs + 0.28, y_bot, y_top, za, zb)
        box(bm_steel, xs - 0.44, xs + 0.44, y_top - 0.12, y_top + 0.08, za, zb)
        box(bm_steel, xs - 0.44, xs + 0.44, y_bot - 0.10, y_bot + 0.10, za, zb)
        zc = za + stiff_step * 0.5
        while zc < zb - 2.0:
            box(bm_steel, xs - 0.36, xs + 0.36, y_bot + 0.06, y_top - 0.06, zc - 0.12, zc + 0.12)
            zc += stiff_step


def build_plattsmouth_missouri_river_bridge(out_path: Path):
    """296 m iconic BNSF Plattsmouth Missouri River Rail Bridge (2013) centered at pastM 35440.

    Photo-verified against File:Plattsmouth_Railroad_Bridge.jpg, sized to the straight Missouri River
    navigation & channel crossing [35292..35588] so both abutments sit squarely on the banks before
    the east-bank curve toward Karns Road / Pacific Junction:
      - Main 122 m (400 ft) weathering Cor-Ten steel curved-top Camelback/Parker through-truss span
        spanning [-61 .. +61] (pastM 35379..35501, squarely centered over Missouri River channel 35439!)
      - West Nebraska bluff plate-girder approach [-148 .. -61] (2 spans on twin-column concrete pier)
      - East Iowa bank plate-girder approach [+61 .. +148] (2 spans on twin-column concrete pier)
      - Concrete bank abutments anchored cleanly into both banks
    """
    reset_scene()
    root = make_group("Plattsmouth_Missouri_River_Bridge")
    mat_corten = make_pbr_material("PMRB_CortenSteel", "#763f24", roughness=0.72, metallic=0.44)
    mat_conc = make_pbr_material("PMRB_Concrete", "#a6a094", roughness=0.86)
    mat_deck = make_pbr_material("PMRB_Deck", "#48443f", roughness=0.88)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.85, -8.05
    z_min, z_max = -148.0, 148.0
    truss_za, truss_zb = -61.0, 61.0

    # Ballast/tie deck strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -2.05, -1.05, z_min, z_max)

    # 1. Main 122 m (400 ft) weathering Cor-Ten steel curved-top Camelback/Parker through-truss span!
    add_warren_truss_span(bm_steel, x_left, x_right, truss_za, truss_zb, y_top=12.6, panels=10, curved_top=True, arch_rise=4.2)
    add_river_pier(bm_conc, x_left + 0.9, x_right - 0.9, truss_za, pier_depth=24.0, half_z=3.0, cap_y=-2.05)
    add_river_pier(bm_conc, x_left + 0.9, x_right - 0.9, truss_zb, pier_depth=24.0, half_z=3.0, cap_y=-2.05)

    # 2. West Nebraska bluff deep weathering-steel deck plate-girder approach [-148 .. -61]
    add_plate_girder_approach(bm_steel, x_left, x_right, z_min, truss_za, y_bot=-3.40, y_top=1.42, stiff_step=8.0)
    add_twin_column_pier(bm_conc, x_left, x_right, -104.0, pier_depth=22.0, half_z=1.65, cap_y=-3.35)

    # 3. East Iowa bank deep weathering-steel deck plate-girder approach [+61 .. +148]
    add_plate_girder_approach(bm_steel, x_left, x_right, truss_zb, z_max, y_bot=-3.40, y_top=1.42, stiff_step=8.0)
    add_twin_column_pier(bm_conc, x_left, x_right, 104.0, pier_depth=22.0, half_z=1.65, cap_y=-3.35)

    # 4. Concrete bank abutments seated cleanly at both riverbanks
    for za, zb in ((z_min - 5.5, z_min + 1.5), (z_max - 1.5, z_max + 5.5)):
        box(bm_conc, x_right - 2.8, x_left + 2.8, -22.0, -0.95, za, zb)

    finish_bm_mesh("PMRB_CortenSteel", bm_steel, mat_corten, root, uv_scale=1.0)
    finish_bm_mesh("PMRB_ConcretePiers", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("PMRB_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_platte_river_rail_bridge(out_path: Path):
    """452 m BNSF Omaha Subdivision Platte River Rail Bridge near La Platte / Oreapolis, NE (pastM 25747).

    Spans [25521..25973] across the wide braided Platte River valley:
      - North braided sandbar steel deck plate-girder viaduct [-226 .. +75] on battered concrete piers
      - Main 110 m riveted steel Warren through-truss [+75 .. +185] centered over the active south channel (25877 m!)
      - South abutment deck girder approach [+185 .. +226]
    """
    reset_scene()
    root = make_group("Platte_River_Rail_Bridge")
    mat_steel = make_pbr_material("PRRB_Steel", "#4e4944", roughness=0.66, metallic=0.48)
    mat_conc = make_pbr_material("PRRB_Concrete", "#969084", roughness=0.88)
    mat_deck = make_pbr_material("PRRB_Deck", "#46423d", roughness=0.88)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.80, -8.00
    z_min, z_max = -226.0, 226.0
    truss_za, truss_zb = 75.0, 185.0

    # Ballast deck strictly below sleepers
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.95, -1.05, z_min, z_max)

    # 1. Main 110 m riveted steel Warren through-truss over the active south Platte channel
    add_warren_truss_span(bm_steel, x_left, x_right, truss_za, truss_zb, y_top=10.8, panels=8, curved_top=False)
    add_river_pier(bm_conc, x_left + 0.6, x_right - 0.6, truss_za, pier_depth=20.0, half_z=2.2, cap_y=-1.95)
    add_river_pier(bm_conc, x_left + 0.6, x_right - 0.6, truss_zb, pier_depth=20.0, half_z=2.2, cap_y=-1.95)

    # 2. North braided-channel & south deck plate-girder approaches
    add_plate_girder_approach(bm_steel, x_left, x_right, z_min, truss_za, y_bot=-3.30, y_top=1.38, stiff_step=8.5)
    add_plate_girder_approach(bm_steel, x_left, x_right, truss_zb, z_max, y_bot=-3.30, y_top=1.38, stiff_step=8.5)
    for pz in (-185.0, -142.0, -98.0, -55.0, -12.0, 32.0):
        add_river_pier(bm_conc, x_left, x_right, pz, pier_depth=18.0, half_z=1.65, cap_y=-3.25)

    # 3. Concrete shore abutments
    for za, zb in ((z_min - 5.0, z_min + 1.5), (z_max - 1.5, z_max + 5.0)):
        box(bm_conc, x_right - 2.6, x_left + 2.6, -18.0, -0.95, za, zb)

    finish_bm_mesh("PRRB_Steel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("PRRB_ConcretePiers", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("PRRB_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_river_viaduct_with_truss(
    out_path: Path,
    group_name: str,
    prefix: str,
    total_len: float,
    truss_len: float,
    pier_depth: float,
    steel_hex: str,
):
    """Multi-span BNSF river bridge: central Warren through-truss over channel + short bank plate-girder approaches."""
    reset_scene()
    root = make_group(group_name)
    mat_steel = make_pbr_material(f"{prefix}_Steel", steel_hex, roughness=0.64, metallic=0.50)
    mat_conc = make_pbr_material(f"{prefix}_Concrete", "#928d82", roughness=0.88)
    mat_deck = make_pbr_material(f"{prefix}_Deck", "#494540", roughness=0.88)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.75, -7.95
    z_min, z_max = -0.5 * total_len, 0.5 * total_len
    tz_min, tz_max = -0.5 * truss_len, 0.5 * truss_len

    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.90, -1.05, z_min, z_max)
    add_warren_truss_span(bm_steel, x_left, x_right, tz_min, tz_max, y_top=10.6, panels=8, curved_top=False)
    add_river_pier(bm_conc, x_left, x_right, tz_min, pier_depth=pier_depth, half_z=2.0, cap_y=-1.90)
    add_river_pier(bm_conc, x_left, x_right, tz_max, pier_depth=pier_depth, half_z=2.0, cap_y=-1.90)

    for za, zb in ((z_min, tz_min), (tz_max, z_max)):
        if zb - za < 4.0:
            continue
        add_plate_girder_approach(bm_steel, x_left, x_right, za, zb, y_bot=-3.40, y_top=1.42, stiff_step=7.0)

    for za, zb in ((z_min - 5.0, z_min + 1.2), (z_max - 1.2, z_max + 5.0)):
        box(bm_conc, x_right - 2.6, x_left + 2.6, -pier_depth, -0.95, za, zb)

    finish_bm_mesh(f"{prefix}_Steel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh(f"{prefix}_ConcretePiers", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh(f"{prefix}_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_plattsmouth_highway_bridge(out_path: Path):
    """444 m historic 1929 Plattsmouth Missouri River Highway Bridge (former US-34 / CR L35) at pastM 35467, lat +77.2 m.

    Photo- & elevation-verified against the real 1929 steel cantilevered through-truss highway bridge
    running parallel ~77 m south of the BNSF Plattsmouth Rail Bridge across the Missouri River,
    calibrated directly against UnifiedWorldSurface at lat +77.2 m (relative to railY(35467) = 321.03 m):
      - Missouri River water surface = -1.83 m, riverbed = -27.5 m
      - West Nebraska bluff abutment (z = -220 m == pastM 35247): deck meets Livingston Rd flush at y = +7.95 m
      - Main 123 m (402 ft) riveted steel cantilevered through-truss navigation span (z = -112 .. +11 m == pastM 35355..35478)
        at y = +7.35 m (+9.18 m clear above Missouri River water surface -1.83 m!)
      - East Iowa steel plate-girder approach viaduct (z = +11 .. +220 m == pastM 35478..35687)
        descending smoothly (~4.0% grade) to meet Lambert Ave flush at y = -1.10 m on the Iowa bank
      - Tall battered concrete river piers rising ~8.5 m cleanly out of the water and anchored below riverbed (-32 m)
    """
    reset_scene()
    root = make_group("Plattsmouth_Highway_Bridge")
    mat_steel = make_pbr_material("PHB_Steel", "#586066", roughness=0.58, metallic=0.52)
    mat_conc = make_pbr_material("PHB_Concrete", "#a29d92", roughness=0.86)
    mat_deck = make_pbr_material("PHB_AsphaltDeck", "#3d4044", roughness=0.88)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    # Smooth longitudinal deck height y(z) relative to railY(35467) = 321.03 m (water surface = -1.83 m):
    # z = -220 (pastM 35247, NE bluff Livingston Rd): y = +7.95 m (flush with terrain +7.88 m!)
    # z = -112 (west main truss pier):                y = +7.35 m (+9.18 m above Missouri River water!)
    # z =  +11 (east main truss pier):                y = +7.35 m (+9.18 m above Missouri River water!)
    # z = +220 (pastM 35687, IA bank Lambert Ave):    y = -1.10 m (flush with terrain -1.27 m!)
    knots = [(-224.0, 8.15), (-220.0, 7.95), (-112.0, 7.35), (11.0, 7.35), (220.0, -1.10), (224.0, -1.26)]

    def deck_y(z):
        if z <= knots[0][0]:
            return knots[0][1]
        for (z0, y0), (z1, y1) in zip(knots, knots[1:]):
            if z <= z1:
                t = (z - z0) / (z1 - z0)
                return y0 + (y1 - y0) * t
        return knots[-1][1]

    half_w = 4.0  # 2-lane highway bridge (7.0 m roadway + 0.5 m curbs each side)
    # 1. Segmented sloped asphalt deck + concrete curbs + steel guardrails along full 448 m span
    seg_zs = [(-224.0 + i * (448.0 / 36.0)) for i in range(37)]
    for za, zb in zip(seg_zs, seg_zs[1:]):
        ya, yb = deck_y(za), deck_y(zb)
        # Roadway slab (asphalt top + deck thickness 0.65 m)
        add_beam_between(bm_deck, (0.0, ya - 0.32, za), (0.0, yb - 0.32, zb), half_w * 2.0, 0.64)
        # Left & right raised bridge curbs + top rail bar
        for sx in (-half_w + 0.18, half_w - 0.18):
            add_beam_between(bm_conc, (sx, ya + 0.12, za), (sx, yb + 0.12, zb), 0.36, 0.24)
            add_beam_between(bm_steel, (sx, ya + 0.92, za), (sx, yb + 0.92, zb), 0.14, 0.14)
            add_beam_between(bm_steel, (sx, ya + 0.54, za), (sx, yb + 0.54, zb), 0.10, 0.10)
            box(bm_steel, sx - 0.08, sx + 0.08, ya + 0.12, ya + 0.98, za - 0.08, za + 0.08)

    # 2. Main 123 m cantilevered through-truss span (z = -112 .. +11, 10 panels)
    tz0, tz1 = -112.0, 11.0
    panels = 10
    dz = (tz1 - tz0) / panels

    def truss_top_y(i):
        zi = tz0 + i * dz
        base = deck_y(zi)
        # Classic 1929 cantilevered through-truss silhouette: tall tower peaks over piers + graceful arch center
        u = (i / panels) * 2.0 - 1.0
        h = 9.2 + 4.4 * (1.0 - 0.68 * u * u)
        return base + h

    for sx in (-half_w - 0.28, half_w + 0.28):
        add_beam_between(bm_steel, (sx, deck_y(tz0) - 0.4, tz0), (sx, deck_y(tz1) - 0.4, tz1), 0.46, 0.72)
        add_beam_between(bm_steel, (sx, deck_y(tz0), tz0), (sx, truss_top_y(1), tz0 + dz), 0.44, 0.44)
        add_beam_between(bm_steel, (sx, truss_top_y(panels - 1), tz1 - dz), (sx, deck_y(tz1), tz1), 0.44, 0.44)
        for i in range(1, panels - 1):
            z0, z1 = tz0 + i * dz, tz0 + (i + 1) * dz
            add_beam_between(bm_steel, (sx, truss_top_y(i), z0), (sx, truss_top_y(i + 1), z1), 0.42, 0.42)
        for i in range(1, panels):
            zi = tz0 + i * dz
            add_beam_between(bm_steel, (sx, deck_y(zi), zi), (sx, truss_top_y(i), zi), 0.26, 0.26)
            if i < panels - 1:
                zn = tz0 + (i + 1) * dz
                if i % 2 == 1:
                    add_beam_between(bm_steel, (sx, deck_y(zi), zi), (sx, truss_top_y(i + 1), zn), 0.24, 0.24)
                else:
                    add_beam_between(bm_steel, (sx, truss_top_y(i), zi), (sx, deck_y(zn), zn), 0.24, 0.24)
    # Overhead sway portals & top lateral bracing
    for i in range(1, panels):
        zi = tz0 + i * dz
        yt = truss_top_y(i)
        add_beam_between(bm_steel, (-half_w - 0.28, yt, zi), (half_w + 0.28, yt, zi), 0.30, 0.30)
        add_beam_between(bm_steel, (-half_w - 0.28, yt - 1.1, zi), (half_w + 0.28, yt - 1.1, zi), 0.20, 0.20)
        if i < panels - 1:
            zn = tz0 + (i + 1) * dz
            ytn = truss_top_y(i + 1)
            add_beam_between(bm_steel, (-half_w - 0.28, yt, zi), (half_w + 0.28, ytn, zn), 0.14, 0.14)
            add_beam_between(bm_steel, (half_w + 0.28, yt, zi), (-half_w - 0.28, ytn, zn), 0.14, 0.14)

    # 3. West & East steel deck plate-girder approach spans beneath the deck
    for za, zb in ((-220.0, tz0), (tz1, 220.0)):
        ya, yb = deck_y(za), deck_y(zb)
        for sx in (-half_w + 0.75, half_w - 0.75):
            add_beam_between(bm_steel, (sx, ya - 1.45, za), (sx, yb - 1.45, zb), 0.42, 2.05)

    # 4. Tall battered concrete river piers with ice-cutwater pedestals grounded deep below riverbed (-32 m)
    for pz, hz, main in ((-166.0, 1.5, False), (tz0, 2.5, True), (tz1, 2.5, True), (64.0, 1.5, False), (116.0, 1.5, False), (168.0, 1.5, False)):
        cap_top = deck_y(pz) - (0.65 if main else 2.40)
        w_cap = half_w + (1.4 if main else 0.9)
        box(bm_conc, -w_cap, w_cap, cap_top - 1.2, cap_top + 0.05, pz - hz - 0.3, pz + hz + 0.3)
        for cx in (-half_w + 1.1, half_w - 1.1):
            box(bm_conc, cx - 1.0, cx + 1.0, -32.0, cap_top - 1.15, pz - hz * 0.85, pz + hz * 0.85)
        box(bm_conc, -w_cap - 0.4, w_cap + 0.4, -32.0, -2.6, pz - hz * 1.15, pz + hz * 1.15)

    # 5. Concrete bank abutments seated cleanly at Nebraska west bluff (-220) and Iowa east bank (+220)
    for az in (-220.0, 220.0):
        ay = deck_y(az)
        box(bm_conc, -half_w - 1.4, half_w + 1.4, ay - 16.0, ay - 0.15, az - 4.0, az + 4.0)

    finish_bm_mesh("PHB_SteelTruss", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("PHB_ConcretePiers", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("PHB_AsphaltDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def main(out_dir: str):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    # 1. Platte River Rail Bridge (452 m, pastM 25747)
    build_platte_river_rail_bridge(out / "platte-river-rail-bridge.raw.glb")
    # 2. Plattsmouth Missouri River Rail Bridge (512 m, pastM 35521)
    build_plattsmouth_missouri_river_bridge(out / "plattsmouth-missouri-river-bridge.raw.glb")
    # 2b. Plattsmouth Missouri River Highway Bridge (423 m historic 1929 truss, pastM 35467, lat +75 m)
    build_plattsmouth_highway_bridge(out / "plattsmouth-highway-bridge.raw.glb")
    # 3. East Nishnabotna River Bridge at Red Oak, IA (146 m, pastM 93150)
    build_river_viaduct_with_truss(
        out / "east-nishnabotna-river-bridge.raw.glb",
        "East_Nishnabotna_River_Bridge",
        "ENRB",
        total_len=146.0,
        truss_len=88.0,
        pier_depth=17.0,
        steel_hex="#4b4742",
    )
    # 4. West Nodaway River Bridge near Villisca, IA (128 m, pastM 116755)
    build_river_viaduct_with_truss(
        out / "west-nodaway-river-bridge.raw.glb",
        "West_Nodaway_River_Bridge",
        "WNRB",
        total_len=128.0,
        truss_len=78.0,
        pier_depth=16.0,
        steel_hex="#464b50",
    )


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1])
