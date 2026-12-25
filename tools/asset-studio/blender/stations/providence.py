"""Providence, Rhode Island. Stone concourse on a deck over the NEC."""
import json
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
ROOT = BLENDER.parents[2]
sys.path.insert(0, str(BLENDER))
from station_common import (add_beam_between as beam, add_platform_deck, add_platform_hanging_sign,
                            add_quad_box as box, add_slatted_bench, export_glb, finish_bm_mesh,
                            get_station_materials, make_group, make_pbr_material, reset_scene)
from station_tier2 import create_tier2_sockets


def panel(mesh, points):
    mesh.faces.new([mesh.verts.new(p) for p in points])


def ring(mesh, x, z, y0, y1, r0, r1, segments=40):
    for i in range(segments):
        a, b = math.tau*i/segments, math.tau*(i+1)/segments
        panel(mesh, [(x+r*math.cos(t), y, z+r*math.sin(t))
                     for t, r, y in [(a, r0, y0), (a, r1, y1), (b, r1, y1), (b, r0, y0)]])


def waiting_room(stone, glass, metal, roof, pale):
    # Station footprint in decimetres, with the clock tower and rotunda
    # taken from building parts of the same OSM outline.
    station = json.loads((ROOT / 'public/stations/providence.json').read_text())['station']
    pts = station['pts']
    assert len(pts) == 8
    vertices = [(x/10, z/10) for z, x in zip(pts[::2], pts[1::2])]
    for x, z in vertices:
        assert -25 <= x <= 27 and -35 <= z <= 29
    for y in (7.25, 13.6):
        panel(stone, [(x, y, z) for x, z in vertices])
    for j, ((x, z), (u, v)) in enumerate(zip(vertices, vertices[1:]+vertices[:1])):
        def at(t, h):
            return (x+(u-x)*t, h, z+(v-z)*t)
        for lo, hi, mesh in [(7.25, 7.85, stone), (7.85, 12.4, glass), (12.4, 13.6, stone)]:
            panel(mesh, [at(0, lo), at(0, hi), at(1, hi), at(1, lo)])
        for k in range(13):
            beam(stone, at(k/12, 7.25), at(k/12, 13.6), .42, .42)
        for y in (10.9, 11.6, 12.25):
            beam(metal, at(0, y), at(1, y), .14, .11)
    # The paired columns face the plaza. Each pair bears on the station deck.
    box(stone, -24.7, -19.9, 7.25, 7.42, -33, 28)
    box(stone, -24.7, -19.9, 12.72, 13.65, -33, 28)
    for k in range(8):
        for z in (-26+k*7, -25+k*7):
            box(stone, -24.6, -24, 7.42, 12.72, z-.29, z+.29)
    dome, tower = station['parts']
    assert len(dome) > len(tower)
    xs, zs = dome[4::2], dome[3::2]
    x, z = sum(xs)/len(xs)/10, sum(zs)/len(zs)/10
    radius = (max(xs)-min(xs))/20
    for k in range(8):
        a, b = k/9, (k+1)/9
        ring(roof, x, z, 13.6+2.6*a*(2-a), 13.6+2.6*b*(2-b), radius*(1-a), radius*(1-b))
    ring(glass, x, z, 16.17, 16.25, radius/9, .01)
    corners = [(x/10, z/10) for z, x in zip(tower[3::2], tower[4::2])]
    panel(stone, [(x, 23, z) for x, z in corners])
    for i, ((x, z), (u, v)) in enumerate(zip(corners, corners[1:]+corners[:1])):
        panel(stone, [(x, 7.25, z), (x, 23, z), (u, 23, v), (u, 7.25, v)])
        if i > 1:
            continue
        w = math.hypot(u-x, v-z)
        def dial(a, r, off):
            return ((x+u)/2 + ((u-x)*math.cos(a)*r+(v-z)*off)/w,
                    20.35 + r*math.sin(a), (z+v)/2 + ((v-z)*math.cos(a)*r-(u-x)*off)/w)
        panel(pale, [dial(j*math.pi/16, 1.44, .06) for j in range(32)])
        for j in range(12):
            beam(metal, dial(j*math.pi/6, 1.14, .1), dial(j*math.pi/6, 1.38, .1), .07, .07)
        for j, r in [(1, 1.08), (4, .77)]:
            beam(metal, dial(0, 0, .14), dial(j*math.pi/6, r, .14), .1, .11)


def build(out):
    reset_scene()
    root = make_group('Providence')
    arch = json.loads((ROOT / 'docs/landscape/stations/arch/providence.arch.json').read_text())
    mats = get_station_materials()
    mats['pvd_glazing'] = make_pbr_material('pvd_glazing', '#39535b', roughness=.28, metallic=.16,
                                            double_sided=True)
    mats['pvd_limestone'] = make_pbr_material('pvd_limestone', '#c2b59e', roughness=.88, double_sided=True)
    names = ['concrete_arch', 'pvd_limestone', 'pvd_glazing', 'iron_dark', 'roof_slate',
             'asphalt_platform', 'safety_tactile', 'clock_face']
    meshes = [bmesh.new() for _ in names]
    base, stone, glass, steel, roof, paving, edge, pale = meshes
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()
    waiting_room(stone, glass, steel, roof, pale)
    # The covered Amtrak way extends 309 m behind the stop and 38 m ahead.
    # End the platform decks on the straight. Follow the approach into the bend.
    box(base, -25, 27, 6.77, 7.25, -202, 38)
    for z0, z1, x0, x1 in [(-305, -275, 15, 7), (-275, -242, 7, 2), (-242, -202, 2, 0)]:
        first = len(base.verts)
        box(base, -25, 16, 6.77, 7.25, z0, z1)
        base.verts.ensure_lookup_table()
        for i in range(first, len(base.verts)):
            p = base.verts[i].co
            p.x += x0 if p.z < z0+1 else x1
        for x in (-24, 15):
            box(base, x+x0-.4, x+x0+.4, -1.4, 6.77, z0, z0+.72)
        box(base, -25+x0, 16+x0, 6.3, 6.77, z0, z0+.72)
    for z in range(-200, 38, 12):
        box(base, -25, 27, 6.25, 6.77, z-.26, z+.26)
        for x in (-24.5, 26):
            box(base, x-.38, x+.38, -1.4, 6.25, z-.38, z+.38)
    for p in arch['platforms']:
        a, b, lo, hi = [p[k] for k in ('leftMin', 'leftMax', 'alongMin', 'alongMax')]
        add_platform_deck(paving, base, edge, a, b, lo, hi, ('neg', 'pos'), ramp_z0=False)
        mid = (a+b)/2
        for i, z in enumerate(range(-188+12, 28, 12)):
            # Cast concrete island piers meet the longitudinal soffit between beams.
            ring(base, mid, z, .96, 6.25, .47, .47, segments=16)
            if i % 3 == 1:
                add_slatted_bench(steel, mid+.63, z+3.6)
        box(base, mid-.78, mid+.78, 6.25, 6.77, lo, hi)
        for x in (mid-1.53, mid+1.53):
            box(steel, x-.11, x+.11, 5.84, 5.96, lo, hi)
            for z in range(-188, 29, 6):
                box(steel, x-.035, x+.035, 5.96, 6.77, max(z-.07, lo), min(z+.07, hi))
            for z in range(-182, 24, 6):
                box(pale, x-.09, x+.09, 5.80, 5.84, z-1.7, z+1.7)
    # Photo-backed Amtrak / MBTA Providence hanging platform nameplates mounted cleanly from the overhead lighting rails & soffit
    for sz in (-122.0, -86.0, -50.0, -26.0, -2.0, 10.0):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, -2.85, 3.30, sz, width=2.45, height=0.60, rod_top_y=5.88, facing='x')
    for sz in (-98.0, -50.0, -14.0, 10.0):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, -19.91, 3.30, sz, width=2.45, height=0.60, rod_top_y=5.88, facing='x')
    for sz in (-74.0, -38.0, -14.0, 22.0):
        add_platform_hanging_sign(bm_sign, uv_sign, steel, -4.38, 3.75, sz, width=2.35, height=0.58, rod_top_y=6.26, facing='z')

    arch['excludeBoxes'] = arch['platforms'] + [dict(name='concourse', leftMin=-25, leftMax=27,
                                                    alongMin=-35, alongMax=29)]
    create_tier2_sockets(root, arch)
    roles = {'concrete_arch': 'concrete_arch_headhouse_plinth_and_decks',
             'iron_dark': 'iron_dark_columns_benches_and_mullions'}
    for name, mesh in zip(names, meshes):
        finish_bm_mesh(roles.get(name, name), mesh, mats[name], root, uv_scale=1.0)
    finish_bm_mesh('operator_station_signs', bm_sign, mats['sign_board'], root, uv_mode='keep')
    export_glb(out, merge_by_material=False)


if __name__ == '__main__':
    build(sys.argv[sys.argv.index('--') + 1])
