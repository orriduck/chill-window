"""Identify the OSM water polygons of a measured railway crossing for legscape.py.

Usage: estuary.py LINE PROFILE.json.gz COVER.geojsonl [COAST.geojsonl] > merged.geojsonl
The river can be unnamed. Use its intersection with the track, never a buffer around a centre line.
For a tidal mouth the seaward water is bounded by natural=coastline. Keep the islands.
"""
import gzip
import json
import sys

from shapely.geometry import Point, box, mapping, shape
from shapely.ops import polygonize, unary_union

from line import load_line, map_coordinates


def main(name, profile, cover, coast=None):
    line = load_line(name)
    wgs, _ = map_coordinates(line["epsg"])
    samples = json.load(gzip.open(profile))["samples"]
    points = {}
    for lake in line["scape"]["lakes"]:
        label = lake["names"][0]
        sample = min(samples, key=lambda row: abs(row[0] - lake["crossingM"]))
        points[label] = Point(*wgs(sample[3], sample[4]))
        if "coastBox" in lake:
            clip = box(*lake["coastBox"])
            shore = [shape(json.loads(row.lstrip("\x1e"))["geometry"]).intersection(clip) for row in open(coast)]
            sea, = [part for part in polygonize(unary_union([clip.boundary, *shore]))
                    if part.contains(Point(*lake["coastPoint"]))]
            if sea.contains(points[label]) or sea.area > clip.area / 2:
                raise ValueError(f"Check the shoreline and mouth for {label}")
            print(json.dumps({"type": "Feature", "properties": {"natural": "water", "name": label},
                              "geometry": mapping(sea)}))

    found = set()
    for row in open(cover):
        feature = json.loads(row.lstrip("\x1e"))
        tags = feature["properties"]
        if tags.get("natural") == "water":
            polygon = shape(feature["geometry"])
            for label, point in points.items():
                if polygon.contains(point):
                    if label in found:
                        raise ValueError(f"Ambiguous river polygon for {label}")
                    found.add(label)
                    tags["name"] = label
                elif tags.get("waterway:name") == label:
                    tags["name"] = label
            print(json.dumps(feature))
        else:
            sys.stdout.write(row)
    if found != points.keys():
        raise ValueError(f"Missing water polygon at {points.keys() - found}")


if __name__ == "__main__":
    main(*sys.argv[1:])
