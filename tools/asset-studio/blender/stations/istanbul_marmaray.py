"""
Chill Window 2.0 — İstanbul Marmaray / Sirkeci (`istanbul-marmaray`) Tier 1 Sculpted Hero Landmark.

Driven by `docs/landscape/stations/arch/istanbul-marmaray.arch.json`, August Jasmund's 1890
Orientalist Sirkeci Terminal (`relation/21063255`, Q800974) and the contemporary TCDD Marmaray
transcontinental through-station platform hall beside the Bosphorus & Golden Horn.

Strict Invariants:
  - Track-local coordinates: +X = flatLeft (NNW / Golden Horn & historic Sirkeci), +Y = up,
    +Z = forward (ENE, bearing 80.1° toward Sarayburnu / Bosphorus Strait / Üsküdar).
  - Odd hub through-station (`platformSideInGame = +1`, `terminusEndZM = null`, strictly NO buffer stop!):
      * Track 1 at x = 0.00 m (kinematic envelope [-1.62, +1.62], y in [0.05, 5.80]) 100% clear.
      * Track 2 at x = -4.20 m (kinematic envelope [-5.82, -2.58], y in [0.05, 5.80]) 100% clear.
      * Track 3 (parked neighbor train at x = -12.96 m) & Tracks 4..6 (-17.16, -25.72, -29.92 m) 100% clear.
      * Platform 1 (`Peron 1`) in [+1.68, +7.60] directly outside Car 01/02's left (+X) window, backing
        directly onto the striped crimson-brick & cream-stone Sirkeci Orientalist facade!
      * Platform 2 (`Peron 2/3`) island in [-11.28, -5.88]; Platform 3 (`Peron 4/5`) island in [-24.04, -18.84].
  - Platforms & resting furniture at exact PLATFORM_TOP_Y = 0.960 m; headhouse plinths plunge to y = -1.80 m.
  - Shared canonical PBR material names only (0 embedded textures, 12 draw calls <= 12 cap).
  - Reuses `station_common.py` directly (zero `station_tier2.py` edits or imports).
"""

import json
import math
import os
import sys
import bmesh

_HERE = os.path.dirname(os.path.abspath(__file__))
_BLENDER_DIR = os.path.dirname(_HERE)
if _BLENDER_DIR not in sys.path:
    sys.path.insert(0, _BLENDER_DIR)

from station_common import (  # noqa: E402
    PLATFORM_TOP_Y,
    add_beam_between,
    add_glass_windbreak,
    add_mansard_roof,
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
    os.path.join(_BLENDER_DIR, '..', '..', '..', 'docs', 'landscape', 'stations', 'arch', 'istanbul-marmaray.arch.json')
)

HALL_Z0 = -132.0
HALL_Z1 = 42.0
HALL_X_WEST = -8.58    # Platform 2 centerline (V-pier support line)
HALL_X_EAST = 7.40     # Platform 1 headhouse arcade support line
HALL_X_OUTER = -11.20  # Cantilevered outer overhang past Platform 2
HALL_SPRING_Y = 7.40
HALL_CROWN_Y = 11.40


def _hex_to_srgb_rgba(hex_str, fallback=(0.85, 0.80, 0.70, 1.0)):
    """Convert an sRGB #RRGGBB hex string into sRGB [0..1] RGBA for Blender ByteColor (converted to linear once on glTF export)."""
    s = str(hex_str or '').strip().lstrip('#')
    if len(s) != 6:
        return fallback
    return (
        int(s[0:2], 16) / 255.0,
        int(s[2:4], 16) / 255.0,
        int(s[4:6], 16) / 255.0,
        1.0,
    )


def marmaray_hall_arch_y(x):
    """Exact height of the Marmaray arched steel-and-glass hall roof at lateral x."""
    if x < HALL_X_WEST:
        # Gentle upward cantilevered wing over Platform 2 outer edge [-11.20 .. -8.58]
        t = max(0.0, min(1.0, (HALL_X_WEST - x) / (HALL_X_WEST - HALL_X_OUTER)))
        return HALL_SPRING_Y + 0.45 * t
    xc = 0.5 * (HALL_X_WEST + HALL_X_EAST)
    hw = 0.5 * (HALL_X_EAST - HALL_X_WEST)
    u = max(-1.0, min(1.0, (x - xc) / hw))
    return HALL_SPRING_Y + (HALL_CROWN_Y - HALL_SPRING_Y) * (1.0 - u * u)


def add_banded_box(bm_brick, bm_cream, x0, x1, y0, y1, z0, z1, band_h=1.35, start_brick=True):
    """
    Build an Ottoman Sirkeci `ablaq`-striped masonry volume alternating horizontal crimson-brick
    and warm cream-stone courses (zero extra draw calls — merged into vertex-colored stone mesh!).
    """
    y = y0
    is_brick = start_brick
    while y < y1 - 1e-3:
        yn = min(y1, y + band_h)
        target = bm_brick if is_brick else bm_cream
        add_quad_box(target, x0, x1, y, yn, z0, z1)
        y = yn
        is_brick = not is_brick


def add_ottoman_dome(bm_slate, bm_iron, cx, cz, rx, rz, y_base, y_dome_top, y_finial_top, segs=8):
    """
    Sculpted dark zinc-slate Orientalist ogee/bulbous dome (revolved octagonal cupola with gentle
    Ottoman belly swell and tapered spire finial) crowning Sirkeci's twin turrets & corner pavilions.
    """
    # Profile (normalized height h in [0..1], radial scale factor)
    profile = [
        (0.00, 1.00),
        (0.18, 1.08),
        (0.42, 0.96),
        (0.66, 0.66),
        (0.86, 0.30),
        (1.00, 0.08),
    ]
    rings = []
    for hf, rf in profile:
        y = y_base + (y_dome_top - y_base) * hf
        ring = []
        for i in range(segs):
            a = (i / segs) * math.tau + math.pi / segs
            ring.append(bm_slate.verts.new((cx + math.cos(a) * rx * rf, y, cz + math.sin(a) * rz * rf)))
        rings.append(ring)

    # Bottom skirt cap & stitched dome tiers (outward normals)
    bm_slate.faces.new(list(reversed(rings[0])))
    for ri in range(len(rings) - 1):
        ra, rb = rings[ri], rings[ri + 1]
        for i in range(segs):
            j = (i + 1) % segs
            bm_slate.faces.new((ra[i], ra[j], rb[j], rb[i]))
    bm_slate.faces.new(rings[-1])

    # Slender Ottoman spire finial & decorative sphere collar
    add_quad_box(bm_iron, cx - 0.14, cx + 0.14, y_dome_top - 0.15, y_finial_top, cz - 0.14, cz + 0.14)
    y_orb = y_dome_top + 0.45 * (y_finial_top - y_dome_top)
    add_quad_box(bm_iron, cx - 0.28, cx + 0.28, y_orb - 0.22, y_orb + 0.22, cz - 0.28, cz + 0.28)


def add_horseshoe_arch(bm_brick, bm_cream, bm_ochre, bm_win, bm_iron, x_wall, z_center, half_w, y_base, y_spring, out_sign, segs=8, portal=False):
    """
    Authentic August Jasmund Ottoman/Moorish horseshoe arch opening along an X-facing facade wall
    (`out_sign = +1` city forecourt side, `out_sign = -1` Platform 1 trackside).
    Glazing is placed strictly IN FRONT of `x_wall` (`+0.14 m`) so warm amber light never occludes!
    """
    r = half_w * 1.04
    # Glazing panel strictly proud of wall plane (outward normal along out_sign * +X)
    xg = x_wall + out_sign * 0.14
    z0, z1 = z_center - half_w * 0.92, z_center + half_w * 0.92
    y_top_g = y_spring + r * 0.90
    g_verts = [
        bm_win.verts.new((xg, y_base, z1)),
        bm_win.verts.new((xg, y_base, z0)),
        bm_win.verts.new((xg, y_top_g, z0)),
        bm_win.verts.new((xg, y_top_g, z1)),
    ]
    bm_win.faces.new(g_verts if out_sign > 0 else list(reversed(g_verts)))

    # Projecting stone sill & side pilasters framing the jambs
    sill_off = 0.36 if portal else 0.26
    sa, sb = sorted((x_wall, x_wall + out_sign * sill_off))
    add_quad_box(bm_ochre, sa, sb, y_base - 0.24, y_base + 0.08, z_center - half_w - 0.28, z_center + half_w + 0.28)
    jamb_off = 0.32 if portal else 0.24
    ja, jb = sorted((x_wall, x_wall + out_sign * jamb_off))
    jw = 0.38 if portal else 0.22
    add_quad_box(bm_ochre, ja, jb, y_base, y_spring - r * 0.28, z_center - half_w - jw, z_center - half_w + 0.06)
    add_quad_box(bm_ochre, ja, jb, y_base, y_spring - r * 0.28, z_center + half_w - 0.06, z_center + half_w + jw)

    # True Horseshoe Arch sweep from -22 deg to +202 deg (exceeds semicircle -> pinched Moorish spring!)
    ang_start = math.radians(-22.0)
    ang_end = math.radians(202.0)
    r_arch = r + (0.28 if portal else 0.16)
    bar_w = 0.48 if portal else 0.26
    bar_d = 0.42 if portal else 0.24
    x_arch = x_wall + out_sign * (0.24 if portal else 0.18)
    for i in range(segs):
        a0 = ang_start + (ang_end - ang_start) * (i / segs)
        a1 = ang_start + (ang_end - ang_start) * ((i + 1) / segs)
        p0 = (x_arch, y_spring + math.sin(a0) * r_arch, z_center - math.cos(a0) * r_arch)
        p1 = (x_arch, y_spring + math.sin(a1) * r_arch, z_center - math.cos(a1) * r_arch)
        # Alternating crimson-brick & cream-stone ablaq voussoirs on the grand portal!
        bm_v = (bm_brick if i % 2 == 0 else bm_cream) if portal else bm_ochre
        add_beam_between(bm_v, p0, p1, bar_w, bar_d)

    # Projecting rectangular carved `alfiz` hood frame & iron mullions on the grand portal
    if portal:
        y_alfiz = y_spring + r_arch + 0.48
        aa, ab = sorted((x_wall, x_wall + out_sign * 0.42))
        add_quad_box(bm_ochre, aa, ab, y_alfiz - 0.28, y_alfiz + 0.18, z_center - half_w - 0.72, z_center + half_w + 0.72)
        add_quad_box(bm_ochre, aa, ab, y_base, y_alfiz, z_center - half_w - 0.72, z_center - half_w - 0.34)
        add_quad_box(bm_ochre, aa, ab, y_base, y_alfiz, z_center + half_w + 0.34, z_center + half_w + 0.72)
        # Iron vertical mullions & horizontal transom bar proud of glazing
        xi = x_wall + out_sign * 0.22
        for mz in (z_center - half_w * 0.48, z_center, z_center + half_w * 0.48):
            add_quad_box(bm_iron, xi - 0.06, xi + 0.06, y_base, y_spring + r * 0.78, mz - 0.07, mz + 0.07)
        add_quad_box(bm_iron, xi - 0.08, xi + 0.08, y_spring - 0.10, y_spring + 0.12, z_center - half_w * 0.92, z_center + half_w * 0.92)
        add_quad_box(bm_iron, xi - 0.07, xi + 0.07, y_base + 3.4, y_base + 3.58, z_center - half_w * 0.92, z_center + half_w * 0.92)


def add_rose_window(bm_ochre, bm_win, bm_iron, x_wall, y_center, z_center, radius, out_sign, segs=10):
    """
    Carved stone Orientalist rose-window medallion centered above Sirkeci's horseshoe portal:
    octagonal/10-sided glowing stained glass + projecting carved stone surround + radial iron spokes.
    """
    xg = x_wall + out_sign * 0.16
    vc = bm_win.verts.new((xg, y_center, z_center))
    ring_g = []
    for i in range(segs):
        a = (i / segs) * math.tau
        ring_g.append(bm_win.verts.new((xg, y_center + math.sin(a) * radius * 0.92, z_center + math.cos(a) * radius * 0.92)))
    for i in range(segs):
        j = (i + 1) % segs
        bm_win.faces.new((vc, ring_g[j], ring_g[i]) if out_sign > 0 else (vc, ring_g[i], ring_g[j]))

    # Carved ochre circular stone surround frame
    x_ring = x_wall + out_sign * 0.24
    r_out = radius + 0.18
    for i in range(segs):
        a0 = (i / segs) * math.tau
        a1 = ((i + 1) / segs) * math.tau
        p0 = (x_ring, y_center + math.sin(a0) * r_out, z_center + math.cos(a0) * r_out)
        p1 = (x_ring, y_center + math.sin(a1) * r_out, z_center + math.cos(a1) * r_out)
        add_beam_between(bm_ochre, p0, p1, 0.34, 0.32)

    # 8 radial dark-iron tracery spokes + inner boss ring proud of glass
    xi = x_wall + out_sign * 0.24
    for i in range(8):
        a = (i / 8.0) * math.tau
        p_out = (xi, y_center + math.sin(a) * radius * 0.92, z_center + math.cos(a) * radius * 0.92)
        add_beam_between(bm_iron, (xi, y_center, z_center), p_out, 0.08, 0.10)


def build_sirkeci_orientalist_headhouse(
    arch, bm_brick, bm_cream, bm_ochre, bm_plinth, bm_slate, bm_iron, bm_win, bm_clock, uv_clock
):
    """
    August Jasmund's 1890 Orientalist Sirkeci Terminal Pavilion adapted beside Marmaray Platform 1:
      - Footprint: x in [+7.6, +26.4] (18.8 m deep), z in [-54.0, +46.0] (100 m long), plinth y = -1.80 m.
      - Alternating crimson-brick & warm cream-stone `ablaq` horizontal bands across ALL elevations.
      - Central Triumphal Pavilion (`z in [-16, +16]`) with horseshoe-arch portal & carved rose-window
        medallion on BOTH the `+X` Eminönü/Bosphorus main facade AND the `-X` Platform 1 trackside facade!
      - Twin flanking Clock Turrets (`z = ±18.8 m`) with dark zinc-slate bulbous/ogee domes & finials (28 m!).
      - Twin end corner pavilions (`z = -54..-42.5` & `+34.5..+46.0`) with overhanging Ottoman eaves & domes.
      - Grand granite forecourt apron & ceremonial entrance steps (`x in [+26.4, +35.0]`).
    """
    hh = arch['headhouse']
    plinth_y0 = float(hh['plinthDepthM'])  # -1.80 m
    plinth_y1 = 1.80
    band_h = float(hh['facadeRhythm']['bandHeightM'])

    # --- 1. Central Triumphal Orientalist Pavilion (`z in [-16, +16]`, `x in [7.2, 27.4]`, eave 17.2 m) ---
    cp = hh['centralPavilion']
    cx0, cx1 = float(cp['leftMin']), float(cp['leftMax'])
    cz0, cz1 = float(cp['alongMin']), float(cp['alongMax'])
    c_eave = float(cp['eaveM'])
    c_ridge = float(cp['ridgeM'])

    add_quad_box(bm_plinth, cx0 - 0.30, cx1 + 0.35, plinth_y0, plinth_y1, cz0 - 0.30, cz1 + 0.30)
    add_banded_box(bm_brick, bm_cream, cx0, cx1, plinth_y1, c_eave, cz0, cz1, band_h=band_h, start_brick=True)
    # Moulded stone string courses & wide Ottoman projecting eave cornice
    for by, bh, bo in ((6.4, 0.38, 0.36), (11.6, 0.42, 0.40), (c_eave - 0.65, 0.65, 0.58)):
        add_quad_box(bm_ochre, cx0 - bo, cx1 + bo, by, by + bh, cz0 - bo, cz1 + bo)
    # Deep overhanging Ottoman dark-slate eave skirt & hipped roof
    add_quad_box(bm_slate, cx0 - 1.25, cx1 + 1.25, c_eave - 0.12, c_eave + 0.24, cz0 - 1.15, cz1 + 1.15)
    add_mansard_roof(bm_slate, cx0 - 1.15, cx1 + 1.15, cz0 - 1.05, cz1 + 1.05, c_eave + 0.20, c_ridge, inset_x=4.8, inset_z=4.2)
    # Decorative iron ridge cresting along central roof peak
    add_quad_box(bm_iron, 0.5 * (cx0 + cx1) - 0.15, 0.5 * (cx0 + cx1) + 0.15, c_ridge - 0.05, c_ridge + 0.85, cz0 + 4.8, cz1 - 4.8)

    # Grand Horseshoe-Arch Portal + Carved Rose-Window Medallion on BOTH +X (City) & -X (Platform 1)!
    hp = cp['horseshoePortal']
    rw = cp['roseWindow']
    p_hw = float(hp['widthM']) * 0.5
    p_spring = float(hp['springY'])
    for wall_x, out_sign, y_base in ((cx1, +1, 0.55), (cx0, -1, PLATFORM_TOP_Y + 0.08)):
        add_horseshoe_arch(bm_brick, bm_cream, bm_ochre, bm_win, bm_iron, wall_x, 0.0, p_hw, y_base, p_spring, out_sign, segs=10, portal=True)
        add_rose_window(bm_ochre, bm_win, bm_iron, wall_x, float(rw['centerY']), 0.0, float(rw['radiusM']), out_sign, segs=10)
        # Flanking narrow twin Orientalist arcade bays inside central pavilion (`z = ±9.8 m`)
        for bz in (-9.8, 9.8):
            add_horseshoe_arch(bm_brick, bm_cream, bm_ochre, bm_win, bm_iron, wall_x, bz, 1.45, y_base + 0.3, 4.4, out_sign, segs=6, portal=False)
            add_horseshoe_arch(bm_brick, bm_cream, bm_ochre, bm_win, bm_iron, wall_x, bz, 1.25, 7.6, 10.6, out_sign, segs=6, portal=False)
            add_horseshoe_arch(bm_brick, bm_cream, bm_ochre, bm_win, bm_iron, wall_x, bz, 1.05, 12.6, 14.6, out_sign, segs=6, portal=False)

    # Monumental Sirkeci Exterior Facade Clock mounted proudly above the central pavilion rose window (`+X`)
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, cx1 + 0.32, 15.85, 0.0, radius=1.05, rod_top_y=15.85, facing='x')

    # --- 2. Twin Flanking Orientalist Clock Turrets (`z = ±18.8 m`, zinc-slate bulbous domes to 28.0 m!) ---
    for tur in hh['clockTurrets']:
        tzc = float(tur['alongCenterM'])
        txc = float(tur['leftCenterM'])
        hz = float(tur['halfWidthZ'])
        hx = float(tur['halfDepthX'])
        y_top = float(tur['shaftTopM'])
        y_dome = float(tur['domeTopM'])
        y_fin = float(tur['finialTopM'])

        tx0, tx1 = txc - hx, txc + hx
        tz0, tz1 = tzc - hz, tzc + hz
        add_quad_box(bm_plinth, tx0 - 0.25, tx1 + 0.25, plinth_y0, plinth_y1, tz0 - 0.25, tz1 + 0.25)
        add_banded_box(bm_brick, bm_cream, tx0, tx1, plinth_y1, y_top, tz0, tz1, band_h=1.25, start_brick=False)
        # Projecting Ottoman turret belt courses & wide overhanging eave canopy
        for by, bh, bo in ((6.4, 0.34, 0.32), (12.8, 0.36, 0.34), (y_top - 0.65, 0.65, 0.55)):
            add_quad_box(bm_ochre, tx0 - bo, tx1 + bo, by, by + bh, tz0 - bo, tz1 + bo)
        add_quad_box(bm_slate, tx0 - 0.95, tx1 + 0.95, y_top - 0.10, y_top + 0.24, tz0 - 0.95, tz1 + 0.95)
        # Sculpted dark zinc-slate bulbous/ogee Orientalist dome + spire finial
        add_ottoman_dome(bm_slate, bm_iron, txc, tzc, hx * 0.98, hz * 0.98, y_top + 0.20, y_dome, y_fin, segs=8)
        # Narrow horseshoe belfry lancets on city (+X) & platform (-X) turret faces
        for wx, osign in ((tx1, +1), (tx0, -1)):
            add_horseshoe_arch(bm_brick, bm_cream, bm_ochre, bm_win, bm_iron, wx, tzc, 0.95, 14.2, 17.4, osign, segs=6, portal=False)
            add_horseshoe_arch(bm_brick, bm_cream, bm_ochre, bm_win, bm_iron, wx, tzc, 1.05, 7.6, 10.6, osign, segs=6, portal=False)

    # --- 3. Symmetrical Orientalist Arcade Wings (`westWing` & `eastWing`, eave 13.2 m, overhanging eaves) ---
    fp = hh['footprintLocalM']
    wx0, wx1 = float(fp['leftMin']), float(fp['leftMax'])
    w_spec = hh['wings']
    w_eave = float(w_spec['eaveM'])
    w_ridge = float(w_spec['ridgeM'])
    w_over = float(w_spec['eaveOverhangM'])

    for wz0, wz1 in (w_spec['westWingAlongM'], w_spec['eastWingAlongM']):
        wz0, wz1 = float(wz0), float(wz1)
        add_quad_box(bm_plinth, wx0 - 0.25, wx1 + 0.25, plinth_y0, plinth_y1, wz0, wz1)
        add_banded_box(bm_brick, bm_cream, wx0, wx1, plinth_y1, w_eave, wz0, wz1, band_h=band_h, start_brick=True)
        for by, bh, bo in ((6.2, 0.34, 0.32), (w_eave - 0.55, 0.55, 0.50)):
            add_quad_box(bm_ochre, wx0 - bo, wx1 + bo, by, by + bh, wz0, wz1)
        # Wide Ottoman dark-slate overhanging eaves & hipped roof
        add_quad_box(bm_slate, wx0 - w_over, wx1 + w_over, w_eave - 0.12, w_eave + 0.22, wz0, wz1)
        add_mansard_roof(bm_slate, wx0 - w_over * 0.9, wx1 + w_over * 0.9, wz0, wz1, w_eave + 0.18, w_ridge, inset_x=4.4, inset_z=1.2)
        # Rhythm of ground-floor horseshoe arcades & upper Orientalist windows on BOTH city (+X) & platform (-X)
        zc = wz0 + 3.6
        while zc <= wz1 - 3.2:
            for wall_x, osign, yb in ((wx1, +1, 1.9), (wx0, -1, PLATFORM_TOP_Y + 0.45)):
                add_horseshoe_arch(bm_brick, bm_cream, bm_ochre, bm_win, bm_iron, wall_x, zc, 1.35, yb, 4.7, osign, segs=6, portal=False)
                add_horseshoe_arch(bm_brick, bm_cream, bm_ochre, bm_win, bm_iron, wall_x, zc, 1.15, 7.6, 10.4, osign, segs=6, portal=False)
            zc += 6.2

    # --- 4. Twin End Corner Pavilions (`z = -54..-42.5` & `+34.5..+46.0`, eave 15.2 m, ogee domes to 20.8 m) ---
    for ep in hh['endPavilions']:
        ex0, ex1 = float(ep['leftMin']), float(ep['leftMax'])
        ez0, ez1 = float(ep['alongMin']), float(ep['alongMax'])
        e_eave = float(ep['eaveM'])
        e_dome = float(ep['domeTopM'])

        add_quad_box(bm_plinth, ex0 - 0.28, ex1 + 0.28, plinth_y0, plinth_y1, ez0 - 0.28, ez1 + 0.28)
        add_banded_box(bm_brick, bm_cream, ex0, ex1, plinth_y1, e_eave, ez0, ez1, band_h=band_h, start_brick=False)
        for by, bh, bo in ((6.4, 0.36, 0.34), (11.2, 0.34, 0.32), (e_eave - 0.58, 0.58, 0.54)):
            add_quad_box(bm_ochre, ex0 - bo, ex1 + bo, by, by + bh, ez0 - bo, ez1 + bo)
        add_quad_box(bm_slate, ex0 - 1.15, ex1 + 1.15, e_eave - 0.12, e_eave + 0.22, ez0 - 1.15, ez1 + 1.15)
        add_mansard_roof(bm_slate, ex0 - 1.0, ex1 + 1.0, ez0 - 1.0, ez1 + 1.0, e_eave + 0.18, e_eave + 2.8, inset_x=3.8, inset_z=2.6)
        add_ottoman_dome(
            bm_slate,
            bm_iron,
            0.5 * (ex0 + ex1),
            0.5 * (ez0 + ez1),
            4.2,
            3.6,
            e_eave + 2.65,
            e_dome,
            e_dome + 1.5,
            segs=8,
        )
        # End pavilion windows on +X city & -X platform sides
        ezc = 0.5 * (ez0 + ez1)
        for wall_x, osign, yb in ((ex1, +1, 1.9), (ex0, -1, PLATFORM_TOP_Y + 0.45)):
            for dz in (-2.6, 2.6):
                add_horseshoe_arch(bm_brick, bm_cream, bm_ochre, bm_win, bm_iron, wall_x, ezc + dz, 1.15, yb, 4.8, osign, segs=6, portal=False)
                add_horseshoe_arch(bm_brick, bm_cream, bm_ochre, bm_win, bm_iron, wall_x, ezc + dz, 1.05, 8.0, 11.4, osign, segs=6, portal=False)

    # --- 5. Sirkeci Gar Meydanı Forecourt Apron & Ceremonial Steps (`+X` city side) ---
    fa = hh['forecourtApron']
    add_quad_box(bm_plinth, float(fa['leftMin']), float(fa['leftMax']), -1.20, -0.15, float(fa['alongMin']), float(fa['alongMax']))
    # Broad stepped stone terrace rising into the central horseshoe portal (bottom step plunges to -1.20 m on sloped terrain)
    add_quad_box(bm_ochre, cx1, cx1 + 4.4, -1.20, 0.20, -12.5, 12.5)
    add_quad_box(bm_ochre, cx1, cx1 + 2.4, 0.20, 0.55, -10.5, 10.5)


def add_through_platform_deck(bm_asphalt, bm_stone, bm_tactile, x0, x1, z0, z1, coping_edges=('neg', 'pos')):
    """Through-station asphalt + granite coping + white tactile platform with sloped ramps at BOTH ends."""
    add_platform_deck(bm_asphalt, bm_stone, bm_tactile, x0, x1, z0, z1, coping_edges=coping_edges, ramp_z0=True)
    # Matching east (+Z) through-station end ramp
    rl = 5.4
    top_y = PLATFORM_TOP_Y
    v0 = bm_asphalt.verts.new((x0, top_y, z1))
    v1 = bm_asphalt.verts.new((x1, top_y, z1))
    v2 = bm_asphalt.verts.new((x1, 0.05, z1 + rl))
    v3 = bm_asphalt.verts.new((x0, 0.05, z1 + rl))
    bm_asphalt.faces.new((v0, v3, v2, v1))
    add_quad_box(bm_stone, x0, x1, -0.65, 0.08, z1, z1 + rl)


def add_marmaray_arched_canopy_run(bm_steel, bm_glass, bm_lamp, x_col, x0, x1, z0, z1, pitch=12.0, skip_post_zs=()):
    """
    Crisp contemporary Marmaray arched brushed-steel & glass canopy bays over open through-platforms.
    Omits posts over kiosks/windbreaks (`skip_post_zs`) so zero steel columns bisect circulation!
    """
    y_base = PLATFORM_TOP_Y
    y_eave = PLATFORM_TOP_Y + 4.25
    y_crown = PLATFORM_TOP_Y + 5.15
    xc = 0.5 * (x0 + x1)
    hw = 0.5 * (x1 - x0)

    def arc_y(t):
        return y_eave + (y_crown - y_eave) * (1.0 - t * t)

    z = z0 + 4.0
    while z <= z1 - 2.0:
        skip_post = any(abs(z - sz) < 6.2 for sz in skip_post_zs)
        if not skip_post:
            # Sculpted brushed-steel Y-pier grounded at exact PLATFORM_TOP_Y = 0.96 m
            add_quad_box(bm_steel, x_col - 0.13, x_col + 0.13, y_base, y_eave - 0.95, z - 0.14, z + 0.14)
            add_beam_between(bm_steel, (x_col, y_eave - 1.05, z), (x0 + 0.45, y_eave + 0.10, z), 0.14, 0.16)
            add_beam_between(bm_steel, (x_col, y_eave - 1.05, z), (x1 - 0.45, y_eave + 0.10, z), 0.14, 0.16)
        # Arched steel transverse rib
        segs = 6
        for i in range(segs):
            t0 = -1.0 + 2.0 * (i / segs)
            t1 = -1.0 + 2.0 * ((i + 1) / segs)
            p0 = (xc + hw * t0, arc_y(t0), z)
            p1 = (xc + hw * t1, arc_y(t1), z)
            add_beam_between(bm_steel, p0, p1, 0.13, 0.16)
        # Recessed Marmaray linear LED strip
        add_quad_box(bm_lamp, xc - 0.10, xc + 0.10, y_crown - 0.22, y_crown - 0.12, z - 2.8, z + 2.8)
        z += pitch

    # Longitudinal brushed-steel eaves, spine purlins & translucent arched glass sheets
    add_beam_between(bm_steel, (x0, y_eave, z0), (x0, y_eave, z1), 0.14, 0.20)
    add_beam_between(bm_steel, (x1, y_eave, z0), (x1, y_eave, z1), 0.14, 0.20)
    add_beam_between(bm_steel, (xc, y_crown, z0), (xc, y_crown, z1), 0.16, 0.20)

    segs = 6
    for i in range(segs):
        t0 = -1.0 + 2.0 * (i / segs)
        t1 = -1.0 + 2.0 * ((i + 1) / segs)
        xa, xb = xc + hw * t0, xc + hw * t1
        ya, yb = arc_y(t0) + 0.08, arc_y(t1) + 0.08
        p0 = bm_glass.verts.new((xa, ya, z0))
        p1 = bm_glass.verts.new((xb, yb, z0))
        p2 = bm_glass.verts.new((xb, yb, z1))
        p3 = bm_glass.verts.new((xa, ya, z1))
        bm_glass.faces.new((p0, p3, p2, p1))


def build_marmaray_through_hall_and_platforms(
    arch, bm_asphalt, bm_plinth, bm_tactile, bm_steel, bm_glass, bm_lamp
):
    """
    Marmaray transcontinental through-station platforms & sculpted brushed-steel/glass arched hall:
      - 3 full-length through platforms (`Peron 1`, `Peron 2/3`, `Peron 4/5`) with ramps at BOTH ends,
        strictly NO buffer stop wall, 100% clear Track 1 (0.0 m) & Track 2 (-4.20 m) envelopes!
      - Central Arched Steel-and-Glass Through-Hall (`z in [-132, +42]`, `x in [-11.20, +7.60]`,
        springing at y = 7.40 m, crown at y = 11.40 m -> sits cleanly below Sirkeci's 13.2..28 m facade!).
      - Open-platform arched steel/glass canopy extensions west on Peron 1/2 and full length on Peron 4/5.
    """
    for p in arch['platforms']:
        add_through_platform_deck(
            bm_asphalt,
            bm_plinth,
            bm_tactile,
            float(p['leftMin']),
            float(p['leftMax']),
            float(p['alongMin']),
            float(p['alongMax']),
            coping_edges=tuple(p.get('copingEdges', ('neg', 'pos'))),
        )

    # --- Central Marmaray Arched Steel-and-Glass Through-Hall (`z = -132 .. +42 m`) ---
    # Bay ribs every 12.0 m (15 ribs across 174 m) -> skips pier legs inside Platform 2 kiosk at z = -64 m!
    bay_zs = [HALL_Z0 + i * 12.0 for i in range(15)]
    if bay_zs[-1] < HALL_Z1 - 0.5:
        bay_zs.append(HALL_Z1)

    segs = 10
    xc = 0.5 * (HALL_X_WEST + HALL_X_EAST)
    hw = 0.5 * (HALL_X_EAST - HALL_X_WEST)

    for bz in bay_zs:
        # Platform 2 centerline sculpted V-pier (x = -8.58 m, grounded at exact 0.96 m; skip inside z = -64 kiosk)
        if abs(bz - (-64.0)) > 6.5 and abs(bz - (-116.0)) > 4.2:
            add_quad_box(bm_steel, HALL_X_WEST - 0.18, HALL_X_WEST + 0.18, PLATFORM_TOP_Y, 4.35, bz - 0.20, bz + 0.20)
            # Sculpted Y/V-arms reaching both the main arch springing & outer Platform 2 cantilever
            add_beam_between(bm_steel, (HALL_X_WEST, 4.20, bz), (HALL_X_WEST + 1.15, marmaray_hall_arch_y(HALL_X_WEST + 1.15) - 0.25, bz), 0.18, 0.22)
            add_beam_between(bm_steel, (HALL_X_WEST, 4.20, bz), (HALL_X_OUTER + 0.35, marmaray_hall_arch_y(HALL_X_OUTER + 0.35) - 0.12, bz), 0.16, 0.20)
        # Platform 1 wall-edge steel pier (x = +7.40 m, grounded at exact 0.96 m; kept clear of headhouse portals)
        if bz < -54.0 or bz > 46.0 or abs(bz) > 6.0:
            add_quad_box(bm_steel, HALL_X_EAST - 0.16, HALL_X_EAST + 0.16, PLATFORM_TOP_Y, HALL_SPRING_Y + 0.10, bz - 0.16, bz + 0.16)
        # Outer cantilever rib over Platform 2 outer half (`-11.20 .. -8.58`)
        add_beam_between(
            bm_steel,
            (HALL_X_OUTER, marmaray_hall_arch_y(HALL_X_OUTER), bz),
            (HALL_X_WEST, HALL_SPRING_Y, bz),
            0.18,
            0.22,
        )
        # Main twin-chord arched steel box-truss spanning Track 2, Track 1 & Platform 1 (`-8.58 .. +7.40`, y >= 7.1 m!)
        prev_t = None
        prev_b = None
        for si in range(segs + 1):
            t = -1.0 + 2.0 * (si / segs)
            x = xc + hw * t
            yt = marmaray_hall_arch_y(x)
            yb = yt - 0.42
            pt_t = (x, yt, bz)
            pt_b = (x, yb, bz)
            if prev_t is not None:
                add_beam_between(bm_steel, prev_t, pt_t, 0.20, 0.20)
                add_beam_between(bm_steel, prev_b, pt_b, 0.16, 0.16)
            if 0 < si < segs and si % 2 == 0:
                add_beam_between(bm_steel, pt_b, pt_t, 0.10, 0.12)
            prev_t = pt_t
            prev_b = pt_b

    # Continuous longitudinal brushed-steel purlins & arched translucent glass cladding across the hall
    add_beam_between(bm_steel, (HALL_X_OUTER, marmaray_hall_arch_y(HALL_X_OUTER), HALL_Z0), (HALL_X_OUTER, marmaray_hall_arch_y(HALL_X_OUTER), HALL_Z1), 0.18, 0.24)
    add_beam_between(bm_steel, (HALL_X_WEST, HALL_SPRING_Y, HALL_Z0), (HALL_X_WEST, HALL_SPRING_Y, HALL_Z1), 0.20, 0.26)
    add_beam_between(bm_steel, (HALL_X_EAST, HALL_SPRING_Y, HALL_Z0), (HALL_X_EAST, HALL_SPRING_Y, HALL_Z1), 0.20, 0.26)

    # Outer cantilever glass sheet (`-11.20 .. -8.58`)
    v0 = bm_glass.verts.new((HALL_X_OUTER, marmaray_hall_arch_y(HALL_X_OUTER) + 0.08, HALL_Z0))
    v1 = bm_glass.verts.new((HALL_X_WEST, HALL_SPRING_Y + 0.08, HALL_Z0))
    v2 = bm_glass.verts.new((HALL_X_WEST, HALL_SPRING_Y + 0.08, HALL_Z1))
    v3 = bm_glass.verts.new((HALL_X_OUTER, marmaray_hall_arch_y(HALL_X_OUTER) + 0.08, HALL_Z1))
    bm_glass.faces.new((v0, v3, v2, v1))

    for si in range(segs):
        t0 = -1.0 + 2.0 * (si / segs)
        t1 = -1.0 + 2.0 * ((si + 1) / segs)
        xa, xb = xc + hw * t0, xc + hw * t1
        ya, yb = marmaray_hall_arch_y(xa) + 0.10, marmaray_hall_arch_y(xb) + 0.10
        p0 = bm_glass.verts.new((xa, ya, HALL_Z0))
        p1 = bm_glass.verts.new((xb, yb, HALL_Z0))
        p2 = bm_glass.verts.new((xb, yb, HALL_Z1))
        p3 = bm_glass.verts.new((xa, ya, HALL_Z1))
        bm_glass.faces.new((p0, p3, p2, p1))
        if si in (2, 5, 8):
            add_beam_between(bm_steel, (xa, ya - 0.16, HALL_Z0), (xa, ya - 0.16, HALL_Z1), 0.14, 0.18)

    # Open through-portal arched glass fanlight valance at BOTH west (`z = -132`) and east (`z = +42`) ends!
    # Stays strictly >= 7.40 m -> massive vertical clearance for approaching & departing trains!
    for pz in (HALL_Z0, HALL_Z1):
        add_beam_between(bm_steel, (HALL_X_WEST, HALL_SPRING_Y, pz), (HALL_X_EAST, HALL_SPRING_Y, pz), 0.24, 0.30)
        for si in range(segs):
            t0 = -1.0 + 2.0 * (si / segs)
            t1 = -1.0 + 2.0 * ((si + 1) / segs)
            xa, xb = xc + hw * t0, xc + hw * t1
            ya, yb = marmaray_hall_arch_y(xa), marmaray_hall_arch_y(xb)
            q0 = bm_glass.verts.new((xa, HALL_SPRING_Y, pz))
            q1 = bm_glass.verts.new((xb, HALL_SPRING_Y, pz))
            q2 = bm_glass.verts.new((xb, yb, pz))
            q3 = bm_glass.verts.new((xa, ya, pz))
            bm_glass.faces.new((q0, q1, q2, q3))
            if si in (2, 4, 6, 8):
                add_beam_between(bm_steel, (xa, HALL_SPRING_Y, pz), (xa, ya, pz), 0.10, 0.12)

    # Continuous linear Marmaray platform soffit luminaires over Peron 1 (+4.6 m) and Peron 2/3 (-8.58 m)
    for lx in (4.55, -8.58):
        ly = min(marmaray_hall_arch_y(lx) - 0.55, 8.85)
        for lz in range(-124, 40, 12):
            add_quad_box(bm_steel, lx - 0.18, lx + 0.18, ly + 0.08, ly + 0.20, lz - 2.6, lz + 2.6)
            add_quad_box(bm_lamp, lx - 0.12, lx + 0.12, ly, ly + 0.09, lz - 2.4, lz + 2.4)

    # --- Open-Platform Arched Steel-and-Glass Canopy Extensions (west of hall & Peron 4/5) ---
    add_marmaray_arched_canopy_run(bm_steel, bm_glass, bm_lamp, 4.70, 2.15, 7.25, -264.0, HALL_Z0, pitch=12.0, skip_post_zs=(-168.0, -206.0))
    add_marmaray_arched_canopy_run(bm_steel, bm_glass, bm_lamp, -8.58, -11.00, -6.15, -252.0, HALL_Z0, pitch=12.0, skip_post_zs=(-176.0, -210.0))
    add_marmaray_arched_canopy_run(bm_steel, bm_glass, bm_lamp, -21.44, -23.75, -19.12, -228.0, 28.0, pitch=14.0)


def build_furniture_and_signage(arch, bm_furn_iron, bm_glass, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock, bm_iron):
    """
    Marmaray escalator/underpass glass kiosks, windbreaks, dark-iron slatted benches, and Turkish
    TCDD/Marmaray hanging signs & clocks.
    ALL resting furniture inside `bm_furn_iron` starts at exact PLATFORM_TOP_Y = 0.960 m!
    """
    circ = arch.get('circulation', {})

    # 1. Marmaray Escalator / Underpass Glass Kiosks (exact minY == 0.960 m)
    for k in circ.get('underpassKiosks', []):
        add_underpass_kiosk(
            bm_furn_iron,
            bm_glass,
            bm_lamp,
            float(k['leftM']),
            float(k['alongM']),
            width_x=float(k.get('widthX', 2.4)),
            length_z=float(k.get('lengthZ', 10.0)),
        )

    # 2. Glazed Platform Windbreaks (exact minY == 0.960 m)
    for wb in circ.get('windbreaks', []):
        add_glass_windbreak(
            bm_furn_iron,
            bm_glass,
            float(wb['leftM']),
            float(wb['alongM']),
            length_z=float(wb.get('lengthZ', 5.4)),
            width_x=float(wb.get('widthX', 1.45)),
        )

    # 3. Dark-Iron Slatted Platform Benches (Peron 1, Peron 2/3, Peron 4/5 — clear of kiosks & windbreaks!)
    for bz in (-238.0, -188.0, -142.0, -94.0, -48.0, -22.0, 8.0, 28.0):
        add_slatted_bench(bm_furn_iron, 5.20, bz, yaw_deg=0.0)
    for bz in (-232.0, -194.0, -144.0, -90.0, -40.0, -16.0, 14.0, 30.0):
        add_slatted_bench(bm_furn_iron, -8.58, bz, yaw_deg=0.0)
    for bz in (-180.0, -100.0, -30.0, 14.0):
        add_slatted_bench(bm_furn_iron, -21.44, bz, yaw_deg=0.0)

    # 4. Turkish TCDD / Marmaray Hanging Signs — rods strictly clamped to exact local arch soffit!
    #    Window-facing (`facing='x'`) on Peron 1 (+X) at x=5.45, y=2.50 -> 100% uncropped in Car 02 window!
    p1_soffit_win = marmaray_hall_arch_y(5.45) - 0.12
    p1_soffit_x = marmaray_hall_arch_y(4.55) - 0.12
    for sz in (-42.0, -24.0, -8.4, 4.5, 18.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, 5.45, 2.50, sz, width=2.35, height=0.56, rod_top_y=p1_soffit_win, facing='x')

    #    Cross-platform (`facing='z'`) signs readable walking along Peron 1 & Peron 2/3 (strictly mid-bay!)
    for sz in (-30.0, 26.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, 4.55, 3.85, sz, width=2.55, height=0.62, rod_top_y=p1_soffit_x, facing='z')
    p2_soffit = marmaray_hall_arch_y(-8.58) - 0.12
    for sz in (-30.0, 6.0, 30.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, -8.58, 3.85, sz, width=2.45, height=0.60, rod_top_y=p2_soffit, facing='z')

    #    Open-platform west canopies: strictly mid-bay (`z = -150, -198`, posts at `-156, -144, -204, -192`)!
    open_soffit = PLATFORM_TOP_Y + 5.10
    for sz in (-150.0, -198.0):
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, 4.70, 3.82, sz, width=2.40, height=0.58, rod_top_y=open_soffit, facing='z')
        add_sbb_hanging_sign(bm_sign, uv_sign, bm_iron, -8.58, 3.82, sz, width=2.35, height=0.58, rod_top_y=open_soffit, facing='z')

    # 5. Double-Sided TCDD/Marmaray Station Clocks (rods strictly clamped to exact local arch soffit!)
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, 5.50, 2.38, -4.8, radius=0.36, rod_top_y=p1_soffit_win, facing='x')
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, 4.55, 3.85, 20.0, radius=0.45, rod_top_y=p1_soffit_x, facing='z')
    add_mondaine_clock(bm_clock, uv_clock, bm_iron, -8.58, 3.85, -6.0, radius=0.45, rod_top_y=p2_soffit, facing='z')


def create_sockets(root, arch):
    """Named socket_* Empties as the single coordinate source of truth for runtime wiring & CI."""
    sock_grp = make_group('station_sockets', (0.0, 0.0, 0.0), parent=root)

    # Signage sockets (TCDD Marmaray)
    make_socket('socket_sign_0', (4.55, 2.95, -1.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'tcdd_marmaray_sign'})
    make_socket('socket_sign_1', (4.55, 2.95, 14.5), rot_y=0.0, parent=sock_grp, extras={'kind': 'tcdd_marmaray_sign'})
    make_socket('socket_sign_2', (-8.58, 3.85, 6.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'tcdd_marmaray_sign'})

    # Clock sockets
    make_socket('socket_clock_0', (4.55, 3.05, -7.8), rot_y=0.0, parent=sock_grp, extras={'kind': 'tcdd_clock'})
    make_socket('socket_clock_1', (-8.58, 3.85, -6.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'tcdd_clock'})

    # Permanent 2-PointLight canopy pool sockets (strictly <= 2!)
    make_socket('socket_canopy_light_0', (4.55, 5.20, -6.0), parent=sock_grp, extras={'kind': 'canopy_light'})
    make_socket('socket_canopy_light_1', (-8.58, 5.20, 8.0), parent=sock_grp, extras={'kind': 'canopy_light'})

    # Permanent 4-instance animated traveler pool sockets (exact PLATFORM_TOP_Y = 0.960 m!)
    # 3 visible directly outside Car 01/02 left (+X) window on Peron 1 + 1 on central island Peron 2/3
    make_socket('socket_traveler_0', (3.65, PLATFORM_TOP_Y, -12.0), rot_y=-1.48, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_1', (4.20, PLATFORM_TOP_Y, 3.5), rot_y=-1.62, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_2', (3.85, PLATFORM_TOP_Y, 18.5), rot_y=-1.30, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_3', (-7.45, PLATFORM_TOP_Y, -4.0), rot_y=1.45, parent=sock_grp, extras={'kind': 'traveler'})

    # Overall hero bounds corners
    hb = arch['heroBoundsLocal']
    make_socket('socket_ground_footprint_0', (hb['leftMinM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_1', (hb['leftMaxM'], 0.0, hb['alongMinM']), parent=sock_grp)
    make_socket('socket_ground_footprint_2', (hb['leftMaxM'], 0.0, hb['alongMaxM']), parent=sock_grp)
    make_socket('socket_ground_footprint_3', (hb['leftMinM'], 0.0, hb['alongMaxM']), parent=sock_grp)

    # Precise multi-box OSM exclusion sockets (preserves surrounding Eminönü/Sirkeci blocks & 48 m skyline tower!)
    for bi, box in enumerate(arch.get('excludeBoxes', [])):
        tag = str(box.get('name', f'box{bi}')).replace('-', '_')
        l0, l1 = float(box['leftMin']), float(box['leftMax'])
        a0, a1 = float(box['alongMin']), float(box['alongMax'])
        make_socket(f'socket_exclude_{tag}_0', (l0, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_1', (l1, 0.0, a0), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_2', (l1, 0.0, a1), parent=sock_grp)
        make_socket(f'socket_exclude_{tag}_3', (l0, 0.0, a1), parent=sock_grp)


def build_istanbul_marmaray(out_path):
    with open(ARCH_PATH, 'r', encoding='utf-8') as f:
        arch = json.load(f)

    reset_scene()
    mats = get_station_materials()
    root = make_group('IstanbulMarmaray_Tier1_HeroRoot')
    grp_struct = make_group('hero_structure', parent=root)
    grp_detail = make_group('hero_detail', parent=root)

    # Pre-bucketed bmeshes -> 12 draw calls total (<= 12 CI cap, 0 embedded textures!)
    bm_brick = bmesh.new()     # Sirkeci Orientalist crimson-terracotta brick bands
    bm_cream = bmesh.new()     # Warm cream-ivory Ottoman limestone courses
    bm_ochre = bmesh.new()     # Carved ochre stone horseshoe archivolts, rose rings, string courses & steps
    bm_plinth = bmesh.new()    # Dressed Anatolian granite plinths, coping & Sirkeci Gar Meydanı paving
    bm_asphalt = bmesh.new()   # Dark poured-asphalt through-platform decks
    bm_slate = bmesh.new()     # Dark zinc-slate Orientalist bulbous turret domes & overhanging Ottoman roofs
    bm_steel = bmesh.new()     # Crisp contemporary brushed-steel Marmaray arched hall ribs, V-piers & canopies
    bm_iron = bmesh.new()      # Ornate iron rose-window tracery, portal mullions, turret finials & hanging rods
    bm_glass = bmesh.new()     # Marmaray arched hall skylight glass, open canopy glass, windbreak & escalator glass
    bm_win = bmesh.new()       # Warm-lit amber stained-glass horseshoe windows & rose-window medallions
    bm_lamp = bmesh.new()      # Linear Marmaray soffit LEDs & escalator stairwell luminaires
    bm_tactile = bmesh.new()   # Crisp white platform tactile edge strips

    # Detail furniture & live CanvasTexture meshes (strictly minY == 0.960 m for furniture!)
    bm_furn_iron = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.verify()

    build_sirkeci_orientalist_headhouse(
        arch, bm_brick, bm_cream, bm_ochre, bm_plinth, bm_slate, bm_iron, bm_win, bm_clock, uv_clock
    )
    build_marmaray_through_hall_and_platforms(
        arch, bm_asphalt, bm_plinth, bm_tactile, bm_steel, bm_glass, bm_lamp
    )
    build_furniture_and_signage(
        arch, bm_furn_iron, bm_glass, bm_lamp, bm_sign, uv_sign, bm_clock, uv_clock, bm_iron
    )

    # Merge crimson brick, cream stone, carved ochre & granite plinths into ONE vertex-colored sandstone_warm mesh!
    # Wire ShaderNodeVertexColor into `sandstone_warm` so Blender 5.3's glTF exporter writes actual COLOR_0 values!
    stone_mat = mats['sandstone_warm']
    if stone_mat.node_tree:
        nt = stone_mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf is not None:
            vc_node = nt.nodes.new('ShaderNodeVertexColor')
            vc_node.layer_name = 'Col'
            nt.links.new(vc_node.outputs['Color'], bsdf.inputs['Base Color'])

    pal = arch['headhouse']['palette']
    bm_masonry = merge_bmeshes_with_colors([
        (bm_brick, _hex_to_srgb_rgba(pal['crimsonBrickHex'], (0.71, 0.19, 0.16, 1.0))),
        (bm_cream, _hex_to_srgb_rgba(pal['creamStoneHex'], (0.98, 0.95, 0.88, 1.0))),
        (bm_ochre, _hex_to_srgb_rgba(pal['carvedOchreHex'], (0.85, 0.75, 0.56, 1.0))),
        (bm_plinth, _hex_to_srgb_rgba(pal['granitePlinthHex'], (0.50, 0.49, 0.46, 1.0))),
    ])

    # Finalize structural meshes (9 draw calls)
    stone_obj = finish_bm_mesh('headhouse_and_plinth_stone', bm_masonry, stone_mat, grp_struct, uv_scale=0.35)
    if stone_obj is not None and len(stone_obj.data.color_attributes) > 0:
        stone_obj.data.color_attributes[0].name = 'Col'
        stone_obj.data.color_attributes.active_color_index = 0
        stone_obj.data.color_attributes.render_color_index = 0
    finish_bm_mesh('platforms_asphalt', bm_asphalt, mats['asphalt_platform'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('sirkeci_domes_and_roofs_slate', bm_slate, mats['roof_slate'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('marmaray_hall_steel', bm_steel, mats['steel_brushed'], grp_struct, uv_scale=0.45)
    finish_bm_mesh('sirkeci_trim_and_rods_iron', bm_iron, mats['iron_dark'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('marmaray_hall_and_canopies_glass', bm_glass, mats['glass_canopy'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('headhouse_orientalist_windows_glow', bm_win, mats['window_glow'], grp_struct, uv_scale=0.40)
    finish_bm_mesh('marmaray_hall_and_canopy_luminaires', bm_lamp, mats['lamp_glow'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('platforms_safety_tactile', bm_tactile, mats['safety_tactile'], grp_struct, uv_scale=0.50)

    # Finalize detail furniture & live CanvasTexture meshes (3 draw calls -> 12 draw calls total!)
    finish_bm_mesh('furniture_benches_kiosks', bm_furn_iron, mats['iron_dark'], grp_detail, uv_scale=0.60)
    finish_bm_mesh('tcdd_marmaray_station_signs', bm_sign, mats['sign_board'], grp_detail, uv_mode='keep')
    finish_bm_mesh('tcdd_marmaray_station_clocks', bm_clock, mats['clock_face'], grp_detail, uv_mode='keep')

    create_sockets(root, arch)
    export_glb(out_path, merge_by_material=False)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.abspath(
        os.path.join(_BLENDER_DIR, '..', '..', '..', 'public', 'stations', 'istanbul-marmaray.hero.glb')
    )
    build_istanbul_marmaray(out)
