"""Street-facing joinery and entrance terraces for the three border depots."""
import math

import bmesh
from mathutils import Matrix

from station_common import add_quad_box as box, add_slatted_bench, PLATFORM_TOP_Y


def sash(iron, x, z, bottom, top, half, side):
    """Project the outer casement beyond the glass and keep the sill clear."""
    outer = x + side * 0.11
    for jamb in (z - half, z + half):
        box(iron, outer - .045, outer + .045, bottom, top, jamb - .048, jamb + .048)
    for bar in (bottom + .06, top - .06, top - .42):
        box(iron, outer - .028, outer + .028, bar - .028, bar + .028, z - half, z + half)


def entrance(paving, stone, iron, steel, glass, foliage, face, side, width, depth):
    """Dimensions are offsets out from the ticket bay, mirrored on the CPR side."""
    y = PLATFORM_TOP_Y

    def slab(mesh, a, b, lo, hi, start, end):
        x0, x1 = sorted((face + side * a, face + side * b))
        box(mesh, x0, x1, lo, hi, start, end)

    # A dark granite joint bed beneath separate flags. Extend below the terrain
    # at all four corners so the terrace and portico columns share one footing.
    slab(paving, -.12, depth, -2.4, y - .035, -width, width)
    for j in range(-width, width):
        for a, b in ((-.1, depth / 2), (depth / 2, depth)):
            slab(stone, a + .009, b - .009, y - .05, y, j + .009, j + .991)
    for i in range(6):
        slab(stone, depth + .31 * i, depth + .31 * (i + 1), -2.4, y - .16 * (i + 1), -2.1, 2.1)

    # Brushed steel handles and kick plates on a two-leaf glazed entrance.
    slab(iron, .02, .15, y, 3.76, -1.03, 1.03)
    for sign in (-1, 1):
        c = sign * .48
        slab(glass, .14, .18, y + .43, 3.61, c - .395, c + .395)
        slab(steel, .15, .19, y + .06, y + .24, c - .40, c + .40)
        slab(steel, .17, .25, 1.86, 2.26, sign * .18 - .025, sign * .18 + .025)
        slab(iron, .17, .22, 3.06, 3.14, c - .40, c + .40)

        # Each cast bollard and slatted seat rests on a full paving flag.
        for z in (2.55, 4.55, width - .5):
            for r, h0, h1, mesh in ((.14, 0, .12, iron), (.088, .12, .77, iron),
                                    (.095, .77, .85, steel), (.10, .85, .91, iron)):
                slab(mesh, depth - .32 - r, depth - .32 + r, y + h0, y + h1, sign * z - r, sign * z + r)
        add_slatted_bench(iron, face + side * 1.38, sign * (width - 2.5))
        # Tapered evergreen clusters set into the lip of a cast stone planter.
        z = sign * (width - 5)
        slab(stone, .78, 1.82, y, y + .5, z - .72, z + .72)
        slab(iron, .73, 1.87, y + .5, y + .58, z - .77, z + .77)
        for i, height in enumerate((.58, .88, .62)):
            center = (face + side * 1.3, y + .56 + height / 2, z + (i - 1) * .44)
            transform = Matrix.Translation(center) @ Matrix.Rotation(-math.pi / 2, 4, 'X')
            bmesh.ops.create_cone(foliage, cap_ends=True, segments=9, radius1=.33,
                                  radius2=.06, depth=height, matrix=transform)
