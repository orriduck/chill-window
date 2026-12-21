"""Aral Tengizi's September 2026 hall, observed in KTZ/government photographs.

Location is fixed by way/220451653 in the existing snapped track frame. Metric
height/depth and the unobserved rear rhythm are estimates, documented in
arch/aral.references.md. No source photograph is embedded in the export.
Uses the established station_common primitives, Tier 2 platform deck and
build-station-hero.mjs meshopt/16-bit export; no shared foundry changes.
"""
import json
import os
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER = os.path.dirname(_HERE)
sys.path.insert(0, _BLENDER)
from station_common import (add_quad_box, add_slatted_bench, add_sbb_hanging_sign,
    add_mondaine_clock, finish_bm_mesh, get_station_materials,
    merge_bmeshes_with_colors, reset_scene, make_group, make_socket, export_glb)
from station_tier2 import add_tier2_platform_deck
from foundry_common import M_G2B

_ROOT = os.path.abspath(os.path.join(_BLENDER, '..', '..', '..'))

def rgba(h):
    return tuple(int(h[i:i+2], 16) / 255.0 for i in (1, 3, 5)) + (1.0,)

def colored_mesh(name, groups, mat, parent, keep_uv=False):
    # Blender's MATERIAL vertex-color export requires an explicit color node.
    bm = merge_bmeshes_with_colors([(b, rgba(c)) for b, c in groups])
    material = mat.copy()
    color = material.node_tree.nodes.new('ShaderNodeVertexColor')
    color.layer_name = 'Col'
    bsdf = next(n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    material.node_tree.links.new(color.outputs['Color'], bsdf.inputs['Base Color'])
    return finish_bm_mesh(name, bm, material, parent,
        uv_mode='keep' if keep_uv else 'cubic', uv_scale=0.5)

def add_roof_legend(root, mat, x, y, z):
    curve = bpy.data.curves.new('Aral_roof_legend', 'FONT')
    curve.body = 'АРАЛ ТЕҢІЗІ ВОКЗАЛЫ'
    curve.align_x = 'CENTER'
    curve.size = 0.92
    curve.extrude = 0.018
    curve.resolution_u = 3
    font_path = '/System/Library/Fonts/Supplemental/Arial.ttf'
    if os.path.exists(font_path):
        curve.font = bpy.data.fonts.load(font_path)
    obj = bpy.data.objects.new('Aral_blue_roof_legend', curve)
    bpy.context.collection.objects.link(obj)
    obj.parent = root
    # Local text X runs along +Z, local Y is up, normal faces city (-X).
    game = Matrix(((0, 0, -1, x), (0, 1, 0, y), (1, 0, 0, z), (0, 0, 0, 1)))
    obj.matrix_world = M_G2B @ game
    obj.data.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    obj.select_set(False)
    colors = obj.data.color_attributes.new(name='Col', type='BYTE_COLOR', domain='CORNER')
    for c in colors.data:
        c.color_srgb = rgba('#193c89')

def build_aral(out):
    with open(os.path.join(_ROOT, 'docs/landscape/stations/arch/aral.arch.json')) as f:
        arch = json.load(f)
    reset_scene()
    mats = get_station_materials()
    root = make_group('Aral_2026_Hero')
    wall, base, stone, asphalt, metal, backing, tactile, furniture, signs, clocks = [bmesh.new() for _ in range(10)]
    uv_sign = signs.loops.layers.uv.verify()
    uv_clock = clocks.loops.layers.uv.verify()
    hh = arch['headhouse']
    fp = hh['footprintLocalM']
    x0, x1, z0, z1 = fp['leftMin'], fp['leftMax'], fp['alongMin'], fp['alongMax']
    floor, sill, top = 0.96, 1.45, 7.45
    add_quad_box(base, x0-.2, x1+.2, -1.6, floor, z0-.2, z1+.2)
    # Closed core is recessed from the glazed wall; piers provide visible relief.
    add_quad_box(wall, x0+.32, x1-.32, floor, 9.0, z0+.35, z1-.35)
    for face, sign in ((x0, -1), (x1, 1)):
        pitch = (z1-z0) / 16
        for i in range(16):
            a = z0 + i*pitch
            b = a + pitch
            # Photo-observed full-height pale piers and deep dark window slots.
            add_quad_box(stone, face-.22, face+.22, floor, 7.85, a, a+.94)
            gx = face + sign*.28
            bx = face + sign*.14
            add_quad_box(backing, bx-.025, bx+.025, sill, top, a+1.0, b-.16)
            for yy in (4.65, 6.45):
                add_quad_box(metal, gx-.065, gx+.065, yy-.035, yy+.035, a+1.0, b-.16)
            add_quad_box(metal, gx-.07, gx+.07, sill, top, a+1.0, a+1.055)
        add_quad_box(stone, face-.24, face+.24, floor, 7.85, z1-.45, z1)
        # The dated facade has a broad upper fascia, not a thin cornice.
        # 1.75 m overall band depth is an estimate, not a surveyed dimension.
        add_quad_box(stone, face-.65, face+.65, 7.85, 9.28, z0-.55, z1+.55)
        add_quad_box(metal, face-.67, face+.67, 9.28, 9.34, z0-.55, z1+.55)
    for end in (z0, z1):
        add_quad_box(stone, x0-.2, x1+.2, floor, 9.25, end-.2, end+.2)
    add_quad_box(stone, x0-.65, x1+.65, 9.32, 9.60, z0-.55, z1+.55)
    add_quad_box(metal, x0-.32, x1+.32, 9.60, 9.66, z0-.3, z1+.3)
    # Observed central glazed entry; shallow steps stay inside the mapped envelope.
    for sign, face in ((-1, x0), (1, x1)):
        gx = face + sign*.34
        bx = face + sign*.18
        add_quad_box(backing, bx-.025, bx+.025, floor, 3.7, -3.3, 1.9)
        for zz in (-3.3, -.7, 1.9):
            add_quad_box(metal, gx-.07, gx+.07, floor, 3.7, zz-.05, zz+.05)
    # Observed city-side entrance porch: flat projecting roof on two outer
    # piers. Width/projection/heights are explicitly estimated in the arch card.
    porch = arch['headhouse']['entrancePorchEstimateM']
    p0, p1 = porch['alongMin'], porch['alongMax']
    outer = x0 - porch['projection']
    add_quad_box(base, outer-.15, x0+.2, -1.6, floor, p0-.15, p1+.15)
    add_quad_box(stone, outer-.15, x0+.3, porch['soffitY'], porch['roofTopY'], p0-.2, p1+.2)
    for zz in (p0+.28, p1-.28):
        add_quad_box(stone, outer+.1, outer+.7, floor, porch['soffitY'], zz-.3, zz+.3)
    for i in range(3):
        add_quad_box(stone, outer-1.0+i*.3, outer+.15, -1.2, .32*(i+1), p0+.8, p1-.8)
    for p in arch['platforms']:
        add_tier2_platform_deck(asphalt, stone, tactile, p)
    # Gameplay furniture uses the existing KTZ convention, not a surveyed inventory.
    for z in (-264, -132, -16):
        add_slatted_bench(furniture, -4.5, z)
    for z in (-270, -18):
        for dz in (-1.25, 1.25):
            add_quad_box(metal, -5.05, -4.91, floor, 3.5, z+dz-.07, z+dz+.07)
        add_quad_box(metal, -5.05, -4.91, 3.4, 3.52, z-1.35, z+1.35)
        add_sbb_hanging_sign(signs, uv_sign, metal, -4.95, 3.05, z,
            width=2.4, height=.58, rod_top_y=3.45, facing='x')
    add_quad_box(metal, -5.15, -5.0, floor, 4.05, -5.1, -4.95)
    add_mondaine_clock(clocks, uv_clock, metal, -5.05, 3.55, -5,
        radius=.38, rod_top_y=4.05, facing='x')
    colored_mesh('aral_headhouse_and_platform_stone', [(wall,'#b8b5ad'),(base,'#595956'),(stone,'#eee8dc')], mats['concrete_arch'], root)
    colored_mesh('aral_platforms_asphalt', [(asphalt,'#777675')], mats['asphalt_platform'], root)
    colored_mesh('aral_headhouse_window_reveals', [(metal,'#52565c')], mats['steel_brushed'], root)
    # Runtime glass_canopy ignores COLOR_0 and made these slots pale blue.
    # Expose the existing opaque iron_dark backer (#2d343d at runtime); this
    # fixed dark role is intentional, not a claim of vertex-colored glazing.
    colored_mesh('aral_headhouse_window_shadow', [(backing,'#28313b')], mats['iron_dark'], root)
    colored_mesh('aral_platforms_safety_tactile', [(tactile,'#ecebe4')], mats['safety_tactile'], root)
    colored_mesh('aral_furniture_benches', [(furniture,'#70757b')], mats['steel_brushed'], root)
    finish_bm_mesh('operator_station_signs', signs, mats['sign_board'], root, uv_mode='keep')
    finish_bm_mesh('operator_station_clock', clocks, mats['clock_face'], root, uv_mode='keep')
    # concrete_arch already consumes vertexColor in normal hero binding;
    # steel_brushed discards it. No new or globally changed material role.
    title_mat = mats['concrete_arch'].copy()
    color = title_mat.node_tree.nodes.new('ShaderNodeVertexColor')
    color.layer_name='Col'
    bsdf = next(n for n in title_mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    title_mat.node_tree.links.new(color.outputs['Color'],bsdf.inputs['Base Color'])
    add_roof_legend(root, title_mat, x0-.3, 9.75, -1.1)
    for name, pos in {
        'socket_sign_0':(-4.95,3.05,-270), 'socket_sign_1':(-4.95,3.05,-18),
        'socket_clock_0':(-5.05,3.55,-5),
        'socket_canopy_light_0':(x0-.25,4.65,-3), 'socket_canopy_light_1':(x1+.25,4.65,-3),
        'socket_traveler_0':(-3.1,.96,-264), 'socket_traveler_1':(-5.7,.96,-245),
        'socket_traveler_2':(-3.1,.96,-14), 'socket_traveler_3':(-13,.96,-4)
    }.items():
        make_socket(name,pos,parent=root)
    for box in arch['excludeBoxes']:
        for i,(a,l) in enumerate(((box['alongMin'],box['leftMin']),(box['alongMax'],box['leftMin']),
            (box['alongMax'],box['leftMax']),(box['alongMin'],box['leftMax']))):
            make_socket(f"socket_exclude_{box['name']}_{i}",(l,0,a),parent=root)
    for i,(a,l) in enumerate(((-290,-46),(110,-46),(110,-1.8),(-290,-1.8))):
        make_socket(f'socket_ground_footprint_{i}',(l,0,a),parent=root)
    export_glb(out,merge_by_material=False)

if __name__ == '__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    build_aral(args[0] if args else os.path.join(_ROOT,'public/stations/aral.hero.glb'))
