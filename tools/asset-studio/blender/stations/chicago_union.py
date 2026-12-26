"""Chicago Union Station — 1925 Graham, Anderson, Probst & White Beaux-Arts Bedford limestone headhouse & concourse."""
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (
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

# Even station (index 150, platformSideInGame === 'right' / -1):
#   +Z = along (northbound / route index direction), -X = right side (platform + headhouse side in game),
#   +X = left side (Track 2 at +4.20 m).
#   Track 1 swept envelope: x in [-1.62, +1.62], y in [0.05, 5.80].
#   Track 2 swept envelope (even station): x in [+2.58, +5.82] (+4.20 +/- 1.62), y in [0.05, 5.80].
#   Concrete player platform (platform0): x in [-7.60, -1.68], z in [-154.0, +168.0] (clears Track 1 cleanly).
#   Monumental 1925 Beaux-Arts headhouse (OSM way/203442440 scaled cleanly inside heroBounds):
#     - Lower podium + monumental colonnade: x in [-54.0, -14.0], z in [-59.0, +59.0]
#     - Stepped upper limestone office attic: x in [-52.0, -18.5], z in [-56.0, +56.0]
#     - Raised Great Hall vaulted skylight:   x in [-46.0, -24.5], z in [-28.0, +28.0]
PLATFORMS = [
    (1.68, 7.60, -154.0, 168.0),
]


def add_cylinder_col(bm, cx, cz, y0, y1, r=0.68, segs=10):
    """Low-poly classical cylindrical limestone column or lamp post."""
    ring0 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y0, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    ring1 = [bm.verts.new((cx + r * math.cos(2 * math.pi * i / segs), y1, cz + r * math.sin(2 * math.pi * i / segs))) for i in range(segs)]
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
    bm.faces.new(tuple(reversed(ring0)))
    bm.faces.new(tuple(ring1))


def headhouse(limestone, trim_stone, bronze, glass, roof, dark_steel, amtrak_blue):
    """Build the 1925 Beaux-Arts Chicago Union Station headhouse (photo-verified Indiana Bedford limestone)."""
    # 1. Deep foundation plinth plunging below terrace to -2.4 m
    box(limestone, 12.5, 55.0, -2.4, 0.96, -61.0, 61.0)

    # 2. Lower podium base & deeply recessed ground-level colonnade behind monumental columns
    # Main recessed wall core (x in [-53.0, -16.6])
    box(limestone, 16.6, 53.0, 0.96, 17.8, -58.5, 58.5)
    # Corner solid limestone pylons framing the Canal Street / trackside colonnade
    for za, zb in ((-59.0, -49.5), (49.5, 59.0)):
        box(limestone, 14.2, 54.0, 0.96, 18.8, za, zb)
    # Rusticated granite-tone water-table base band along colonnade floor
    box(trim_stone, 13.8, 54.2, 0.96, 2.25, -59.2, 59.2)

    # 3. Monumental Corinthian/Doric colonnade (16 massive columns along the +X track-facing portico!)
    for i in range(16):
        zc = -45.0 + i * (90.0 / 15.0)
        # Torus pedestal base & classical capital abacus
        box(trim_stone, 14.25, 16.05, 2.25, 3.05, zc - 0.90, zc + 0.90)
        add_cylinder_col(limestone, 15.15, zc, 3.05, 15.40, r=0.66, segs=10)
        box(trim_stone, 14.20, 16.10, 15.40, 16.35, zc - 0.95, zc + 0.95)
        # Recessed bronze-framed tall ground-floor entry windows behind every other bay
        if i < 15:
            zm = zc + 3.0
            box(glass, 16.45, 16.72, 2.40, 10.60, zm - 1.55, zm + 1.55)
            box(bronze, 16.42, 16.76, 10.55, 10.95, zm - 1.65, zm + 1.65)
            box(glass, 16.45, 16.72, 11.80, 14.80, zm - 1.45, zm + 1.45)

    # Grand classical entablature, dentil frieze, & projecting cornice crowning the colonnade (y = 16.35..19.2 m)
    box(trim_stone, 13.6, 54.3, 16.35, 17.55, -59.4, 59.4)
    box(limestone, 13.8, 54.1, 17.55, 18.60, -59.2, 59.2)
    box(trim_stone, 13.2, 54.6, 18.60, 19.35, -59.8, 59.8)
    # Dark-blue backlit architectural accent tucked flush inside the recessed colonnade wall (x=16.40..16.58)
    box(amtrak_blue, 16.40, 16.58, 4.40, 5.10, -14.0, 14.0)

    # 4. Stepped upper 4-story limestone attic office wing (x in [-51.8, -19.0], y = 19.35..32.6 m)
    box(limestone, 19.0, 51.8, 19.35, 32.6, -55.8, 55.8)
    box(trim_stone, 18.6, 52.2, 32.2, 33.4, -56.2, 56.2)
    box(roof, 19.6, 51.2, 33.2, 33.8, -55.2, 55.2)

    # Crisp horizontal spandrel bands & vertical recessed office windows on +X (trackside) and -X (Canal St)
    for wy0, wy1 in ((20.6, 23.2), (24.4, 27.0), (28.2, 30.8)):
        for i in range(18):
            zc = -51.0 + i * (102.0 / 17.0)
            box(glass, 18.88, 19.12, wy0, wy1, zc - 1.45, zc + 1.45)
            box(bronze, 18.86, 19.14, wy0 - 0.14, wy0 + 0.04, zc - 1.52, zc + 1.52)
            box(glass, 51.68, 51.92, wy0, wy1, zc - 1.45, zc + 1.45)

    # 5. Raised Beaux-Arts Great Hall barrel-vaulted skylight monitor (x in [-44.5, -26.5], z in [-26.0, +26.0])
    box(limestone, 26.5, 44.5, 33.4, 36.2, -26.0, 26.0)
    box(trim_stone, 26.0, 45.0, 36.0, 36.7, -26.5, 26.5)
    # Clerestory glazing band running full length of the Great Hall vault
    for i in range(8):
        za = -23.5 + i * 6.0
        zb = za + 4.4
        box(glass, 26.38, 26.62, 34.0, 35.8, za, zb)
        box(glass, 44.38, 44.62, 34.0, 35.8, za, zb)
    # Stepped vaulted skylight crown peaking at y = 38.6 m
    box(dark_steel, 27.8, 43.2, 36.7, 37.7, -24.8, 24.8)
    box(glass, 30.2, 40.8, 37.7, 38.6, -22.8, 22.8)


def canopy_and_lamps(dark_steel, amtrak_blue, roof, trim_stone):
    """Dark-steel Amtrak concourse platform canopy & classical bronze lamp standards."""
    x0, x1, xc = 2.45, 7.35, 5.35
    z0, z1 = -126.0, 66.0
    box(dark_steel, x0, x1, 4.35, 4.68, z0, z1)
    box(amtrak_blue, x0 - 0.08, x1 + 0.08, 4.42, 4.86, z0 - 0.08, z1 + 0.08)
    box(roof, x0 + 0.08, x1 - 0.08, 4.68, 4.84, z0 + 0.06, z1 - 0.06)
    box(dark_steel, xc - 0.18, xc + 0.18, 4.08, 4.38, z0 + 0.6, z1 - 0.6)

    n_bays = 16  # 12.0 m bay pitch
    for i in range(n_bays + 1):
        zp = z0 + (z1 - z0) * (i / n_bays)
        if i == 0:
            zp += 1.6
        elif i == n_bays:
            zp -= 1.6
        box(trim_stone, xc - 0.24, xc + 0.24, 0.96, 1.44, zp - 0.24, zp + 0.24)
        add_cylinder_col(dark_steel, xc, zp, 1.44, 4.36, r=0.17, segs=8)
        add_beam_between(dark_steel, (x0 + 0.16, 4.32, zp), (xc, 4.10, zp), 0.14, 0.16)
        add_beam_between(dark_steel, (xc, 4.10, zp), (x1 - 0.16, 4.32, zp), 0.14, 0.16)

    # Twin-globe classical lamp posts along open platform ends
    for zp in (-146.0, -134.0, 78.0, 96.0, 114.0, 132.0, 150.0, 162.0):
        box(trim_stone, 5.10, 5.60, 0.96, 1.32, zp - 0.25, zp + 0.25)
        add_cylinder_col(dark_steel, 5.35, zp, 1.32, 4.50, r=0.12, segs=8)
        box(trim_stone, 5.08, 5.62, 4.50, 4.92, zp - 0.22, zp + 0.22)


def furniture(bm_bench, bm_shelter_frame, bm_shelter_glass):
    """Slatted benches and glazed wind-shelters seated strictly at y = 0.96 m."""
    for zp in (-138.0, -108.0, -76.0, -48.0, -16.0, 14.0, 44.0, 82.0, 116.0):
        add_slatted_bench(bm_bench, 5.35, zp)

    for zc in (-90.0, -34.0, 26.0):
        x0, x1 = 4.35, 6.35
        z0, z1 = zc - 3.0, zc + 3.0
        box(bm_shelter_frame, x0, x1, 0.96, 1.04, z0, z1)
        box(bm_shelter_frame, x0, x1, 3.25, 3.42, z0, z1)
        for xp in (x0 + 0.08, x1 - 0.08):
            for zp in (z0 + 0.08, zc, z1 - 0.08):
                box(bm_shelter_frame, xp - 0.06, xp + 0.06, 0.96, 3.30, zp - 0.06, zp + 0.06)
        box(bm_shelter_glass, x1 - 0.10, x1 - 0.04, 1.04, 3.25, z0 + 0.12, z1 - 0.12)
        box(bm_shelter_glass, x0 + 0.12, x1 - 0.12, 1.04, 3.25, z0 + 0.04, z0 + 0.10)
        box(bm_shelter_glass, x0 + 0.12, x1 - 0.12, 1.04, 3.25, z1 - 0.10, z1 - 0.04)


def build(out: str):
    reset_scene()
    root = make_group("ChicagoUnionStation")
    mats = get_station_materials()
    mats["chi_limestone"] = make_pbr_material("chi_limestone", "#c9beaa", roughness=0.84)
    mats["chi_trim_stone"] = make_pbr_material("chi_trim_stone", "#b8ac96", roughness=0.86)
    mats["chi_bronze"] = make_pbr_material("chi_bronze", "#4a4339", roughness=0.46, metallic=0.55)
    mats["chi_dark_steel"] = make_pbr_material("chi_dark_steel", "#2e353d", roughness=0.48, metallic=0.52)
    mats["chi_amtrak_blue"] = make_pbr_material("chi_amtrak_blue", "#0f56a3", roughness=0.44, metallic=0.22)
    mats["chi_glass"] = make_pbr_material("chi_glass", "#243947", roughness=0.18, metallic=0.28, double_sided=True)

    bm_plat = bmesh.new()
    bm_tact = bmesh.new()
    bm_lime = bmesh.new()
    bm_trim = bmesh.new()
    bm_bronze = bmesh.new()
    bm_steel = bmesh.new()
    bm_blue = bmesh.new()
    bm_glass = bmesh.new()
    bm_roof = bmesh.new()
    bm_bench = bmesh.new()
    bm_sign = bmesh.new()
    uv_sign = bm_sign.loops.layers.uv.verify()

    # Player platform on -X (Track 1 yellow tactile on "pos" side toward x=0)
    add_platform_deck(bm_plat, bm_trim, bm_tact, 1.68, 7.60, -154.0, 168.0, ("neg",), ramp_z0=False)

    headhouse(bm_lime, bm_trim, bm_bronze, bm_glass, bm_roof, bm_steel, bm_blue)
    canopy_and_lamps(bm_steel, bm_blue, bm_roof, bm_trim)
    furniture(bm_bench, bm_steel, bm_glass)

    # Photo-backed double-sided Amtrak "Chicago · Union Station" hanging nameplates (disjoint mid-bays)
    for sz in (-118.0, -68.0, -18.0, 6.0, 42.0, 58.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_blue, 3.60, 3.15, sz, width=2.45, height=0.60, rod_top_y=4.38, facing="x")
    for sz in (-78.0, -6.0, 18.0):
        add_platform_hanging_sign(bm_sign, uv_sign, bm_blue, 4.65, 3.45, sz, width=2.35, height=0.58, rod_top_y=4.38, facing="z")

    assert min(v.co.y for v in bm_lime.verts) <= -1.0, "Headhouse foundation must anchor below terrace"

    # Exactly 11 draw calls (<= 12 static hero limit):
    finish_bm_mesh("asphalt_platform", bm_plat, mats["asphalt_platform"], root, uv_scale=1.0)
    finish_bm_mesh("safety_tactile", bm_tact, mats["safety_tactile"], root, uv_scale=1.0)
    finish_bm_mesh("chicago_bedford_limestone", bm_lime, mats["chi_limestone"], root, uv_scale=1.0)
    finish_bm_mesh("chicago_trim_stone_and_plinth", bm_trim, mats["chi_trim_stone"], root, uv_scale=1.0)
    finish_bm_mesh("chicago_bronze_frames", bm_bronze, mats["chi_bronze"], root, uv_scale=1.0)
    finish_bm_mesh("chicago_dark_steel_canopy", bm_steel, mats["chi_dark_steel"], root, uv_scale=1.0)
    finish_bm_mesh("chicago_amtrak_blue_trim", bm_blue, mats["chi_amtrak_blue"], root, uv_scale=1.0)
    finish_bm_mesh("chicago_glass", bm_glass, mats["chi_glass"], root, uv_scale=1.0)
    finish_bm_mesh("roof_slate", bm_roof, mats["roof_slate"], root, uv_scale=1.0)
    finish_bm_mesh("platform_bench", bm_bench, mats["iron_dark"], root, uv_scale=1.0)
    finish_bm_mesh("operator_station_signs", bm_sign, mats["sign_board"], root, uv_mode="keep")

    platforms = [
        dict(name="platform0", leftMin=1.68, leftMax=7.60, alongMin=-154.0, alongMax=168.0, role="player"),
    ]
    exclude_boxes = [
        dict(name="union_station_headhouse", alongMin=-62.0, alongMax=62.0, leftMin=12.0, leftMax=56.0),
        dict(name="platform0", alongMin=-156.0, alongMax=170.0, leftMin=1.65, leftMax=8.4),
    ]
    create_tier2_sockets(
        root,
        dict(
            platforms=platforms,
            excludeBoxes=exclude_boxes,
            heroBoundsLocal=dict(alongMinM=-156, alongMaxM=170, leftMinM=1.65, leftMaxM=56),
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
