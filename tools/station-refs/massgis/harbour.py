"""Only the outer water sheets. Preserve the OSM water and terrace in the station core."""
import itertools

import numpy as np
from rasterio import Affine
from rasterio.features import rasterize
import shapely


def water_levels(a, l, native, ocean, missing_level):
    # OCEAN=1 also covers impounded reaches. Preserve the source's repeated,
    # hydro-flattened levels rather than extending one bay height upriver.
    # Isolated shoreline hits (including a -8.947 m outlier) do not establish
    # a separate water surface. Use the nearest supported level inside the mask.
    z = native[ocean].copy()
    finite = np.isfinite(z)
    levels, counts = np.unique(z[finite], return_counts=True)
    supported = np.isin(z, levels[counts >= 4])
    points = shapely.points(a[ocean], l[ocean])
    isolated = finite & ~supported
    if isolated.any():
        tree = shapely.STRtree(points[supported])
        z[isolated] = z[supported][tree.nearest(points[isolated])]
    # All missing disk nodes lie offshore in the main harbour component.
    z[~finite] = missing_level
    print('Mapped water: supported, isolated, missing', supported.sum(), isolated.sum(), (~finite).sum())
    return z


def harbour(station, along, left, dm):
    # Invert the same tangent plane used for the DEM. Preserve the original
    # polygons and island holes before clipping the 2.1–10 km annulus.
    def local(x, y):
        lon, lat = station.project.transform(x, y, direction='INVERSE')
        e = (lon - station.lon) * station.kx
        n = (lat - station.lat) * np.deg2rad(1) * 6371008.8
        b = np.deg2rad(station.frame['travelBearingDeg'])
        return e * np.sin(b) + n * np.cos(b), n * np.sin(b) - e * np.cos(b)

    centre = shapely.Point(0, 0)
    original = shapely.transform(station.ocean, local, interleaved=False)
    outer = centre.buffer(9999.9, quad_segs=256)
    inner = centre.buffer(2101, quad_segs=128)
    source = original.intersection(outer).difference(inner)
    # Snap shared coastline vertices once, then intersect at floating precision.
    # Independent snapping of neighbouring Voronoi cells gives overlapping slivers.
    snapped = shapely.set_precision(source.simplify(1.5), .1)
    coast = shapely.set_precision(snapped, 0)
    if not coast.is_valid or len(coast.geoms) != len(source.geoms):
        raise ValueError('Review disconnected harbour polygons')
    # Assign level boundaries by the nearest wet DEM node. The *outer*
    # boundary always comes from the lidar shoreline, not the 75 m lattice.
    cells = shapely.voronoi_polygons(shapely.multipoints(np.column_stack((along, left))), ordered=True)
    regions = shapely.get_parts(cells)
    vertices, indices = {}, []
    area = 0
    for level in np.unique(dm):
        region = shapely.coverage_union_all(regions[dm == level])
        wet = coast.intersection(region, grid_size=0)
        triangles = shapely.constrained_delaunay_triangles(wet)
        area += triangles.area
        # CCW in (along, left) faces up in the engine's (left, y, along) frame.
        tris = shapely.orient_polygons(shapely.get_parts(triangles))
        coords = np.rint(shapely.get_coordinates(tris) * 10).astype(int).reshape(-1, 4, 2)
        ab, ac = coords[:, 1] - coords[:, 0], coords[:, 2] - coords[:, 0]
        if np.any(ab[:, 0] * ac[:, 1] <= ab[:, 1] * ac[:, 0]):
            raise ValueError('Collapsed or reversed water triangle after quantization')
        for tri in coords:
            for a, l in tri[:3]:
                index = vertices.setdefault((int(a), int(l), int(level)), len(vertices))
                indices.append(index)
    if abs(area - coast.area) > 1:
        raise ValueError(f'Water triangulation mismatch {area} vs {coast.area}')
    # The land cover decoder expects rows along, columns left and 1 km of
    # padding for its edge fade. Suppress trees only where water is mapped.
    n, cell = 880, 25
    transform = Affine(0, cell, -11000, cell, 0, -11000)
    cover = rasterize([coast], out_shape=(n, n), transform=transform, dtype='uint8', all_touched=True)
    rle = ''.join(('.w'[code] + str(sum(1 for _ in group))) for code, group in itertools.groupby(cover.flat))
    print('Harbour m², vertices, triangles', area, len(vertices), len(indices) // 3)
    return dict(vertices=list(itertools.chain.from_iterable(vertices)), indices=indices,
                lc=dict(n=n, cellM=cell, rle=rle))
