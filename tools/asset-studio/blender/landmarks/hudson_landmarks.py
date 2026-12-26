"""Dedicated per-leg Hudson Line landmarks (New York Penn <-> Poughkeepsie).

Generates three Meshopt-ready GLBs directly into src/generated/lines/poughkeepsie-penn/landmarks/:
  1. north-river-riverbank.glb  -- North River Wastewater Treatment Plant & Riverbank State Park (km 106.9, 109,597 m2, OSM height 29.5 m)
  2. dia-beacon.glb             -- Dia:Beacon 1929 Nabisco Daylight Factory with north-facing sawtooth skylights (km 24.0, 16,120 m2, photo-estimated height)
  3. bannerman-castle.glb       -- Bannerman's Castle arsenal ruins & Pollepel Island (km 28.9, 1,657 m2, photo-estimated height)

Coordinate convention (glTF Y-up via station_common):
  +Z = forward along rail (southbound Poughkeepsie -> Penn)
  +X = left of rail (east, inland)
  -X = right of rail (west, Hudson River)
  +Y = up (0 at ground or estuary water surface depending on anchor mode)
"""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
ROOT = BLENDER.parents[2]
sys.path.insert(0, str(BLENDER))
from station_common import (
    add_quad_box as box,
    export_glb,
    finish_bm_mesh,
    make_group,
    make_pbr_material,
    reset_scene,
)


def add_cylinder_y(bm, cx, cz, y0, y1, radius, segs=12):
    """Vertical cylinder along Y with outward normals and closed top/bottom caps."""
    bot = [bm.verts.new((cx + radius * math.cos(2 * math.pi * i / segs), y0, cz + radius * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    top = [bm.verts.new((cx + radius * math.cos(2 * math.pi * i / segs), y1, cz + radius * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((bot[i], top[i], top[j], bot[j]))
    bm.faces.new(tuple(reversed(top)))
    bm.faces.new(tuple(bot))


def add_prism_y(bm, pts_xz, y0, y1):
    """Extrude a CCW/CW 2D polygon [(x, z), ...] vertically from y0 to y1 with outward normals."""
    area2 = sum((pts_xz[i][0] * pts_xz[(i + 1) % len(pts_xz)][1] - pts_xz[(i + 1) % len(pts_xz)][0] * pts_xz[i][1]) for i in range(len(pts_xz)))
    pts = list(pts_xz) if area2 > 0 else list(reversed(pts_xz))
    bot = [bm.verts.new((x, y0, z)) for x, z in pts]
    top = [bm.verts.new((x, y1, z)) for x, z in pts]
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    bm.faces.new(tuple(top))
    bm.faces.new(tuple(reversed(bot)))


def add_sawtooth_bay(bm_roof, bm_glass, x0, x1, z0, z1, y_eave, y_ridge):
    """One north-facing (-Z) sawtooth skylight monitor spanning [x0, x1] x [z0, z1]."""
    # Vertical north-facing glass monitor at z = z0
    box(bm_glass, x0 + 0.35, x1 - 0.35, y_eave + 0.15, y_ridge - 0.15, z0 - 0.08, z0 + 0.18)
    # Sloped roof deck from (z0, y_ridge) down to (z1, y_eave), thickness 0.28 m
    t = 0.28
    v0 = bm_roof.verts.new((x0, y_ridge, z0))
    v1 = bm_roof.verts.new((x1, y_ridge, z0))
    v2 = bm_roof.verts.new((x1, y_eave, z1))
    v3 = bm_roof.verts.new((x0, y_eave, z1))
    b0 = bm_roof.verts.new((x0, y_ridge - t, z0))
    b1 = bm_roof.verts.new((x1, y_ridge - t, z0))
    b2 = bm_roof.verts.new((x1, y_eave - t, z1))
    b3 = bm_roof.verts.new((x0, y_eave - t, z1))
    bm_roof.faces.new((v0, v1, v2, v3))
    bm_roof.faces.new((b3, b2, b1, b0))
    bm_roof.faces.new((v0, b0, b1, v1))
    bm_roof.faces.new((v2, b2, b3, v3))
    bm_roof.faces.new((v3, b3, b0, v0))
    bm_roof.faces.new((v1, b1, b2, v2))
    # End gable cheeks at x0 and x1
    for x in (x0, x1):
        c0 = bm_roof.verts.new((x, y_eave, z0))
        c1 = bm_roof.verts.new((x, y_ridge, z0))
        c2 = bm_roof.verts.new((x, y_eave, z1))
        if x == x0:
            bm_roof.faces.new((c0, c1, c2))
        else:
            bm_roof.faces.new((c2, c1, c0))


def build_north_river(out_path: Path):
    """North River Wastewater Treatment Plant & Riverbank State Park (km 106.9, 610 m x 210 m, OSM height 29.5 m)."""
    reset_scene()
    root = make_group("NorthRiver_Riverbank")

    mat_conc = make_pbr_material("NR_Concrete", "#a3a199", roughness=0.86)
    mat_dark = make_pbr_material("NR_DarkArch", "#474a4d", roughness=0.88)
    mat_turf = make_pbr_material("NR_ParkTurf", "#36642e", roughness=0.92)
    mat_track = make_pbr_material("NR_RunningTrack", "#8f4230", roughness=0.85)
    mat_pav = make_pbr_material("NR_Pavilion", "#c2b8a8", roughness=0.72)
    mat_glass = make_pbr_material("NR_Glass", "#577385", roughness=0.22, metallic=0.18)

    bm_conc = bmesh.new()
    bm_dark = bmesh.new()
    bm_turf = bmesh.new()
    bm_track = bmesh.new()
    bm_pav = bmesh.new()
    bm_glass = bmesh.new()

    half_l = 305.0  # 610 m along Hudson
    half_w = 104.0  # 208 m wide into Hudson
    deck_y = 20.5   # Main Riverbank State Park deck over water (OSM max 29.5 m includes pavilions/ventilators)

    # Underwater concrete caisson foundation skirt plunging cleanly to -9.0 m below Hudson water
    box(bm_dark, -half_w + 2.0, half_w - 2.0, -9.0, 2.2, -half_l + 2.0, half_l - 2.0)

    # Main treatment-plant podium (light architectural precast concrete)
    box(bm_conc, -half_w, half_w, 2.0, deck_y, -half_l, half_l)

    # Signature repetitive monumental precast concrete arched bay arcade along BOTH east (rail-facing +X) and west (river -X) walls
    bay_span = 16.0
    n_bays = int((half_l * 2 - 20.0) // bay_span)
    z_start = -n_bays * bay_span * 0.5
    for i in range(n_bays + 1):
        z = z_start + i * bay_span
        # Vertical concrete pilaster piers on both long facades
        box(bm_conc, half_w - 0.2, half_w + 1.8, 1.5, deck_y + 1.1, z - 1.35, z + 1.35)
        box(bm_conc, -half_w - 1.8, -half_w + 0.2, 1.5, deck_y + 1.1, z - 1.35, z + 1.35)
        if i < n_bays:
            # Recessed dark shadow alcove / intake louver bay between piers
            zc = z + bay_span * 0.5
            box(bm_dark, half_w - 0.1, half_w + 0.6, 4.5, deck_y - 3.0, zc - 5.2, zc + 5.2)
            box(bm_dark, -half_w - 0.6, -half_w + 0.1, 4.5, deck_y - 3.0, zc - 5.2, zc + 5.2)
            # Upper arch spandrel beam over each bay
            box(bm_conc, half_w - 0.2, half_w + 1.5, deck_y - 3.2, deck_y + 1.2, z + 1.2, z + bay_span - 1.2)
            box(bm_conc, -half_w - 1.5, -half_w + 0.2, deck_y - 3.2, deck_y + 1.2, z + 1.2, z + bay_span - 1.2)

    # North and south end facades with recessed industrial bays
    for z_end in (-half_l, half_l):
        s = 1.0 if z_end > 0 else -1.0
        for x in range(-92, 93, 18):
            box(bm_conc, x - 1.4, x + 1.4, 1.5, deck_y + 1.1, z_end, z_end + s * 1.6)
        box(bm_conc, -half_w, half_w, deck_y - 2.6, deck_y + 1.2, z_end, z_end + s * 1.4)

    # Rooftop Riverbank State Park (green turf park deck, perimeter concrete walkway, running track oval)
    box(bm_conc, -half_w, half_w, deck_y, deck_y + 0.35, -half_l, half_l)
    # Green park lawns (north, center athletic infield, south promenade)
    box(bm_turf, -half_w + 8.0, half_w - 8.0, deck_y + 0.35, deck_y + 0.72, -half_l + 10.0, half_l - 10.0)

    # Iconic 400 m terracotta running track oval + green infield in the north half (z = -245 .. -95)
    box(bm_track, -58.0, 58.0, deck_y + 0.72, deck_y + 0.90, -240.0, -100.0)
    box(bm_turf, -44.0, 44.0, deck_y + 0.90, deck_y + 1.05, -225.0, -115.0)

    # Riverbank State Park pavilions: Athletic Building / Natatorium, Skating Rink Pavilion, Cultural Theater (rising to 29.5 m OSM height)
    pavilions = [
        (-74.0, 12.0, -68.0, 18.0, 29.2),    # Aquatics / Natatorium & Indoor Pool building
        (-70.0, 10.0, 38.0, 118.0, 28.4),    # Covered Skating Rink / Athletic Complex
        (24.0, 78.0, 130.0, 205.0, 29.5),    # Cultural Theater / East Pavilion (OSM 29.5 m)
        (-72.0, -8.0, 165.0, 245.0, 27.6),   # South Recreation Pavilion
    ]
    for x0, x1, z0, z1, y_top in pavilions:
        box(bm_pav, x0, x1, deck_y + 0.35, y_top, z0, z1)
        # Clerestory glass band near top of each pavilion
        box(bm_glass, x0 - 0.15, x1 + 0.15, y_top - 3.2, y_top - 1.0, z0 + 3.0, z1 - 3.0)
        box(bm_conc, x0 - 0.5, x1 + 0.5, y_top, y_top + 0.65, z0 - 0.5, z1 + 0.5)

    # Denny Farrell Riverbank State Park Greenhouse & Education Center (east side near rail)
    box(bm_conc, 52.0, 82.0, deck_y + 0.35, deck_y + 2.2, 62.0, 96.0)
    box(bm_glass, 54.0, 80.0, deck_y + 2.2, deck_y + 6.4, 64.0, 94.0)

    # Plant-ventilation towers along the east edge
    for zc in (-265.0, -25.0, 265.0):
        box(bm_conc, 58.0, 86.0, deck_y + 0.35, 29.4, zc - 12.0, zc + 12.0)
        box(bm_dark, 57.6, 86.4, 24.0, 28.2, zc - 9.0, zc + 9.0)

    for name, bm, mat in [
        ("NR_Concrete", bm_conc, mat_conc),
        ("NR_DarkArch", bm_dark, mat_dark),
        ("NR_ParkTurf", bm_turf, mat_turf),
        ("NR_RunningTrack", bm_track, mat_track),
        ("NR_Pavilion", bm_pav, mat_pav),
        ("NR_Glass", bm_glass, mat_glass),
    ]:
        finish_bm_mesh(name, bm, mat, root)
    export_glb(out_path)


def build_dia_beacon(out_path: Path):
    """Dia:Beacon — 1929 Nabisco Daylight Factory with north-facing sawtooth skylights (km 24.0, 16,120 m2, photo-estimated height)."""
    reset_scene()
    root = make_group("Dia_Beacon")

    mat_brick = make_pbr_material("Dia_Brick", "#7d3b2b", roughness=0.86)
    mat_stone = make_pbr_material("Dia_ConcreteTrim", "#b8b3a8", roughness=0.82)
    mat_roof = make_pbr_material("Dia_SawtoothRoof", "#42454a", roughness=0.84)
    mat_steel = make_pbr_material("Dia_SteelSash", "#292e33", roughness=0.45, metallic=0.65)
    mat_glass = make_pbr_material("Dia_SkylightGlass", "#618094", roughness=0.18, metallic=0.22)

    bm_brick = bmesh.new()
    bm_stone = bmesh.new()
    bm_roof = bmesh.new()
    bm_steel = bmesh.new()
    bm_glass = bmesh.new()

    # Main Daylight Factory hall: ~172 m long (Z) x 92 m wide (X), eave 9.4 m (photo-estimated; no OSM height tag)
    # Foundation plunges to -6.0 m so gentle river-terrace slope never exposes underside
    x0, x1 = -46.0, 46.0
    z0, z1 = -82.0, 90.0
    eave_y = 9.4

    box(bm_stone, x0 - 0.3, x1 + 0.3, -6.0, 1.4, z0 - 0.3, z1 + 0.3)
    box(bm_brick, x0, x1, 1.4, eave_y, z0, z1)
    # Limestone parapet coping
    box(bm_stone, x0 - 0.35, x1 + 0.35, eave_y, eave_y + 0.45, z0 - 0.35, z1 + 0.35)

    # Repetitive factory structural pilasters & tall steel-sash clerestory factory windows along west (rail-facing -X) & east (+X) facades
    bay = 12.0
    for i in range(14):
        zb = z0 + 4.0 + i * bay
        # Brick pilasters
        box(bm_brick, x0 - 0.45, x0 + 0.1, 1.2, eave_y + 0.3, zb - 0.75, zb + 0.75)
        box(bm_brick, x1 - 0.1, x1 + 0.45, 1.2, eave_y + 0.3, zb - 0.75, zb + 0.75)
        if i < 13:
            zc = zb + bay * 0.5
            # Limestone sill + tall multi-pane industrial window
            box(bm_stone, x0 - 0.35, x0 + 0.1, 3.0, 3.35, zc - 4.4, zc + 4.4)
            box(bm_glass, x0 - 0.18, x0 + 0.1, 3.35, 8.2, zc - 4.2, zc + 4.2)
            box(bm_steel, x0 - 0.24, x0 + 0.1, 5.7, 5.88, zc - 4.25, zc + 4.25)
            for m in (-2.1, 0.0, 2.1):
                box(bm_steel, x0 - 0.24, x0 + 0.1, 3.35, 8.2, zc + m - 0.09, zc + m + 0.09)
            # East wall windows too
            box(bm_stone, x1 - 0.1, x1 + 0.35, 3.0, 3.35, zc - 4.4, zc + 4.4)
            box(bm_glass, x1 - 0.1, x1 + 0.18, 3.35, 8.2, zc - 4.2, zc + 4.2)

    # Signature continuous north-facing (-Z) sawtooth skylight roof monitors (12 rows across the gallery hall!)
    saw_count = 12
    saw_z0, saw_z1 = z0 + 4.0, z1 - 18.0
    saw_step = (saw_z1 - saw_z0) / saw_count
    for i in range(saw_count):
        sz0 = saw_z0 + i * saw_step
        sz1 = sz0 + saw_step - 0.4
        add_sawtooth_bay(bm_roof, bm_glass, x0 + 2.5, x1 - 2.5, sz0, sz1, eave_y + 0.1, eave_y + 3.2)

    # Two-story historic brick administration & entrance wing at south-east corner (z = 66..96, x = -28..48, h = 13.8 m)
    box(bm_stone, -28.4, 48.4, -6.0, 1.6, 66.0, 96.4)
    box(bm_brick, -28.0, 48.0, 1.6, 13.8, 66.0, 96.0)
    box(bm_stone, -28.5, 48.5, 13.8, 14.3, 65.5, 96.5)
    box(bm_roof, -27.5, 47.5, 13.9, 14.1, 66.5, 95.5)
    for zc in (72.0, 81.0, 90.0):
        box(bm_glass, -28.2, -27.8, 4.2, 7.6, zc - 3.0, zc + 3.0)
        box(bm_glass, -28.2, -27.8, 9.2, 12.2, zc - 3.0, zc + 3.0)
    # West loading-dock canopy facing the Hudson Line
    box(bm_steel, x0 - 4.8, x0, 4.8, 5.2, -52.0, 18.0)

    for name, bm, mat in [
        ("Dia_Brick", bm_brick, mat_brick),
        ("Dia_ConcreteTrim", bm_stone, mat_stone),
        ("Dia_SawtoothRoof", bm_roof, mat_roof),
        ("Dia_SteelSash", bm_steel, mat_steel),
        ("Dia_SkylightGlass", bm_glass, mat_glass),
    ]:
        finish_bm_mesh(name, bm, mat, root)
    export_glb(out_path)


def build_bannerman_castle(out_path: Path):
    """Bannerman's Castle arsenal ruins & Pollepel Island in the Hudson River (km 28.9, photo-estimated height)."""
    reset_scene()
    root = make_group("Bannerman_Castle")

    mat_rock = make_pbr_material("BC_GraniteIsland", "#5c5c57", roughness=0.94)
    mat_foliage = make_pbr_material("BC_IslandGrass", "#3d5930", roughness=0.92)
    mat_brick = make_pbr_material("BC_ArsenalBrick", "#804738", roughness=0.88)
    mat_stone = make_pbr_material("BC_RampartStone", "#8a8278", roughness=0.90)

    bm_rock = bmesh.new()
    bm_foliage = bmesh.new()
    bm_brick = bmesh.new()
    bm_stone = bmesh.new()

    # Rocky granite Pollepel Island plinth rising from -7.0 m under Hudson water to +6.5 m (tiered island rock)
    outer_island = [
        (-52, -38), (-20, -48), (18, -42), (34, -18),
        (32, 18), (14, 38), (-28, 44), (-64, 30), (-78, 2), (-70, -24),
    ]
    add_prism_y(bm_rock, outer_island, -7.0, 2.8)
    upper_island = [
        (-42, -28), (-14, -36), (16, -30), (24, -8),
        (20, 18), (4, 28), (-26, 30), (-54, 18), (-62, -4), (-52, -20),
    ]
    add_prism_y(bm_rock, upper_island, 2.2, 6.2)
    add_prism_y(bm_foliage, [(x * 0.92, z * 0.92) for x, z in upper_island], 6.0, 6.7)

    # Waterfront Scottish-baronial defensive stone harbor rampart & breakwater pier on the east (rail-facing +X) shore
    box(bm_stone, 14.0, 26.0, -3.0, 6.8, -28.0, 20.0)
    # Crenellations along east harbor wall
    for z in range(-26, 20, 4):
        box(bm_stone, 24.4, 26.2, 6.8, 8.2, z, z + 2.2)

    # Bannerman's Castle main arsenal ruin (open roofless perimeter walls matching the surviving historic landmark!)
    # Footprint ~44 m x 36 m on the east-central terrace (base y = 6.2 m)
    base_y = 6.2
    ax0, ax1 = -20.0, 22.0
    az0, az1 = -22.0, 18.0
    wall_t = 1.6

    # East wall (rail-facing +X, tallest surviving facade ~16.5 m over river -> y = 6.2..20.5)
    # Built with stepped piers & open ruin window bays (no fake intact roof!)
    box(bm_brick, ax1 - wall_t, ax1, base_y, base_y + 4.0, az0, az1)
    for z in range(-20, 18, 6):
        box(bm_brick, ax1 - wall_t, ax1, base_y + 4.0, base_y + 13.6, z, z + 2.4)
    # Continuous upper crenellated frieze on surviving east & north walls
    box(bm_brick, ax1 - wall_t, ax1, base_y + 11.4, base_y + 14.2, az0, az1)
    for z in range(-21, 18, 3):
        box(bm_stone, ax1 - wall_t - 0.1, ax1 + 0.2, base_y + 14.2, base_y + 15.4, z, z + 1.6)

    # North wall (-Z, surviving ruin wall with stepped broken crest)
    box(bm_brick, ax0, ax1, base_y, base_y + 4.2, az0, az0 + wall_t)
    for x in range(-18, 22, 6):
        h = 13.8 if x > -6 else 10.5
        box(bm_brick, x, x + 2.4, base_y + 4.2, base_y + h, az0, az0 + wall_t)
    box(bm_brick, -6.0, ax1, base_y + 11.4, base_y + 14.0, az0, az0 + wall_t)

    # Partial south & west collapsed ruin walls (authentic asymmetrical ruin silhouette)
    box(bm_brick, -4.0, ax1, base_y, base_y + 11.8, az1 - wall_t, az1)
    box(bm_brick, ax0, -4.0, base_y, base_y + 6.5, az1 - wall_t, az1)
    box(bm_brick, ax0, ax0 + wall_t, base_y, base_y + 7.2, az0, az1)

    # Four signature Scottish-baronial corner cylindrical turrets (with crenellated crowns)
    turrets = [
        (ax1, az0, 3.4, base_y + 18.2),   # NE main turret (tallest, prominent from train)
        (ax1, az1, 3.1, base_y + 16.5),   # SE corner turret
        (ax0, az0, 2.8, base_y + 13.2),   # NW turret
        (ax0, az1, 2.6, base_y + 9.5),    # SW ruined turret stump
    ]
    for tx, tz, rad, y_top in turrets:
        add_cylinder_y(bm_brick, tx, tz, base_y - 1.0, y_top, rad, segs=12)
        add_cylinder_y(bm_stone, tx, tz, y_top - 0.8, y_top + 0.5, rad + 0.35, segs=12)

    # Hilltop Bannerman Family Residence ruin on the western knob of Pollepel Island (OSM lat offset ~+82 m west, ~+50 m south -> local x = -52, z = 14)
    box(bm_stone, -58.0, -44.0, 5.5, 9.2, 6.0, 20.0)
    box(bm_brick, -57.2, -44.8, 9.2, 15.8, 6.8, 19.2)
    add_cylinder_y(bm_brick, -44.8, 6.8, 8.5, 17.6, 2.2, segs=10)

    for name, bm, mat in [
        ("BC_GraniteIsland", bm_rock, mat_rock),
        ("BC_IslandGrass", bm_foliage, mat_foliage),
        ("BC_ArsenalBrick", bm_brick, mat_brick),
        ("BC_RampartStone", bm_stone, mat_stone),
    ]:
        finish_bm_mesh(name, bm, mat, root)
    export_glb(out_path)


def add_strut(bm, p0, p1, half_w, half_h):
    """Rectangular steel structural strut/cable/chord from 3D point p0 to p1."""
    dx, dy, dz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
    L = math.sqrt(dx * dx + dy * dy + dz * dz)
    if L < 1e-4:
        return
    ux, uy, uz = dx / L, dy / L, dz / L
    # Pick a stable perpendicular basis (prefer world Y or Z)
    if abs(uy) < 0.92:
        rx, ry, rz = uz, 0.0, -ux
    else:
        rx, ry, rz = 0.0, -uz, uy
    rL = math.sqrt(rx * rx + ry * ry + rz * rz)
    rx, ry, rz = rx / rL, ry / rL, rz / rL
    sx = uy * rz - uz * ry
    sy = uz * rx - ux * rz
    sz = ux * ry - uy * rx

    def ring(pt):
        return [
            bm.verts.new((pt[0] + rx * half_w + sx * half_h, pt[1] + ry * half_w + sy * half_h, pt[2] + rz * half_w + sz * half_h)),
            bm.verts.new((pt[0] - rx * half_w + sx * half_h, pt[1] - ry * half_w + sy * half_h, pt[2] - rz * half_w + sz * half_h)),
            bm.verts.new((pt[0] - rx * half_w - sx * half_h, pt[1] - ry * half_w - sy * half_h, pt[2] - rz * half_w - sz * half_h)),
            bm.verts.new((pt[0] + rx * half_w - sx * half_h, pt[1] + ry * half_w - sy * half_h, pt[2] + rz * half_w - sz * half_h)),
        ]

    a = ring(p0)
    b = ring(p1)
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new((a[3], a[2], a[1], a[0]))
    bm.faces.new((b[0], b[1], b[2], b[3]))


def build_bear_mountain_bridge(out_path: Path):
    """Bear Mountain Bridge (1924 steel suspension bridge across the Hudson at Anthony's Nose, km 45.79).

    Anchored at water level (`y = 0` = Hudson River surface, `pastM = 45785.5`, `lateralM = 35.0`, `yawDeg = -2.27`):
      - `-X` runs straight west along the main river span (`x = 0` to `x = -230 m`, real half-span = 248.5 m).
      - `+X` runs east onto the Anthony's Nose granite cliff (`x = 0` to `x = +34 m`).
      - Live `legRoads.ts` deck sits at `y = 51.05 m` (`55.6 m` world - `4.55 m` water), width `halfM = 3.75 m` (`z = [-3.75, +3.75]`).
      - East tower sits at `x = -10.0 m` (east shoreline rocky ledge) with portal legs at `z = +-7.8 m` (clear of lanes & R#366).
      - Backstay cables land on twin granite cliff anchorages at `x = +26..+34 m`, `z = +-10.8 m` (strictly outside both US-6/202 & NY-9D ramp).
    """
    reset_scene()
    root = make_group("BearMountain_Bridge")

    mat_steel = make_pbr_material("BMB_Steel", "#464d54", roughness=0.58, metallic=0.68)
    mat_steel_dark = make_pbr_material("BMB_SteelDark", "#333940", roughness=0.64, metallic=0.62)
    mat_cable = make_pbr_material("BMB_Cable", "#5b6268", roughness=0.45, metallic=0.78)
    mat_stone = make_pbr_material("BMB_Granite", "#7b7870", roughness=0.90)
    mat_conc = make_pbr_material("BMB_Concrete", "#96938a", roughness=0.86)

    bm_steel = bmesh.new()
    bm_dark = bmesh.new()
    bm_cable = bmesh.new()
    bm_stone = bmesh.new()
    bm_conc = bmesh.new()

    deck_y = 51.05     # Matches live road deck (55.6 m world - 4.55 m Hudson water)
    tower_x = -10.0    # East shoreline tower (lat ~ +45 m)
    tower_top = 107.0  # 107 m (351 ft) above river — authentic Bear Mountain Bridge height
    leg_z = 8.0        # Tower leg centerlines (16 m center-to-center; wide clear portal)

    # 1. Twin granite/concrete shoreline pier pedestals under east tower (plunging to -10 m below river/rock!)
    for sign in (-1.0, 1.0):
        zc = sign * leg_z
        box(bm_stone, tower_x - 4.6, tower_x + 4.6, -10.0, 9.0, zc - 3.6, zc + 3.6)
        box(bm_conc, tower_x - 4.0, tower_x + 4.0, 9.0, 14.5, zc - 3.1, zc + 3.1)
        box(bm_stone, tower_x - 4.3, tower_x + 4.3, 14.5, 15.6, zc - 3.4, zc + 3.4)
    # Submerged tie wall connecting twin pedestals at water line
    box(bm_stone, tower_x - 3.2, tower_x + 3.2, -10.0, 6.5, -leg_z + 2.5, leg_z - 2.5)

    # 2. East riveted steel suspension tower legs (tapered box columns from y=15.5 to y=107.0)
    tiers = [
        (15.5, 34.0, 2.5, 1.8),
        (34.0, 52.0, 2.2, 1.6),
        (52.0, 74.0, 1.9, 1.45),
        (74.0, 94.0, 1.65, 1.3),
        (94.0, tower_top, 1.45, 1.2),
    ]
    for sign in (-1.0, 1.0):
        zc = sign * leg_z
        for y0, y1, hx, hz in tiers:
            box(bm_steel, tower_x - hx, tower_x + hx, y0, y1, zc - hz, zc + hz)
            # Riveted flange collars at each splice tier
            box(bm_dark, tower_x - hx - 0.2, tower_x + hx + 0.2, y1 - 0.5, y1 + 0.2, zc - hz - 0.2, zc + hz + 0.2)
        # Cable saddle housing atop each tower leg
        box(bm_dark, tower_x - 2.2, tower_x + 2.2, tower_top, tower_top + 2.2, zc - 1.5, zc + 1.5)

    # Horizontal cross-struts & iconic 1924 X-braced steel portal frames (below & above roadway!)
    strut_ys = [22.0, 35.0, 46.8, 63.0, 78.0, 92.5, 104.5]
    for sy in strut_ys:
        box(bm_steel, tower_x - 1.1, tower_x + 1.1, sy - 1.0, sy + 1.0, -leg_z + 1.1, leg_z - 1.1)
    # X-bracing panels (omit roadway portal bay 46.8..63.0 so traffic passes cleanly through!)
    x_bays = [(22.0, 35.0), (35.0, 46.8), (63.0, 78.0), (78.0, 92.5), (92.5, 104.5)]
    for ya, yb in x_bays:
        add_strut(bm_dark, (tower_x, ya, -leg_z + 1.2), (tower_x, yb, leg_z - 1.2), 0.35, 0.35)
        add_strut(bm_dark, (tower_x, ya, leg_z - 1.2), (tower_x, yb, -leg_z + 1.2), 0.35, 0.35)
    # Arched knee braces framing the roadway portal (y = 58..63)
    for sign in (-1.0, 1.0):
        add_strut(bm_steel, (tower_x, 57.5, sign * (leg_z - 1.2)), (tower_x, 62.5, sign * (leg_z - 4.4)), 0.45, 0.55)

    # 3. Steel Warren-truss stiffening girders flanking & supporting the main river deck (`x = -224 .. +2`)
    #    Positioned at z = +-4.55 m (outside the 3.75 m road deck + Jersey barrier, cleanly inside the 8.0 m tower legs!)
    truss_z = 4.55
    truss_bot = deck_y - 5.2   # 45.85 m
    truss_top = deck_y + 0.35  # 51.40 m (flush with concrete deck fascia / barrier foot)
    x_west, x_east_truss = -224.0, 2.0
    panel = 10.0
    n_panels = int(round((x_east_truss - x_west) / panel))
    dx_p = (x_east_truss - x_west) / n_panels

    for sign in (-1.0, 1.0):
        zc = sign * truss_z
        # Continuous top & bottom steel truss chords
        box(bm_steel, x_west, x_east_truss, truss_top - 0.45, truss_top, zc - 0.32, zc + 0.32)
        box(bm_steel, x_west, x_east_truss, truss_bot, truss_bot + 0.48, zc - 0.34, zc + 0.34)
        for i in range(n_panels + 1):
            xi = x_west + i * dx_p
            # Vertical truss post
            box(bm_dark, xi - 0.22, xi + 0.22, truss_bot + 0.4, truss_top - 0.4, zc - 0.22, zc + 0.22)
            if i < n_panels:
                xj = xi + dx_p
                # Alternating Warren diagonal
                if i % 2 == 0:
                    add_strut(bm_dark, (xi, truss_bot + 0.3, zc), (xj, truss_top - 0.3, zc), 0.20, 0.22)
                else:
                    add_strut(bm_dark, (xi, truss_top - 0.3, zc), (xj, truss_bot + 0.3, zc), 0.20, 0.22)
    # Cross floor-beams & lower lateral sway struts beneath deck soffit (every panel)
    for i in range(n_panels + 1):
        xi = x_west + i * dx_p
        box(bm_dark, xi - 0.25, xi + 0.25, truss_bot + 0.1, truss_bot + 0.55, -truss_z, truss_z)
        box(bm_steel, xi - 0.28, xi + 0.28, deck_y - 1.45, deck_y - 0.90, -truss_z - 0.4, truss_z + 0.4)

    # 4. East approach under-deck steel girder span (`x = -10 .. +36 m`, sloping cleanly from tower deck_y=51.05 up to cliff landing y=53.55!)
    #    Matches the exact soffit of R#368..R#371 (55.6 -> 58.4 m world) with zero air gap and stays well above tunnel roof (~35 m).
    def east_deck_y(x):
        if x <= 0.0:
            return deck_y
        return deck_y + min(1.0, x / 42.0) * 2.85

    n_east = 6
    for i in range(n_east):
        x0 = tower_x + (36.0 - tower_x) * (i / n_east)
        x1 = tower_x + (36.0 - tower_x) * ((i + 1) / n_east)
        y0, y1 = east_deck_y(x0), east_deck_y(x1)
        for zc in (-4.4, -1.5, 1.5, 4.4):
            add_strut(bm_steel, (x0, y0 - 1.55, zc), (x1, y1 - 1.55, zc), 0.34, 0.95)
        # Cross sway diaphragm at each bay
        box(bm_dark, x1 - 0.22, x1 + 0.22, y1 - 2.35, y1 - 0.75, -4.6, 4.6)

    # Sculpted granite-masonry east approach cliff pier at x = +15..+19.5 m (lat ~ +17 m, real cliff ~ 26 m, plunges deep to y=8 m!)
    pier_x = 17.2
    pier_top = east_deck_y(pier_x) - 2.35
    for zc in (-4.4, 0.0, 4.4):
        # Tapered lower stone shaft & upper pilaster
        box(bm_stone, pier_x - 2.3, pier_x + 2.3, 8.0, 28.0, zc - 1.35, zc + 1.35)
        box(bm_stone, pier_x - 1.9, pier_x + 1.9, 28.0, pier_top - 0.8, zc - 1.1, zc + 1.1)
    # Continuous concrete pier cap beam + arched spandrel apron supporting both main deck & diverging NY-9D ramp
    box(bm_stone, pier_x - 1.7, pier_x + 1.7, pier_top - 3.6, pier_top - 0.8, -5.6, 5.6)
    box(bm_conc, pier_x - 2.2, pier_x + 2.2, pier_top - 0.9, pier_top + 0.15, -6.2, 6.2)

    # 5. Twin Main Suspension Cables & Vertical Suspender Ropes
    #    Real Bear Mountain Bridge main span = 497 m -> half-span = 248.5 m (low point at x = -10 - 248.5 = -258.5 m, y = 55.2 m).
    half_span = 248.5
    cable_low_y = deck_y + 4.2   # 55.25 m at mid-span
    cable_top_y = tower_top + 1.1
    sag = cable_top_y - cable_low_y

    def main_cable_y(x):
        # Parabolic catenary approximation: y = low + sag * ((x - x_mid) / half_span)^2
        u = (x - (tower_x - half_span)) / half_span
        return cable_low_y + sag * u * u

    n_cable_segs = 22
    xs_west = [tower_x + (x_west - tower_x) * (i / n_cable_segs) for i in range(n_cable_segs + 1)]
    for sign in (-1.0, 1.0):
        zc = sign * leg_z
        # Main span sweeping cables (tower -> west over Hudson)
        for i in range(n_cable_segs):
            x0, x1 = xs_west[i], xs_west[i + 1]
            add_strut(bm_cable, (x0, main_cable_y(x0), zc), (x1, main_cable_y(x1), zc), 0.34, 0.34)
        # Vertical steel suspender hangers every 10 m along river span (connect cable -> deck outrigger at z = +-truss_z)
        for i in range(1, n_panels):
            xi = x_west + i * dx_p
            if xi > tower_x - 3.0:
                continue
            cy = main_cable_y(xi)
            # Outrigger floor beam stub from truss to cable plane + vertical suspender
            box(bm_dark, xi - 0.18, xi + 0.18, deck_y - 1.35, deck_y - 0.90, min(sign * truss_z, zc), max(sign * truss_z, zc))
            add_strut(bm_cable, (xi, deck_y - 0.95, zc), (xi, cy, zc), 0.09, 0.09)

        # East backstay cables sweeping dramatically from the 107 m tower top down into authentic rock-cut granite cliff
        # anchorages tucked cleanly BELOW the east approach roadway (x = +24..+30 m, y = 48.5 m < 53 m deck, z = +-9.4 m)!
        # Zero obstruction of the flat east plateau, zero clipping with R#366 (z >= -7.45 m) or R#371 (z <= +6.0 m).
        anch_x, anch_y, anch_z = 26.5, 48.2, sign * 9.4
        add_strut(bm_cable, (tower_x, cable_top_y, zc), (anch_x, anch_y, anch_z), 0.34, 0.34)
        # Compact rock-cut granite anchorage chamber embedded deeply into the granite cliff face below the roadway
        box(bm_stone, anch_x - 2.6, anch_x + 4.4, 24.0, anch_y + 0.6, anch_z - 1.7, anch_z + 1.7)
        box(bm_conc, anch_x - 2.8, anch_x + 4.6, anch_y + 0.6, anch_y + 1.15, anch_z - 1.85, anch_z + 1.85)

    for name, bm, mat in [
        ("BMB_Steel", bm_steel, mat_steel),
        ("BMB_SteelDark", bm_dark, mat_steel_dark),
        ("BMB_Cable", bm_cable, mat_cable),
        ("BMB_Granite", bm_stone, mat_stone),
        ("BMB_Concrete", bm_conc, mat_conc),
    ]:
        finish_bm_mesh(name, bm, mat, root)
    export_glb(out_path)


def main():
    out_dir = Path(sys.argv[-1]) if "--" in sys.argv else ROOT / "src/generated/lines/poughkeepsie-penn/landmarks"
    out_dir.mkdir(parents=True, exist_ok=True)
    build_north_river(out_dir / "north-river-riverbank.raw.glb")
    build_dia_beacon(out_dir / "dia-beacon.raw.glb")
    build_bannerman_castle(out_dir / "bannerman-castle.raw.glb")
    build_bear_mountain_bridge(out_dir / "bear-mountain-bridge.raw.glb")
    print("[hudson_landmarks] exported 4 raw GLBs ->", out_dir)


if __name__ == "__main__":
    main()
