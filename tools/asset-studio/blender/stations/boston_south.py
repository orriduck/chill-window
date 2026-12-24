"""Boston South, in the MassGIS stop frame. Build with build-station-hero.mjs --only boston-south."""
import json
import math
from pathlib import Path
import sys

import bmesh

BLENDER = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BLENDER))
from station_common import (add_beam_between, add_prism_xz, add_quad_box, add_sbb_hanging_sign,
                            add_slatted_bench, export_glb, finish_bm_mesh, get_station_materials,
                            make_group, make_socket, paint_bmesh_color, reset_scene)

arch = json.loads((BLENDER.parents[2] / 'docs/landscape/stations/arch/boston-south.arch.json').read_text())
ways = arch['ways']
TRACK = BLENDER.parents[1] / 'station-refs/boston-entry/track4.json'
fold = json.loads((BLENDER.parents[2] / 'docs/landscape/stations/arch/boston-south.fold.json').read_text())
arch['headhouse'] = [fold['ways']['241933476']['points'][:-1]]
reset_scene()
root = make_group('BostonSouth')
mats = get_station_materials()
concrete, granite, asphalt, iron, steel, pane, coping, roof, light = [bmesh.new() for _ in range(9)]
benches, signs, dial = bmesh.new(), bmesh.new(), bmesh.new()


def prism(mesh, ring, lo, hi):
    add_prism_xz(mesh, [(l, a) for a, l in ring], lo, hi)


def beam(mesh, p, q, y, width, height):
    add_beam_between(mesh, (p[1], y, p[0]), (q[1], y, q[0]), width, height, True)


def edges(ring):
    return zip(ring, ring[1:] + ring[:1])


def branch_sections(rows, running, width, turnout=False):
    """Last two spans of 947132374 meet 947132373 at node 408467486.

    Keep the original horizontal edges. Carry track 4's bank through the shared
    crossing, fading in from the preceding independent branch section. The relief
    follows the model wheel profile, not an as-built switch specification.
    """
    def section(z, x):
        # Intersect the plan point with the fitted cross sections, not world Y.
        along = z
        for _ in range(4):
            a, b = next((a, b) for a, b in zip(running, running[1:]) if a[0] >= along >= b[0])
            t = (along-a[0])/(b[0]-a[0])
            _, centre, h, dz, dx, dy = (u+(v-u)*t for u, v in zip(a, b))
            left = (x-centre)/dx
            along = z-dz*left
        return left, h+dy*left

    yield from rows[:-3]
    for i in (-3, -2):
        def edge(side, t):
            a, b = rows[i][side], rows[i+1][side]
            return tuple(u+(v-u)*t for u, v in zip(a, b))

        def row(times, relief=0):
            result = []
            for side, t in enumerate(times):
                x, y, z = edge(side, t)
                left, height = section(z, x)
                # The two long turnouts sit on their own level ties. Propagating
                # track 4 cant across the whole throat buries the opposite rail.
                if turnout:
                    height *= max(0, min(1, (2.6-abs(left))/1.4))
                # Preserve the bed underside and its original ground contact.
                # Only the crown follows the rail seat. Steel keeps its web.
                if width == 2.75 and side >= 2:
                    height = 0
                result.append((x, y+height-(relief if side < 2 else 0), z))
            return result

        # Inner rail crosses both flange paths. Intersect EACH edge separately:
        # a cut square to the branch would clip the running tread. Leave the web
        # continuous. One 9 mm position quantum covers Meshopt rounding.
        cuts = []
        if width == .07:
            for sign in (1, -1):
                for bound in (.7175-.042+.009, .7175-.080-.009):
                    times = []
                    for side in (0, 1):
                        def offset(t):
                            x, _, z = edge(side, t)
                            return section(z, x)[0]
                        if not offset(0) > sign*bound > offset(1):
                            break
                        lo, hi = 0, 1
                        for _ in range(18):
                            mid = (lo+hi)/2
                            if offset(mid) > sign*bound:
                                lo = mid
                            else:
                                hi = mid
                        times.append((lo+hi)/2)
                    if len(times) == 2:
                        cuts.append(times)
        # One long chord can cross both flanges. Every groove still needs two complete edges.
        assert len(cuts) in (0, 2, 4)
        spans = [[0, 0], *sorted(cuts), [1, 1]]
        for j, (start, end) in enumerate(zip(spans, spans[1:])):
            steps = max(1, math.ceil(math.dist(edge(0, start[0]), edge(0, end[0]))/4))
            for k in range(steps+1):
                if i == -2 and j == k == 0:
                    continue
                a, b = (u+(v-u)*k/steps for u, v in zip(start, end))
                yield row((a, b, b, a), .034+.009 if j % 2 else 0)


def strip(mesh, path, width, depth, offset=0, crossing=None, turnout=False):
    """Shared sections keep both the road and its soffit closed through the bends."""
    rows = []
    for i, (a, l, y, *axis) in enumerate(path):
        p, q = path[max(i-1, 0)], path[min(i+1, len(path)-1)]
        length = math.dist(p[:2], q[:2])
        da, dl = (p[1]-q[1])/length, (q[0]-p[0])/length
        da, dl, dy = axis if axis else (da, dl, 0)
        rows.append([(l+dl*d, h+dy*d, a+da*d)
               for d, h in [(offset-width/2, y), (offset+width/2, y),
                            (offset+width/2, y-depth), (offset-width/2, y-depth)]])
    last = None
    previous = None
    for points in branch_sections(rows, crossing, width, turnout) if crossing else rows:
        row = [mesh.verts.new(p) for p in points]
        if previous and previous[2:] == points[2:]:
            # Vertical step at a groove lip. Only the upper edge moved.
            mesh.faces.new((last[0], last[1], row[1], row[0]))
        elif last:
            for j in range(4):
                mesh.faces.new((last[j-1], last[j], row[j], row[j-1]))
        else:
            mesh.faces.new(row[::-1])
        last = row
        previous = points
    mesh.faces.new(last)


def road_join(end, distance, drop):
    """Interpolate the decoded kit ribbon, including its skew and crossfall.

    The last 35 mm tuck below the adjoining asphalt. Quantizing the district
    and the corridor independently otherwise opens a thin daylight seam.
    """
    left, right, inset = end
    x, y, z = (a+(b-a)*distance for a, b in zip(left, right))
    return x, y+drop-.035, z+inset


BROADWAY = ((142.593, -.083, -801.556), (154.216, -.083, -798.452), -.035)
SOUTH = ((173.021, -.077, -1410.117), (183.975, -.077, -1409.874), -.035)
NORTH = ((60.040, -.144, -312.991), (70.971, -.146, -311.822), .035)


def south_bay(mesh, colour, fork):
    """R12100 and I-93 NB. One road draw, in the Frontage Road survey frame."""
    data = json.loads(TRACK.with_name('south-bay.json').read_text())
    concrete = (.81, .81, .78, 1)
    asphalt = (.39, .405, .42, 1)
    web = (.52, .57, .57, 1)
    markings = []

    def paint(face, tint):
        for loop in face.loops:
            loop[colour] = tint

    def sweep(rows, ramp):
        last = None
        for index, (z, x, y, slope, half) in enumerate(rows):
            # Sections cut at fixed survey Z, including the same crowned seam
            # on BOTH decks north of the merge. Keep twin closed box undersides.
            up = min(1, max(0, (-z-312.4)/25), max(0, (z+1410)/55))
            divider = min(1, max(0, (-z-480)/5))
            low, high = (min(1, max(0, (z+651)/11)), divider) if ramp else (divider, 1)
            if ramp:
                up = min(up, max(0, (z-fork[0][0])/18))
            # A buried return on the land side of the class-17 boundary.
            base = min(-1.93, -y-1.5) if z >= -400 or z <= -1319.8 else -1.93
            section = [(-half, -.46), (-half, .84*low*up), (-half+.46, .84*low*up),
                       (-half+.65, 0), (half-.65, 0), (half-.46, .84*high*up),
                       (half, .84*high*up), (half, -.46),
                       (.74*half, -.79), (.62*half, base), (-.62*half, base), (-.74*half, -.79)]
            def vertex(u, v):
                f = (u+half)/(2*half)
                if index == 0:
                    return road_join(BROADWAY, (10.4+1.6*f)/12, v) if ramp else road_join(SOUTH, f, v)
                if index == len(rows)-1:
                    return road_join(NORTH, .37*f if ramp else .37+.63*f, v)
                return x+u, y+slope*u+v, z

            row = [mesh.verts.new(vertex(u, v)) for u, v in section]
            if last:
                for j in range(len(row)):
                    tint = web if j >= 9 else asphalt if j == 4 else concrete
                    paint(mesh.faces.new((last[j-1], last[j], row[j], row[j-1])), tint)
            else:
                paint(mesh.faces.new(row[::-1]), concrete)
            last = row
        paint(mesh.faces.new(last), concrete)

    # The two end tapers are kit joins, not lidar or rail elevations.
    nb = [[-1410, 178.46, -.077, 0, 5.5]]
    nb.extend([*p, 8.4] for p in data['northbound'][:-1])
    ll = [[a, x+w/2, h+s*w/2, s, w/2] for (a, x, h, s), w in zip(fork, [1.6, 6.5, 8.5, 9.1, 9.5])]
    ll.extend([*p, 4.9] for p in data['ramp'][:-1])
    for z, x, y, slope, half in [*data['merge'], [-312.4, 65.5, -.145, 0, 5.5]]:
        for rows, side, fraction in [(ll, -1, .37), (nb, 1, .63)]:
            shift = side*half*(1-fraction)
            rows.append([z, x+shift, y+slope*shift, slope, half*fraction])
    for rows, ramp in [(ll, True), (nb, False)]:
        sweep(rows, ramp)
        # 2025 orthophoto. Only the stretch with resolved stripes. Linear
        # interpolation follows each measured crossfall, even across a bend.
        for a, b in zip(rows, rows[1:]):
            if a[0] < -590 or b[0] > -490:
                continue
            stripes = [(-2.53, False)] if ramp else [(-4.3, False), (-.6, True), (3.1, True), (6.8, False)]
            for offset, dashed in stripes:
                intervals = [(-579+12*i, -574+12*i) for i in range(8)] if dashed else [(a[0], b[0])]
                for start, end in intervals:
                    lo, hi = max(a[0], start), min(b[0], end)
                    if hi <= lo:
                        continue
                    vs = []
                    for z, dx in [(lo, -.08), (hi, -.08), (hi, .08), (lo, .08)]:
                        t = (z-a[0])/(b[0]-a[0])
                        _, x, y, slope, _ = [u+(v-u)*t for u, v in zip(a, b)]
                        u = offset+dx
                        vs.append(mesh.verts.new((x+u, y+slope*u+.027, z)))
                    marking = mesh.faces.new(vs)
                    paint(marking, (.95, .94, .89, 1))
                    markings.append(marking)
    return markings


def connector_rim(mesh, colour):
    """Exposed upper edge over the eastbound I-90 approach at node 61443484.

    Local s points out of the cover. Across it, t increases away from the NEC.
    Stop the returns before the separately baked ramp. The toe is buried in
    the game terrain, not a measured soffit or a closure of the tunnel below.
    """
    concrete = (.73, .73, .70, 1)
    cap = (.84, .83, .78, 1)
    fill = (.43, .42, .35, 1)

    def section(t, rear, crest):
        # The front edge is skewed ~0.03 m/m in the approach frame.
        end = -.90 + .029*t
        profile = [(-2.18, -.47), (-2.18, rear), (-1.10, rear),
                   (-1.10, crest), (-.06, crest), (0, crest-.06),
                   (0, crest-.35), (-.05, crest-.40), (-.05, -.47)]
        return [mesh.verts.new((146.04861+.97041582*(end+s)+.24143971*t, h,
                                -536.038-.24143971*(end+s)+.97041582*t))
                for s, h in profile]

    def face(vertices, tint):
        for loop in mesh.faces.new(vertices).loops:
            loop[colour] = tint

    previous = None
    # The shallow central fill falls across the roof between two high returns.
    for t, rear, crest in [(-9.55, 2.46, 2.50), (-7.95, 2.44, 2.49),
                            (-7.45, 2.21, 2.49), (-4, 2.19, 2.48),
                            (0, 2.13, 2.47), (5, 2.02, 2.46),
                            (5.65, 2.42, 2.47), (6.90, 2.44, 2.48)]:
        row = section(t, rear, crest)
        if previous is None:
            face(row[::-1], concrete)
        else:
            for j in range(len(row)):
                tint = cap if j in (4, 5, 6) else fill if j == 2 and -7.45 < t <= 5 else concrete
                face((previous[j-1], previous[j], row[j], row[j-1]), tint)
        previous = row
    face(previous, concrete)


def frontage():
    """South Bay Frontage Road. Only the local NEC route owns these road rows."""
    src = TRACK.with_name('frontage.json')
    rows = json.loads(src.read_text())
    # Match the two flat kit approaches outside the rail overpass. These are
    # visual transitions, never samples used to infer the height of the rail.
    rows = [[-800, 148.4, -.083, 0], [-728.3, 129.3, 3.25, -.03], *rows, [-196.7, 46.9, -.18, 0]]
    mesh = bmesh.new()
    colour = mesh.loops.layers.color.verify()
    last = None
    fork = []
    for i, (a, l, h, slope) in enumerate(rows):
        p, q = rows[max(0, i-1)], rows[min(i+1, len(rows)-1)]
        length = math.dist(p[:2], q[:2])
        da, dl = (p[1]-q[1])/length, (q[0]-p[0])/length
        # 10.4 m out-to-out, 9.1 m clear (B1668182PDOTNBI). The shallow
        # haunch and box below the wearing surface are an interpretive section.
        section = [(-5.2, -.46), (-5.2, .84), (-4.74, .84), (-4.55, 0),
                   (4.55, 0), (4.74, .84), (5.2, .84), (5.2, -.46),
                   (3.4, -.72), (2.85, -1.93), (-2.85, -1.93), (-3.4, -.72)]
        # Leave the common approach open until the ramp has a full lane.
        if i == 1:
            section[5:7] = [(4.74, 0), (5.2, 0)]
        if i < 5:
            fork.append((a+da*5.2, l+dl*5.2, h+slope*5.2, slope))
        if i == 0:
            row = [mesh.verts.new(road_join(BROADWAY, (x+5.2)/12, min(0, y))) for x, y in section]
        else:
            row = [mesh.verts.new((l+dl*x, h+slope*x+y, a+da*x)) for x, y in section]
        if last:
            for j in range(len(row)):
                face = mesh.faces.new((last[j-1], last[j], row[j], row[j-1]))
                tint = (.32, .34, .36, 1) if j == 4 else (.88, .88, .84, 1)
                for loop in face.loops:
                    loop[colour] = tint
        else:
            mesh.faces.new(row[::-1])
        last = row
    mesh.faces.new(last)
    markings = south_bay(mesh, colour, fork)
    connector_rim(mesh, colour)
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces[:])
    # Disconnected paint quads have no solid interior to orient against.
    for marking in markings:
        marking.normal_update()
        if marking.normal.y < 0:
            marking.normal_flip()
    finish_corridor_mesh('Frontage_Road', mesh, mats['concrete_arch'])


def snell_screen():
    """Surveyed right edge of the open cut. Preserve the rail-relative section."""
    src = TRACK.with_name('snell.json')
    mesh = bmesh.new()
    colour = mesh.loops.layers.color.verify()
    last = None
    for _, z, x, dz, dx, near, far, top, rail, apron, centre, edge in json.loads(src.read_text()):
        # The local track still uses the last surveyed height in track4.json.
        # Only translate this cross section. Never bend the railway to a wall.
        rise = .1134 - rail
        section = [(near, -.60), (near, .65), (near, top+rise-.16),
                   (near, top+rise), (far, top+rise), (far, apron+rise),
                   (14, apron+rise), (17, centre+rise), (19, edge+rise),
                   (19, -.60)]
        row = [mesh.verts.new((x+dx*r, h, z+dz*r)) for r, h in section]
        if last:
            for j in range(len(row)):
                face = mesh.faces.new((last[j-1], last[j], row[j], row[j-1]))
                # Muted concrete, weathering along the foot, asphalt beyond.
                tint = {1: (.46, .45, .42), 3: (.87, .86, .81), 4: (.89, .88, .85),
                        7: (.32, .34, .36), 8: (.32, .34, .36)}.get(j, (.72, .70, .66))
                for loop in face.loops:
                    loop[colour] = (*tint, 1)
        else:
            mesh.faces.new(row[::-1])
        last = row
    mesh.faces.new(last)
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces[:])
    finish_bm_mesh('NEC_Snell_screen', mesh, mats['concrete_arch'], root, uv_scale=1)


def campus_edge():
    """The service road bends into the Snell cut beside the campus switchback."""
    src = TRACK
    rows = json.loads(src.with_name('campus-edge.json').read_text())
    join = json.loads(src.with_name('snell.json').read_text())[0]
    datum = json.loads(src.read_text())[-1][2]
    mesh = bmesh.new()
    colour = mesh.loops.layers.color.verify()
    last = None
    # One cross section from the rail-side face across the two path runs to
    # the service lane. Only the landward approach, never the span over NEC.
    for d, z, x, dz, dx, near, top, rail, upper, lower, centre, street in rows + [join]:
        if d == join[0]:
            _, z, x, dz, dx, near, far, top, rail, apron, mid, edge = join
            centre, edge_x = 17, 19
            # Match the existing 14 / 17 / 19 m pavement section vertex for vertex.
            inner_x, outer_x, road_x = far+.4, 13.5, 14
            upper = lower = apron
        else:
            far = near + .50
            road_x = centre - 2.5
            inner_x = min(14.46, road_x-.40)
            outer_x = min(17.10, road_x-.20)
            mid = edge = street
            edge_x = centre + 2.5
            apron = street
        rise = datum - rail
        # Preserve the twin opposing slopes and the common turning landings.
        # The short stair flight is represented by its measured envelope.
        split = inner_x + .07
        section = [(near, -.60), (near, .65), (near, top+rise-.16),
                   (near, top+rise), (far, top+rise), (far+.02, upper+rise),
                   (inner_x, upper+rise), (split, lower+rise),
                   (outer_x, lower+rise), (outer_x+.04, apron+rise),
                   (road_x, apron+rise), (centre, mid+rise), (edge_x, edge+rise),
                   (edge_x, -.60)]
        row = [mesh.verts.new((x+dx*r, h, z+dz*r)) for r, h in section]
        if last:
            for j in range(len(row)):
                face = mesh.faces.new((last[j-1], last[j], row[j], row[j-1]))
                tint = {1: (.46, .45, .42), 3: (.87, .86, .81), 4: (.89, .88, .85),
                        6: (.79, .79, .75), 8: (.79, .79, .75),
                        11: (.32, .34, .36), 12: (.32, .34, .36)}.get(j, (.72, .70, .66))
                for loop in face.loops:
                    loop[colour] = (*tint, 1)
        else:
            mesh.faces.new(row[::-1])
        last = row
    # The other end is closed by the already authored Snell end face.
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces[:])
    finish_bm_mesh('NEC_Campus_edge', mesh, mats['concrete_arch'], root, uv_scale=1)


def finish_corridor_mesh(name, mesh, material):
    """Keep local palettes without changing the shared hero materials."""
    obj = finish_bm_mesh(name, mesh, material, root, uv_scale=1)
    colors = obj.data.color_attributes
    source = colors['Col']
    # Read Blender's linear values, not the sRGB bytes from BMesh. StationBuilder
    # multiplies vertexColor() into both hero color nodes and Three's NodeMaterial
    # multiplies it again. Encode sqrt(linear) once, before Meshopt quantization.
    rgba = [tuple(c.color) for c in source.data]
    colors.remove(source)
    layer = colors.new(name='Col', type='FLOAT_COLOR', domain='CORNER')
    for c, (r, g, b, a) in zip(layer.data, rgba, strict=True):
        c.color = (math.sqrt(r), math.sqrt(g), math.sqrt(b), a)
    # The unnamed ShaderNodeVertexColor uses the render layer. Without it glTF
    # exports white COLOR_0 and puts the paint in COLOR_1, which the bake prunes.
    colors.render_color_index = colors.find(layer.name)


def lamartine_edge():
    """Lamartine Street, rail-facing side of the park and Pierre Lallement path."""
    src = TRACK.with_name('lamartine.json')
    mesh = bmesh.new()
    colour = mesh.loops.layers.color.verify()
    soil = (.37, .41, .26)
    palette = {4: (.39, .38, .36), 5: (.86, .85, .81), 6: (.86, .85, .81),
               7: soil, 8: soil, 9: (.31, .32, .33), 10: soil, 11: soil}

    def ring(coords):
        return [mesh.verts.new(p) for p in coords]

    def connect(left, right, joint=False, skirt=False):
        for j in range(len(right)):
            face = mesh.faces.new((left[j-1], left[j], right[j], right[j-1]))
            for k, loop in enumerate(face.loops):
                tint = palette.get(j, soil)
                if skirt:
                    tint = soil
                elif j in (1, 2, 3):
                    # Illustrative weathering and narrow joints on the wall itself.
                    tone = (.38, .51, .68, .75)[j-1 if k in (0, 3) else j]
                    tone *= .57 if joint else 1
                    tint = (tone, tone*.99, tone*.94)
                loop[colour] = (*tint, 1)

    def tie_in(row, dz, dx, reach):
        # The survey cut is not a transverse concrete wall. Bury the margin
        # in the existing terrain without extending the asphalt or laying a ramp.
        end = ring([(v.co.x+dz*reach, -1.4+(v.co.y+1.4)*.04, v.co.z-dx*reach) for v in row])
        connect(row, end, skirt=True)
        mesh.faces.new(end)

    last = None
    for _, z, x, dz, dx, wall, cap, rail, bank, a, ha, b, hb, verge in json.loads(src.read_text()):
        # Preserve relative heights on the provisional NEC profile, as at Snell.
        rise = .1134 - rail
        crown = cap + rise
        section = [
            (wall, -1.4), (wall, .55), (wall, 1.15), (wall, crown-.25),
            (wall-.055, crown-.19), (wall-.055, crown), (wall+.46, crown),
            (wall+.8, bank+rise), (a, ha+rise), (b, hb+rise),
            (b+.5, verge+rise), (b+.5, -1.4),
        ]
        row = ring([(x+dx*r, h, z+dz*r) for r, h in section])
        if last is None:
            tie_in(row, dz, dx, -3)
        else:
            joint = ring([v.co.lerp(w.co, .99) for v, w in zip(last, row)])
            connect(last, joint)
            connect(joint, row, joint=True)
        last = row
    tie_in(last, dz, dx, 8)
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces[:])
    finish_corridor_mesh('NEC_Lamartine_edge', mesh, mats['concrete_arch'])


def terrace_street():
    """40 Terrace Street. A separate cullable mesh on the local departure only."""
    src = TRACK
    (roof_y, plan), *parapets = json.loads(src.with_name('terrace.json').read_text())
    # Preserve the local height above the exposed rail pair on the flat game profile.
    rail = -1.425  # exposed ridge pair at release +4573 m, relative to track 4
    rise = json.loads(src.read_text())[-1][2] - rail
    mesh = bmesh.new()
    colour = mesh.loops.layers.color.verify()

    def face(vertices, tint):
        for loop in mesh.faces.new(vertices).loops:
            loop[colour] = (*tint, 1)

    # Solid foundation into the uneven rendered hillside. The brick/wood split
    # and siding pitch are illustrative. No inferred windows or access points.
    lower = [(x, z) for z, x in plan]
    sill = [mesh.verts.new((x, 3.5, z)) for x, z in lower]
    grade = [mesh.verts.new((x, 6.75+rise, z)) for x, z in lower]
    cornice = [mesh.verts.new((x, 10.1+rise, z)) for x, z in lower]
    roof = [mesh.verts.new((x, roof_y+rise, z)) for x, z in lower]
    brick = (.43, .235, .17)
    face(sill[::-1], brick)
    face(roof, (.30, .30, .29))
    for j, (x, z) in enumerate(lower):
        face([sill[j-1], sill[j], grade[j], grade[j-1]], (.36, .32, .28))
        face([grade[j-1], grade[j], cornice[j], cornice[j-1]], brick)
        # Small variation along the vertical siding, one shared material.
        start = lower[j-1]
        count = max(1, round(math.dist(start, (x, z)) / .40))
        prev = cornice[j-1], roof[j-1]
        for i in range(1, count+1):
            a = i/count
            pair = (cornice[j], roof[j]) if i == count else tuple(
                mesh.verts.new(v[j-1].co.lerp(v[j].co, a)) for v in (cornice, roof))
            tint = (.72, .53, .36) if i % 3 else (.65, .47, .32)
            face([prev[0], pair[0], pair[1], prev[1]], tint)
            prev = pair
    for y, ring in parapets:
        first = len(mesh.faces)
        prism(mesh, ring, roof_y+rise, y+rise)
        for f in mesh.faces[first:]:
            for loop in f.loops:
                loop[colour] = (.42, .40, .37, 1)
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces[:])
    finish_corridor_mesh('NEC_Terrace_40', mesh, mats['sandstone_warm'])


def street():
    # Only the walks with explicit width=2. The edge is a paving border, not a surveyed curb line.
    for key in ('740022043', '857610835', '857610836'):
        path = [(a, l, -.11) for a, l in ways[key]]
        strip(concrete, path, 2, .55)
        if key == '740022043':
            strip(granite, [(a, l, h+.045) for a, l, h in path], .14, .19, -.94)
    # Dewey Square path to the documented entrance. No assumed width for the paving-stone way.
    for key in ('830619454', '830619455'):
        for p, q in zip(ways[key], ways[key][1:]):
            beam(granite, p, q, -.31, .16, .35)

    for ring in arch['headhouse']:
        prism(granite, ring, -1.6, 29.2)
        prism(roof, ring, 29.2, 29.45)
        for p, q in edges(ring):
            length = math.dist(p, q)
            for h, w in [(1, .48), (6.1, .74), (23.8, .6), (28.6, 1.15)]:
                beam(granite, p, q, h, w, .48)
            if length < 2.4:
                continue
            bays = max(1, round(length/4.1))

            def at(t):
                return tuple(x+(y-x)*t/bays for x, y in zip(p, q))

            for i in range(bays):
                for h in (8.4, 12.7, 17, 21.3, 26):
                    beam(pane, at(i+.23), at(i+.77), h, .17, 2.75)
                beam(iron, at(i+.12), at(i+.88), 3.1, .21, 4.9)
                beam(granite, at(i+.02), at(i+.16), 3.05, .77, 5.8)
                beam(steel, at(i+.47), at(i+.5), 3.1, .26, 4.8)

    for key, (a, l) in arch['doors'].items():
        angle = {'3279673822': -54, '3285728375': 0, '3285728376': -105, '2129829188': 0}[key]
        t = math.radians(angle)
        def door(u, v=0):
            return a+u*math.cos(t)-v*math.sin(t), l+u*math.sin(t)+v*math.cos(t)
        beam(iron, door(-2.3, .25), door(2.3, .25), 2.32, .7, 4.94)
        for j in (-1.5, 0, 1.5):
            beam(pane, door(j-.64, .62), door(j+.64, .62), 2.13, .18, 4.1)
        beam(granite, door(-3, .9), door(3, .9), 4.92, 2.35, .38)
        beam(concrete, door(-2.8, 1.6), door(2.8, 1.6), -.34, 4, .59)
    # The clock and its granite pediment look diagonally across Dewey Square.
    a, l = arch['doors']['3279673822']
    def front(x, y, d):
        return (l+.8*x+.6*d, y, a-.6*x+.8*d)
    uv = dial.loops.layers.uv.verify()
    dial_ring = []
    for i in range(32):
        t = math.tau*i/32
        c, s = math.cos(t), math.sin(t)
        dial_ring.append((dial.verts.new(front(2.45*c, 32.8+2.45*s, .47)), (.5+.5*c, .5+.5*s)))
        add_beam_between(granite, front(2.8*c, 32.8+2.8*s, 0),
                         front(2.8*math.cos(t+math.pi/16), 32.8+2.8*math.sin(t+math.pi/16), 0), .8, .85, True)
    face = dial.faces.new([v for v, _ in dial_ring])
    for loop, (_, xy) in zip(face.loops, dial_ring):
        loop[uv].uv = xy
    add_beam_between(granite, front(-6, 29.7, -1), front(6, 29.7, -1), 3.5, 1.8, True)
    for side in (-1, 1):
        add_beam_between(granite, front(6*side, 30, -.7), front(1.8*side, 33, -.7), 1.2, 1.8, True)
        add_beam_between(iron, front(0, 36, 0), front(1.22*side, 36.65, 0), .5, .4, True)
        for i in (3, 6, 9):
            add_beam_between(granite, front(i*side, 6, -.3), front(i*side, 24, -.3), .8, .85, True)
    # Atlantic Avenue bus lobby, stairs and projecting glass bays.
    for key in ('241933481', '241933482', '241933483', '247994758', '247994759'):
        ring = ways[key]
        top = {'247994758': 17, '247994759': 11}.get(key, 24)
        prism(pane if key != '247994759' else concrete, ring, -1, top)
        for p, q in edges(ring):
            beam(concrete, p, q, top, .45, .52)
            for j in range(max(1, round(math.dist(p, q)/3))):
                a, l = [v+(w-v)*j/max(1, round(math.dist(p, q)/3)) for v, w in zip(p, q)]
                add_quad_box(steel, l-.12, l+.12, -.6, top, a-.12, a+.12)
    add_quad_box(pane, 30.6, 33.58, -1, 17, -2.59, 29.45)
    for h in (5, 10.5, 16.8):
        add_quad_box(concrete, 30.5, 33.9, h-.22, h+.22, -2.59, 29.45)


def postal_annex():
    # One 110 ft OSM height hid the rail-side low roofs. Split at the 2021 return bands.
    for (top, ring), base in zip(arch['postalRoofs'], (-1, 17.74, -1, 9.39)):
        prism(concrete, ring, base, top-.21)
        prism(roof, ring, top-.21, top)
        for p, q in edges(ring):
            if math.dist(p, q) < 12 or p[0] == q[0] == -38:
                continue
            beam(concrete, p, q, top, .42, .49)
            # Industrial ribbon glazing and piers, with no inferred entrances.
            for h in range(round(max(0, base))+3, int(top), 4):
                beam(iron, p, q, h, .18, 1.35)
            if base < 0 and max(p[1], q[1]) > -90:
                n = round(math.dist(p, q)/8)
                for j in range(n):
                    a, l = [u+(v-u)*j/n for u, v in zip(p, q)]
                    add_quad_box(concrete, l-.31, l+.31, -.8, top, a-.31, a+.31)


def ramps():
    paths = arch['ramps']
    # Outside the crossing, reconcile the observed deck with the existing level city terrace.
    # Only the four connections to unchanged kit ribbons interpolate the datum discrepancy.
    for key, start, end in [('8646086', 0, -1), ('48941600', 0, -1),
                            ('289651310', 0, 10), ('48941970', -1, 16)]:
        path = paths[key]
        p, q = path[start], path[end]
        correction = p[2] + .19
        for v in path:
            v[2] -= correction * max(0, 1-math.dist(v[:2], p[:2])/math.dist(p[:2], q[:2]))
    # At these two nodes the 2021 returns are on the roof. Carry the last visible road sample inside.
    paths['8650486'][-1][2] = paths['8650486'][-2][2]
    paths['48941969'][0][2] = paths['48941969'][1][2]
    # One shared cross-section at each unbranched way split.
    through = [('8646086', '48941489'), ('48941971', '296728602'), ('296728599', '296727381')]
    for first, second in through:
        assert paths[first][-1] == paths[second][0]
        paths[first] += paths.pop(second)[1:]
    for key, path in paths.items():
        width = 6 if key in ('8646086', '48941489', '48941600') else 5.2
        strip(asphalt, path, width, .21)
        strip(concrete, [(a, l, y-.2) for a, l, y in path], width, 1.04)
        # Leave common forks open. Don't run an inner rail across a bus or parking exit.
        for side in (-1, 1):
            run = []
            for v in [*path, None]:
                if v and 1 < v[2] < 18 and all(math.dist(v[:2], j) > 13 for j in
                                         ((-197.59, 14.29), (-194.8, 24.32), (-240.49, 49.12))):
                    run.append((v[0], v[1], v[2]+.85))
                else:
                    if len(run) > 1:
                        strip(concrete, run, .28, 1.1, side*(width/2-.14))
                    run = []
    # Interpretive supports at deck samples clear of the surface streets and track beds.
    for key, i in [('8646086', 7), ('8646086', 15), ('48941970', 0), ('48941970', 21),
                   ('289651310', 4), ('8650486', 8), ('48941969', 3), ('48941971', 19),
                   ('296728599', -9), ('296728599', -6)]:
        a, l, y = paths[key][i]
        add_quad_box(concrete, l-.68, l+.68, -1, y-.9, a-.72, a+.72)


def terminal():
    # Offline-only field. It replaces the game's six-track yard, including its parked train.
    def points(k):
        return fold['ways'][str(k)]['points']

    for key in fold['platforms']:
        ring = points(key)[:-1]
        # The mapped 4/5 edge comes within 1.21 m of the track centre.
        # Recess just this edge for the wider game body and the fitted approach curve.
        if key in (85891026, 1494106414):
            ring = [(z, min(x, -2.15)) for z, x in ring]
        prism(concrete, ring, -.8, .96)
        for p, q in edges(ring):
            if math.dist(p, q) > 15:
                beam(coping, p, q, .96, .18, .025)
    add_quad_box(concrete, -65, 25.5, -.9, .96, 118.69, 146.5)
    add_quad_box(concrete, -61, -56, -.9, .96, 113.85, 118.69)
    add_quad_box(concrete, -65, -61, -.9, .96, 91.5, 118.69)
    prism(pane, points(241933504)[:-1], .94, 16.75)
    for z in (-140, -85, -25, 40, 90):
        add_slatted_bench(benches, -4.9, z)
    uv = signs.loops.layers.uv.verify()
    for x in (-45, -31, -17.6, -4.25, 9.25):
        for z in (35, 90):
            add_sbb_hanging_sign(signs, uv, iron, x, 3.6, z, rod_top_y=8.85)
    running = json.loads(TRACK.read_text())
    # The shared station track mesh supplies ballast and sleepers from these same sections.
    throat = json.loads(TRACK.with_name('throat.json').read_text())
    for path in throat[:2]:
        # Both crossovers from the first two tracks share track 4's rail seat at their tips.
        if len(path) == 2:
            path.insert(1, [(a + b) / 2 for a, b in zip(*path)])
        path = [(z, x, 0) for z, x, _ in path]
        for side in (-1, 1):
            strip(steel, path, .07, .17, side*(1.435+.07)/2, running, turnout=True)
    for path in throat[2:]:
        for side in (-1, 1):
            strip(steel, path, .07, .17, side*(1.435+.07)/2)
    for i, ids in enumerate(fold['tracks'], 1):
        path = list(points(ids[0]))
        if path[-1] in fold["buffers"].values():
            path.reverse()
        assert path[0] in fold["buffers"].values()
        for key in ids[1:]:
            seg = points(key)
            if seg[-1] == path[-1]:
                seg = seg[::-1]
            assert path[-1] == seg[0]
            path.extend(seg[1:])
        rail = [(z, x, 0) for z, x in path]
        if i == 4:
            rail = running
            assert math.dist(rail[0][:2], path[0]) < .001
        elif i == 3:
            # Ways 947132374 and 947132373 share node 408467486.
            # Tie the branch to the same fitted 4th-track section at that node.
            assert path[-1] == points(947132373)[-1]
            a, b = next((p, q) for p, q in zip(running, running[1:]) if p[0] >= path[-1][0] >= q[0])
            t = (path[-1][0]-a[0])/(b[0]-a[0])
            rail[-1] = [u+(v-u)*t for u, v in zip(a[:3], b[:3])]
        crossing = running if i == 3 else None
        for side in (-1, 1):
            strip(steel, rail, .07, .17, side*(1.435+.07)/2, crossing)
        # The game lays the ballast and the ties (src/world/trackGeometry.ts).
        # All 13 shoes belong to their own mapped rail ends. No barrier across a throat.
        z, x = path[0]
        for side in (-1, 1):
            xx = x+side*.7525
            add_quad_box(iron, xx-.09, xx+.09, -.22, 1.02, z-.09, z+.09)
            add_beam_between(iron, (xx, .05, z-1.24), (xx, .92, z), .14, .14, True)
        add_quad_box(iron, x-1.1, x+1.1, .74, 1.07, z-.13, z+.13)
        add_quad_box(coping, x-.84, x+.84, .84, .99, z-.15, z-.12)
        make_socket(f'socket_buffer_{i}', (x, 0, z), parent=root)


def decks():
    # Under the parking lot are the bus floor and the railway, with the sloping south edge.
    # A single slab includes the 2025 north extension. Leave slots for both sloping approaches.
    ring = arch['carDeck']
    prism(concrete, arch['busFloor'], 8.85, 10.36)
    prism(asphalt, ring, 17.28, 18.24)
    for p, q in edges(ring):
        beam(concrete, p, q, 17.72, .36, 1.34)
    # Projecting building parts over bus arrivals, and the upper Atlantic Avenue lobby.
    for key, bottom, top in [('247994768', 18.24, 25), ('247994765', 18.24, 30), ('241933509', 17, 25)]:
        prism(concrete, ways[key], bottom, top)
        for p, q in edges(ways[key]):
            beam(iron, p, q, top-2, .23, 2.4)
    for x in (-45, -31, -17.6, -4.25, 9.25):
        for z in range(-110, 117, 18):
            if z < -110-.78*x:
                continue
            add_quad_box(concrete, x-.44, x+.44, -.8, 8.86, z-.54, z+.54)
            add_quad_box(concrete, x-.44, x+.44, 10.35, 17.3, z-.54, z+.54)
    for z in range(-62, 118, 9):
        add_quad_box(steel, -54.8, 13.7, 8.4, 8.86, z-.22, z+.22)
        for l in (-45, -8.58, 4.38):
            add_quad_box(light, l+.65, l+.83, 8.31, 8.42, z-.21, z+4.7)
    # Street-facing edges of the expanded deck.
    for x in (-55, 14):
        for z in range(44, 119, 6):
            add_quad_box(steel, x-.14, x+.14, 10.31, 17.4, z-.16, z+.16)
        for y in (10.8, 11.2, 11.6, 16.3, 16.7, 17.1):
            add_quad_box(steel, x-.18, x+.18, y, y+.22, 41, 119)

    # Tower on the separately mapped upper footprint. Model only the outer Great Space arcade.
    tower = ways['1253315804']
    # Deep transfer volume above the arches. The 120 ft park is near the tower spring line.
    prism(concrete, tower, 17.14, 35.8)
    prism(roof, tower, 35.8, 210)
    for p, q in edges(tower):
        for h in (19, 26, 33):
            beam(iron, p, q, h, .46, 1.7)
    for p, q in edges(tower):
        for k in range(0, 46, 4):
            beam(steel, p, q, 36+k*3.78, .36, .4)
        n = max(1, round(math.dist(p, q)/2.5))
        for i in range(n):
            z, x = [u+(v-u)*i/n for u, v in zip(p, q)]
            add_quad_box(steel, x-.09, x+.09, 36, 210, z-.09, z+.09)
    # 10 ft columns, 60 ft spans, 7 ft arch depth. Placement within the footprint is interpretive.
    x = -45
    for z in (138, 156.29, 174.58):
        add_quad_box(concrete, x-1.524, x+1.524, -1.2, 17.3, z-1.524, z+1.524)
        if z > 174:
            continue

        def pt(j):
            t = math.pi*j/12
            return (x, 7.6+8.5*math.sin(t), z+9.145*(1-math.cos(t)))
        for i in range(12):
            add_beam_between(concrete, pt(i), pt(i+1), 3.048, 2.134, True)


street()
postal_annex()
ramps()
terminal()
decks()
for name, mesh, mat in [
    ('Platform_benches', benches, 'iron_dark'),
    ('Boston_headhouse_plinth', granite, 'sandstone_warm'), ('South_decks', concrete, 'concrete_arch'),
    ('Connector_and_parking', asphalt, 'asphalt_platform'), ('Frames', iron, 'iron_dark'),
    ('Mullions', steel, 'steel_brushed'), ('Windows', pane, 'window_glow'),
    ('Platform_edges', coping, 'safety_tactile'), ('Tower_and_canopies', roof, 'roof_slate'),
    ('Platform_lighting', light, 'lamp_glow')
]:
    if mat in ('sandstone_warm', 'concrete_arch'):
        paint_bmesh_color(mesh, (1, .97, .92, 1) if mesh == granite else (.91, .92, .94, 1))
        tree = mats[mat].node_tree
        vertex = tree.nodes.new('ShaderNodeVertexColor')
        tree.links.new(vertex.outputs['Color'], tree.nodes.get('Principled BSDF').inputs['Base Color'])
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces[:])
    finish_bm_mesh(name, mesh, mats[mat], root, uv_scale=1)
frontage()
snell_screen()
campus_edge()
terrace_street()
lamartine_edge()
finish_bm_mesh('Atlantic_clock', dial, mats['clock_face'], root, uv_mode='keep')
finish_bm_mesh('Boston_signs', signs, mats['sign_board'], root, uv_mode='keep')
for i, z in enumerate((35, 90)):
    make_socket(f'socket_canopy_light_{i}', (-4.25, 4.3, z), parent=root)
for i, z in enumerate((-62, -15, 12, 74)):
    make_socket(f'socket_traveler_{i}', (-3.65, .96, z), parent=root)
make_socket('socket_sign_0', (-4.25, 3.6, 35), parent=root)
make_socket('socket_clock_0', (23.46, 32.8, 231.24), parent=root)
for group, (a, b, l, r) in enumerate([(146, 237, 10, 41), (201, 230, -60, -36), (-78, 41, 14, 40)]):
    for i, (x, z) in enumerate(((l, a), (l, b), (r, b), (r, a))):
        make_socket(f'socket_exclude_{group}_{i}', (x, 0, z), parent=root)
export_glb(sys.argv[sys.argv.index('--')+1], merge_by_material=False)
