"""Dedicated per-leg Freeport <-> Brunswick Midcoast Maine landmarks.

Generates Meshopt-ready GLBs directly into src/generated/lines/freeport-brunswick/landmarks/:
  1. freeport-downtown-retail-block.glb      -- Historic Main St brick storefront block departing Freeport
  2. freeport-granite-outcrop-cut.glb        -- Glaciated coastal Maine granite rock cut flanking the rail
  3. brunswick-coastal-salt-barn.glb         -- Classic New England red post-and-beam barn & silo
  4. downeaster-lobster-coop-shack.glb       -- Shingled Midcoast shack & buoy rack by coastal marsh
  5. brunswick-bowdoin-chapel-hall.glb       -- Bowdoin College Chapel (twin-tower Upjohn Romanesque granite spires) + Federal Hall
  6. brunswick-maine-street-block.glb        -- Historic Maine Street red-brick commercial row with copper cornice
  7. brunswick-cabot-mill-complex.glb        -- Iconic Fort Andross / Cabot Mill multi-story red-brick textile complex + tower
  8. brunswick-station-approach-furniture.glb -- Street-level ensemble: granite apron, crosswalk, cast-iron lamps, bollards, benches, planters & signs

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (northbound Freeport -> Brunswick)
  +X = left of rail, -X = right of rail, +Y = up
Material names match `src/generated/lines/freeport-brunswick/landmarks/*.ktx2` PBR families.
"""
import math
from pathlib import Path
import sys

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
import bmesh
from station_common import (
    add_quad_box as box,
    export_glb,
    finish_bm_mesh,
    make_group,
    make_pbr_material,
    reset_scene,
)


def make_materials():
    return {
        'bowdoin_granite': make_pbr_material('bowdoin_granite_ashlar', '#948f82', roughness=0.70),
        'cabot_brick': make_pbr_material('cabot_mill_brick', '#78382b', roughness=0.76),
        'clapboard': make_pbr_material('brunswick_mainst_clapboard', '#c2bdab', roughness=0.68),
        'slate': make_pbr_material('federal_slate_mansard', '#333842', roughness=0.64),
        'steel': make_pbr_material('downeaster_rail_steel', '#303840', metallic=0.68, roughness=0.50),
        'barn': make_pbr_material('maine_barn_timber', '#703026', roughness=0.80),
        'fieldstone': make_pbr_material('midcoast_fieldstone', '#73736b', roughness=0.78),
        'paver': make_pbr_material('station_granite_paver', '#87857d', roughness=0.76),
        'copper': make_pbr_material('brunswick_copper_patina', '#578f7a', metallic=0.55, roughness=0.46),
        'glass': make_pbr_material('glass_warm_window', '#f0cc8a', roughness=0.14),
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


def build_freeport_retail(out_path: Path):
    reset_scene()
    mats = make_materials()
    grp = make_group('freeport-downtown-retail-block')
    bm_brick, bm_clap, bm_slate, bm_paver, bm_glass = (bmesh.new() for _ in range(5))

    box(bm_paver, -10, 10, -5.0, 0.35, -20, 20)
    box(bm_brick, -8.5, 8.5, 0.35, 9.2, -18.5, 18.5)
    add_gable_roof(bm_slate, -8.5, 8.5, -18.5, 18.5, 9.2, 13.0, 0.65)
    box(bm_clap, -8.8, 8.8, 4.2, 4.6, -18.8, 18.8)
    for z in range(-15, 16, 6):
        box(bm_glass, 8.4, 8.7, 1.0, 3.6, z - 2.0, z + 2.0)
        box(bm_glass, -8.7, -8.4, 1.0, 3.6, z - 2.0, z + 2.0)
        box(bm_glass, 8.4, 8.7, 5.4, 7.6, z - 1.1, z + 1.1)

    finish_bm_mesh('Retail_Brick', bm_brick, mats['cabot_brick'], grp, uv_scale=0.25)
    finish_bm_mesh('Retail_Trim', bm_clap, mats['clapboard'], grp, uv_scale=0.35)
    finish_bm_mesh('Retail_Slate', bm_slate, mats['slate'], grp, uv_scale=0.4)
    finish_bm_mesh('Retail_Paver', bm_paver, mats['paver'], grp, uv_scale=0.25)
    finish_bm_mesh('Retail_Glass', bm_glass, mats['glass'], grp, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def build_granite_cut(out_path: Path):
    reset_scene()
    mats = make_materials()
    grp = make_group('freeport-granite-outcrop-cut')
    bm = bmesh.new()
    for sx in (-1, 1):
        base = sx * 9.5
        box(bm, base - 4.0, base + 4.0, -5.0, 5.8, -22, 22)
        box(bm, base - 3.2, base + 3.2, 5.2, 8.4, -14, 14)
    finish_bm_mesh('Granite_Cut', bm, mats['fieldstone'], grp, uv_scale=0.2)
    export_glb(str(out_path), merge_by_material=False)


def build_salt_barn(out_path: Path):
    reset_scene()
    mats = make_materials()
    grp = make_group('brunswick-coastal-salt-barn')
    bm_barn, bm_stone, bm_slate, bm_steel = (bmesh.new() for _ in range(4))

    box(bm_stone, -8.0, 8.0, -5.0, 0.7, -13.0, 13.0)
    box(bm_barn, -7.8, 7.8, 0.7, 8.0, -12.6, 12.6)
    add_gable_roof(bm_slate, -7.8, 7.8, -12.6, 12.6, 8.0, 12.4, 0.7)
    add_cylinder_y(bm_steel, 11.2, 5.5, 0.2, 13.8, 2.8, 2.8, segs=12)
    add_cylinder_y(bm_steel, 11.2, 5.5, 13.8, 16.0, 2.8, 0.15, segs=12)

    finish_bm_mesh('Barn_Timber', bm_barn, mats['barn'], grp, uv_scale=0.35)
    finish_bm_mesh('Barn_Stone', bm_stone, mats['fieldstone'], grp, uv_scale=0.25)
    finish_bm_mesh('Barn_Slate', bm_slate, mats['slate'], grp, uv_scale=0.4)
    finish_bm_mesh('Barn_Silo', bm_steel, mats['steel'], grp, uv_scale=0.4)
    export_glb(str(out_path), merge_by_material=False)


def build_lobster_coop(out_path: Path):
    reset_scene()
    mats = make_materials()
    grp = make_group('downeaster-lobster-coop-shack')
    bm_clap, bm_barn, bm_slate, bm_stone, bm_glass = (bmesh.new() for _ in range(5))

    box(bm_stone, -6.5, 6.5, -5.0, 0.5, -8.5, 8.5)
    box(bm_clap, -5.2, 5.2, 0.5, 4.8, -6.5, 6.5)
    add_gable_roof(bm_slate, -5.2, 5.2, -6.5, 6.5, 4.8, 7.8, 0.55)
    box(bm_barn, -3.5, 3.5, 0.5, 3.6, 6.5, 8.0)
    box(bm_glass, -2.5, -0.8, 1.8, 3.2, 6.45, 6.65)
    box(bm_glass, 0.8, 2.5, 1.8, 3.2, 6.45, 6.65)

    finish_bm_mesh('Coop_Clapboard', bm_clap, mats['clapboard'], grp, uv_scale=0.4)
    finish_bm_mesh('Coop_Trim', bm_barn, mats['barn'], grp, uv_scale=0.4)
    finish_bm_mesh('Coop_Slate', bm_slate, mats['slate'], grp, uv_scale=0.4)
    finish_bm_mesh('Coop_Stone', bm_stone, mats['fieldstone'], grp, uv_scale=0.25)
    finish_bm_mesh('Coop_Glass', bm_glass, mats['glass'], grp, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def build_bowdoin_chapel(out_path: Path):
    """Richard Upjohn 1845-1855 German Romanesque twin-tower granite chapel + red-brick Federal Hall."""
    reset_scene()
    mats = make_materials()
    grp = make_group('brunswick-bowdoin-chapel-hall')
    bm_gran, bm_brick, bm_slate, bm_cop, bm_glass = (bmesh.new() for _ in range(5))

    # Chapel raised stone plinth
    box(bm_gran, -12, 12, -6.0, 1.0, -24, 24)
    # Central nave
    box(bm_gran, -9.5, 9.5, 1.0, 13.5, -18.5, 18.5)
    add_gable_roof(bm_slate, -9.6, 9.6, -18.6, 18.6, 13.5, 19.6, 0.65)
    # Iconic twin Romanesque granite bell towers flanking west facade
    for sx in (-1, 1):
        cx = sx * 7.8
        box(bm_gran, cx - 2.6, cx + 2.6, 1.0, 26.5, -21.2, -16.2)
        box(bm_gran, cx - 2.9, cx + 2.9, 26.1, 27.0, -21.5, -15.9)
        add_cylinder_y(bm_slate, cx, -18.7, 27.0, 38.5, 2.55, 0.12, segs=4)
        add_cylinder_y(bm_cop, cx, -18.7, 38.2, 40.2, 0.18, 0.05, segs=8)
    # Adjacent Federal-style red-brick college hall
    box(bm_brick, 15, 28, 0.8, 12.2, -16, 16)
    add_gable_roof(bm_slate, 15, 28, -16, 16, 12.2, 16.0, 0.55)
    for z in range(-12, 13, 6):
        box(bm_glass, -9.62, -9.38, 4.0, 9.2, z - 1.1, z + 1.1)
        box(bm_glass, 9.38, 9.62, 4.0, 9.2, z - 1.1, z + 1.1)

    finish_bm_mesh('Bowdoin_Granite', bm_gran, mats['bowdoin_granite'], grp, uv_scale=0.25)
    finish_bm_mesh('Bowdoin_Brick', bm_brick, mats['cabot_brick'], grp, uv_scale=0.25)
    finish_bm_mesh('Bowdoin_Slate', bm_slate, mats['slate'], grp, uv_scale=0.4)
    finish_bm_mesh('Bowdoin_Copper', bm_cop, mats['copper'], grp, uv_scale=0.4)
    finish_bm_mesh('Bowdoin_Glass', bm_glass, mats['glass'], grp, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def build_maine_street_block(out_path: Path):
    reset_scene()
    mats = make_materials()
    grp = make_group('brunswick-maine-street-block')
    bm_brick, bm_cop, bm_slate, bm_paver, bm_glass = (bmesh.new() for _ in range(5))

    box(bm_paver, -12, 12, -5.0, 0.35, -24, 24)
    box(bm_brick, -9.5, 9.5, 0.35, 11.4, -22, 22)
    box(bm_cop, -9.9, 9.9, 11.2, 12.0, -22.4, 22.4)
    box(bm_slate, -9.3, 9.3, 12.0, 14.4, -21.8, 21.8)
    for z in range(-18, 19, 6):
        for y0, y1 in ((1.0, 3.8), (5.2, 7.6), (8.4, 10.6)):
            box(bm_glass, 9.4, 9.7, y0, y1, z - 1.8, z + 1.8)
            box(bm_glass, -9.7, -9.4, y0, y1, z - 1.8, z + 1.8)

    finish_bm_mesh('MaineSt_Brick', bm_brick, mats['cabot_brick'], grp, uv_scale=0.25)
    finish_bm_mesh('MaineSt_Copper', bm_cop, mats['copper'], grp, uv_scale=0.4)
    finish_bm_mesh('MaineSt_Slate', bm_slate, mats['slate'], grp, uv_scale=0.4)
    finish_bm_mesh('MaineSt_Paver', bm_paver, mats['paver'], grp, uv_scale=0.25)
    finish_bm_mesh('MaineSt_Glass', bm_glass, mats['glass'], grp, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def build_cabot_mill(out_path: Path):
    """Historic Fort Andross / Cabot Mill complex on the Androscoggin River in Brunswick."""
    reset_scene()
    mats = make_materials()
    grp = make_group('brunswick-cabot-mill-complex')
    bm_brick, bm_gran, bm_slate, bm_cop, bm_glass = (bmesh.new() for _ in range(5))

    box(bm_gran, -14, 14, -6.0, 1.2, -38, 38)
    box(bm_brick, -13.0, 13.0, 1.2, 17.5, -36.5, 36.5)
    add_gable_roof(bm_slate, -13.0, 13.0, -36.5, 36.5, 17.5, 22.0, 0.8)
    # Iconic central clock/stair tower
    box(bm_brick, -16.8, -11.0, 1.2, 27.5, -4.5, 4.5)
    box(bm_gran, -17.1, -10.7, 27.2, 28.0, -4.8, 4.8)
    add_cylinder_y(bm_cop, -13.9, 0.0, 28.0, 34.5, 3.0, 0.20, segs=8)
    for z in range(-32, 33, 6):
        for y0 in (3.0, 6.8, 10.6, 14.0):
            box(bm_glass, -13.12, -12.88, y0, y0 + 2.4, z - 1.3, z + 1.3)
            box(bm_glass, 12.88, 13.12, y0, y0 + 2.4, z - 1.3, z + 1.3)

    finish_bm_mesh('Cabot_Brick', bm_brick, mats['cabot_brick'], grp, uv_scale=0.22)
    finish_bm_mesh('Cabot_Granite', bm_gran, mats['bowdoin_granite'], grp, uv_scale=0.25)
    finish_bm_mesh('Cabot_Slate', bm_slate, mats['slate'], grp, uv_scale=0.4)
    finish_bm_mesh('Cabot_Copper', bm_cop, mats['copper'], grp, uv_scale=0.4)
    finish_bm_mesh('Cabot_Glass', bm_glass, mats['glass'], grp, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def build_station_street_furniture(out_path: Path):
    """Curated street-level arrival ensemble: sidewalk apron, crosswalk, cast-iron lamps, bollards, benches, planters & signs."""
    reset_scene()
    mats = make_materials()
    grp = make_group('brunswick-station-approach-furniture')
    bm_paver, bm_steel, bm_barn, bm_cop, bm_glass = (bmesh.new() for _ in range(5))

    # Dressed granite sidewalk plaza apron + curb
    box(bm_paver, -4.2, 4.2, -2.5, 0.22, -28, 28)
    # Crosswalk bars across station approach end
    for x in (-3.2, -1.6, 0.0, 1.6, 3.2):
        box(bm_paver, x - 0.35, x + 0.35, 0.20, 0.24, 24.5, 27.6)
    # Cast-iron street lamps + warm lanterns
    for z in (-22, -11, 0, 11, 22):
        add_cylinder_y(bm_steel, 3.3, z, 0.22, 4.6, 0.14, 0.09, segs=8)
        box(bm_glass, 3.05, 3.55, 4.6, 5.2, z - 0.25, z + 0.25)
        box(bm_cop, 2.95, 3.65, 5.2, 5.45, z - 0.35, z + 0.35)
    # Granite bollards along curb
    for z in range(-20, 21, 5):
        add_cylinder_y(bm_paver, 3.9, z, 0.22, 1.12, 0.16, 0.13, segs=8)
    # Slatted wooden benches & brick planters
    for z in (-15, 0, 15):
        box(bm_barn, -2.8, -1.6, 0.22, 0.72, z - 1.1, z + 1.1)
        box(bm_barn, -2.8, -2.6, 0.72, 1.22, z - 1.1, z + 1.1)
        box(bm_paver, 0.8, 2.2, 0.22, 0.92, z + 3.0 - 0.7, z + 3.0 + 0.7)
    # Downeaster wayfinding pylon
    box(bm_steel, -3.5, -2.9, 0.22, 3.1, -24.5, -23.9)
    box(bm_cop, -3.6, -2.8, 2.2, 2.9, -24.55, -23.85)

    finish_bm_mesh('Street_Paver', bm_paver, mats['paver'], grp, uv_scale=0.35)
    finish_bm_mesh('Street_Steel', bm_steel, mats['steel'], grp, uv_scale=0.5)
    finish_bm_mesh('Street_Bench', bm_barn, mats['barn'], grp, uv_scale=0.5)
    finish_bm_mesh('Street_Copper', bm_cop, mats['copper'], grp, uv_scale=0.5)
    finish_bm_mesh('Street_LampGlass', bm_glass, mats['glass'], grp, uv_scale=0.5)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out = Path(sys.argv[sys.argv.index('--') + 1])
    out.mkdir(parents=True, exist_ok=True)
    build_freeport_retail(out / 'freeport-downtown-retail-block.raw.glb')
    build_granite_cut(out / 'freeport-granite-outcrop-cut.raw.glb')
    build_salt_barn(out / 'brunswick-coastal-salt-barn.raw.glb')
    build_lobster_coop(out / 'downeaster-lobster-coop-shack.raw.glb')
    build_bowdoin_chapel(out / 'brunswick-bowdoin-chapel-hall.raw.glb')
    build_maine_street_block(out / 'brunswick-maine-street-block.raw.glb')
    build_cabot_mill(out / 'brunswick-cabot-mill-complex.raw.glb')
    build_station_street_furniture(out / 'brunswick-station-approach-furniture.raw.glb')
    print(f'[fb-blender] Exported 8 raw GLBs to {out}')


if __name__ == '__main__':
    main()
