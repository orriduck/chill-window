"""Shorten long deck faces so the existing followTrack deformation follows the river crossing."""
import bmesh


def section_deck(mesh, half_length):
    # At the Canal Street radius (about 735 m), an 8 m chord cuts inside
    # the centreline by 11 mm. Leave small components and end caps intact.
    for z in range(-half_length + 4, half_length, 8):
        faces = [f for f in mesh.faces if
                 min(v.co.z for v in f.verts) < z < max(v.co.z for v in f.verts)
                 and max(v.co.z for v in f.verts) - min(v.co.z for v in f.verts) > 10]
        if faces:
            edges = {e for face in faces for e in face.edges}
            bmesh.ops.bisect_plane(mesh, geom=[*faces, *edges], dist=.001,
                                   plane_co=(0, 0, z), plane_no=(0, 0, 1))
