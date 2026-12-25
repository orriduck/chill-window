"""Dedicated per-leg Hudson Line landmarks (Albany-Rensselaer <-> Poughkeepsie).

Generates Meshopt-ready GLBs directly into src/generated/lines/albany-poughkeepsie/landmarks/:
  1. walkway-over-the-hudson.glb    -- 1889 Poughkeepsie-Highland cantilevered steel deck-truss bridge (km 0.3 N of Poughkeepsie)
  2. rip-van-winkle-bridge.glb      -- 1935 NY-23 steel cantilever through-truss bridge over the Hudson (km 60.6 N of Poughkeepsie)
  3. hudson-athens-lighthouse.glb   -- 1874 Second Empire red-brick lighthouse on Hudson caisson (km 64.9 N of Poughkeepsie)
  4. saugerties-lighthouse.glb      -- 1869 red-brick Gothic/Italianate Hudson lighthouse (km 42.1 N of Poughkeepsie)
  5. rondout-lighthouse.glb         -- 1915 yellow/buff brick Hudson lighthouse at Rondout Creek (km 24.8 N of Poughkeepsie)
  6. esopus-meadows-lighthouse.glb  -- 1871 white clapboard Second Empire "Maid of the Meadows" lighthouse (km 18.5 N of Poughkeepsie)
  7. rhinecliff-station.glb         -- 1914 Mission Revival Amtrak station at Rhinecliff (km 25.1 N of Poughkeepsie)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (southbound Albany -> Poughkeepsie)
  +X = left of rail (east, inland)
  -X = right of rail (west, Hudson River)
  +Y = up (0 at estuary water surface or ground depending on anchor mode)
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


def panel(bm, pts):
    bm.faces.new([bm.verts.new(p) for p in pts])


def add_octa_prism(bm, cx, cz, y0, y1, rx, rz=None, segs=8):
    if rz is None:
        rz = rx
    bot = [bm.verts.new((cx + rx * math.cos(math.tau * i / segs), y0, cz + rz * math.sin(math.tau * i / segs))) for i in range(segs)]
    top = [bm.verts.new((cx + rx * math.cos(math.tau * i / segs), y1, cz + rz * math.sin(math.tau * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((bot[i], top[i], top[j], bot[j]))
    bm.faces.new(tuple(reversed(top)))
    bm.faces.new(tuple(bot))


def add_hipped(bm, x0, x1, z0, z1, y0, y1, ix, iz):
    e = [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)]
    r = [(x0 + ix, y1, z0 + iz), (x1 - ix, y1, z0 + iz), (x1 - ix, y1, z1 - iz), (x0 + ix, y1, z1 - iz)]
    for i in range(4):
        j = (i + 1) % 4
        panel(bm, [e[i], e[j], r[j], r[i]])
    panel(bm, r)
    panel(bm, list(reversed(e)))


def add_gable(bm, x0, x1, z0, z1, y0, y1, along_z=True):
    """Simple gabled roof prism."""
    if along_z:
        xm = (x0 + x1) * 0.5
        e = [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)]
        r0, r1 = (xm, y1, z0), (xm, y1, z1)
        panel(bm, [e[0], e[3], r1, r0])
        panel(bm, [e[2], e[1], r0, r1])
        panel(bm, [e[0], r0, e[1]])
        panel(bm, [e[2], r1, e[3]])
        panel(bm, list(reversed(e)))
    else:
        zm = (z0 + z1) * 0.5
        e = [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)]
        r0, r1 = (x0, y1, zm), (x1, y1, zm)
        panel(bm, [e[0], e[1], r1, r0])
        panel(bm, [e[2], e[3], r0, r1])
        panel(bm, [e[0], r0, e[3]])
        panel(bm, [e[1], e[2], r1])
        panel(bm, list(reversed(e)))


def add_truss_span(bm, x0, x1, y_bot0, y_bot1, y_top0, y_top1, half_w, panels, chord=0.9, web=0.55):
    """Add a pair of parallel Warren/Pratt steel trusses spanning x0..x1 at z = +-half_w with top/bottom lateral bracing."""
    for s in (-1, 1):
        z = s * half_w
        add_beam_between(bm, (x0, y_top0, z), (x1, y_top1, z), chord, chord)
        add_beam_between(bm, (x0, y_bot0, z), (x1, y_bot1, z), chord, chord)
        for i in range(panels + 1):
            t = i / panels
            x = x0 + (x1 - x0) * t
            yb = y_bot0 + (y_bot1 - y_bot0) * t
            yt = y_top0 + (y_top1 - y_top0) * t
            add_beam_between(bm, (x, yb, z), (x, yt, z), web, web)
            if i < panels:
                t2 = (i + 1) / panels
                x2 = x0 + (x1 - x0) * t2
                yb2 = y_bot0 + (y_bot1 - y_bot0) * t2
                yt2 = y_top0 + (y_top1 - y_top0) * t2
                if i % 2 == 0:
                    add_beam_between(bm, (x, yb, z), (x2, yt2, z), web, web)
                else:
                    add_beam_between(bm, (x, yt, z), (x2, yb2, z), web, web)
    # Cross struts every 2 panels
    for i in range(0, panels + 1, 2):
        t = i / panels
        x = x0 + (x1 - x0) * t
        yb = y_bot0 + (y_bot1 - y_bot0) * t
        yt = y_top0 + (y_top1 - y_top0) * t
        add_beam_between(bm, (x, yt, -half_w), (x, yt, half_w), web * 0.9, web * 0.9)
        add_beam_between(bm, (x, yb, -half_w), (x, yb, half_w), web * 0.9, web * 0.9)


def build_walkway_over_the_hudson(out_path: Path):
    """1889 Poughkeepsie-Highland Railroad Bridge (Walkway Over the Hudson): 65 m high steel cantilever deck-truss."""
    reset_scene()
    root = make_group("Walkway_Over_The_Hudson")
    mat_steel = make_pbr_material("WOH_Steel", "#464d52", roughness=0.68, metallic=0.45)
    mat_stone = make_pbr_material("WOH_Granite", "#7e7a72", roughness=0.90)
    mat_deck = make_pbr_material("WOH_Deck", "#a49d92", roughness=0.84)

    bm_steel = bmesh.new()
    bm_stone = bmesh.new()
    bm_deck = bmesh.new()

    deck_y = 64.5
    truss_bot_y = 43.0
    half_w = 4.8

    # Continuous concrete/timber pedestrian deck + safety railings spanning x = -520..+520 (track sits at x = +380)
    box(bm_deck, -520.0, 520.0, deck_y, deck_y + 1.1, -half_w - 0.6, half_w + 0.6)
    for s in (-1, 1):
        z = s * (half_w + 0.45)
        box(bm_steel, -520.0, 520.0, deck_y + 1.1, deck_y + 2.4, z - 0.12, z + 0.12)

    # Four monumental river granite caissons + tapered steel truss towers in the Hudson River
    # Plus east bank tower at x=+275 (105 m west of track at +380) and east bluff abutment at x=+465 (85 m east of track)
    river_piers = [-365.0, -205.0, -45.0, 115.0, 275.0]
    for px in river_piers:
        # Pointed granite masonry caisson plunging cleanly to -10 m underwater up to +10 m above water
        box(bm_stone, px - 7.0, px + 7.0, -10.0, 10.5, -13.0, 13.0)
        box(bm_stone, px - 5.5, px + 5.5, 10.5, 12.2, -11.5, 11.5)
        # Tapered battered steel lattice tower rising from granite pier (+12 m) up to deck-truss bearings (+43 m)
        for sx in (-1, 1):
            for sz in (-1, 1):
                add_beam_between(
                    bm_steel,
                    (px + sx * 4.6, 12.0, sz * 9.5),
                    (px + sx * 2.2, truss_bot_y, sz * half_w),
                    0.95, 0.95,
                )
        # Horizontal tower struts & X-bracing
        for y in (20.0, 31.0, truss_bot_y):
            t = (y - 12.0) / (truss_bot_y - 12.0)
            hx = 4.6 * (1 - t) + 2.2 * t
            hz = 9.5 * (1 - t) + half_w * t
            for sx in (-1, 1):
                add_beam_between(bm_steel, (px + sx * hx, y, -hz), (px + sx * hx, y, hz), 0.65, 0.65)
            for sz in (-1, 1):
                add_beam_between(bm_steel, (px - hx, y, sz * hz), (px + hx, y, sz * hz), 0.65, 0.65)
        # Cross X-braces on west/east faces
        add_beam_between(bm_steel, (px - 4.2, 14.0, -9.0), (px - 2.4, 41.0, half_w), 0.48, 0.48)
        add_beam_between(bm_steel, (px - 4.2, 14.0, 9.0), (px - 2.4, 41.0, -half_w), 0.48, 0.48)
        add_beam_between(bm_steel, (px + 4.2, 14.0, -9.0), (px + 2.4, 41.0, half_w), 0.48, 0.48)
        add_beam_between(bm_steel, (px + 4.2, 14.0, 9.0), (px + 2.4, 41.0, -half_w), 0.48, 0.48)

    # West bluff & East bluff masonry abutments + steel viaduct bents (leaving wide clear span over track at x=+380)
    for ax in (-495.0, 465.0):
        box(bm_stone, ax - 9.0, ax + 9.0, -6.0, 48.0, -8.0, 8.0)
        box(bm_steel, ax - 4.0, ax + 4.0, 48.0, deck_y, -half_w, half_w)

    # Signature deep cantilevered steel deck-trusses between the 5 river piers (with shallower haunched mid-spans)
    spans = [(-495.0, -365.0, 8), (-365.0, -205.0, 10), (-205.0, -45.0, 10), (-45.0, 115.0, 10), (115.0, 275.0, 10), (275.0, 465.0, 10)]
    for x0, x1, npan in spans:
        xm = (x0 + x1) * 0.5
        # Deep cantilever ends at piers (truss_bot_y = 43 m), graceful shallower center truss (y = 51 m)
        add_truss_span(bm_steel, x0, xm, truss_bot_y, 50.5, deck_y, deck_y, half_w, npan // 2, chord=0.95, web=0.58)
        add_truss_span(bm_steel, xm, x1, 50.5, truss_bot_y, deck_y, deck_y, half_w, npan // 2, chord=0.95, web=0.58)

    finish_bm_mesh("WOH_Steel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("WOH_Granite", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh("WOH_Deck", bm_deck, mat_deck, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_rip_van_winkle_bridge(out_path: Path):
    """1935 NY-23 Rip Van Winkle Bridge: iconic Hudson River steel cantilever through-truss."""
    reset_scene()
    root = make_group("Rip_Van_Winkle_Bridge")
    mat_steel = make_pbr_material("RVW_Steel", "#687882", roughness=0.58, metallic=0.42)
    mat_conc = make_pbr_material("RVW_Concrete", "#9c988e", roughness=0.86)
    mat_road = make_pbr_material("RVW_Asphalt", "#3d4044", roughness=0.90)

    bm_steel = bmesh.new()
    bm_conc = bmesh.new()
    bm_road = bmesh.new()

    deck_y = 44.0
    half_w = 6.6

    # Continuous roadway deck spanning x = -490..+520 (track at x = +440 cleared by ~38 m!)
    box(bm_road, -490.0, 520.0, deck_y, deck_y + 1.0, -half_w, half_w)
    box(bm_conc, -490.0, 520.0, deck_y - 0.8, deck_y, -half_w - 0.5, half_w + 0.5)

    # Main cantilever anchor & tower piers (x = -245, -122, +122, +245) + approach piers (-370, +340, +505)
    # Note: +340 and +505 bracket the Hudson Line track at x=+440 cleanly (100 m west, 65 m east!)
    for px in (-370.0, -245.0, -122.0, 122.0, 245.0, 340.0, 505.0):
        main = abs(px) in (122.0, 245.0)
        w = 5.5 if main else 3.8
        d = 12.0 if main else 9.0
        box(bm_conc, px - w, px + w, -10.0, 7.5, -d, d)
        # Twin arched concrete pier columns rising from waterline pedestal to bridge bearings
        col_top = deck_y - 10.0 if main else deck_y - 6.0
        for sz in (-1, 1):
            box(bm_conc, px - w * 0.65, px + w * 0.65, 7.5, col_top, sz * (half_w - 1.4) - 1.8, sz * (half_w - 1.4) + 1.8)
        box(bm_conc, px - w * 0.72, px + w * 0.72, col_top - 3.0, col_top + 0.8, -half_w - 1.2, half_w + 1.2)

    # Iconic Rip Van Winkle steel cantilever through-truss profile (x = -245 .. +245)
    # Rises from deck_y+10 at anchor ends (+-245) to peak towers (deck_y+31 = 75 m) at +-122, then curves to suspended center span (+-60)
    profile = [
        (-245.0, deck_y - 6.0, deck_y + 9.0),
        (-190.0, deck_y - 7.5, deck_y + 14.0),
        (-122.0, deck_y - 10.0, deck_y + 31.0),
        (-65.0, deck_y - 3.0, deck_y + 16.0),
        (0.0, deck_y - 2.0, deck_y + 18.5),
        (65.0, deck_y - 3.0, deck_y + 16.0),
        (122.0, deck_y - 10.0, deck_y + 31.0),
        (190.0, deck_y - 7.5, deck_y + 14.0),
        (245.0, deck_y - 6.0, deck_y + 9.0),
    ]
    for a, b in zip(profile, profile[1:]):
        n_pan = 4 if abs(b[0] - a[0]) > 55 else 3
        add_truss_span(bm_steel, a[0], b[0], a[1], b[1], a[2], b[2], half_w, n_pan, chord=0.95, web=0.58)

    # Continuous deck-truss approach spans east (+245..+505) and west (-490..-245)
    for x0, x1, npan in [(-490.0, -370.0, 6), (-370.0, -245.0, 6), (245.0, 340.0, 6), (340.0, 505.0, 8)]:
        add_truss_span(bm_steel, x0, x1, deck_y - 6.5, deck_y - 6.5, deck_y, deck_y, half_w - 0.4, npan, chord=0.72, web=0.45)

    finish_bm_mesh("RVW_Steel", bm_steel, mat_steel, root, uv_scale=1.0)
    finish_bm_mesh("RVW_Concrete", bm_conc, mat_conc, root, uv_scale=1.0)
    finish_bm_mesh("RVW_Asphalt", bm_road, mat_road, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_lighthouse(out_path: Path, name: str, wall_hex: str, roof_hex: str, style: str):
    """Build one of the four historic Hudson River lighthouses on its granite river caisson."""
    reset_scene()
    root = make_group(name)
    mat_stone = make_pbr_material(f"{name}_Granite", "#7b7870", roughness=0.90)
    mat_wall = make_pbr_material(f"{name}_Wall", wall_hex, roughness=0.84)
    mat_roof = make_pbr_material(f"{name}_Roof", roof_hex, roughness=0.72)
    mat_iron = make_pbr_material(f"{name}_Iron", "#262b2f", roughness=0.52, metallic=0.45)
    mat_lamp = make_pbr_material(f"{name}_Lamp", "#fff0be", roughness=0.18, metallic=0.05)

    bm_stone = bmesh.new()
    bm_wall = bmesh.new()
    bm_roof = bmesh.new()
    bm_iron = bmesh.new()
    bm_lamp = bmesh.new()

    if style == "hudson-athens":
        # 1874 Second Empire red-brick house with mansard roof & central square lantern tower on pointed granite caisson
        add_octa_prism(bm_stone, 0.0, 0.0, -8.0, 4.2, 10.5, 16.5, segs=8)
        box(bm_stone, -6.5, 6.5, 4.2, 5.2, -9.5, 9.5)
        box(bm_wall, -5.8, 5.8, 5.2, 11.2, -8.5, 8.5)
        # Mansard roof
        add_hipped(bm_roof, -6.3, 6.3, -9.0, 9.0, 11.2, 14.4, 1.5, 1.8)
        # Central brick tower rising from south/front ridge
        box(bm_wall, -2.1, 2.1, 11.0, 18.0, -2.1, 2.1)
        box(bm_iron, -2.7, 2.7, 18.0, 18.6, -2.7, 2.7)
        add_octa_prism(bm_lamp, 0.0, 0.0, 18.6, 21.2, 1.65, 1.65, segs=8)
        add_octa_prism(bm_iron, 0.0, 0.0, 21.2, 22.8, 1.9, 1.9, segs=8)
        box(bm_iron, -0.15, 0.15, 22.8, 24.4, -0.15, 0.15)
    elif style == "saugerties":
        # 1869 red-brick lighthouse on circular stone pier with corner square tower & gabled house
        add_octa_prism(bm_stone, 0.0, 0.0, -8.0, 3.6, 12.0, 12.0, segs=12)
        box(bm_wall, -5.2, 5.2, 3.6, 9.4, -6.4, 6.4)
        add_gable(bm_roof, -5.7, 5.7, -6.8, 6.8, 9.4, 12.8, along_z=True)
        # Corner square tower
        box(bm_wall, -5.0, -1.2, 3.6, 15.8, 2.5, 6.3)
        box(bm_iron, -5.5, -0.7, 15.8, 16.4, 2.0, 6.8)
        add_octa_prism(bm_lamp, -3.1, 4.4, 16.4, 18.8, 1.45, 1.45, segs=8)
        add_octa_prism(bm_iron, -3.1, 4.4, 18.8, 20.2, 1.65, 1.65, segs=8)
    elif style == "rondout":
        # 1915 yellow/buff brick lighthouse on large octagonal granite pier with hipped red-tile roof & corner tower
        add_octa_prism(bm_stone, 0.0, 0.0, -8.0, 4.6, 13.5, 13.5, segs=8)
        box(bm_wall, -6.4, 6.4, 4.6, 11.4, -6.8, 6.8)
        add_hipped(bm_roof, -7.0, 7.0, -7.4, 7.4, 11.4, 14.6, 3.5, 3.5)
        box(bm_wall, 1.8, 6.2, 4.6, 18.2, 2.2, 6.6)
        box(bm_iron, 1.2, 6.8, 18.2, 18.8, 1.6, 7.2)
        add_octa_prism(bm_lamp, 4.0, 4.4, 18.8, 21.4, 1.65, 1.65, segs=8)
        add_octa_prism(bm_iron, 4.0, 4.4, 21.4, 22.8, 1.9, 1.9, segs=8)
    else:
        # 1871 Esopus Meadows "Maid of the Meadows": white clapboard Second Empire with wrap porch & mansard roof
        add_octa_prism(bm_stone, 0.0, 0.0, -8.0, 3.8, 12.5, 12.5, segs=8)
        box(bm_wall, -5.8, 5.8, 3.8, 10.0, -6.2, 6.2)
        # Wrap-around porch overhang
        box(bm_roof, -7.6, 7.6, 6.8, 7.3, -8.0, 8.0)
        add_hipped(bm_roof, -6.2, 6.2, -6.6, 6.6, 10.0, 13.2, 1.6, 1.6)
        box(bm_wall, -2.0, 2.0, 10.0, 17.0, -2.0, 2.0)
        box(bm_iron, -2.6, 2.6, 17.0, 17.6, -2.6, 2.6)
        add_octa_prism(bm_lamp, 0.0, 0.0, 17.6, 20.0, 1.5, 1.5, segs=8)
        add_octa_prism(bm_iron, 0.0, 0.0, 20.0, 21.4, 1.75, 1.75, segs=8)

    finish_bm_mesh(f"{name}_Granite", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh(f"{name}_Wall", bm_wall, mat_wall, root, uv_scale=1.0)
    finish_bm_mesh(f"{name}_Roof", bm_roof, mat_roof, root, uv_scale=1.0)
    finish_bm_mesh(f"{name}_Iron", bm_iron, mat_iron, root, uv_scale=1.0)
    finish_bm_mesh(f"{name}_Lamp", bm_lamp, mat_lamp, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def build_rhinecliff_station(out_path: Path):
    """1914 Mission Revival Amtrak Station at Rhinecliff (Lake Shore Limited stop, km 25.1 N of Poughkeepsie)."""
    reset_scene()
    root = make_group("Rhinecliff_Station")
    mat_stucco = make_pbr_material("RHN_Stucco", "#dfd2bc", roughness=0.84)
    mat_tile = make_pbr_material("RHN_Tile", "#9c4732", roughness=0.78)
    mat_stone = make_pbr_material("RHN_Stone", "#847e74", roughness=0.90)
    mat_glass = make_pbr_material("RHN_Glass", "#2d434f", roughness=0.22, metallic=0.22)
    mat_steel = make_pbr_material("RHN_Steel", "#3d464d", roughness=0.60, metallic=0.45)

    bm_stucco = bmesh.new()
    bm_tile = bmesh.new()
    bm_stone = bmesh.new()
    bm_glass = bmesh.new()
    bm_steel = bmesh.new()

    # Main 1914 Mission Revival headhouse (38 m along track x 13 m deep, centered at local x=0, z=0)
    # Stone plinth plunges to -6 m for riverfront slope grounding
    box(bm_stone, -7.0, 7.0, -6.0, 1.2, -19.5, 19.5)
    box(bm_stucco, -6.5, 6.5, 1.2, 7.8, -19.0, 19.0)
    # Central raised Mission Revival gable pavilion
    box(bm_stucco, -7.2, 7.2, 1.2, 10.2, -7.5, 7.5)
    add_gable(bm_tile, -8.2, 8.2, -8.2, 8.2, 10.2, 12.6, along_z=False)
    # Main red terracotta hipped roof wings
    add_hipped(bm_tile, -8.0, 8.0, -20.5, 20.5, 7.8, 10.4, 4.2, 4.5)
    # Track-facing (-X) arched loggia columns & windows
    for zc in (-15.0, -10.5, -4.5, 0.0, 4.5, 10.5, 15.0):
        box(bm_glass, -6.65, -6.45, 2.0, 5.8, zc - 1.4, zc + 1.4)
        box(bm_glass, 6.45, 6.65, 2.0, 5.8, zc - 1.4, zc + 1.4)
    # Trackside covered awning
    box(bm_tile, -9.8, -6.5, 4.4, 4.8, -18.5, 18.5)
    for zp in range(-17, 18, 5):
        box(bm_steel, -9.4, -9.1, 0.0, 4.4, zp - 0.15, zp + 0.15)
    # Elevated pedestrian overpass tower on north end toward platform (stays strictly east of track!)
    box(bm_stucco, -6.0, -1.5, 1.2, 10.5, -18.0, -13.0)
    add_hipped(bm_tile, -6.4, -1.1, -18.4, -12.6, 10.5, 12.0, 1.5, 1.5)

    finish_bm_mesh("RHN_Stucco", bm_stucco, mat_stucco, root, uv_scale=1.0)
    finish_bm_mesh("RHN_Tile", bm_tile, mat_tile, root, uv_scale=1.0)
    finish_bm_mesh("RHN_Stone", bm_stone, mat_stone, root, uv_scale=1.0)
    finish_bm_mesh("RHN_Glass", bm_glass, mat_glass, root, uv_scale=1.0)
    finish_bm_mesh("RHN_Steel", bm_steel, mat_steel, root, uv_scale=1.0)
    export_glb(str(out_path), merge_by_material=False)


def main():
    out_dir = Path(sys.argv[sys.argv.index("--") + 1])
    out_dir.mkdir(parents=True, exist_ok=True)
    build_walkway_over_the_hudson(out_dir / "walkway-over-the-hudson.raw.glb")
    build_rip_van_winkle_bridge(out_dir / "rip-van-winkle-bridge.raw.glb")
    build_lighthouse(out_dir / "hudson-athens-lighthouse.raw.glb", "HudsonAthensLight", "#8c3d30", "#3a4046", "hudson-athens")
    build_lighthouse(out_dir / "saugerties-lighthouse.raw.glb", "SaugertiesLight", "#964334", "#464b4f", "saugerties")
    build_lighthouse(out_dir / "rondout-lighthouse.raw.glb", "RondoutLight", "#c8a96c", "#8f402e", "rondout")
    build_lighthouse(out_dir / "esopus-meadows-lighthouse.raw.glb", "EsopusMeadowsLight", "#e8e6de", "#344e41", "esopus-meadows")
    build_rhinecliff_station(out_dir / "rhinecliff-station.raw.glb")


if __name__ == "__main__":
    main()
