"""Dedicated per-leg Northeast Corridor flagship landmark (Providence <-> Boston South).

Generates Meshopt-ready GLB directly into src/generated/lines/providence-boston/landmarks/:
  1. canton-viaduct.glb -- 228 m 1835 Canton Viaduct (Canton, MA; pastM 45347, National Register of
                           Historic Places — oldest surviving multi-arch stone railroad viaduct in
                           continuous use in the United States): dressed New England granite blind-
                           arcade cavity-wall viaduct rising 24 m from the East Branch Neponset River
                           valley floor, articulated with rhythmic projecting granite buttress pilasters,
                           deeply recessed blind semicircular arches, two monumental open semicircular
                           barrel-vaulted stone river/road arches with radiating granite voussoir rings
                           and keystones, projecting stringcourse cornice belt, and coped granite
                           parapet walls with stone refuge bays along both track edges.

Coordinate convention (glTF Y-up via station_common, curved along surveyed bends via followTrack=true):
  +Z = arc-length forward along rail (northbound Providence -> Boston South)
  +X = left of rail (+flatLeft; Track 1 at x = 0.0, Track 2 at x = -4.20, centerline xm = -2.10)
  +Y = up from railhead (y = 0 at railhead; ballast trough y = -1.05 m; granite parapet coping +1.22 m)
"""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (
    add_quad_box as box,
    export_glb,
    finish_bm_mesh,
    make_group,
    make_pbr_material,
    reset_scene,
)


def seg_box(bm, x0, x1, y0, y1, z0, z1, step=6.0):
    """Subdivide longitudinal granite courses along Z so Canton Viaduct curves seamlessly along bends.ts."""
    length = z1 - z0
    if length <= step + 0.4:
        box(bm, x0, x1, y0, y1, z0, z1)
        return
    n = max(2, int(math.ceil(length / step)))
    dz = length / n
    for i in range(n):
        box(bm, x0, x1, y0, y1, z0 + i * dz, z0 + (i + 1) * dz)


def add_open_barrel_arch_bay(bm_granite, bm_voussoir, x_right, x_left, za, zb, y_bot, y_top, y_spring, arch_r, segs=12):
    """Monumental open semicircular granite barrel-vault arch pierced laterally through the viaduct."""
    zc = 0.5 * (za + zb)
    # Flanking masonry piers on both ends of the bay up to springline
    if zc - arch_r > za + 0.15:
        box(bm_granite, x_right, x_left, y_bot, y_spring, za, zc - arch_r)
    if zb > zc + arch_r + 0.15:
        box(bm_granite, x_right, x_left, y_bot, y_spring, zc + arch_r, zb)
    # Upper spandrel flanking blocks outside arch diameter
    if zc - arch_r > za + 0.15:
        box(bm_granite, x_right, x_left, y_spring, y_top, za, zc - arch_r)
    if zb > zc + arch_r + 0.15:
        box(bm_granite, x_right, x_left, y_spring, y_top, zc + arch_r, zb)

    # Vault spandrel slices & projecting granite voussoir ring blocks on both outer faces
    for i in range(segs):
        a0 = math.pi * i / segs
        a1 = math.pi * (i + 1) / segs
        az0 = zc - arch_r * math.cos(a0)
        ay0 = y_spring + arch_r * math.sin(a0)
        az1 = zc - arch_r * math.cos(a1)
        ay1 = y_spring + arch_r * math.sin(a1)
        # Full-width stone barrel spandrel above the arch intrados
        v_r = [
            bm_granite.verts.new((x_right, ay0, az0)),
            bm_granite.verts.new((x_right, ay1, az1)),
            bm_granite.verts.new((x_right, y_top, az1)),
            bm_granite.verts.new((x_right, y_top, az0)),
        ]
        v_l = [
            bm_granite.verts.new((x_left, ay0, az0)),
            bm_granite.verts.new((x_left, ay1, az1)),
            bm_granite.verts.new((x_left, y_top, az1)),
            bm_granite.verts.new((x_left, y_top, az0)),
        ]
        bm_granite.faces.new((v_r[0], v_r[1], v_r[2], v_r[3]))  # -X face
        bm_granite.faces.new((v_l[0], v_l[3], v_l[2], v_l[1]))  # +X face
        bm_granite.faces.new((v_r[0], v_l[0], v_l[1], v_r[1]))  # Arch barrel intrados
        bm_granite.faces.new((v_r[3], v_r[2], v_l[2], v_l[3]))  # Top face

        # Projecting dressed granite voussoir trim ring on both facades (with proud keystone at crown)
        am = 0.5 * (a0 + a1)
        is_key = (i == segs // 2 - 1 or i == segs // 2)
        vr_out = arch_r + (1.35 if is_key else 0.92)
        oz0 = zc - vr_out * math.cos(a0)
        oy0 = y_spring + vr_out * math.sin(a0)
        oz1 = zc - vr_out * math.cos(a1)
        oy1 = y_spring + vr_out * math.sin(a1)
        proj = 0.34 if is_key else 0.20
        for side_x, dx in ((x_left, proj), (x_right, -proj)):
            xa, xb = (side_x, side_x + dx) if dx > 0 else (side_x + dx, side_x)
            p_in = [
                bm_voussoir.verts.new((xa, ay0, az0)),
                bm_voussoir.verts.new((xa, ay1, az1)),
                bm_voussoir.verts.new((xa, oy1, oz1)),
                bm_voussoir.verts.new((xa, oy0, oz0)),
            ]
            p_out = [
                bm_voussoir.verts.new((xb, ay0, az0)),
                bm_voussoir.verts.new((xb, ay1, az1)),
                bm_voussoir.verts.new((xb, oy1, oz1)),
                bm_voussoir.verts.new((xb, oy0, oz0)),
            ]
            bm_voussoir.faces.new((p_in[0], p_in[1], p_in[2], p_in[3]))
            bm_voussoir.faces.new((p_out[0], p_out[3], p_out[2], p_out[1]))
            for k in range(4):
                kn = (k + 1) % 4
                bm_voussoir.faces.new((p_in[k], p_out[k], p_out[kn], p_in[kn]))


def add_blind_arcade_bay(bm_granite, bm_recess, bm_trim, x_right, x_left, za, zb, y_bot, y_top):
    """Authentic Canton Viaduct blind-arcade cavity wall bay: battered granite core + recessed blind arch niche."""
    zc = 0.5 * (za + zb)
    bay_w = zb - za
    niche_half_z = bay_w * 0.34
    # Solid inner cavity wall slightly inset so the blind arcade reads with crisp sunlit shadow relief
    box(bm_recess, x_right + 0.42, x_left - 0.42, y_bot, y_top, za, zb)
    # Battered lower granite foundation plinth projecting outward at base
    box(bm_granite, x_right - 0.65, x_left + 0.65, y_bot, y_bot + 5.0, za, zb)
    # Upper continuous dressed-granite spandrel fascia above the blind arch head
    y_head = y_top - 3.2
    box(bm_granite, x_right, x_left, y_head, y_top, za, zb)
    # Blind arch stepped voussoir head trim framing the top of each recessed niche
    n_arch = 6
    y_sp = y_head - niche_half_z
    for i in range(n_arch):
        a0 = math.pi * i / n_arch
        a1 = math.pi * (i + 1) / n_arch
        z0 = zc - niche_half_z * math.cos(a0)
        z1 = zc - niche_half_z * math.cos(a1)
        y0 = y_sp + niche_half_z * math.sin(a0)
        y1 = y_sp + niche_half_z * math.sin(a1)
        ym = 0.5 * (y0 + y1)
        if z1 > z0 + 0.05:
            # Fill spandrel corner between blind arch head and y_head on both outer faces
            box(bm_granite, x_left - 0.44, x_left, ym, y_head, z0, z1)
            box(bm_granite, x_right, x_right + 0.44, ym, y_head, z0, z1)
            # Subtle dressed trim highlight at arch rim
            box(bm_trim, x_left - 0.14, x_left + 0.08, ym - 0.32, ym + 0.12, z0, z1)
            box(bm_trim, x_right - 0.08, x_right + 0.14, ym - 0.32, ym + 0.12, z0, z1)


def build_canton_viaduct(out_path: Path):
    """228 m 1835 Canton Viaduct (Canton, MA, pastM 45347, span [-114..+114]).

    Carries double-track NEC (Track 1 at x = 0, Track 2 at x = -4.20) on dressed New England granite
    masonry with zero track or catenary interference:
      - Inner parapet clearance: x_left_in = +3.35 m, x_right_in = -7.55 m (10.9 m clear!)
      - Outer dressed granite walls: x_left = +4.15 m, x_right = -8.35 m (12.5 m total width)
      - Valley base y = -25.0 m, stringcourse belt y = -1.75..-1.25 m, granite parapet coping y = +1.22 m
      - 22 architectural bays: 20 rhythmic blind-arcade granite bays + 2 monumental open semicircular
        stone arches (Neponset River & Neponset Street underpasses) with projecting buttress pilasters
        and stone safety refuge alcoves at deck level!
    """
    reset_scene()
    root = make_group("Canton_Viaduct")
    mat_granite = make_pbr_material("CV_NewEnglandGranite", "#9b958b", roughness=0.88)
    mat_recess = make_pbr_material("CV_RecessedAshlar", "#7e786f", roughness=0.91)
    mat_trim = make_pbr_material("CV_DressedCoping", "#b5afa4", roughness=0.83)
    mat_deck = make_pbr_material("CV_BallastTrough", "#494540", roughness=0.90)

    bm_granite = bmesh.new()
    bm_recess = bmesh.new()
    bm_trim = bmesh.new()
    bm_deck = bmesh.new()

    x_left_in, x_right_in = 3.55, -7.75
    x_left, x_right = 4.35, -8.55
    y_bot = -26.0
    y_deck_top = -1.05
    z_min, z_max = -114.0, 114.0

    # Ballast trough floor strictly below sleepers (segmented every 6 m for smooth curvature)
    seg_box(bm_deck, x_right_in - 0.1, x_left_in + 0.1, -1.90, y_deck_top, z_min, z_max, step=6.0)

    # Rhythmic bays along [-114..+114] aligned to exact surveyed underpasses in providence-boston/crossings.ts:
    #   - Neponset Street skewed road crossings at pastM 45320 (dz=-27, halfM=9.3) & 45327 (dz=-20, halfM=3.8)
    #     -> wide open stone barrel vault [-42.0 .. -10.0] (center dz=-26.0, arch_r=12.4 m, y_spring=-15.6 m)
    #   - East Branch Neponset River crossing at pastM 45415 (dz=+68, halfM=5.0)
    #     -> open granite river barrel vault [+56.0 .. +80.0] (center dz=+68.0, arch_r=8.6 m, y_spring=-12.8 m)
    bays = [
        (-114.0, -104.5, "blind", 0.0, 0.0),
        (-104.5, -95.0, "blind", 0.0, 0.0),
        (-95.0, -85.5, "blind", 0.0, 0.0),
        (-85.5, -76.0, "blind", 0.0, 0.0),
        (-76.0, -66.5, "blind", 0.0, 0.0),
        (-66.5, -57.0, "blind", 0.0, 0.0),
        (-57.0, -49.5, "blind", 0.0, 0.0),
        (-49.5, -42.0, "blind", 0.0, 0.0),
        (-42.0, -10.0, "open", -15.6, 12.4),   # Neponset Street wide granite barrel vault (generous skew clearance)
        (-10.0, -1.0, "blind", 0.0, 0.0),
        (-1.0, 8.0, "blind", 0.0, 0.0),
        (8.0, 17.5, "blind", 0.0, 0.0),
        (17.5, 27.0, "blind", 0.0, 0.0),
        (27.0, 36.5, "blind", 0.0, 0.0),
        (36.5, 46.0, "blind", 0.0, 0.0),
        (46.0, 56.0, "blind", 0.0, 0.0),
        (56.0, 80.0, "open", -12.8, 8.6),      # East Branch Neponset River granite barrel vault
        (80.0, 88.5, "blind", 0.0, 0.0),
        (88.5, 97.0, "blind", 0.0, 0.0),
        (97.0, 105.5, "blind", 0.0, 0.0),
        (105.5, 114.0, "blind", 0.0, 0.0),
    ]

    for za, zb, kind, y_sp, ar in bays:
        if kind == "open":
            add_open_barrel_arch_bay(
                bm_granite, bm_trim,
                x_right, x_left, za, zb,
                y_bot=y_bot, y_top=-1.75, y_spring=y_sp, arch_r=ar, segs=14,
            )
        else:
            add_blind_arcade_bay(bm_granite, bm_recess, bm_trim, x_right, x_left, za, zb, y_bot=y_bot, y_top=-1.75)

        # Signature projecting full-height granite buttress pilasters between every bay (classic 1835 profile!)
        for zp in (za, zb):
            pil_hz = 1.05 if (kind == "open") else 0.72
            # Battered lower buttress plinth + tapered upper pilaster
            box(bm_granite, x_left - 0.1, x_left + 0.95, y_bot, -13.0, zp - pil_hz - 0.18, zp + pil_hz + 0.18)
            box(bm_granite, x_left - 0.1, x_left + 0.68, -13.0, -1.50, zp - pil_hz, zp + pil_hz)
            box(bm_granite, x_right - 0.95, x_right + 0.1, y_bot, -13.0, zp - pil_hz - 0.18, zp + pil_hz + 0.18)
            box(bm_granite, x_right - 0.68, x_right + 0.1, -13.0, -1.50, zp - pil_hz, zp + pil_hz)
            # Sloped granite buttress weather-cap under cornice
            box(bm_trim, x_left - 0.05, x_left + 0.82, -1.85, -1.35, zp - pil_hz - 0.12, zp + pil_hz + 0.12)
            box(bm_trim, x_right - 0.82, x_right + 0.05, -1.85, -1.35, zp - pil_hz - 0.12, zp + pil_hz + 0.12)

    # Continuous projecting granite stringcourse belt molding along both flanks (segmented every 6 m)
    seg_box(bm_trim, x_right - 0.42, x_left + 0.42, -1.78, -1.18, z_min, z_max, step=6.0)

    # Dressed New England granite parapet walls & projecting capstones framing both track edges (visible from window!)
    seg_box(bm_granite, x_left_in, x_left, -1.18, 0.98, z_min, z_max, step=6.0)
    seg_box(bm_trim, x_left_in - 0.12, x_left + 0.16, 0.98, 1.24, z_min, z_max, step=6.0)
    seg_box(bm_granite, x_right, x_right_in, -1.18, 0.98, z_min, z_max, step=6.0)
    seg_box(bm_trim, x_right - 0.16, x_right_in + 0.12, 0.98, 1.24, z_min, z_max, step=6.0)
    # Rhythmic stone parapet block piers along inner track-facing parapet wall so window close-up shows dressed masonry
    for zp in range(-108, 109, 9):
        box(bm_trim, x_left_in - 0.16, x_left + 0.20, -1.10, 1.28, zp - 0.42, zp + 0.42)
        box(bm_trim, x_right - 0.20, x_right_in + 0.16, -1.10, 1.28, zp - 0.42, zp + 0.42)

    # Projecting stone safety refuge bays over major buttress piers (authentic 1835 Canton Viaduct feature!)
    for zr in (-76.0, -42.0, -10.0, 17.5, 56.0, 80.0):
        box(bm_granite, x_left - 0.1, x_left + 0.72, -1.75, 1.02, zr - 1.35, zr + 1.35)
        box(bm_trim, x_left - 0.1, x_left + 0.84, 1.00, 1.28, zr - 1.48, zr + 1.48)
        box(bm_granite, x_right - 0.72, x_right + 0.1, -1.75, 1.02, zr - 1.35, zr + 1.35)
        box(bm_trim, x_right - 0.84, x_right + 0.1, 1.00, 1.28, zr - 1.48, zr + 1.48)

    # Terminal masonry wing abutments tying seamlessly into north & south embankments
    for za, zb in ((-120.5, -113.5), (113.5, 120.5)):
        box(bm_granite, x_right - 1.8, x_left + 1.8, y_bot, -1.05, za, zb)
        box(bm_granite, x_left_in, x_left + 1.6, -1.18, 1.05, za, zb)
        box(bm_granite, x_right - 1.6, x_right_in, -1.18, 1.05, za, zb)
        box(bm_trim, x_left_in - 0.12, x_left + 1.75, 1.05, 1.32, za, zb)
        box(bm_trim, x_right - 1.75, x_right_in + 0.12, 1.05, 1.32, za, zb)

    finish_bm_mesh("CantonViaduct_GraniteBody", bm_granite, mat_granite, root, uv_scale=1.0)
    finish_bm_mesh("CantonViaduct_RecessedArcade", bm_recess, mat_recess, root, uv_scale=1.0)
    finish_bm_mesh("CantonViaduct_DressedTrim", bm_trim, mat_trim, root, uv_scale=1.0)
    finish_bm_mesh("CantonViaduct_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    build_canton_viaduct(out_dir / "canton-viaduct.raw.glb")


if __name__ == "__main__":
    main()
