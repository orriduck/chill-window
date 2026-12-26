"""South Bend Station — 1970 CSS&SB cobalt-blue concrete-block Amtrak depot with tan fascia overhang & steel-blue shelter."""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (
    add_platform_deck,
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

# Odd station (index 151, platformSideInGame === 'left' / +1):
#   +Z = along (eastbound toward Elkhart / Toledo), +X = left (north side: depot, parking, Washington St),
#   -X = right (south side: industrial & residential South Bend).
#   Track 1 swept envelope: x in [-1.62, +1.62], y in [0.05, 5.80].
#   Track 2 swept envelope (odd station): x in [-5.82, -2.58] (-4.20 +/- 1.62), y in [0.05, 5.80].
#   Platform (platform0): x in [+1.68, +7.60], z in [-154.0, +168.0] (clears Track 1 cleanly).
#   Headhouse (OSM way/129794275, ~30.4 m x 13.2 m ≈ 400 m2):
#     - Concrete-block cobalt-blue main pavilion: x in [+11.2, +24.4], z in [-15.2, +15.2]
#     - Overhanging canopy porch roof (warm beige fascia): x in [+7.2, +24.8], z in [-17.2, +17.2]
#     - Column row under porch edge: x = +7.75
PLATFORMS = [
    (1.68, 7.60, -154.0, 168.0),
]


def add_cylinder_post(bm, cx, cz, y0, y1, r=0.14, segs=8):
    """Low-poly octagonal column seated cleanly between y0 and y1."""
    ring0 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y0, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    ring1 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y1, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    bm.faces.new(tuple(reversed(ring0)))
    bm.faces.new(tuple(ring1))


def add_uv_quad(bm, uv_layer, p0, p1, p2, p3):
    """Add a single planar quad with [0..1] UVs (glTF flipY=false: v=0 top, v=1 bottom)."""
    verts = [bm.verts.new(p) for p in (p0, p1, p2, p3)]
    face = bm.faces.new(verts)
    uvs = ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv


def add_board(bm_sign, uv_sign, bm_frame, cx, cy, cz, width, height, facing="x"):
    """Double-sided sign panel proud of its backing frame by >= 32 mm to avoid z-fighting."""
    hw = width * 0.5
    hh = height * 0.5
    if facing == "x":
        box(bm_frame, cx - 0.03, cx + 0.03, cy - hh - 0.03, cy + hh + 0.03, cz - hw - 0.03, cz + hw + 0.03)
        # -X face (facing Track 1)
        add_uv_quad(bm_sign, uv_sign,
                    (cx - 0.062, cy + hh, cz - hw),
                    (cx - 0.062, cy + hh, cz + hw),
                    (cx - 0.062, cy - hh, cz + hw),
                    (cx - 0.062, cy - hh, cz - hw))
        # +X face (facing station/porch)
        add_uv_quad(bm_sign, uv_sign,
                    (cx + 0.062, cy + hh, cz + hw),
                    (cx + 0.062, cy + hh, cz - hw),
                    (cx + 0.062, cy - hh, cz - hw),
                    (cx + 0.062, cy - hh, cz + hw))
    else:
        box(bm_frame, cx - hw - 0.03, cx + hw + 0.03, cy - hh - 0.03, cy + hh + 0.03, cz - 0.03, cz + 0.03)
        # +Z face
        add_uv_quad(bm_sign, uv_sign,
                    (cx - hw, cy + hh, cz + 0.062),
                    (cx + hw, cy + hh, cz + 0.062),
                    (cx + hw, cy - hh, cz + 0.062),
                    (cx - hw, cy - hh, cz + 0.062))
        # -Z face
        add_uv_quad(bm_sign, uv_sign,
                    (cx + hw, cy + hh, cz - 0.062),
                    (cx - hw, cy + hh, cz - 0.062),
                    (cx - hw, cy - hh, cz - 0.062),
                    (cx + hw, cy - hh, cz - 0.062))


def headhouse(concrete, cmu_blue, buff_tan, white_trim, glazing, roof, teal_seat):
    """Build the 1970 single-story cobalt-blue CSS&SB depot (photo-verified against File:South Bend (13551299765).jpg)."""
    # 1. Foundation plinth plunging below terrace to -2.4 m under headhouse & rear apron
    box(concrete, 7.2, 26.0, -2.4, 0.96, -18.2, 18.2)

    # 2. Main concrete-block building painted deep cobalt/cerulean blue
    x0, x1 = 11.2, 24.4
    z0, z1 = -15.2, 15.2
    box(cmu_blue, x0, x1, 0.96, 3.85, z0, z1)

    # Continuous horizontal warm buff/tan belt course stripe below window sills (iconic South Bend detail)
    box(buff_tan, x0 - 0.04, x1 + 0.04, 2.04, 2.34, z0 - 0.04, z1 + 0.04)

    # 3. Trackside doors & windows on -X facade (x = 11.2), matching photo bay rhythm:
    #    South end window | 2 tan service doors | slider window | white roll-up baggage door | window | double entry door | north window
    box(glazing, x0 - 0.05, x0 + 0.06, 2.40, 3.16, -13.4, -10.8)
    box(white_trim, x0 - 0.07, x0 + 0.04, 2.34, 2.42, -13.5, -10.7)

    # Pair of tan hollow-metal service doors
    for za, zb in ((-5.4, -4.3), (-3.7, -2.6)):
        box(buff_tan, x0 - 0.05, x0 + 0.04, 0.96, 3.06, za, zb)
    # Slider window next to service doors
    box(glazing, x0 - 0.05, x0 + 0.06, 2.40, 3.16, -1.8, 0.3)
    box(white_trim, x0 - 0.07, x0 + 0.04, 2.34, 2.42, -1.9, 0.4)

    # Roll-up baggage door (warm light cream/white)
    box(white_trim, x0 - 0.06, x0 + 0.04, 0.96, 3.22, 1.3, 4.1)

    # Waiting-room window
    box(glazing, x0 - 0.05, x0 + 0.06, 2.40, 3.16, 5.6, 8.0)
    box(white_trim, x0 - 0.07, x0 + 0.04, 2.34, 2.42, 5.5, 8.1)

    # Glazed double-door waiting-room entrance
    box(white_trim, x0 - 0.08, x0 + 0.04, 0.96, 3.18, 9.2, 11.2)
    box(glazing, x0 - 0.10, x0 + 0.02, 1.06, 3.08, 9.35, 10.12)
    box(glazing, x0 - 0.10, x0 + 0.02, 1.06, 3.08, 10.28, 11.05)

    # North-end window
    box(glazing, x0 - 0.05, x0 + 0.06, 2.40, 3.16, 12.2, 14.2)
    box(white_trim, x0 - 0.07, x0 + 0.04, 2.34, 2.42, 12.1, 14.3)

    # Rear (+X parking-lot) windows & entry door
    for za, zb in ((-11.8, -8.8), (-4.5, -1.5), (3.5, 6.5), (10.5, 13.0)):
        box(glazing, x1 - 0.04, x1 + 0.05, 2.40, 3.16, za, zb)
    box(white_trim, x1 - 0.04, x1 + 0.07, 0.96, 3.12, 0.4, 2.2)

    # 4. Wide overhanging flat canopy porch roof with warm cream-beige fascia (x in [7.2, 24.8], z in [-17.2, 17.2])
    cx0, cx1, cz0, cz1 = 7.2, 24.8, -17.2, 17.2
    box(buff_tan, cx0, cx1, 3.78, 4.18, cz0, cz1)
    box(white_trim, cx0 - 0.06, cx1 + 0.06, 4.18, 4.30, cz0 - 0.06, cz1 + 0.06)
    box(roof, cx0 + 0.08, cx1 - 0.08, 4.24, 4.36, cz0 + 0.08, cz1 - 0.08)

    # Slender beige steel porch columns along trackside overhang edge (x = 7.75)
    for zp in (-16.4, -9.8, -3.2, 3.4, 10.0, 16.4):
        box(concrete, 7.60, 7.90, 0.96, 1.08, zp - 0.15, zp + 0.15)
        add_cylinder_post(buff_tan, 7.75, zp, 1.08, 3.80, r=0.10, segs=8)
    # End corner columns on parking side
    for zp in (-16.4, 16.4):
        add_cylinder_post(buff_tan, 24.3, zp, 0.96, 3.80, r=0.11, segs=8)

    # Rooftop HVAC package units / vents visible in photo
    for (rx, rz, rw, rd, rh) in (
        (16.0, -5.0, 1.8, 2.2, 0.72),
        (18.2, 2.5, 1.4, 1.6, 0.58),
        (15.2, 8.8, 1.2, 1.2, 0.45),
    ):
        box(white_trim, rx - rw * 0.5, rx + rw * 0.5, 4.34, 4.34 + rh, rz - rd * 0.5, rz + rd * 0.5)

    # Aqua/teal waiting-room bucket seats tucked against the blue wall under the porch
    for zs in (-8.4, -7.2, 6.2, 7.4, 12.2, 13.4):
        box(teal_seat, 10.45, 11.05, 1.38, 1.50, zs - 0.42, zs + 0.42)
        box(teal_seat, 10.95, 11.10, 1.50, 1.98, zs - 0.42, zs + 0.42)
        box(buff_tan, 10.52, 11.02, 0.96, 1.38, zs - 0.34, zs + 0.34)


def secondary_shelters(cmu_blue, white_trim, concrete):
    """Photo-verified open-front steel-blue South Bend platform shelters (File:South Bend Amtrak station.jpg)."""
    for zc in (-56.0, 48.0):
        x0, x1 = 4.6, 7.1
        z0, z1 = zc - 3.6, zc + 3.6
        # Back & side steel-blue walls (open toward Track 1 at -X)
        box(cmu_blue, x1 - 0.14, x1, 0.96, 3.22, z0, z1)
        box(cmu_blue, x0 + 0.10, x1 - 0.14, 0.96, 3.22, z0, z0 + 0.14)
        box(cmu_blue, x0 + 0.10, x1 - 0.14, 0.96, 3.22, z1 - 0.14, z1)
        # Front thin corner steel posts
        for zp in (z0 + 0.08, z1 - 0.08):
            box(white_trim, x0, x0 + 0.12, 0.96, 3.30, zp - 0.06, zp + 0.06)
        # Cantilevered flat roof with crisp white trim fascia
        box(cmu_blue, x0 - 0.85, x1 + 0.35, 3.20, 3.42, z0 - 0.25, z1 + 0.25)
        box(white_trim, x0 - 0.90, x1 + 0.40, 3.34, 3.48, z0 - 0.30, z1 + 0.30)
        # Rear interior concrete bench
        box(concrete, x1 - 0.65, x1 - 0.16, 0.96, 1.44, z0 + 0.30, z1 - 0.30)


def platform_lamps_and_benches(bm_bench, bm_steel, bm_concrete):
    """Slatted benches and utility platform light poles seated strictly at y = 0.96 m."""
    for zp in (-132.0, -96.0, -28.0, 26.0, 82.0, 122.0):
        add_slatted_bench(bm_bench, 5.45, zp)

    for zp in (-144.0, -112.0, -80.0, -36.0, 32.0, 72.0, 108.0, 144.0):
        box(bm_concrete, 5.95, 6.45, 0.96, 1.30, zp - 0.25, zp + 0.25)
        add_cylinder_post(bm_steel, 6.20, zp, 1.30, 5.40, r=0.10, segs=8)
        box(bm_steel, 5.50, 6.28, 5.34, 5.52, zp - 0.18, zp + 0.18)


def build(out: str):
    reset_scene()
    root = make_group("SouthBendStation")
    mats = get_station_materials()
    mats["sb_concrete"] = make_pbr_material("sb_concrete", "#c4beb3", roughness=0.86)
    mats["sb_cmu_blue"] = make_pbr_material("sb_cmu_blue", "#1c4f94", roughness=0.78)
    mats["sb_buff_tan"] = make_pbr_material("sb_buff_tan", "#ccb284", roughness=0.66)
    mats["sb_white_trim"] = make_pbr_material("sb_white_trim", "#e2e5ea", roughness=0.48, metallic=0.22)
    mats["sb_aluminum"] = make_pbr_material("sb_aluminum", "#b8bfc8", roughness=0.38, metallic=0.68)
    mats["sb_glass"] = make_pbr_material("sb_glass", "#243947", roughness=0.18, metallic=0.28, double_sided=True)
    mats["sb_teal_seat"] = make_pbr_material("sb_teal_seat", "#228b8c", roughness=0.46)

    bm_plat = bmesh.new()
    bm_tact = bmesh.new()
    bm_concrete = bmesh.new()
    bm_blue = bmesh.new()
    bm_tan = bmesh.new()
    bm_white = bmesh.new()
    bm_alum = bmesh.new()
    bm_glass = bmesh.new()
    bm_roof = bmesh.new()
    bm_teal = bmesh.new()
    bm_bench = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    # Main concrete boarding platform (+X side, Track 1 tactile on "neg")
    add_platform_deck(bm_plat, bm_concrete, bm_tact, 1.68, 7.60, -154.0, 168.0, ("neg",), ramp_z0=False)

    headhouse(bm_concrete, bm_blue, bm_tan, bm_white, bm_glass, bm_roof, bm_teal)
    secondary_shelters(bm_blue, bm_white, bm_concrete)
    platform_lamps_and_benches(bm_bench, bm_alum, bm_concrete)

    # Photo-backed Amtrak "South Bend, IN" signage:
    # 1. Fascia-mounted signs on headhouse canopy overhang beam (x = 7.14, facing Track 1)
    for sz in (-12.8, 12.8):
        add_board(bm_sign, uv_sign, bm_blue, 7.14, 3.98, sz, width=2.20, height=0.42, facing="x")

    # 2. Iconic freestanding twin-post brushed-aluminum Amtrak signs along platform (File:South Bend (13551299765).jpg)
    for sz in (-88.0, -24.0, 22.0, 68.0):
        px = 5.45
        add_cylinder_post(bm_alum, px, sz - 1.32, 0.96, 3.24, r=0.075, segs=8)
        add_cylinder_post(bm_alum, px, sz + 1.32, 0.96, 3.24, r=0.075, segs=8)
        add_board(bm_sign, uv_sign, bm_alum, px, 2.94, sz, width=2.56, height=0.58, facing="x")

    # 3. Shelter fascia signs (facing Track 1 and cross-platform)
    for zc in (-56.0, 48.0):
        add_board(bm_sign, uv_sign, bm_blue, 3.72, 3.32, zc, width=2.10, height=0.38, facing="x")
        add_board(bm_sign, uv_sign, bm_blue, 5.20, 3.32, zc - 3.90, width=2.00, height=0.38, facing="z")

    assert min(v.co.y for v in bm_concrete.verts) <= -1.0, "Headhouse foundation must anchor below terrace"

    # Exactly 12 draw calls (<= 12 static hero limit):
    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("concrete_plinth_and_decks", bm_concrete, mats["sb_concrete"], root, uv_scale=1.0)
    finish_bm_mesh("south_bend_cmu_blue", bm_blue, mats["sb_cmu_blue"], root, uv_scale=1.0)
    finish_bm_mesh("south_bend_buff_tan_trim", bm_tan, mats["sb_buff_tan"], root, uv_scale=1.0)
    finish_bm_mesh("south_bend_white_trim", bm_white, mats["sb_white_trim"], root, uv_scale=1.0)
    finish_bm_mesh("south_bend_aluminum_posts", bm_alum, mats["sb_aluminum"], root, uv_scale=1.0)
    finish_bm_mesh("south_bend_glass", bm_glass, mats["sb_glass"], root, uv_scale=1.0)
    finish_bm_mesh("roof_slate", bm_roof, mats["roof_slate"], root, uv_scale=1.0)
    finish_bm_mesh("south_bend_teal_seating", bm_teal, mats["sb_teal_seat"], root, uv_scale=1.0)
    finish_bm_mesh("platform_bench", bm_bench, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=1.68, leftMax=7.60, alongMin=-154.0, alongMax=168.0, role="player"),
    ]
    exclude_boxes = [
        dict(name="south_bend_headhouse", alongMin=-19.0, alongMax=19.0, leftMin=6.8, leftMax=27.0),
        dict(name="platform0", alongMin=-156.0, alongMax=170.0, leftMin=1.65, leftMax=8.4),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-156, alongMaxM=170, leftMinM=1.65, leftMaxM=27),
        ),
    )
    # Single side-platform station: keep traveler 3 on the depot platform (not ballast across Track 2)
    import bpy
    t3 = bpy.data.objects.get("socket_traveler_3")
    if t3 is not None:
        t3.location = (4.60, -24.0, 0.96)

    export_glb(out, merge_by_material=False)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1])
