#!/usr/bin/env python3
"""Offline Overture Maps buildings supplement (GeoParquet over anonymous S3 via DuckDB).

usage:
  uv run --with duckdb python tools/station-refs/overture_buildings.py \\
    --bbox w,s,e,n --out FILE.geojsonl [--release 2026-12-16.0] \\
    [--non-osm-only] [--heights-out MAP.json] [--refresh]
"""
import argparse
import json
import math
import os
import re
import sys
from pathlib import Path

DEFAULT_RELEASE = "2026-12-16.0"
S3_BUCKET = "overturemaps-us-west-2"
OSM_RECORD_RE = re.compile(r"^(?:(?P<kind>way|relation|node)/|(?P<short>[wrn]))(?P<num>\d+)(?:@\d+)?$")
SHORT_KIND = {"w": "way", "r": "relation", "n": "node"}


def overture_attribution(release: str = DEFAULT_RELEASE) -> str:
    return (
        f"Overture Maps Foundation (overturemaps.org, release {release}, ODbL 1.0); "
        "© OpenStreetMap contributors (ODbL 1.0); "
        "Microsoft ML Buildings (ODbL 1.0); "
        "Esri Community Maps contributors (CC BY 4.0); "
        "USGS 3DEP (Public Domain)"
    )


def overture_cache_dir() -> Path:
    base = Path(os.environ.get("CHILL_REFS_CACHE_DIR") or Path.home() / ".cache/chill-window/station-refs")
    return base / "overture"


def is_osm_source(sources) -> bool:
    return bool(sources) and isinstance(sources[0], dict) and sources[0].get("dataset") == "OpenStreetMap"


def parse_osm_record_id(sources) -> str | None:
    if not is_osm_source(sources):
        return None
    raw = sources[0].get("record_id")
    if not isinstance(raw, str):
        return None
    m = OSM_RECORD_RE.match(raw.strip())
    if not m:
        return None
    kind = m.group("kind") or SHORT_KIND[m.group("short")]
    return f"{kind}/{m.group('num')}"


def clean_height(value) -> float | None:
    if value is None:
        return None
    try:
        h = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(h) or h <= 0 or h >= 400:
        return None
    return round(h, 1)


def row_to_feature(row: dict) -> dict | None:
    if row.get("is_underground"):
        return None
    geom = row.get("geometry")
    if isinstance(geom, str):
        geom = json.loads(geom)
    if not isinstance(geom, dict) or geom.get("type") not in ("Polygon", "MultiPolygon"):
        return None
    props = {
        "@type": "way",
        "@id": f"overture:{row['id']}",
        "building": row.get("class") or row.get("subtype") or "yes",
    }
    h = clean_height(row.get("height"))
    if h is not None:
        props["height"] = f"{h:.1f}".rstrip("0").rstrip(".")
    floors = row.get("num_floors")
    if isinstance(floors, (int, float)) and math.isfinite(floors) and 0 < floors < 200:
        props["building:levels"] = str(int(floors))
    for src_key, osm_key in (
        ("roof_shape", "roof:shape"),
        ("facade_material", "building:material"),
        ("facade_color", "building:colour"),
        ("roof_color", "roof:colour"),
        ("roof_material", "roof:material"),
    ):
        val = row.get(src_key)
        if val:
            props[osm_key] = str(val)
    return {"type": "Feature", "geometry": geom, "properties": props}


def convert_rows(rows, *, non_osm_only: bool = False) -> tuple[list[dict], dict[str, float]]:
    features: list[dict] = []
    osm_heights: dict[str, float] = {}
    for row in rows:
        sources = row.get("sources")
        if is_osm_source(sources):
            h = clean_height(row.get("height"))
            rec = parse_osm_record_id(sources)
            if rec and h is not None:
                osm_heights[rec] = h
            if non_osm_only:
                continue
        feat = row_to_feature(row)
        if feat is not None:
            features.append(feat)
    return features, osm_heights


def query_overture(bbox: tuple[float, float, float, float], release: str = DEFAULT_RELEASE, *, non_osm_only: bool = False, want_heights: bool = False):
    import duckdb

    w, s, e, n = bbox
    url = f"s3://{S3_BUCKET}/release/{release}/theme=buildings/type=building/*"
    con = duckdb.connect()
    con.execute("INSTALL spatial; LOAD spatial; INSTALL httpfs; LOAD httpfs;")
    con.execute("SET s3_region='us-west-2'; SET s3_access_key_id=''; SET s3_secret_access_key='';")
    geom_expr = (
        "CASE WHEN COALESCE(sources[1].dataset, '') != 'OpenStreetMap' THEN ST_AsGeoJSON(geometry) ELSE NULL END"
        if non_osm_only
        else "ST_AsGeoJSON(geometry)"
    )
    extra_filter = (
        "AND (COALESCE(sources[1].dataset, '') != 'OpenStreetMap' OR height IS NOT NULL)"
        if (non_osm_only and want_heights)
        else ("AND COALESCE(sources[1].dataset, '') != 'OpenStreetMap'" if non_osm_only else "")
    )
    sql = f"""
        SELECT
            id, subtype, class, height, num_floors, roof_shape,
            facade_material, facade_color, roof_color, roof_material,
            is_underground, sources, {geom_expr} AS geometry
        FROM read_parquet(?, hive_partitioning=true)
        WHERE bbox.xmin <= ? AND bbox.xmax >= ?
          AND bbox.ymin <= ? AND bbox.ymax >= ?
          AND COALESCE(is_underground, FALSE) = FALSE
          {extra_filter}
    """
    cur = con.execute(sql, [url, e, w, n, s])
    cols = [d[0] for d in cur.description]
    return [dict(zip(cols, r)) for r in cur.fetchall()]


def parse_bbox(text: str) -> tuple[float, float, float, float]:
    parts = [float(x) for x in text.split(",")]
    if len(parts) != 4 or parts[0] >= parts[2] or parts[1] >= parts[3]:
        raise argparse.ArgumentTypeError("bbox must be w,s,e,n with w < e and s < n")
    return parts[0], parts[1], parts[2], parts[3]


def main(argv=None) -> int:
    raw_argv = list(sys.argv[1:] if argv is None else argv)
    norm_argv: list[str] = []
    i = 0
    while i < len(raw_argv):
        if raw_argv[i] == "--bbox" and i + 1 < len(raw_argv):
            norm_argv.append(f"--bbox={raw_argv[i + 1]}")
            i += 2
        else:
            norm_argv.append(raw_argv[i])
            i += 1
    ap = argparse.ArgumentParser(description="Fetch Overture Maps buildings into OSM-compatible geojsonseq.")
    ap.add_argument("--bbox", required=True, type=parse_bbox, help="west,south,east,north in WGS84 degrees")
    ap.add_argument("--out", help="output .geojsonl path (defaults into ~/.cache/chill-window/station-refs/overture/)")
    ap.add_argument("--release", default=DEFAULT_RELEASE, help=f"Overture release (default {DEFAULT_RELEASE})")
    ap.add_argument("--non-osm-only", action="store_true", help="emit only footprints whose primary source is not OpenStreetMap")
    ap.add_argument("--heights-out", help="optional JSON path mapping OSM record id (way/<id>) -> height in metres")
    ap.add_argument("--refresh", action="store_true", help="re-query S3 even if output file(s) already exist")
    args = ap.parse_args(norm_argv)

    tag = "_".join(f"{v:.4f}" for v in args.bbox) + ("_non_osm" if args.non_osm_only else "")
    out_path = Path(args.out) if args.out else overture_cache_dir() / f"{args.release}_{tag}.geojsonl"
    heights_path = Path(args.heights_out) if args.heights_out else None

    if not args.refresh and out_path.exists() and (heights_path is None or heights_path.exists()):
        written = sum(1 for line in out_path.open() if line.strip())
        hcount = len(json.loads(heights_path.read_text())) if heights_path else 0
        print(json.dumps({"release": args.release, "written": written, "osmHeights": hcount, "out": str(out_path), "heightsOut": str(heights_path) if heights_path else None, "cached": True}))
        return 0

    rows = query_overture(args.bbox, args.release, non_osm_only=args.non_osm_only, want_heights=heights_path is not None)
    features, osm_heights = convert_rows(rows, non_osm_only=args.non_osm_only)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8") as fh:
        for feat in features:
            fh.write(json.dumps(feat, separators=(",", ":")) + "\n")
    if heights_path is not None:
        heights_path.parent.mkdir(parents=True, exist_ok=True)
        heights_path.write_text(json.dumps(osm_heights, separators=(",", ":")) + "\n", encoding="utf-8")
    print(json.dumps({"release": args.release, "written": len(features), "osmHeights": len(osm_heights), "out": str(out_path), "heightsOut": str(heights_path) if heights_path else None, "cached": False}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
