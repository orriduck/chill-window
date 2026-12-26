"""Dedicated per-leg California Zephyr / BNSF Ottumwa Subdivision landmarks (Osceola <-> Galesburg).

Generates Meshopt-ready GLBs directly into src/generated/lines/osceola-galesburg/landmarks/:
  1. des-moines-river-viaduct.glb          -- 154 m riveted BNSF steel Warren through-truss & plate-girder
                                              river bridge centered squarely over Des Moines River (pastM 121546)
  2. skunk-river-bridge.glb                -- 136 m riveted BNSF steel Warren through-truss & plate-girder
                                              river bridge centered squarely over Skunk River (pastM 193736)
  3. burlington-mississippi-lift-bridge.glb -- 254 m iconic BNSF Bridge 204.66 (2010-2012) weathering Cor-Ten
                                              steel vertical-lift bridge centered squarely over the Mississippi
                                              River channel at Burlington IA (pastM 249124): 110 m (370 ft)
                                              curved-top Parker/Warren vertical-lift main span with central
                                              machinery house, twin 37 m vertical-lift sheave towers, twin
                                              fixed Warren through-truss east channel spans, west plate-girder
                                              approach, and battered concrete river piers with cutwaters
                                              (photo-verified via File:Burlington_Lift_Span_Open.JPG)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Osceola -> Galesburg)
  +X = left of rail (+flatLeft, N side)
  -X = right of rail (-flatLeft, S side; Track 2 at x = -4.20 m)
  +Y = up (0 at railhead for anchor='rail'; deck <= -1.05 m, overhead portals >= +9.6 m)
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


def add_warren_truss_span(bm_steel, x_left, x_right, za, zb, y_top=10.8, panels=8, curved_top=False):
    """Add a double-track Warren through-truss span clearing Track 1 (0) and Track 2 (-4.20)."""
    length = zb - za
    dz = length / panels

    def top_y(i):
        if not curved_top:
            return y_top
        u = (i / panels) * 2.0 - 1.0
        return y_top + 2.8 * (1.0 - 0.68 * u * u)

    for xs in (x_left + 0.35, x_right - 0.35):
        box(bm_steel, xs - 0.30, xs + 0.30, -1.95, 1.48, za, zb)
        add_beam_between(bm_steel, (xs, 1.45, za), (xs, top_y(1), za + dz), 0.50, 0.50)
        add_beam_between(bm_steel, (xs, top_y(panels - 1), zb - dz), (xs, 1.45, zb), 0.50, 0.50)
        for i in range(1, panels - 1):
            z0 = za + i * dz
            z1 = za + (i + 1) * dz
            add_beam_between(bm_steel, (xs, top_y(i), z0), (xs, top_y(i + 1), z1), 0.46, 0.46)
        for i in range(1, panels):
            zi = za + i * dz
            add_beam_between(bm_steel, (xs, 1.45, zi), (xs, top_y(i), zi), 0.26, 0.26)
            if i < panels - 1:
                z_next = za + (i + 1) * dz
                if i % 2 == 1:
                    add_beam_between(bm_steel, (xs, 1.45, zi), (xs, top_y(i + 1), z_next), 0.24, 0.24)
                else:
                    add_beam_between(bm_steel, (xs, top_y(i), zi), (xs, 1.45, z_next), 0.24, 0.24)

    for i in range(1, panels):
        zi = za + i * dz
        yt = top_y(i)
        add_beam_between(bm_steel, (x_right - 0.35, yt, zi), (x_left + 0.35, yt, zi), 0.32, 0.32)
        add_beam_between(bm_steel, (x_right - 0.35, yt - 1.15, zi), (x_left + 0.35, yt - 1.15, zi), 0.20, 0.20)


def add_river_pier(bm_conc, x_left, x_right, z_center, pier_depth=18.0, half_z=1.8, cap_y=-1.95):
    """Battered concrete river pier with upstream/downstream cutwater noses."""
    box(bm_conc, x_right - 1.7, x_left + 1.7, -pier_depth, cap_y, z_center - half_z, z_center + half_z)
    box(bm_conc, x_right - 2.1, x_left + 2.1, cap_y - 0.65, cap_y + 0.15, z_center - half_z - 0.35, z_center + half_z + 0.35)
    box(bm_conc, x_left + 1.7, x_left + 3.0, -pier_depth, cap_y - 0.75, z_center - half_z * 0.62, z_center + half_z * 0.62)
    box(bm_conc, x_right - 3.0, x_right - 1.7, -pier_depth, cap_y - 0.75, z_center - half_z * 0.62, z_center + half_z * 0.62)


def build_burlington_mississippi_lift_bridge(out_path: Path):
    """254 m iconic BNSF Bridge 204.66 vertical-lift bridge centered squarely over the Mississippi River at Burlington IA.

    Layout along +Z (centered at pastM = 249124, matching the 230 m river channel with both abutments on dry banks!):
      - [-127 .. -103]: 24 m west Iowa deck plate-girder abutment approach
      - [-103 ..   +7]: 110 m (370 ft) curved-top Parker/Warren vertical-lift main navigation span + twin 37 m
                        sheave towers with curved counterweight housings and central machinery house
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

    # 1. West Iowa & East Illinois short plate-girder bank approaches
    for za, zb in ((-127.0, -103.0), (115.0, 127.0)):
        for xs in (x_left + 0.22, x_right - 0.22):
            box(bm_steel, xs - 0.26, xs + 0.26, -3.40, 1.48, za, zb)
            box(bm_steel, xs - 0.42, xs + 0.42, 1.38, 1.56, za, zb)
            box(bm_steel, xs - 0.42, xs + 0.42, -3.50, -3.30, za, zb)
            z_cur = za + 4.0
            while z_cur < zb - 2.0:
                box(bm_steel, xs - 0.34, xs + 0.34, -3.35, 1.42, z_cur - 0.12, z_cur + 0.12)
                z_cur += 6.0

    # 2. Main 110 m (370 ft) curved-top vertical-lift truss span [-103 .. +7]
    lift_za, lift_zb = -103.0, 7.0
    add_warren_truss_span(bm_steel, x_left, x_right, lift_za, lift_zb, y_top=12.2, panels=10, curved_top=True)

    #    Grey corrugated machinery/operator house mounted inside upper middle chord
    z_mid = 0.5 * (lift_za + lift_zb)
    box(bm_house, x_right + 1.0, x_left - 1.0, 10.6, 14.3, z_mid - 7.5, z_mid + 7.5)

    # 3. Twin massive vertical-lift sheave towers at z = -103 and z = +7 (rising to y = 37.5 m)
    tower_h = 37.5
    for tz in (lift_za, lift_zb):
        for xs in (x_left + 0.65, x_right - 0.65):
            box(bm_steel, xs - 0.72, xs + 0.72, -2.0, tower_h - 3.5, tz - 1.85, tz - 0.45)
            box(bm_steel, xs - 0.72, xs + 0.72, -2.0, tower_h - 3.5, tz + 0.45, tz + 1.85)
            for yt in (10.5, 18.0, 25.5, 33.0):
                box(bm_steel, xs - 0.68, xs + 0.68, yt - 0.45, yt + 0.45, tz - 1.85, tz + 1.85)
            box(bm_steel, xs - 1.15, xs + 1.15, tower_h - 4.2, tower_h + 1.2, tz - 2.9, tz + 2.9)
            box(bm_steel, xs - 1.05, xs + 1.05, tower_h + 1.2, tower_h + 2.6, tz - 2.1, tz + 2.1)
        for yt in (14.5, 22.5, 30.5, tower_h - 1.2):
            box(bm_steel, x_right - 0.65, x_left + 0.65, yt - 0.65, yt + 0.65, tz - 1.4, tz + 1.4)
        for ya, yb in ((14.5, 22.5), (22.5, 30.5)):
            add_beam_between(bm_steel, (x_right - 0.4, ya, tz), (x_left + 0.4, yb, tz), 0.34, 0.34)
            add_beam_between(bm_steel, (x_left + 0.4, ya, tz), (x_right - 0.4, yb, tz), 0.34, 0.34)
        add_river_pier(bm_conc, x_left + 1.2, x_right - 1.2, tz, pier_depth=22.0, half_z=3.8, cap_y=-1.90)

    # 4. Two 54 m fixed Warren through-truss spans across east Mississippi channel [+7 .. +115]
    for za, zb in ((7.0, 61.0), (61.0, 115.0)):
        add_warren_truss_span(bm_steel, x_left, x_right, za, zb, y_top=10.6, panels=6, curved_top=False)
        add_river_pier(bm_conc, x_left, x_right, zb, pier_depth=22.0, half_z=2.2, cap_y=-1.95)

    # 5. Concrete shore abutments anchored cleanly into both banks
    for za, zb in ((z_min - 5.5, z_min + 1.5), (z_max - 1.5, z_max + 5.5)):
        box(bm_conc, x_right - 2.8, x_left + 2.8, -20.0, -0.95, za, zb)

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
    add_warren_truss_span(bm_steel, x_left, x_right, tz_min, tz_max, y_top=10.6, panels=8, curved_top=False)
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
