"""Dedicated per-leg California Zephyr / BNSF Ottumwa Subdivision landmarks (Osceola <-> Galesburg).

Generates Meshopt-ready GLBs directly into src/generated/lines/osceola-galesburg/landmarks/:
  1. des-moines-river-viaduct.glb          -- 154 m riveted BNSF steel Warren through-truss & plate-girder
                                              river bridge centered squarely over Des Moines River (pastM 121546)
  2. skunk-river-bridge.glb                -- 136 m riveted BNSF steel Warren through-truss & plate-girder
                                              river bridge centered squarely over Skunk River (pastM 193736)
  3. burlington-mississippi-lift-bridge.glb -- 254 m iconic BNSF Bridge 204.66 (2010-2012) weathering Cor-Ten
                                              steel vertical-lift bridge over a shortened Mississippi
                                              River channel at Burlington IA (pastM 249124): 110 m modeled
                                              curved-top Warren vertical-lift main span with central
                                              machinery house, twin 40 m vertical-lift sheave towers, twin
                                              shortened fixed Warren through-truss east channel spans, west plate-girder
                                              approach, and battered concrete river piers with cutwaters
                                              (photo-verified via File:Burlington_Lift_Span_Open.JPG)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Osceola -> Galesburg)
  +X = left of rail (+flatLeft, N side)
  -X = right of rail (-flatLeft, S side; Track 2 at x = -4.20 m)
  +Y = up (0 at railhead for anchor='rail'; deck <= -1.05 m, overhead portals >= +9.6 m)
"""
from math import cos, pi, sin
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from landmarks.bridge_sections import section_deck
from station_common import (
    add_beam_between,
    add_quad_box as box,
    export_glb,
    finish_bm_mesh,
    make_group,
    make_pbr_material,
    reset_scene,
)


def add_warren_truss_span(bm_steel, x_left, x_right, za, zb, y_top=10.8, panels=8):
    """Add a double-track Warren through-truss span clearing Track 1 (0) and Track 2 (-4.20)."""
    length = zb - za
    dz = length / panels

    for xs in (x_left + 0.35, x_right - 0.35):
        box(bm_steel, xs - 0.30, xs + 0.30, -1.95, 1.48, za, zb)
        add_beam_between(bm_steel, (xs, 1.45, za), (xs, y_top, za + dz), 0.50, 0.50)
        add_beam_between(bm_steel, (xs, y_top, zb - dz), (xs, 1.45, zb), 0.50, 0.50)
        for i in range(1, panels - 1):
            z0 = za + i * dz
            z1 = za + (i + 1) * dz
            add_beam_between(bm_steel, (xs, y_top, z0), (xs, y_top, z1), 0.46, 0.46)
        for i in range(1, panels):
            zi = za + i * dz
            add_beam_between(bm_steel, (xs, 1.45, zi), (xs, y_top, zi), 0.26, 0.26)
            if i < panels - 1:
                z_next = za + (i + 1) * dz
                if i % 2 == 1:
                    add_beam_between(bm_steel, (xs, 1.45, zi), (xs, y_top, z_next), 0.24, 0.24)
                else:
                    add_beam_between(bm_steel, (xs, y_top, zi), (xs, 1.45, z_next), 0.24, 0.24)

    for i in range(1, panels):
        zi = za + i * dz
        add_beam_between(bm_steel, (x_right - 0.35, y_top, zi), (x_left + 0.35, y_top, zi), 0.32, 0.32)
        add_beam_between(bm_steel, (x_right - 0.35, y_top - 1.15, zi), (x_left + 0.35, y_top - 1.15, zi), 0.20, 0.20)


def add_river_pier(bm_conc, x_left, x_right, z_center, pier_depth=18.0, half_z=1.8, cap_y=-1.95):
    """Battered concrete river pier with upstream/downstream cutwater noses."""
    box(bm_conc, x_right - 1.7, x_left + 1.7, -pier_depth, cap_y, z_center - half_z, z_center + half_z)
    box(bm_conc, x_right - 2.1, x_left + 2.1, cap_y - 0.65, cap_y + 0.15, z_center - half_z - 0.35, z_center + half_z + 0.35)
    box(bm_conc, x_left + 1.7, x_left + 3.0, -pier_depth, cap_y - 0.75, z_center - half_z * 0.62, z_center + half_z * 0.62)
    box(bm_conc, x_right - 3.0, x_right - 1.7, -pier_depth, cap_y - 0.75, z_center - half_z * 0.62, z_center + half_z * 0.62)


def plate_x(bm, x0, x1, profile):
    """Extrude a counterclockwise (z, y) outline across the bridge."""
    left, right = [[bm.verts.new((x, y, z)) for z, y in profile] for x in (x0, x1)]
    bm.faces.new(left)
    bm.faces.new(right[::-1])
    for i in range(len(profile)):
        bm.faces.new((left[i - 1], right[i - 1], right[i], left[i]))


def walkway(bm, x, y, za, zb, bays):
    """Two slender horizontal rails along the outer edge of a service walk."""
    for h in (0.55, 1.1):
        box(bm, x - 0.035, x + 0.035, y + h - 0.035, y + h + 0.035, za, zb)
    for i in range(bays + 1):
        z = za + (zb - za) * i / bays
        box(bm, x - 0.045, x + 0.045, y, y + 1.13, z - 0.045, z + 0.045)


def burlington_truss(steel, iron, za, zb, panels, lift=False):
    """Warren panels with paired gusset plates, top wind bracing and a low open edge."""
    # Twelve panels in the movable span. The two abbreviated fixed spans keep
    # the existing river footprint, with the same approximate panel pitch.
    span = zb - za
    xs = (-8.4, 4.2)
    stations = [za + span * i / panels for i in range(panels + 1)]
    heights = [12.8 + 5.6 * sin(pi * i / panels) if lift else 11.6 for i in range(panels + 1)]
    for side, x in zip((-1, 1), xs):
        box(steel, x - 0.3, x + 0.3, -1.95, 0.18, za, zb)
        box(steel, x - 0.43, x + 0.43, 0.14, 0.3, za, zb)
        walkway(iron, x + side * 0.31, 0.3, za + 0.1, zb - 0.1, panels * 3)
        for i, (z, h) in enumerate(zip(stations, heights)):
            # Lower-chord joint. Inboard heads at window height emphasize the
            # bolted corners as the train passes close to either truss.
            if 0 < i < panels:
                box(steel, x - 0.16, x + 0.16, 0.22, h, z - 0.16, z + 0.16)
                half = 1.25 if i % 2 == 0 else 0.57
                for face in (-1, 1):
                    xp = x + face * 0.31
                    plate_x(
                        steel,
                        xp - 0.055,
                        xp + 0.055,
                        [
                            (z - half, -0.6),
                            (z + half, -0.6),
                            (z + half, 0.8),
                            (z + 0.43, 1.65),
                            (z - 0.43, 1.65),
                            (z - half, 0.8),
                        ],
                    )
                for dz in (-0.32, 0.32):
                    for y in (0.5, 0.9, 1.3):
                        xp = x - side * 0.39
                        box(iron, xp - 0.045, xp + 0.045, y - 0.046, y + 0.046, z + dz - 0.046, z + dz + 0.046)
                if i % 2:
                    plate_x(
                        steel,
                        x - 0.33,
                        x + 0.33,
                        [(z - 0.68, h - 1.8), (z + 0.68, h - 1.8), (z + 1.32, h + 0.12), (z - 1.32, h + 0.12)],
                    )
            if i == panels:
                continue
            zn, hn = stations[i + 1], heights[i + 1]
            a, b = (0.18, hn) if i % 2 == 0 else (h, 0.18)
            add_beam_between(steel, (x, a, z), (x, b, zn), 0.46, 0.52)
            if lift or 0 < i < panels - 1:
                add_beam_between(steel, (x, h, z), (x, hn, zn), 0.55, 0.58)
    for i in range(1, panels):
        z, h = stations[i], heights[i]
        add_beam_between(steel, (xs[0], h, z), (xs[1], h, z), 0.38, 0.38)
        if i < panels - 1:
            for a, b in (xs, xs[::-1]):
                add_beam_between(steel, (a, h, z), (b, heights[i + 1], stations[i + 1]), 0.19, 0.18)


def burlington_drive(steel, iron, siding, center):
    """Silver hoist house, upper glazing, access galleries and lower sill girder."""
    za, zb = center - 6.8, center + 6.8
    box(iron, -7.9, 3.7, 10.8, 11.12, za - 0.5, zb + 0.5)
    box(siding, -6.6, 2.4, 11.1, 16.7, za, zb)
    box(siding, -7.1, 2.9, 16.64, 16.95, za - 0.5, zb + 0.5)
    for side, x in ((-1, -6.6), (1, 2.4)):
        glass = x + side * 0.045
        box(iron, glass - 0.06, glass + 0.06, 15.3, 16.42, za + 0.31, zb - 0.31)
        for i in range(1, 9):
            z = za + (zb - za) * i / 9
            frame = x + side * 0.1
            box(siding, frame - 0.06, frame + 0.06, 15.2, 16.5, z - 0.055, z + 0.055)
        for dz in (-2.2, 2.2):
            z = center + dz
            box(iron, glass - 0.06, glass + 0.06, 11.9, 13.6, z - 0.47, z + 0.47)
        rim = x + side * 1.22
        box(steel, rim - 0.45, rim + 0.45, 10.89, 11.19, center - 55, center + 55)
        walkway(iron, rim + side * 0.39, 11.19, center - 55, center + 55, 32)
        for i in range(-5, 6):
            z = center + i * 110 / 12
            add_beam_between(steel, (rim, 11.03, z), (x + side * 1.8, 11.03, z), 0.26, 0.25)


def burlington_tower(steel, iron, z, outside):
    """Sheave enclosure and suspended counterweight in the lowered operating pose."""
    # Side silhouette and full-width drum from the river and bluff photographs.
    # Dimensions of the casing, guides and access equipment are estimated.
    profile = [(-2.55, 31), (2.55, 31), (4.2, 32.8)]
    profile += [(4.2 * cos(pi * i / 16), 35.9 + 4.2 * sin(pi * i / 16)) for i in range(17)]
    profile.append((-4.2, 32.8))
    plate_x(steel, -10.1, 5.9, [(z + dz, y) for dz, y in profile])
    for x in (-9.6, -7.1, -4.6, -2.1, 0.4, 2.9, 5.4):
        for side in (-1, 1):
            # Recess shadows under the vent lips high on the drum.
            v = z + side * 3.5
            add_beam_between(iron, (x - 0.45, 38.21, v), (x + 0.45, 38.21, v), 0.26, 0.21, cap_ends=True)
    for x in (-8.7, 4.5):
        box(steel, x - 0.72, x + 0.72, -2.0, 32.2, z - 1.62, z + 1.62)
        for dz in (-1.58, 1.58):
            box(steel, x - 0.82, x + 0.82, -0.5, 31.5, z + dz - 0.11, z + dz + 0.11)
        for y in (0.5, 11.1, 29.9):
            box(steel, x - 0.83, x + 0.83, y - 0.3, y, z - 1.91, z + 1.91)
    box(steel, -8.7, 4.5, 12.0, 13.4, z - 1.5, z + 1.5)
    guide = z - outside * 2.1
    box(steel, -8.7, 4.5, 12.42, 13.25, guide - 0.71, guide + 0.71)
    weight = z + outside * 2.36
    box(steel, -8.0, 3.8, 22.1, 27.6, weight - 1.08, weight + 1.08)
    box(steel, -5.4, 1.2, 18.6, 22.2, weight - 0.96, weight + 0.96)
    for x in (-7.5, -5.65, -3.8, -0.4, 1.45, 3.3):
        box(iron, x - 0.12, x + 0.12, 27.6, 32.1, weight - 0.09, weight + 0.09)
        box(iron, x - 0.09, x + 0.09, 13.1, 32.1, guide - 0.08, guide + 0.08)
    # A narrow access ladder and maintenance landings on the upstream face.
    for y in (0.4, 11.18, 34.2):
        box(iron, 4.9, 7.35, y - 0.22, y, z - 1.45, z + 1.45)
        walkway(iron, 7.24, y, z - 1.4, z + 1.4, 2)
    for dz in (-0.37, 0.37):
        box(iron, 6.4, 6.5, 0.4, 35.35, z + dz - 0.05, z + dz + 0.05)
    for i in range(1, 87):
        y = 0.4 + i * 0.4
        box(iron, 6.41, 6.49, y - 0.035, y + 0.035, z - 0.35, z + 0.35)


def build_burlington_mississippi_lift_bridge(out_path: Path):
    """BNSF Bridge 204.66 at Burlington IA, compressed to a 254 m deck.

    Layout along +Z (pastM = 249124, preserving the existing 230 m river channel):
      - [-127 .. -103]: 24 m west Iowa deck plate-girder abutment approach
      - [-103 ..   +7]: 110 m modeled curved-top Warren vertical-lift main navigation span + twin 40 m
                        towers with curved sheave housings and central machinery house
      - [  +7 .. +115]: Two 54 m fixed Warren through-truss spans across east Mississippi channel
      - [+115 .. +127]: 12 m east Illinois abutment approach
    """
    reset_scene()
    root = make_group("Burlington_Mississippi_Lift_Bridge")
    mat_corten = make_pbr_material("BMLB_CortenSteel", "#6f3d26", roughness=0.74, metallic=0.42)
    mat_conc = make_pbr_material("BMLB_Concrete", "#9a9488", roughness=0.88)
    mat_deck = make_pbr_material("BMLB_Deck", "#46423d", roughness=0.88)
    mat_house = make_pbr_material("BMLB_MachineryHouse", "#b5b8ba", roughness=0.58, metallic=0.25)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()
    bm_house = bmesh.new()

    x_left, x_right = 3.85, -8.05
    z_min, z_max = -127.0, 127.0

    # Ballast/tie deck strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.95, -1.05, z_min, z_max)

    # 1. Low flange and open guardrail on the bank approaches
    for za, zb in ((-127.0, -103.0), (115.0, 127.0)):
        for xs in (x_left + 0.35, x_right - 0.35):
            box(bm_steel, xs - 0.26, xs + 0.26, -3.40, 0.18, za, zb)
            box(bm_steel, xs - 0.42, xs + 0.42, 0.14, 0.30, za, zb)
            box(bm_steel, xs - 0.42, xs + 0.42, -3.50, -3.30, za, zb)
            walkway(bm_deck, xs + (0.31 if xs > 0 else -0.31), 0.3, za + 0.1, zb - 0.1, round((zb - za) / 3))
            z_cur = za + 4.0
            while z_cur < zb - 2.0:
                box(bm_steel, xs - 0.34, xs + 0.34, -3.35, 0.16, z_cur - 0.12, z_cur + 0.12)
                z_cur += 6.0

    # Switchback access on the Iowa side, carried off the north flange.
    box(bm_deck, 4.31, 6.1, 0.05, 0.29, -106.5, -104.25)
    box(bm_deck, 4.77, 7.29, 5.53, 5.78, -113.8, -112.2)
    for x in (4.94, 7.08):
        box(bm_steel, x - 0.11, x + 0.11, -0.32, 5.6, -113.2, -112.92)
    box(bm_steel, 4.15, 7.24, -0.52, -0.24, -113.3, -112.84)
    for x, y, z, direction in ((5.45, 0.28, -105.6, -1), (6.65, 5.78, -112.5, 1)):
        for edge in (x - 0.5, x + 0.5):
            for level in (-0.12, 0.98):
                add_beam_between(
                    bm_deck,
                    (edge, y + level, z),
                    (edge, y + level + 5.45, z + direction * 7.05),
                    0.09,
                    0.12,
                    cap_ends=True,
                )
            for i in range(4):
                dz = z + direction * i * 2.35
                h = y + i * 5.45 / 3
                box(bm_deck, edge - 0.05, edge + 0.05, h - 0.15, h + 1, dz - 0.05, dz + 0.05)
        for i in range(1, 25):
            dz = z + direction * i * 7.05 / 24
            h = y + i * 5.45 / 24
            box(bm_deck, x - 0.51, x + 0.51, h - 0.09, h, dz - 0.16, dz + 0.16)

    # 2. Curved-top lift span [-103 .. +7] with the machinery house on the galleries.
    lift_za, lift_zb = -103.0, 7.0
    burlington_truss(bm_steel, bm_deck, lift_za, lift_zb, 12, lift=True)
    burlington_drive(bm_steel, bm_deck, bm_house, (lift_za + lift_zb) / 2)

    # 3. Single casing over each portal, weight on the bank side.
    for tz, outside in ((lift_za, -1), (lift_zb, 1)):
        burlington_tower(bm_steel, bm_deck, tz, outside)
        add_river_pier(bm_conc, x_left + 1.2, x_right - 1.2, tz, pier_depth=22.0, half_z=3.8, cap_y=-1.90)

    # 4. Two 54 m fixed Warren through-truss spans across east Mississippi channel [+7 .. +115]
    for za, zb in ((7.0, 61.0), (61.0, 115.0)):
        burlington_truss(bm_steel, bm_deck, za, zb, 6)
        add_river_pier(bm_conc, x_left, x_right, zb, pier_depth=22.0, half_z=2.2, cap_y=-1.95)

    # 5. Concrete shore abutments anchored cleanly into both banks
    for za, zb in ((z_min - 5.5, z_min + 1.5), (z_max - 1.5, z_max + 5.5)):
        box(bm_conc, x_right - 2.8, x_left + 2.8, -20.0, -0.95, za, zb)

    for mesh in (bm_steel, bm_deck):
        section_deck(mesh, 127)
    finish_bm_mesh("BMLB_CortenSteel", bm_steel, mat_corten, root, uv_scale=1.0)
    finish_bm_mesh("BMLB_ConcretePiers", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("BMLB_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    finish_bm_mesh("BMLB_MachineryHouse", bm_house, mat_house, root, uv_scale=1.0)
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
    mat_steel = make_pbr_material(f"{prefix}_Steel", steel_hex, roughness=0.62, metallic=0.50)
    mat_conc = make_pbr_material(f"{prefix}_Concrete", "#928d82", roughness=0.88)
    mat_deck = make_pbr_material(f"{prefix}_Deck", "#494540", roughness=0.88)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.75, -7.95
    z_min, z_max = -0.5 * total_len, 0.5 * total_len
    tz_min, tz_max = -0.5 * truss_len, 0.5 * truss_len

    # Ballast deck strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.90, -1.05, z_min, z_max)

    # Central Warren through-truss directly over river water channel
    add_warren_truss_span(bm_steel, x_left, x_right, tz_min, tz_max, y_top=10.6, panels=8)
    add_river_pier(bm_conc, x_left, x_right, tz_min, pier_depth=pier_depth, half_z=2.0, cap_y=-1.90)
    add_river_pier(bm_conc, x_left, x_right, tz_max, pier_depth=pier_depth, half_z=2.0, cap_y=-1.90)

    # Short riveted steel deck plate-girder bank approaches
    for za, zb in ((z_min, tz_min), (tz_max, z_max)):
        if zb - za < 4.0:
            continue
        for xs in (x_left + 0.20, x_right - 0.20):
            box(bm_steel, xs - 0.26, xs + 0.26, -3.40, 1.44, za, zb)
            box(bm_steel, xs - 0.40, xs + 0.40, 1.34, 1.52, za, zb)
            box(bm_steel, xs - 0.40, xs + 0.40, -3.50, -3.30, za, zb)
            zc = za + 5.0
            while zc < zb - 2.5:
                box(bm_steel, xs - 0.34, xs + 0.34, -3.35, 1.38, zc - 0.11, zc + 0.11)
                zc += 7.0

    # Concrete bank abutments seated cleanly at both riverbanks
    for za, zb in ((z_min - 5.0, z_min + 1.2), (z_max - 1.2, z_max + 5.0)):
        box(bm_conc, x_right - 2.6, x_left + 2.6, -pier_depth, -0.95, za, zb)

    finish_bm_mesh(f"{prefix}_Steel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh(f"{prefix}_ConcretePiers", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh(f"{prefix}_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def main(out_dir: str):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    # 1. Des Moines River Viaduct (154 m, pastM 121546, centered squarely over Des Moines River channel!)
    build_river_viaduct_with_truss(
        out / "des-moines-river-viaduct.raw.glb",
        "Des_Moines_River_Viaduct",
        "DMRV",
        total_len=154.0,
        truss_len=96.0,
        pier_depth=18.0,
        steel_hex="#464b50",
    )
    # 2. Skunk River Bridge (136 m, pastM 193736, centered squarely over Skunk River channel!)
    build_river_viaduct_with_truss(
        out / "skunk-river-bridge.raw.glb",
        "Skunk_River_Bridge",
        "SRB",
        total_len=136.0,
        truss_len=84.0,
        pier_depth=16.0,
        steel_hex="#4c4640",
    )
    # 3. Burlington Mississippi River Vertical-Lift Bridge (254 m, pastM 249124, centered squarely over channel!)
    build_burlington_mississippi_lift_bridge(out / "burlington-mississippi-lift-bridge.raw.glb")


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1])
