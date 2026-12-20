"""
Chill Window 2.0 — Ankara YHT / Ankara Tren Garı (ATG) (`ankara-yht`) Tier 1 Sculpted Hero Landmark.

Driven by `docs/landscape/stations/arch/ankara-yht.arch.json`, combining:
  1. Modern Ankara Tren Garı (ATG, 2016, OSM `way/1079040723`, Q31189493): sweeping curved
     white-steel & glass aerodynamic air-rights terminal straddling YHT Platforms 4B–6C with
     open rail-level portals (`soffitY = 8.20 m >= 7.40 m`), diagonal white-steel diagrid
     exoskeleton, translucent skylight ribbons, and curved Celal Bayar Bulvarı podium.
  2. Iconic ATG Spanning Air-Rights Concourse Sky-Bridge (`along in [-28, +28]`, `left in [-54, +9]`):
     wide glass curtain-wall & diagonal white-steel X-truss frame hovering cleanly above all
     through-platforms (`soffitY = 7.80 m >= 7.40 m` above railhead so pantographs & catenary pass
     effortlessly underneath), crowned by a sweeping curved skylight roof shell.
  3. Flanking Historic 1937 Early Republican Art Deco Ankara Garı North Wing (`way/1079039328`,
     Şekip Akalın, Q800389): warm Ankara cream-travertine stone headhouse, symmetrical colonnaded
     Demokrasi Meydanı portico, rhythmic vertical stone piers, glazed Art Deco atrium windows, and
     monumental facade clock directly outside Car 01/02's left (+X) window.
  4. Through-Station YHT Platforms & Sleek Cantilevered Steel-and-Glass Canopies (`PLATFORM_TOP_Y = 0.96 m`),
     white tactile coping strips, escalator/underpass glass kiosks, windbreaks, slatted benches,
     and TCDD YHT hanging signage & clocks (`ANKARA YHT / TCDD YHT · TÜRKİYE`).

Strict Invariants:
  - Track-local coordinates: +X = flatLeft (NNE / Historic 1937 Ankara Garı & Demokrasi Meydanı),
    +Y = up (y = 0 railhead, PLATFORM_TOP_Y = 0.960 m), +Z = forward (ESE, bearing 125.2° toward Sivas).
  - Even hub through-station (`platformSideInGame = -1`, `terminusEndZM = null`, strictly NO buffer stop!):
      * Track 1 at x = 0.00 m (envelope [-1.62, +1.62], y in [0.05, 5.80]) 100% clear.
      * Track 2 at x = -8.76 m (envelope [-10.38, -7.14], y in [0.05, 5.80]) 100% clear.
      * Player island Platform 2 (`[-7.08, -1.68]`) terminates cleanly at `along in [-286, +48]`
        (ramps inside `[-291.4, +53.4]`, strictly clear of Track 2's S-curve past -295 m and +55 m).
      * Track 3 (parked neighbor train at x = -12.96 m) & Tracks 4/5 (-21.72, -25.92 m) 100% clear.
  - Shared canonical PBR material names only (0 embedded textures, 12 draw calls <= 12 cap).
  - Reuses `station_common.py` directly (zero `station_tier2.py` edits or imports).
"""

import json
import math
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
    os.path.join(_BLENDER_DIR, '..', '..', '..', 'docs', 'landscape', 'stations', 'arch', 'ankara-yht.arch.json')
)


def _hex_to_srgb_rgba(hex_str, fallback=(0.88, 0.88, 0.88, 1.0)):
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


def _atg_south_left(z, atg):
    """Smooth convex bow of ATG's south Celal Bayar Bulvarı facade matching OSM way/1079040723."""
    zc = float(atg['alongCenterM'])
    hz = 0.5 * (float(atg['alongMaxM']) - float(atg['alongMinM']))
    u = max(-1.0, min(1.0, (z - zc) / max(1e-3, hz)))
    l_mid = float(atg['southBowCenterLeftM'])
    l_end = float(atg['southBowEndLeftM'])
    return l_mid + (l_end - l_mid) * (u * u)


def _atg_roof_y(x, z, atg):
    """Aerodynamic sweeping curved ATG roof height y(x, z) rising smoothly toward the central crest."""
    zc = float(atg['alongCenterM'])
    hz = 0.5 * (float(atg['alongMaxM']) - float(atg['alongMinM']))
    uz = max(-1.0, min(1.0, (z - zc) / max(1e-3, hz)))
    y_eave = float(atg['eaveEndY']) + (float(atg['eaveMidY']) - float(atg['eaveEndY'])) * (1.0 - uz * uz)

    x_n = float(atg['northRailEdgeLeftM'])
    x_s = _atg_south_left(z, atg)
    xc = 0.5 * (x_n + x_s)
    hx = max(1.0, 0.5 * (x_n - x_s))
    ux = max(-1.0, min(1.0, (x - xc) / hx))
    return y_eave + float(atg['crownArchRiseM']) * (1.0 - ux * ux)


def _bridge_roof_y(z, br):
    """Sweeping arched roof height y(z) of the spanning air-rights concourse sky-bridge."""
    z0, z1 = float(br['alongMinM']), float(br['alongMaxM'])
    zc = 0.5 * (z0 + z1)
    hz = 0.5 * (z1 - z0) + float(br['roofOverhangZ'])
    u = max(-1.0, min(1.0, (z - zc) / max(1e-3, hz)))
    y0 = float(br['roofEaveY'])
    y1 = float(br['roofCrownY'])
    return y0 + (y1 - y0) * (1.0 - u * u)


def build_atg_main_terminal(arch, bm_white, bm_pearl, bm_pier, bm_plinth, bm_steel, bm_iron, bm_glass, bm_win, bm_lamp):
    """
    Modern 2016 Ankara Tren Garı (ATG, OSM way/1079040723):
      - Open rail-level air-rights hall (`left in [-118, -53.2]`, `soffitY = 8.20 m >= 7.40 m`)
        straddling YHT platforms 4B/4C (`-66.2`), 5B/5C (`-86.2`), and 6B/6C (`-106.2`) on clean
        platform-centered white-concrete V-piers (100% open YHT track portals at BOTH ends!).
      - Solid curved south Celal Bayar Bulvarı concourse/shopping podium (`left in [southBow, -118]`,
        plinth plunging to `y = -2.20 m`) with panoramic glazed curtain walls & white-steel diagrid.
      - Sweeping aerodynamic curved wave roof (`16.5 m` ends arching to `25.6 m` central crest)
        with translucent glass skylight ribbons & structural brushed-steel ribs.
    """
    atg = arch['atgTerminal']
    z0 = float(atg['alongMinM'])
    z1 = float(atg['alongMaxM'])
    x_north = float(atg['northRailEdgeLeftM'])
    x_pod_in = float(atg['southPodiumInnerLeftM'])
    y_sof = float(atg['railPortalSoffitY'])      # 8.20 m (>= 7.40 m!)
    y_deck = float(atg['concourseDeckTopY'])     # 9.30 m
    y_plinth = float(atg['plinthDepthM'])        # -2.20 m

    n_z = 12
    z_pts = [z0 + (z1 - z0) * (i / n_z) for i in range(n_z + 1)]
    n_x = 6  # transverse curved shell strips from south bow to north rail edge

    # --- 1. Sweeping Curved ATG Roof Shell, Air-Rights Soffit & Curtain Walls along Z segments ---
    for i in range(n_z):
        za, zb = z_pts[i], z_pts[i + 1]
        z_mid = 0.5 * (za + zb)
        x_sa = _atg_south_left(za, atg)
        x_sb = _atg_south_left(zb, atg)

        # Rail-level elevated concourse soffit slab (`left in [x_pod_in .. x_north]`, `y in [8.20, 9.30]`)
        # Open underneath so all YHT tracks & platforms 4B–6C pass unobstructed!
        add_quad_box(bm_white, x_pod_in, x_north, y_sof, y_deck, za, zb)

        # Solid curved south Celal Bayar Bulvarı podium ground-to-concourse volume (plunges to -2.20 m!)
        # Tapered quad prism matching exact convex south bow
        p_sa_0, p_sb_0 = (x_sa, y_plinth, za), (x_sb, y_plinth, zb)
        p_sa_1, p_sb_1 = (x_sa, y_deck, za), (x_sb, y_deck, zb)
        p_in_a0, p_in_b0 = (x_pod_in, y_plinth, za), (x_pod_in, y_plinth, zb)
        p_in_a1, p_in_b1 = (x_pod_in, y_deck, za), (x_pod_in, y_deck, zb)
        _add_face_oriented(bm_plinth, (p_sa_0, p_sb_0, p_sb_1, p_sa_1), (-1.0, 0.0, 0.0))
        _add_face_oriented(bm_plinth, (p_in_a0, p_in_a1, p_in_b1, p_in_b0), (1.0, 0.0, 0.0))
        _add_face_oriented(bm_white, (p_sa_1, p_sb_1, p_in_b1, p_in_a1), (0.0, 1.0, 0.0))
        if i == 0:
            _add_face_oriented(bm_plinth, (p_sa_0, p_sa_1, p_in_a1, p_in_a0), (0.0, 0.0, -1.0))
        if i == n_z - 1:
            _add_face_oriented(bm_plinth, (p_sb_0, p_in_b0, p_in_b1, p_sb_1), (0.0, 0.0, 1.0))

        # Sweeping granite forecourt apron along Celal Bayar Bulvarı (`-7.5 m` outside south bow, plunges to -3.6 m)
        m_out = float(atg['forecourtApron']['outerMarginM'])
        fa0, fb0 = (x_sa - m_out, -0.15, za), (x_sb - m_out, -0.15, zb)
        fa1, fb1 = (x_sa, -0.15, za), (x_sb, -0.15, zb)
        _add_face_oriented(bm_plinth, (fa0, fb0, fb1, fa1), (0.0, 1.0, 0.0))
        _add_face_oriented(bm_plinth, ((x_sa - m_out, -3.6, za), (x_sb - m_out, -3.6, zb), fb0, fa0), (-1.0, 0.0, 0.0))
        if i == 0:
            _add_face_oriented(bm_plinth, ((x_sa - m_out, -3.6, za), fa0, fa1, (x_sa, -3.6, za)), (0.0, 0.0, -1.0))
        if i == n_z - 1:
            _add_face_oriented(bm_plinth, ((x_sb - m_out, -3.6, zb), (x_sb, -3.6, zb), fb1, fb0), (0.0, 0.0, 1.0))

        # Upper Air-Rights Concourse Curtain Walls (y = y_deck .. eave(z)) on South Bow & North Trackside!
        y_ea_s = _atg_roof_y(x_sa, za, atg) - 0.55
        y_eb_s = _atg_roof_y(x_sb, zb, atg) - 0.55
        y_ea_n = _atg_roof_y(x_north, za, atg) - 0.55
        y_eb_n = _atg_roof_y(x_north, zb, atg) - 0.55

        # South Celal Bayar Bulvarı multi-storey glazed bands (solid granite base to 2.2 m + crisp spandrel ribbons!)
        for wy0, wy1_a, wy1_b in (
            (2.20, 5.40, 5.40),
            (6.25, 8.95, 8.95),
            (10.05, 13.55, 13.55),
            (14.35, y_ea_s, y_eb_s),
        ):
            if wy1_a > wy0 + 0.5 and wy1_b > wy0 + 0.5:
                _add_face_oriented(
                    bm_win,
                    ((x_sa - 0.16, wy0, za), (x_sb - 0.16, wy0, zb), (x_sb - 0.16, wy1_b, zb), (x_sa - 0.16, wy1_a, za)),
                    (-1.0, 0.0, 0.0),
                )
        # Bold horizontal white architectural composite floor spandrel bands across south facade
        for band_y, band_h in ((5.38, 0.90), (8.92, 1.15), (13.52, 0.85)):
            _add_face_oriented(
                bm_white,
                ((x_sa - 0.40, band_y, za), (x_sb - 0.40, band_y, zb), (x_sb - 0.40, band_y + band_h, zb), (x_sa - 0.40, band_y + band_h, za)),
                (-1.0, 0.0, 0.0),
            )
        # Dark-iron vertical curtain-wall mullions subdividing each curved south bay into 4 crisp panes
        for sub in range(4):
            ft = sub / 4.0
            xm = x_sa + (x_sb - x_sa) * ft
            zm = za + (zb - za) * ft
            ym_top = y_ea_s + (y_eb_s - y_ea_s) * ft
            add_quad_box(bm_iron, xm - 0.30, xm - 0.14, 2.20, ym_top, zm - 0.12, zm + 0.12)
        # Signature ATG Diagonal White-Steel Diagrid X-Brace on South Bow Facade (above concourse deck)!
        add_beam_between(bm_white, (x_sa - 0.46, y_deck + 0.2, za), (x_sb - 0.46, y_eb_s, zb), 0.36, 0.44)
        add_beam_between(bm_white, (x_sa - 0.46, y_ea_s, za), (x_sb - 0.46, y_deck + 0.2, zb), 0.36, 0.44)

        # North Trackside Air-Rights Curtain Wall (`x = x_north`, facing the YHT tracks & player train!)
        # Open where the Spanning Concourse Bridge joins (`z in [-28, +28]`)
        if not (-28.0 <= z_mid <= 28.0):
            _add_face_oriented(
                bm_win,
                ((x_north + 0.14, y_deck, za), (x_north + 0.14, y_deck, zb), (x_north + 0.14, y_eb_n, zb), (x_north + 0.14, y_ea_n, za)),
                (1.0, 0.0, 0.0),
            )
            # Diagonal white-steel X-brace & dark mullions on north trackside facade
            add_beam_between(bm_white, (x_north + 0.36, y_deck, za), (x_north + 0.36, y_eb_n, zb), 0.34, 0.40)
            add_beam_between(bm_white, (x_north + 0.36, y_ea_n, za), (x_north + 0.36, y_deck, zb), 0.34, 0.40)
            add_quad_box(bm_white, x_north - 0.10, x_north + 0.44, y_sof, y_deck + 0.25, za, zb)

        # Sweeping Aerodynamic Curved Roof Shell (`n_x` longitudinal ribbons: white wing + glass skylight + pearl crown!)
        ov = 2.6  # dramatic cantilevered roof overhang beyond curtain walls
        for j in range(n_x):
            f0 = j / n_x
            f1 = (j + 1) / n_x
            xa0 = (x_sa - ov) + ((x_north + ov) - (x_sa - ov)) * f0
            xa1 = (x_sa - ov) + ((x_north + ov) - (x_sa - ov)) * f1
            xb0 = (x_sb - ov) + ((x_north + ov) - (x_sb - ov)) * f0
            xb1 = (x_sb - ov) + ((x_north + ov) - (x_sb - ov)) * f1

            ya0, ya1 = _atg_roof_y(xa0, za, atg), _atg_roof_y(xa1, za, atg)
            yb0, yb1 = _atg_roof_y(xb0, zb, atg), _atg_roof_y(xb1, zb, atg)

            # Central translucent glass skylight ribbon (strips 2 & 3) flanked by gleaming white/pearl aerodynamic wings
            if j in (2, 3):
                _add_face_oriented(bm_glass, ((xa0, ya0, za), (xb0, yb0, zb), (xb1, yb1, zb), (xa1, ya1, za)), (0.0, 1.0, 0.0))
            else:
                target = bm_white if j in (0, 5) else bm_pearl
                _add_face_oriented(target, ((xa0, ya0, za), (xb0, yb0, zb), (xb1, yb1, zb), (xa1, ya1, za)), (0.0, 1.0, 0.0))
                # Underside aerodynamic roof soffit for clean silhouette from track level
                _add_face_oriented(
                    bm_pearl,
                    ((xa0, ya0 - 0.55, za), (xa1, ya1 - 0.55, za), (xb1, yb1 - 0.55, zb), (xb0, yb0 - 0.55, zb)),
                    (0.0, -1.0, 0.0),
                )

            # Edge fascia trim on outermost north & south cantilevered wings
            if j == 0:
                _add_face_oriented(
                    bm_white,
                    ((xa0, ya0, za), (xa0, ya0 - 0.65, za), (xb0, yb0 - 0.65, zb), (xb0, yb0, zb)),
                    (-1.0, 0.0, 0.0),
                )
            if j == n_x - 1:
                _add_face_oriented(
                    bm_white,
                    ((xa1, ya1, za), (xb1, yb1, zb), (xb1, yb1 - 0.65, zb), (xa1, ya1 - 0.65, za)),
                    (1.0, 0.0, 0.0),
                )

    # --- 2. Transverse Curved Brushed-Steel Roof Ribs, End Glazed Gables & Open Rail-Portal V-Piers ---
    for i, z in enumerate(z_pts):
        xs = _atg_south_left(z, atg)
        ov = 2.6
        # Sculpted curved steel rib every 2nd bay (7 major ribs across 356 m -> crisp rhythm, low tris!)
        if i % 2 == 0:
            prev_p = None
            for k in range(n_x + 1):
                fk = k / n_x
                xk = (xs - ov) + ((x_north + ov) - (xs - ov)) * fk
                yk = _atg_roof_y(xk, z, atg) + 0.18
                pt = (xk, yk, z)
                if prev_p is not None:
                    add_beam_between(bm_steel, prev_p, pt, 0.34, 0.42)
                prev_p = pt

        # Sculpted white-concrete V-piers grounded ONLY along YHT island platforms 4B (-66.2), 5B (-86.2), 6B (-106.2)!
        if i % 2 == 0:
            for px in (-66.2, -86.2, -106.2):
                add_quad_box(bm_pier, px - 0.42, px + 0.42, PLATFORM_TOP_Y, 4.40, z - 0.48, z + 0.48)
                add_beam_between(bm_pier, (px, 4.20, z), (px - 2.40, y_sof + 0.05, z), 0.36, 0.42)
                add_beam_between(bm_pier, (px, 4.20, z), (px + 2.40, y_sof + 0.05, z), 0.36, 0.42)
            # Warm linear LED soffit strips illuminating the open YHT platform hall underneath ATG!
            if i < n_z:
                for lx in (-66.2, -86.2, -106.2):
                    add_quad_box(bm_lamp, lx - 0.16, lx + 0.16, y_sof - 0.10, y_sof, z + 3.0, z + 18.0)

        # End glazed upper-concourse gables at z = z0 (-110 m) and z = z1 (+246 m) — strictly ABOVE y_deck (9.30 m)
        # so the rail-level YHT track portals (0..8.20 m) stay 100% open!
        if i in (0, n_z):
            sign_z = -1.0 if i == 0 else 1.0
            for k in range(n_x):
                xa = xs + (x_north - xs) * (k / n_x)
                xb = xs + (x_north - xs) * ((k + 1) / n_x)
                ya = _atg_roof_y(xa, z, atg) - 0.45
                yb = _atg_roof_y(xb, z, atg) - 0.45
                _add_face_oriented(
                    bm_win,
                    ((xa, y_deck, z), (xb, y_deck, z), (xb, yb, z), (xa, ya, z)),
                    (0.0, 0.0, sign_z),
                )
                # Diagonal white-steel gable strut + crisp dark-iron vertical mullions & horizontal transom
                add_beam_between(bm_white, (xa, y_deck, z + sign_z * 0.25), (xb, yb, z + sign_z * 0.25), 0.32, 0.36)
                xm = 0.5 * (xa + xb)
                ym = 0.5 * (ya + yb)
                add_quad_box(bm_iron, xm - 0.10, xm + 0.10, y_deck, ym, z + sign_z * 0.12 - 0.08, z + sign_z * 0.12 + 0.08)
                add_quad_box(bm_iron, xa, xb, y_deck + 3.2, y_deck + 3.4, z + sign_z * 0.12 - 0.08, z + sign_z * 0.12 + 0.08)
            # Horizontal white portal lintel beam framing the open YHT track entrance at y = 8.20..9.35 m!
            add_quad_box(bm_white, x_pod_in, x_north + 0.4, y_sof, y_deck + 0.15, z - 0.45, z + 0.45)


def build_spanning_concourse_bridge(arch, bm_white, bm_pearl, bm_pier, bm_steel, bm_iron, bm_glass, bm_win, bm_lamp):
    """
    Signature ATG Elevated Air-Rights Concourse Sky-Bridge straddling ALL main through-tracks
    (`along in [-28, +28]`, `left in [-54, +9.0]`, connecting ATG directly into Historic Ankara Garı):
      - Strictly `soffitY = 7.80 m` (`>= 7.40 m` requirement -> >2.0 m clear above 5.80 m train envelope!).
      - Panoramic glazed curtain walls (`y = 8.85 .. 14.95 m`) on BOTH `-Z` and `+Z` faces with warm
        interior glow at dusk/night, crisp dark-iron vertical mullions, and bold white-steel diagonal
        X-diagrid trusses spanning the entire 63 m rail corridor!
      - Sweeping curved aerodynamic white-steel & central skylight roof (`y = 15.10 .. 18.40 m`) with
        projecting overhanging wing eaves & brushed-steel curved ribs.
      - Sculpted white-concrete V-piers grounded ONLY on platform centerlines (`+5.20, -4.38, -17.34,
        -30.20, -38.40`), strictly outside Track 1 (`[-1.62, +1.62]`) and Track 2 (`[-10.38, -7.14]`).
    """
    br = arch['spanningBridge']
    z0, z1 = float(br['alongMinM']), float(br['alongMaxM'])
    x0, x1 = float(br['leftMinM']), float(br['leftMaxM'])
    y_sof = float(br['soffitClearanceY'])   # 7.80 m (>= 7.40 m!)
    y_deck = float(br['deckTopY'])          # 8.85 m
    y_cw_top = float(br['curtainWallTopY']) # 14.95 m
    ov_z = float(br['roofOverhangZ'])       # 1.80 m

    # 1. Structural Elevated Deck Box (`y = 7.80 .. 8.85 m`) spanning x0..x1 cleanly above all tracks
    add_quad_box(bm_white, x0, x1, y_sof, y_deck, z0, z1)
    # Recessed longitudinal dark-iron acoustic soffit ribs + warm linear soffit LED strips (y = 7.72 m >= 7.40 m!)
    for lz in (-18.0, -6.0, 6.0, 18.0):
        add_quad_box(bm_lamp, x0 + 2.0, x1 - 1.5, y_sof - 0.08, y_sof, lz - 0.14, lz + 0.14)
    for px_rib in (-44.0, -34.0, -24.0, -11.5, -1.5, 4.5):
        add_quad_box(bm_iron, px_rib - 0.10, px_rib + 0.10, y_sof - 0.12, y_sof, z0 + 0.5, z1 - 0.5)

    # 2. Panoramic Glazed Curtain Walls (`-Z` and `+Z`) + Bold White-Steel Diagonal Diagrid Exoskeleton!
    bays = int(br['diagridBays'])  # 6 structural diamond bays across 63 m (10.5 m per bay)
    bay_w = (x1 - x0) / bays

    for z_face, out_z in ((z0, -1.0), (z1, 1.0)):
        # Continuous warm-lit architectural glazing pane strictly proud of backing plane
        zg = z_face + out_z * 0.04
        _add_face_oriented(
            bm_win,
            ((x0, y_deck, zg), (x1, y_deck, zg), (x1, y_cw_top, zg), (x0, y_cw_top, zg)),
            (0.0, 0.0, out_z),
        )
        # Crisp dark-iron curtain-wall transoms & mullions
        zi = z_face + out_z * 0.12
        for ty in (y_deck + 2.05, y_deck + 4.10):
            add_quad_box(bm_iron, x0, x1, ty - 0.07, ty + 0.07, zi - 0.06, zi + 0.06)
        mull_x = x0
        while mull_x <= x1 + 0.1:
            add_quad_box(bm_iron, mull_x - 0.06, mull_x + 0.06, y_deck, y_cw_top, zi - 0.07, zi + 0.07)
            mull_x += 3.5

        # Bold Signature White-Steel Diagonal X-Diagrid Frame standing proudly `+0.34 m` in front of glazing!
        zd = z_face + out_z * 0.34
        add_quad_box(bm_white, x0, x1, y_deck - 0.20, y_deck + 0.24, zd - 0.22, zd + 0.22)
        add_quad_box(bm_white, x0, x1, y_cw_top - 0.22, y_cw_top + 0.26, zd - 0.22, zd + 0.22)
        for bi in range(bays):
            xa = x0 + bi * bay_w
            xb = xa + bay_w
            add_beam_between(bm_white, (xa, y_deck, zd), (xb, y_cw_top, zd), 0.32, 0.38)
            add_beam_between(bm_white, (xa, y_cw_top, zd), (xb, y_deck, zd), 0.32, 0.38)
            if bi > 0:
                add_quad_box(bm_white, xa - 0.16, xa + 0.16, y_deck, y_cw_top, zd - 0.18, zd + 0.18)

    # 3. Sweeping Curved Aerodynamic Bridge Roof Shell (`z0 - 1.8 .. z1 + 1.8`) + Central Skylight Ribbon!
    segs = 10
    rz0, rz1 = z0 - ov_z, z1 + ov_z
    for s in range(segs):
        za = rz0 + (rz1 - rz0) * (s / segs)
        zb = rz0 + (rz1 - rz0) * ((s + 1) / segs)
        ya = _bridge_roof_y(za, br)
        yb = _bridge_roof_y(zb, br)
        # Central 2 strips (4, 5) are translucent glass skylight ribbon; outer strips gleaming white/pearl shell!
        if s in (4, 5):
            _add_face_oriented(bm_glass, ((x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)), (0.0, 1.0, 0.0))
        else:
            target = bm_white if s in (0, 1, 8, 9) else bm_pearl
            _add_face_oriented(target, ((x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)), (0.0, 1.0, 0.0))
            _add_face_oriented(
                bm_pearl,
                ((x0, ya - 0.42, za), (x0, yb - 0.42, zb), (x1, yb - 0.42, zb), (x1, ya - 0.42, za)),
                (0.0, -1.0, 0.0),
            )
        # Crisp overhanging fascia edge at -Z and +Z eaves
        if s == 0:
            _add_face_oriented(
                bm_white,
                ((x0, ya, za), (x0, ya - 0.50, za), (x1, ya - 0.50, za), (x1, ya, za)),
                (0.0, 0.0, -1.0),
            )
        if s == segs - 1:
            _add_face_oriented(
                bm_white,
                ((x0, yb, zb), (x1, yb, zb), (x1, yb - 0.50, zb), (x0, yb - 0.50, zb)),
                (0.0, 0.0, 1.0),
            )

    # Sculpted curved brushed-steel external roof ribs every 9 m across the bridge span
    rx = x0 + 3.0
    while rx <= x1 - 1.5:
        prev_pt = None
        for s in range(segs + 1):
            zs = rz0 + (rz1 - rz0) * (s / segs)
            ys = _bridge_roof_y(zs, br) + 0.16
            pt = (rx, ys, zs)
            if prev_pt is not None:
                add_beam_between(bm_steel, prev_pt, pt, 0.24, 0.30)
            prev_pt = pt
        rx += 9.0

    # 4. Sculpted Platform-Centered V-Piers (grounded strictly at PLATFORM_TOP_Y = 0.96 m, ZERO track intrusion!)
    # Piers at z = -25.5 m and z = +25.5 m (keeping central [-22..+22] sightline from Car 02 window 100% unobstructed!)
    for px in br['pierLeftXs']:
        px = float(px)
        # Keep V-arms tight along Z (never flaring laterally into Track 1 [-1.62,+1.62] or Track 2 [-10.38,-7.14]!)
        for pz in (-25.5, 25.5):
            add_quad_box(bm_pier, px - 0.34, px + 0.34, PLATFORM_TOP_Y, 3.60, pz - 0.38, pz + 0.38)
            add_beam_between(bm_pier, (px, 3.45, pz), (px, y_sof + 0.06, pz - 2.3), 0.32, 0.38)
            add_beam_between(bm_pier, (px, 3.45, pz), (px, y_sof + 0.06, pz + 2.3), 0.32, 0.38)


def build_historic_1937_ankara_gari(arch, bm_cream, bm_trim, bm_plinth, bm_iron, bm_win, bm_clock, uv_clock):
    """
    Flanking Historic 1937 Early Republican Art Deco Ankara Garı North Wing (OSM `way/1079039328`,
    architect Şekip Akalın, Q800389):
      - Exact OSM stepped planform: central hall stepping forward to `left = +8.4 m` directly across
        Platform 1 from Car 01/02's window, flanked by symmetrical wings stepped back to `left = +19.0 m`.
      - Warm Ankara cream-travertine stone masonry with crisp vertical Art Deco piers, projecting flat
        cornices, monumental colonnaded Demokrasi Meydanı entrance portico (`+X`), warm glazed vertical
        atrium windows proud of walls, and a monumental circular TCDD facade clock!
      - Ground plinths plunge cleanly to `y = -1.80 m` (<= -1.0 m CI invariant).
    """
    hh = arch['headhouse']
    y_plinth = float(hh['plinthDepthM'])  # -1.80 m
    y_base = 1.60

    # --- 1. Central Art Deco Monumental Hall (`along in [-14, +44]`, `left in [8.4, 45.6]`) ---
    ch = hh['centralHall']
    cx0, cx1 = float(ch['leftMin']), float(ch['leftMax'])
    cz0, cz1 = float(ch['alongMin']), float(ch['alongMax'])
    c_eave = float(ch['eaveM'])            # 15.4 m
    c_clere = float(ch['clerestoryTopM'])  # 18.4 m

    add_quad_box(bm_plinth, cx0 - 0.25, cx1 + 0.30, y_plinth, y_base, cz0 - 0.25, cz1 + 0.25)
    add_quad_box(bm_cream, cx0, cx1, y_base, c_eave, cz0, cz1)
    # Crisp Art Deco horizontal stone cornice & parapet coping
    add_quad_box(bm_trim, cx0 - 0.55, cx1 + 0.55, c_eave - 0.70, c_eave + 0.15, cz0 - 0.55, cz1 + 0.55)
    add_quad_box(bm_cream, cx0 - 0.25, cx1 + 0.25, c_eave + 0.15, c_eave + 1.05, cz0 - 0.25, cz1 + 0.25)
    # Raised central Art Deco glazed clerestory hall monitor
    add_quad_box(bm_cream, cx0 + 6.5, cx1 - 6.5, c_eave, c_clere, cz0 + 7.0, cz1 - 7.0)
    add_quad_box(bm_trim, cx0 + 6.1, cx1 - 6.1, c_clere - 0.45, c_clere + 0.15, cz0 + 6.6, cz1 - 6.6)
    # Clerestory warm glazing ribbons on +X and -X faces
    for wx, osign in ((cx1 - 6.5, +1.0), (cx0 + 6.5, -1.0)):
        xg = wx + osign * 0.12
        _add_face_oriented(
            bm_win,
            ((xg, c_eave + 0.65, cz0 + 9.0), (xg, c_eave + 0.65, cz1 - 9.0), (xg, c_clere - 0.55, cz1 - 9.0), (xg, c_clere - 0.55, cz0 + 9.0)),
            (osign, 0.0, 0.0),
        )

    # Trackside (-X, `x = +8.4 m`, directly outside Car 01/02's left window!) Art Deco Colonnade & Tall Windows!
    # Vertical travertine stone piers every 5.6 m framing deep warm-lit vertical Art Deco atrium windows!
    zc = cz0 + 3.4
    while zc <= cz1 - 3.0:
        # Projecting Art Deco vertical stone pier (`+0.42 m` relief)
        add_quad_box(bm_trim, cx0 - 0.44, cx0 + 0.05, y_base - 0.5, c_eave - 0.65, zc - 0.48, zc + 0.48)
        if zc + 5.6 <= cz1 - 2.0:
            wm = zc + 2.8
            # Tall vertical Art Deco window glazing strictly proud of wall (`cx0 - 0.14`)
            xg = cx0 - 0.14
            _add_face_oriented(
                bm_win,
                ((xg, 2.2, wm - 1.85), (xg, 2.2, wm + 1.85), (xg, c_eave - 2.0, wm + 1.85), (xg, c_eave - 2.0, wm - 1.85)),
                (-1.0, 0.0, 0.0),
            )
            # Horizontal Art Deco stone transom spandrel & dark iron window bars
            add_quad_box(bm_trim, cx0 - 0.28, cx0, 7.6, 8.3, wm - 1.95, wm + 1.95)
            add_quad_box(bm_iron, cx0 - 0.22, cx0 - 0.12, 2.2, c_eave - 2.0, wm - 0.06, wm + 0.06)
        zc += 5.6

    # --- 2. Monumental Art Deco Colonnaded Demokrasi Meydanı Entrance Portico (`+X`, `left in [45.6, 54.4]`) ---
    po = hh['portico']
    px0, px1 = float(po['leftMin']), float(po['leftMax'])
    pz0, pz1 = float(po['alongMin']), float(po['alongMax'])
    p_eave = float(po['eaveM'])
    n_cols = int(po['columnCount'])

    # Broad stepped Art Deco travertine entrance podium (plunges to -1.80 m!)
    add_quad_box(bm_plinth, px0 - 0.2, px1 + 1.4, y_plinth, 0.95, pz0 - 1.2, pz1 + 1.2)
    add_quad_box(bm_trim, px0, px1 + 0.6, 0.95, 1.55, pz0 - 0.4, pz1 + 0.4)
    # Monumental cantilevered Art Deco flat entablature canopy (`y = 12.6 .. 14.8 m`)
    add_quad_box(bm_cream, px0 - 0.2, px1 + 0.3, 12.5, p_eave, pz0 - 0.5, pz1 + 0.5)
    add_quad_box(bm_trim, px0 - 0.3, px1 + 0.65, p_eave - 0.65, p_eave + 0.20, pz0 - 0.85, pz1 + 0.85)
    # 8 tall square travertine Art Deco colonnade pillars along `x = px1 - 0.7 m`
    for ci in range(n_cols):
        cz = pz0 + 1.6 + (pz1 - pz0 - 3.2) * (ci / max(1, n_cols - 1))
        add_quad_box(bm_trim, px1 - 1.45, px1 - 0.15, 1.50, 12.6, cz - 0.55, cz + 0.55)
    # Grand tall glazed entrance hall backdrop behind the colonnade (`x = px0`)
    _add_face_oriented(
        bm_win,
        ((px0 + 0.14, 1.7, pz0 + 2.5), (px0 + 0.14, 1.7, pz1 - 2.5), (px0 + 0.14, 12.2, pz1 - 2.5), (px0 + 0.14, 12.2, pz0 + 2.5)),
        (1.0, 0.0, 0.0),
    )
    for mi in range(1, n_cols - 1):
        mz = pz0 + 1.6 + (pz1 - pz0 - 3.2) * (mi / max(1, n_cols - 1))
        add_quad_box(bm_iron, px0 + 0.12, px0 + 0.24, 1.7, 12.2, mz - 0.08, mz + 0.08)
    # Monumental Circular TCDD Station Clock centered on the Art Deco portico entablature (`+X` city face!)
    p_zmid = 0.5 * (pz0 + pz1)
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, px1 + 0.45, 13.75, p_zmid, radius=1.05, rod_top_y=13.75, facing='x')

    # --- 3. Symmetrical Stepped North-West & North-East Art Deco Wings (`eave = 11.8 m`) ---
    for w_key in ('westWing', 'eastWing'):
        w = hh[w_key]
        wx0, wx1 = float(w['leftMin']), float(w['leftMax'])
        wz0, wz1 = float(w['alongMin']), float(w['alongMax'])
        w_eave = float(w['eaveM'])

        add_quad_box(bm_plinth, wx0 - 0.25, wx1 + 0.25, y_plinth, y_base, wz0 - 0.25, wz1 + 0.25)
        add_quad_box(bm_cream, wx0, wx1, y_base, w_eave, wz0, wz1)
        add_quad_box(bm_trim, wx0 - 0.45, wx1 + 0.45, w_eave - 0.55, w_eave + 0.15, wz0 - 0.45, wz1 + 0.45)
        add_quad_box(bm_trim, wx0 - 0.25, wx1 + 0.25, 6.2, 6.65, wz0 - 0.25, wz1 + 0.25)
        # Two-storey rhythmic Art Deco windows on BOTH city (+X) & platform (-X) facades
        zc = wz0 + 4.2
        while zc <= wz1 - 3.8:
            for wall_x, osign in ((wx1, +1.0), (wx0, -1.0)):
                xg = wall_x + osign * 0.14
                for yb, yt in ((2.4, 5.4), (7.3, 10.3)):
                    _add_face_oriented(
                        bm_win,
                        ((xg, yb, zc - 1.35), (xg, yb, zc + 1.35), (xg, yt, zc + 1.35), (xg, yt, zc - 1.35)),
                        (osign, 0.0, 0.0),
                    )
                # Crisp projecting travertine sill & vertical pilaster divider
                sa, sb = sorted((wall_x, wall_x + osign * 0.28))
                add_quad_box(bm_trim, sa, sb, 2.2, 2.45, zc - 1.5, zc + 1.5)
                add_quad_box(bm_trim, sa, sb, 7.1, 7.35, zc - 1.5, zc + 1.5)
            zc += 5.4

    # --- 4. Demokrasi Meydanı Stone Forecourt Apron (`+X`) ---
    fa = hh['forecourtApron']
    add_quad_box(bm_plinth, float(fa['leftMin']), float(fa['leftMax']), -1.20, -0.15, float(fa['alongMin']), float(fa['alongMax']))


def add_through_platform_deck(bm_asphalt, bm_coping, bm_tactile, x0, x1, z0, z1, coping_edges=('neg', 'pos')):
    """Through-station dark asphalt/paver platform deck at exact PLATFORM_TOP_Y = 0.960 m with ramps at BOTH ends."""
    add_platform_deck(bm_asphalt, bm_coping, bm_tactile, x0, x1, z0, z1, coping_edges=coping_edges, ramp_z0=True)
    # Matching east (+Z) through-station ramp (length 5.0 m -> stays inside +53 m < +55 m Track 2 S-curve!)
    rl = 5.0
    top_y = PLATFORM_TOP_Y
    v0 = bm_asphalt.verts.new((x0, top_y, z1))
    v1 = bm_asphalt.verts.new((x1, top_y, z1))
    v2 = bm_asphalt.verts.new((x1, 0.05, z1 + rl))
    v3 = bm_asphalt.verts.new((x0, 0.05, z1 + rl))
    bm_asphalt.faces.new((v0, v3, v2, v1))
    add_quad_box(bm_coping, x0, x1, -0.65, 0.08, z1, z1 + rl)


def add_yht_cantilever_canopy_run(bm_steel, bm_white, bm_glass, bm_lamp, x_col, x0, x1, z0, z1, pitch=12.0, skip_post_zs=()):
    """
    Sleek modern Turkish YHT cantilevered brushed-steel & glass canopy bays extending beyond the
    spanning concourse bridge. Omits posts over kiosks/windbreaks (`skip_post_zs`).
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
            # Tapered brushed-steel Y-post grounded cleanly at exact PLATFORM_TOP_Y = 0.960 m
            add_quad_box(bm_steel, x_col - 0.13, x_col + 0.13, y_base, y_eave - 0.95, z - 0.14, z + 0.14)
            add_beam_between(bm_steel, (x_col, y_eave - 1.05, z), (x0 + 0.35, y_eave + 0.06, z), 0.14, 0.16)
            add_beam_between(bm_steel, (x_col, y_eave - 1.05, z), (x1 - 0.35, y_eave + 0.06, z), 0.14, 0.16)
        # Sleek cantilevered twin-wing steel rafters
        add_beam_between(bm_steel, (x0, y_eave, z), (xc, y_ridge, z), 0.12, 0.15)
        add_beam_between(bm_steel, (xc, y_ridge, z), (x1, y_eave, z), 0.12, 0.15)
        # Recessed warm-white linear LED luminaire along spine
        add_quad_box(bm_lamp, xc - 0.09, xc + 0.09, y_ridge - 0.24, y_ridge - 0.14, z - 2.8, z + 2.8)
        z += pitch

    # Crisp white architectural aluminum fascia eaves & central brushed-steel spine beam
    add_beam_between(bm_white, (x0, y_eave, z0), (x0, y_eave, z1), 0.14, 0.22)
    add_beam_between(bm_white, (x1, y_eave, z0), (x1, y_eave, z1), 0.14, 0.22)
    add_beam_between(bm_steel, (xc, y_ridge, z0), (xc, y_ridge, z1), 0.16, 0.20)

    # Translucent gently-pitched glass canopy wings
    for sx in (x0, x1):
        _add_face_oriented(
            bm_glass,
            ((xc, y_ridge + 0.08, z0), (sx, y_eave + 0.08, z0), (sx, y_eave + 0.08, z1), (xc, y_ridge + 0.08, z1)),
            (0.0, 1.0, 0.0),
        )


def build_platforms_and_canopies(arch, bm_asphalt, bm_coping, bm_tactile, bm_steel, bm_white, bm_glass, bm_lamp):
    """Build all 8 through-station & ATG YHT platforms plus cantilevered steel-and-glass canopies."""
    skip_map = {
        'Peron 1 (Window-Side & Historic Ankara Garı Platform)': (-84.0, -172.0, -128.0, -216.0, 56.0),
        'Peron 2 / 3 (Player Island Between Track 1 & Track 2)': (-84.0, -172.0, -128.0, -216.0),
        'Peron 4 / 5 (Through-Yard Island)': (-84.0,),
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
            add_yht_cantilever_canopy_run(
                bm_steel,
                bm_white,
                bm_glass,
                bm_lamp,
                xc,
                x0 + 0.35,
                x1 - 0.35,
                cz0,
                cz1,
                pitch=12.0,
                skip_post_zs=skips,
            )


def build_furniture_and_signage(arch, bm_furn_iron, bm_glass, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock, bm_iron):
    """
    Platform escalator/underpass glass kiosks, windbreaks, slatted dark-iron benches, and TCDD YHT
    hanging signs & clocks (`ANKARA YHT / TCDD YHT · TÜRKİYE`).
    ALL resting furniture inside `bm_furn_iron` has exact minY == PLATFORM_TOP_Y = 0.960 m!
    """
    circ = arch.get('circulation', {})

    # 1. Escalator / Underpass Glass Kiosks (exact minY == 0.960 m)
    for k in circ.get('underpassKiosks', []):
        add_underpass_kiosk(
            bm_furn_iron,
            bm_glass,
            bm_lamp,
            float(k['leftM']),
            float(k['alongM']),
            width_x=float(k.get('widthX', 2.3)),
            length_z=float(k.get('lengthZ', 10.0)),
        )

    # 2. Glazed Platform Windbreaks (exact minY == 0.960 m)
    for wb in circ.get('windbreaks', []):
        add_glass_windbreak(
            bm_furn_iron,
            bm_glass,
            float(wb['leftM']),
            float(wb['alongM']),
            length_z=float(wb.get('lengthZ', 5.6)),
            width_x=float(wb.get('widthX', 1.45)),
        )

    # 3. Dark-Iron Slatted Platform Benches (strictly clear of kiosks, windbreaks & V-piers!)
    for bz in (-244.0, -196.0, -148.0, -104.0, -56.0, -12.0, 10.0, 38.0, 74.0):
        add_slatted_bench(bm_furn_iron, 5.40, bz, yaw_deg=0.0)
    for bz in (-244.0, -196.0, -148.0, -104.0, -56.0, -10.0, 12.0, 36.0):
        add_slatted_bench(bm_furn_iron, -4.38, bz, yaw_deg=0.0)
    for bz in (-200.0, -130.0, -52.0, 8.0):
        add_slatted_bench(bm_furn_iron, -17.34, bz, yaw_deg=0.0)

    # 4. TCDD YHT Hanging Platform Signs (`ANKARA YHT / TCDD YHT · TÜRKİYE`)
    #    Rods strictly clamped to exact overhead soffit (`7.80 m` under spanning bridge, `5.86 m` under canopies)!
    bridge_soffit = float(arch['spanningBridge']['soffitClearanceY']) - 0.04  # 7.76 m
    canopy_soffit = PLATFORM_TOP_Y + 4.86  # 5.82 m

    #    a) Window-seat hero signs (`facing='x'`) directly outside Car 01/02's left (+X) window on Peron 1!
    #       Mounted at y = 2.24 m so the full `ANKARA YHT / TCDD YHT · TÜRKİYE` board sits uncropped in the window frame!
    for sz in (-20.0, -11.5, -2.5, 8.5, 18.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, 5.20, 2.24, sz, width=2.25, height=0.54, rod_top_y=bridge_soffit, facing='x')
    #    b) Matching window-facing signs on Peron 2/3 (`-X` island) so both sides of Track 1 showcase TCDD YHT!
    for sz in (-16.0, -4.5, 12.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, -4.38, 2.24, sz, width=2.25, height=0.54, rod_top_y=bridge_soffit, facing='x')

    #    c) Cross-platform (`facing='z'`) hanging signs under bridge & strictly mid-bay under open canopies!
    #       (Open canopy west runs start at z0=-266, posts at -262,-250,...,-46,-34 -> mid-bays at -40, -64, -148, -196!)
    for sz in (-20.0, 20.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, 4.95, 3.85, sz, width=2.50, height=0.60, rod_top_y=bridge_soffit, facing='z')
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, -4.38, 3.85, sz, width=2.45, height=0.60, rod_top_y=bridge_soffit, facing='z')
    for sz in (-40.0, -64.0, -148.0, -196.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, 4.95, 3.82, sz, width=2.40, height=0.58, rod_top_y=canopy_soffit, facing='z')
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, -4.38, 3.82, sz, width=2.35, height=0.58, rod_top_y=canopy_soffit, facing='z')

    # 5. Double-Sided Circular TCDD Station Clocks (rods strictly clamped to exact local soffit!)
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, 5.25, 2.40, -11.2, radius=0.36, rod_top_y=bridge_soffit, facing='x')
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, 4.95, 3.85, 13.0, radius=0.44, rod_top_y=bridge_soffit, facing='z')
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, -4.38, 3.85, -10.5, radius=0.44, rod_top_y=bridge_soffit, facing='z')


def create_sockets(root, arch):
    """Named socket_* Empties as the single coordinate source of truth for runtime wiring & CI."""
    sock_grp = make_group('station_sockets', (0.0, 0.0, 0.0), parent=root)

    # TCDD YHT signage sockets
    make_socket('socket_sign_0', (5.20, 2.52, -6.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'tcdd_yht_sign'})
    make_socket('socket_sign_1', (-4.38, 2.52, -3.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'tcdd_yht_sign'})
    make_socket('socket_sign_2', (4.95, 3.85, 20.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'tcdd_yht_sign'})

    # Clock sockets
    make_socket('socket_clock_0', (5.25, 2.40, -11.2), rot_y=0.0, parent=sock_grp, extras={'kind': 'tcdd_clock'})
    make_socket('socket_clock_1', (-4.38, 3.85, -10.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'tcdd_clock'})

    # Permanent 2-PointLight canopy pool sockets (strictly <= 2!)
    make_socket('socket_canopy_light_0', (4.80, 5.20, -6.0), parent=sock_grp, extras={'kind': 'canopy_light'})
    make_socket('socket_canopy_light_1', (-4.38, 5.20, 6.0), parent=sock_grp, extras={'kind': 'canopy_light'})

    # Permanent 4-instance animated traveler pool sockets (exact PLATFORM_TOP_Y = 0.960 m!)
    # 3 visible directly outside Car 01/02 left (+X) window on Peron 1 + 1 on player island Peron 2/3
    make_socket('socket_traveler_0', (3.70, PLATFORM_TOP_Y, -17.5), rot_y=-1.48, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_1', (4.10, PLATFORM_TOP_Y, -8.5), rot_y=-1.60, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_2', (3.85, PLATFORM_TOP_Y, 11.5), rot_y=-1.35, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_3', (-3.25, PLATFORM_TOP_Y, -7.5), rot_y=1.45, parent=sock_grp, extras={'kind': 'traveler'})

    # Overall hero bounds corners
    hb = arch['heroBoundsLocal']
    make_socket('socket_ground_footprint_0', (hb['leftMinM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_1', (hb['leftMaxM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_2', (hb['leftMaxM'], 0.0, hb['alongMaxM']), parent=sock_grp)
    make_socket('socket_ground_footprint_3', (hb['leftMinM'], 0.0, hb['alongMaxM']), parent=sock_grp)

    # Precise multi-box OSM exclusion sockets (replaces bare ATG slab + flat 1937 box; preserves Atatürk Konutu & city!)
    for bi, box in enumerate(arch.get('excludeBoxes', [])):
        tag = str(box.get('name', f'box{bi}')).replace('-', '_')
        l0, l1 = float(box['leftMin']), float(box['leftMax'])
        a0, a1 = float(box['alongMin']), float(box['alongMax'])
        make_socket(f'socket_exclude_{tag}_0', (l0, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_1', (l1, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_2', (l1, 0.0, a1), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_3', (l0, 0.0, a1), parent=sock_grp)


def build_ankara_yht(out_path):
    with open(ARCH_PATH, 'r', encoding='utf-8') as f:
        arch = json.load(f)

    reset_scene()
    mats = get_station_materials()
    root = make_group('AnkaraYHT_Tier1_HeroRoot')
    grp_struct = make_group('hero_structure', parent=root)
    grp_detail = make_group('hero_detail', parent=root)

    # Pre-bucketed bmeshes -> 12 draw calls total (<= 12 CI cap, 0 embedded textures!)
    # Group A (concrete_arch, vertex-colored): modern ATG gleaming white composite, pearl roof, concrete piers & coping
    bm_atg_white = bmesh.new()
    bm_atg_pearl = bmesh.new()
    bm_atg_pier = bmesh.new()
    bm_atg_plinth = bmesh.new()

    # Group B (sandstone_warm, vertex-colored): historic 1937 Art Deco Ankara Garı cream travertine, carved trim & plinth
    bm_dec_cream = bmesh.new()
    bm_dec_trim = bmesh.new()
    bm_dec_plinth = bmesh.new()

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

    build_atg_main_terminal(
        arch, bm_atg_white, bm_atg_pearl, bm_atg_pier, bm_atg_plinth, bm_steel, bm_iron, bm_glass, bm_win, bm_lamp
    )
    build_spanning_concourse_bridge(
        arch, bm_atg_white, bm_atg_pearl, bm_atg_pier, bm_steel, bm_iron, bm_glass, bm_win, bm_lamp
    )
    build_historic_1937_ankara_gari(
        arch, bm_dec_cream, bm_dec_trim, bm_dec_plinth, bm_iron, bm_win, bm_clock, uv_clock
    )
    build_platforms_and_canopies(
        arch, bm_asphalt, bm_atg_plinth, bm_tactile, bm_steel, bm_atg_white, bm_glass, bm_lamp
    )
    build_furniture_and_signage(
        arch, bm_furn_iron, bm_glass, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock, bm_iron
    )

    # Wire ShaderNodeVertexColor into BOTH vertex-colored materials so Blender 5.3 exports exact COLOR_0!
    conc_mat = mats['concrete_arch']
    stone_mat = mats['sandstone_warm']
    _wire_vertex_color_bsdf(conc_mat)
    _wire_vertex_color_bsdf(stone_mat)

    pal = arch['headhouse']['palette']
    bm_atg_merged = merge_bmeshes_with_colors([
        (bm_atg_white, _hex_to_srgb_rgba(pal['atgWhiteCompositeHex'], (0.95, 0.96, 0.98, 1.0))),
        (bm_atg_pearl, _hex_to_srgb_rgba(pal['atgPearlRoofHex'], (0.84, 0.87, 0.91, 1.0))),
        (bm_atg_pier, _hex_to_srgb_rgba(pal['atgConcretePierHex'], (0.71, 0.74, 0.77, 1.0))),
        (bm_atg_plinth, _hex_to_srgb_rgba(pal['granitePlinthHex'], (0.47, 0.49, 0.51, 1.0))),
    ])
    bm_artdeco_merged = merge_bmeshes_with_colors([
        (bm_dec_cream, _hex_to_srgb_rgba(pal['travertineCreamHex'], (0.93, 0.89, 0.80, 1.0))),
        (bm_dec_trim, _hex_to_srgb_rgba(pal['travertineTrimHex'], (0.80, 0.73, 0.60, 1.0))),
        (bm_dec_plinth, _hex_to_srgb_rgba(pal['artDecoPlinthHex'], (0.49, 0.47, 0.44, 1.0))),
    ])

    # Finalize structural meshes (9 draw calls)
    atg_obj = finish_bm_mesh('atg_modern_white_concrete_and_plinth', bm_atg_merged, conc_mat, grp_struct, uv_scale=0.35)
    _set_active_col_attr(atg_obj)
    dec_obj = finish_bm_mesh('headhouse_1937_artdeco_stone', bm_artdeco_merged, stone_mat, grp_struct, uv_scale=0.35)
    _set_active_col_attr(dec_obj)

    finish_bm_mesh('platforms_asphalt', bm_asphalt, mats['asphalt_platform'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('canopies_and_ribs_steel', bm_steel, mats['steel_brushed'], grp_struct, uv_scale=0.45)
    finish_bm_mesh('curtainwall_mullions_and_rods_iron', bm_iron, mats['iron_dark'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('skylights_and_canopies_glass', bm_glass, mats['glass_canopy'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('concourse_and_artdeco_windows_glow', bm_win, mats['window_glow'], grp_struct, uv_scale=0.40)
    finish_bm_mesh('concourse_and_canopy_luminaires', bm_lamp, mats['lamp_glow'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('platforms_safety_tactile', bm_tactile, mats['safety_tactile'], grp_struct, uv_scale=0.50)

    # Finalize detail furniture & live CanvasTexture meshes (3 draw calls -> 12 draw calls total!)
    finish_bm_mesh('furniture_benches_kiosks', bm_furn_iron, mats['iron_dark'], grp_detail, uv_scale=0.60)
    finish_bm_mesh('tcdd_yht_station_signs', bm_sign, mats['sign_board'], grp_detail, uv_mode='keep')
    finish_bm_mesh('tcdd_yht_station_clocks', bm_clock, mats['clock_face'], grp_detail, uv_mode='keep')

    create_sockets(root, arch)
    export_glb(out_path, merge_by_material=False)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.abspath(
        os.path.join(_BLENDER_DIR, '..', '..', '..', 'public', 'stations', 'ankara-yht.hero.glb')
    )
    build_ankara_yht(out)
