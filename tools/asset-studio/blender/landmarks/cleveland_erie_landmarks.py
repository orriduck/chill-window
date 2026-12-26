"""Dedicated per-leg Lake Shore / Ohio Corridor landmarks (Cleveland <-> Erie).

Generates Meshopt-ready GLBs directly into src/generated/lines/cleveland-erie/landmarks/:
  1. chagrin-river-bridge-willoughby.glb  -- 69 m riveted steel deck-truss & cut-limestone pier rail bridge over Chagrin River at Willoughby, OH (pastM 28906)
  2. grand-river-viaduct-painesville.glb  -- 116 m 1908 LS&MS reinforced-concrete open-spandrel multi-arch viaduct ~30 m above Grand River gorge at Painesville, OH (pastM 46860)
  3. ashtabula-river-arch-bridge.glb      -- 81 m 1904 LS&MS closed-spandrel concrete & limestone multi-arch viaduct over Ashtabula River gorge (pastM 87008)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (eastbound Cleveland -> Erie)
  +X = left of rail (+flatLeft, north / Lake Erie side)
  -X = right of rail (-flatLeft, south / inland side)
  +Y = up (0 at railhead for anchor='rail')
"""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
ROOT = BLENDER.parents[2]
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


def add_concrete_arch_ring(bm, z_center, half_span, y_spring, y_crown, x_right, x_left, thickness=1.55, segs=20):
    """Solid barrel arch rib spanning [z_center - half_span, z_center + half_span] with clean soffit & extrados."""
    rise = y_crown - y_spring
    for i in range(segs):
        a0 = math.pi * i / segs
        a1 = math.pi * (i + 1) / segs
        z0 = z_center - half_span * math.cos(a0)
        y0 = y_spring + rise * math.sin(a0)
        z1 = z_center - half_span * math.cos(a1)
        y1 = y_spring + rise * math.sin(a1)
        # Extrados radial offset
        n0z = -math.cos(a0)
        n0y = math.sin(a0)
        n1z = -math.cos(a1)
        n1y = math.sin(a1)
        e0z, e0y = z0 + n0z * thickness, y0 + n0y * thickness
        e1z, e1y = z1 + n1z * thickness, y1 + n1y * thickness
        # Build 8-vert prism for arch voussoir segment
        v = [
            bm.verts.new((x_right, y0, z0)),
            bm.verts.new((x_left, y0, z0)),
            bm.verts.new((x_left, y1, z1)),
            bm.verts.new((x_right, y1, z1)),
            bm.verts.new((x_right, e0y, e0z)),
            bm.verts.new((x_left, e0y, e0z)),
            bm.verts.new((x_left, e1y, e1z)),
            bm.verts.new((x_right, e1y, e1z)),
        ]
        # Outward-facing soffit (-Y), extrados (+Y), and both side faces (-X / +X)
        bm.faces.new((v[0], v[1], v[2], v[3]))
        bm.faces.new((v[4], v[7], v[6], v[5]))
        bm.faces.new((v[0], v[3], v[7], v[4]))
        bm.faces.new((v[1], v[5], v[6], v[2]))


def add_spandrel_fill(bm, z_center, half_span, y_spring, y_crown, y_top, x_right, x_left, thickness=1.45, segs=20):
    """Smooth closed-spandrel masonry fill walls conforming exactly to the arch extrados up to y_top (zero stair-steps)."""
    rise = y_crown - y_spring
    for i in range(segs):
        a0 = math.pi * i / segs
        a1 = math.pi * (i + 1) / segs
        z0 = z_center - half_span * math.cos(a0) + (-math.cos(a0)) * (thickness * 0.6)
        y0 = y_spring + rise * math.sin(a0) + math.sin(a0) * (thickness * 0.6)
        z1 = z_center - half_span * math.cos(a1) + (-math.cos(a1)) * (thickness * 0.6)
        y1 = y_spring + rise * math.sin(a1) + math.sin(a1) * (thickness * 0.6)
        if y0 >= y_top and y1 >= y_top:
            continue
        yb0 = min(y0, y_top)
        yb1 = min(y1, y_top)
        v = [
            bm.verts.new((x_right, yb0, z0)),
            bm.verts.new((x_left, yb0, z0)),
            bm.verts.new((x_left, yb1, z1)),
            bm.verts.new((x_right, yb1, z1)),
            bm.verts.new((x_right, y_top, z0)),
            bm.verts.new((x_left, y_top, z0)),
            bm.verts.new((x_left, y_top, z1)),
            bm.verts.new((x_right, y_top, z1)),
        ]
        bm.faces.new((v[0], v[1], v[2], v[3]))
        bm.faces.new((v[4], v[7], v[6], v[5]))
        bm.faces.new((v[0], v[3], v[7], v[4]))
        bm.faces.new((v[1], v[5], v[6], v[2]))
        if i == 0:
            bm.faces.new((v[0], v[4], v[5], v[1]))
        if i == segs - 1:
            bm.faces.new((v[3], v[2], v[6], v[7]))


def build_chagrin_river_bridge_willoughby(out_path: Path):
    """69 m riveted steel deck-truss & plate-girder rail bridge on cut-limestone piers over Chagrin River (pastM 28906)."""
    reset_scene()
    root = make_group("Chagrin_River_Bridge_Willoughby")
    mat_steel = make_pbr_material("CRBW_Steel", "#3e4247", roughness=0.60, metallic=0.52)
    mat_stone = make_pbr_material("CRBW_Limestone", "#9c9486", roughness=0.88)
    mat_deck = make_pbr_material("CRBW_Deck", "#4c4742", roughness=0.88)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    # Strictly clear Track 1 ([-1.62..+1.62]) and Track 2 ([-5.82..-2.58])
    x_left, x_right = 3.50, -7.70
    xm = 0.5 * (x_left + x_right)  # -2.10
    z_min, z_max = -36.0, 36.0

    # Ballast trough deck strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.35, x_left + 0.35, -1.80, -1.05, z_min, z_max)

    # Riveted through-plate side girders (low profile, y = -1.75..+1.65 m, completely outside swept envelopes)
    for xs in (x_left + 0.15, x_right - 0.15):
        box(bm_steel, xs - 0.24, xs + 0.24, -1.75, 1.55, z_min, z_max)
        for zp in range(-34, 35, 3):
            box(bm_steel, xs - 0.36, xs + 0.36, -1.75, 1.60, zp - 0.12, zp + 0.12)

    # Under-deck Warren steel deck-truss spans between stone river piers (-24..+24 m, y = -7.6..-1.8 m)
    for xt in (x_left - 0.45, xm, x_right + 0.45):
        add_beam_between(bm_steel, (xt, -1.80, -24.0), (xt, -1.80, 24.0), 0.48, 0.48)
        add_beam_between(bm_steel, (xt, -7.40, -24.0), (xt, -7.40, 24.0), 0.52, 0.52)
        panels = 8
        for i in range(panels + 1):
            z = -24.0 + 48.0 * i / panels
            add_beam_between(bm_steel, (xt, -7.40, z), (xt, -1.80, z), 0.30, 0.30)
            if i < panels:
                z2 = -24.0 + 48.0 * (i + 1) / panels
                if i % 2 == 0:
                    add_beam_between(bm_steel, (xt, -7.40, z), (xt, -1.80, z2), 0.28, 0.28)
                else:
                    add_beam_between(bm_steel, (xt, -1.80, z), (xt, -7.40, z2), 0.28, 0.28)
    for i in range(9):
        z = -24.0 + 6.0 * i
        add_beam_between(bm_steel, (x_right + 0.45, -7.40, z), (x_left - 0.45, -7.40, z), 0.26, 0.26)

    # Cut-limestone river piers with battered icebreaker noses & bank abutments plunging to -20 m
    for zp in (-24.0, 24.0):
        box(bm_stone, x_right - 1.5, x_left + 1.5, -20.0, -7.25, zp - 2.3, zp + 2.3)
        box(bm_stone, x_right - 1.8, x_left + 1.8, -7.50, -6.95, zp - 2.5, zp + 2.5)
    for za, zb in ((-40.0, -35.0), (35.0, 40.0)):
        box(bm_stone, x_right - 2.6, x_left + 2.6, -18.0, -0.95, za, zb)

    finish_bm_mesh("Chagrin_DeckTrussSteel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("Chagrin_LimestonePiers", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh("Chagrin_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_grand_river_viaduct_painesville(out_path: Path):
    """116 m 1908 LS&MS reinforced-concrete open-spandrel multi-arch viaduct ~30 m over Grand River gorge (pastM 46860)."""
    reset_scene()
    root = make_group("Grand_River_Viaduct_Painesville")
    mat_conc = make_pbr_material("GRVP_Concrete", "#a9a397", roughness=0.88)
    mat_trim = make_pbr_material("GRVP_WeatherConcrete", "#888278", roughness=0.90)
    mat_deck = make_pbr_material("GRVP_Deck", "#4d4843", roughness=0.88)

    bm_conc = bmesh.new()
    bm_trim = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.65, -7.85
    z_min, z_max = -60.0, 60.0

    # Heavy cantilevered concrete ballast trough deck strictly below sleepers (y <= -1.05 m)
    box(bm_deck, x_right - 0.30, x_left + 0.30, -2.05, -1.05, z_min, z_max)
    box(bm_conc, x_right - 0.85, x_left + 0.85, -3.10, -1.85, z_min, z_max)

    # Low cantilevered concrete viaduct coping & paneled parapet walls strictly outside Track 1 & 2 swept boxes
    for xs in (x_left + 0.45, x_right - 0.45):
        box(bm_conc, xs - 0.32, xs + 0.32, -1.85, 1.35, z_min, z_max)
        box(bm_trim, xs - 0.42, xs + 0.42, 1.35, 1.58, z_min, z_max)
        # Pilaster refuges above each main pier
        for zp in (-56.0, -21.0, 21.0, 56.0):
            box(bm_trim, xs - 0.58, xs + 0.58, -3.10, 1.72, zp - 1.5, zp + 1.5)

    # Three monumental 1908 reinforced-concrete open-spandrel arch spans:
    # Central 42 m main river arch (-21..+21) + two 33 m flanking valley arches (-56..-23, +23..+56)
    spans = [(-39.5, 16.5, -16.5, -4.4), (0.0, 20.5, -18.5, -3.8), (39.5, 16.5, -16.5, -4.4)]
    for zc, hs, y_sp, y_cr in spans:
        add_concrete_arch_ring(bm_conc, zc, hs, y_sp, y_cr, x_right - 0.35, x_left + 0.35, thickness=1.55, segs=20)
        # Open-spandrel concrete columns rising from arch extrados to cantilevered deck soffit (-3.10 m)
        rise = y_cr - y_sp
        for k in range(1, 7):
            frac = -1.0 + 2.0 * k / 7.0
            ang = math.acos(-frac)
            zs = zc + hs * frac
            # Seat strictly inside the arch barrel extrados so no column base pokes below the soffit
            ys = y_sp + rise * math.sin(ang) + 0.85 * math.sin(ang)
            if ys < -3.35:
                for xs in (x_left + 0.15, x_right - 0.15):
                    box(bm_trim, xs - 0.42, xs + 0.42, ys, -2.95, zs - 0.50, zs + 0.50)
                # Recessed transverse spandrel tie beam strictly inside outer arch faces
                box(bm_conc, x_right + 0.55, x_left - 0.55, ys + 0.35, -2.95, zs - 0.32, zs + 0.32)

    # Massive battered reinforced-concrete gorge piers plunging -34 m into Grand River valley
    for zp, hw in ((-57.0, 3.2), (-21.0, 2.8), (21.0, 2.8), (57.0, 3.2)):
        box(bm_conc, x_right - 1.35, x_left + 1.35, -34.0, -3.00, zp - hw, zp + hw)
        box(bm_trim, x_right - 1.65, x_left + 1.65, -18.8, -17.6, zp - hw - 0.35, zp + hw + 0.35)
        box(bm_trim, x_right - 1.60, x_left + 1.60, -34.0, -28.0, zp - hw - 0.45, zp + hw + 0.45)

    finish_bm_mesh("GrandRiver_ArchConcrete", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("GrandRiver_SpandrelTrim", bm_trim, mat_trim, root, uv_scale=1.0)
    finish_bm_mesh("GrandRiver_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_ashtabula_river_arch_bridge(out_path: Path):
    """81 m 1904 LS&MS closed-spandrel stone & concrete multi-arch viaduct over Ashtabula River gorge (pastM 87008)."""
    reset_scene()
    root = make_group("Ashtabula_River_Arch_Bridge")
    mat_stone = make_pbr_material("ARAB_Stone", "#a19888", roughness=0.89)
    mat_spandrel = make_pbr_material("ARAB_Spandrel", "#8b8376", roughness=0.90)
    mat_deck = make_pbr_material("ARAB_Deck", "#4c4742", roughness=0.88)

    bm_stone = bmesh.new()
    bm_spandrel = bmesh.new()
    bm_deck = bmesh.new()

    x_left, x_right = 3.60, -7.80
    z_min, z_max = -43.0, 43.0

    # Ballast trough deck strictly below sleepers
    box(bm_deck, x_right - 0.30, x_left + 0.30, -1.95, -1.05, z_min, z_max)

    # Projecting molded stone cornice & solid parapet walls clearing both tracks
    box(bm_stone, x_right - 0.85, x_left + 0.85, -2.55, -1.75, z_min, z_max)
    for xs in (x_left + 0.42, x_right - 0.42):
        box(bm_stone, xs - 0.34, xs + 0.34, -1.75, 1.38, z_min, z_max)
        box(bm_spandrel, xs - 0.44, xs + 0.44, 1.38, 1.62, z_min, z_max)

    # Three stately 1904 closed-spandrel semicircular stone/concrete barrel arches (-26, 0, +26 m)
    for zc in (-26.0, 0.0, 26.0):
        hs = 11.2
        y_sp, y_cr = -13.2, -3.2
        add_concrete_arch_ring(bm_stone, zc, hs, y_sp, y_cr, x_right - 0.40, x_left + 0.40, thickness=1.45, segs=20)
        # Smooth closed-spandrel masonry fill walls conforming to the arch extrados up to -2.45 m
        add_spandrel_fill(bm_spandrel, zc, hs, y_sp, y_cr, -2.45, x_right - 0.25, x_left + 0.25, thickness=1.45, segs=20)

    # Heavy cut-stone gorge piers & abutments plunging -26 m into Ashtabula River gorge
    for zp, hw in ((-41.0, 3.6), (-13.0, 2.2), (13.0, 2.2), (41.0, 3.6)):
        box(bm_stone, x_right - 1.25, x_left + 1.25, -26.0, -2.45, zp - hw, zp + hw)
        # Pilaster buttresses on both faces of each pier rising up to parapet coping
        for xs in (x_left + 0.55, x_right - 0.55):
            box(bm_spandrel, xs - 0.55, xs + 0.55, -26.0, 1.68, zp - 1.35, zp + 1.35)

    finish_bm_mesh("Ashtabula_StoneArches", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh("Ashtabula_SpandrelMasonry", bm_spandrel, mat_spandrel, root, uv_scale=1.0)
    finish_bm_mesh("Ashtabula_BallastDeck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


BUILDERS = {
    "chagrin-river-bridge-willoughby": build_chagrin_river_bridge_willoughby,
    "grand-river-viaduct-painesville": build_grand_river_viaduct_painesville,
    "ashtabula-river-arch-bridge": build_ashtabula_river_arch_bridge,
}


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    only = argv[argv.index("--only") + 1] if "--only" in argv else None
    out_dir = Path(argv[argv.index("--out") + 1]) if "--out" in argv else ROOT / "src/generated/lines/cleveland-erie/landmarks"
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, fn in BUILDERS.items():
        if only and only != name:
            continue
        fn(out_dir / f"{name}.raw.glb")
