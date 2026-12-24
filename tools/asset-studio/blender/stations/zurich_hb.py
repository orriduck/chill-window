"""
Zürich HB (`zurich-hb`) sculpted hero station. Runs headless in Blender 5.3 via `build-station-hero.mjs`.

Track-local frame: +X = left (north, Museumstrasse), +Y = up, +Z = forward (east, Bahnhofquai).
Measured (OSM, SWISSIMAGE orthophoto): platform edges and tracks left of Track 1, west portal, nave count, wings.
Estimated from photos: every height, the rib profile, the rib pitch, parapets, signs and small furniture.
The game buffers stand 40 m east of the real ones, so the hall is longer and the concourse shorter than in reality.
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
    add_buffer_stop,
    add_mansard_roof,
    add_mondaine_clock,
    add_prism_xz,
    add_quad_box,
    export_glb,
    finish_bm_mesh,
    get_station_materials,
    make_group,
    make_socket,
    merge_bmeshes_with_colors,
    reset_scene,
)

TERMINUS_END_Z = 30.5
HALL_Z0 = -291.0
HALL_Z1 = 34.3
RIB_PITCH = 16.45
COLUMN_XS = (-50.4, -34.7, -21.44, -8.58, 5.0, 18.5, 35.6, 52.5)
ACTIVE_TRACK_XS = (0.0, -4.20, -12.96, -17.16, -25.72, -29.92)


def wall_frame(axis, coord, sign):
    """(point, outward) for a wall plane: u runs along the wall, y up, off outward."""
    if axis == 'z':
        return (lambda u, y, off=0.0: (u, y, coord + sign * off)), (0, 0, sign)
    return (lambda u, y, off=0.0: (coord + sign * off, y, u)), (sign, 0, 0)


def add_opening(bm, axis, coord, sign, u, half, y0, y1, arched=True, segs=6, trim=0.26, proud=0.2, glass='glow', mullions=0):
    """Window or doorway: a glass pane with a proud stone surround. `y1` is the spring line of an arch, else the head."""
    P, out = wall_frame(axis, coord, sign)
    inner = [(u - half, y0), (u - half, y1)]
    outer = [(u - half - trim, y0), (u - half - trim, y1 if arched else y1 + trim)]
    if arched:
        for i in range(1, segs):
            t = math.pi * i / segs
            inner.append((u - half * math.cos(t), y1 + half * math.sin(t)))
            outer.append((u - (half + trim) * math.cos(t), y1 + (half + trim) * math.sin(t)))
    inner += [(u + half, y1), (u + half, y0)]
    outer += [(u + half + trim, y1 if arched else y1 + trim), (u + half + trim, y0)]
    pane = [bm[glass].verts.new(P(iu, iy, 0.05)) for iu, iy in inner]
    face = bm[glass].faces.new(pane)
    face.normal_update()
    if sum(face.normal[i] * out[i] for i in range(3)) < 0:
        face.normal_flip()
    for (ia, oa), (ib, ob) in zip(zip(inner, outer), zip(inner[1:], outer[1:])):
        quad_facing(bm['sand'], [P(*ia, proud), P(*ib, proud), P(*ob, proud), P(*oa, proud)], out)
        mid = (0.5 * (ia[0] + ib[0]), 0.5 * (ia[1] + ib[1]))
        c = P(u, y0 + 0.4 * (y1 - y0))
        m = P(*mid)
        quad_facing(bm['sand'], [P(*ia, 0.05), P(*ib, 0.05), P(*ib, proud), P(*ia, proud)], [c[i] - m[i] for i in range(3)])
    sill = [P(u - half - trim, y0 - 0.18, 0), P(u + half + trim, y0, proud + 0.08)]
    add_quad_box(bm['sand'], *[v for i in range(3) for v in sorted((sill[0][i], sill[1][i]))])
    for i in range(mullions):
        mu = u - half + 2 * half * (i + 1) / (mullions + 1)
        top = y1 + (math.sqrt(max(0.0, half * half - (mu - u) ** 2)) if arched else 0.0)
        quad_facing(bm['iron'], [P(mu - 0.07, y0, 0.09), P(mu + 0.07, y0, 0.09), P(mu + 0.07, top, 0.09), P(mu - 0.07, top, 0.09)], out)


def add_block(bm, x0, x1, z0, z1, top, cornices=(), parapet=0.0, pedestal=0.0):
    """Stone block on a plunging plinth, with moulded courses and an optional parapet with pedestals."""
    add_quad_box(bm['stone'], x0 - 0.15, x1 + 0.15, -1.8, 0.9, z0 - 0.15, z1 + 0.15)
    add_quad_box(bm['sand'], x0, x1, 0.9, top, z0, z1)
    for y, h, o in cornices:
        add_quad_box(bm['sand'], x0 - o, x1 + o, y, y + h, z0 - o, z1 + o)
    if parapet:
        for xa, xb, za, zb in ((x0, x0 + 0.4, z0, z1), (x1 - 0.4, x1, z0, z1), (x0, x1, z0, z0 + 0.4), (x0, x1, z1 - 0.4, z1)):
            add_quad_box(bm['sand'], xa, xb, top, top + parapet, za, zb)
    if pedestal:
        n = max(1, round((z1 - z0) / pedestal))
        for i in range(n + 1):
            z = z0 + (z1 - z0) * i / n
            add_quad_box(bm['sand'], x0 - 0.15, x0 + 0.5, top, top + parapet + 0.45, z - 0.32, z + 0.32)


def add_figure(bm_target, x, y, z, h):
    """Seated or standing figure as a tapered body, shoulders and head."""
    for r0, r1, ya, yb in ((0.30, 0.22, 0.0, 0.55), (0.24, 0.17, 0.55, 0.84), (0.09, 0.09, 0.84, 1.0)):
        rings = [[bm_target.verts.new((x + r * h * math.cos(t), y + yy * h, z + r * h * math.sin(t))) for t in [math.tau * i / 6 for i in range(6)]] for r, yy in ((r0, ya), (r1, yb))]
        for i in range(6):
            j = (i + 1) % 6
            bm_target.faces.new((rings[0][i], rings[1][i], rings[1][j], rings[0][j]))
        bm_target.faces.new(list(reversed(rings[1])))


def build_south_wing(bm):
    """Bahnhofplatz front: triumphal arch at its surveyed place, arcaded wings and two end pavilions."""
    front = -61.6
    add_quad_box(bm['stone'], front + 14.0, -20.0, -1.8, 9.6, 57.0, 137.0)
    add_quad_box(bm['tile'], front + 14.0, -20.0, 9.6, 10.0, 57.0, 137.0)

    for z0, z1 in ((55.5, 74.7), (93.7, 124.3)):
        add_block(bm, front, front + 14.0, z0, z1, 11.6, ((6.3, 0.35, 0.22), (11.0, 0.6, 0.45)), 0.75, 3.75)
        n = round((z1 - z0) / 3.75)
        for i in range(n):
            u = z0 + (z1 - z0) * (i + 0.5) / n
            add_opening(bm, 'x', front, -1, u, 1.12, 0.35, 3.75, segs=6, trim=0.34, mullions=1)
            add_opening(bm, 'x', front, -1, u, 0.62, 7.5, 9.8, arched=False, trim=0.2)
    for z0, z1 in ((48.4, 55.5), (124.3, 138.0)):
        add_block(bm, front - 0.9, front + 16.0, z0, z1, 12.6, ((6.3, 0.35, 0.22), (12.0, 0.65, 0.5)))
        add_mansard_roof(bm['zinc'], front - 1.3, front + 16.4, z0 - 0.4, z1 + 0.4, 12.65, 15.6, inset_x=5.6, inset_z=5.0)
        n = 2 if z1 < 60 else 3
        for i in range(n):
            u = z0 + (z1 - z0) * (i + 0.5) / n
            add_opening(bm, 'x', front - 0.9, -1, u, 1.12, 0.35, 3.75, trim=0.34, mullions=1)
            add_opening(bm, 'x', front - 0.9, -1, u, 0.66, 7.7, 10.2, arched=False, trim=0.2)
    for x in (-58.0, -53.5, -49.0):
        add_opening(bm, 'z', 138.0, 1, x, 1.12, 0.35, 3.75, trim=0.34, mullions=1)
        add_opening(bm, 'z', 138.0, 1, x, 0.66, 7.7, 10.2, arched=False, trim=0.2)

    # Triumphal arch
    f, zc = front - 1.8, 84.2
    back = f + 16.0
    for z0, z1 in ((74.7, 80.2), (88.2, 93.7)):
        add_block(bm, f, back, z0, z1, 15.4, ((6.3, 0.35, 0.22),))
        u = 0.5 * (z0 + z1) + (-0.6 if z0 < zc else 0.6)
        add_opening(bm, 'x', f, -1, u, 1.45, 0.2, 4.0, segs=8, trim=0.4)
        add_opening(bm, 'x', f, -1, u, 0.72, 8.3, 11.1, arched=False, trim=0.24)
        add_opening(bm, 'x', f, -1, u, 0.62, 13.0, 13.9, arched=False, trim=0.18)
        for dz in (0.35, 1.45):
            z = z1 - dz if z0 < zc else z0 + dz
            add_quad_box(bm['stone'], f - 1.15, f, -1.8, 3.4, z - 0.42, z + 0.42)
            add_quad_box(bm['sand'], f - 0.95, f, 3.4, 12.6, z - 0.32, z + 0.32)
            add_quad_box(bm['sand'], f - 1.15, f, 12.6, 13.5, z - 0.46, z + 0.46)
    segs, r, spring = 16, 4.0, 8.4
    P, out = wall_frame('x', f, -1)
    for i in range(segs):
        ta, tb = math.pi * i / segs, math.pi * (i + 1) / segs
        a, b = (zc - r * math.cos(ta), spring + r * math.sin(ta)), (zc - r * math.cos(tb), spring + r * math.sin(tb))
        quad_facing(bm['sand'], [P(*a), P(*b), P(b[0], 15.4), P(a[0], 15.4)], out)
        A, B = [(zc - (r + 0.75) * math.cos(t), spring + (r + 0.75) * math.sin(t)) for t in (ta, tb)]
        quad_facing(bm['sand'], [P(*a, 0.3), P(*b, 0.3), P(*B, 0.3), P(*A, 0.3)], out)
        m = (0.5 * (a[0] + b[0]) - zc, 0.5 * (a[1] + b[1]) - spring)
        quad_facing(bm['sand'], [P(*a, 0.3), P(*b, 0.3), P(*b, -9.0), P(*a, -9.0)], (0, -m[1], -m[0]))
    add_quad_box(bm['sand'], f, back, 13.6, 15.4, 80.2, 88.2)
    quad_facing(bm['glow'], [(f + 8.9, 0.2, zc - 4.1), (f + 8.9, 0.2, zc + 4.1), (f + 8.9, 13.5, zc + 4.1), (f + 8.9, 13.5, zc - 4.1)], (-1, 0, 0))
    for dz in (-2.4, -0.8, 0.8, 2.4):
        add_quad_box(bm['iron'], f + 8.7, f + 8.85, 0.2, 13.0, zc + dz - 0.08, zc + dz + 0.08)
    for y in (4.2, 8.4):
        add_quad_box(bm['iron'], f + 8.7, f + 8.85, y - 0.12, y + 0.12, zc - 4, zc + 4)
    add_quad_box(bm['sand'], f - 1.35, back + 0.4, 13.5, 14.3, 80.0 - 1.9, 88.4 + 1.9)
    add_quad_box(bm['sand'], f - 0.65, back + 0.5, 15.2, 16.1, 74.2, 94.2)
    # Attic with clock, sign, figures and flags
    add_quad_box(bm['sand'], f - 0.2, f + 7.5, 16.1, 21.4, 78.6, 89.8)
    add_quad_box(bm['stone'], f - 0.32, f, 16.9, 20.7, 81.0, 87.4)
    add_quad_box(bm['sand'], f - 0.75, f + 8.0, 21.2, 22.0, 78.1, 90.3)
    for z in (78.6, 80.8, 87.6, 89.8):
        add_quad_box(bm['sand'], f - 0.4, f + 0.4, 22.0, 23.3, z - 0.35, z + 0.35)
    for z0, z1 in ((78.6, 80.8), (87.6, 89.8)):
        add_quad_box(bm['sand'], f - 0.15, f + 0.15, 22.75, 23.05, z0, z1)
    for z, h in ((zc, 3.4), (zc - 1.9, 2.3), (zc + 1.9, 2.3), (zc - 3.0, 1.6), (zc + 3.0, 1.6)):
        add_figure(bm['stone'], f + 0.4, 22.0, z, h)
    for z in (79.4, 80.4, 88.0, 89.0):
        add_figure(bm['stone'], f - 0.55, 16.1, z, 2.9)
    for z, tint in ((78.4, 'flag_blue'), (zc, 'flag_red'), (90.0, 'flag_blue')):
        top = 30.5 if tint == 'flag_red' else 28.0
        add_quad_box(bm['zinc'], f + 1.6, f + 1.7, 22.0, top, z - 0.05, z + 0.05)
        two_sided(bm[tint], (f + 1.65, top - 1.9, z), (f + 1.45, top - 2.1, z + 2.0), (f + 1.45, top - 0.3, z + 2.0), (f + 1.65, top - 0.1, z))


def build_main_hall(bm):
    """Wanner hall of 1871: seven cross vaults, each with a lunette on both long sides."""
    x0, x1, z0, z1 = -20.0, 25.0, 48.0, 142.0
    bays = 7
    pitch = (z1 - z0) / bays
    eave, rise = 16.6, 3.4
    add_quad_box(bm['stone'], x0 - 0.2, x1 + 0.2, -1.8, 2.0, z0 - 0.1, z1 + 0.2)
    add_quad_box(bm['sand'], x0, x1, 2.0, eave, z0, z1)
    arc = [(-1.0, 0.0), (-0.66, 0.50), (-0.33, 0.86), (0.0, 1.0), (0.33, 0.86), (0.66, 0.50), (1.0, 0.0)]
    for b in range(bays):
        zc = z0 + pitch * (b + 0.5)
        half = 0.5 * pitch
        for (ua, ya), (ub, yb) in zip(arc, arc[1:]):
            za, zb = zc + ua * half, zc + ub * half
            ha, hb = eave + 0.35 + rise * ya, eave + 0.35 + rise * yb
            quad_facing(bm['vault'], [(x0 - 1.0, ha, za), (x0 - 1.0, hb, zb), (x1 + 1.0, hb, zb), (x1 + 1.0, ha, za)], (0, 1, 0))
            for x, sg in ((x0, -1), (x1, 1)):
                P, out = wall_frame('x', x, sg)
                quad_facing(bm['sand'], [P(za, eave), P(zb, eave), P(zb, hb), P(za, ha)], out)
                quad_facing(bm['sand'], [P(za, ha - 0.55, 1.0), P(zb, hb - 0.55, 1.0), P(zb, hb + 0.02, 1.0), P(za, ha + 0.02, 1.0)], out)
                quad_facing(bm['sand'], [P(za, ha - 0.55, 0.0), P(zb, hb - 0.55, 0.0), P(zb, hb - 0.55, 1.0), P(za, ha - 0.55, 1.0)], (0, -1, 0))
        add_quad_box(bm['vault'], x0 + 4.0, x1 - 4.0, eave + rise - 0.1, eave + rise + 1.3, zc - 1.5, zc + 1.5)
        for x, sg in ((x0, -1), (x1, 1)):
            add_opening(bm, 'x', x, sg, zc, 4.4, 10.3, 11.6, segs=10, trim=0.7, proud=0.35, mullions=5)
    for b in range(bays + 1):
        z = min(max(z0 + pitch * b, z0 + 0.8), z1 - 0.8)
        for xa, xb in ((x0 - 0.7, x0), (x1, x1 + 0.7)):
            add_quad_box(bm['sand'], xa, xb, 0.0, eave - 0.2, z - 0.8, z + 0.8)
    # East front over the low block
    add_quad_box(bm['sand'], x0, x1, eave, 19.6, z1 - 0.8, z1)
    add_quad_box(bm['sand'], x0 - 0.6, x1 + 0.6, 18.9, 19.7, z1 - 1.0, z1 + 0.7)
    for u in (-7.6, 12.6):
        add_opening(bm, 'z', z1, 1, u, 6.0, 10.6, 11.2, segs=12, trim=0.9, proud=0.4, mullions=5)
    for x in (x0, 2.5, x1):
        add_quad_box(bm['sand'], x - 1.3, x + 1.3, 0.0, 19.0, z1, z1 + 0.6)
    # West front over the concourse
    add_quad_box(bm['sand'], x0, x1, eave, 19.6, z0, z0 + 0.8)
    for u in (-15.5, -6.5, 2.5, 11.5, 20.5):
        add_opening(bm, 'z', z0, -1, u, 3.1, PLATFORM_TOP_Y, 5.6, segs=10, trim=0.6, proud=0.35, mullions=3)
    # Corner turrets with copper caps
    for x in (x0 + 0.6, x1 - 0.6):
        for z in (z0 + 1.8, z1 - 1.6):
            add_quad_box(bm['sand'], x - 1.9, x + 1.9, eave, 22.0, z - 1.6, z + 1.9)
            add_quad_box(bm['sand'], x - 2.3, x + 2.3, 21.6, 22.3, z - 2.0, z + 2.3)
            add_mansard_roof(bm['copper'], x - 2.1, x + 2.1, z - 1.8, z + 2.1, 22.3, 23.7, inset_x=1.3, inset_z=1.3)


def build_cross_hall(bm):
    """Glazed gable roof of the Querhalle between the platform hall and the main hall."""
    xa, xb, z0, z1, zc = -61.0, 66.0, 34.5, 48.0, 41.2
    eave, ridge = 10.4, 14.8
    for z, sg in ((z0 + 0.1, -1), (z1 - 0.1, 1)):
        two_sided(bm['glazing'], (xa, eave, z), (xb, eave, z), (xb, ridge, zc), (xa, ridge, zc))
        quad_facing(bm['slate'], [(xa, eave + 0.14, z), (xb, eave + 0.14, z), (xb, ridge + 0.14, zc), (xa, ridge + 0.14, zc)], (0, 1, 0))
        add_quad_box(bm['steel'], xa, xb, eave - 0.5, eave, z - 0.2, z + 0.2)
    x = xa
    while x <= xb + 0.1:
        for z in (z0, z1):
            add_beam_between(bm['steel'], (x, eave - 0.1, z), (x, ridge - 0.2, zc), 0.22, 0.35)
        add_quad_box(bm['steel'], x - 0.12, x + 0.12, eave - 0.1, eave + 0.1, z0, z1)
        x += (xb - xa) / 12
    for x in (-60.6, -43.0, 44.0, 65.6):
        add_quad_box(bm['steel'], x - 0.25, x + 0.25, 0.9, eave, z0 - 0.1, z0 + 0.4)
    for x, sg in ((xa, -1), (xb, 1)):
        P, out = wall_frame('x', x, sg)
        for za, zb in ((z0, z0 + 2.2), (z1 - 2.2, z1)):
            add_quad_box(bm['stone'], x - 0.5, x + 0.5, -1.8, eave, za, zb)
        add_quad_box(bm['sand'], x - 0.5, x + 0.5, 6.6, eave, z0, z1)
        for s in (z0, z1):
            f = bm['glow'].faces.new([bm['glow'].verts.new(P(*q, 0.1)) for q in ((s, eave), (zc, eave), (zc, ridge))])
            f.normal_update()
            if f.normal[0] * sg < 0:
                f.normal_flip()
    add_quad_box(bm['wall'], xa, xb, -1.8, PLATFORM_TOP_Y - 0.06, 34.0, z1)
    quad_facing(bm['asphalt'], [(xa, PLATFORM_TOP_Y, 34.0), (xb, PLATFORM_TOP_Y, 34.0), (xb, PLATFORM_TOP_Y, z1), (xa, PLATFORM_TOP_Y, z1)], (0, 1, 0))
    # Departure board of the concourse
    add_quad_box(bm['iron'], -3.2, 8.2, 6.9, 9.3, z1 - 1.3, z1 - 1.0)


def build_north_wing(bm):
    """North hall on Museumstrasse: one light metal roof on white piers with crossed bracing."""
    x0, x1, z0, z1 = 25.8, 62.5, 48.4, 128.5
    roof = ((x0, 11.4), (37.0, 14.0), (x1 + 1.6, 10.6))
    for (xa, ya), (xb, yb) in zip(roof, roof[1:]):
        quad_facing(bm['zinc'], [(xa, ya, z0 - 1), (xb, yb, z0 - 1), (xb, yb, z1 + 1), (xa, ya, z1 + 1)], (0, 1, 0))
        quad_facing(bm['zinc'], [(xa, ya - 0.5, z0 - 1), (xb, yb - 0.5, z0 - 1), (xb, yb - 0.5, z1 + 1), (xa, ya - 0.5, z1 + 1)], (0, -1, 0))
        for z, sg in ((z0 - 1, -1), (z1 + 1, 1)):
            quad_facing(bm['zinc'], [(xa, ya - 0.5, z), (xb, yb - 0.5, z), (xb, yb, z), (xa, ya, z)], (0, 0, sg))
        for z, sg, face in ((z0, -1, 'sand'), (z1, 1, 'pier')):
            quad_facing(bm[face], [(xa, -1.8, z), (min(xb, x1), -1.8, z), (min(xb, x1), yb - 0.5, z), (xa, ya - 0.5, z)], (0, 0, sg))
    quad_facing(bm['zinc'], [(x1 + 1.6, 10.1, z0 - 1), (x1 + 1.6, 10.1, z1 + 1), (x1 + 1.6, 10.6, z1 + 1), (x1 + 1.6, 10.6, z0 - 1)], (1, 0, 0))
    for za, zb in ((68.0, 75.5), (92.0, 99.5)):
        quad_facing(bm['glazing'], [(28.0, 12.05, za), (35.5, 13.80, za), (35.5, 13.80, zb), (28.0, 12.05, zb)], (0, 1, 0))
    quad_facing(bm['glow'], [(x1 - 2.6, 1.2, z0), (x1 - 2.6, 1.2, z1), (x1 - 2.6, 10.3, z1), (x1 - 2.6, 10.3, z0)], (1, 0, 0))
    add_quad_box(bm['stone'], x1 - 3.0, x1 - 2.4, -1.8, 1.2, z0, z1)
    for x in (30.5, 37.2, 43.9, 50.6, 57.3):
        add_opening(bm, 'z', z0, -1, x, 2.4, PLATFORM_TOP_Y, 4.6, segs=8, trim=0.5, proud=0.3, mullions=3)
    n = 7
    step = (z1 - z0 - 1.8) / n
    for i in range(n + 1):
        z = z0 + 0.9 + step * i
        add_quad_box(bm['pier'], x1 - 2.6, x1 + 0.6, -1.8, 10.2, z - 0.9, z + 0.9)
        if i == n:
            break
        za, zb = z + 0.9, z + step - 0.9
        for y in (4.6, 7.0, 9.8):
            add_quad_box(bm['pier'], x1 - 1.0, x1 - 0.8, y - 0.12, y + 0.12, za, zb)
        cells = 4
        for c in range(cells):
            u, v = za + (zb - za) * c / cells, za + (zb - za) * (c + 1) / cells
            for a, b in (((u, 7.0), (v, 9.8)), ((u, 9.8), (v, 7.0))):
                add_beam_between(bm['pier'], (x1 - 0.9, a[1], a[0]), (x1 - 0.9, b[1], b[0]), 0.16, 0.16)
    # Stone links from the wing to the east block
    add_block(bm, 25.8, 44.0, 129.5, 141.5, 10.2, ((9.6, 0.6, 0.4),), 0.7)
    for x in (30.0, 35.0, 40.0):
        add_opening(bm, 'z', 141.5, 1, x, 1.2, 0.35, 3.9, trim=0.34, mullions=1)


def build_east_block(bm):
    """Low arcaded range on Bahnhofquai."""
    x0, x1, z0, z1 = -27.5, 32.5, 142.0, 153.6
    add_block(bm, x0, x1, z0, z1, 8.6, ((5.9, 0.3, 0.2), (8.1, 0.55, 0.45)), 0.8)
    for i in range(13):
        x = x0 + (x1 - x0) * (i + 0.5) / 13
        add_opening(bm, 'z', z1, 1, x, 1.45, 0.3, 3.9, segs=8, trim=0.4, mullions=1)
        add_quad_box(bm['sand'], x - 2.55, x - 2.05, 8.6, 9.8, z1 - 0.5, z1 + 0.15)
    for x, sg in ((x0, -1), (x1, 1)):
        for u in (145.0, 150.6):
            add_opening(bm, 'x', x, sg, u, 1.45, 0.3, 3.9, segs=8, trim=0.4, mullions=1)


def build_forecourt(bm):
    """Paving round the station and the Alfred Escher fountain on Bahnhofplatz."""
    y = 0.10
    for x0, x1, z0, z1 in ((-76.0, -58.0, -20.0, 128.0), (-58.0, -47.0, 80.0, 88.4), (62.0, 80.0, 36.0, 128.0), (80.0, 112.0, 112.0, 128.0)):
        quad_facing(bm['asphalt'], [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], (0, 1, 0))
    # The bank of the Limmat runs across the far corner.
    quad_facing(bm['asphalt'], [(-76.0, y, 128.0), (112.0, y, 128.0), (112.0, y, 148.0), (-76.0, y, 214.0)], (0, 1, 0))
    quad_facing(bm['asphalt'], [(112.0, y, 148.0), (34.0, y, 210.0), (-21.0, y, 212.0), (-76.0, y, 214.0)], (0, 1, 0))
    x, z = -81.0, 84.2
    add_prism_xz(bm['stone'], [(x + 4.6 * math.cos(t), z + 4.6 * math.sin(t)) for t in [-math.tau * i / 16 for i in range(16)]], -0.6, 0.85)
    for h0, h1, r in ((0.85, 2.2, 1.9), (2.2, 5.6, 1.15), (5.6, 6.0, 1.45)):
        add_quad_box(bm['stone'], x - r, x + r, h0, h1, z - r, z + r)
    add_figure(bm['copper'], x, 6.0, z, 3.6)
    for dx, dz in ((-1.6, 0), (1.6, 0), (0, -1.6), (0, 1.6)):
        add_figure(bm['copper'], x + dx, 2.2, z + dz, 2.1)


def build_headhouse(bm, uv_sign, uv_clock):
    build_main_hall(bm)
    build_cross_hall(bm)
    build_south_wing(bm)
    build_north_wing(bm)
    build_east_block(bm)
    build_forecourt(bm)
    add_sign_cell(bm['sign'], uv_sign, -63.76, 17.55, 84.2, 5.6, 1.4, 'x', -1, 12, span=2)
    for x, z, r, axis in ((-63.80, 84.2, 0.95, 'x'), (2.5, 47.5, 0.8, 'z')):
        add_mondaine_clock(bm['clock'], uv_clock, bm['iron'], x, 19.55 if axis == 'x' else 10.4, z, radius=r, rod_top_y=None, facing=axis, segs=24)


# sRGB vertex colours
STEEL = (0.42, 0.425, 0.42, 1.0)
ROOF_BOARDS = (0.21, 0.20, 0.19, 1.0)
ZINC = (0.68, 0.70, 0.72, 1.0)
VAULT = (0.40, 0.385, 0.37, 1.0)
PIER = (0.86, 0.86, 0.84, 1.0)
COPPER = (0.36, 0.50, 0.44, 1.0)
TILE = (0.52, 0.37, 0.27, 1.0)
BIN = (0.84, 0.84, 0.80, 1.0)
YELLOW = (0.92, 0.70, 0.10, 1.0)
SCREEN = (0.10, 0.36, 0.72, 1.0)
FLAG_RED = (0.80, 0.10, 0.12, 1.0)
FLAG_BLUE = (0.20, 0.52, 0.80, 1.0)
IRON = (0.17, 0.18, 0.20, 1.0)
FURNITURE = (0.40, 0.41, 0.42, 1.0)
CONCRETE = (0.86, 0.87, 0.88, 1.0)
CONCRETE_WALL = (0.70, 0.70, 0.70, 1.0)
DARK_VOID = (0.16, 0.16, 0.17, 1.0)

# Half-nave rib, column centre to crown: (top edge x, y, bottom edge x, y) for a half span of 8.7 m.
RIB = (
    (0.0, 0.96, 0.27, 0.96),
    (0.0, 4.20, 0.36, 4.20),
    (0.0, 6.00, 0.64, 5.70),
    (0.0, 7.50, 1.20, 6.95),
    (1.4, 8.45, 2.15, 8.05),
    (3.0, 9.65, 3.55, 9.02),
    (4.6, 10.85, 5.05, 10.08),
    (6.7, 12.05, 6.85, 11.28),
    (8.7, 12.55, 8.70, 11.85),
)


def quad(bm, a, b, c, d):
    bm.faces.new([bm.verts.new(p) for p in (a, b, c, d)])


def quad_facing(bm, pts, toward):
    """Quad wound so its normal points along `toward`."""
    a, b, c = pts[0], pts[1], pts[2]
    u = [b[i] - a[i] for i in range(3)]
    v = [c[i] - a[i] for i in range(3)]
    n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    quad(bm, *(pts if sum(n[i] * toward[i] for i in range(3)) >= 0 else pts[::-1]))


def two_sided(bm, a, b, c, d):
    quad(bm, a, b, c, d)
    quad(bm, d, c, b, a)


def add_half_rib(bm, x0, xc, z, full):
    """Riveted plate arm from the column at x0 to the crown at xc, with a flange along its lower edge."""
    k = (xc - x0) / 8.7
    side = 1 if k > 0 else -1
    rows = RIB if full else (RIB[0], RIB[2], RIB[3], RIB[5], RIB[7], RIB[8])
    web, flange = 0.11, 0.30
    for (ta, ya, ba, wa), (tb, yb, bb, wb) in zip(rows, rows[1:]):
        t0, t1, b0, b1 = x0 + ta * k, x0 + tb * k, x0 + ba * k, x0 + bb * k
        for dz in (-web, web):
            quad_facing(bm, [(t0, ya, z + dz), (t1, yb, z + dz), (b1, wb, z + dz), (b0, wa, z + dz)], (0, 0, dz))
        quad_facing(bm, [(b0, wa, z - flange), (b1, wb, z - flange), (b1, wb, z + flange), (b0, wa, z + flange)], (side, -1.2, 0))
        if full:
            for dz in (-flange, flange):
                quad_facing(bm, [(b0, wa, z + dz), (b1, wb, z + dz), (b1, wb + 0.09, z + dz), (b0, wa + 0.09, z + dz)], (0, 0, dz))


def add_nave_cladding(bm_steel, bm_glazing, bm_boards, bm_roof, xa, xb, z0, z1):
    """Glazed lower slopes, dark roof boards and the raised ridge skylight of one nave."""
    xc = 0.5 * (xa + xb)
    for x0 in (xa, xb):
        k = (xc - x0) / 8.7

        def strip(bm, o0, y0, o1, y1):
            two_sided(bm, (x0 + o0 * k, y0, z0), (x0 + o1 * k, y1, z0), (x0 + o1 * k, y1, z1), (x0 + o0 * k, y0, z1))

        strip(bm_glazing, 0.55, 7.98, 4.7, 11.08)
        for bm, lift, up in ((bm_boards, 0.0, -1), (bm_roof, 0.10, 1)):
            for oa, ya, ob, yb in ((0.5, 7.96, 4.7, 11.08), (4.7, 11.08, 7.1, 12.42)):
                if up > 0 or oa > 1:
                    ends = ((oa, ya, z0), (ob, yb, z0), (ob, yb, z1), (oa, ya, z1))
                    quad_facing(bm, [(x0 + o * k, y + lift, z) for o, y, z in ends], (0, up, 0))
        strip(bm_steel, 7.1, 12.42, 7.1, 12.95)
        strip(bm_glazing, 7.1, 12.95, 8.7, 13.55)
        for o, y in ((0.75, 7.95), (4.7, 10.95), (7.1, 12.30)):
            x = x0 + o * k
            add_quad_box(bm_steel, x - 0.13, x + 0.13, y - 0.24, y + 0.04, z0, z1)


def build_platform_hall(bm_steel, bm_glazing, bm_boards, bm_roof, bm_glow):
    """Six-nave Perronhalle of 1933. A seventh, narrower nave covers the game's own track pair."""
    ribs = [HALL_Z0 + 0.4 + RIB_PITCH * i for i in range(int((HALL_Z1 - HALL_Z0) / RIB_PITCH) + 1)]
    for i, (xa, xb) in enumerate(zip(COLUMN_XS, COLUMN_XS[1:])):
        z1 = HALL_Z1
        xc = 0.5 * (xa + xb)
        add_nave_cladding(bm_steel, bm_glazing, bm_boards, bm_roof, xa, xb, HALL_Z0, z1)
        for z in ribs:
            if z < z1:
                add_half_rib(bm_steel, xa, xc, z, 2 <= i <= 5)
                add_half_rib(bm_steel, xb, xc, z, 2 <= i <= 5)
        for z in range(-280, 24, 11):
            add_quad_box(bm_steel, xc - 3.05, xc - 2.95, 9.4, 11.6, z - 0.05, z + 0.05)
            add_quad_box(bm_glow, xc - 3.2, xc - 2.8, 9.1, 9.4, z - 0.2, z + 0.2)
    for x in COLUMN_XS:
        add_quad_box(bm_steel, x - 0.55, x + 0.55, 7.45, 7.75, HALL_Z0, HALL_Z1)


# (x0, x1, z0, z1, edges, detailed): left platforms sit at their surveyed edges.
PLATFORMS = (
    (1.68, 5.95, -277.0, HALL_Z1, ('neg', 'pos'), True),
    (13.8, 23.1, -300.0, HALL_Z1, ('neg', 'pos'), True),
    (30.8, 40.4, -300.0, HALL_Z1, ('neg', 'pos'), False),
    (48.1, 57.0, -300.0, HALL_Z1, ('neg', 'pos'), False),
    (-11.28, -5.88, -258.0, HALL_Z1, ('neg', 'pos'), True),
    (-24.04, -18.84, -238.0, HALL_Z1, ('neg', 'pos'), True),
    (-37.8, -31.7, -300.0, HALL_Z1, ('neg', 'pos'), False),
    (-55.1, -45.7, -300.0, HALL_Z1, ('neg', 'pos'), False),
)


def build_platforms(bm_asphalt, bm_concrete, bm_wall, bm_tactile, bm_iron):
    top = PLATFORM_TOP_Y
    for x0, x1, z0, z1, edges, detailed in PLATFORMS:
        add_quad_box(bm_wall, x0 + 0.10, x1 - 0.10, -0.65, top - 0.16, z0, z1)
        add_quad_box(bm_asphalt, x0 + 0.34, x1 - 0.34, top - 0.05, top, z0, z1)
        for edge in edges:
            s = 1 if edge == 'neg' else -1
            x = x0 if edge == 'neg' else x1
            xa, xb = sorted((x, x + s * 0.34))
            add_quad_box(bm_concrete, xa, xb, top - 0.18, top + 0.003, z0, z1)
            lines = [0.62 + 0.085 * i for i in range(4)] if detailed else [0.66]
            for o in lines:
                xa, xb = sorted((x + s * o, x + s * (o + (0.04 if detailed else 0.24))))
                quad_facing(bm_tactile, [(xa, top + 0.008, z0 + 1), (xb, top + 0.008, z0 + 1), (xb, top + 0.008, z1 - 7), (xa, top + 0.008, z1 - 7)], (0, 1, 0))
        quad_facing(bm_asphalt, [(x0, top, z0), (x1, top, z0), (x1, 0.05, z0 - 5.4), (x0, 0.05, z0 - 5.4)], (0, 1, 0))
        add_quad_box(bm_wall, x0, x1, -0.65, 0.06, z0 - 5.4, z0)
    # Cross-platform behind the buffers, with its own guide line
    add_quad_box(bm_wall, -45.0, 60.0, -0.65, top - 0.06, 32.2, HALL_Z1)
    add_quad_box(bm_asphalt, -45.0, 60.0, top - 0.06, top + 0.001, 32.2, HALL_Z1)
    for i in range(4):
        z = 34.2 + 0.085 * i
        quad_facing(bm_tactile, [(-44, top + 0.008, z), (59, top + 0.008, z), (59, top + 0.008, z + 0.04), (-44, top + 0.008, z + 0.04)], (0, 1, 0))
    # Track bed under the whole hall: the kit ground shows lawn and the culverted Sihl here
    add_quad_box(bm_asphalt, -62.0, 66.0, -0.62, -0.40, HALL_Z0 - 9.0, 34.0)
    add_quad_box(bm_wall, 5.9, 13.9, -0.62, -0.19, HALL_Z0 - 9.0, 34.0)
    for tx in ACTIVE_TRACK_XS + (7.5, 11.75, 24.45, 29.45, 41.9, 46.6):
        add_buffer_stop(bm_iron, bm_tactile, tx, TERMINUS_END_Z)


def add_stair_parapet(bm_concrete, bm_void, bm_sign, uv_sign, x, z, half=1.75):
    """Concrete stair walls of the ShopVille and Sihlquai passages: a portal frame that slopes down to a parapet."""
    y0 = PLATFORM_TOP_Y
    side = ((0.0, 0.0), (0.35, 3.05), (1.55, 3.05), (2.7, 1.75), (9.2, 1.30), (9.7, 0.0))
    t = 0.26
    for s in (-1, 1):
        xo, xi = x + s * half, x + s * (half - t)
        for xs, face in ((xo, s), (xi, -s)):
            pts = [(xs, y0 + y, z + dz) for dz, y in side]
            for i in range(1, len(pts) - 1):
                a, b, c = pts[0], pts[i], pts[i + 1]
                n = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])
                bm_concrete.faces.new([bm_concrete.verts.new(p) for p in ((a, b, c) if n * face > 0 else (a, c, b))])
        for (za, ya), (zb, yb) in zip(side, side[1:]):
            quad_facing(bm_concrete, [(xo, y0 + ya, z + za), (xo, y0 + yb, z + zb), (xi, y0 + yb, z + zb), (xi, y0 + ya, z + za)], (0, 1, (yb - ya) * -1e-3 - (0.5 if za == 0.0 else 0.0)))
    add_quad_box(bm_concrete, x - half, x + half, y0 + 2.55, y0 + 3.05, z + 0.32, z + 1.55)
    add_quad_box(bm_concrete, x - half, x + half, y0, y0 + 1.30, z + 9.2, z + 9.5)
    quad_facing(bm_void, [(x - half + t, y0 + 0.01, z + 0.3), (x + half - t, y0 + 0.01, z + 0.3), (x + half - t, y0 + 0.01, z + 9.2), (x - half + t, y0 + 0.01, z + 9.2)], (0, 1, 0))
    add_sign_cell(bm_sign, uv_sign, x, y0 + 2.8, z + 0.29, 2.9, 0.40, 'z', -1, 14, span=2)


def add_sign_cell(bm_sign, uv_sign, x, y, z, w, h, axis, facing, cell, span=1):
    """One face of a square SBB sign: cells 0-15 fill the lower half of the Zürich sign atlas, 8 to a row."""
    u0, v0 = (cell % 8) / 8, 0.5 + (cell // 8) * 0.25
    u1, v1 = u0 + span / 8, v0 + 0.25
    hw, hh = w / 2, h / 2
    if axis == 'x':
        left, right = (z - hw, z + hw) if facing < 0 else (z + hw, z - hw)
        p = [(x, y - hh, left), (x, y - hh, right), (x, y + hh, right), (x, y + hh, left)]
    else:
        left, right = (x + hw, x - hw) if facing < 0 else (x - hw, x + hw)
        p = [(left, y - hh, z), (right, y - hh, z), (right, y + hh, z), (left, y + hh, z)]
    f = bm_sign.faces.new([bm_sign.verts.new(q) for q in p])
    for loop, uv in zip(f.loops, ((u0, 1 - v1), (u1, 1 - v1), (u1, 1 - v0), (u0, 1 - v0))):
        loop[uv_sign].uv = uv


def add_track_signs(bm_sign, uv_sign, bm_steel, x, z, left, right, sector):
    """Square signs on both sides of a column, facing along the track: number towards its track, sector inside."""
    y, size = PLATFORM_TOP_Y + 3.35, 0.62
    add_quad_box(bm_steel, x - 1.75, x + 1.75, y - 0.04, y + 0.04, z - 0.04, z + 0.04)
    for side, track in ((-1, left), (1, right)):
        for off, cell in ((0.72, sector), (1.38, track)):
            cx = x + side * off
            add_quad_box(bm_steel, cx - 0.32, cx + 0.32, y - 0.32, y + 0.32, z - 0.07, z + 0.07)
            for face in (-1, 1):
                add_sign_cell(bm_sign, uv_sign, cx, y, z + face * 0.09, size, size, 'z', face, cell)


def add_bench(bm, x, z):
    """Steel bench with seat and back slats."""
    y = PLATFORM_TOP_Y
    for dz in (-0.95, 0.95):
        add_quad_box(bm, x - 0.27, x + 0.27, y, y + 0.42, z + dz - 0.03, z + dz + 0.03)
        add_quad_box(bm, x - 0.03, x + 0.03, y + 0.42, y + 0.86, z + dz - 0.03, z + dz + 0.03)
    for ox in (-0.20, -0.07, 0.07, 0.20):
        add_quad_box(bm, x + ox - 0.05, x + ox + 0.05, y + 0.42, y + 0.455, z - 1.15, z + 1.15)
    for oy in (0.60, 0.72, 0.84):
        add_quad_box(bm, x - 0.02, x + 0.02, y + oy - 0.045, y + oy + 0.045, z - 1.15, z + 1.15)


def build_furniture(bm_furn, bm_white, bm_yellow, bm_blue, bm_concrete, bm_void, bm_steel, bm_sign, uv_sign, bm_clock, uv_clock, bm_iron):
    y0 = PLATFORM_TOP_Y
    ribs = [HALL_Z0 + 0.4 + RIB_PITCH * i for i in range(21)]
    # Platform 12/13 faces the seat across tracks 11 and 12
    for z in (-172.0, -106.0, -57.0, -22.0, 9.0):
        add_stair_parapet(bm_concrete, bm_void, bm_sign, uv_sign, 18.5, z)
    for z in (-150.0, -84.0, -20.0):
        add_stair_parapet(bm_concrete, bm_void, bm_sign, uv_sign, 35.6, z)
    for z in (-120.0, -46.0):
        add_stair_parapet(bm_concrete, bm_void, bm_sign, uv_sign, -8.58, z, half=1.35)
    for i in range(1, 20, 2):
        sector = 8 + min(3, (19 - i) // 5)
        add_track_signs(bm_sign, uv_sign, bm_steel, 18.5, ribs[i], 4, 5, sector)
        add_track_signs(bm_sign, uv_sign, bm_steel, -8.58, ribs[i], 1, 0, sector)
        add_track_signs(bm_sign, uv_sign, bm_steel, 5.0, ribs[i], 2, 3, sector)
        if i % 4 == 1:
            add_track_signs(bm_sign, uv_sign, bm_steel, 35.6, ribs[i], 6, 7, sector)
    for x, zs in ((18.5, (-190.0, -128.0, -72.0, -36.0, -6.0)), (4.6, (-176.0, -112.0, -62.0, -30.5, 9.8)), (-8.58, (-140.0, -74.0, -10.0)), (-21.44, (-120.0, -40.0, 8.0)), (35.6, (-60.0, 6.0))):
        for z in zs:
            add_bench(bm_furn, x, z)
    # Recycling stations, timetable stands and hanging departure screens (positions estimated from a cab video)
    for x, z in ((16.2, -38.5), (16.2, -3.0), (20.6, -70.0), (16.2, -101.0), (-7.4, -30.0), (4.7, -48.0), (4.7, 15.0), (4.7, -88.0), (4.7, -140.0)):
        add_quad_box(bm_white, x - 0.32, x + 0.32, y0, y0 + 1.12, z - 0.9, z + 0.9)
    for x, z in ((21.0, -12.0), (16.0, 20.0), (-9.6, -22.0), (4.6, -25.5), (4.6, -75.0), (16.4, -88.0)):
        add_quad_box(bm_yellow, x - 0.4, x + 0.4, y0, y0 + 1.5, z - 0.35, z + 0.35)
    for x in (5.0, 18.5, -8.58):
        for i in (4, 8, 12, 16):
            z = ribs[i] + 5.0
            add_quad_box(bm_blue, x - 0.85, x + 0.85, y0 + 3.1, y0 + 3.65, z - 0.08, z + 0.08)
            add_quad_box(bm_steel, x - 0.04, x + 0.04, y0 + 3.65, 7.5, z - 0.04, z + 0.04)
    # Station name boards (upper half of the atlas) and clocks
    for x, z, face in ((14.6, -46.5, -1), (14.6, -13.6, -1), (14.6, 3.0, -1), (-11.0, -13.6, 1)):
        add_name_board(bm_sign, uv_sign, bm_steel, x, y0 + 2.75, z, face)
    for x, i in ((18.5, 17), (18.5, 11), (5.0, 18), (-8.58, 17)):
        add_mondaine_clock(bm_clock, uv_clock, bm_iron, x, y0 + 3.9, ribs[i] + 1.3, radius=0.42, rod_top_y=7.5, facing='x')
        add_mondaine_clock(bm_clock, uv_clock, bm_iron, x, y0 + 3.9, ribs[i] - 1.3, radius=0.42, rod_top_y=7.5, facing='z')


def add_name_board(bm_sign, uv_sign, bm_steel, x, y, z, face, w=2.6, h=0.65):
    for dz in (-w * 0.36, w * 0.36):
        add_quad_box(bm_steel, x - 0.04, x + 0.04, PLATFORM_TOP_Y, y + h / 2, z + dz - 0.04, z + dz + 0.04)
    add_quad_box(bm_steel, x - 0.05, x + 0.05, y - h / 2 - 0.03, y + h / 2 + 0.03, z - w / 2 - 0.03, z + w / 2 + 0.03)
    for f in (-1, 1):
        xs = x + f * 0.07
        left, right = (z - w / 2, z + w / 2) if f < 0 else (z + w / 2, z - w / 2)
        q = bm_sign.faces.new([bm_sign.verts.new(p) for p in ((xs, y - h / 2, left), (xs, y - h / 2, right), (xs, y + h / 2, right), (xs, y + h / 2, left))])
        for loop, uv in zip(q.loops, ((0, 0.5), (1, 0.5), (1, 1), (0, 1))):
            loop[uv_sign].uv = uv


def create_sockets(root):
    """Named socket_* Empties as the single coordinate source of truth for runtime wiring & CI."""
    sock_grp = make_group('station_sockets', (0.0, 0.0, 0.0), parent=root)

    make_socket('socket_sign_0', (5.0, 4.31, 13.7), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_track_sign'})
    make_socket('socket_sign_1', (5.0, 4.31, -19.2), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_track_sign'})
    make_socket('socket_sign_2', (-8.58, 4.31, 13.7), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_track_sign'})
    make_socket('socket_clock_0', (5.0, 4.86, 6.8), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_mondaine'})
    make_socket('socket_clock_1', (-8.58, 4.86, -9.6), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_mondaine'})
    make_socket('socket_departure_board_0', (5.0, 4.15, 18.0), rot_y=0.0, parent=sock_grp, extras={'kind': 'sbb_departure'})

    # Permanent 2-PointLight canopy pool sockets (strictly <= 2!)
    make_socket('socket_canopy_light_0', (4.35, 4.60, -17.0), parent=sock_grp, extras={'kind': 'canopy_light'})
    make_socket('socket_canopy_light_1', (4.35, 4.60, 10.0), parent=sock_grp, extras={'kind': 'canopy_light'})

    # Permanent 4-instance animated traveler pool sockets (exact PLATFORM_TOP_Y = 0.96 m!)
    make_socket('socket_traveler_0', (3.95, PLATFORM_TOP_Y, -16.2), rot_y=-1.45, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_1', (4.85, PLATFORM_TOP_Y, -4.5), rot_y=-1.65, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_2', (3.85, PLATFORM_TOP_Y, 12.5), rot_y=-1.25, parent=sock_grp, extras={'kind': 'traveler'})
    make_socket('socket_traveler_3', (-7.45, PLATFORM_TOP_Y, -4.0), rot_y=1.45, parent=sock_grp, extras={'kind': 'traveler'})

    # Ground footprint corner sockets (for exclusion & CI bounds audit)
    make_socket('socket_ground_footprint_0', (-64.0, 0.0, -297.0), parent=sock_grp)
    make_socket('socket_ground_footprint_1', (65.0, 0.0, -297.0), parent=sock_grp)
    make_socket('socket_ground_footprint_2', (65.0, 0.0, 167.0), parent=sock_grp)
    make_socket('socket_ground_footprint_3', (-64.0, 0.0, 167.0), parent=sock_grp)


def build_zurich_hb(out_path):
    reset_scene()
    mats = get_station_materials()
    root = make_group('ZurichHB_HeroRoot')
    grp_struct = make_group('hero_structure', parent=root)
    grp_detail = make_group('hero_detail', parent=root)

    names = 'sand stone asphalt slate iron steel boards zinc vault pier copper tile flag_red flag_blue glazing glow tactile concrete wall void furn bin yellow screen sign clock'
    bm = {name: bmesh.new() for name in names.split()}
    uv_sign = bm['sign'].loops.layers.uv.verify()
    uv_clock = bm['clock'].loops.layers.uv.verify()

    build_headhouse(bm, uv_sign, uv_clock)
    build_platform_hall(bm['steel'], bm['glazing'], bm['boards'], bm['slate'], bm['glow'])
    build_platforms(bm['asphalt'], bm['concrete'], bm['wall'], bm['tactile'], bm['iron'])
    build_furniture(bm['furn'], bm['bin'], bm['yellow'], bm['screen'], bm['concrete'], bm['void'], bm['steel'], bm['sign'], uv_sign, bm['clock'], uv_clock, bm['iron'])

    masonry = merge_bmeshes_with_colors([
        (bm['sand'], (0.80, 0.80, 0.79, 1.0)),
        (bm['stone'], (0.67, 0.67, 0.67, 1.0)),
    ])
    concrete = merge_bmeshes_with_colors([(bm['concrete'], CONCRETE), (bm['wall'], CONCRETE_WALL), (bm['void'], DARK_VOID)])
    steel = merge_bmeshes_with_colors([(bm['steel'], STEEL), (bm['boards'], ROOF_BOARDS), (bm['iron'], IRON),
        (bm['zinc'], ZINC), (bm['vault'], VAULT), (bm['pier'], PIER), (bm['copper'], COPPER), (bm['tile'], TILE),
        (bm['screen'], SCREEN), (bm['flag_red'], FLAG_RED), (bm['flag_blue'], FLAG_BLUE)])
    furniture = merge_bmeshes_with_colors([(bm['furn'], FURNITURE), (bm['bin'], BIN), (bm['yellow'], YELLOW)])

    finish_bm_mesh('headhouse_and_plinth_stone', masonry, mats['sandstone_warm'], grp_struct, uv_scale=0.35)
    finish_bm_mesh('platforms_asphalt', bm['asphalt'], mats['asphalt_platform'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('platforms_concrete', concrete, mats['concrete_arch'], grp_struct, uv_scale=0.25)
    finish_bm_mesh('roofs_slate', bm['slate'], mats['roof_slate'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('gleishalle_steel', steel, mats['steel_painted'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('gleishalle_glazing', bm['glazing'], mats['glass_ribbed'], grp_struct, uv_scale=0.30)
    finish_bm_mesh('windows_and_luminaires_glow', bm['glow'], mats['window_glow'], grp_struct, uv_scale=0.40)
    finish_bm_mesh('platforms_safety_tactile', bm['tactile'], mats['safety_tactile'], grp_struct, uv_scale=0.50)
    finish_bm_mesh('furniture_benches_bins', furniture, mats['steel_painted'], grp_detail, uv_scale=0.60)
    finish_bm_mesh('sbb_station_signs', bm['sign'], mats['sign_board'], grp_detail, uv_mode='keep')
    finish_bm_mesh('sbb_mondaine_clocks', bm['clock'], mats['clock_face'], grp_detail, uv_mode='keep')

    create_sockets(root)
    export_glb(out_path, merge_by_material=False)


if __name__ == '__main__':
    argv = sys.argv
    idx = argv.index('--') if '--' in argv else len(argv)
    args = argv[idx + 1:]
    out = args[0] if args else os.path.abspath(os.path.join(_BLENDER_DIR, '..', '..', '..', 'public', 'stations', 'zurich-hb.hero.glb'))
    build_zurich_hb(out)
