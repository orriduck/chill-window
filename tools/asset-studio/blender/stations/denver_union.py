"""Denver Union Station (DEN) — 1914 Gove & Walsh Beaux-Arts Headhouse + 2014 SOM Swooping White PTFE Train Hall Canopy.

Photo-verified against Wikimedia Commons (File:Denver_union_station.jpg & Denver Union Station Train Hall):
  - 1914 Beaux-Arts headhouse (1701 Wynkoop St, OSM way/25650822) on the SE (-X / right) side:
    central 24 m tall cream Colorado limestone Great Hall pavilion with three monumental triple-story
    arched windows on both Wynkoop St and trackside facades, paired classical pilasters, dentil frieze,
    projecting cornice, rooftop parapet balustrade, central sculpted arched rooftop clock pediment,
    illuminated bronze/iron entry marquees, and flanking 3-story warm buff-brick & limestone wings
    (total length ~156 m along track, depth ~53 m).
  - Iconic 2014 SOM (Skidmore, Owings & Merrill) open-air Train Hall Canopy spanning over the tracks
    and concourse: twin-wing swooping white PTFE tensile-fabric vaults rising to ~20.5 m at the north
    and south prows and dipping gracefully to ~9.4 m at the central open-air saddle, carried on 11
    tubular brushed-steel arch ribs anchored strictly clear of Track 1 & Track 2 swept envelopes.
  - Concrete Amtrak island platform (x in [-7.08, -1.68], z in [-154, +48]) & outer train-hall concourse
    (x in [-46.5, -10.55]) with yellow tactile safety edges, slatted benches, and Amtrak Denver signage.

Coordinate convention (even station #142, platformSideInGame = -1 / right):
  +Z = along (NE departure bearing 43.4 deg toward Commerce City / Hudson / Fort Morgan)
  +X = left  (NW side toward Wewatta St / South Platte River)
  -X = right (SE side toward Wynkoop St / LoDo / Downtown Denver skyscrapers)
  Track 1 swept envelope: x in [-1.62, +1.62], y in [0.05, 5.80]
  Track 2 swept envelope (even station): x in [-10.38, -7.14], y in [0.05, 5.80]

Material audit (12 draw calls <= 12 cap, 100% bound in StationBuilder.ts bindHeroStationGlb — zero Play-Doh fallback):
  1. asphalt_platform  -> heroAsphaltMat
  2. safety_tactile    -> heroTactileMat
  3. du_limestone      -> heroLimestoneMat (*_limestone — warm Beaux-Arts cream limestone headhouse & plinth)
  4. du_ptfe_concrete  -> heroLimestoneMat (*_concrete  — crisp white 2014 SOM PTFE tensile canopy membrane & concourse)
  5. du_brick          -> heroBrickMat     (*_brick     — warm buff-tan historic flanking wings)
  6. iron_dark         -> heroIronMat      (Beaux-Arts window frames, marquees, roof trim, lamps)
  7. steel_brushed     -> heroSteelMat     (SOM tubular steel arch ribs, tension ties, Amtrak sign frames)
  8. window_glow       -> heroWindowMat    (triple Great Hall arched windows & wing windows)
  9. lamp_glow         -> lampBulbMat      (marquee & canopy luminaires + illuminated signage strips)
 10. clock_face        -> clockMat         (central Beaux-Arts rooftop pediment clock)
 11. platform_bench    -> heroIronMat      (iron_dark furniture mesh seated strictly at y = 0.960 m)
 12. sign_board        -> signMat          (Amtrak Denver, CO · Union Station platform signs)
"""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (
    PLATFORM_TOP_Y,
    add_beam_between,
    add_platform_deck,
    add_platform_hanging_sign,
    add_quad_box as box,
    add_slatted_bench,
    export_glb,
    finish_bm_mesh,
    get_station_materials,
    make_group,
    make_pbr_material,
    reset_scene,
)
from station_tier2 import create_tier2_sockets


def add_cylinder_col(bm, cx, cz, y0, y1, r=0.45, segs=10):
    r0 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y0, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    r1 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y1, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm.faces.new(tuple(reversed(r0)))
    bm.faces.new(tuple(r1))


def add_uv_quad(bm, uv_layer, p0, p1, p2, p3, uvs=((0.0, 1.0), (0.0, 0.0), (1.0, 0.0), (1.0, 1.0))):
    verts = [bm.verts.new(p) for p in (p0, p1, p2, p3)]
    face = bm.faces.new(verts)
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv


def add_arched_great_window(bm_stone, bm_iron, bm_glass, face_x, zc, y_sill, w, h_rect, arch_r, normal_sign):
    """Monumental Beaux-Arts arched Great Hall window with stone architrave, keystone & dark iron muntins."""
    hw = w * 0.5
    s = normal_sign
    # Recessed stone surround pilasters & sill
    xa, xb = min(face_x - s * 0.08, face_x + s * 0.34), max(face_x - s * 0.08, face_x + s * 0.34)
    box(bm_stone, xa, xb, y_sill - 0.35, y_sill + 0.08, zc - hw - 0.55, zc + hw + 0.55)
    box(bm_stone, xa, xb, y_sill, y_sill + h_rect, zc - hw - 0.45, zc - hw + 0.05)
    box(bm_stone, xa, xb, y_sill, y_sill + h_rect, zc + hw - 0.05, zc + hw + 0.45)

    # Lower rectangular glazing + mullions
    ga, gb = min(face_x + s * 0.04, face_x + s * 0.14), max(face_x + s * 0.04, face_x + s * 0.14)
    box(bm_glass, ga, gb, y_sill + 0.08, y_sill + h_rect, zc - hw + 0.08, zc + hw - 0.08)
    ma, mb = min(face_x + s * 0.08, face_x + s * 0.22), max(face_x + s * 0.08, face_x + s * 0.22)
    for dz in (-hw * 0.5, 0.0, hw * 0.5):
        box(bm_iron, ma, mb, y_sill + 0.08, y_sill + h_rect + arch_r * 0.85, zc + dz - 0.06, zc + dz + 0.06)
    for fy in (y_sill + h_rect * 0.28, y_sill + h_rect * 0.56, y_sill + h_rect * 0.84, y_sill + h_rect):
        box(bm_iron, ma, mb, fy - 0.07, fy + 0.07, zc - hw + 0.04, zc + hw - 0.04)

    # Semicircular arched upper glazing & carved stone voussoir arch surround (10 segments)
    y_spring = y_sill + h_rect
    segs = 10
    for k in range(segs):
        a0 = math.pi * k / segs
        a1 = math.pi * (k + 1) / segs
        am = 0.5 * (a0 + a1)
        z0 = zc - arch_r * math.cos(a0)
        y0 = y_spring + arch_r * math.sin(a0)
        z1 = zc - arch_r * math.cos(a1)
        y1 = y_spring + arch_r * math.sin(a1)
        # Glass wedge quad (approximated via chord segment strip from center)
        g_out = face_x + s * 0.11
        p_c = (g_out, y_spring, zc)
        p_a = (g_out, y0, z0)
        p_b = (g_out, y1, z1)
        if s > 0:
            bm_glass.faces.new((bm_glass.verts.new(p_c), bm_glass.verts.new(p_a), bm_glass.verts.new(p_b)))
        else:
            bm_glass.faces.new((bm_glass.verts.new(p_c), bm_glass.verts.new(p_b), bm_glass.verts.new(p_a)))
        # Stone arch surround rib
        add_beam_between(bm_stone, (face_x + s * 0.22, y0, z0), (face_x + s * 0.22, y1, z1), 0.42, 0.48)
        # Keystone at crown
        if k == segs // 2:
            box(bm_stone, min(face_x, face_x + s * 0.52), max(face_x, face_x + s * 0.52),
                y_spring + arch_r - 0.30, y_spring + arch_r + 0.65, zc - 0.42, zc + 0.42)
        _ = am


def build_beaux_arts_headhouse(bm_lime, bm_brick, bm_iron, bm_glass, bm_lamp, bm_clock, uv_clock):
    """1914 Gove & Walsh Beaux-Arts Denver Union Station headhouse on the SE (-X) side (OSM way/25650822)."""
    # 1. Deep continuous foundation plinth plunging -2.6 m below railhead across entire headhouse & concourse
    box(bm_lime, -100.5, -46.5, -2.6, 1.05, -83.5, 74.5)

    # 2. Central 1914 Beaux-Arts Great Hall Pavilion (x in [-99.0, -47.0], z in [-34.5, +28.5], y = 24.0 m!)
    box(bm_lime, -98.5, -47.5, 1.05, 22.8, -34.0, 28.0)
    # Rusticated lower stone water-table & ground-floor arcade plinth (y = 1.05..6.0 m)
    box(bm_lime, -99.1, -46.9, 1.05, 5.8, -34.6, 28.6)
    # Heavy classical entablature, dentil cornice & rooftop parapet balustrade (y = 20.6..24.4 m)
    box(bm_lime, -99.3, -46.7, 20.6, 21.6, -34.8, 28.8)
    box(bm_lime, -99.8, -46.2, 21.6, 22.5, -35.4, 29.4)
    box(bm_lime, -99.2, -46.8, 22.5, 24.2, -34.6, 28.6)
    # Dark roof slab tucked behind parapet
    box(bm_iron, -97.8, -48.2, 22.7, 23.2, -33.4, 27.4)

    # Corner projecting Beaux-Arts classical pavilions with paired pilasters (on both trackside -47.5 & Wynkoop -98.5)
    for za, zb in ((-34.6, -21.0), (15.0, 28.6)):
        box(bm_lime, -99.4, -46.6, 1.05, 24.6, za, zb)
        box(bm_lime, -100.0, -46.0, 22.0, 22.9, za - 0.5, zb + 0.5)
        for zp in (za + 1.8, za + 4.4, zb - 4.4, zb - 1.8):
            box(bm_lime, -47.2, -45.8, 5.8, 20.8, zp - 0.55, zp + 0.55)
            box(bm_lime, -100.2, -98.8, 5.8, 20.8, zp - 0.55, zp + 0.55)
        # Framed decorative niche / tall classical window on corner piers
        zm = 0.5 * (za + zb)
        for fx, s in ((-46.6, 1.0), (-99.4, -1.0)):
            box(bm_glass, min(fx, fx + s * 0.14), max(fx, fx + s * 0.14), 8.2, 16.5, zm - 1.6, zm + 1.6)
            box(bm_iron, min(fx, fx + s * 0.20), max(fx, fx + s * 0.20), 12.2, 12.5, zm - 1.65, zm + 1.65)
            box(bm_glass, min(fx, fx + s * 0.14), max(fx, fx + s * 0.14), 1.8, 4.9, zm - 2.2, zm + 2.2)

    # 3 Monumental Triple-Story Arched Great Hall Windows on BOTH Trackside (-47.5, +X) & Wynkoop St (-98.5, -X)!
    for zc in (-13.0, -3.0, 7.0):
        add_arched_great_window(bm_lime, bm_iron, bm_glass, -47.5, zc, y_sill=6.8, w=5.6, h_rect=8.2, arch_r=2.8, normal_sign=1.0)
        add_arched_great_window(bm_lime, bm_iron, bm_glass, -98.5, zc, y_sill=6.8, w=5.6, h_rect=8.2, arch_r=2.8, normal_sign=-1.0)
        # Ground-floor arched entry doorways under each bay
        for fx, s in ((-46.9, 1.0), (-99.1, -1.0)):
            box(bm_glass, min(fx, fx + s * 0.14), max(fx, fx + s * 0.14), 1.2, 4.8, zc - 2.1, zc + 2.1)
            box(bm_iron, min(fx, fx + s * 0.20), max(fx, fx + s * 0.20), 1.2, 4.9, zc - 2.25, zc - 2.05)
            box(bm_iron, min(fx, fx + s * 0.20), max(fx, fx + s * 0.20), 1.2, 4.9, zc + 2.05, zc + 2.25)

    # Paired classical pilasters separating the 3 Great Hall arches
    for zp in (-18.0, -8.0, 2.0, 12.0):
        box(bm_lime, -47.7, -46.2, 5.8, 20.8, zp - 0.65, zp + 0.65)
        box(bm_lime, -99.8, -98.3, 5.8, 20.8, zp - 0.65, zp + 0.65)

    # Iconic Central Beaux-Arts Rooftop Clock Pediment (z = -3.0, y = 24.0..27.6 m) facing BOTH trackside & Wynkoop St!
    zc_clk = -3.0
    box(bm_lime, -99.4, -46.6, 24.0, 26.8, zc_clk - 5.2, zc_clk + 5.2)
    box(bm_lime, -99.7, -46.3, 26.6, 27.6, zc_clk - 3.4, zc_clk + 3.4)
    # Scroll volutes flanking clock pediment
    for dz in (-5.8, 5.8):
        box(bm_lime, -99.2, -46.8, 24.0, 25.5, zc_clk + dz - 1.1, zc_clk + dz + 1.1)
    # Glowing circular-framed Beaux-Arts rooftop clocks on BOTH facades (+X trackside & -X Wynkoop)
    clk_y, clk_r = 25.55, 1.55
    for fx, s in ((-46.45, 1.0), (-99.55, -1.0)):
        box(bm_iron, min(fx - s * 0.15, fx + s * 0.15), max(fx - s * 0.15, fx + s * 0.15),
            clk_y - clk_r - 0.18, clk_y + clk_r + 0.18, zc_clk - clk_r - 0.18, zc_clk + clk_r + 0.18)
        cx = fx + s * 0.18
        if s > 0:
            add_uv_quad(bm_clock, uv_clock,
                        (cx, clk_y + clk_r, zc_clk + clk_r),
                        (cx, clk_y - clk_r, zc_clk + clk_r),
                        (cx, clk_y - clk_r, zc_clk - clk_r),
                        (cx, clk_y + clk_r, zc_clk - clk_r))
        else:
            add_uv_quad(bm_clock, uv_clock,
                        (cx, clk_y + clk_r, zc_clk - clk_r),
                        (cx, clk_y - clk_r, zc_clk - clk_r),
                        (cx, clk_y - clk_r, zc_clk + clk_r),
                        (cx, clk_y + clk_r, zc_clk + clk_r))

    # Projecting Iron/Glass Beaux-Arts Entry Marquees & Illuminated "UNION STATION" Sign Strip on both sides
    for x0, x1, lx in ((-47.2, -42.6, -42.55), (-103.4, -98.8, -103.45)):
        box(bm_iron, x0, x1, 5.15, 5.65, -34.2, 28.2)
        box(bm_lamp, lx - 0.08, lx + 0.08, 5.28, 5.56, -15.0, 9.0)
        # Diagonal wrought-iron tie rods supporting the marquee
        for zt in (-30.0, -20.0, -10.0, 0.0, 10.0, 20.0):
            ax = -47.2 if x0 > -60 else -98.8
            bx = -43.0 if x0 > -60 else -103.0
            add_beam_between(bm_iron, (ax, 8.6, zt), (bx, 5.65, zt), 0.10, 0.10)
            # Warm marquee soffit downlights
            mx = 0.5 * (x0 + x1)
            box(bm_lamp, mx - 0.35, mx + 0.35, 5.05, 5.16, zt - 0.35, zt + 0.35)

    # 3. Flanking 3-Story Historic Buff-Brick & Limestone Wings (South [-82.5..-34.5] & North [+28.5..+73.5], x in [-73.0..-47.5])
    for za, zb in ((-82.5, -34.5), (28.5, 73.5)):
        box(bm_lime, -73.6, -47.0, 1.05, 4.6, za, zb)
        box(bm_brick, -73.0, -47.5, 4.6, 14.4, za + 0.3, zb - 0.3)
        box(bm_lime, -73.5, -47.0, 14.0, 15.1, za, zb)
        box(bm_iron, -72.6, -47.9, 15.1, 15.6, za + 0.4, zb - 0.4)
        # Rhythmic 3-story wing windows along both trackside (-47.5) and Wynkoop (-73.0) elevations
        span = zb - za
        n_win = max(6, int(span / 5.4))
        for k in range(n_win):
            zc = za + 3.0 + k * ((span - 6.0) / max(1, n_win - 1))
            for fx, s in ((-47.5, 1.0), (-73.0, -1.0)):
                for wy0, wy1 in ((1.8, 4.0), (5.8, 8.5), (10.0, 12.7)):
                    box(bm_glass, min(fx, fx + s * 0.12), max(fx, fx + s * 0.12), wy0, wy1, zc - 0.92, zc + 0.92)
                    box(bm_lime, min(fx, fx + s * 0.22), max(fx, fx + s * 0.22), wy0 - 0.16, wy0 + 0.04, zc - 1.05, zc + 1.05)
                    box(bm_lime, min(fx, fx + s * 0.20), max(fx, fx + s * 0.20), wy1, wy1 + 0.20, zc - 1.02, zc + 1.02)


def som_canopy_y(x: float, z: float) -> float:
    """Analytical height of the 2014 SOM swooping twin-wing PTFE Train Hall Canopy (strictly >= 8.2 m over tracks!)."""
    # Center saddle at z = -14.0 m, swooping upward toward z = -86 m and z = +46 m!
    u_z = (z - (-14.0)) / 66.0  # roughly [-1.1, +0.9]
    z_lift = 9.4 * (u_z * u_z)  # dips in middle, flares dramatically up to ~19.5 m at north & south prows!
    # Cross-track arch profile peaking over platforms/tracks around x = -18 m
    u_x = (x - (-18.0)) / 24.5  # [-1.0 at -42.5, +1.0 at +6.5]
    x_arch = 3.2 * max(0.0, 1.0 - 0.85 * u_x * u_x)
    return 8.6 + x_arch + z_lift


def build_som_train_hall_canopy(bm_ptfe, bm_steel, bm_conc, bm_lamp):
    """Iconic 2014 SOM Swooping White PTFE Tensile-Fabric Train Hall Canopy spanning tracks & concourse."""
    # Canopy span: x in [-42.0, +6.5] (48.5 m wide!), z in [-86.0, +44.0] (130 m long!)
    # Every vertex sits >= 8.6 m above railhead -> 100% clear of Track 1 & Track 2 swept envelopes (y <= 5.80 m)!
    xs = [-42.0 + i * (48.5 / 12.0) for i in range(13)]
    zs = [-86.0 + j * (130.0 / 12.0) for j in range(13)]
    thick = 0.28

    top_grid = []
    bot_grid = []
    for z in zs:
        t_row = []
        b_row = []
        for x in xs:
            y = som_canopy_y(x, z)
            t_row.append(bm_ptfe.verts.new((x, y + thick, z)))
            b_row.append(bm_ptfe.verts.new((x, y, z)))
        top_grid.append(t_row)
        bot_grid.append(b_row)

    nx = len(xs) - 1
    nz = len(zs) - 1
    for j in range(nz):
        for i in range(nx):
            # Central open-air oculus cut-out over the middle 2 bays (classic SOM Denver Train Hall open sky slot!)
            if 5 <= j <= 6 and 4 <= i <= 7:
                continue
            bm_ptfe.faces.new((top_grid[j][i], top_grid[j + 1][i], top_grid[j + 1][i + 1], top_grid[j][i + 1]))
            bm_ptfe.faces.new((bot_grid[j][i], bot_grid[j][i + 1], bot_grid[j + 1][i + 1], bot_grid[j + 1][i]))
    # Edge skirts on +/-X and +/-Z boundaries for clean solid visual thickness
    for j in range(nz):
        bm_ptfe.faces.new((bot_grid[j][0], bot_grid[j + 1][0], top_grid[j + 1][0], top_grid[j][0]))
        bm_ptfe.faces.new((bot_grid[j][nx], top_grid[j][nx], top_grid[j + 1][nx], bot_grid[j + 1][nx]))
    for i in range(nx):
        bm_ptfe.faces.new((bot_grid[0][i], top_grid[0][i], top_grid[0][i + 1], bot_grid[0][i + 1]))
        bm_ptfe.faces.new((bot_grid[nz][i], bot_grid[nz][i + 1], top_grid[nz][i + 1], top_grid[nz][i]))

    # 11 Curved Tubular Brushed-Steel Arch Ribs (running across X) + longitudinal purlins
    for j in range(0, len(zs)):
        z = zs[j]
        for i in range(nx):
            p0 = (xs[i], som_canopy_y(xs[i], z) - 0.14, z)
            p1 = (xs[i + 1], som_canopy_y(xs[i + 1], z) - 0.14, z)
            add_beam_between(bm_steel, p0, p1, 0.34, 0.42)
        # Angled V-pier steel supports strictly outside Track 1 (+1.62) & Track 2 (-10.38..-7.14)!
        # Anchored at: x = +6.2 (NW walkway), x = -12.6 (SE concourse edge), x = -41.6 (headhouse plaza edge)
        if j % 2 == 0:
            for px_base, px_top in ((6.2, 5.8), (-12.6, -13.0), (-41.6, -41.2)):
                y_top = som_canopy_y(px_top, z) - 0.16
                # Concrete pedestal plunging below platform
                box(bm_conc, px_base - 0.42, px_base + 0.42, -0.8, 1.35, z - 0.42, z + 0.42)
                # Brushed-steel V-strut rising to arch rib
                add_beam_between(bm_steel, (px_base, 1.35, z), (px_top, y_top, z - 1.2 if j > 0 else z), 0.32, 0.32)
                add_beam_between(bm_steel, (px_base, 1.35, z), (px_top, y_top, z + 1.2 if j < len(zs) - 1 else z), 0.32, 0.32)
        # Linear LED canopy soffit strips over the island platform (x = -4.38)
        if j < nz:
            zm = 0.5 * (zs[j] + zs[j + 1])
            yl = som_canopy_y(-4.38, zm) - 0.24
            box(bm_lamp, -4.65, -4.10, yl - 0.08, yl + 0.04, zm - 3.6, zm + 3.6)

    # Longitudinal steel edge beams & oculus ring beams
    for ix in (0, 4, 8, nx):
        x = xs[ix]
        for j in range(nz):
            p0 = (x, som_canopy_y(x, zs[j]) - 0.12, zs[j])
            p1 = (x, som_canopy_y(x, zs[j + 1]) - 0.12, zs[j + 1])
            add_beam_between(bm_steel, p0, p1, 0.26, 0.28)


def build_platforms_and_furniture(bm_plat, bm_conc, bm_tact, bm_iron, bm_steel, bm_lamp, bm_bench, bm_sign, uv_sign):
    """Player island platform [-7.08..-1.68] + outer train-hall concourse [-46.8..-10.55] + Amtrak signage & benches."""
    # 1. Player Island Platform 0 (between Track 1 [0] & Track 2 [-8.76]; terminates at z = +48 m before Track 2 S-curve!)
    add_platform_deck(bm_plat, bm_conc, bm_tact, -7.08, -1.68, -154.0, 48.0, ("pos", "neg"), ramp_z0=False)

    # 2. Broad Train Hall Concourse & Outer Platform (x in [-46.8, -10.55], z in [-148.0, +76.0], strictly clear of Track 2 -10.38!)
    box(bm_conc, -46.8, -10.55, -1.8, PLATFORM_TOP_Y, -148.0, 76.0)
    # Yellow tactile safety edge along Track 2 outer edge (x = -10.95..-10.60)
    box(bm_tact, -10.95, -10.58, PLATFORM_TOP_Y - 0.01, PLATFORM_TOP_Y + 0.015, -146.0, 48.0)

    # 3. Slim open-platform shelter posts & cobra luminaires on south island platform outside SOM canopy (-148..-92 m)
    xc = -4.38
    for zp in (-142.0, -124.0, -106.0, -90.0):
        add_cylinder_col(bm_steel, xc, zp, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 4.8, r=0.11, segs=8)
        box(bm_iron, xc - 0.95, xc + 0.95, PLATFORM_TOP_Y + 4.72, PLATFORM_TOP_Y + 4.88, zp - 0.18, zp + 0.18)
        box(bm_lamp, xc - 0.85, xc + 0.85, PLATFORM_TOP_Y + 4.64, PLATFORM_TOP_Y + 4.73, zp - 0.12, zp + 0.12)

    # 4. Slatted platform benches strictly seated at y = PLATFORM_TOP_Y (0.960 m)
    for zp in (-134.0, -112.0, -76.0, -48.0, -20.0, 8.0, 32.0):
        add_slatted_bench(bm_bench, xc, zp)

    # 5. Amtrak "Denver · Union Station" double-sided hanging/post platform signs (disjoint bays)
    for sz in (-130.0, -64.0, -34.0, -4.0, 22.0):
        # Twin brushed-steel posts rising from concrete platform
        for dz in (-1.20, 1.20):
            add_cylinder_col(bm_steel, -3.15, sz + dz, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 2.85, r=0.06, segs=8)
        add_platform_hanging_sign(bm_sign, uv_sign, bm_iron, -3.15, PLATFORM_TOP_Y + 2.35, sz,
                                  width=2.45, height=0.62, rod_top_y=PLATFORM_TOP_Y + 2.85, facing="x")
    for sz in (-80.0, 12.0, 38.0):
        for dx in (-1.15, 1.15):
            add_cylinder_col(bm_steel, xc + dx, sz, PLATFORM_TOP_Y, PLATFORM_TOP_Y + 2.95, r=0.06, segs=8)
        add_platform_hanging_sign(bm_sign, uv_sign, bm_iron, xc, PLATFORM_TOP_Y + 2.45, sz,
                                  width=2.35, height=0.60, rod_top_y=PLATFORM_TOP_Y + 2.95, facing="z")


def build(out_path: str):
    reset_scene()
    root = make_group("DenverUnionStation")
    mats = get_station_materials()
    mats["du_limestone"] = make_pbr_material("du_limestone", "#dfd2bc", roughness=0.82)
    mats["du_ptfe_concrete"] = make_pbr_material("du_ptfe_concrete", "#f2efe8", roughness=0.72)
    mats["du_brick"] = make_pbr_material("du_brick", "#bfa078", roughness=0.84)

    bm_plat = bmesh.new()
    bm_tact = bmesh.new()
    bm_lime = bmesh.new()
    bm_ptfe = bmesh.new()
    bm_brick = bmesh.new()
    bm_iron = bmesh.new()
    bm_steel = bmesh.new()
    bm_glass = bmesh.new()
    bm_lamp = bmesh.new()
    bm_clock = bmesh.new()
    uv_clock = bm_clock.loops.layers.uv.verify()
    bm_bench = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    build_beaux_arts_headhouse(bm_lime, bm_brick, bm_iron, bm_glass, bm_lamp, bm_clock, uv_clock)
    build_som_train_hall_canopy(bm_ptfe, bm_steel, bm_lime, bm_lamp)
    build_platforms_and_furniture(bm_plat, bm_lime, bm_tact, bm_iron, bm_steel, bm_lamp, bm_bench, bm_sign, uv_sign)

    assert min(v.co.y for v in bm_lime.verts) <= -1.0, "Headhouse plinth must plunge <= -1.0 m"

    # Exactly 12 draw calls (<= 12 static hero limit, 100% bound in bindHeroStationGlb):
    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("denver_headhouse_limestone", bm_lime, mats["du_limestone"], root, uv_scale=1.0)
    finish_bm_mesh("denver_som_canopy_ptfe", bm_ptfe, mats["du_ptfe_concrete"], root, uv_scale=1.0)
    finish_bm_mesh("denver_wings_brick", bm_brick, mats["du_brick"], root, uv_scale=1.0)
    finish_bm_mesh("denver_iron_trim", bm_iron, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("denver_som_steel_arches", bm_steel, mats["steel_brushed"], root, uv_scale=1.0)
    finish_bm_mesh("denver_windows", bm_glass, mats["window_glow"], root, uv_scale=1.0)
    finish_bm_mesh("denver_lamps", bm_lamp, mats["lamp_glow"], root, uv_scale=1.0)
    finish_bm_mesh("denver_pediment_clock", bm_clock, mats["clock_face"], root, uv_mode="keep")
    finish_bm_mesh("platform_bench", bm_bench, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=-7.08, leftMax=-1.68, alongMin=-154.0, alongMax=48.0, role="player"),
    ]
    exclude_boxes = [
        dict(name="denver_union_headhouse", alongMin=-86.0, alongMax=78.0, leftMin=-102.0, leftMax=-44.0),
        dict(name="denver_union_train_hall", alongMin=-92.0, alongMax=52.0, leftMin=-44.0, leftMax=8.0),
        dict(name="platform0", alongMin=-156.0, alongMax=50.0, leftMin=-7.12, leftMax=-1.65),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-156, alongMaxM=82, leftMinM=-104, leftMaxM=8),
        ),
    )
    # Place traveler 3 cleanly on the island platform
    import bpy
    t3 = bpy.data.objects.get("socket_traveler_3")
    if t3 is not None:
        t3.location = (-4.38, -28.0, PLATFORM_TOP_Y)

    export_glb(out_path, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
