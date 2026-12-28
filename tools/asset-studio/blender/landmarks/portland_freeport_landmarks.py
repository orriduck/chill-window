"""Dedicated per-leg Downeaster Coastal Maine landmarks (Portland <-> Freeport).

Generates Meshopt-ready GLBs directly into src/generated/lines/portland-freeport/landmarks/:
  1. portland-back-cove-approach-trestle.glb -- 23.85 m riveted steel plate-girder bridge (junction + 891.17 m)
  2. presumpscot-river-falmouth-bridge.glb   -- 50.85 m multi-span steel deck/through bridge over Presumpscot River (junction + 9342.70 m)
  3. falmouth-cumberland-creek-bridge.glb    -- 8.56 m steel girder span & granite culvert headwalls (junction + 10306.86 m)
  4. yarmouth-royal-river-trestle.glb        -- 6.87 m Yarmouth coastal creek bridge + extended granite mill wing walls (junction + 15945.69 m)
  5. cousins-river-yarmouth-trestle.glb      -- 26.83 m Cousins River tidal marsh rail bridge + timber fender piles (junction + 21617.76 m)
  6. portland-industrial-brick-mill.glb      -- Historic Thompson's Point / Old Port kiln-brick mill warehouse
  7. yarmouth-sparrows-mill-barn.glb         -- Coastal Maine timber mill & barn complex
  8. maine-coastal-lobster-shack.glb         -- Weathered cedar-shingle lobster shack + timber pier pilings + trap stacks
  9. freeport-llbean-flagship-block.glb      -- Freeport Main St L.L.Bean flagship campus + cupola + iconic Bean Boot sculpture
 10. maine-coastal-pine-groves.glb           -- Glaciated Casco Bay granite ledge boulders & coastal shelter framing

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (northbound Portland -> Falmouth -> Yarmouth -> Freeport)
  +X = left of rail, -X = right of rail, +Y = up (0 at railhead for anchor='rail')
Material names match `src/generated/lines/portland-freeport/landmarks/*.ktx2` PBR families.
"""
import math
from pathlib import Path
import sys

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
import bmesh
from station_common import (
    add_beam_between,
    add_quad_box as box,
    export_glb,
    finish_bm_mesh,
    make_group,
    make_pbr_material,
    reset_scene,
)


def make_materials():
    return {
        'granite': make_pbr_material('casco_granite_ashlar', '#80827d', roughness=0.72),
        'steel': make_pbr_material('downeaster_riveted_steel', '#333b42', metallic=0.68, roughness=0.52),
        'shingle': make_pbr_material('maine_cedar_shingle', '#7a756e', roughness=0.80),
        'brick': make_pbr_material('portland_kiln_brick', '#804030', roughness=0.76),
        'slate': make_pbr_material('coastal_slate_roof', '#383d47', roughness=0.66),
        'timber': make_pbr_material('tidal_timber_piling', '#453629', roughness=0.82),
        'ledge': make_pbr_material('saltmarsh_granite_ledge', '#70736e', roughness=0.78),
        'forest': make_pbr_material('llbean_forest_timber', '#423326', roughness=0.70),
        'cobble': make_pbr_material('freeport_street_cobble', '#6b6b66', roughness=0.80),
        'glass': make_pbr_material('glass_warm_window', '#f0cc8a', roughness=0.14),
        'boot_tan': make_pbr_material('llbean_boot_tan', '#a36e3d', roughness=0.55),
        'boot_navy': make_pbr_material('llbean_boot_navy', '#242e3d', roughness=0.65),
    }


def add_cylinder_y(bm, cx, cz, y0, y1, r0, r1=None, segs=10):
    if r1 is None:
        r1 = r0
    ring0 = [bm.verts.new((cx + r0 * math.cos(2 * math.pi * i / segs), y0, cz + r0 * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    ring1 = [bm.verts.new((cx + r1 * math.cos(2 * math.pi * i / segs), y1, cz + r1 * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    bm.faces.new(tuple(reversed(ring0)))
    bm.faces.new(tuple(ring1))


def add_cutwater_pier(bm_stone, x_left, x_right, z_center, pier_depth=14.0, half_z=1.55, cap_y=-2.20):
    box(bm_stone, x_right, x_left, -pier_depth, cap_y, z_center - half_z, z_center + half_z)
    box(bm_stone, x_right - 0.35, x_left + 0.35, cap_y - 0.55, cap_y + 0.16, z_center - half_z - 0.28, z_center + half_z + 0.28)
    for cx in (x_left, x_right):
        add_cylinder_y(bm_stone, cx, z_center, -pier_depth, cap_y - 0.45, half_z * 0.92, half_z * 0.78, segs=8)


def add_abutment(bm_stone, x_left, x_right, z_face, direction, depth=12.0, len_z=5.5):
    za, zb = (z_face - len_z, z_face) if direction < 0 else (z_face, z_face + len_z)
    box(bm_stone, x_right - 0.5, x_left + 0.5, -depth, -1.05, za, zb)
    # Wing walls flaring outward
    box(bm_stone, x_right - 1.4, x_right + 0.2, -depth, 1.05, za, zb)
    box(bm_stone, x_left - 0.2, x_left + 1.4, -depth, 1.05, za, zb)


def add_plate_girder_bridge(out_path: Path, name: str, span_m: float, num_spans: int = 1, fender_piles: bool = False):
    reset_scene()
    mats = make_materials()
    grp = make_group(name)
    bm_stone, bm_steel, bm_timber = bmesh.new(), bmesh.new(), bmesh.new()

    # Single-track Downeaster Brunswick Branch (centered symmetrically on Track 1 at x = 0).
    x_left, x_right = 2.85, -2.85
    half_z = span_m * 0.5
    add_abutment(bm_stone, x_left, x_right, -half_z, -1)
    add_abutment(bm_stone, x_left, x_right, half_z, 1)

    for k in range(1, num_spans):
        zp = -half_z + (span_m * k) / num_spans
        add_cutwater_pier(bm_stone, x_left - 0.5, x_right + 0.5, zp, pier_depth=14.0, half_z=1.45, cap_y=-2.10)
        if fender_piles:
            for fx in (x_left + 1.1, x_left + 2.0, x_right - 1.1, x_right - 2.0):
                for dz in (-1.4, 0.0, 1.4):
                    add_cylinder_y(bm_timber, fx, zp + dz, -13.0, -0.35, 0.22, 0.20, segs=8)

    # Outer plate girders flanking the single track symmetrically
    for xs in (x_left - 0.15, x_right + 0.15):
        box(bm_steel, xs - 0.22, xs + 0.22, -2.15, 1.45, -half_z, half_z)
        box(bm_steel, xs - 0.38, xs + 0.38, 1.32, 1.52, -half_z, half_z)
        box(bm_steel, xs - 0.38, xs + 0.38, -2.22, -2.02, -half_z, half_z)
        zc = -half_z + 2.2
        while zc < half_z - 1.5:
            box(bm_steel, xs - 0.32, xs + 0.32, -2.02, 1.32, zc - 0.10, zc + 0.10)
            zc += 4.2

    # Deck floor slab strictly below railhead
    box(bm_steel, x_right + 0.10, x_left - 0.10, -1.62, -1.05, -half_z, half_z)
    # Cross floorbeams & walkways
    zc = -half_z + 1.8
    while zc < half_z - 1.0:
        box(bm_steel, x_right + 0.1, x_left - 0.1, -2.02, -1.55, zc - 0.16, zc + 0.16)
        zc += 3.6

    # Timber guard walkway rails
    for wx in (x_left - 0.55, x_right + 0.55):
        box(bm_timber, wx - 0.28, wx + 0.28, -1.05, -0.88, -half_z, half_z)

    finish_bm_mesh(f'{name}_Granite', bm_stone, mats['granite'], grp, uv_scale=0.25)
    finish_bm_mesh(f'{name}_Steel', bm_steel, mats['steel'], grp, uv_scale=0.5)
    finish_bm_mesh(f'{name}_Timber', bm_timber, mats['timber'], grp, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def add_gable_roof(bm, x0, x1, z0, z1, y_eave, y_ridge, overhang=0.6):
    xm = (x0 + x1) * 0.5
    v0 = bm.verts.new((x0 - overhang, y_eave, z0 - overhang))
    v1 = bm.verts.new((x0 - overhang, y_eave, z1 + overhang))
    v2 = bm.verts.new((xm, y_ridge, z1 + overhang))
    v3 = bm.verts.new((xm, y_ridge, z0 - overhang))
    v4 = bm.verts.new((x1 + overhang, y_eave, z0 - overhang))
    v5 = bm.verts.new((x1 + overhang, y_eave, z1 + overhang))
    bm.faces.new((v0, v1, v2, v3))
    bm.faces.new((v3, v2, v5, v4))
    bm.faces.new((v0, v3, v4))
    bm.faces.new((v1, v5, v2))


def build_brick_mill(out_path: Path):
    reset_scene()
    mats = make_materials()
    grp = make_group('portland-industrial-brick-mill')
    bm_brick, bm_gran, bm_slate, bm_glass = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    box(bm_gran, -12, 12, -6.0, 0.9, -24, 24)
    box(bm_brick, -11.5, 11.5, 0.9, 14.5, -23.5, 23.5)
    # Stair/elevator tower
    box(bm_brick, 7.5, 13.5, 0.9, 19.5, -4.5, 4.5)
    box(bm_gran, 7.2, 13.8, 19.3, 20.1, -4.8, 4.8)
    add_gable_roof(bm_slate, -11.5, 11.5, -23.5, 23.5, 14.5, 18.6, 0.7)
    add_gable_roof(bm_slate, 7.3, 13.7, -4.7, 4.7, 20.1, 22.8, 0.5)
    # Arched industrial window bays on both long sides
    for z in range(-20, 21, 5):
        for y0 in (3.0, 7.2, 11.0):
            for x in (-11.62, 11.38):
                box(bm_glass, x, x + 0.24, y0, y0 + 2.5, z - 1.1, z + 1.1)
                box(bm_gran, x - 0.12, x + 0.36, y0 - 0.2, y0 + 0.05, z - 1.3, z + 1.3)

    finish_bm_mesh('Mill_Brick', bm_brick, mats['brick'], grp, uv_scale=0.25)
    finish_bm_mesh('Mill_Granite', bm_gran, mats['granite'], grp, uv_scale=0.25)
    finish_bm_mesh('Mill_Slate', bm_slate, mats['slate'], grp, uv_scale=0.4)
    finish_bm_mesh('Mill_Glass', bm_glass, mats['glass'], grp, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def build_sparrows_mill_barn(out_path: Path):
    reset_scene()
    mats = make_materials()
    grp = make_group('yarmouth-sparrows-mill-barn')
    bm_wood, bm_stone, bm_slate, bm_timber = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    box(bm_stone, -8.5, 8.5, -5.0, 0.8, -14, 14)
    box(bm_wood, -8.2, 8.2, 0.8, 8.6, -13.6, 13.6)
    add_gable_roof(bm_slate, -8.2, 8.2, -13.6, 13.6, 8.6, 13.2, 0.7)
    # Cupola
    box(bm_wood, -1.8, 1.8, 12.2, 15.0, -1.8, 1.8)
    add_gable_roof(bm_slate, -1.9, 1.9, -1.9, 1.9, 15.0, 16.5, 0.35)
    # Timber lean-to shed
    box(bm_timber, 8.2, 13.0, 0.4, 4.6, -9.5, 9.5)
    box(bm_slate, 8.0, 13.4, 4.5, 5.1, -9.9, 9.9)

    finish_bm_mesh('Barn_Siding', bm_wood, mats['shingle'], grp, uv_scale=0.35)
    finish_bm_mesh('Barn_Stone', bm_stone, mats['ledge'], grp, uv_scale=0.25)
    finish_bm_mesh('Barn_Roof', bm_slate, mats['slate'], grp, uv_scale=0.4)
    finish_bm_mesh('Barn_Timber', bm_timber, mats['timber'], grp, uv_scale=0.4)
    export_glb(str(out_path), merge_by_material=False)


def build_lobster_shack(out_path: Path):
    reset_scene()
    mats = make_materials()
    grp = make_group('maine-coastal-lobster-shack')
    bm_shing, bm_timb, bm_slate, bm_glass = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    # Timber dock pilings & deck
    for px in (-6, -2, 2, 6):
        for pz in (-7, -2, 3, 8):
            add_cylinder_y(bm_timb, px, pz, -7.0, 0.4, 0.24, 0.22, segs=8)
    box(bm_timb, -7.2, 7.2, 0.2, 0.65, -8.5, 9.5)
    # Weathered cedar-shingle shack
    box(bm_shing, -5.0, 5.0, 0.65, 4.6, -6.2, 3.8)
    add_gable_roof(bm_slate, -5.0, 5.0, -6.2, 3.8, 4.6, 7.2, 0.55)
    # Windows facing water
    for wx in (-2.5, 2.5):
        box(bm_glass, wx - 0.85, wx + 0.85, 2.0, 3.4, 3.72, 3.95)
    # Stacked lobster traps on wharf
    for tx, tz, th in ((-3.5, 5.5, 0.6), (-3.5, 5.5, 1.3), (-1.9, 6.2, 0.6), (3.8, 6.5, 0.6)):
        box(bm_timb, tx - 0.65, tx + 0.65, th, th + 0.62, tz - 0.45, tz + 0.45)

    finish_bm_mesh('Shack_Shingle', bm_shing, mats['shingle'], grp, uv_scale=0.4)
    finish_bm_mesh('Shack_Timber', bm_timb, mats['timber'], grp, uv_scale=0.4)
    finish_bm_mesh('Shack_Roof', bm_slate, mats['slate'], grp, uv_scale=0.4)
    finish_bm_mesh('Shack_Glass', bm_glass, mats['glass'], grp, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def build_llbean_flagship(out_path: Path):
    reset_scene()
    mats = make_materials()
    grp = make_group('freeport-llbean-flagship-block')
    bm_brick, bm_for, bm_slate, bm_cob, bm_glass, bm_tan, bm_navy = (bmesh.new() for _ in range(7))

    # Plaza & granite sidewalk base
    box(bm_cob, -20, 20, -6.0, 0.35, -30, 30)
    # Main brick & timber gabled flagship volume
    box(bm_brick, -15, 15, 0.35, 9.8, -24, 24)
    box(bm_for, -15.3, 15.3, 9.5, 10.6, -24.3, 24.3)
    add_gable_roof(bm_slate, -15, 15, -24, 24, 10.6, 16.4, 0.85)
    # Front timber lodge entrance gable + glowing storefront bays
    box(bm_for, -6.5, 6.5, 0.35, 11.4, -27.2, -23.5)
    add_gable_roof(bm_slate, -6.7, 6.7, -27.4, -23.5, 11.4, 15.2, 0.6)
    for z in range(-18, 19, 6):
        box(bm_glass, 14.9, 15.2, 1.3, 4.4, z - 2.0, z + 2.0)
        box(bm_glass, -15.2, -14.9, 1.3, 4.4, z - 2.0, z + 2.0)
    for x in (-10.5, -4.5, 4.5, 10.5):
        box(bm_glass, x - 1.8, x + 1.8, 1.3, 4.4, -24.2, -23.85)
    # Roof cupola
    box(bm_for, -2.5, 2.5, 15.0, 18.2, -2.5, 2.5)
    add_gable_roof(bm_slate, -2.7, 2.7, -2.7, 2.7, 18.2, 20.0, 0.4)
    # Iconic oversized L.L.Bean Boot sculpture (~5 m tall!) on granite plinth
    box(bm_cob, 16.5, 21.5, 0.35, 1.15, -18.5, -11.5)
    box(bm_navy, 17.6, 20.4, 1.15, 2.75, -17.6, -12.4)  # rubber bottom
    box(bm_tan, 17.7, 20.3, 2.75, 6.10, -17.3, -14.4)   # leather upper

    finish_bm_mesh('LLB_Brick', bm_brick, mats['brick'], grp, uv_scale=0.25)
    finish_bm_mesh('LLB_Timber', bm_for, mats['forest'], grp, uv_scale=0.35)
    finish_bm_mesh('LLB_Slate', bm_slate, mats['slate'], grp, uv_scale=0.4)
    finish_bm_mesh('LLB_Plaza', bm_cob, mats['cobble'], grp, uv_scale=0.25)
    finish_bm_mesh('LLB_Glass', bm_glass, mats['glass'], grp, uv_scale=0.5)
    finish_bm_mesh('LLB_BootTan', bm_tan, mats['boot_tan'], grp, uv_scale=0.5)
    finish_bm_mesh('LLB_BootNavy', bm_navy, mats['boot_navy'], grp, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def build_coastal_ledge_groves(out_path: Path):
    reset_scene()
    mats = make_materials()
    grp = make_group('maine-coastal-pine-groves')
    bm_ledge, bm_timb = bmesh.new(), bmesh.new()

    for bx, bz, sx, sy, sz in ((-7, -9, 5.5, 3.2, 6.2), (1, 0, 7.2, 4.1, 8.0), (6, 8, 4.8, 2.8, 5.5)):
        box(bm_ledge, bx - sx, bx + sx, -4.0, sy, bz - sz, bz + sz)
    for tx, tz, h in ((-6.5, -8, 13.5), (0.5, 1.5, 16.0), (5.5, 9.0, 12.0), (-2.0, 6.0, 14.5)):
        add_cylinder_y(bm_timb, tx, tz, 0.0, h * 0.65, 0.42, 0.22, segs=8)
        # Layered coastal pine crown cones
        for cy, r in ((h * 0.45, 3.1), (h * 0.65, 2.4), (h * 0.85, 1.5)):
            add_cylinder_y(bm_timb, tx, tz, cy, cy + 3.4, r, 0.15, segs=8)

    finish_bm_mesh('Ledge_Rock', bm_ledge, mats['ledge'], grp, uv_scale=0.25)
    finish_bm_mesh('Coastal_Pines', bm_timb, mats['forest'], grp, uv_scale=0.35)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out = Path(sys.argv[sys.argv.index('--') + 1])
    out.mkdir(parents=True, exist_ok=True)
    add_plate_girder_bridge(out / 'portland-back-cove-approach-trestle.raw.glb', 'portland-back-cove-approach-trestle', 23.85, 1)
    add_plate_girder_bridge(out / 'presumpscot-river-falmouth-bridge.raw.glb', 'presumpscot-river-falmouth-bridge', 50.85, 2, fender_piles=True)
    add_plate_girder_bridge(out / 'falmouth-cumberland-creek-bridge.raw.glb', 'falmouth-cumberland-creek-bridge', 8.56, 1)
    add_plate_girder_bridge(out / 'yarmouth-royal-river-trestle.raw.glb', 'yarmouth-royal-river-trestle', 16.0, 1, fender_piles=True)
    add_plate_girder_bridge(out / 'cousins-river-yarmouth-trestle.raw.glb', 'cousins-river-yarmouth-trestle', 26.83, 2, fender_piles=True)
    build_brick_mill(out / 'portland-industrial-brick-mill.raw.glb')
    build_sparrows_mill_barn(out / 'yarmouth-sparrows-mill-barn.raw.glb')
    build_lobster_shack(out / 'maine-coastal-lobster-shack.raw.glb')
    build_llbean_flagship(out / 'freeport-llbean-flagship-block.raw.glb')
    build_coastal_ledge_groves(out / 'maine-coastal-pine-groves.raw.glb')
    print(f'[pf-blender] Exported 10 raw GLBs to {out}')


if __name__ == '__main__':
    main()
