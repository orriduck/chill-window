"""Dedicated per-leg California Zephyr / BNSF Brush Subdivision landmarks (Fort Morgan, CO <-> McCook, NE).

Generates 15 richly sculpted Meshopt-ready GLBs into src/generated/lines/fort-morgan-mccook/landmarks/:
  Bridges (7 real BNSF Brush Subdivision river/creek/arroyo spans, anchor='rail', clearing Track 1 & Track 2):
    1. beaver-creek-fort-morgan-bridge.glb    -- 48 m CB&Q riveted steel deck plate-girder bridge (pastM 7485)
    2. brush-beaver-creek-bridge.glb          -- 46 m CB&Q riveted steel through plate-girder bridge (pastM 17310)
    3. akron-arroyo-viaduct.glb               -- 82 m High Plains steel deck-girder arroyo viaduct (pastM 68312)
    4. haigler-republican-river-bridge.glb    -- 156 m Arikaree / North Fork Republican River Pratt truss + girder bridge (pastM 165002)
    5. parks-republican-river-viaduct.glb     -- 180 m Parks Republican River 5-span riveted steel deck-girder viaduct (pastM 182356)
    6. trenton-republican-river-bridge.glb    -- 108 m Trenton Republican River steel through-truss & girder bridge (pastM 246142)
    7. frenchman-creek-culbertson-bridge.glb  -- 66 m Frenchman Creek riveted steel through plate-girder bridge (pastM 266031)

  Eastern Colorado / High Plains -> SW Nebraska Regional Architecture & Rail-Side Compounds (anchor='ground'):
    8. colorado-sugar-mill-warehouse.glb      -- Iconic Great Western Sugar Factory brick beet-sugar refinery hall,
                                                 sawtooth clerestory, boiler house, twin brick smokestacks & beet bins
    9. high-plains-grain-terminal.glb         -- 8-bin slip-form concrete shuttle grain elevator, 44 m headhouse,
                                                 gallery conveyor, loading spouts & drive-through truck dump shed
   10. high-plains-coop-silos.glb             -- 5 ribbed conical-roof galvanized steel farm co-op grain bins,
                                                 central lattice grain leg tower, overhead augers & scale house
   11. colorado-brick-main-st-block.glb       -- 3-building Eastern Colorado brick & stucco Main Street commercial row
                                                 with clay-tile parapets, sandstone lintels & storefront canopies
   12. high-plains-bnsf-yard-shop.glb         -- BNSF Brush Sub diesel/car shop with clerestory monitor roof,
                                                 ballast apron, tie stacks & coupled string of 4 coal/grain hoppers
   13. high-plains-cattle-ranch.glb           -- High Plains gambrel-roof weathered red timber ranch barn, Quonset
                                                 implement shed, harvestore silo, lattice windmill & stockyard corral
   14. high-plains-water-tower.glb            -- 38 m Great Plains elevated ellipsoidal municipal steel water tower
                                                 on 4 battered cross-braced tubular legs with catwalk balcony
   15. high-plains-substation.glb             -- High Plains BNSF/Tri-State electrical substation: galvanized steel
                                                 A-frame gantries, busbars, 3 radiator transformers & control house

All structural materials use 1 m metric UVs and semantic material names (`hp_*`) bound at runtime
to lazy per-leg 2048x2048 UASTC KTX2 PBR maps (`src/generated/lines/fort-morgan-mccook/landmarks/textures/*.ktx2`).

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Fort Morgan -> Brush -> Akron -> Wray -> CO/NE border -> McCook)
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
    """Semantic PBR materials bound at runtime to lazy per-leg 2048² UASTC KTX2 maps."""
    return {
        "hp_bridge_steel": make_pbr_material("hp_bridge_steel", "#585c60", roughness=0.72, metallic=0.45),
        "hp_bridge_concrete": make_pbr_material("hp_bridge_concrete", "#b4aea2", roughness=0.88),
        "hp_bridge_deck": make_pbr_material("hp_bridge_deck", "#4b4742", roughness=0.90),
        "hp_silo_concrete": make_pbr_material("hp_silo_concrete", "#dcd7cc", roughness=0.84),
        "hp_corrugated_steel": make_pbr_material("hp_corrugated_steel", "#c2c8cd", roughness=0.52, metallic=0.65),
        "hp_colorado_brick": make_pbr_material("hp_colorado_brick", "#8e4334", roughness=0.85),
        "hp_plains_stucco": make_pbr_material("hp_plains_stucco", "#a29a89", roughness=0.90),
        "hp_clay_tile_roof": make_pbr_material("hp_clay_tile_roof", "#984a3c", roughness=0.78),
        "hp_sandstone_trim": make_pbr_material("hp_sandstone_trim", "#d9ceb8", roughness=0.80),
        "hp_ranch_timber": make_pbr_material("hp_ranch_timber", "#8b362b", roughness=0.88),
        "hp_roof_gravel": make_pbr_material("hp_roof_gravel", "#5c5750", roughness=0.90),
        "hp_yard_ballast": make_pbr_material("hp_yard_ballast", "#8c8477", roughness=0.94),
        "hp_hopper_steel": make_pbr_material("hp_hopper_steel", "#7d4534", roughness=0.62, metallic=0.35),
        "hp_high_plains_soil": make_pbr_material("hp_high_plains_soil", "#ab9b78", roughness=0.94),
        "hp_water_tower_paint": make_pbr_material("hp_water_tower_paint", "#c7d4dc", roughness=0.55, metallic=0.25),
        "hp_dark_iron": make_pbr_material("hp_dark_iron", "#35393e", roughness=0.58, metallic=0.55),
        "hp_window_glass": make_pbr_material("hp_window_glass", "#2b3d4f", roughness=0.18, metallic=0.15),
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
    pts = [
        (x0, y_eave), (cx - mx, y_mid), (cx, y_ridge),
        (cx + mx, y_mid), (x1, y_eave),
    ]
    v0 = [bm.verts.new((px, py, z0)) for px, py in pts]
    v1 = [bm.verts.new((px, py, z1)) for px, py in pts]
    for i in range(len(pts) - 1):
        bm.faces.new((v0[i], v0[i + 1], v1[i + 1], v1[i]))
    bm.faces.new(tuple(reversed(v0)))
    bm.faces.new(tuple(v1))


def add_concrete_pier(bm_conc, z_center, x_min=-7.6, x_max=3.4, y_top=-2.3, y_bot=-13.5, thick=2.1):
    """Board-formed BNSF concrete bridge pier with pointed upstream/downstream cutwater noses."""
    hz = thick * 0.5
    box(bm_conc, x_min, x_max, y_bot, y_top, z_center - hz, z_center + hz)
    # Pier cap beam & bearing pedestals
    box(bm_conc, x_min - 0.35, x_max + 0.35, y_top - 0.65, y_top + 0.25, z_center - hz - 0.35, z_center + hz + 0.35)
    # Tapered cutwater noses on +/-X ends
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
    """Heavy wing-wall concrete abutments at +/-half_len."""
    for s in (-1.0, 1.0):
        za = s * (half_len - 1.4)
        zb = s * (half_len + 4.2)
        z0, z1 = min(za, zb), max(za, zb)
        box(bm_conc, x_min, x_max, y_bot, -0.42, z0, z1)
        # Flared wing walls
        for xw in (x_min - 1.2, x_max + 0.2):
            box(bm_conc, xw, xw + 1.0, y_bot, 0.35, z0, z1)


def build_deck_girder_bridge(out_dir: Path, name: str, total_len: float, spans: int):
    """Riveted CB&Q / BNSF double-track steel deck plate-girder viaduct (clears Track 1 [0] & Track 2 [-4.2])."""
    reset_scene()
    mats = make_mats()
    root = make_group(name)
    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()
    bm_iron = bmesh.new()

    hl = total_len * 0.5
    # Ballasted steel trough deck safely below railhead (-0.85 .. -0.35 m)
    box(bm_deck, -7.1, 2.9, -0.85, -0.36, -hl, hl)
    # 4 deep riveted plate girders supporting Track 1 (-0.95, +0.95) & Track 2 (-5.15, -3.25)
    girder_xs = (-5.25, -3.15, -1.05, 1.05)
    for gx in girder_xs:
        box(bm_steel, gx - 0.14, gx + 0.14, -2.55, -0.82, -hl, hl)
        # Top & bottom wide flange plates
        box(bm_steel, gx - 0.32, gx + 0.32, -0.96, -0.80, -hl, hl)
        box(bm_steel, gx - 0.32, gx + 0.32, -2.65, -2.48, -hl, hl)
    # Vertical web stiffeners & cross-diaphragms every 3.5 m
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

    # Outer maintenance walkways & tubular safety handrails (strictly clear outside [-6.95..+2.75]!)
    for wx in (-7.25, 3.05):
        box(bm_deck, wx - 0.35, wx + 0.35, -0.45, -0.30, -hl, hl)
        rx = wx + (-0.32 if wx < 0 else 0.32)
        box(bm_iron, rx - 0.04, rx + 0.04, 0.55, 0.63, -hl, hl)
        box(bm_iron, rx - 0.04, rx + 0.04, 0.98, 1.06, -hl, hl)
        for i in range(0, n_stiff + 1, 2):
            z = -hl + i * (total_len / n_stiff)
            box(bm_iron, rx - 0.04, rx + 0.04, -0.35, 1.06, z - 0.04, z + 0.04)

    # Concrete piers & wing-wall abutments
    add_abutments(bm_conc, hl)
    for k in range(1, spans):
        pz = -hl + k * (total_len / spans)
        add_concrete_pier(bm_conc, pz, y_top=-2.62)

    finish_bm_mesh("bridge_steel", bm_steel, mats["hp_bridge_steel"], root, uv_scale=0.5)
    finish_bm_mesh("bridge_concrete", bm_conc, mats["hp_bridge_concrete"], root, uv_scale=0.35)
    finish_bm_mesh("bridge_deck", bm_deck, mats["hp_bridge_deck"], root, uv_scale=0.5)
    finish_bm_mesh("bridge_iron", bm_iron, mats["hp_dark_iron"], root, uv_scale=1.0)
    export_glb(str(out_dir / f"{name}.raw.glb"), merge_by_material=False)


def build_through_girder_bridge(out_dir: Path, name: str, total_len: float, spans: int):
    """Riveted CB&Q double-track steel through plate-girder bridge (tall side webs outside swept envelope)."""
    reset_scene()
    mats = make_mats()
    root = make_group(name)
    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()

    hl = total_len * 0.5
    box(bm_deck, -7.15, 2.95, -0.95, -0.36, -hl, hl)
    # 2 heavy outer through plate girders cleanly outside Track 1 (+3.15) & Track 2 (-7.35)
    for gx in (-7.35, 3.15):
        box(bm_steel, gx - 0.16, gx + 0.16, -0.95, 2.35, -hl, hl)
        box(bm_steel, gx - 0.42, gx + 0.42, 2.22, 2.44, -hl, hl)
        box(bm_steel, gx - 0.42, gx + 0.42, -1.05, -0.82, -hl, hl)
        # Knee brackets & web stiffeners every 2.8 m
        n_stiff = max(8, int(total_len / 2.8))
        for i in range(n_stiff + 1):
            z = -hl + i * (total_len / n_stiff)
            box(bm_steel, gx - 0.34, gx + 0.34, -0.90, 2.30, z - 0.08, z + 0.08)
            inward = 0.55 if gx < 0 else -0.55
            add_beam_between(bm_steel, (gx, 1.95, z), (gx + inward, -0.36, z), 0.14, 0.12)
    # Floorbeams under deck
    for i in range(max(8, int(total_len / 3.0)) + 1):
        z = -hl + i * (total_len / max(8, int(total_len / 3.0)))
        box(bm_steel, -7.35, 3.15, -1.35, -0.85, z - 0.16, z + 0.16)

    add_abutments(bm_conc, hl)
    for k in range(1, spans):
        pz = -hl + k * (total_len / spans)
        add_concrete_pier(bm_conc, pz, y_top=-1.35)

    finish_bm_mesh("bridge_steel", bm_steel, mats["hp_bridge_steel"], root, uv_scale=0.5)
    finish_bm_mesh("bridge_concrete", bm_conc, mats["hp_bridge_concrete"], root, uv_scale=0.35)
    finish_bm_mesh("bridge_deck", bm_deck, mats["hp_bridge_deck"], root, uv_scale=0.5)
    export_glb(str(out_dir / f"{name}.raw.glb"), merge_by_material=False)


def build_pratt_truss_river_bridge(out_dir: Path, name: str, total_len: float, truss_len: float, panels: int):
    """Major BNSF Republican River steel Pratt through-truss main span with riveted deck-girder approaches."""
    reset_scene()
    mats = make_mats()
    root = make_group(name)
    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_deck = bmesh.new()
    bm_iron = bmesh.new()

    hl = total_len * 0.5
    ht = truss_len * 0.5
    box(bm_deck, -7.2, 3.0, -0.95, -0.36, -hl, hl)

    # Outer truss planes strictly clear of Track 1 & Track 2 (-7.45 m and +3.25 m), top chord y = 8.4 m!
    xl, xr = -7.45, 3.25
    y_bot, y_top = -0.55, 8.45
    panel_dz = truss_len / panels

    for gx in (xl, xr):
        # Bottom chord
        box(bm_steel, gx - 0.30, gx + 0.30, y_bot - 0.28, y_bot + 0.28, -ht, ht)
        # Top chord (spanning panels 1..panels-1)
        box(bm_steel, gx - 0.32, gx + 0.32, y_top - 0.28, y_top + 0.28, -ht + panel_dz, ht - panel_dz)
        # Inclined end posts
        add_beam_between(bm_steel, (gx, y_bot, -ht), (gx, y_top, -ht + panel_dz), 0.44, 0.44)
        add_beam_between(bm_steel, (gx, y_bot, ht), (gx, y_top, ht - panel_dz), 0.44, 0.44)
        # Vertical posts & Pratt diagonals
        for i in range(1, panels):
            z = -ht + i * panel_dz
            box(bm_steel, gx - 0.22, gx + 0.22, y_bot, y_top, z - 0.22, z + 0.22)
        for i in range(1, panels - 1):
            z0 = -ht + i * panel_dz
            z1 = -ht + (i + 1) * panel_dz
            if i < panels // 2:
                add_beam_between(bm_steel, (gx, y_top, z0), (gx, y_bot, z1), 0.26, 0.26)
                add_beam_between(bm_steel, (gx, y_bot, z0), (gx, y_top, z1), 0.14, 0.14)
            else:
                add_beam_between(bm_steel, (gx, y_bot, z0), (gx, y_top, z1), 0.26, 0.26)
                add_beam_between(bm_steel, (gx, y_top, z0), (gx, y_bot, z1), 0.14, 0.14)

    # Overhead portal frames & top lateral X-bracing (strictly >= 7.6 m above railhead!)
    for i in range(1, panels):
        z = -ht + i * panel_dz
        box(bm_steel, xl, xr, y_top - 0.35, y_top + 0.22, z - 0.22, z + 0.22)
        # Corner portal knee braces
        add_beam_between(bm_steel, (xl, y_top - 1.35, z), (xl + 1.55, y_top - 0.15, z), 0.20, 0.20)
        add_beam_between(bm_steel, (xr, y_top - 1.35, z), (xr - 1.55, y_top - 0.15, z), 0.20, 0.20)
        if i < panels - 1:
            z1 = -ht + (i + 1) * panel_dz
            add_beam_between(bm_steel, (xl, y_top, z), (xr, y_top, z1), 0.18, 0.18)
            add_beam_between(bm_steel, (xr, y_top, z), (xl, y_top, z1), 0.18, 0.18)

    # Transverse floorbeams across truss span
    for i in range(panels + 1):
        z = -ht + i * panel_dz
        box(bm_steel, xl, xr, -1.45, -0.82, z - 0.20, z + 0.20)

    # Approach deck plate-girders outside [-ht..+ht]
    for z_a, z_b in ((-hl, -ht), (ht, hl)):
        span_len = z_b - z_a
        if span_len > 2.0:
            for gx in (-5.25, -3.15, -1.05, 1.05):
                box(bm_steel, gx - 0.16, gx + 0.16, -2.45, -0.82, z_a, z_b)
                box(bm_steel, gx - 0.32, gx + 0.32, -2.55, -2.38, z_a, z_b)
            # Approach walkways & safety handrails grounded via vertical posts
            box(bm_deck, -7.42, -7.15, -0.52, -0.36, z_a, z_b)
            box(bm_deck, 2.95, 3.22, -0.52, -0.36, z_a, z_b)
            n_posts = max(2, int(round(span_len / 2.8)))
            for rx in (-7.30, 3.10):
                box(bm_iron, rx - 0.04, rx + 0.04, 0.95, 1.03, z_a, z_b)
                box(bm_iron, rx - 0.035, rx + 0.035, 0.45, 0.52, z_a, z_b)
                for i in range(n_posts + 1):
                    pz = z_a + i * (span_len / n_posts)
                    box(bm_iron, rx - 0.04, rx + 0.04, -0.52, 1.03, pz - 0.04, pz + 0.04)

    # Heavy river piers at truss ends +/-ht and intermediate approach piers if long
    add_abutments(bm_conc, hl)
    add_concrete_pier(bm_conc, -ht, x_min=-8.0, x_max=3.8, y_top=-1.45, thick=2.6)
    add_concrete_pier(bm_conc, ht, x_min=-8.0, x_max=3.8, y_top=-1.45, thick=2.6)
    if hl - ht > 28.0:
        add_concrete_pier(bm_conc, -0.5 * (hl + ht), y_top=-2.50, thick=2.0)
        add_concrete_pier(bm_conc, 0.5 * (hl + ht), y_top=-2.50, thick=2.0)

    finish_bm_mesh("bridge_steel", bm_steel, mats["hp_bridge_steel"], root, uv_scale=0.5)
    finish_bm_mesh("bridge_concrete", bm_conc, mats["hp_bridge_concrete"], root, uv_scale=0.35)
    finish_bm_mesh("bridge_deck", bm_deck, mats["hp_bridge_deck"], root, uv_scale=0.5)
    finish_bm_mesh("bridge_iron", bm_iron, mats["hp_dark_iron"], root, uv_scale=1.0)
    export_glb(str(out_dir / f"{name}.raw.glb"), merge_by_material=False)


def build_sugar_mill(out_dir: Path):
    """Iconic Great Western Sugar Factory (Fort Morgan & Brush, CO): brick refinery, twin stacks, beet bins."""
    reset_scene()
    mats = make_mats()
    root = make_group("ColoradoSugarMill")
    bm_brick = bmesh.new()
    bm_conc = bmesh.new()
    bm_corr = bmesh.new()
    bm_roof = bmesh.new()
    bm_trim = bmesh.new()
    bm_iron = bmesh.new()
    bm_glass = bmesh.new()
    bm_ground = bmesh.new()

    # Industrial gravel pad plunging -5.5 m
    box(bm_ground, -26.0, 26.0, -5.5, 0.08, -36.0, 36.0)
    # Main 4-story brick refinery hall (-12..+12, z=-22..+12, h=19 m)
    box(bm_conc, -12.3, 12.3, -5.5, 1.4, -22.3, 12.3)
    box(bm_brick, -12.0, 12.0, 1.4, 19.2, -22.0, 12.0)
    box(bm_trim, -12.3, 12.3, 19.0, 19.8, -22.3, 12.3)
    box(bm_roof, -11.8, 11.8, 19.2, 20.1, -21.8, 11.8)
    # Raised clerestory monitor along refinery roof
    box(bm_brick, -5.5, 5.5, 19.8, 23.4, -18.5, 9.0)
    box(bm_glass, -5.6, 5.6, 20.8, 22.7, -17.5, 8.0)
    box(bm_roof, -5.9, 5.9, 23.4, 24.0, -18.9, 9.4)
    # Tall multi-story arched industrial windows along main brick elevations
    for wz in (-18.0, -13.0, -8.0, -3.0, 2.0, 7.0):
        for sy in (4.5, 10.5, 15.2):
            box(bm_glass, -12.15, 12.15, sy, sy + 2.8, wz - 1.3, wz + 1.3)
            box(bm_trim, -12.22, 12.22, sy - 0.18, sy + 0.05, wz - 1.45, wz + 1.45)

    # Corrugated steel sugar warehouse wing (z=+12..+30)
    box(bm_conc, -10.5, 10.5, -5.5, 1.0, 12.0, 30.2)
    box(bm_corr, -10.2, 10.2, 1.0, 11.5, 12.0, 30.0)
    box(bm_roof, -10.6, 10.6, 11.5, 12.4, 11.8, 30.4)

    # Twin iconic tapered brick refinery smokestacks (42 m & 36 m tall!)
    for sx, sz, top_y in ((-16.5, -12.0, 42.0), (-16.5, -3.5, 36.0)):
        box(bm_conc, sx - 2.6, sx + 2.6, -5.5, 3.2, sz - 2.6, sz + 2.6)
        add_cone(bm_brick, sx, sz, 3.0, top_y, r0=2.1, r1=1.25, segs=14)
        add_cylinder(bm_trim, sx, sz, top_y - 0.8, top_y + 0.4, r=1.45, segs=14)
        add_cylinder(bm_iron, sx, sz, top_y * 0.55, top_y * 0.55 + 0.3, r=1.85, segs=14)

    # 3 white slip-form sugar storage silos on east side
    for sz in (-16.0, -8.0, 0.0):
        add_cylinder(bm_conc, 17.5, sz, -5.5, 28.5, r=3.8, segs=16)
        add_cone(bm_corr, 17.5, sz, 28.5, 30.8, r0=3.9, r1=0.5, segs=16)
    # Overhead steel bridge conveyor linking refinery to sugar silos
    box(bm_corr, 10.0, 18.5, 29.2, 31.8, -17.5, 1.5)

    finish_bm_mesh("sugar_brick", bm_brick, mats["hp_colorado_brick"], root, uv_scale=0.35)
    finish_bm_mesh("sugar_silo_conc", bm_conc, mats["hp_silo_concrete"], root, uv_scale=0.25)
    finish_bm_mesh("sugar_corrugated", bm_corr, mats["hp_corrugated_steel"], root, uv_scale=0.35)
    finish_bm_mesh("sugar_roof", bm_roof, mats["hp_roof_gravel"], root, uv_scale=0.35)
    finish_bm_mesh("sugar_trim", bm_trim, mats["hp_sandstone_trim"], root, uv_scale=0.5)
    finish_bm_mesh("sugar_iron", bm_iron, mats["hp_dark_iron"], root, uv_scale=1.0)
    finish_bm_mesh("sugar_glass", bm_glass, mats["hp_window_glass"], root, uv_scale=1.0)
    finish_bm_mesh("sugar_ground", bm_ground, mats["hp_yard_ballast"], root, uv_scale=0.2)
    export_glb(str(out_dir / "colorado-sugar-mill-warehouse.raw.glb"), merge_by_material=False)


def build_grain_elevator(out_dir: Path):
    """High Plains 8-bin slip-form concrete shuttle grain elevator (44 m headhouse + loading spouts)."""
    reset_scene()
    mats = make_mats()
    root = make_group("HighPlainsGrainTerminal")
    bm_conc = bmesh.new()
    bm_corr = bmesh.new()
    bm_iron = bmesh.new()
    bm_roof = bmesh.new()
    bm_ground = bmesh.new()

    box(bm_ground, -18.0, 18.0, -5.5, 0.08, -32.0, 32.0)
    # Twin rows of 4 slip-form silos (8 cylinders, h=32 m)
    for row_x in (-4.4, 4.4):
        for idx in range(4):
            cz = -13.5 + idx * 9.0
            add_cylinder(bm_conc, row_x, cz, -5.5, 32.0, r=4.35, segs=16)
    # Central interstice core & headhouse gallery (h=44 m!)
    box(bm_conc, -6.2, 6.2, -5.5, 32.4, -18.0, 18.0)
    box(bm_conc, -5.0, 5.0, 32.0, 44.5, -6.5, 6.5)
    box(bm_corr, -3.6, 3.6, 32.4, 36.8, -17.5, 17.5)
    box(bm_roof, -5.3, 5.3, 44.5, 45.2, -6.8, 6.8)
    # Steel grain leg tower & inclined rail loading spouts
    box(bm_iron, -7.8, -6.2, 0.0, 46.5, -1.2, 1.2)
    add_beam_between(bm_iron, (-5.0, 39.0, 0.0), (-12.5, 9.5, 0.0), 0.35, 0.35)
    add_beam_between(bm_iron, (-5.0, 37.0, 8.5), (-11.8, 9.5, 8.5), 0.28, 0.28)
    # Drive-through corrugated truck receiving dump shed
    box(bm_corr, 8.5, 15.8, -5.5, 7.2, -10.5, 10.5)
    box(bm_roof, 8.2, 16.1, 7.2, 8.1, -10.8, 10.8)

    finish_bm_mesh("grain_silo_conc", bm_conc, mats["hp_silo_concrete"], root, uv_scale=0.20)
    finish_bm_mesh("grain_corrugated", bm_corr, mats["hp_corrugated_steel"], root, uv_scale=0.35)
    finish_bm_mesh("grain_iron", bm_iron, mats["hp_dark_iron"], root, uv_scale=1.0)
    finish_bm_mesh("grain_roof", bm_roof, mats["hp_roof_gravel"], root, uv_scale=0.4)
    finish_bm_mesh("grain_ground", bm_ground, mats["hp_yard_ballast"], root, uv_scale=0.2)
    export_glb(str(out_dir / "high-plains-grain-terminal.raw.glb"), merge_by_material=False)


def build_coop_silos(out_dir: Path):
    """5 ribbed conical-roof galvanized steel farm co-op bins, lattice grain leg tower & scale house."""
    reset_scene()
    mats = make_mats()
    root = make_group("HighPlainsCoopSilos")
    bm_corr = bmesh.new()
    bm_conc = bmesh.new()
    bm_iron = bmesh.new()
    bm_stucco = bmesh.new()
    bm_ground = bmesh.new()

    box(bm_ground, -16.0, 16.0, -5.5, 0.08, -28.0, 28.0)
    bin_specs = [(-5.5, -16.0, 5.2, 16.5), (5.5, -14.5, 4.6, 14.5), (-5.5, -3.5, 5.2, 16.5), (5.5, -2.5, 4.6, 14.5), (0.0, 11.0, 6.2, 18.5)]
    for bx, bz, r, h in bin_specs:
        add_cylinder(bm_conc, bx, bz, -5.5, 1.2, r=r + 0.25, segs=16)
        add_cylinder(bm_corr, bx, bz, 1.2, h, r=r, segs=16)
        add_cone(bm_corr, bx, bz, h, h + r * 0.58, r0=r + 0.2, r1=0.6, segs=16)
    # Central steel elevator leg tower + overhead distribution tubes
    box(bm_iron, -1.2, 1.2, 0.0, 32.0, -9.5, -7.1)
    for bx, bz, r, h in bin_specs:
        add_beam_between(bm_iron, (0.0, 29.5, -8.3), (bx, h + r * 0.52, bz), 0.28, 0.28)
    # Co-op office / scale house
    box(bm_stucco, -12.0, -6.5, -5.5, 4.2, 16.5, 24.5)
    box(bm_corr, -12.3, -6.2, 4.2, 5.1, 16.2, 24.8)

    finish_bm_mesh("coop_corrugated", bm_corr, mats["hp_corrugated_steel"], root, uv_scale=0.35)
    finish_bm_mesh("coop_concrete", bm_conc, mats["hp_bridge_concrete"], root, uv_scale=0.35)
    finish_bm_mesh("coop_iron", bm_iron, mats["hp_dark_iron"], root, uv_scale=1.0)
    finish_bm_mesh("coop_office", bm_stucco, mats["hp_plains_stucco"], root, uv_scale=0.4)
    finish_bm_mesh("coop_ground", bm_ground, mats["hp_high_plains_soil"], root, uv_scale=0.2)
    export_glb(str(out_dir / "high-plains-coop-silos.raw.glb"), merge_by_material=False)


def build_brick_main_st(out_dir: Path):
    """3-building Eastern Colorado brick & stucco Main Street row with terracotta parapets & sandstone lintels."""
    reset_scene()
    mats = make_mats()
    root = make_group("ColoradoBrickMainSt")
    bm_brick = bmesh.new()
    bm_stucco = bmesh.new()
    bm_tile = bmesh.new()
    bm_trim = bmesh.new()
    bm_roof = bmesh.new()
    bm_glass = bmesh.new()
    bm_iron = bmesh.new()
    bm_conc = bmesh.new()

    box(bm_conc, -11.5, 11.5, -5.5, 0.14, -25.0, 25.0)
    # Building 1: 2-story Colorado red-brick bank/hotel block (z=-23..-8)
    box(bm_brick, -9.0, 9.0, 0.0, 10.6, -23.0, -8.0)
    box(bm_trim, -9.3, 9.3, 10.2, 11.1, -23.3, -7.7)
    box(bm_roof, -8.8, 8.8, 10.3, 10.6, -22.8, -8.2)
    # Building 2: 2-story warm stucco & terracotta tile-parapet storefront (z=-8..+8)
    box(bm_stucco, -8.6, 8.6, 0.0, 9.4, -8.0, 8.0)
    box(bm_tile, -9.2, 9.2, 8.9, 10.4, -8.2, 8.2)
    box(bm_roof, -8.4, 8.4, 9.2, 9.5, -7.8, 7.8)
    # Building 3: 1-story red-brick mercantile with stepped parapet (z=+8..+23)
    box(bm_brick, -8.8, 8.8, 0.0, 6.4, 8.0, 23.0)
    box(bm_trim, -9.1, 9.1, 6.2, 6.9, 7.8, 23.2)
    box(bm_roof, -8.6, 8.6, 6.2, 6.5, 8.2, 22.8)

    # Storefront canopies & punched windows on both facades
    for zc in (-20.0, -16.5, -13.0, -10.0, -5.5, -2.0, 1.5, 5.0, 11.0, 15.0, 19.5):
        box(bm_glass, -9.1, 9.1, 1.0, 3.6, zc - 1.2, zc + 1.2)
        if zc < 7.0:
            box(bm_glass, -9.1, 9.1, 5.6, 8.0, zc - 0.85, zc + 0.85)
            box(bm_trim, -9.2, 9.2, 5.4, 5.65, zc - 1.0, zc + 1.0)
    box(bm_iron, -10.8, -8.8, 3.9, 4.15, -22.5, 22.5)
    box(bm_iron, 8.8, 10.8, 3.9, 4.15, -22.5, 22.5)

    finish_bm_mesh("main_brick", bm_brick, mats["hp_colorado_brick"], root, uv_scale=0.4)
    finish_bm_mesh("main_stucco", bm_stucco, mats["hp_plains_stucco"], root, uv_scale=0.4)
    finish_bm_mesh("main_tile", bm_tile, mats["hp_clay_tile_roof"], root, uv_scale=0.5)
    finish_bm_mesh("main_trim", bm_trim, mats["hp_sandstone_trim"], root, uv_scale=0.5)
    finish_bm_mesh("main_roof", bm_roof, mats["hp_roof_gravel"], root, uv_scale=0.4)
    finish_bm_mesh("main_glass", bm_glass, mats["hp_window_glass"], root, uv_scale=1.0)
    finish_bm_mesh("main_iron", bm_iron, mats["hp_dark_iron"], root, uv_scale=1.0)
    finish_bm_mesh("main_conc", bm_conc, mats["hp_bridge_concrete"], root, uv_scale=0.3)
    export_glb(str(out_dir / "colorado-brick-main-st-block.raw.glb"), merge_by_material=False)


def build_bnsf_yard_shop(out_dir: Path):
    """BNSF Brush Subdivision diesel/car shop with clerestory roof & coupled string of 4 coal/grain hoppers."""
    reset_scene()
    mats = make_mats()
    root = make_group("HighPlainsBnsfYardShop")
    bm_corr = bmesh.new()
    bm_hopper = bmesh.new()
    bm_conc = bmesh.new()
    bm_roof = bmesh.new()
    bm_iron = bmesh.new()
    bm_ballast = bmesh.new()

    box(bm_ballast, -16.0, 16.0, -5.5, 0.10, -42.0, 42.0)
    # Corrugated steel car shop hall (x = +2..+14, z = -22..+22)
    box(bm_conc, 1.8, 14.2, -5.5, 1.1, -22.2, 22.2)
    box(bm_corr, 2.0, 14.0, 1.1, 10.8, -22.0, 22.0)
    box(bm_roof, 1.6, 14.4, 10.8, 11.7, -22.4, 22.4)
    # Clerestory monitor
    box(bm_corr, 5.2, 10.8, 11.6, 13.8, -18.0, 18.0)
    box(bm_roof, 4.9, 11.1, 13.8, 14.2, -18.3, 18.3)
    # Coupled string of 4 BNSF covered grain / coal hopper cars on adjacent siding (x = -7.5)
    for k in range(4):
        cz = -30.0 + k * 19.8
        # Hopper body & sloped ends
        box(bm_hopper, -9.1, -5.9, 1.15, 4.55, cz - 8.2, cz + 8.2)
        box(bm_iron, -9.0, -6.0, 0.35, 1.15, cz - 8.8, cz + 8.8)
        # Roof hatches & side ribs
        for rz in (-6.0, -2.0, 2.0, 6.0):
            box(bm_iron, -9.2, -5.8, 1.2, 4.5, cz + rz - 0.12, cz + rz + 0.12)
            box(bm_corr, -8.3, -6.7, 4.55, 4.82, cz + rz - 0.9, cz + rz + 0.9)
        # Bogies
        for bz in (-6.0, 6.0):
            box(bm_iron, -9.05, -5.95, 0.05, 0.95, cz + bz - 1.5, cz + bz + 1.5)

    finish_bm_mesh("yard_corrugated", bm_corr, mats["hp_corrugated_steel"], root, uv_scale=0.35)
    finish_bm_mesh("yard_hoppers", bm_hopper, mats["hp_hopper_steel"], root, uv_scale=0.45)
    finish_bm_mesh("yard_concrete", bm_conc, mats["hp_bridge_concrete"], root, uv_scale=0.35)
    finish_bm_mesh("yard_roof", bm_roof, mats["hp_roof_gravel"], root, uv_scale=0.4)
    finish_bm_mesh("yard_iron", bm_iron, mats["hp_dark_iron"], root, uv_scale=1.0)
    finish_bm_mesh("yard_ballast", bm_ballast, mats["hp_yard_ballast"], root, uv_scale=0.2)
    export_glb(str(out_dir / "high-plains-bnsf-yard-shop.raw.glb"), merge_by_material=False)


def build_cattle_ranch(out_dir: Path):
    """High Plains gambrel-roof weathered red timber barn, Quonset shed, silo, windmill & cattle corral."""
    reset_scene()
    mats = make_mats()
    root = make_group("HighPlainsCattleRanch")
    bm_wood = bmesh.new()
    bm_corr = bmesh.new()
    bm_conc = bmesh.new()
    bm_iron = bmesh.new()
    bm_soil = bmesh.new()

    box(bm_soil, -22.0, 22.0, -5.5, 0.08, -26.0, 26.0)
    # Gambrel-roof red timber ranch barn
    box(bm_conc, -9.2, 3.2, -5.5, 0.6, -11.2, 7.2)
    box(bm_wood, -9.0, 3.0, 0.6, 5.4, -11.0, 7.0)
    add_gambrel_prism(bm_corr, -9.6, 3.6, -11.6, 7.6, 5.2, 9.2, 11.4)
    # Barn cupola & hayloft door
    box(bm_wood, -4.1, -1.9, 10.8, 12.6, -3.1, -0.9)
    add_cone(bm_corr, -3.0, -2.0, 12.6, 13.8, r0=1.6, r1=0.05, segs=4)
    # Tall farm stave silo beside barn
    add_cylinder(bm_conc, -13.5, -5.0, -5.5, 17.5, r=2.6, segs=14)
    add_cone(bm_corr, -13.5, -5.0, 17.5, 19.6, r0=2.7, r1=0.3, segs=14)
    # Corrugated Quonset implement shed
    box(bm_corr, 7.5, 18.0, -5.5, 5.2, -16.0, 2.0)
    add_gambrel_prism(bm_corr, 7.2, 18.3, -16.2, 2.2, 5.0, 7.2, 8.0)
    # High Plains lattice windmill tower & rotor
    wx, wz = 11.0, 15.0
    for dx in (-1.2, 1.2):
        for dz in (-1.2, 1.2):
            add_beam_between(bm_iron, (wx + dx, 0.0, wz + dz), (wx + dx * 0.22, 15.5, wz + dz * 0.22), 0.12, 0.12)
    add_cylinder(bm_corr, wx, wz, 15.2, 15.5, r=2.1, segs=12)
    box(bm_corr, wx - 0.08, wx + 0.08, 14.8, 16.0, wz + 0.3, wz + 2.8)
    # Timber cattle corral fence
    for fz in (10.5, 22.5):
        box(bm_wood, -17.0, 4.0, 0.9, 1.12, fz - 0.08, fz + 0.08)
        box(bm_wood, -17.0, 4.0, 1.45, 1.65, fz - 0.08, fz + 0.08)
    for fx in (-17.0, 4.0):
        box(bm_wood, fx - 0.08, fx + 0.08, 0.9, 1.12, 10.5, 22.5)
        box(bm_wood, fx - 0.08, fx + 0.08, 1.45, 1.65, 10.5, 22.5)

    finish_bm_mesh("ranch_timber", bm_wood, mats["hp_ranch_timber"], root, uv_scale=0.45)
    finish_bm_mesh("ranch_corrugated", bm_corr, mats["hp_corrugated_steel"], root, uv_scale=0.4)
    finish_bm_mesh("ranch_concrete", bm_conc, mats["hp_silo_concrete"], root, uv_scale=0.35)
    finish_bm_mesh("ranch_iron", bm_iron, mats["hp_dark_iron"], root, uv_scale=1.0)
    finish_bm_mesh("ranch_soil", bm_soil, mats["hp_high_plains_soil"], root, uv_scale=0.2)
    export_glb(str(out_dir / "high-plains-cattle-ranch.raw.glb"), merge_by_material=False)


def build_water_tower(out_dir: Path):
    """38 m High Plains municipal elevated ellipsoidal steel water tower on 4 battered legs."""
    reset_scene()
    mats = make_mats()
    root = make_group("HighPlainsWaterTower")
    bm_paint = bmesh.new()
    bm_conc = bmesh.new()
    bm_iron = bmesh.new()

    # Concrete footings plunging -5.5 m
    for sx in (-5.6, 5.6):
        for sz in (-5.6, 5.6):
            box(bm_conc, sx - 1.2, sx + 1.2, -5.5, 0.85, sz - 1.2, sz + 1.2)
    box(bm_conc, -2.0, 2.0, -5.5, 1.0, -2.0, 2.0)

    # Central riser pipe & 4 battered tubular legs with X-bracing
    add_cylinder(bm_paint, 0.0, 0.0, 0.5, 31.0, r=1.05, segs=12)
    legs = [(-5.6, -5.6, -3.5, -3.5), (5.6, -5.6, 3.5, -3.5), (5.6, 5.6, 3.5, 3.5), (-5.6, 5.6, -3.5, 3.5)]
    for x0, z0, x1, z1 in legs:
        add_beam_between(bm_paint, (x0, 0.5, z0), (x1, 30.5, z1), 0.52, 0.52)
    for y_tier in (10.0, 20.0, 29.0):
        t = (y_tier - 0.5) / 30.0
        pts = [(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) for x0, z0, x1, z1 in legs]
        for i in range(4):
            a, b = pts[i], pts[(i + 1) % 4]
            add_beam_between(bm_iron, (a[0], y_tier, a[1]), (b[0], y_tier, b[1]), 0.16, 0.16)
            if y_tier > 10.0:
                t_prev = (y_tier - 10.0 - 0.5) / 30.0
                pa = (legs[i][0] + (legs[i][2] - legs[i][0]) * t_prev, legs[i][1] + (legs[i][3] - legs[i][1]) * t_prev)
                pb = (legs[(i + 1) % 4][0] + (legs[(i + 1) % 4][2] - legs[(i + 1) % 4][0]) * t_prev,
                      legs[(i + 1) % 4][1] + (legs[(i + 1) % 4][3] - legs[(i + 1) % 4][1]) * t_prev)
                add_beam_between(bm_iron, (pa[0], y_tier - 10.0, pa[1]), (b[0], y_tier, b[1]), 0.10, 0.10)
                add_beam_between(bm_iron, (pb[0], y_tier - 10.0, pb[1]), (a[0], y_tier, a[1]), 0.10, 0.10)

    # Ellipsoidal steel water tank & catwalk balcony
    add_ellipsoid_tank(bm_paint, 0.0, 0.0, 33.8, rx=6.8, ry=4.4, segs=20, rings=8)
    add_cylinder(bm_iron, 0.0, 0.0, 31.4, 31.65, r=7.55, segs=20, cap_top=True, cap_bot=False)
    add_cylinder(bm_iron, 0.0, 0.0, 38.0, 40.5, r=0.14, segs=8)

    finish_bm_mesh("tower_paint", bm_paint, mats["hp_water_tower_paint"], root, uv_scale=0.35)
    finish_bm_mesh("tower_conc", bm_conc, mats["hp_bridge_concrete"], root, uv_scale=0.35)
    finish_bm_mesh("tower_iron", bm_iron, mats["hp_dark_iron"], root, uv_scale=1.0)
    export_glb(str(out_dir / "high-plains-water-tower.raw.glb"), merge_by_material=False)


def build_substation(out_dir: Path):
    """High Plains electrical substation: steel A-frame gantries, busbars, 3 transformers & control house."""
    reset_scene()
    mats = make_mats()
    root = make_group("HighPlainsSubstation")
    bm_corr = bmesh.new()
    bm_conc = bmesh.new()
    bm_iron = bmesh.new()
    bm_ballast = bmesh.new()

    box(bm_ballast, -17.0, 17.0, -5.5, 0.10, -16.0, 16.0)
    # 2 galvanized steel H-frame / A-frame portal gantries
    for gz in (-9.5, 3.5):
        for gx in (-11.0, 0.0, 11.0):
            box(bm_conc, gx - 0.7, gx + 0.7, -5.5, 0.6, gz - 0.7, gz + 0.7)
            box(bm_corr, gx - 0.28, gx + 0.28, 0.5, 13.8, gz - 0.28, gz + 0.28)
        box(bm_corr, -11.5, 11.5, 11.8, 12.6, gz - 0.35, gz + 0.35)
        box(bm_corr, -11.5, 11.5, 7.6, 8.1, gz - 0.25, gz + 0.25)
    # Overhead conductors linking gantries
    for gx in (-9.0, -4.5, 0.0, 4.5, 9.0):
        box(bm_iron, gx - 0.05, gx + 0.05, 11.9, 12.0, -9.5, 3.5)
    # 3 radiator power transformers on concrete oil-containment pads
    for tx in (-7.0, 0.0, 7.0):
        box(bm_conc, tx - 2.3, tx + 2.3, -5.5, 0.45, -4.5, 0.5)
        box(bm_iron, tx - 1.5, tx + 1.5, 0.45, 4.2, -3.5, -0.5)
        for rx in (-1.85, 1.85):
            box(bm_corr, tx + rx - 0.32, tx + rx + 0.32, 1.0, 3.8, -3.2, -0.8)
        for bx in (-0.8, 0.0, 0.8):
            add_cylinder(bm_conc, tx + bx, -2.0, 4.2, 6.4, r=0.14, segs=8)
    # Control house & perimeter chain-link fence rails
    box(bm_conc, -12.5, -3.5, -5.5, 0.4, 8.0, 13.8)
    box(bm_corr, -12.2, -3.8, 0.4, 4.4, 8.3, 13.5)
    box(bm_iron, -16.5, 16.5, 2.35, 2.50, -15.5, -15.35)
    box(bm_iron, -16.5, 16.5, 2.35, 2.50, 15.35, 15.5)

    finish_bm_mesh("sub_corrugated", bm_corr, mats["hp_corrugated_steel"], root, uv_scale=0.4)
    finish_bm_mesh("sub_concrete", bm_conc, mats["hp_bridge_concrete"], root, uv_scale=0.4)
    finish_bm_mesh("sub_iron", bm_iron, mats["hp_dark_iron"], root, uv_scale=1.0)
    finish_bm_mesh("sub_ballast", bm_ballast, mats["hp_yard_ballast"], root, uv_scale=0.2)
    export_glb(str(out_dir / "high-plains-substation.raw.glb"), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)

    # 7 real BNSF Brush Subdivision steel bridges & river viaducts
    build_deck_girder_bridge(out_dir, "beaver-creek-fort-morgan-bridge", total_len=48.0, spans=2)
    build_through_girder_bridge(out_dir, "brush-beaver-creek-bridge", total_len=46.0, spans=2)
    build_deck_girder_bridge(out_dir, "akron-arroyo-viaduct", total_len=82.0, spans=3)
    build_pratt_truss_river_bridge(out_dir, "haigler-republican-river-bridge", total_len=156.0, truss_len=72.0, panels=8)
    build_deck_girder_bridge(out_dir, "parks-republican-river-viaduct", total_len=180.0, spans=5)
    build_pratt_truss_river_bridge(out_dir, "trenton-republican-river-bridge", total_len=108.0, truss_len=60.0, panels=6)
    build_through_girder_bridge(out_dir, "frenchman-creek-culbertson-bridge", total_len=66.0, spans=2)

    # 8 Eastern Colorado / High Plains -> SW Nebraska regional architectural & industrial compounds
    build_sugar_mill(out_dir)
    build_grain_elevator(out_dir)
    build_coop_silos(out_dir)
    build_brick_main_st(out_dir)
    build_bnsf_yard_shop(out_dir)
    build_cattle_ranch(out_dir)
    build_water_tower(out_dir)
    build_substation(out_dir)


if __name__ == "__main__":
    main()
