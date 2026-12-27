"""Dedicated per-leg California Zephyr / BNSF Brush Subdivision landmarks (Denver Union, CO <-> Fort Morgan, CO).

Generates 16 richly sculpted Meshopt-ready GLBs into src/generated/lines/denver-union-fort-morgan/landmarks/:
  Bridges (8 real BNSF Brush Subdivision bridges & viaducts, anchor='rail', clearing Track 1 & Track 2):
    1. south-platte-i25-viaduct.glb          -- 108 m 3-span riveted steel deck-girder viaduct (South Platte / I-25)
    2. globeville-i70-rail-bridge.glb        -- 48 m riveted steel through plate-girder bridge (Globeville / I-70)
    3. sand-creek-commerce-city-viaduct.glb  -- 126 m Pratt through-truss + deck-girder viaduct (Sand Creek / South Platte)
    4. i76-commerce-city-bridge.glb          -- 52 m riveted steel & concrete-abutment bridge (I-76 corridor)
    5. barr-lake-canal-bridge.glb            -- 52 m riveted steel through plate-girder bridge (Burlington Canal / First Creek)
    6. box-elder-creek-hudson-bridge.glb     -- 68 m 2-span steel deck-girder bridge (Box Elder Creek / Hudson)
    7. kiowa-creek-wiggins-bridge.glb        -- 86 m 3-span riveted steel deck-girder bridge (Kiowa Creek)
    8. bijou-creek-viaduct.glb               -- 134 m 4-span Pratt truss + girder viaduct (Bijou Creek)

  Denver Metro / Colorado Front Range Regional Architecture & Rail-Side Compounds (anchor='ground'):
    9. denver-lodo-brick-warehouse.glb       -- 1900s Denver LoDo/RiNo 4-story pressed-brick freight warehouse,
                                                corbelled cornice, arched lintels, loading canopy & rooftop tank
   10. commerce-city-refinery-complex.glb    -- Commerce City industrial refinery: twin aluminum-clad fractionating
                                                columns, service decks, Hortonsphere & cylindrical tanks, pipe rack
   11. front-range-bnsf-yard-shop.glb        -- BNSF Brush Sub diesel/car maintenance shop with clerestory monitor,
                                                ballast apron & coupled string of 4 freight hoppers
   12. front-range-grain-terminal.glb        -- 8-bin slip-form concrete shuttle grain elevator, 44 m headhouse,
                                                gallery conveyor, loading spouts & truck dump shed
   13. front-range-coop-silos.glb            -- 5 ribbed conical-roof galvanized steel co-op grain bins, central
                                                lattice grain leg tower & overhead augers
   14. front-range-brick-main-st.glb         -- 3-building Colorado Front Range red-brick & Lyons-sandstone Main St row
   15. front-range-cattle-ranch.glb          -- Weld/Morgan County gambrel-roof weathered red barn, harvestore silo,
                                                Quonset shed, lattice windmill & stockyard corral
   16. front-range-water-tower.glb           -- 38 m Front Range elevated ellipsoidal municipal steel water tower

All structural materials use 1 m metric UVs and semantic material names (`fr_*`) bound at runtime
to lazy per-leg 2048x2048 UASTC KTX2 PBR maps (`src/generated/lines/denver-union-fort-morgan/landmarks/textures/*.ktx2`).

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Denver Union -> Commerce City -> Hudson -> Keenesburg -> Wiggins -> Fort Morgan)
  +X = left of rail (+flatLeft, NW/North side)
  -X = right of rail (-flatLeft, SE/South side; Track 2 at x = -4.20 m)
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
    """Semantic PBR materials bound at runtime to lazy per-leg 2048² UASTC KTX2 maps."""
    return {
        "fr_bridge_steel": make_pbr_material("fr_bridge_steel", "#555a5f", roughness=0.70, metallic=0.48),
        "fr_bridge_concrete": make_pbr_material("fr_bridge_concrete", "#b4aea3", roughness=0.88),
        "fr_highway_deck": make_pbr_material("fr_highway_deck", "#5d5a54", roughness=0.88),
        "fr_lodo_brick": make_pbr_material("fr_lodo_brick", "#863c2e", roughness=0.84),
        "fr_beaux_limestone": make_pbr_material("fr_beaux_limestone", "#d9d0be", roughness=0.82),
        "fr_sandstone_red": make_pbr_material("fr_sandstone_red", "#b36b4e", roughness=0.84),
        "fr_refinery_steel": make_pbr_material("fr_refinery_steel", "#c8cdd2", roughness=0.40, metallic=0.72),
        "fr_silo_concrete": make_pbr_material("fr_silo_concrete", "#dcd7cc", roughness=0.84),
        "fr_corrugated_steel": make_pbr_material("fr_corrugated_steel", "#c0c6cb", roughness=0.52, metallic=0.65),
        "fr_ranch_timber": make_pbr_material("fr_ranch_timber", "#8a352b", roughness=0.88),
        "fr_roof_slate": make_pbr_material("fr_roof_slate", "#585654", roughness=0.88),
        "fr_front_range_soil": make_pbr_material("fr_front_range_soil", "#a68b6c", roughness=0.94),
        "fr_dark_iron": make_pbr_material("fr_dark_iron", "#34383d", roughness=0.58, metallic=0.55),
        "fr_window_glass": make_pbr_material("fr_window_glass", "#2a3c4e", roughness=0.18, metallic=0.15),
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


def add_gambrel_prism(bm, x0, x1, z0, z1, y_eave, y_mid, y_ridge):
    cx = 0.5 * (x0 + x1)
    hw = 0.5 * (x1 - x0)
    mx = hw * 0.62
    pts = [(x0, y_eave), (cx - mx, y_mid), (cx, y_ridge), (cx + mx, y_mid), (x1, y_eave)]
    v0 = [bm.verts.new((px, py, z0)) for px, py in pts]
    v1 = [bm.verts.new((px, py, z1)) for px, py in pts]
    for i in range(len(pts) - 1):
        bm.faces.new((v0[i], v0[i + 1], v1[i + 1], v1[i]))
    bm.faces.new(tuple(reversed(v0)))
    bm.faces.new(tuple(v1))


def add_concrete_pier(bm_conc, z_center, x_min=-7.6, x_max=3.4, y_top=-2.3, y_bot=-13.5, thick=2.1):
    hz = thick * 0.5
    box(bm_conc, x_min, x_max, y_bot, y_top, z_center - hz, z_center + hz)
    box(bm_conc, x_min - 0.35, x_max + 0.35, y_top - 0.65, y_top + 0.25, z_center - hz - 0.35, z_center + hz + 0.35)
    for sx, x_edge in ((-1.0, x_min), (1.0, x_max)):
        tip = x_edge + sx * 1.45
        p0 = bm_conc.verts.new((x_edge, y_bot, z_center - hz))
        p1 = bm_conc.verts.new((x_edge, y_bot, z_center + hz))
        p2 = bm_conc.verts.new((tip, y_bot, z_center))
        q0 = bm_conc.verts.new((x_edge, y_top - 0.5, z_center - hz))
        q1 = bm_conc.verts.new((x_edge, y_top - 0.5, z_center + hz))
        q2 = bm_conc.verts.new((tip, y_top - 0.5, z_center))
        if sx > 0:
            bm_conc.faces.new((p0, p2, q2, q0))
            bm_conc.faces.new((p2, p1, q1, q2))
            bm_conc.faces.new((q0, q2, q1))
        else:
            bm_conc.faces.new((p1, p2, q2, q1))
            bm_conc.faces.new((p2, p0, q0, q2))
            bm_conc.faces.new((q1, q2, q0))


def add_abutments(bm_conc, half_len, x_min=-7.8, x_max=3.6, y_bot=-13.0):
    for s in (-1.0, 1.0):
        za = s * (half_len - 1.4)
        zb = s * (half_len + 4.2)
        z0, z1 = min(za, zb), max(za, zb)
        box(bm_conc, x_min, x_max, y_bot, -0.42, z0, z1)
        for xw in (x_min - 1.2, x_max + 0.2):
            box(bm_conc, xw, xw + 1.0, y_bot, 0.35, z0, z1)


def build_deck_girder_bridge(out_dir: Path, name: str, total_len: float, spans: int):
    """Riveted BNSF double-track steel deck plate-girder viaduct (clears Track 1 [0] & Track 2 [-4.2])."""
    reset_scene()
    mats = make_mats()
    root = make_group(name)
    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()
    bm_iron = bmesh.new()

    hl = total_len * 0.5
    box(bm_deck, -7.1, 2.9, -0.85, -0.36, -hl, hl)
    girder_xs = (-5.25, -3.15, -1.05, 1.05)
    for gx in girder_xs:
        box(bm_steel, gx - 0.14, gx + 0.14, -2.55, -0.82, -hl, hl)
        box(bm_steel, gx - 0.32, gx + 0.32, -0.96, -0.80, -hl, hl)
        box(bm_steel, gx - 0.32, gx + 0.32, -2.65, -2.48, -hl, hl)
    n_stiff = max(6, int(total_len / 3.5))
    for i in range(n_stiff + 1):
        z = -hl + i * (total_len / n_stiff)
        for gx in girder_xs:
            box(bm_steel, gx - 0.24, gx + 0.24, -2.50, -0.92, z - 0.08, z + 0.08)
        box(bm_steel, -5.25, 1.05, -2.15, -1.85, z - 0.09, z + 0.09)
        if i % 2 == 0 and i < n_stiff:
            z_next = -hl + (i + 2) * (total_len / n_stiff)
            if z_next <= hl:
                add_beam_between(bm_steel, (-3.15, -2.40, z), (-1.05, -1.05, z_next), 0.11, 0.11)
                add_beam_between(bm_steel, (-1.05, -2.40, z), (-3.15, -1.05, z_next), 0.11, 0.11)

    for wx in (-7.25, 3.05):
        box(bm_deck, wx - 0.35, wx + 0.35, -0.45, -0.30, -hl, hl)
        rx = wx + (-0.32 if wx < 0 else 0.32)
        box(bm_iron, rx - 0.04, rx + 0.04, 0.55, 0.63, -hl, hl)
        box(bm_iron, rx - 0.04, rx + 0.04, 0.98, 1.06, -hl, hl)
        for i in range(0, n_stiff + 1, 2):
            z = -hl + i * (total_len / n_stiff)
            box(bm_iron, rx - 0.04, rx + 0.04, -0.35, 1.06, z - 0.04, z + 0.04)

    add_abutments(bm_conc, hl)
    for k in range(1, spans):
        pz = -hl + k * (total_len / spans)
        add_concrete_pier(bm_conc, pz, y_top=-2.62)

    finish_bm_mesh("bridge_steel", bm_steel, mats["fr_bridge_steel"], root, uv_scale=0.5)
    finish_bm_mesh("bridge_concrete", bm_conc, mats["fr_bridge_concrete"], root, uv_scale=0.35)
    finish_bm_mesh("bridge_deck", bm_deck, mats["fr_highway_deck"], root, uv_scale=0.5)
    finish_bm_mesh("bridge_iron", bm_iron, mats["fr_dark_iron"], root, uv_scale=1.0)
    export_glb(str(out_dir / f"{name}.raw.glb"), merge_by_material=False)


def build_through_girder_bridge(out_dir: Path, name: str, total_len: float, spans: int):
    """Riveted BNSF double-track steel through plate-girder bridge (tall side webs outside swept envelope)."""
    reset_scene()
    mats = make_mats()
    root = make_group(name)
    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    hl = total_len * 0.5
    box(bm_deck, -7.15, 2.95, -0.95, -0.36, -hl, hl)
    for gx in (-7.35, 3.15):
        box(bm_steel, gx - 0.16, gx + 0.16, -1.05, 2.55, -hl, hl)
        box(bm_steel, gx - 0.36, gx + 0.36, 2.40, 2.68, -hl, hl)
        box(bm_steel, gx - 0.36, gx + 0.36, -1.12, -0.88, -hl, hl)
    n_stiff = max(6, int(total_len / 3.2))
    for i in range(n_stiff + 1):
        z = -hl + i * (total_len / n_stiff)
        for gx in (-7.35, 3.15):
            box(bm_steel, gx - 0.30, gx + 0.30, -0.95, 2.45, z - 0.08, z + 0.08)
            inward = 0.65 if gx < 0 else -0.65
            add_beam_between(bm_steel, (gx, 1.95, z), (gx + inward, -0.35, z), 0.12, 0.12)
        box(bm_steel, -7.35, 3.15, -1.35, -0.88, z - 0.14, z + 0.14)

    add_abutments(bm_conc, hl)
    for k in range(1, spans):
        pz = -hl + k * (total_len / spans)
        add_concrete_pier(bm_conc, pz, y_top=-1.30)

    finish_bm_mesh("bridge_steel", bm_steel, mats["fr_bridge_steel"], root, uv_scale=0.5)
    finish_bm_mesh("bridge_concrete", bm_conc, mats["fr_bridge_concrete"], root, uv_scale=0.35)
    finish_bm_mesh("bridge_deck", bm_deck, mats["fr_highway_deck"], root, uv_scale=0.5)
    export_glb(str(out_dir / f"{name}.raw.glb"), merge_by_material=False)


def build_truss_river_bridge(out_dir: Path, name: str, total_len: float, truss_len: float, panels: int, approach_spans: int):
    """Pratt riveted steel through-truss main span + deck-girder approaches (overhead clearance y >= 7.8 m!)."""
    reset_scene()
    mats = make_mats()
    root = make_group(name)
    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    hl = total_len * 0.5
    ht = truss_len * 0.5
    box(bm_deck, -7.15, 2.95, -0.95, -0.36, -hl, hl)

    # Central Pratt through-truss (side trusses at x = -7.45 & +3.25, top chord y = 8.40 m)
    truss_xs = (-7.45, 3.25)
    y_bot, y_top = -0.75, 8.40
    dz = truss_len / panels
    for tx in truss_xs:
        box(bm_steel, tx - 0.28, tx + 0.28, y_bot - 0.25, y_bot + 0.28, -ht, ht)
        box(bm_steel, tx - 0.28, tx + 0.28, y_top - 0.28, y_top + 0.28, -ht + dz, ht - dz)
        add_beam_between(bm_steel, (tx, y_bot, -ht), (tx, y_top, -ht + dz), 0.44, 0.44)
        add_beam_between(bm_steel, (tx, y_bot, ht), (tx, y_top, ht - dz), 0.44, 0.44)
        for i in range(1, panels):
            z = -ht + i * dz
            box(bm_steel, tx - 0.22, tx + 0.22, y_bot, y_top, z - 0.20, z + 0.20)
            if i < panels - 1:
                z_next = z + dz
                if i < panels // 2:
                    add_beam_between(bm_steel, (tx, y_top, z), (tx, y_bot, z_next), 0.24, 0.24)
                else:
                    add_beam_between(bm_steel, (tx, y_bot, z), (tx, y_top, z_next), 0.24, 0.24)

    for i in range(1, panels):
        z = -ht + i * dz
        box(bm_steel, -7.45, 3.25, y_top - 0.24, y_top + 0.22, z - 0.18, z + 0.18)
        for tx, s in ((-7.45, 1.0), (3.25, -1.0)):
            add_beam_between(bm_steel, (tx, y_top - 1.35, z), (tx + s * 1.45, y_top - 0.10, z), 0.18, 0.18)
        if i < panels - 1:
            z_next = z + dz
            add_beam_between(bm_steel, (-7.45, y_top, z), (3.25, y_top, z_next), 0.14, 0.14)
            add_beam_between(bm_steel, (3.25, y_top, z), (-7.45, y_top, z_next), 0.14, 0.14)
        box(bm_steel, -7.45, 3.25, -1.35, -0.88, z - 0.18, z + 0.18)

    for za, zb in ((-hl, -ht), (ht, hl)):
        if zb - za < 2.0:
            continue
        for gx in (-5.25, -3.15, -1.05, 1.05):
            box(bm_steel, gx - 0.15, gx + 0.15, -2.45, -0.85, za, zb)
            box(bm_steel, gx - 0.30, gx + 0.30, -2.55, -2.38, za, zb)

    add_abutments(bm_conc, hl)
    add_concrete_pier(bm_conc, -ht, y_top=-1.35, thick=2.8)
    add_concrete_pier(bm_conc, ht, y_top=-1.35, thick=2.8)
    if approach_spans > 1:
        app_len = hl - ht
        for sgn in (-1.0, 1.0):
            for k in range(1, approach_spans):
                pz = sgn * (ht + k * (app_len / approach_spans))
                add_concrete_pier(bm_conc, pz, y_top=-2.50, thick=2.0)

    finish_bm_mesh("bridge_steel", bm_steel, mats["fr_bridge_steel"], root, uv_scale=0.5)
    finish_bm_mesh("bridge_concrete", bm_conc, mats["fr_bridge_concrete"], root, uv_scale=0.35)
    finish_bm_mesh("bridge_deck", bm_deck, mats["fr_highway_deck"], root, uv_scale=0.5)
    export_glb(str(out_dir / f"{name}.raw.glb"), merge_by_material=False)


def build_lodo_brick_warehouse(out_dir: Path):
    """1900s Denver LoDo / RiNo 4-story pressed-brick freight warehouse with loading dock & rooftop water tank."""
    reset_scene()
    mats = make_mats()
    root = make_group("denver-lodo-brick-warehouse")
    bm_brick = bmesh.new()
    bm_stone = bmesh.new()
    bm_roof = bmesh.new()
    bm_iron = bmesh.new()
    bm_glass = bmesh.new()
    bm_timber = bmesh.new()

    # Deep stone plinth (-5.5..+1.1 m) + 4-story pressed-brick loft body (38 m x 18 m x 17.5 m)
    box(bm_stone, -9.5, 9.5, -5.5, 1.15, -19.5, 19.5)
    box(bm_brick, -9.0, 9.0, 1.15, 17.6, -19.0, 19.0)
    # Corbelled brick cornice & Lyons sandstone belt courses
    box(bm_stone, -9.35, 9.35, 5.2, 5.55, -19.35, 19.35)
    box(bm_stone, -9.35, 9.35, 16.5, 17.15, -19.35, 19.35)
    box(bm_brick, -9.45, 9.45, 17.15, 18.4, -19.45, 19.45)
    box(bm_roof, -8.8, 8.8, 17.5, 18.0, -18.8, 18.8)

    # Brick pilasters & 4-story arched industrial warehouse windows on both long facades
    for i in range(9):
        zc = -16.0 + i * 4.0
        for sx in (-1.0, 1.0):
            fx = sx * 9.0
            box(bm_brick, fx - 0.20, fx + sx * 0.32, 1.15, 17.2, zc - 2.25, zc - 1.75)
            for fy in (2.2, 6.2, 9.8, 13.4):
                box(bm_stone, fx - 0.08, fx + sx * 0.22, fy - 0.14, fy + 0.04, zc - 1.28, zc + 1.28)
                box(bm_stone, fx - 0.08, fx + sx * 0.20, fy + 2.35, fy + 2.68, zc - 1.25, zc + 1.25)
                box(bm_glass, fx - 0.05, fx + sx * 0.10, fy + 0.04, fy + 2.35, zc - 1.12, zc + 1.12)
                box(bm_iron, fx - 0.02, fx + sx * 0.13, fy + 1.15, fy + 1.25, zc - 1.15, zc + 1.15)

    # Trackside concrete loading dock & cantilevered steel freight canopy on -X face
    box(bm_stone, -12.4, -9.0, -5.5, 1.25, -18.0, 18.0)
    box(bm_roof, -12.8, -8.9, 4.75, 5.05, -18.2, 18.2)
    for zc in (-15.0, -9.0, -3.0, 3.0, 9.0, 15.0):
        add_beam_between(bm_iron, (-9.0, 6.8, zc), (-12.5, 4.95, zc), 0.12, 0.12)
        box(bm_iron, -9.12, -8.88, 1.25, 4.5, zc - 1.35, zc + 1.35)

    # Iconic rooftop wooden barrel water tank on steel trestle
    for dx in (-1.4, 1.4):
        for dz in (-1.4, 1.4):
            add_beam_between(bm_iron, (3.2 + dx, 17.8, -11.0 + dz), (3.2 + dx * 0.72, 22.8, -11.0 + dz * 0.72), 0.18, 0.18)
    add_cylinder(bm_timber, 3.2, -11.0, 22.6, 26.8, 2.25, segs=16)
    add_cone(bm_roof, 3.2, -11.0, 26.8, 28.4, 2.45, 0.0, segs=16)

    finish_bm_mesh("warehouse_brick", bm_brick, mats["fr_lodo_brick"], root, uv_scale=0.35)
    finish_bm_mesh("warehouse_stone", bm_stone, mats["fr_sandstone_red"], root, uv_scale=0.35)
    finish_bm_mesh("warehouse_roof", bm_roof, mats["fr_roof_slate"], root, uv_scale=0.30)
    finish_bm_mesh("warehouse_iron", bm_iron, mats["fr_dark_iron"], root, uv_scale=0.5)
    finish_bm_mesh("warehouse_glass", bm_glass, mats["fr_window_glass"], root, uv_scale=0.5)
    finish_bm_mesh("warehouse_timber", bm_timber, mats["fr_ranch_timber"], root, uv_scale=0.5)
    export_glb(str(out_dir / "denver-lodo-brick-warehouse.raw.glb"), merge_by_material=False)


def build_commerce_city_refinery(out_dir: Path):
    """Commerce City industrial refinery: twin fractionating columns, tanks, Hortonsphere & pipe rack."""
    reset_scene()
    mats = make_mats()
    root = make_group("commerce-city-refinery-complex")
    bm_ref = bmesh.new()
    bm_conc = bmesh.new()
    bm_iron = bmesh.new()
    bm_corr = bmesh.new()

    # Concrete process pad plunging -5.5 m
    box(bm_conc, -26.0, 26.0, -5.5, 0.55, -34.0, 34.0)

    # Twin tall aluminum-clad fractionating / distillation columns (36 m & 29 m) with circular catwalk decks
    for cx, cz, r, h in ((-10.0, -10.0, 2.4, 36.0), (-10.0, -1.0, 1.9, 29.0), (-10.0, 7.0, 1.5, 22.0)):
        add_cylinder(bm_conc, cx, cz, 0.0, 3.2, r * 1.15, segs=14)
        add_cylinder(bm_ref, cx, cz, 3.2, h, r, segs=16)
        add_ellipsoid_tank(bm_ref, cx, cz, h, r, r * 0.6, segs=16, rings=6)
        for py in range(10, int(h) - 2, 7):
            add_cylinder(bm_iron, cx, cz, py, py + 0.25, r + 1.05, segs=16)
            add_cylinder(bm_iron, cx, cz, py + 1.0, py + 1.12, r + 1.05, segs=16, cap_top=False, cap_bot=False)

    # 3 large cylindrical product storage tanks
    for tx, tz, r, h in ((10.5, -18.0, 8.8, 12.2), (10.5, 3.0, 8.8, 12.2), (10.5, 22.0, 6.8, 10.5)):
        add_cylinder(bm_conc, tx, tz, -0.5, 0.8, r + 0.4, segs=20)
        add_cylinder(bm_ref, tx, tz, 0.8, h, r, segs=20)
        add_cone(bm_ref, tx, tz, h, h + 1.4, r + 0.15, 0.0, segs=20)

    # Pressurized spherical Hortonsphere tank on 8 tubular steel legs
    sx, sz = -11.0, 21.0
    add_ellipsoid_tank(bm_ref, sx, sz, 11.2, 6.2, 6.2, segs=20, rings=10)
    for k in range(8):
        ang = 2.0 * math.pi * k / 8.0
        lx, lz = sx + 5.6 * math.cos(ang), sz + 5.6 * math.sin(ang)
        add_cylinder(bm_iron, lx, lz, 0.4, 11.2, 0.26, segs=8)

    # Steel overhead pipe rack running down the center spine + control house
    for z in range(-28, 30, 8):
        for px in (-2.6, 0.8):
            box(bm_iron, px - 0.18, px + 0.18, 0.5, 8.6, z - 0.18, z + 0.18)
        box(bm_iron, -2.8, 1.0, 6.4, 6.8, z - 0.18, z + 0.18)
        box(bm_iron, -2.8, 1.0, 8.2, 8.6, z - 0.18, z + 0.18)
    for px in (-2.0, -1.1, -0.2, 0.5):
        box(bm_ref, px - 0.22, px + 0.22, 6.8, 7.25, -28.0, 28.0)
        box(bm_ref, px - 0.18, px + 0.18, 8.6, 8.95, -28.0, 28.0)
    box(bm_corr, -23.0, -15.5, 0.5, 6.8, -28.0, -16.0)
    # Flare stack tower
    add_cylinder(bm_iron, -20.0, 12.0, 0.5, 42.0, 0.45, segs=10)

    finish_bm_mesh("refinery_steel", bm_ref, mats["fr_refinery_steel"], root, uv_scale=0.30)
    finish_bm_mesh("refinery_conc", bm_conc, mats["fr_bridge_concrete"], root, uv_scale=0.25)
    finish_bm_mesh("refinery_iron", bm_iron, mats["fr_dark_iron"], root, uv_scale=0.5)
    finish_bm_mesh("refinery_shed", bm_corr, mats["fr_corrugated_steel"], root, uv_scale=0.4)
    export_glb(str(out_dir / "commerce-city-refinery-complex.raw.glb"), merge_by_material=False)


def build_grain_terminal(out_dir: Path):
    """8-bin slip-form concrete Front Range shuttle grain terminal, 44 m headhouse & loading gallery."""
    reset_scene()
    mats = make_mats()
    root = make_group("front-range-grain-terminal")
    bm_silo = bmesh.new()
    bm_corr = bmesh.new()
    bm_iron = bmesh.new()
    bm_conc = bmesh.new()

    box(bm_conc, -11.5, 11.5, -5.5, 0.6, -29.0, 29.0)
    for ix in (-4.4, 4.4):
        for iz in (-21.0, -12.6, -4.2, 4.2, 12.6, 21.0):
            add_cylinder(bm_silo, ix, iz, 0.4, 31.5, 4.25, segs=18)
    box(bm_silo, -5.6, 5.6, 0.4, 44.0, -4.5, 4.5)
    box(bm_corr, -6.0, 6.0, 44.0, 46.8, -4.8, 4.8)
    box(bm_corr, -2.8, 2.8, 31.5, 35.8, -24.5, 24.5)
    for sz in (-20.0, -10.0, 10.0, 20.0):
        add_beam_between(bm_iron, (-5.5, 34.0, sz), (-14.5, 8.2, sz), 0.34, 0.34)
    box(bm_corr, 8.6, 17.8, 0.4, 6.6, -11.5, 11.5)
    box(bm_conc, 8.5, 18.0, -5.5, 0.5, -12.0, 12.0)

    finish_bm_mesh("silo_concrete", bm_silo, mats["fr_silo_concrete"], root, uv_scale=0.22)
    finish_bm_mesh("silo_corrugated", bm_corr, mats["fr_corrugated_steel"], root, uv_scale=0.35)
    finish_bm_mesh("silo_iron", bm_iron, mats["fr_dark_iron"], root, uv_scale=0.5)
    finish_bm_mesh("silo_base", bm_conc, mats["fr_bridge_concrete"], root, uv_scale=0.25)
    export_glb(str(out_dir / "front-range-grain-terminal.raw.glb"), merge_by_material=False)


def build_coop_silos(out_dir: Path):
    """5 ribbed galvanized steel Front Range co-op grain bins, central lattice grain leg & augers."""
    reset_scene()
    mats = make_mats()
    root = make_group("front-range-coop-silos")
    bm_corr = bmesh.new()
    bm_conc = bmesh.new()
    bm_iron = bmesh.new()

    box(bm_conc, -11.0, 11.0, -5.5, 0.45, -24.0, 24.0)
    for bx, bz, r, h in ((-3.5, -17.0, 5.2, 14.5), (-3.5, -5.5, 5.2, 16.5), (-3.5, 6.0, 5.2, 16.5), (-3.5, 17.5, 5.2, 14.5), (5.8, 0.2, 4.4, 13.0)):
        add_cylinder(bm_conc, bx, bz, -0.5, 0.9, r + 0.3, segs=18)
        add_cylinder(bm_corr, bx, bz, 0.9, h, r, segs=18)
        add_cone(bm_corr, bx, bz, h, h + r * 0.58, r + 0.25, 0.0, segs=18)
        add_beam_between(bm_iron, (0.0, 31.0, 0.2), (bx, h + r * 0.56, bz), 0.24, 0.24)
    for dx in (-0.9, 0.9):
        for dz in (-0.9, 0.9):
            box(bm_iron, dx - 0.12, dx + 0.12, 0.4, 33.5, 0.2 + dz - 0.12, 0.2 + dz + 0.12)
    box(bm_corr, -1.3, 1.3, 30.2, 33.8, -1.1, 1.5)

    finish_bm_mesh("coop_steel", bm_corr, mats["fr_corrugated_steel"], root, uv_scale=0.35)
    finish_bm_mesh("coop_conc", bm_conc, mats["fr_bridge_concrete"], root, uv_scale=0.30)
    finish_bm_mesh("coop_iron", bm_iron, mats["fr_dark_iron"], root, uv_scale=0.5)
    export_glb(str(out_dir / "front-range-coop-silos.raw.glb"), merge_by_material=False)


def build_brick_main_st_block(out_dir: Path):
    """3-building Colorado Front Range red-brick & Lyons-sandstone Main Street commercial row."""
    reset_scene()
    mats = make_mats()
    root = make_group("front-range-brick-main-st")
    bm_brick = bmesh.new()
    bm_stone = bmesh.new()
    bm_lime = bmesh.new()
    bm_roof = bmesh.new()
    bm_iron = bmesh.new()
    bm_glass = bmesh.new()

    box(bm_stone, -8.5, 8.5, -5.5, 0.45, -21.5, 21.5)
    specs = [(-20.0, -7.0, 10.2, bm_brick), (-7.0, 7.0, 12.6, bm_lime), (7.0, 20.0, 9.4, bm_brick)]
    for za, zb, h, wall_bm in specs:
        box(wall_bm, -7.2, 7.2, 0.4, h, za + 0.15, zb - 0.15)
        box(bm_stone, -7.5, 7.5, h - 0.75, h + 0.35, za + 0.05, zb - 0.05)
        box(bm_roof, -6.8, 6.8, h - 0.2, h + 0.1, za + 0.4, zb - 0.4)
        box(bm_iron, -9.2, -7.1, 3.65, 3.92, za + 0.5, zb - 0.5)
        zc = 0.5 * (za + zb)
        for dz in (-4.0, -1.4, 1.4, 4.0):
            if za + 1.2 < zc + dz < zb - 1.2:
                box(bm_glass, -7.32, -7.12, 1.0, 3.3, zc + dz - 1.0, zc + dz + 1.0)
                box(bm_glass, -7.32, -7.12, 5.2, 7.4, zc + dz - 0.75, zc + dz + 0.75)
                box(bm_stone, -7.42, -7.10, 7.4, 7.72, zc + dz - 0.85, zc + dz + 0.85)

    finish_bm_mesh("mainst_brick", bm_brick, mats["fr_lodo_brick"], root, uv_scale=0.4)
    finish_bm_mesh("mainst_lime", bm_lime, mats["fr_beaux_limestone"], root, uv_scale=0.35)
    finish_bm_mesh("mainst_stone", bm_stone, mats["fr_sandstone_red"], root, uv_scale=0.4)
    finish_bm_mesh("mainst_roof", bm_roof, mats["fr_roof_slate"], root, uv_scale=0.35)
    finish_bm_mesh("mainst_iron", bm_iron, mats["fr_dark_iron"], root, uv_scale=0.5)
    finish_bm_mesh("mainst_glass", bm_glass, mats["fr_window_glass"], root, uv_scale=0.5)
    export_glb(str(out_dir / "front-range-brick-main-st.raw.glb"), merge_by_material=False)


def build_bnsf_yard_shop(out_dir: Path):
    """BNSF Denver North / Brush Sub locomotive shop with clerestory monitor & 4 coupled hoppers."""
    reset_scene()
    mats = make_mats()
    root = make_group("front-range-bnsf-yard-shop")
    bm_corr = bmesh.new()
    bm_conc = bmesh.new()
    bm_iron = bmesh.new()
    bm_soil = bmesh.new()
    bm_brick = bmesh.new()
    bm_glass = bmesh.new()

    box(bm_soil, -15.5, 15.5, -5.5, 0.35, -40.0, 40.0)
    box(bm_conc, -1.0, 14.5, -5.5, 0.65, -24.0, 24.0)
    box(bm_corr, -0.5, 14.0, 0.65, 10.8, -23.5, 23.5)
    box(bm_corr, 3.2, 10.4, 10.8, 13.4, -22.0, 22.0)
    box(bm_glass, 3.05, 3.30, 11.2, 12.8, -21.0, 21.0)
    box(bm_glass, 10.30, 10.55, 11.2, 12.8, -21.0, 21.0)
    for zs in (-23.6, 23.6):
        box(bm_iron, 2.5, 11.0, 0.65, 6.4, zs - 0.15, zs + 0.15)
    # 4 coupled BNSF freight hoppers parked on yard spur at x = -8.5 m
    for k in range(4):
        zc = -27.0 + k * 18.0
        box(bm_iron, -10.1, -6.9, 0.95, 1.35, zc - 8.2, zc + 8.2)
        box(bm_brick, -10.15, -6.85, 1.35, 4.65, zc - 7.8, zc + 7.8)
        for tz in (-5.6, 5.6):
            box(bm_iron, -9.9, -7.1, 0.35, 0.95, zc + tz - 1.3, zc + tz + 1.3)

    finish_bm_mesh("shop_corrugated", bm_corr, mats["fr_corrugated_steel"], root, uv_scale=0.35)
    finish_bm_mesh("shop_conc", bm_conc, mats["fr_bridge_concrete"], root, uv_scale=0.30)
    finish_bm_mesh("shop_iron", bm_iron, mats["fr_dark_iron"], root, uv_scale=0.5)
    finish_bm_mesh("shop_ballast", bm_soil, mats["fr_front_range_soil"], root, uv_scale=0.25)
    finish_bm_mesh("shop_hoppers", bm_brick, mats["fr_sandstone_red"], root, uv_scale=0.45)
    finish_bm_mesh("shop_glass", bm_glass, mats["fr_window_glass"], root, uv_scale=0.5)
    export_glb(str(out_dir / "front-range-bnsf-yard-shop.raw.glb"), merge_by_material=False)


def build_cattle_ranch(out_dir: Path):
    """Front Range gambrel-roof weathered red barn, twin silos, Quonset shed, windmill & corral."""
    reset_scene()
    mats = make_mats()
    root = make_group("front-range-cattle-ranch")
    bm_timber = bmesh.new()
    bm_corr = bmesh.new()
    bm_conc = bmesh.new()
    bm_iron = bmesh.new()
    bm_soil = bmesh.new()

    box(bm_soil, -20.0, 20.0, -5.5, 0.35, -22.0, 22.0)
    box(bm_conc, -8.5, 8.5, -5.5, 0.6, -12.0, 6.0)
    box(bm_timber, -7.8, 7.8, 0.6, 5.4, -11.5, 5.5)
    add_gambrel_prism(bm_corr, -8.4, 8.4, -12.0, 6.0, 5.2, 8.8, 11.0)
    add_cylinder(bm_corr, 11.8, -6.0, 0.3, 15.5, 3.0, segs=16)
    add_cone(bm_corr, 11.8, -6.0, 15.5, 17.8, 3.15, 0.0, segs=16)
    add_cylinder(bm_corr, 11.8, 1.5, 0.3, 13.5, 2.7, segs=16)
    add_cone(bm_corr, 11.8, 1.5, 13.5, 15.6, 2.85, 0.0, segs=16)
    # Lattice ranch windmill
    wx, wz = -13.5, -13.0
    for sx in (-1.0, 1.0):
        for sz in (-1.0, 1.0):
            add_beam_between(bm_iron, (wx + sx * 1.6, 0.3, wz + sz * 1.6), (wx + sx * 0.25, 14.2, wz + sz * 0.25), 0.12, 0.12)
    add_cylinder(bm_corr, wx, wz, 13.6, 14.0, 1.85, segs=12)
    # Corral fencing
    for zc in (8.5, 19.5):
        box(bm_timber, -16.0, 14.0, 1.15, 1.32, zc - 0.08, zc + 0.08)
        box(bm_timber, -16.0, 14.0, 1.65, 1.82, zc - 0.08, zc + 0.08)
    for xc in (-16.0, 14.0):
        box(bm_timber, xc - 0.08, xc + 0.08, 1.15, 1.32, 8.5, 19.5)
        box(bm_timber, xc - 0.08, xc + 0.08, 1.65, 1.82, 8.5, 19.5)

    finish_bm_mesh("ranch_timber", bm_timber, mats["fr_ranch_timber"], root, uv_scale=0.45)
    finish_bm_mesh("ranch_corr", bm_corr, mats["fr_corrugated_steel"], root, uv_scale=0.40)
    finish_bm_mesh("ranch_conc", bm_conc, mats["fr_bridge_concrete"], root, uv_scale=0.35)
    finish_bm_mesh("ranch_iron", bm_iron, mats["fr_dark_iron"], root, uv_scale=0.5)
    finish_bm_mesh("ranch_soil", bm_soil, mats["fr_front_range_soil"], root, uv_scale=0.25)
    export_glb(str(out_dir / "front-range-cattle-ranch.raw.glb"), merge_by_material=False)


def build_water_tower(out_dir: Path):
    """38 m Front Range elevated ellipsoidal municipal steel water tower."""
    reset_scene()
    mats = make_mats()
    root = make_group("front-range-water-tower")
    bm_ref = bmesh.new()
    bm_conc = bmesh.new()
    bm_iron = bmesh.new()

    add_cylinder(bm_conc, 0.0, 0.0, -5.5, 1.1, 7.6, segs=16)
    add_cylinder(bm_ref, 0.0, 0.0, 0.6, 30.5, 1.05, segs=14)
    legs = [(5.6 * math.cos(math.pi * 0.25 + k * math.pi * 0.5), 5.6 * math.sin(math.pi * 0.25 + k * math.pi * 0.5)) for k in range(4)]
    tops = [(4.2 * math.cos(math.pi * 0.25 + k * math.pi * 0.5), 4.2 * math.sin(math.pi * 0.25 + k * math.pi * 0.5)) for k in range(4)]
    for (bx, bz), (tx, tz) in zip(legs, tops):
        add_beam_between(bm_ref, (bx, 0.8, bz), (tx, 30.2, tz), 0.52, 0.52)
    for k in range(4):
        j = (k + 1) % 4
        for y0, y1 in ((1.2, 10.5), (10.5, 20.0), (20.0, 29.5)):
            t0, t1 = y0 / 30.2, y1 / 30.2
            p0 = (legs[k][0] * (1 - t0) + tops[k][0] * t0, y0, legs[k][1] * (1 - t0) + tops[k][1] * t0)
            p1 = (legs[j][0] * (1 - t1) + tops[j][0] * t1, y1, legs[j][1] * (1 - t1) + tops[j][1] * t1)
            q0 = (legs[j][0] * (1 - t0) + tops[j][0] * t0, y0, legs[j][1] * (1 - t0) + tops[j][1] * t0)
            q1 = (legs[k][0] * (1 - t1) + tops[k][0] * t1, y1, legs[k][1] * (1 - t1) + tops[k][1] * t1)
            add_beam_between(bm_iron, p0, p1, 0.14, 0.14)
            add_beam_between(bm_iron, q0, q1, 0.14, 0.14)
    add_ellipsoid_tank(bm_ref, 0.0, 0.0, 33.4, 6.2, 4.4, segs=22, rings=10)
    add_cylinder(bm_iron, 0.0, 0.0, 32.8, 33.1, 6.85, segs=20)

    finish_bm_mesh("tower_steel", bm_ref, mats["fr_refinery_steel"], root, uv_scale=0.35)
    finish_bm_mesh("tower_conc", bm_conc, mats["fr_bridge_concrete"], root, uv_scale=0.35)
    finish_bm_mesh("tower_iron", bm_iron, mats["fr_dark_iron"], root, uv_scale=0.5)
    export_glb(str(out_dir / "front-range-water-tower.raw.glb"), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    # 8 Real BNSF Brush Subdivision Bridges & Viaducts
    build_deck_girder_bridge(out_dir, "south-platte-i25-viaduct", total_len=108.0, spans=3)
    build_through_girder_bridge(out_dir, "globeville-i70-rail-bridge", total_len=48.0, spans=1)
    build_truss_river_bridge(out_dir, "sand-creek-commerce-city-viaduct", total_len=126.0, truss_len=64.0, panels=8, approach_spans=2)
    build_through_girder_bridge(out_dir, "i76-commerce-city-bridge", total_len=52.0, spans=1)
    build_through_girder_bridge(out_dir, "barr-lake-canal-bridge", total_len=52.0, spans=1)
    build_deck_girder_bridge(out_dir, "box-elder-creek-hudson-bridge", total_len=68.0, spans=2)
    build_deck_girder_bridge(out_dir, "kiowa-creek-wiggins-bridge", total_len=86.0, spans=3)
    build_truss_river_bridge(out_dir, "bijou-creek-viaduct", total_len=134.0, truss_len=68.0, panels=8, approach_spans=2)
    # 8 Denver Metro & Colorado Front Range Landmarks
    build_lodo_brick_warehouse(out_dir)
    build_commerce_city_refinery(out_dir)
    build_bnsf_yard_shop(out_dir)
    build_grain_terminal(out_dir)
    build_coop_silos(out_dir)
    build_brick_main_st_block(out_dir)
    build_cattle_ranch(out_dir)
    build_water_tower(out_dir)


if __name__ == "__main__":
    main()
