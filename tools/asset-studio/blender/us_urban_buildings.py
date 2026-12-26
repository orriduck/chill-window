"""Chill Window 2.0 — Blender 5.3 US Urban & Town Architecture Foundry (`us_urban_buildings.py`).

Generates 8 sculpted, crisp-silhouette US urban building GLBs (raw, Meshopt-optimized by
`tools/asset-studio/build-us-urban-kit.mjs` into `src/world/stations/usUrbanModels/*.glb`,
strictly Leg-scoped lazy assets with 0 B in Shared boot / Initial JS):

  Apartments (2):
    1. us-apt-prewar-brick.glb       (18 x 12 x 16.5 m) Pre-war brick walk-up w/ fire escapes & stoop
    2. us-apt-modern-midrise.glb     (22 x 13.5 x 18.5 m) Modern podium mid-rise w/ recessed balconies

  Offices (2):
    3. us-office-curtainwall.glb     (24 x 18 x 32.0 m) Curtain-wall tower w/ colonnade lobby & setback
    4. us-office-precast.glb         (22 x 15 x 20.0 m) Precast/limestone ribbon-window office building

  Commercial District (2):
    5. us-commercial-corner.glb      (18 x 14 x 12.5 m) 3-story downtown corner mixed-use commercial block
    6. us-commercial-retail.glb      (20 x 13 x 7.2 m)  1-2 story brick retail/market hall w/ awnings

  Street-Front / Main St (2):
    7. us-streetfront-mainst.glb     (12 x 11 x 10.5 m) Main St brick row storefront w/ angled shopfront
    8. us-streetfront-brownstone.glb (10 x 12 x 11.5 m) 3-story brownstone/rowhouse w/ bay window & stoop

Coordinate & Safety Contracts:
  - glTF Y-up: +X = long axis (W), +Z = short axis (D), +Y = up from sidewalk (y = 0).
  - Every outer projection (cornice, awning, bay window, fire escape, stoop) stays strictly within
    [-W/2, +W/2] x [-D/2, +D/2] so scaled footprints NEVER protrude into adjacent streets or tracks.
  - Every building carries a -3.5 m granite/concrete foundation plinth below y = 0 so zero corners
    ever float on hills or embankments.
  - Canonical PBR material names bound to runtime WebGPU/TSL shaders (with per-instance tinting
    on US_Wall_Main / US_Awning_Fabric and dusk/night interior glow on US_Glass_Window).
"""

import math
from pathlib import Path
import sys

import bmesh

BLENDER_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BLENDER_DIR))

from station_common import (  # noqa: E402
    add_beam_between as beam,
    add_quad_box as box,
    export_glb,
    finish_bm_mesh,
    make_group,
    make_pbr_material,
    merge_bmeshes_with_colors,
    reset_scene,
)

PLINTH_DEPTH = -3.5


def hex_to_linear_rgba(h: str):
    h = h.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (r ** 2.2, g ** 2.2, b ** 2.2, 1.0)


def make_urban_materials():
    """3 canonical material slots per GLB (3 draws/archetype when GPU-instanced; 0 embedded textures)."""
    return {
        "wall_main": make_pbr_material("US_Wall_Main", "#ffffff", roughness=0.86, metallic=0.02),
        "glass": make_pbr_material("US_Glass_Window", "#293948", roughness=0.14, metallic=0.22),
        "detail": make_pbr_material("US_Detail_Mixed", "#ffffff", roughness=0.72, metallic=0.14),
    }


def init_bms():
    return {
        k: bmesh.new()
        for k in ("wall_main", "wall_sec", "trim", "plinth", "glass", "metal", "roof", "awning")
    }


DETAIL_PALETTE = {
    "wall_sec": "#9c968d",
    "trim": "#d2cab9",
    "plinth": "#75726c",
    "metal": "#2b3036",
    "roof": "#52555a",
}


def finalize_all(root, bms, mats, prefix, awning_hex="#264a38"):
    """Emit exactly 3 clean meshes per GLB: Wall_Main (instance-tinted), Glass_Window (TSL night glow), Detail_Mixed (vertex-colored)."""
    if len(bms["wall_main"].verts) > 0:
        finish_bm_mesh(f"{prefix}_wall_main", bms["wall_main"], mats["wall_main"], root)
    else:
        bms["wall_main"].free()

    if len(bms["glass"].verts) > 0:
        finish_bm_mesh(f"{prefix}_glass", bms["glass"], mats["glass"], root)
    else:
        bms["glass"].free()

    pairs = []
    for k in ("wall_sec", "trim", "plinth", "metal", "roof", "awning"):
        bm = bms[k]
        if len(bm.verts) == 0:
            bm.free()
            continue
        col = awning_hex if k == "awning" else DETAIL_PALETTE[k]
        pairs.append((bm, hex_to_linear_rgba(col)))
    if pairs:
        merged = merge_bmeshes_with_colors(pairs)
        finish_bm_mesh(f"{prefix}_detail", merged, mats["detail"], root)


def add_window_z(bms, x0, x1, y0, y1, z_wall, sign_z, sill=True, lintel=True, muntin=True):
    """Articulated recessed window bay on a Z-facing wall (normal along sign_z * +Z)."""
    z_g = z_wall + sign_z * 0.04
    z_f0, z_f1 = sorted((z_wall, z_wall + sign_z * 0.14))
    # Glazing pane
    if sign_z > 0:
        v = [bms["glass"].verts.new(p) for p in [(x0, y0, z_g), (x1, y0, z_g), (x1, y1, z_g), (x0, y1, z_g)]]
    else:
        v = [bms["glass"].verts.new(p) for p in [(x1, y0, z_g), (x0, y0, z_g), (x0, y1, z_g), (x1, y1, z_g)]]
    bms["glass"].faces.new(v)
    # Perimeter frame jambs & head
    fw = 0.09
    box(bms["metal"], x0, x0 + fw, y0, y1, z_f0, z_f1)
    box(bms["metal"], x1 - fw, x1, y0, y1, z_f0, z_f1)
    box(bms["metal"], x0, x1, y1 - fw, y1, z_f0, z_f1)
    box(bms["metal"], x0, x1, y0, y0 + fw, z_f0, z_f1)
    if muntin:
        ym = 0.5 * (y0 + y1)
        box(bms["metal"], x0 + fw, x1 - fw, ym - 0.035, ym + 0.035, z_f0, z_f1)
        if x1 - x0 > 1.35:
            xm = 0.5 * (x0 + x1)
            box(bms["metal"], xm - 0.035, xm + 0.035, y0 + fw, y1 - fw, z_f0, z_f1)
    if sill:
        zs0, zs1 = sorted((z_wall, z_wall + sign_z * 0.24))
        box(bms["trim"], x0 - 0.10, x1 + 0.10, y0 - 0.14, y0 + 0.04, zs0, zs1)
    if lintel:
        zl0, zl1 = sorted((z_wall, z_wall + sign_z * 0.20))
        box(bms["trim"], x0 - 0.12, x1 + 0.12, y1 - 0.02, y1 + 0.22, zl0, zl1)


def add_window_x(bms, z0, z1, y0, y1, x_wall, sign_x, sill=True, lintel=True, muntin=True):
    """Articulated recessed window bay on an X-facing wall (normal along sign_x * +X)."""
    x_g = x_wall + sign_x * 0.04
    x_f0, x_f1 = sorted((x_wall, x_wall + sign_x * 0.14))
    if sign_x > 0:
        v = [bms["glass"].verts.new(p) for p in [(x_g, y0, z1), (x_g, y0, z0), (x_g, y1, z0), (x_g, y1, z1)]]
    else:
        v = [bms["glass"].verts.new(p) for p in [(x_g, y0, z0), (x_g, y0, z1), (x_g, y1, z1), (x_g, y1, z0)]]
    bms["glass"].faces.new(v)
    fw = 0.09
    box(bms["metal"], x_f0, x_f1, y0, y1, z0, z0 + fw)
    box(bms["metal"], x_f0, x_f1, y0, y1, z1 - fw, z1)
    box(bms["metal"], x_f0, x_f1, y1 - fw, y1, z0, z1)
    box(bms["metal"], x_f0, x_f1, y0, y0 + fw, z0, z1)
    if muntin:
        ym = 0.5 * (y0 + y1)
        box(bms["metal"], x_f0, x_f1, ym - 0.035, ym + 0.035, z0 + fw, z1 - fw)
    if sill:
        xs0, xs1 = sorted((x_wall, x_wall + sign_x * 0.24))
        box(bms["trim"], xs0, xs1, y0 - 0.14, y0 + 0.04, z0 - 0.10, z1 + 0.10)
    if lintel:
        xl0, xl1 = sorted((x_wall, x_wall + sign_x * 0.20))
        box(bms["trim"], xl0, xl1, y1 - 0.02, y1 + 0.22, z0 - 0.12, z1 + 0.12)


def add_sloped_awning_z(bm, x0, x1, y_top, y_bot, z_wall, depth, sign_z):
    """Sloped storefront fabric/metal awning projecting along sign_z * +Z (strictly within footprint)."""
    z_out = z_wall + sign_z * depth
    thick = 0.08
    # Top sloped panel + front valance skirt
    p = [
        bm.verts.new((x0, y_top, z_wall)),
        bm.verts.new((x1, y_top, z_wall)),
        bm.verts.new((x1, y_bot, z_out)),
        bm.verts.new((x0, y_bot, z_out)),
        bm.verts.new((x0, y_top - thick, z_wall)),
        bm.verts.new((x1, y_top - thick, z_wall)),
        bm.verts.new((x1, y_bot - 0.28, z_out)),
        bm.verts.new((x0, y_bot - 0.28, z_out)),
    ]
    if sign_z > 0:
        bm.faces.new((p[0], p[3], p[2], p[1]))
        bm.faces.new((p[4], p[5], p[6], p[7]))
        bm.faces.new((p[3], p[7], p[6], p[2]))
        bm.faces.new((p[0], p[4], p[7], p[3]))
        bm.faces.new((p[1], p[2], p[6], p[5]))
    else:
        bm.faces.new((p[0], p[1], p[2], p[3]))
        bm.faces.new((p[4], p[7], p[6], p[5]))
        bm.faces.new((p[3], p[2], p[6], p[7]))
        bm.faces.new((p[0], p[3], p[7], p[4]))
        bm.faces.new((p[1], p[5], p[6], p[2]))


def add_sloped_awning_x(bm, z0, z1, y_top, y_bot, x_wall, depth, sign_x):
    """Sloped storefront awning projecting along sign_x * +X."""
    x_out = x_wall + sign_x * depth
    thick = 0.08
    p = [
        bm.verts.new((x_wall, y_top, z0)),
        bm.verts.new((x_wall, y_top, z1)),
        bm.verts.new((x_out, y_bot, z1)),
        bm.verts.new((x_out, y_bot, z0)),
        bm.verts.new((x_wall, y_top - thick, z0)),
        bm.verts.new((x_wall, y_top - thick, z1)),
        bm.verts.new((x_out, y_bot - 0.28, z1)),
        bm.verts.new((x_out, y_bot - 0.28, z0)),
    ]
    if sign_x > 0:
        bm.faces.new((p[0], p[1], p[2], p[3]))
        bm.faces.new((p[4], p[7], p[6], p[5]))
        bm.faces.new((p[3], p[2], p[6], p[7]))
        bm.faces.new((p[0], p[3], p[7], p[4]))
        bm.faces.new((p[1], p[5], p[6], p[2]))
    else:
        bm.faces.new((p[0], p[3], p[2], p[1]))
        bm.faces.new((p[4], p[5], p[6], p[7]))
        bm.faces.new((p[3], p[7], p[6], p[2]))
        bm.faces.new((p[0], p[4], p[7], p[3]))
        bm.faces.new((p[1], p[2], p[6], p[5]))


def add_rooftop_hvac(bms, cx, cz, y_roof, w=2.2, d=1.5, h=1.15):
    """Compact commercial rooftop HVAC RTU unit on dark steel curb."""
    box(bms["metal"], cx - w * 0.48, cx + w * 0.48, y_roof, y_roof + 0.22, cz - d * 0.48, cz + d * 0.48)
    box(bms["wall_sec"], cx - w * 0.5, cx + w * 0.5, y_roof + 0.22, y_roof + h, cz - d * 0.5, cz + d * 0.5)
    box(bms["metal"], cx - w * 0.42, cx + w * 0.42, y_roof + h, y_roof + h + 0.14, cz - d * 0.36, cz + d * 0.36)


def add_parapet_roof(bms, hx, hz, y_roof, parapet_h=0.95, coping_overhang=0.14):
    """Flat recessed roof membrane surrounded by masonry parapet walls and stone coping cap."""
    pt = 0.42
    box(bms["roof"], -hx + pt, hx - pt, y_roof - 0.15, y_roof, -hz + pt, hz - pt)
    box(bms["wall_main"], -hx, hx, y_roof - 0.15, y_roof + parapet_h, hz - pt, hz)
    box(bms["wall_main"], -hx, hx, y_roof - 0.15, y_roof + parapet_h, -hz, -hz + pt)
    box(bms["wall_main"], -hx, -hx + pt, y_roof - 0.15, y_roof + parapet_h, -hz + pt, hz - pt)
    box(bms["wall_main"], hx - pt, hx, y_roof - 0.15, y_roof + parapet_h, -hz + pt, hz - pt)
    # Stone coping cap
    c = coping_overhang
    y0, y1 = y_roof + parapet_h, y_roof + parapet_h + 0.18
    box(bms["trim"], -hx - c, hx + c, y0, y1, hz - pt - 0.04, hz + c)
    box(bms["trim"], -hx - c, hx + c, y0, y1, -hz - c, -hz + pt + 0.04)
    box(bms["trim"], -hx - c, -hx + pt + 0.04, y0, y1, -hz - c, hz + c)
    box(bms["trim"], hx - pt - 0.04, hx + c, y0, y1, -hz - c, hz + c)


def add_fire_escape_z(bms, xc, y_floors, z_wall, sign_z, width=3.4, depth=0.88):
    """Authentic US wrought-iron zigzag fire escape balconies & diagonal stairways."""
    z0, z1 = sorted((z_wall, z_wall + sign_z * depth))
    z_outer = z_wall + sign_z * (depth - 0.05)
    for idx, yf in enumerate(y_floors):
        # Balcony steel grating frame + support brackets
        box(bms["metal"], xc - width * 0.5, xc + width * 0.5, yf - 0.08, yf + 0.04, z0, z1)
        for bx in (xc - width * 0.44, xc, xc + width * 0.44):
            beam(bms["metal"], (bx, yf - 0.55, z_wall), (bx, yf - 0.04, z_outer), 0.06, 0.06)
        # Front & end handrail bars + vertical balusters
        box(bms["metal"], xc - width * 0.5, xc + width * 0.5, yf + 0.92, yf + 0.98, z_outer - 0.04, z_outer + 0.04)
        box(bms["metal"], xc - width * 0.5, xc + width * 0.5, yf + 0.46, yf + 0.51, z_outer - 0.03, z_outer + 0.03)
        for ex in (xc - width * 0.5, xc + width * 0.5):
            box(bms["metal"], ex - 0.04, ex + 0.04, yf + 0.92, yf + 0.98, z0, z1)
        for k in range(7):
            px = xc - width * 0.5 + (width * k / 6.0)
            box(bms["metal"], px - 0.025, px + 0.025, yf, yf + 0.96, z_outer - 0.025, z_outer + 0.025)
        # Diagonal connecting ladder/stair to next floor up
        if idx + 1 < len(y_floors):
            yn = y_floors[idx + 1]
            x_a = xc - width * 0.34 if idx % 2 == 0 else xc + width * 0.34
            x_b = xc + width * 0.34 if idx % 2 == 0 else xc - width * 0.34
            z_lad = z_wall + sign_z * (depth * 0.58)
            beam(bms["metal"], (x_a, yf + 0.04, z_lad - 0.14), (x_b, yn - 0.04, z_lad - 0.14), 0.06, 0.12)
            beam(bms["metal"], (x_a, yf + 0.04, z_lad + 0.14), (x_b, yn - 0.04, z_lad + 0.14), 0.06, 0.12)


# ── 1. Apartments: Pre-war US Brick Apartment (18 x 12 x 16.5 m) ─────────────────────────────

def build_apt_prewar_brick(out_path: Path):
    reset_scene()
    root = make_group("US_Apt_Prewar_Brick")
    mats = make_urban_materials()
    bms = init_bms()

    # Keep body inset so fire escape (0.88 m) and cornice (0.42 m) stay strictly within 18 x 12 m
    hx, hz = 8.45, 5.05
    y_plinth = 1.25
    y_roof = 15.20

    # Deep foundation plinth + rusticated base story trim
    box(bms["plinth"], -hx - 0.10, hx + 0.10, PLINTH_DEPTH, y_plinth, -hz - 0.10, hz + 0.10)
    box(bms["trim"], -hx - 0.18, hx + 0.18, y_plinth - 0.14, y_plinth + 0.16, -hz - 0.18, hz + 0.18)

    # Main brick massing (5 stories)
    box(bms["wall_main"], -hx, hx, y_plinth, y_roof, -hz, hz)
    # 1st/2nd floor limestone belt course & heavy corbelled roof cornice
    box(bms["trim"], -hx - 0.16, hx + 0.16, 4.10, 4.34, -hz - 0.16, hz + 0.16)
    box(bms["trim"], -hx - 0.42, hx + 0.42, y_roof - 0.42, y_roof + 0.06, -hz - 0.42, hz + 0.42)
    box(bms["trim"], -hx - 0.24, hx + 0.24, y_roof - 0.68, y_roof - 0.42, -hz - 0.24, hz + 0.24)
    add_parapet_roof(bms, hx, hz, y_roof, parapet_h=1.05, coping_overhang=0.16)

    # Recessed central arched limestone entry stoop on front (+Z) & back (-Z)
    for sz in (1, -1):
        zw = sz * hz
        # Stone entry surround & pediment hood
        zs0, zs1 = sorted((zw, zw + sz * 0.34))
        box(bms["trim"], -1.65, 1.65, 0.0, 3.65, zs0, zs1)
        box(bms["trim"], -1.85, 1.85, 3.55, 3.92, *sorted((zw, zw + sz * 0.52)))
        # Recessed dark vestibule door + transom glazing
        add_window_z(bms, -0.95, 0.95, 0.65, 3.25, zw + sz * 0.16, sz, sill=False, lintel=False, muntin=True)
        # 3 stone entry steps + low cheek walls (strictly within nominal D=12 => hz+0.90=5.95 <= 6.0)
        for st in range(3):
            z_step0, z_step1 = sorted((zw + sz * (0.28 + st * 0.20), zw + sz * (0.50 + st * 0.20)))
            box(bms["plinth"], -1.35, 1.35, 0.0, 0.62 - st * 0.18, z_step0, z_step1)
        for cx in (-1.42, 1.42):
            box(bms["trim"], cx - 0.14, cx + 0.14, 0.0, 1.15, *sorted((zw, zw + sz * 0.88)))

    # 5 window bays along long faces (+Z/-Z), 4 upper floors + 4 flanking bays on ground floor
    bay_xs = [-6.4, -3.4, 0.0, 3.4, 6.4]
    floor_ys = [1.55, 4.75, 7.55, 10.35, 13.05]
    for sz in (1, -1):
        zw = sz * hz
        for fi, yb in enumerate(floor_ys):
            for bx in bay_xs:
                if fi == 0 and abs(bx) < 0.5:
                    continue  # Entry portal occupies center ground bay
                add_window_z(bms, bx - 0.72, bx + 0.72, yb, yb + 1.85, zw, sz)
        # Iconic wrought-iron fire escape spanning center-right bays on floors 2..5
        add_fire_escape_z(bms, 1.70, [4.55, 7.35, 10.15, 12.85], zw, sz, width=3.9, depth=0.86)

    # 3 window bays on both short ends (+X/-X)
    end_zs = [-3.1, 0.0, 3.1]
    for sx in (1, -1):
        xw = sx * hx
        for yb in floor_ys:
            for bz in end_zs:
                add_window_x(bms, bz - 0.68, bz + 0.68, yb, yb + 1.85, xw, sx)

    # Rooftop stair bulkhead, brick chimney, water tank cradle & HVAC
    box(bms["wall_main"], -2.4, 1.2, y_roof, y_roof + 2.75, -1.8, 1.4)
    box(bms["trim"], -2.55, 1.35, y_roof + 2.75, y_roof + 2.95, -1.95, 1.55)
    box(bms["metal"], 1.18, 1.26, y_roof + 0.1, y_roof + 2.15, -0.55, 0.55)
    box(bms["wall_main"], -6.8, -5.6, y_roof, y_roof + 2.4, 2.2, 3.3)
    box(bms["trim"], -6.92, -5.48, y_roof + 2.4, y_roof + 2.58, 2.08, 3.42)
    add_rooftop_hvac(bms, 4.8, -1.5, y_roof, w=2.2, d=1.5, h=1.1)

    finalize_all(root, bms, mats, "AptPrewar")
    export_glb(out_path)


# ── 2. Apartments: Modern US Podium Mid-Rise (22 x 13.5 x 18.5 m) ────────────────────────────

def build_apt_modern_midrise(out_path: Path):
    reset_scene()
    root = make_group("US_Apt_Modern_Midrise")
    mats = make_urban_materials()
    bms = init_bms()

    hx, hz = 10.55, 5.90  # leaves 0.85 m margin inside 22 x 13.5 m for balconies & canopies
    y_pod = 4.20
    y_roof = 17.30

    # Ground podium plinth + darker architectural concrete/brick base
    box(bms["plinth"], -hx - 0.08, hx + 0.08, PLINTH_DEPTH, 0.35, -hz - 0.08, hz + 0.08)
    box(bms["wall_sec"], -hx + 0.35, hx - 0.35, 0.35, y_pod, -hz + 0.35, hz - 0.35)
    # Podium structural perimeter columns & sleek metal canopy slab
    for bx in (-10.2, -6.1, -2.0, 2.0, 6.1, 10.2):
        for sz in (1, -1):
            box(bms["trim"], bx - 0.32, bx + 0.32, 0.0, y_pod, sz * (hz - 0.52), sz * (hz + 0.06))
    box(bms["metal"], -hx - 0.28, hx + 0.28, y_pod - 0.24, y_pod + 0.16, -hz - 0.42, hz + 0.42)

    # Full-height ground-floor podium storefront glass
    for sz in (1, -1):
        zw = sz * (hz - 0.35)
        for xa, xb in ((-9.8, -6.5), (-5.7, -2.4), (-1.6, 1.6), (2.4, 5.7), (6.5, 9.8)):
            add_window_z(bms, xa, xb, 0.45, 3.65, zw, sz, sill=False, lintel=False, muntin=True)

    # Upper 4 residential stories with alternating cladding bays
    box(bms["wall_main"], -hx, hx, y_pod, y_roof, -hz, hz)
    # Contrasting projecting vertical panel bays on outer wings
    for x0, x1 in ((-hx - 0.04, -5.8), (5.8, hx + 0.04)):
        box(bms["wall_sec"], x0, x1, y_pod + 0.15, y_roof + 0.55, -hz - 0.12, hz + 0.12)
    add_parapet_roof(bms, hx, hz, y_roof, parapet_h=0.90, coping_overhang=0.14)

    # Upper floor windows + cantilevered recessed-style glass/metal balconies on center bays
    floor_ys = [4.75, 7.85, 10.95, 14.05]
    bal_xs = [-3.9, 0.0, 3.9]
    wing_xs = [-8.1, 8.1]
    for sz in (1, -1):
        zw = sz * hz
        for yb in floor_ys:
            for wx in wing_xs:
                add_window_z(bms, wx - 1.35, wx + 1.35, yb + 0.35, yb + 2.35, zw + sz * 0.12, sz, sill=True, lintel=False)
            for bx in bal_xs:
                # Sliding glass balcony door
                add_window_z(bms, bx - 1.25, bx + 1.25, yb - 0.10, yb + 2.35, zw, sz, sill=False, lintel=False)
                # Cantilevered concrete slab + dark aluminum railing + translucent guard rail
                zb0, zb1 = sorted((zw, zw + sz * 0.80))
                z_rail = zw + sz * 0.76
                box(bms["trim"], bx - 1.48, bx + 1.48, yb - 0.24, yb - 0.04, zb0, zb1)
                box(bms["metal"], bx - 1.48, bx + 1.48, yb + 0.86, yb + 0.94, z_rail - 0.04, z_rail + 0.04)
                for rx in (bx - 1.45, bx - 0.48, bx + 0.48, bx + 1.45):
                    box(bms["metal"], rx - 0.03, rx + 0.03, yb - 0.04, yb + 0.92, z_rail - 0.03, z_rail + 0.03)
                for ex in (bx - 1.45, bx + 1.45):
                    box(bms["metal"], ex - 0.03, ex + 0.03, yb + 0.86, yb + 0.94, zb0, zb1)

    # End facade windows (+X/-X)
    for sx in (1, -1):
        xw = sx * (hx + 0.04)
        for yb in floor_ys:
            for bz in (-3.2, 0.0, 3.2):
                add_window_x(bms, bz - 0.95, bz + 0.95, yb + 0.35, yb + 2.35, xw, sx, sill=True, lintel=False)

    # Screened mechanical penthouse on roof
    box(bms["wall_sec"], -5.2, 5.2, y_roof, y_roof + 2.35, -2.4, 2.4)
    box(bms["metal"], -5.32, 5.32, y_roof + 2.25, y_roof + 2.48, -2.52, 2.52)
    add_rooftop_hvac(bms, 7.2, 0.0, y_roof, w=2.4, d=1.8, h=1.2)

    finalize_all(root, bms, mats, "AptModern")
    export_glb(out_path)


# ── 3. Offices: US Curtain-Wall Office Tower (24 x 18 x 32.0 m) ──────────────────────────────

def build_office_curtainwall(out_path: Path):
    reset_scene()
    root = make_group("US_Office_Curtainwall")
    mats = make_urban_materials()
    bms = init_bms()

    hx, hz = 11.4, 8.4  # stays strictly inside 24 x 18 m with mullions & lobby marquee
    y_lob = 6.20
    y_mid = 25.40
    y_top = 30.80

    # Deep granite base plinth + double-height recessed colonnade lobby
    box(bms["plinth"], -hx - 0.15, hx + 0.15, PLINTH_DEPTH, 0.45, -hz - 0.15, hz + 0.15)
    box(bms["wall_sec"], -hx + 1.15, hx - 1.15, 0.45, y_lob, -hz + 1.15, hz - 1.15)
    # Recessed lobby glass on all 4 sides
    for sz in (1, -1):
        add_window_z(bms, -hx + 1.35, hx - 1.35, 0.55, y_lob - 0.45, sz * (hz - 1.15), sz, sill=False, lintel=False, muntin=False)
    for sx in (1, -1):
        add_window_x(bms, -hz + 1.35, hz - 1.35, 0.55, y_lob - 0.45, sx * (hx - 1.15), sx, sill=False, lintel=False, muntin=False)
    # Perimeter granite colonnade columns
    col_xs = [-10.8, -7.2, -3.6, 0.0, 3.6, 7.2, 10.8]
    col_zs = [-7.8, -3.9, 0.0, 3.9, 7.8]
    for cx in col_xs:
        for cz in (-7.8, 7.8):
            box(bms["trim"], cx - 0.42, cx + 0.42, 0.0, y_lob, cz - 0.42, cz + 0.42)
    for cz in col_zs[1:-1]:
        for cx in (-10.8, 10.8):
            box(bms["trim"], cx - 0.42, cx + 0.42, 0.0, y_lob, cz - 0.42, cz + 0.42)
    # Projecting metallic lobby entrance marquee on +Z & -Z
    for sz in (1, -1):
        zm0, zm1 = sorted((sz * (hz - 0.4), sz * (hz + 0.52)))
        box(bms["metal"], -4.4, 4.4, 4.15, 4.62, zm0, zm1)

    # Main curtain-wall shaft (6 full floors: y_lob .. y_mid)
    box(bms["glass"], -hx + 0.12, hx - 0.12, y_lob, y_mid, -hz + 0.12, hz - 0.12)
    # Horizontal aluminum/masonry spandrel floor bands
    floor_step = 3.20
    y_spandrels = [y_lob + k * floor_step for k in range(7)]
    for ys in y_spandrels:
        box(bms["wall_main"], -hx - 0.06, hx + 0.06, ys - 0.48, ys + 0.44, -hz - 0.06, hz + 0.06)
        box(bms["metal"], -hx - 0.16, hx + 0.16, ys - 0.52, ys - 0.44, -hz - 0.16, hz + 0.16)
        box(bms["metal"], -hx - 0.16, hx + 0.16, ys + 0.40, ys + 0.48, -hz - 0.16, hz + 0.16)
    # Crisp projecting vertical aluminum mullions on all 4 facades
    for mx in [(-hx + k * (2 * hx / 12.0)) for k in range(13)]:
        box(bms["metal"], mx - 0.11, mx + 0.11, y_lob, y_mid + 0.55, hz - 0.18, hz + 0.24)
        box(bms["metal"], mx - 0.11, mx + 0.11, y_lob, y_mid + 0.55, -hz - 0.24, -hz + 0.18)
    for mz in [(-hz + k * (2 * hz / 8.0)) for k in range(9)]:
        box(bms["metal"], hx - 0.18, hx + 0.24, y_lob, y_mid + 0.55, mz - 0.11, mz + 0.11)
        box(bms["metal"], -hx - 0.24, -hx + 0.18, y_lob, y_mid + 0.55, mz - 0.11, mz + 0.11)
    # Corner solid architectural piers
    for sx in (1, -1):
        for sz in (1, -1):
            box(bms["wall_main"], sx * (hx - 0.95), sx * (hx + 0.08), y_lob, y_mid + 0.55, sz * (hz - 0.95), sz * (hz + 0.08))

    # Stepped-back upper executive crown (2 stories: y_mid .. y_top)
    chx, chz = hx - 1.65, hz - 1.45
    box(bms["roof"], -hx + 0.2, hx - 0.2, y_mid - 0.1, y_mid + 0.05, -hz + 0.2, hz - 0.2)
    box(bms["glass"], -chx + 0.08, chx - 0.08, y_mid, y_top, -chz + 0.08, chz - 0.08)
    for ys in (y_mid + 2.7, y_top):
        box(bms["wall_main"], -chx - 0.08, chx + 0.08, ys - 0.42, ys + 0.36, -chz - 0.08, chz + 0.08)
    for mx in [(-chx + k * (2 * chx / 10.0)) for k in range(11)]:
        box(bms["metal"], mx - 0.09, mx + 0.09, y_mid, y_top + 0.45, chz - 0.14, chz + 0.18)
        box(bms["metal"], mx - 0.09, mx + 0.09, y_mid, y_top + 0.45, -chz - 0.18, -chz + 0.14)
    for mz in [(-chz + k * (2 * chz / 6.0)) for k in range(7)]:
        box(bms["metal"], chx - 0.14, chx + 0.18, y_mid, y_top + 0.45, mz - 0.09, mz + 0.09)
        box(bms["metal"], -chx - 0.18, -chx + 0.14, y_mid, y_top + 0.45, mz - 0.09, mz + 0.09)
    add_parapet_roof(bms, chx, chz, y_top, parapet_h=0.85, coping_overhang=0.14)

    # Rooftop louvered mechanical penthouse & cooling tower shroud
    box(bms["wall_sec"], -5.8, 5.8, y_top, y_top + 3.2, -3.4, 3.4)
    box(bms["metal"], -5.95, 5.95, y_top + 0.6, y_top + 2.5, -3.48, 3.48)
    box(bms["trim"], -6.05, 6.05, y_top + 3.15, y_top + 3.42, -3.58, 3.58)

    finalize_all(root, bms, mats, "OfficeCurtain")
    export_glb(out_path)


# ── 4. Offices: US Precast / Limestone Office Block (22 x 15 x 20.0 m) ───────────────────────

def build_office_precast(out_path: Path):
    reset_scene()
    root = make_group("US_Office_Precast")
    mats = make_urban_materials()
    bms = init_bms()

    hx, hz = 10.45, 6.95  # leaves margin inside 22 x 15 m for piers, cornice & canopy
    y_lob = 4.40
    y_roof = 18.80

    # Stone foundation plinth + recessed lobby base
    box(bms["plinth"], -hx - 0.12, hx + 0.12, PLINTH_DEPTH, 0.55, -hz - 0.12, hz + 0.12)
    box(bms["wall_sec"], -hx + 0.40, hx - 0.40, 0.55, y_lob, -hz + 0.40, hz - 0.40)
    # Recessed continuous upper glazing core
    box(bms["glass"], -hx + 0.28, hx - 0.28, y_lob, y_roof, -hz + 0.28, hz - 0.28)
    # Ground-floor lobby glazing & metal entrance canopy
    for sz in (1, -1):
        zw = sz * (hz - 0.40)
        add_window_z(bms, -hx + 0.85, hx - 0.85, 0.65, y_lob - 0.55, zw, sz, sill=False, lintel=False, muntin=True)
        box(bms["metal"], -3.4, 3.4, 3.55, 3.88, *sorted((sz * (hz - 0.35), sz * (hz + 0.48))))
    for sx in (1, -1):
        add_window_x(bms, -hz + 0.85, hz - 0.85, 0.65, y_lob - 0.55, sx * (hx - 0.40), sx, sill=False, lintel=False, muntin=True)

    # Horizontal precast spandrel bands (5 stories)
    floor_ys = [4.40, 7.95, 11.50, 15.05, y_roof]
    for ys in floor_ys:
        box(bms["wall_main"], -hx - 0.05, hx + 0.05, ys - 0.62, ys + 0.45, -hz - 0.05, hz + 0.05)
        box(bms["trim"], -hx - 0.16, hx + 0.16, ys - 0.68, ys - 0.52, -hz - 0.16, hz + 0.16)

    # Deep vertical precast piers creating crisp punched-ribbon shadow rhythm
    pier_xs = [-10.0, -7.15, -4.3, -1.45, 1.45, 4.3, 7.15, 10.0]
    for px in pier_xs:
        for sz in (1, -1):
            box(bms["wall_main"], px - 0.48, px + 0.48, 0.0, y_roof + 0.45, *sorted((sz * (hz - 0.45), sz * (hz + 0.22))))
        # Window vertical dividers inside ribbon
        if px < 9.5:
            mx = px + 1.425
            for sz in (1, -1):
                box(bms["metal"], mx - 0.06, mx + 0.06, y_lob, y_roof, *sorted((sz * (hz - 0.30), sz * (hz - 0.14))))

    pier_zs = [-6.5, -3.25, 0.0, 3.25, 6.5]
    for pz in pier_zs:
        for sx in (1, -1):
            box(bms["wall_main"], *sorted((sx * (hx - 0.45), sx * (hx + 0.22))), 0.0, y_roof + 0.45, pz - 0.48, pz + 0.48)

    # Crown cornice & parapet + rooftop elevator penthouse + twin HVAC
    box(bms["trim"], -hx - 0.34, hx + 0.34, y_roof + 0.18, y_roof + 0.52, -hz - 0.34, hz + 0.34)
    add_parapet_roof(bms, hx, hz, y_roof, parapet_h=1.05, coping_overhang=0.18)
    box(bms["wall_sec"], -3.8, 3.8, y_roof, y_roof + 2.8, -2.5, 2.5)
    box(bms["trim"], -3.95, 3.95, y_roof + 2.75, y_roof + 2.98, -2.65, 2.65)
    add_rooftop_hvac(bms, -6.8, 0.0, y_roof, w=2.4, d=1.8, h=1.2)
    add_rooftop_hvac(bms, 6.8, 0.0, y_roof, w=2.4, d=1.8, h=1.2)

    finalize_all(root, bms, mats, "OfficePrecast")
    export_glb(out_path)


# ── 5. Commercial District: 3-Story Corner Commercial Block (18 x 14 x 12.5 m) ───────────────

def build_commercial_corner(out_path: Path):
    reset_scene()
    root = make_group("US_Commercial_Corner")
    mats = make_urban_materials()
    bms = init_bms()

    hx, hz = 8.15, 6.10  # leaves 0.85 m for storefront awnings & heavy cornice inside 18 x 14 m
    y_sf = 4.35
    y_roof = 11.45

    # Foundation plinth + ground-floor dark cast-iron/stone storefront zone
    box(bms["plinth"], -hx - 0.10, hx + 0.10, PLINTH_DEPTH, 0.72, -hz - 0.10, hz + 0.10)
    box(bms["wall_sec"], -hx + 0.25, hx - 0.25, 0.72, y_sf, -hz + 0.25, hz - 0.25)
    # Upper 2 floors brick commercial block
    box(bms["wall_main"], -hx, hx, y_sf, y_roof, -hz, hz)
    # Storefront cast-iron cornice belt & upper dentil cornice
    box(bms["trim"], -hx - 0.26, hx + 0.26, y_sf - 0.28, y_sf + 0.16, -hz - 0.26, hz + 0.26)
    box(bms["trim"], -hx - 0.44, hx + 0.44, y_roof - 0.36, y_roof + 0.12, -hz - 0.44, hz + 0.44)
    # Decorative dentil blocks under roof cornice
    for dx in [(-hx + 0.5 + k * 0.95) for k in range(17)]:
        for sz in (1, -1):
            box(bms["trim"], dx - 0.16, dx + 0.16, y_roof - 0.62, y_roof - 0.36, *sorted((sz * hz, sz * (hz + 0.24))))
    add_parapet_roof(bms, hx, hz, y_roof, parapet_h=0.95, coping_overhang=0.16)

    # Ground-floor plate-glass storefronts + cast-iron pilasters + dual awnings (long & short sides!)
    for sz in (1, -1):
        zw = sz * (hz - 0.25)
        for px in (-7.9, -4.0, 0.0, 4.0, 7.9):
            box(bms["metal"], px - 0.22, px + 0.22, 0.0, y_sf, *sorted((sz * (hz - 0.32), sz * (hz + 0.12))))
        for xa, xb in ((-7.5, -4.4), (-3.6, -0.4), (0.4, 3.6), (4.4, 7.5)):
            add_window_z(bms, xa, xb, 0.78, 3.65, zw, sz, sill=False, lintel=False, muntin=True)
            add_sloped_awning_z(bms["awning"], xa - 0.08, xb + 0.08, 3.82, 3.12, sz * hz, 0.82, sz)

    for sx in (1, -1):
        xw = sx * (hx - 0.25)
        for pz in (-5.8, -1.95, 1.95, 5.8):
            box(bms["metal"], *sorted((sx * (hx - 0.32), sx * (hx + 0.12))), 0.0, y_sf, pz - 0.22, pz + 0.22)
        for za, zb in ((-5.4, -2.35), (-1.55, 1.55), (2.35, 5.4)):
            add_window_x(bms, za, zb, 0.78, 3.65, xw, sx, sill=False, lintel=False, muntin=True)
            add_sloped_awning_x(bms["awning"], za - 0.08, zb + 0.08, 3.82, 3.12, sx * hx, 0.76, sx)

    # Upper floors paired commercial windows with stone sills & heavy lintels
    for yb in (5.05, 8.20):
        for sz in (1, -1):
            for bx in (-6.0, -2.0, 2.0, 6.0):
                add_window_z(bms, bx - 1.05, bx + 1.05, yb, yb + 2.10, sz * hz, sz)
        for sx in (1, -1):
            for bz in (-3.8, 0.0, 3.8):
                add_window_x(bms, bz - 0.95, bz + 0.95, yb, yb + 2.10, sx * hx, sx)

    add_rooftop_hvac(bms, -3.5, 1.2, y_roof, w=2.2, d=1.6, h=1.1)
    add_rooftop_hvac(bms, 3.8, -1.5, y_roof, w=2.0, d=1.5, h=1.05)

    finalize_all(root, bms, mats, "CommCorner", awning_hex="#234836")
    export_glb(out_path)


# ── 6. Commercial District: 1-2 Story Retail / Market Block (20 x 13 x 7.2 m) ────────────────

def build_commercial_retail(out_path: Path):
    reset_scene()
    root = make_group("US_Commercial_Retail")
    mats = make_urban_materials()
    bms = init_bms()

    hx, hz = 9.15, 5.60  # leaves 0.85 m inside 20 x 13 m for awnings & pilaster piers
    y_roof = 5.85

    # Foundation plinth + main masonry block
    box(bms["plinth"], -hx - 0.10, hx + 0.10, PLINTH_DEPTH, 0.65, -hz - 0.10, hz + 0.10)
    box(bms["wall_main"], -hx, hx, 0.65, y_roof, -hz, hz)
    # Recessed ground storefront faces on +Z & -Z
    box(bms["wall_sec"], -hx + 0.45, hx - 0.45, 0.65, 4.15, -hz - 0.01, hz + 0.01)

    # Stepped commercial parapet (raised central architectural fascia band — zero invented text)
    add_parapet_roof(bms, hx, hz, y_roof, parapet_h=1.05, coping_overhang=0.14)
    for sz in (1, -1):
        zp0, zp1 = sorted((sz * (hz - 0.44), sz * (hz + 0.04)))
        box(bms["wall_main"], -5.2, 5.2, y_roof + 1.05, y_roof + 1.85, zp0, zp1)
        box(bms["trim"], -5.4, 5.4, y_roof + 1.85, y_roof + 2.04, *sorted((sz * (hz - 0.48), sz * (hz + 0.16))))
        # Decorative stone sign-band trim frame (clean architectural relief, no text)
        box(bms["trim"], -hx - 0.16, hx + 0.16, 4.35, 4.55, *sorted((sz * hz, sz * (hz + 0.18))))
        box(bms["trim"], -hx - 0.16, hx + 0.16, 5.55, 5.75, *sorted((sz * hz, sz * (hz + 0.18))))

    # Masonry pilasters + 4 wide storefront glazing bays + ribbed awnings
    pil_xs = [-8.9, -4.45, 0.0, 4.45, 8.9]
    for sz in (1, -1):
        for px in pil_xs:
            box(bms["wall_main"], px - 0.36, px + 0.36, 0.0, y_roof + 1.05, *sorted((sz * (hz - 0.30), sz * (hz + 0.22))))
        for xa, xb in ((-8.35, -5.0), (-3.9, -0.55), (0.55, 3.9), (5.0, 8.35)):
            add_window_z(bms, xa, xb, 0.72, 3.72, sz * (hz - 0.28), sz, sill=False, lintel=False, muntin=True)
            add_sloped_awning_z(bms["awning"], xa - 0.12, xb + 0.12, 4.18, 3.42, sz * hz, 0.84, sz)

    # Clerestory side windows on ends (+X/-X)
    for sx in (1, -1):
        for bz in (-3.2, 0.0, 3.2):
            add_window_x(bms, bz - 1.05, bz + 1.05, 2.55, 4.05, sx * hx, sx, sill=True, lintel=True, muntin=True)

    # Twin rooftop RTUs
    add_rooftop_hvac(bms, -4.5, 0.5, y_roof, w=2.4, d=1.8, h=1.15)
    add_rooftop_hvac(bms, 4.5, -0.8, y_roof, w=2.4, d=1.8, h=1.15)

    finalize_all(root, bms, mats, "CommRetail", awning_hex="#293d54")
    export_glb(out_path)


# ── 7. Street-Front: US Main Street Brick Row Storefront (12 x 11 x 10.5 m) ──────────────────

def build_streetfront_mainst(out_path: Path):
    reset_scene()
    root = make_group("US_Streetfront_MainSt")
    mats = make_urban_materials()
    bms = init_bms()

    hx, hz = 5.65, 4.65  # leaves 0.85 m inside 12 x 11 m for awning & corbel cornice
    y_sf = 3.95
    y_roof = 9.45

    box(bms["plinth"], -hx - 0.08, hx + 0.08, PLINTH_DEPTH, 0.65, -hz - 0.08, hz + 0.08)
    box(bms["wall_main"], -hx, hx, 0.65, y_roof, -hz, hz)
    # Cast-iron storefront belt + stepped brick corbel cornice
    box(bms["trim"], -hx - 0.18, hx + 0.18, y_sf - 0.22, y_sf + 0.14, -hz - 0.22, hz + 0.22)
    box(bms["trim"], -hx - 0.30, hx + 0.30, y_roof - 0.32, y_roof + 0.10, -hz - 0.34, hz + 0.34)
    add_parapet_roof(bms, hx, hz, y_roof, parapet_h=0.95, coping_overhang=0.14)
    # Raised central Main St parapet tablet crest on +Z & -Z
    for sz in (1, -1):
        box(bms["wall_main"], -2.6, 2.6, y_roof + 0.95, y_roof + 1.55, *sorted((sz * (hz - 0.42), sz * hz)))
        box(bms["trim"], -2.75, 2.75, y_roof + 1.55, y_roof + 1.72, *sorted((sz * (hz - 0.46), sz * (hz + 0.14))))

    # Classic Main St recessed center shop door flanked by display windows + full awning
    for sz in (1, -1):
        zw = sz * hz
        # Recessed shop vestibule
        box(bms["wall_sec"], -1.05, 1.05, 0.0, 3.45, *sorted((zw - sz * 0.65, zw - sz * 0.05)))
        add_window_z(bms, -0.78, 0.78, 0.15, 3.25, zw - sz * 0.55, sz, sill=False, lintel=False, muntin=True)
        # Flanking display shop windows on tile kickplates
        for xa, xb in ((-5.15, -1.35), (1.35, 5.15)):
            box(bms["wall_sec"], xa, xb, 0.0, 0.78, *sorted((zw - sz * 0.22, zw + sz * 0.06)))
            add_window_z(bms, xa + 0.12, xb - 0.12, 0.78, 3.35, zw - sz * 0.12, sz, sill=False, lintel=False, muntin=True)
        # Cast-iron side & center piers
        for px in (-5.42, -1.20, 1.20, 5.42):
            box(bms["metal"], px - 0.16, px + 0.16, 0.0, y_sf, *sorted((zw - sz * 0.18, zw + sz * 0.10)))
        add_sloped_awning_z(bms["awning"], -5.35, 5.35, 3.72, 2.98, zw, 0.82, sz)

        # 2nd & 3rd floor paired tall double-hung sash windows
        for yb in (4.55, 7.15):
            for bx in (-3.6, 0.0, 3.6):
                add_window_z(bms, bx - 0.76, bx + 0.76, yb, yb + 1.82, zw, sz)

    # Party-wall side faces (+X/-X) get restrained secondary windows so detached placements still look rich
    for sx in (1, -1):
        for yb in (4.55, 7.15):
            for bz in (-2.0, 2.0):
                add_window_x(bms, bz - 0.60, bz + 0.60, yb, yb + 1.65, sx * hx, sx)

    # Rear brick chimney & small rooftop HVAC
    box(bms["wall_main"], -4.4, -3.5, y_roof, y_roof + 1.9, -3.4, -2.5)
    box(bms["trim"], -4.5, -3.4, y_roof + 1.9, y_roof + 2.06, -3.5, -2.4)
    add_rooftop_hvac(bms, 2.2, 0.0, y_roof, w=1.7, d=1.3, h=0.95)

    finalize_all(root, bms, mats, "StreetMainSt", awning_hex="#6e2629")
    export_glb(out_path)


# ── 8. Street-Front: Classic US Brownstone / Rowhouse (10 x 12 x 11.5 m) ─────────────────────

def build_streetfront_brownstone(out_path: Path):
    reset_scene()
    root = make_group("US_Streetfront_Brownstone")
    mats = make_urban_materials()
    bms = init_bms()

    # Long axis = X (10 m -> hx=4.65 m), depth = Z (12 m -> hz=4.85 m; leaves 1.15 m for stoop & bay window!)
    hx, hz = 4.65, 4.85
    y_garden = 2.05
    y_roof = 10.35

    # Rusticated stone garden-level base + main brownstone/brick upper massing
    box(bms["plinth"], -hx - 0.08, hx + 0.08, PLINTH_DEPTH, y_garden, -hz - 0.08, hz + 0.08)
    box(bms["trim"], -hx - 0.14, hx + 0.14, y_garden - 0.14, y_garden + 0.14, -hz - 0.14, hz + 0.14)
    box(bms["wall_main"], -hx, hx, y_garden, y_roof, -hz, hz)
    # Heavy bracketed crown cornice & Mansard/parapet trim
    box(bms["trim"], -hx - 0.30, hx + 0.30, y_roof - 0.36, y_roof + 0.16, -hz - 0.38, hz + 0.38)
    for dx in (-4.1, -2.7, -1.35, 0.0, 1.35, 2.7, 4.1):
        for sz in (1, -1):
            box(bms["trim"], dx - 0.14, dx + 0.14, y_roof - 0.72, y_roof - 0.36, *sorted((sz * hz, sz * (hz + 0.30))))
    add_parapet_roof(bms, hx, hz, y_roof, parapet_h=0.95, coping_overhang=0.14)

    # Articulated front (+Z) & rear (-Z) brownstone facades: bay window + high stoop!
    for sz in (1, -1):
        zw = sz * hz
        # Projecting 3-sided bay window stack on left half (x in [-3.8, -0.3], floors 1..2: y = 2.05..7.55)
        z_bay = zw + sz * 0.72
        zb0, zb1 = sorted((zw, z_bay))
        box(bms["plinth"], -3.85, -0.25, PLINTH_DEPTH, y_garden, zb0, zb1)
        box(bms["wall_main"], -3.80, -0.30, y_garden, 7.65, zb0, zb1)
        box(bms["trim"], -3.92, -0.18, 7.58, 7.92, *sorted((zw, zw + sz * 0.84)))
        # Bay window sash panes on floors 1 & 2 + garden window
        add_window_z(bms, -2.85, -1.25, 0.45, 1.75, z_bay, sz, sill=True, lintel=False, muntin=True)
        for yb in (2.55, 5.20):
            add_window_z(bms, -3.45, -2.35, yb, yb + 1.95, z_bay, sz, sill=True, lintel=True, muntin=True)
            add_window_z(bms, -1.75, -0.65, yb, yb + 1.95, z_bay, sz, sill=True, lintel=True, muntin=True)

        # Raised brownstone entry stoop on right half (x in [1.1, 3.8], strictly within hz + 1.12 = 5.97 <= 6.0)
        box(bms["trim"], 1.15, 3.85, 2.0, 5.05, *sorted((zw, zw + sz * 0.28)))
        box(bms["trim"], 1.00, 4.00, 4.98, 5.34, *sorted((zw, zw + sz * 0.48)))
        add_window_z(bms, 1.65, 3.35, 2.15, 4.65, zw + sz * 0.14, sz, sill=False, lintel=False, muntin=True)
        # 5 stoop steps climbing from sidewalk (y=0) to parlor floor (y=2.0)
        for st in range(5):
            zs_a, zs_b = sorted((zw + sz * (0.20 + st * 0.18), zw + sz * (0.40 + st * 0.18)))
            box(bms["plinth"], 1.35, 3.65, 0.0, 2.00 - st * 0.36, zs_a, zs_b)
        # Stone stoop cheek balustrades & wrought-iron handrails
        for cx in (1.25, 3.75):
            box(bms["trim"], cx - 0.16, cx + 0.16, 0.0, 1.35, *sorted((zw, zw + sz * 1.10)))
            beam(bms["metal"], (cx, 2.95, zw + sz * 0.22), (cx, 1.25, zw + sz * 1.08), 0.07, 0.07)

        # 2nd floor window over entry + 3rd floor full row of 3 tall sash windows
        add_window_z(bms, 1.75, 3.25, 5.20, 7.15, zw, sz)
        for bx in (-3.05, -0.45, 2.50):
            add_window_z(bms, bx - 0.72, bx + 0.72, 7.95, 9.65, zw, sz)

    # Restrained side windows on +X/-X
    for sx in (1, -1):
        for yb in (2.65, 5.30, 7.95):
            for bz in (-2.0, 2.0):
                add_window_x(bms, bz - 0.58, bz + 0.58, yb, yb + 1.65, sx * hx, sx)

    # Twin rowhouse brick chimneys
    for cx in (-3.6, 3.6):
        box(bms["wall_main"], cx - 0.45, cx + 0.45, y_roof, y_roof + 1.75, -1.8, -0.9)
        box(bms["trim"], cx - 0.54, cx + 0.54, y_roof + 1.75, y_roof + 1.90, -1.9, -0.8)

    finalize_all(root, bms, mats, "StreetBrownstone")
    export_glb(out_path)


BUILDERS = {
    "us-apt-prewar-brick": build_apt_prewar_brick,
    "us-apt-modern-midrise": build_apt_modern_midrise,
    "us-office-curtainwall": build_office_curtainwall,
    "us-office-precast": build_office_precast,
    "us-commercial-corner": build_commercial_corner,
    "us-commercial-retail": build_commercial_retail,
    "us-streetfront-mainst": build_streetfront_mainst,
    "us-streetfront-brownstone": build_streetfront_brownstone,
}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if not argv:
        raise SystemExit("Usage: blender -b --python us_urban_buildings.py -- <out_dir> [names...]")
    out_dir = Path(argv[0])
    out_dir.mkdir(parents=True, exist_ok=True)
    names = argv[1:] if len(argv) > 1 else list(BUILDERS.keys())
    for name in names:
        if name not in BUILDERS:
            raise SystemExit(f"Unknown urban building model: {name}")
        raw_path = out_dir / f"{name}.raw.glb"
        BUILDERS[name](raw_path)
        print(f"[blender] built {raw_path}")


if __name__ == "__main__":
    main()
