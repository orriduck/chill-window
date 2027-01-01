"""Manchester-by-the-Sea small parts. Metres, front towards -Y, foot at Z=0.
blender -b -t 2 -P tools/asset-studio/blender/northeast.py
node tools/asset-studio/optimize-assets.mjs public/models/world/northeast.glb
"""
from math import cos, sin, pi
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector, Matrix

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = Random(240)
steel, zinc, rubber, black = '888e90', 'bfc4c1', '292726', '14181c'
white, rust, amber, wood = 'eeeae0', '955130', 'ffce19', '765036'
verts, faces, colors = [], [], []


def face(points, color):
    faces.append(list(range(len(verts), len(verts) + len(points))))
    verts.extend(points)
    tone = rng.choice([.92, .96, 1])
    colors.append([tone * (v / 255) ** 2.2 for v in bytes.fromhex(color)] + [1])


def bar(a, b, width, depth, color, count=4, taper=1):
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    u = Vector((0, 1, 0)) if abs(axis.y) < .99 else Vector((1, 0, 0))
    v = axis.cross(u).normalized()
    u = v.cross(axis)
    ring = [(v * (width * sin(t)) + u * (depth * cos(t))) * .5
            for t in [(i + .5) * 2 * pi / count for i in range(count)]]
    if count == 4:
        ring = [r * 2 ** .5 for r in ring]
    bottom, top = [a + r for r in ring], [b + r * taper for r in ring]
    face(bottom[::-1], color)
    face(top, color)
    for i in range(count):
        face([bottom[i-1], bottom[i], top[i], top[i-1]], color)


def box(x, y, z, w, d, h, color):
    bar((x, y, z-h/2), (x, y, z+h/2), w, d, color)


def pole(x, y, a, b, diameter, color, n=10, taper=1):
    bar((x, y, a), (x, y, b), diameter, diameter, color, n, taper)


def lettering(text, x, y, z, width, height, angle=0):
    font = bpy.data.curves.new('lettering', 'FONT')
    font.body, font.align_x, font.align_y, font.resolution_u = text, 'CENTER', 'CENTER', 2
    obj = bpy.data.objects.new('lettering', font)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.update()
    mesh = obj.to_mesh()
    rot = Matrix.Rotation(-angle, 3, 'Y')
    for f in mesh.polygons:
        pts = [mesh.vertices[i].co for i in f.vertices]
        face([Vector((x, y, z)) + rot @ Vector((p.x*width/obj.dimensions.x, 0, p.y*height/obj.dimensions.y))
              for p in pts], black)
    obj.to_mesh_clear()
    bpy.data.objects.remove(obj, do_unlink=True)


def finish(name, rough=.54, metal=.32, alpha=1):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    tint = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
    uv = mesh.uv_layers.new()
    for p, color in zip(mesh.polygons, colors):
        axes = sorted(range(3), key=lambda i: abs(p.normal[i]))[:2]
        for j in p.loop_indices:
            tint.data[j].color = color
            uv.data[j].uv = [round(verts[mesh.loops[j].vertex_index][i], 3) for i in axes]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (1, 1, 1, alpha)
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (1, 1, 1, 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Alpha'].default_value = alpha
    if alpha < 1:
        mat.surface_render_method = 'BLENDED'
    mat.use_backface_culling = True
    mesh.materials.append(mat)
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
    verts.clear()
    faces.clear()
    colors.clear()


def hood(x, y, z, r, sign):
    def disk(offset, depth, size, color):
        bar((x, y+sign*offset, z), (x, y+sign*(offset+depth), z), size, size, color, 16)
    disk(0, .09, r*2, black)
    disk(.09, .04, r*1.45, '303437')
    disk(.13, .02, r*1.24, '490e10')
    def rim(i, end):
        a = pi*i/10
        return x + r*.76*cos(a), y + sign*(.11 + end*r*(.46+sin(a)*.64)), z+r*.76*sin(a)
    for i in range(10):
        q = [rim(i, 0), rim(i+1, 0), rim(i+1, 1), rim(i, 1)]
        face(q, black)
        face(q[::-1], black)


# Cast base, control box, galvanised pipe, opposed pairs, bell and crossbuck.
pole(0, 0, -.73, .11, .61, steel)
pole(0, 0, .1, 4.64, .144, zinc, 12)
for h in [.22, 1.22, 2.08, 2.45, 3.14, 4.47]:
    pole(0, 0, h, h+.07, .195, steel)
box(0, 0, .72, .48, .4, 1.12, steel)
box(0, -.21, .72, .42, .035, 1.03, zinc)
box(.14, -.24, .78, .045, .045, .19, rubber)
box(0, 0, 1.32, .54, .47, .07, zinc)
box(0, 0, 2.27, 1.36, .105, .09, steel)
pole(0, 0, 4.6, 4.78, .26, black, taper=.76)
for x in [-.51, .51]:
    for sign in [-1, 1]:
        hood(x, sign*.055, 2.27, .285, sign)
a = .74
for sign in [-1, 1]:
    h, w, y = sin(a)*.94, cos(a)*.94, -.11+sign*.026
    for shift, size, color in [(0, .246, black), (-.018, .22, white)]:
        bar((-w, y+shift, 3.88-h*sign), (w, y+shift, 3.88+h*sign), size, .028, color)
lettering('CROSSING', 0, -.171, 3.88, 1.69, .162, -a)
for word, side in [('RAIL', -1), ('ROAD', 1)]:
    lettering(word, side*.54*cos(a), -.121, 3.88+side*.54*sin(a), .68, .155, a)
finish('Crossbuck')
for x, name in [(-.51, 'FlashLeft'), (.51, 'FlashRight')]:
    for sign in [-1, 1]:
        bar((x, sign*.206, 2.27), (x, sign*.213, 2.27), .308, .308, 'c82016', 16)
    finish(name, .23, .1)
box(0, -.1, 2.925, .8, .05, .32, black)
box(0, -.134, 2.925, .77, .022, .29, white)
lettering('2 TRACKS', 0, -.151, 2.925, .695, .155)
finish('Tracks')
for i in range(9):
    box(-(i+.5)/9, -.26, 1.06, 1/9, .065, .13, 'c62c21' if i % 2 else white)
finish('Gate', .63, .15)
pole(0, 0, -.12, .065, .29, black)
pole(0, 0, .065, .99, .084, white, taper=.8)
for h in [.71, .85]:
    pole(0, 0, h, h+.058, .078, 'c7c9be')
finish('Marker', .75, 0)

pole(0, 0, -.7, .15, .68, steel)
pole(0, 0, 0, 7.03, .166, zinc)
for x in [-.22, .22]:
    pole(x, .35, .12, 7.06, .041, steel, 6)
for i in range(22):
    box(0, .35, .32+i*.31, .47, .036, .04, zinc)
for z in [1, 3, 4.6, 5.8, 6.98]:
    box(0, .18, z, .5, .37, .058, steel)
for i in range(3):
    z = 4.75+1.08*i
    hood(0, -.085, z, .403, -1)
    bar((0, -.24, z), (0, -.25, z), .3, .3, 'bd3926' if not i else black, 12)
finish('Wayside')

box(0, 0, -.17, 2.35, 1.8, .64, '98958d')
box(0, 0, 1.22, 2.08, 1.47, 2.16, steel)
for s in [-1, 1]:
    box(.495*s, -.752, 1.21, .957, .066, 1.99, zinc)
    box(.08*s, -.804, 1.15, .042, .054, .26, rubber)
    for h in [.42, 1.15, 2]:
        box(.96*s, -.79, h, .05, .05, .14, black)
    for i in range(7):
        box(.495*s, -.8, 1.65+.052*i, .65, .04, .024, '646764')
        box(1.045*s, -.59+.19*i, 1.22, .047, .033, 2.12, zinc)
    bar((0, 0, 2.51), (1.15*s, 0, 2.32), .09, 1.68, zinc)
finish('Relay', .46, .46)

pole(0, 0, -.9, 10.6, .334, wood, 12, .62)
box(0, 0, 10.31, 3.6, .17, .18, '5c4033')
for x in [-1.48, -.98, .98, 1.48]:
    pole(x, 0, 10.4, 10.66, .066, black, 6)
    for h in [10.48, 10.55, 10.62]:
        pole(x, 0, h, h+.04, .145, '79908a', 8)
for x in [-.94, .94]:
    bar((0, 0, 9.55), (x, 0, 10.3), .05, .05, steel)
for h in [8.88, 9.37]:
    box(0, -.22, h, 2.16, .25, .11, steel)
for x in [-.89, 0, .89]:
    pole(x, -.53, 8.67, 9.68, .65, zinc, 12)
    for h in [8.67, 9.66]:
        pole(x, -.53, h, h+.067, .7, steel, 12)
    pole(x, -.52, 9.73, 9.94, .105, black, 8)
    bar((x, -.52, 9.94), (x*1.6, 0, 10.62), .026, .026, rubber)
finish('Power', .67, .16)

pole(0, 0, -.5, 2.89, .059, zinc, 8)
for y, w, color in [(-.045, .838, black), (-.07, .79, amber)]:
    bar((-.355*w, y, 2.49-.355*w), (.355*w, y, 2.49+.355*w), w, .03, color)
bar((-.066, -.09, 2.775), (-.066, -.102, 2.775), .125, .125, black, 10)
for p, q, w in [((-.049, .21), (.035, -.06), .126), ((-.02, .16), (-.17, .025), .055),
                ((-.17, .025), (-.23, 0), .05), ((0, .15), (.15, .075), .054),
                ((.15, .075), (.15, -.068), .055), ((.025, -.03), (-.145, -.26), .062),
                ((.025, -.03), (.19, -.26), .07)]:
    bar((p[0], -.1, p[1]+2.49), (q[0], -.1, q[1]+2.49), w, .019, black)
finish('Walk')

# Unit deck sections, sheared and graded at the actual flangeway cuts.
for i in range(4):
    for j in range(8):
        face([(x/4, y/8, 0) for x, y in [(i,j),(i+1,j),(i+1,j+1),(i,j+1)]],
             rng.choice(['3c3b3b','3d3c3d','3f3e3e']))
for y in [.094, .906]:
    box(.5, y, .002, 1, .018, .004, white)
finish('Asphalt', .96, 0)
for s in [-1, 1]:
    a, b = .5-.25*s, .5+.25*s
    face([(.17, a-.014, .006), (.92, b-.014, .006), (.92, b+.014, .006), (.17, a+.014, .006)], white)
box(.086, .5, .003, .117, .79, .005, white)
finish('Hatch', .82, 0)
for j in range(8):
    box(.5, (j+.5)/8, -.064, 1, .121, .128, rubber if j in (0, 7) else rng.choice(['705545','80624b','5d4b3f']))
    for x in [.1, .9]:
        pole(x, (j+.5)/8, 0, .004, .025, steel, 6)
finish('Boards', .92, .04)

# Aluminium information case, paper graphics behind two panes.
for x in [-.55, .55]:
    box(x, 0, 1.105, .086, .135, 2.21, zinc)
    box(x, 0, .022, .21, .24, .044, steel)
for z in [.61, 2.16]:
    box(0, 0, z, 1.1, .135, .083, steel)
box(0, 0, 1.383, 1.028, .06, 1.47, '343e45')
def ink(x, z, width, height, color):
    face([(x+dx*width, sign*.05, z+dz*height) for dx, dz in
          [(-.5, .5*sign), (.5, .5*sign), (.5, -.5*sign), (-.5, -.5*sign)]], color)


for sign in [-1, 1]:
    box(0, sign*.035, 1.38, .948, .008, 1.36, 'f1ebdf')
    box(0, sign*.044, 1.97, .945, .006, .17, '653050')
    for i in range(4):
        ink(-.38+i*.172, 1.975, .14, .039, white)
    for i in range(21):
        z = 1.82-i*.049
        ink(-.402, z, .048, .035, ['bc5439','335f87','ce8b29'][i//7])
        for x in [-.21, .109, .318]:
            ink(x, z, rng.uniform(.18, .28) if x < 0 else .146, .014, '51595a')
finish('Timetable')
for s in [-1, 1]:
    box(0, s*.058, 1.387, 1.01, .006, 1.46, '99cbd7')
finish('Glazing', .17, .13, .22)

pole(0, 0, .028, .774, .503, '393932', 16)
for i in range(16):
    a = i*pi/8
    pole(.255*cos(a), .255*sin(a), .059, .789, .044, rng.choice(['777875','827d73','6b675e']), 6)
for h in [.01, .69, .77]:
    pole(0, 0, h, h+.056, .563, '424445', 16)
pole(0, 0, .82, .949, .586, steel, 16, .77)
box(0, 0, .952, .341, .147, .01, black)
finish('Bin', .72, .24)
for x in [-.38, .38]:
    pole(x, 0, 0, .034, .225, rust)
    pole(x, 0, .034, .833, .142, 'ded7bb', 12)
    pole(x, 0, .833, .858, .148, rust, 12)
    pole(x, 0, .858, .866, .131, 'd6c4a4')
    for i in range(9):
        a = i*2*pi/9
        bar((x+.07*cos(a), .07*sin(a), .84), (x+.07*cos(a), .07*sin(a), rng.uniform(.63, .82)),
            .02, .018, rust, 5, .18)
finish('Bollards')
for i in range(5):
    box((i-2)*.05, 0, .505, .05, .227, 1.01+rng.uniform(0, .024), rng.choice(['604e44','87705c','7f6c59']))
for h in [.24, .86]:
    box(0, 0, h, .267, .24, .041, '493b33')
    bar((0, -.12, h), (0, -.146, h), .055, .055, rust, 6)
finish('EndTie', .9, .04)

target = Path(__file__).resolve().parents[3] / 'public/models/world/northeast.glb'
bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', export_yup=True,
                          export_vertex_color='ACTIVE', export_all_vertex_colors=True)
