"""Fixed structures beside the train. Inputs are in the local station frame, in metres."""
from collections import defaultdict
import json
import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from station_common import (add_beam_between, export_glb, finish_bm_mesh, make_group,
                            make_pbr_material, reset_scene, merge_bmeshes_with_colors)

folder = Path(sys.argv[sys.argv.index('--') + 1])
name = 'r2-allston-viaduct'
reset_scene()
root = make_group(name)
palette = defaultdict(bmesh.new)
for a, b, width, height, rgb, *ends in json.loads((folder / (name + '.json')).read_text()):
    bm = palette[tuple(rgb)]
    if not ends:
        add_beam_between(bm, a, b, width, height, True)
        continue
    # Each pair shares an exact section with its neighbour, including on grades.
    verts = [bm.verts.new((x, y+dy, z)) for dy in (-height/2, height/2) for x, y, z in ends]
    for face in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1),
                 (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
        bm.faces.new([verts[i] for i in reversed(face)])
mesh = merge_bmeshes_with_colors([(part, (*rgb, 1)) for rgb, part in palette.items()])
mat = make_pbr_material('West_corridor', '#ffffff', roughness=0.84, metallic=0.08)
vertex = mat.node_tree.nodes.new('ShaderNodeVertexColor')
mat.node_tree.links.new(vertex.outputs['Color'], mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
obj = finish_bm_mesh(name, mesh, mat, root, uv_scale=1)
colors = obj.data.color_attributes
colors.render_color_index = colors.find('Col')
export_glb(str(folder / (name + '.glb')), merge_by_material=False)
