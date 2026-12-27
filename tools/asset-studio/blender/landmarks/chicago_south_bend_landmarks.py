"""Dedicated per-leg Lake Shore / NS Chicago Line landmarks (Chicago Union <-> South Bend).

Generates Meshopt-ready GLBs directly into src/generated/lines/chicago-south-bend/landmarks/:
  1. south-branch-chicago-river-bridge.glb -- 83.1 m vertical-lift steel truss approach bridge over South Branch Chicago River (pastM 2529)
  2. englewood-corridor-viaduct.glb        -- 196 m multi-span steel plate-girder & riveted truss viaduct at Englewood / South Side Chicago (pastM 10950)
  3. calumet-river-lift-bridge.glb         -- 102 m Calumet River vertical-lift rail bridge with twin steel counterweight towers (pastM 20968)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Chicago -> South Bend)
  +X = left of rail (+flatLeft, north / Lake Michigan side)
  -X = right of rail (-flatLeft, south / inland side)
  +Y = up (0 at railhead for anchor='rail')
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


def build_canal_street(out_path: Path):
    """Bridge 458 in its lowered position. See REFERENCES.md for photo and survey limits."""
    reset_scene()
    root = make_group("South_Branch_Chicago_River_Bridge")
    iron, paint, stone, deck = (bmesh.new() for _ in range(4))
    beam = add_beam_between
    # Existing double-track centre and rail datum. Fit the 83.1 m lift span between
    # the tower faces. Keep the side girders clear of both cars.
    centre = -2.1
    sides = (centre - 6.2, centre + 6.2)
    half = 41.55
    box(deck, -8.38, 4.18, -1.8, -1.05, -half, half)
    panels = 12
    joints = [-half + 2 * half * i / panels for i in range(panels + 1)]
    crown = [12.8 - 1.6 * (z / half) ** 2 for z in joints]

    for x, sign in zip(sides, (-1, 1)):
        rail = x + sign * 1.28
        box(iron, x - .24, x + .24, -1.76, .38, -half, half)
        box(paint, x - .33, x + .33, .32, .46, -half, half)
        box(deck, min(x, rail), max(x, rail), -.23, -.10, -half, half)
        for y in (.47, 1.02):
            beam(iron, (rail, y, -half), (rail, y, half), .065, .065)
        for i, (z, h) in enumerate(zip(joints, crown)):
            # Paired flanges with lacing between them, visible at window height.
            for dz in (-.19, .19):
                box(paint, x - .23, x + .23, .38, h, z + dz - .05, z + dz + .05)
            for j in range(18):
                dz = .19 if j % 2 else -.19
                beam(iron, (x, .4 + j * (h - .4) / 18, z - dz),
                     (x, .4 + (j + 1) * (h - .4) / 18, z + dz), .075, .075)
            for y in (.6, h - .2):
                box(iron, x - .26, x + .26, y - .33, y + .33, z - .53, z + .53)
            if i == panels:
                break
            end = joints[i + 1]
            beam(paint, (x, h, z), (x, crown[i + 1], end), .63, .61)
            # Diagonals fall toward midspan, not an alternating Warren pattern.
            hi, lo = ((z, h), end) if z < 0 else ((end, crown[i + 1]), z)
            for dx in (-.16, .16):
                beam(paint, (x + dx, hi[1], hi[0]), (x + dx, .47, lo), .12, .38)
            for j in range(3):
                p = z + (end - z) * j / 3
                box(iron, rail - .046, rail + .046, -.12, 1.07, p - .046, p + .046)
                beam(iron, (x, -1.42, p), (rail, -.15, p), .12, .12)
                box(paint, x - .28, x + .28, -1.72, .34, p - .055, p + .055)
        box(iron, rail - .046, rail + .046, -.12, 1.07, half - .046, half + .046)

    for i, (z, h) in enumerate(zip(joints, crown)):
        beam(paint, (sides[0], h, z), (sides[1], h, z), .42, .46)
        if i < panels:
            for a, b in (sides, sides[::-1]):
                beam(iron, (a, h, z), (b, crown[i + 1], joints[i + 1]), .16, .16)

    # Central machinery house with a ridge, overhanging eaves and raised window sills.
    box(iron, -8.55, 4.35, 12.85, 13.23, -5, 5)
    box(stone, -7.4, 3.2, 13.22, 16.65, -4.35, 4.35)
    for sign in (-1, 1):
        beam(deck, (centre, 18.1, 0), (centre + sign * 5.86, 16.55, 0), 9.8, .24, True)
        x = centre + sign * 5.3
        for z in (-2.8, 0, 2.8):
            box(deck, x - .06, x + .06, 14.5, 16, z - .92, z + .92)
            box(paint, x - .12, x + .12, 14.4, 14.54, z - 1, z + 1)
            box(iron, x - .1, x + .1, 14.5, 16, z - .045, z + .045)
        z = sign * 4.35
        for x in (-5, -2.1, .8):
            box(deck, x - .85, x + .85, 14.5, 16, z - .06, z + .06)
        # Gable infill in the plane of each end wall.
        for dx in (-5.3, 5.3):
            face = [(centre, 16.6, z), (centre + dx, 16.6, z), (centre, 18, z)]
            if dx * sign < 0:
                face.reverse()
            stone.faces.new([stone.verts.new(v) for v in face])

    for sign in (-1, 1):
        # About 59 m overall, including the pier head below rail level.
        inner, outer = sign * 42, sign * 48
        z = sign * 45
        box(stone, -10, 5.8, -20, -1.75, z - 4.4, z + 4.4)
        box(stone, -10.35, 6.15, -2.52, -1.81, z - 4.6, z + 4.6)
        box(deck, -8.38, 4.18, -1.78, -1.05, min(sign * half, outer + sign * .45), max(sign * half, outer + sign * .45))
        for x in sides:
            for p in (inner, outer):
                box(iron, x - .42, x + .42, -1.78, 54, p - .42, p + .42)
                box(paint, x - .62, x + .62, -1.78, -.93, p - .62, p + .62)
            for y in range(0, 54, 6):
                beam(iron, (x, y, inner), (x, y, outer), .32, .35)
                for a, b in ((inner, outer), (outer, inner)):
                    beam(iron, (x, y, a), (x, y + 6, b), .23, .25)
            # Sheave rim and spokes in the vertical plane. A paired return drops
            # to the strapped concrete counterweight on the outside of each tower.
            def rim(n):
                angle = n * pi / 12
                return (x, 54.4 + 1.75 * sin(angle), z + 1.75 * cos(angle))

            for j in range(24):
                beam(iron, rim(j), rim(j + 1), .75, .23)
                if j % 3 == 0:
                    beam(paint, (x, 54.4, z), rim(j), .26, .18)
            for dx in (-.18, .18):
                beam(iron, (x + dx, 54.4, z - sign * 1.75), (x + dx, 11.2, sign * half), .10, .10)
                beam(iron, (x + dx, 54.4, z + sign * 1.75), (x + dx, 50, sign * 49.9), .10, .10)
        for y in range(12, 54, 6):
            for p in (inner, outer):
                beam(iron, (sides[0], y, p), (sides[1], y, p), .35, .4)
                for a, b in (sides, sides[::-1]):
                    beam(iron, (a, y, p), (b, y + 6, p), .24, .26)
        box(iron, -9.45, 5.25, 52.7, 53.8, z - 5.7, z + 5.7)
        weight = sign * 49.9
        box(stone, -8.8, 4.6, 44.3, 50, weight - 1.25, weight + 1.25)
        for x in (-8.3, -5.1, .9, 4.1):
            box(iron, x - .19, x + .19, 44.14, 50.18, weight - 1.33, weight + 1.33)
            # Compensation chains return to the tower below the weight.
            def chain(n):
                t = n / 12
                return (x, 44.2 - 15 * t - 42 * t * (1 - t), weight - sign * 1.9 * t)

            for j in range(12):
                beam(iron, chain(j), chain(j + 1), .14, .14)

    for label, mesh, color, rough, metal in (
        ("WeatheredIron", iron, "#493e38", .71, .45),
        ("LiftTruss", paint, "#ac9575", .68, .28),
        ("Concrete", stone, "#a59a84", .91, 0),
        ("Deck", deck, "#383638", .8, .1),
    ):
        section_deck(mesh, 42)
        mat = make_pbr_material(f"SBCR_{label}", color, roughness=rough, metallic=metal)
        finish_bm_mesh(f"SBCR_{label}", mesh, mat, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def add_lift_tower(bm_steel, x_left, x_right, z_center, y_top=24.0, y_bot=-1.6):
    """Iconic riveted steel vertical-lift bridge tower framing both tracks with full overhead clearance."""
    dz = 3.2
    z0, z1 = z_center - dz, z_center + dz
    # Four corner main vertical legs strictly outside Track 1 ([-1.62..+1.62]) & Track 2 ([-5.82..-2.58])
    for xs in (x_left + 0.35, x_right - 0.35):
        box(bm_steel, xs - 0.42, xs + 0.42, y_bot, y_top, z0 - 0.42, z0 + 0.42)
        box(bm_steel, xs - 0.42, xs + 0.42, y_bot, y_top, z1 - 0.42, z1 + 0.42)
        # Side horizontal struts & X-bracing
        levels = [6.5, 12.2, 18.0, y_top - 0.8]
        for yl in levels:
            add_beam_between(bm_steel, (xs, yl, z0), (xs, yl, z1), 0.30, 0.30)
        prev = y_bot + 2.0
        for yl in levels:
            add_beam_between(bm_steel, (xs, prev, z0), (xs, yl, z1), 0.22, 0.22)
            add_beam_between(bm_steel, (xs, prev, z1), (xs, yl, z0), 0.22, 0.22)
            prev = yl
    # Overhead portal cross-truss & sheave house capping (well above 6.8 m catenary clearance!)
    for zc in (z0, z1):
        box(bm_steel, x_right - 0.75, x_left + 0.75, y_top - 2.4, y_top, zc - 0.48, zc + 0.48)
    box(bm_steel, x_right - 0.55, x_left + 0.55, y_top - 0.5, y_top + 1.4, z0 - 0.6, z1 + 0.6)
    # Suspended concrete counterweight block slab inside upper tower bay
    box(bm_steel, x_right - 0.1, x_left + 0.1, y_top - 5.2, y_top - 3.0, z_center - 1.3, z_center + 1.3)


def build_lift_bridge(out_path: Path, group_name: str, prefix: str, total_len: float, tower_z: float, tower_h: float, steel_hex: str):
    """Riveted steel vertical-lift truss river bridge clearing Track 1 & Track 2 completely."""
    reset_scene()
    root = make_group(group_name)
    mat_steel = make_pbr_material(f"{prefix}_Steel", steel_hex, roughness=0.58, metallic=0.56)
    mat_stone = make_pbr_material(f"{prefix}_Concrete", "#8d8980", roughness=0.88)
    mat_deck = make_pbr_material(f"{prefix}_Deck", "#494540", roughness=0.88)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.75, -7.95
    z_min, z_max = -0.5 * total_len, 0.5 * total_len

    # Ballast deck strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.3, x_left + 0.3, -1.80, -1.05, z_min, z_max)

    # Low side plate girders running full span
    for xs in (x_left + 0.2, x_right - 0.2):
        box(bm_steel, xs - 0.24, xs + 0.24, -1.75, 1.55, z_min, z_max)

    # Twin vertical-lift steel counterweight towers at each end of main river channel
    for tz in (-tower_z, tower_z):
        add_lift_tower(bm_steel, x_left, x_right, tz, y_top=tower_h, y_bot=-1.8)
        # Concrete pier base plunging into river channel
        box(bm_stone, x_right - 1.8, x_left + 1.8, -20.0, -1.75, tz - 4.2, tz + 4.2)

    # High overhead Warren through-truss chord spanning cleanly between towers (y = 8.4..11.2 m, clears catenary!)
    for xs in (x_left + 0.35, x_right - 0.35):
        add_beam_between(bm_steel, (xs, 11.2, -tower_z), (xs, 11.2, tower_z), 0.42, 0.42)
        panels = 8
        for i in range(panels + 1):
            z = -tower_z + (2.0 * tower_z) * i / panels
            add_beam_between(bm_steel, (xs, 1.55, z), (xs, 11.2, z), 0.24, 0.24)
            if i < panels:
                z2 = -tower_z + (2.0 * tower_z) * (i + 1) / panels
                if i % 2 == 0:
                    add_beam_between(bm_steel, (xs, 1.55, z), (xs, 11.2, z2), 0.22, 0.22)
                else:
                    add_beam_between(bm_steel, (xs, 11.2, z), (xs, 1.55, z2), 0.22, 0.22)
    for i in range(9):
        z = -tower_z + (2.0 * tower_z) * i / 8.0
        add_beam_between(bm_steel, (x_right - 0.35, 11.2, z), (x_left + 0.35, 11.2, z), 0.26, 0.26)

    finish_bm_mesh(f"{prefix}_LiftSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh(f"{prefix}_RiverPiers", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh(f"{prefix}_Deck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_englewood_viaduct(out_path: Path):
    """196 m multi-span steel plate-girder & riveted viaduct at Englewood / South Side Chicago (pastM 10950)."""
    reset_scene()
    root = make_group("Englewood_Corridor_Viaduct")
    mat_steel = make_pbr_material("ECV_Steel", "#3c4146", roughness=0.62, metallic=0.50)
    mat_conc = make_pbr_material("ECV_Concrete", "#8f8a80", roughness=0.88)
    mat_deck = make_pbr_material("ECV_Deck", "#4a4642", roughness=0.88)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.55, -7.75
    z_min, z_max = -98.0, 98.0

    # Ballast trough deck strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.85, -1.05, z_min, z_max)

    # Riveted side plate girders with vertical stiffener ribs
    for xs in (x_left + 0.16, x_right - 0.16):
        box(bm_steel, xs - 0.24, xs + 0.24, -2.40, 1.48, z_min, z_max)
        for zp in range(-94, 95, 6):
            box(bm_steel, xs - 0.34, xs + 0.34, -2.40, 1.54, zp - 0.12, zp + 0.12)

    # Steel bent piers & concrete pedestal footings every 28 m
    for zp in (-84.0, -56.0, -28.0, 0.0, 28.0, 56.0, 84.0):
        box(bm_conc, x_right - 1.4, x_left + 1.4, -14.0, -2.40, zp - 1.3, zp + 1.3)
        box(bm_conc, x_right - 1.7, x_left + 1.7, -2.75, -2.25, zp - 1.6, zp + 1.6)
    for za, zb in ((z_min - 5.0, z_min + 1.2), (z_max - 1.2, z_max + 5.0)):
        box(bm_conc, x_right - 2.6, x_left + 2.6, -14.0, -0.95, za, zb)

    finish_bm_mesh("ECV_SteelGirders", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("ECV_ConcretePiers", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("ECV_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def main(out_dir: str):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    # 1. South Branch Chicago River vertical-lift approach bridge (83.1 m, pastM 2529)
    build_canal_street(out / "south-branch-chicago-river-bridge.raw.glb")
    # 2. Englewood Corridor Viaduct (196 m, pastM 10950)
    build_englewood_viaduct(out / "englewood-corridor-viaduct.raw.glb")
    # 3. Calumet River Vertical-Lift Bridge (102 m, pastM 20968)
    build_lift_bridge(out / "calumet-river-lift-bridge.raw.glb", "Calumet_River_Lift_Bridge", "CRLB", 104.0, 40.0, 28.0, "#464b50")


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1])
