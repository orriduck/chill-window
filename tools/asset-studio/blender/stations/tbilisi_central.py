"""
Chill Window 2.0 — Tbilisi Central (`tbilisi-central`, Station #25) Tier 1 Sculpted Hero Landmark.

Driven by `docs/landscape/stations/arch/tbilisi-central.arch.json`, grounded in real OSM footprints
(`relation/22855696` "თბილისი-ცენტრალი ტერმინალი" + `way/1591268826` 24 m lantern tower, Q1341835):
  1. Monumental Renovated Sadguris Moedani (Station Square) Main Terminal (`-X` side,
     `along in [-73.5, +134.5]`, `left in [-86.0, -35.8]` solid podium plunging to `-3.60 m` +
     cantilevered air-rights upper concourse stepping out to `-18.2 m` at `soffitY = 7.80 m` over
     Tracks 5 & 6): warm pale Bolnisi-limestone vertical colonnade piers, recessed dark-glass
     curtain-wall entry bays, crisp cornice & stepped atrium roof crown, Station Square glass entry
     canopy, and monumental circular Georgian Railway clock.
  2. Iconic Over-Track Elevated Concourse Sky-Bridge (`along in [-41.4, -2.6]`, `left in [-35.8, +33.4]`,
     `soffitY = 7.80 m >= 7.40 m`): panoramic glazed curtain walls framed by sculpted pale-limestone
     piers & raised skylight clerestory spine spanning cleanly over ALL 6 game tracks AND all 3 real
     eastern OSM sidings (`+17.5, +22.5, +29.4 m`) on platform-centered concrete/limestone piers.
  3. Dadiani St / Nadzaladevi North-East Colonnaded Pavilion & 24 m Glass-and-Limestone Crown Tower
     (`+X` side, `left in [+33.4, +61.0]`, crowned by OSM `way/1591268826` lantern `y = 16..24 m`
     directly visible above Platform 1 from Car 01/02's left window!).
  4. Multi-Bay Through-Station Platforms (`PLATFORM_TOP_Y = 0.960 m`, sloped ramps at BOTH ends,
     strictly NO buffer stop wall!), cantilevered brushed-steel & glass canopies matching OSM
     `relation/22855719/21/31/32`, crisp white tactile safety strips, underpass stair kiosks, glass
     waiting booths, dark-iron slatted benches, and bilingual Georgian Railway / საქართველოს რკინიგზა
     hanging signage & circular station clocks.

Strict Invariants:
  - Track-local coordinates: +X = flatLeft (NE / Dadiani St & Nadzaladevi hillside), +Y = up
    (y = 0 railhead, PLATFORM_TOP_Y = 0.960 m), +Z = forward (SSE, bearing 150.8° toward Navtlugi/Ganja).
  - Odd hub through-station (`platformSideInGame = +1`, `terminusEndZM = null`, NO buffer stop!):
      * Track 1 at x = 0.00 m (envelope [-1.62, +1.62], y in [0.05, 5.80]) 100% clear.
      * Track 2 at x = -4.20 m (envelope [-5.82, -2.58], y in [0.05, 5.80]) 100% clear.
      * Track 3 (parked neighbor train at x = -12.96 m) & Tracks 4..6 (-17.16, -25.72, -29.92 m) 100% clear.
      * Real OSM eastern sidings (+17.5, +22.5, +29.4 m) pass unobstructed beneath the 7.80 m sky-bridge.
  - Shared canonical PBR material names only (0 embedded textures, 12 draw calls <= 12 CI cap).
  - Reuses `station_common.py` directly (zero `station_tier2.py` edits or imports).
"""

import json
import os
import sys
import bmesh
from mathutils import Vector

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_common import (  # noqa: E402
    PLATFORM_TOP_Y,
    add_beam_between,
    add_glass_windbreak,
    add_mondaine_clock,
    add_platform_deck,
    add_quad_box,
    add_sbb_hanging_sign,
    add_slatted_bench,
    add_underpass_kiosk,
    export_glb,
    finish_bm_mesh,
    get_station_materials,
    make_group,
    make_socket,
    merge_bmeshes_with_colors,
    reset_scene,
)

ARCH_PATH = os.path.abspath(
    os.path.join(_BLENDER_DIR, '..', '..', '..', 'docs', 'landscape', 'stations', 'arch', 'tbilisi-central.arch.json')
)


def _hex_to_srgb_rgba(hex_str, fallback=(0.90, 0.86, 0.78, 1.0)):
    """Convert #RRGGBB into sRGB [0..1] RGBA for Blender ByteColor (converted once to linear on glTF export)."""
    s = str(hex_str or '').strip().lstrip('#')
    if len(s) != 6:
        return fallback
    return (
        int(s[0:2], 16) / 255.0,
        int(s[2:4], 16) / 255.0,
        int(s[4:6], 16) / 255.0,
        1.0,
    )


def _wire_vertex_color_bsdf(mat):
    """Wire ShaderNodeVertexColor ('Col') into Principled BSDF Base Color so Blender 5.3 exports COLOR_0."""
    if not mat.node_tree:
        return
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is not None:
        vc_node = nt.nodes.new('ShaderNodeVertexColor')
        vc_node.layer_name = 'Col'
        nt.links.new(vc_node.outputs['Color'], bsdf.inputs['Base Color'])


def _set_active_col_attr(obj):
    if obj is not None and len(obj.data.color_attributes) > 0:
        obj.data.color_attributes[0].name = 'Col'
        obj.data.color_attributes.active_color_index = 0
        obj.data.color_attributes.render_color_index = 0


def _add_face_oriented(bm, pts, ref_dir):
    """Create a tri/quad face in glTF space guaranteed to wind outward along ref_dir."""
    if len(pts) < 3:
        return None
    p0, p1, p2 = Vector(pts[0]), Vector(pts[1]), Vector(pts[2])
    n = (p1 - p0).cross(p2 - p0)
    if n.length_squared < 1e-10:
        return None
    ordered = list(pts) if n.dot(Vector(ref_dir)) >= 0.0 else list(reversed(pts))
    verts = [bm.verts.new(p) for p in ordered]
    try:
        return bm.faces.new(verts)
    except ValueError:
        return None


def _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, axis, wall_coord, out_sign, u0, u1, y0, y1, bay_pitch=8.0, spandrel_ys=()):
    """
    Build a recessed dark-glass curtain wall strictly proud (+0.14 m) of backing masonry,
    framed by projecting warm-limestone vertical colonnade piers and crisp dark-iron transoms.
    """
    span = u1 - u0
    if span < 2.0 or y1 <= y0 + 0.5:
        return
    n_bays = max(1, int(round(span / bay_pitch)))
    du = span / n_bays
    g_coord = wall_coord + out_sign * 0.14
    m_a, m_b = sorted((wall_coord + out_sign * 0.12, wall_coord + out_sign * 0.24))
    p_a, p_b = sorted((wall_coord - out_sign * 0.06, wall_coord + out_sign * 0.56))

    # Continuous glazed pane proud of backing wall (zero z-fighting, minimal tris!)
    if axis == 'x':
        _add_face_oriented(
            bm_win,
            ((g_coord, y0, u0), (g_coord, y0, u1), (g_coord, y1, u1), (g_coord, y1, u0)),
            (out_sign, 0.0, 0.0),
        )
        # Sculpted horizontal limestone spandrel bands + crisp dark-iron transom lines
        for sy in spandrel_ys:
            if y0 + 0.8 < sy < y1 - 0.8:
                sa, sb = sorted((wall_coord + out_sign * 0.04, wall_coord + out_sign * 0.34))
                add_quad_box(bm_trim, sa, sb, sy - 0.34, sy + 0.34, u0, u1)
                add_quad_box(bm_iron, m_a, m_b, sy + 0.34, sy + 0.48, u0, u1)
                add_quad_box(bm_iron, m_a, m_b, sy - 0.48, sy - 0.34, u0, u1)
        # Top & bottom dark-iron curtain-wall head/sill rails
        add_quad_box(bm_iron, m_a, m_b, y0, y0 + 0.16, u0, u1)
        add_quad_box(bm_iron, m_a, m_b, y1 - 0.16, y1, u0, u1)
        # Crisp dark-iron vertical sub-mullions + rhythmic pale-limestone colonnade piers
        for i in range(n_bays + 1):
            u = u0 + i * du
            add_quad_box(bm_trim, p_a, p_b, y0 - 0.25, y1 + 0.25, u - 0.44, u + 0.44)
            if i < n_bays:
                um = u + 0.5 * du
                add_quad_box(bm_iron, m_a, m_b, y0, y1, um - 0.08, um + 0.08)
    else:
        _add_face_oriented(
            bm_win,
            ((u0, y0, g_coord), (u1, y0, g_coord), (u1, y1, g_coord), (u0, y1, g_coord)),
            (0.0, 0.0, out_sign),
        )
        for sy in spandrel_ys:
            if y0 + 0.8 < sy < y1 - 0.8:
                sa, sb = sorted((wall_coord + out_sign * 0.04, wall_coord + out_sign * 0.34))
                add_quad_box(bm_trim, u0, u1, sy - 0.34, sy + 0.34, sa, sb)
                add_quad_box(bm_iron, u0, u1, sy + 0.34, sy + 0.48, m_a, m_b)
                add_quad_box(bm_iron, u0, u1, sy - 0.48, sy - 0.34, m_a, m_b)
        add_quad_box(bm_iron, u0, u1, y0, y0 + 0.16, m_a, m_b)
        add_quad_box(bm_iron, u0, u1, y1 - 0.16, y1, m_a, m_b)
        for i in range(n_bays + 1):
            u = u0 + i * du
            add_quad_box(bm_trim, u - 0.44, u + 0.44, y0 - 0.25, y1 + 0.25, p_a, p_b)
            if i < n_bays:
                um = u + 0.5 * du
                add_quad_box(bm_iron, um - 0.08, um + 0.08, y0, y1, m_a, m_b)


def build_main_terminal_sw(
    arch,
    bm_lime,
    bm_trim,
    bm_deep,
    bm_plinth,
    bm_conc,
    bm_pier,
    bm_steel,
    bm_iron,
    bm_glass,
    bm_win,
    bm_lamp,
    bm_clock,
    uv_clock,
):
    """
    Main Sadguris Moedani (Station Square) Tbilisi Central Terminal Complex (`-X` side):
      - Solid multi-storey warm pale-limestone & dark-glass commercial/rail hall (`left in [-86.0, -35.8]`,
        `along in [-73.5, +118.0]`) + stepped south wing (`along in [+118.0, +134.5]`, `left in [-68.2, -35.8]`),
        grounded on a deep Tbilisi basalt/granite plinth plunging cleanly to `y = -3.60 m`.
      - Open rail-level air-rights cantilever (`left in [-35.8, -18.2]`, `soffitY = 7.80 m`) matching exact
        OSM `relation/22855696` trackside line while keeping Tracks 5 (-25.72) & 6 (-29.92) 100% open!
      - Stepped central Station Square atrium pavilion (`eave = 21.6 m`, glazed roof crown `23.8 m`),
        monumental vertical limestone colonnade piers, recessed illuminated entry bays, cantilevered
        glass-and-steel Station Square entrance canopy, and circular Georgian Railway facade clock!
    """
    hh = arch['headhouse']
    sw = hh['mainTerminalSW']
    y_plinth = float(hh['plinthDepthM'])         # -3.60 m
    z0, z1 = float(sw['alongMin']), float(sw['alongMax'])
    x_outer = float(sw['solidLeftMin'])          # -86.0 m
    x_solid = float(sw['solidLeftMax'])          # -35.8 m
    x_cant = float(sw['cantileverLeftMax'])      # -18.2 m
    y_sof = float(sw['cantileverSoffitY'])       # 7.80 m
    y_deck = float(sw['concourseDeckTopY'])      # 8.90 m
    y_eave = float(sw['eaveM'])                  # 17.60 m
    y_para = float(sw['parapetTopM'])            # 18.80 m

    step_w = sw['southStepWing']
    z_main_end = float(step_w['alongMin'])       # +118.0 m
    x_step_outer = float(step_w['leftMin'])      # -68.2 m
    x_step_cant = float(step_w['leftMax'])       # -25.0 m

    # --- 1. Deep Basalt Plinth & Station Square Forecourt Promenade (plunging to -3.60 m!) ---
    add_quad_box(bm_plinth, x_outer - 0.35, x_solid + 0.20, y_plinth, 1.45, z0 - 0.35, z_main_end + 0.35)
    add_quad_box(bm_plinth, x_step_outer - 0.35, x_solid + 0.20, y_plinth, 1.45, z_main_end, z1 + 0.35)
    fa = sw['forecourtApron']
    add_quad_box(bm_plinth, float(fa['leftMin']), float(fa['leftMax']), y_plinth, -0.10, float(fa['alongMin']), float(fa['alongMax']))

    # --- 2. Primary Pale-Limestone Terminal Massing & Stepped Cornice / Parapet Crown ---
    add_quad_box(bm_lime, x_outer, x_solid, 1.45, y_eave, z0, z_main_end)
    add_quad_box(bm_trim, x_outer - 0.70, x_solid + 0.55, y_eave - 0.65, y_eave + 0.15, z0 - 0.65, z_main_end + 0.65)
    add_quad_box(bm_deep, x_outer - 0.25, x_solid + 0.25, y_eave + 0.15, y_para, z0 - 0.25, z_main_end + 0.25)
    # Recessed cool architectural roof membrane deck & dark-iron parapet coping rim
    add_quad_box(bm_pier, x_outer + 1.0, x_solid - 1.0, y_para - 0.05, y_para + 0.06, z0 + 1.0, z_main_end - 1.0)
    add_quad_box(bm_iron, x_outer - 0.32, x_outer + 0.20, y_para - 0.02, y_para + 0.20, z0 - 0.30, z_main_end + 0.30)

    # South step wing (`along in [118.0, 134.5]`)
    add_quad_box(bm_lime, x_step_outer, x_solid, 1.45, y_eave - 1.2, z_main_end, z1)
    add_quad_box(bm_trim, x_step_outer - 0.55, x_solid + 0.45, y_eave - 1.8, y_eave - 1.05, z_main_end, z1 + 0.55)
    add_quad_box(bm_deep, x_step_outer - 0.20, x_solid + 0.20, y_eave - 1.05, y_eave - 0.20, z_main_end, z1 + 0.20)
    add_quad_box(bm_pier, x_step_outer + 1.0, x_solid - 1.0, y_eave - 0.24, y_eave - 0.14, z_main_end + 0.5, z1 - 1.0)

    # --- 3. Raised Central Station Square Atrium Crown (`along in [-26, +62]`, rising to 23.8 m!) ---
    atr = sw['centralAtrium']
    az0, az1 = float(atr['alongMin']), float(atr['alongMax'])
    a_eave = float(atr['eaveM'])     # 21.60 m
    a_crown = float(atr['crownTopM'])  # 23.80 m
    add_quad_box(bm_lime, x_outer + 0.8, x_solid - 2.0, y_eave, a_eave, az0, az1)
    # Sculpted projecting upper cornice & roof crown bezel
    add_quad_box(bm_trim, x_outer - 0.85, x_solid - 1.2, a_eave - 0.75, a_eave + 0.22, az0 - 0.85, az1 + 0.85)
    add_quad_box(bm_deep, x_outer + 0.2, x_solid - 1.8, a_eave + 0.22, a_eave + 1.15, az0 - 0.20, az1 + 0.20)
    add_quad_box(bm_pier, x_outer + 1.5, x_solid - 3.0, a_eave + 1.10, a_eave + 1.22, az0 + 1.0, az1 - 1.0)
    add_quad_box(bm_steel, x_outer - 0.90, x_solid - 1.15, a_eave + 0.15, a_eave + 0.35, az0 - 0.90, az1 + 0.90)
    # Raised translucent skylight crown monitor over central atrium hall
    add_quad_box(bm_conc, x_outer + 9.0, x_solid - 9.0, a_eave + 0.4, a_crown - 0.4, az0 + 8.0, az1 - 8.0)
    _add_face_oriented(
        bm_glass,
        (
            (x_outer + 9.5, a_crown, az0 + 8.5),
            (x_solid - 9.5, a_crown, az0 + 8.5),
            (x_solid - 9.5, a_crown, az1 - 8.5),
            (x_outer + 9.5, a_crown, az1 - 8.5),
        ),
        (0.0, 1.0, 0.0),
    )

    # --- 4. Open Rail-Level Air-Rights Cantilever Over Tracks 5 & 6 (`left in [-35.8, -18.2]`, `soffitY = 7.80 m`) ---
    add_quad_box(bm_conc, x_solid, x_cant, y_sof, y_deck, z0, z_main_end)
    add_quad_box(bm_lime, x_solid, x_cant, y_deck, y_eave - 0.8, z0, z_main_end)
    add_quad_box(bm_trim, x_solid, x_cant + 0.55, y_eave - 1.45, y_eave - 0.65, z0 - 0.50, z_main_end + 0.50)
    add_quad_box(bm_pier, x_solid + 0.4, x_cant - 0.6, y_eave - 0.70, y_eave - 0.58, z0 + 0.8, z_main_end - 0.8)
    # South step air-rights cantilever (`left in [-35.8, -25.0]`, `along in [118.0, 134.5]`)
    add_quad_box(bm_conc, x_solid, x_step_cant, y_sof, y_deck, z_main_end, z1)
    add_quad_box(bm_lime, x_solid, x_step_cant, y_deck, y_eave - 1.2, z_main_end, z1)
    # Sculpted platform-centered V-piers supporting air-rights cantilever on Platform 6 (-33.80) & Platform 4/5 (-21.44)!
    for pz in (-68.0, -46.0, 4.0, 32.0, 60.0, 88.0, 112.0):
        for px in (-33.80, -21.44):
            add_quad_box(bm_pier, px - 0.36, px + 0.36, PLATFORM_TOP_Y, 3.80, pz - 0.40, pz + 0.40)
            add_beam_between(bm_pier, (px, 3.65, pz), (px, y_sof + 0.06, pz - 2.1), 0.32, 0.38)
            add_beam_between(bm_pier, (px, 3.65, pz), (px, y_sof + 0.06, pz + 2.1), 0.32, 0.38)
        # Warm linear soffit LED strips lighting Tracks 5/6 & Platform 6 underneath!
        if pz < 110.0:
            add_quad_box(bm_lamp, -34.0, -33.6, y_sof - 0.09, y_sof, pz + 4.0, pz + 20.0)

    # --- 5. Facade Articulation: Warm Limestone Colonnade Piers + Recessed Dark-Glass Curtain Walls! ---
    # a) Monumental Sadguris Moedani (Station Square, `-X`) Facade
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'x', x_outer, -1.0, z0 + 3.5, az0 - 2.0, 2.2, y_eave - 1.4, bay_pitch=8.0, spandrel_ys=(6.8, 12.0))
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'x', x_outer, -1.0, az0 + 2.0, az1 - 2.0, 1.8, a_eave - 1.4, bay_pitch=8.0, spandrel_ys=(7.2, 12.4, 17.2))
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'x', x_outer, -1.0, az1 + 2.0, z_main_end - 3.5, 2.2, y_eave - 1.4, bay_pitch=8.0, spandrel_ys=(6.8, 12.0))
    # Monumental Circular Georgian Railway Clock centered on Station Square Atrium Facade!
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, x_outer - 0.45, 19.60, 0.5 * (az0 + az1), radius=1.25, rod_top_y=19.60, facing='x')

    # b) Grand Station Square Glazed Entry Canopy (`left in [-93.0, -85.8]`, `along in [-24.0, +58.0]`)
    can = sw['stationSquareCanopy']
    cx0, cx1 = float(can['leftMin']), float(can['leftMax'])
    cz0, cz1 = float(can['alongMin']), float(can['alongMax'])
    cy0, cy1 = float(can['eaveY']), float(can['ridgeY'])
    add_beam_between(bm_steel, (cx0, cy0, cz0), (cx0, cy0, cz1), 0.22, 0.34)
    add_beam_between(bm_steel, (cx1, cy1, cz0), (cx1, cy1, cz1), 0.20, 0.28)
    _add_face_oriented(
        bm_glass,
        ((cx0, cy0 + 0.08, cz0), (cx1, cy1 + 0.08, cz0), (cx1, cy1 + 0.08, cz1), (cx0, cy0 + 0.08, cz1)),
        (0.0, 1.0, 0.0),
    )
    cz = cz0 + 2.0
    while cz <= cz1 - 1.5:
        # Brushed-steel canopy support columns plunging cleanly to -1.60 m into forecourt!
        add_quad_box(bm_steel, cx0 + 0.40, cx0 + 0.72, -1.60, cy0, cz - 0.16, cz + 0.16)
        add_beam_between(bm_steel, (cx0, cy0, cz), (cx1, cy1, cz), 0.18, 0.24)
        add_quad_box(bm_lamp, cx0 + 1.8, cx1 - 1.2, cy0 - 0.10, cy0, cz - 2.0, cz + 2.0)
        cz += 10.0

    # c) Trackside (`+X`, facing Platforms 4/5 & 6) Air-Rights Curtain Walls (outside bridge junction `[-41.4, -2.6]`)
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'x', x_cant, 1.0, z0 + 3.0, -43.0, y_deck + 0.4, y_eave - 1.6, bay_pitch=8.0, spandrel_ys=(12.8,))
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'x', x_cant, 1.0, -1.0, z_main_end - 3.0, y_deck + 0.4, y_eave - 1.6, bay_pitch=9.0, spandrel_ys=(12.8,))
    # Recessed illuminated ground-floor trackside arcade glazing along Platform 6 (`x = -35.8 m`)
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'x', x_solid, 1.0, z0 + 6.0, z_main_end - 6.0, 1.6, y_sof - 0.8, bay_pitch=10.0)

    # d) North (`-Z`, `z = -73.5 m`) & South (`+Z`, `z = +134.5 m`) End Curtain Walls
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'z', z0, -1.0, x_outer + 4.0, x_solid - 4.0, 2.4, y_eave - 1.6, bay_pitch=8.5, spandrel_ys=(7.4, 12.6))
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'z', z0, -1.0, x_solid + 1.5, x_cant - 1.5, y_deck + 0.4, y_eave - 1.6, bay_pitch=7.5)
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'z', z1, 1.0, x_step_outer + 3.5, x_solid - 3.5, 2.4, y_eave - 2.4, bay_pitch=8.0, spandrel_ys=(7.4, 12.2))


def build_over_track_bridge_and_dadiani_pavilion(
    arch,
    bm_lime,
    bm_trim,
    bm_deep,
    bm_plinth,
    bm_conc,
    bm_pier,
    bm_steel,
    bm_iron,
    bm_glass,
    bm_win,
    bm_lamp,
    bm_clock,
    uv_clock,
):
    """
    1. Monumental Over-Track Concourse Sky-Bridge (`along in [-41.4, -2.6]`, `left in [-35.8, +33.4]`,
       `soffitY = 7.80 m >= 7.40 m`): spans cleanly above ALL 6 game tracks AND all 3 real eastern OSM
       sidings (`+17.5, +22.5, +29.4 m`) with warm-lit dark-glass panoramic curtain walls, pale-limestone
       colonnade piers, raised translucent skylight spine, and platform-centered V-piers.
    2. Dadiani St / Nadzaladevi North-East Pavilion (`left in [+33.4, +61.0]`, plinth plunging to `-3.60 m`)
       crowned by OSM `way/1591268826`'s iconic 24 m Glass-and-Limestone Lantern Tower (`y = 16..24 m`)
       towering directly above Platform 1 outside Car 01/02's left window!
    """
    hh = arch['headhouse']
    br = hh['overTrackBridge']
    ne = hh['dadianiPavilionNE']
    y_plinth = float(hh['plinthDepthM'])

    z0, z1 = float(br['alongMin']), float(br['alongMax'])
    bx0, bx1 = float(br['leftMin']), float(br['leftMax'])
    y_sof = float(br['soffitClearanceY'])   # 7.80 m
    y_deck = float(br['deckTopY'])          # 8.90 m
    y_cw = float(br['curtainWallTopY'])     # 16.40 m
    y_eave = float(br['eaveY'])             # 17.60 m
    y_ridge = float(br['skylightRidgeY'])   # 19.60 m

    # --- 1. Over-Track Concourse Bridge Structural Deck, Soffit Luminaires & Upper Roof ---
    add_quad_box(bm_conc, bx0, bx1, y_sof, y_deck, z0, z1)
    # Recessed acoustic soffit ribs & warm linear LED strips (`y = 7.72 m >= 7.40 m!`)
    for lz in (-34.0, -22.0, -10.0):
        add_quad_box(bm_lamp, bx0 + 2.0, bx1 - 1.5, y_sof - 0.08, y_sof, lz - 0.16, lz + 0.16)
    for rx in (-28.0, -15.0, -2.0, 10.5, 24.0):
        add_quad_box(bm_iron, rx - 0.10, rx + 0.10, y_sof - 0.12, y_sof, z0 + 0.4, z1 - 0.4)

    # Solid upper roof slab & stepped pale-limestone cornice flanking the central skylight spine
    add_quad_box(bm_lime, bx0, bx1, y_cw, y_eave, z0, z1)
    add_quad_box(bm_trim, bx0, bx1, y_eave - 0.55, y_eave + 0.18, z0 - 0.60, z1 + 0.60)
    add_quad_box(bm_deep, bx0, bx1, y_eave + 0.18, y_eave + 0.90, z0 - 0.20, z1 + 0.20)

    # Raised central pitched translucent skylight clerestory spine (`z in [-28.0, -16.0]`) spanning the entire track corridor!
    sz0, sz1, szc = -28.0, -16.0, -22.0
    for z_edge, n_dir in ((sz0, (0.0, 0.92, -0.38)), (sz1, (0.0, 0.92, 0.38))):
        _add_face_oriented(
            bm_glass,
            ((bx0 + 1.0, y_eave + 0.30, z_edge), (bx1 - 1.0, y_eave + 0.30, z_edge), (bx1 - 1.0, y_ridge, szc), (bx0 + 1.0, y_ridge, szc)),
            n_dir,
        )
    add_beam_between(bm_steel, (bx0 + 1.0, y_ridge, szc), (bx1 - 1.0, y_ridge, szc), 0.22, 0.26)
    rx = bx0 + 4.0
    while rx <= bx1 - 2.0:
        add_beam_between(bm_steel, (rx, y_eave + 0.30, sz0), (rx, y_ridge, szc), 0.18, 0.22)
        add_beam_between(bm_steel, (rx, y_ridge, szc), (rx, y_eave + 0.30, sz1), 0.18, 0.22)
        rx += 9.5

    # Panoramic `-Z` and `+Z` Concourse Bridge Curtain Walls with Pale-Limestone Colonnade Piers!
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'z', z0, -1.0, bx0 + 1.0, bx1 - 1.0, y_deck + 0.15, y_cw - 0.15, bay_pitch=8.6, spandrel_ys=(12.65,))
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'z', z1, 1.0, bx0 + 1.0, bx1 - 1.0, y_deck + 0.15, y_cw - 0.15, bay_pitch=8.6, spandrel_ys=(12.65,))

    # Sculpted Platform-Centered V-Piers at Outer Bridge Edges (`z = -38.8` & `z = -5.2`) -> wide-open central sightline!
    platform_xs = {-33.80, -21.44, -8.58, 6.40}
    for px in br['pierLeftXs']:
        px = float(px)
        base_y = PLATFORM_TOP_Y if px in platform_xs else -1.80
        for pz in (-38.8, -5.2):
            add_quad_box(bm_pier, px - 0.36, px + 0.36, base_y, 3.80, pz - 0.40, pz + 0.40)
            add_beam_between(bm_pier, (px, 3.65, pz), (px, y_sof + 0.06, pz - 2.1), 0.32, 0.38)
            add_beam_between(bm_pier, (px, 3.65, pz), (px, y_sof + 0.06, pz + 2.1), 0.32, 0.38)

    # --- 2. Dadiani St / Nadzaladevi North-East Colonnaded Pavilion (`left in [+33.4, +61.0]`) ---
    nx0, nx1 = float(ne['leftMin']), float(ne['leftMax'])
    nz0, nz1 = float(ne['alongMin']), float(ne['alongMax'])
    n_eave = float(ne['eaveM'])
    n_para = float(ne['parapetTopM'])

    add_quad_box(bm_plinth, nx0 - 0.25, nx1 + 0.35, y_plinth, 1.45, nz0 - 0.35, nz1 + 0.35)
    add_quad_box(bm_lime, nx0, nx1, 1.45, n_eave, nz0, nz1)
    add_quad_box(bm_trim, nx0 - 0.45, nx1 + 0.65, n_eave - 0.65, n_eave + 0.18, nz0 - 0.60, nz1 + 0.60)
    add_quad_box(bm_deep, nx0 - 0.20, nx1 + 0.25, n_eave + 0.18, n_para, nz0 - 0.25, nz1 + 0.25)

    # Dadiani St Forecourt Stone Terrace (`+X`, plunging to -3.60 m!)
    nfa = ne['forecourtApron']
    add_quad_box(bm_plinth, float(nfa['leftMin']), float(nfa['leftMax']), y_plinth, -0.10, float(nfa['alongMin']), float(nfa['alongMax']))

    # Dadiani St Pavilion Facades (`+X` city side, `-X` trackside ground-floor colonnade facing Car 01/02, `-Z` & `+Z` sides!)
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'x', nx1, 1.0, nz0 + 2.8, nz1 - 2.8, 2.0, n_eave - 1.4, bay_pitch=6.6, spandrel_ys=(7.0, 12.2))
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'x', nx0, -1.0, nz0 + 2.8, nz1 - 2.8, 1.6, y_sof - 0.6, bay_pitch=6.6)
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'z', nz0, -1.0, nx0 + 2.5, nx1 - 2.5, 2.2, n_eave - 1.4, bay_pitch=7.5, spandrel_ys=(7.0, 12.2))
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'z', nz1, 1.0, nx0 + 2.5, nx1 - 2.5, 2.2, n_eave - 1.4, bay_pitch=7.5, spandrel_ys=(7.0, 12.2))
    # Monumental Georgian Railway Clock on Dadiani St Pavilion (`+X` face)
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, nx1 + 0.45, 19.60, 0.5 * (nz0 + nz1), radius=1.15, rod_top_y=19.60, facing='x')

    # --- 3. Iconic 24 m Glass-and-Limestone Crown Lantern Tower (`way/1591268826`, `y = 16.0..24.0 m`) ---
    tw = ne['crownTower']
    tx0, tx1 = float(tw['leftMin']), float(tw['leftMax'])
    tz0, tz1 = float(tw['alongMin']), float(tw['alongMax'])
    ty0, ty1 = float(tw['minH']), float(tw['topH'])  # 16.0 .. 24.0 m
    add_quad_box(bm_lime, tx0, tx1, ty0, ty1 - 0.85, tz0, tz1)
    add_quad_box(bm_trim, tx0 - 0.70, tx1 + 0.70, ty1 - 1.05, ty1 - 0.35, tz0 - 0.70, tz1 + 0.70)
    add_quad_box(bm_deep, tx0 - 0.30, tx1 + 0.30, ty1 - 0.35, ty1 + 0.35, tz0 - 0.30, tz1 + 0.30)
    # 360-degree glazed crown curtain-wall lantern (glows warmly above Tbilisi Central at dusk & night!)
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'x', tx0, -1.0, tz0 + 1.8, tz1 - 1.8, ty0 + 1.5, ty1 - 1.2, bay_pitch=5.6)
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'x', tx1, 1.0, tz0 + 1.8, tz1 - 1.8, ty0 + 1.5, ty1 - 1.2, bay_pitch=5.6)
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'z', tz0, -1.0, tx0 + 1.8, tx1 - 1.8, ty0 + 1.5, ty1 - 1.2, bay_pitch=6.5)
    _add_curtain_wall_strip(bm_win, bm_iron, bm_trim, 'z', tz1, 1.0, tx0 + 1.8, tx1 - 1.8, ty0 + 1.5, ty1 - 1.2, bay_pitch=6.5)
    # Translucent glass skylight crown capping the 24 m lantern
    _add_face_oriented(
        bm_glass,
        ((tx0 + 2.5, ty1 + 0.42, tz0 + 2.5), (tx1 - 2.5, ty1 + 0.42, tz0 + 2.5), (tx1 - 2.5, ty1 + 0.42, tz1 - 2.5), (tx0 + 2.5, ty1 + 0.42, tz1 - 2.5)),
        (0.0, 1.0, 0.0),
    )


def add_through_platform_deck(bm_asphalt, bm_coping, bm_tactile, x0, x1, z0, z1, coping_edges=('neg', 'pos')):
    """Through-station poured concrete/asphalt platform deck at exact PLATFORM_TOP_Y = 0.960 m with ramps at BOTH ends."""
    add_platform_deck(bm_asphalt, bm_coping, bm_tactile, x0, x1, z0, z1, coping_edges=coping_edges, ramp_z0=True)
    # Matching +Z through-station ramp (NO buffer stop wall!)
    rl = 5.4
    top_y = PLATFORM_TOP_Y
    v0 = bm_asphalt.verts.new((x0, top_y, z1))
    v1 = bm_asphalt.verts.new((x1, top_y, z1))
    v2 = bm_asphalt.verts.new((x1, 0.05, z1 + rl))
    v3 = bm_asphalt.verts.new((x0, 0.05, z1 + rl))
    bm_asphalt.faces.new((v0, v3, v2, v1))
    add_quad_box(bm_coping, x0, x1, -0.65, 0.08, z1, z1 + rl)


def add_caucasus_canopy_run(bm_steel, bm_conc, bm_glass, bm_lamp, x_col, x0, x1, z0, z1, pitch=12.0, skip_post_zs=()):
    """
    Crisp sculpted Georgian Railway cantilevered steel-and-glass platform canopy bays flanking both
    sides of Tbilisi Central's over-track concourse bridge. Omits Y-columns over kiosks/booths.
    """
    if z1 - z0 < 6.0:
        return
    y_base = PLATFORM_TOP_Y
    y_eave = PLATFORM_TOP_Y + 4.30  # 5.26 m
    y_ridge = PLATFORM_TOP_Y + 4.90  # 5.86 m
    xc = 0.5 * (x0 + x1)

    z = z0 + 4.0
    while z <= z1 - 2.0:
        skip_post = any(abs(z - sz) < 6.4 for sz in skip_post_zs)
        if not skip_post:
            # Sculpted brushed-steel Y-column grounded cleanly at exact PLATFORM_TOP_Y = 0.960 m
            add_quad_box(bm_steel, x_col - 0.13, x_col + 0.13, y_base, y_eave - 0.95, z - 0.14, z + 0.14)
            add_beam_between(bm_steel, (x_col, y_eave - 1.05, z), (x0 + 0.35, y_eave + 0.06, z), 0.14, 0.16)
            add_beam_between(bm_steel, (x_col, y_eave - 1.05, z), (x1 - 0.35, y_eave + 0.06, z), 0.14, 0.16)
        # Cantilevered twin-wing steel rafters + central warm linear luminaire
        add_beam_between(bm_steel, (x0, y_eave, z), (xc, y_ridge, z), 0.12, 0.15)
        add_beam_between(bm_steel, (xc, y_ridge, z), (x1, y_eave, z), 0.12, 0.15)
        add_quad_box(bm_lamp, xc - 0.09, xc + 0.09, y_ridge - 0.24, y_ridge - 0.14, z - 2.8, z + 2.8)
        z += pitch

    # Clean light architectural fascia eaves & central brushed-steel spine beam
    add_beam_between(bm_conc, (x0, y_eave, z0), (x0, y_eave, z1), 0.14, 0.22)
    add_beam_between(bm_conc, (x1, y_eave, z0), (x1, y_eave, z1), 0.14, 0.22)
    add_beam_between(bm_steel, (xc, y_ridge, z0), (xc, y_ridge, z1), 0.16, 0.20)

    # Translucent gently-pitched glass canopy wings
    for sx in (x0, x1):
        _add_face_oriented(
            bm_glass,
            ((xc, y_ridge + 0.08, z0), (sx, y_eave + 0.08, z0), (sx, y_eave + 0.08, z1), (xc, y_ridge + 0.08, z1)),
            (0.0, 1.0, 0.0),
        )


def build_platforms_and_canopies(arch, bm_asphalt, bm_coping, bm_tactile, bm_steel, bm_conc, bm_glass, bm_lamp):
    """Build all 4 through-station platforms and sleek cantilevered steel-and-glass canopies."""
    skip_map = {
        'Platform 1 (Player Window-Side / Dadiani Side)': (-88.0, -132.0, -176.0, -220.0, 20.0, 46.0),
        'Platform 2 / 3 (Central Through-Island)': (-88.0, -132.0, 20.0, 46.0),
        'Platform 4 / 5 (Terminal-Side Island)': (-88.0,),
    }
    for p in arch['platforms']:
        x0, x1 = float(p['leftMin']), float(p['leftMax'])
        z0, z1 = float(p['alongMin']), float(p['alongMax'])
        add_through_platform_deck(
            bm_asphalt,
            bm_coping,
            bm_tactile,
            x0,
            x1,
            z0,
            z1,
            coping_edges=tuple(p.get('copingEdges', ('neg', 'pos'))),
        )
        xc = 0.5 * (x0 + x1)
        skips = skip_map.get(p['name'], ())
        for c_run in p.get('canopyRuns', []):
            cz0, cz1 = float(c_run[0]), float(c_run[1])
            add_caucasus_canopy_run(
                bm_steel,
                bm_conc,
                bm_glass,
                bm_lamp,
                xc,
                x0 + 0.38,
                x1 - 0.38,
                cz0,
                cz1,
                pitch=12.0,
                skip_post_zs=skips,
            )


def build_furniture_and_signage(arch, bm_furn_iron, bm_glass, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock, bm_iron):
    """
    Underpass stair kiosks, glazed waiting booths, dark-iron slatted benches, and bilingual
    Georgian Railway / საქართველოს რკინიგზა hanging signs & circular clocks.
    ALL resting furniture inside `bm_furn_iron` has exact minY == PLATFORM_TOP_Y = 0.960 m!
    """
    circ = arch.get('circulation', {})

    # 1. Underpass Stair / Escalator Glass Kiosks (exact minY == 0.960 m)
    for k in circ.get('underpassKiosks', []):
        add_underpass_kiosk(
            bm_furn_iron,
            bm_glass,
            bm_lamp,
            float(k['leftM']),
            float(k['alongM']),
            width_x=float(k.get('widthX', 2.3)),
            length_z=float(k.get('lengthZ', 9.8)),
        )

    # 2. Glazed Platform Waiting Booths / Windbreaks (exact minY == 0.960 m)
    for wb in circ.get('waitingBooths', []):
        add_glass_windbreak(
            bm_furn_iron,
            bm_glass,
            float(wb['leftM']),
            float(wb['alongM']),
            length_z=float(wb.get('lengthZ', 5.6)),
            width_x=float(wb.get('widthX', 1.48)),
        )

    # 3. Dark-Iron Slatted Platform Benches (strictly clear of kiosks, booths, V-piers & canopy posts!)
    for bz in (-282.0, -258.0, -244.0, -198.0, -154.0, -110.0, -64.0, -24.0, -12.0, 6.0, 66.0):
        add_slatted_bench(bm_furn_iron, 5.45, bz, yaw_deg=0.0)
    for bz in (-282.0, -258.0, -244.0, -198.0, -154.0, -110.0, -64.0, -24.0, -12.0, 6.0, 66.0):
        add_slatted_bench(bm_furn_iron, -8.58, bz, yaw_deg=0.0)
    for bz in (-200.0, -132.0, -56.0, 12.0, 56.0):
        add_slatted_bench(bm_furn_iron, -21.44, bz, yaw_deg=0.0)

    # 4. Bilingual Georgian Railway / საქართველოს რკინიგზა Hanging Platform Signs
    #    Rods strictly clamped to exact local soffit (`7.76 m` under over-track bridge, `5.82 m` under canopies)!
    bridge_soffit = float(arch['headhouse']['overTrackBridge']['soffitClearanceY']) - 0.04  # 7.76 m
    canopy_soffit = PLATFORM_TOP_Y + 4.86  # 5.82 m

    #    a) Window-facing (`facing='x'`) signs on Platform 1 (+X):
    #       - Reversed Car 02 window zone (NW open canopy, posts at -288,-276,-264,-252,-240 -> mid-bays -282,-270,-258,-246!)
    for sz in (-282.0, -270.0, -258.0, -246.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, 5.30, 2.34, sz, width=2.35, height=0.56, rod_top_y=canopy_soffit, facing='x')
    #       - Central over-track concourse bridge zone & SE open canopy mid-bay (`z = +8.0`)
    for sz in (-28.0, -18.5, -8.5):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, 5.30, 2.26, sz, width=2.35, height=0.56, rod_top_y=bridge_soffit, facing='x')
    add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, 5.30, 2.26, 8.0, width=2.35, height=0.56, rod_top_y=canopy_soffit, facing='x')

    #    b) Matching window-facing signs on Island Platform 2/3 (`-8.58 m`)
    for sz in (-270.0, -258.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, -8.58, 2.34, sz, width=2.30, height=0.56, rod_top_y=canopy_soffit, facing='x')
    for sz in (-22.0, -10.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, -8.58, 2.26, sz, width=2.30, height=0.56, rod_top_y=bridge_soffit, facing='x')

    #    c) Cross-platform (`facing='z'`) signs — strictly mid-bay & disjoint from window-facing signs!
    for sz in (-34.0, -14.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, 4.95, 3.85, sz, width=2.50, height=0.60, rod_top_y=bridge_soffit, facing='z')
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, -8.58, 3.85, sz, width=2.45, height=0.60, rod_top_y=bridge_soffit, facing='z')
    #    Open-canopy mid-bays: NW posts at -288..-48 -> mid-bays -234, -150, -54; SE posts at +2..+86 -> mid-bay +32!
    for sz in (-234.0, -150.0, -54.0, 32.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, 4.95, 3.82, sz, width=2.40, height=0.58, rod_top_y=canopy_soffit, facing='z')
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, -8.58, 3.82, sz, width=2.35, height=0.58, rod_top_y=canopy_soffit, facing='z')

    # 5. Double-Sided Circular Georgian Railway Station Clocks (strictly clamped to local soffit!)
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, 5.35, 2.40, -267.0, radius=0.36, rod_top_y=canopy_soffit, facing='x')
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, 5.35, 2.40, -13.5, radius=0.36, rod_top_y=bridge_soffit, facing='x')
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, 4.95, 3.82, -66.0, radius=0.44, rod_top_y=canopy_soffit, facing='z')
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, 4.95, 3.82, 56.0, radius=0.44, rod_top_y=canopy_soffit, facing='z')
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, -8.58, 3.85, -18.0, radius=0.44, rod_top_y=bridge_soffit, facing='z')


def create_sockets(root, arch):
    """Named socket_* Empties as the single coordinate source of truth for runtime wiring & CI."""
    sock_grp = make_group('station_sockets', (0.0, 0.0, 0.0), parent=root)

    # Bilingual Georgian Railway signage sockets
    make_socket('socket_sign_0', (5.30, 2.34, -270.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'gr_bilingual_sign'})
    make_socket('socket_sign_1', (5.30, 2.26, -8.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'gr_bilingual_sign'})
    make_socket('socket_sign_2', (-8.58, 3.85, -14.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'gr_bilingual_sign'})

    # Clock sockets
    make_socket('socket_clock_0', (5.35, 2.40, -267.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'gr_clock'})
    make_socket('socket_clock_1', (-8.58, 3.85, -18.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'gr_clock'})

    # Permanent 2-PointLight canopy pool sockets (strictly <= 2: 1 in reversed Car 02 window zone, 1 under bridge!)
    make_socket('socket_canopy_light_0', (4.95, 5.10, -264.0), parent=sock_grp, extras={'kind': 'canopy_light'})
    make_socket('socket_canopy_light_1', (4.95, 5.20, -12.0), parent=sock_grp, extras={'kind': 'canopy_light'})

    # Permanent 4-instance animated traveler pool sockets (exact PLATFORM_TOP_Y = 0.960 m!)
    # 2 directly visible outside reversed Car 02's left (+X) window on Platform 1 + 2 under the central concourse bridge
    make_socket('socket_traveler_0', (3.75, PLATFORM_TOP_Y, -268.0), rot_y=-1.48, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_1', (4.20, PLATFORM_TOP_Y, -256.5), rot_y=-1.60, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_2', (3.85, PLATFORM_TOP_Y, -16.5), rot_y=-1.42, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_3', (-7.45, PLATFORM_TOP_Y, -10.0), rot_y=1.48, parent=sock_grp, extras={'kind': 'traveler'})

    # Overall hero bounds corners
    hb = arch['heroBoundsLocal']
    make_socket('socket_ground_footprint_0', (hb['leftMinM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_1', (hb['leftMaxM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_2', (hb['leftMaxM'], 0.0, hb['alongMaxM']), parent=sock_grp)
    make_socket('socket_ground_footprint_3', (hb['leftMinM'], 0.0, hb['alongMaxM']), parent=sock_grp)

    # Precise multi-box OSM exclusion sockets (replaces bare OSM station box & 4 canopies; preserves neighboring city!)
    for bi, box in enumerate(arch.get('excludeBoxes', [])):
        tag = str(box.get('name', f'box{bi}')).replace('-', '_')
        l0, l1 = float(box['leftMin']), float(box['leftMax'])
        a0, a1 = float(box['alongMin']), float(box['alongMax'])
        make_socket(f'socket_exclude_{tag}_0', (l0, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_1', (l1, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_2', (l1, 0.0, a1), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_3', (l0, 0.0, a1), parent=sock_grp)


def build_tbilisi_central(out_path):
    with open(ARCH_PATH, 'r', encoding='utf-8') as f:
        arch = json.load(f)

    reset_scene()
    mats = get_station_materials()
    root = make_group('TbilisiCentral_Tier1_HeroRoot')
    grp_struct = make_group('hero_structure', parent=root)
    grp_detail = make_group('hero_detail', parent=root)

    # Pre-bucketed bmeshes -> 12 draw calls total (<= 12 CI cap, 0 embedded textures!)
    # Group A (sandstone_warm, vertex-colored): warm pale Caucasus Bolnisi limestone, trim, parapet & basalt plinth
    bm_lime = bmesh.new()
    bm_trim = bmesh.new()
    bm_deep = bmesh.new()
    bm_plinth = bmesh.new()

    # Group B (concrete_arch, vertex-colored): concourse deck slabs, sculpted platform piers & platform coping
    bm_conc = bmesh.new()
    bm_pier = bmesh.new()
    bm_coping = bmesh.new()

    # Shared structural & transparent meshes
    bm_asphalt = bmesh.new()
    bm_steel = bmesh.new()
    bm_iron = bmesh.new()
    bm_glass = bmesh.new()
    bm_win = bmesh.new()
    bm_lamp = bmesh.new()
    bm_tactile = bmesh.new()

    # Detail furniture & live CanvasTexture meshes (furniture strictly minY == 0.960 m!)
    bm_furn_iron = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.verify()

    build_main_terminal_sw(
        arch,
        bm_lime,
        bm_trim,
        bm_deep,
        bm_plinth,
        bm_conc,
        bm_pier,
        bm_steel,
        bm_iron,
        bm_glass,
        bm_win,
        bm_lamp,
        bm_clock,
        uv_clock,
    )
    build_over_track_bridge_and_dadiani_pavilion(
        arch,
        bm_lime,
        bm_trim,
        bm_deep,
        bm_plinth,
        bm_conc,
        bm_pier,
        bm_steel,
        bm_iron,
        bm_glass,
        bm_win,
        bm_lamp,
        bm_clock,
        uv_clock,
    )
    build_platforms_and_canopies(
        arch,
        bm_asphalt,
        bm_coping,
        bm_tactile,
        bm_steel,
        bm_conc,
        bm_glass,
        bm_lamp,
    )
    build_furniture_and_signage(
        arch,
        bm_furn_iron,
        bm_glass,
        bm_lamp,
        bm_sign,
        uv_sign,
        bm_clock,
        uv_clock,
        bm_iron,
    )

    # Wire ShaderNodeVertexColor into BOTH vertex-colored materials so Blender 5.3 exports exact COLOR_0!
    stone_mat = mats['sandstone_warm']
    conc_mat = mats['concrete_arch']
    _wire_vertex_color_bsdf(stone_mat)
    _wire_vertex_color_bsdf(conc_mat)

    pal = arch['headhouse']['palette']
    # Group A (concrete_arch -> crisp neutral mineral tint): luminous pale Bolnisi-limestone facades,
    # vertical colonnade piers, concourse deck slabs, sculpted piers & cool architectural roof/coping!
    bm_conc_merged = merge_bmeshes_with_colors([
        (bm_lime, _hex_to_srgb_rgba(pal['limestonePrimaryHex'], (0.97, 0.95, 0.89, 1.0))),
        (bm_trim, _hex_to_srgb_rgba(pal['limestoneTrimHex'], (0.90, 0.85, 0.78, 1.0))),
        (bm_conc, _hex_to_srgb_rgba(pal['concreteLightHex'], (0.93, 0.93, 0.91, 1.0))),
        (bm_pier, _hex_to_srgb_rgba(pal['concretePierHex'], (0.78, 0.80, 0.82, 1.0))),
        (bm_coping, _hex_to_srgb_rgba(pal['concreteCopingHex'], (0.55, 0.57, 0.60, 1.0))),
    ])
    # Group B (sandstone_warm): warm Caucasus tuff parapet bands & deep Tbilisi basalt plinths/aprons (-3.6 m!)
    bm_stone_merged = merge_bmeshes_with_colors([
        (bm_deep, _hex_to_srgb_rgba(pal['limestoneDeepHex'], (0.80, 0.74, 0.65, 1.0))),
        (bm_plinth, _hex_to_srgb_rgba(pal['basaltPlinthHex'], (0.44, 0.42, 0.39, 1.0))),
    ])

    # Finalize structural meshes (9 draw calls)
    stone_obj = finish_bm_mesh('headhouse_basalt_plinth_and_parapet', bm_stone_merged, stone_mat, grp_struct, uv_scale=0.35)
    _set_active_col_attr(stone_obj)
    conc_obj = finish_bm_mesh('headhouse_limestone_colonnade_and_concourse', bm_conc_merged, conc_mat, grp_struct, uv_scale=0.35)
    _set_active_col_attr(conc_obj)

    finish_bm_mesh('platforms_asphalt', bm_asphalt, mats['asphalt_platform'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('canopies_and_ribs_steel', bm_steel, mats['steel_brushed'], grp_struct, uv_scale=0.45)
    finish_bm_mesh('curtainwall_mullions_and_rods_iron', bm_iron, mats['iron_dark'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('skylights_and_canopies_glass', bm_glass, mats['glass_canopy'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('terminal_curtainwall_windows_glow', bm_win, mats['window_glow'], grp_struct, uv_scale=0.40)
    finish_bm_mesh('concourse_and_canopy_luminaires', bm_lamp, mats['lamp_glow'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('platforms_safety_tactile', bm_tactile, mats['safety_tactile'], grp_struct, uv_scale=0.50)

    # Finalize detail furniture & live CanvasTexture meshes (3 draw calls -> 12 draw calls total!)
    finish_bm_mesh('furniture_benches_kiosks', bm_furn_iron, mats['iron_dark'], grp_detail, uv_scale=0.60)
    finish_bm_mesh('gr_tbilisi_station_signs', bm_sign, mats['sign_board'], grp_detail, uv_mode='keep')
    finish_bm_mesh('gr_tbilisi_station_clocks', bm_clock, mats['clock_face'], grp_detail, uv_mode='keep')

    create_sockets(root, arch)
    export_glb(out_path, merge_by_material=False)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.abspath(
        os.path.join(_BLENDER_DIR, '..', '..', '..', 'public', 'stations', 'tbilisi-central.hero.glb')
    )
    build_tbilisi_central(out)
