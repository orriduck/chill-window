"""Rails of one Overture Maps release inside the boxes on stdin, [west, south, east, north] each. Started by fetch-rails.mjs."""
import gzip
import hashlib
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import duckdb

release, out = sys.argv[1:]
boxes = json.load(sys.stdin)
db = duckdb.connect()
db.execute("install httpfs; load httpfs; install spatial; load spatial; set s3_region = 'us-west-2'; set threads = 32")
db.execute("set parquet_metadata_cache = true; set enable_http_metadata_cache = true")
source = f"read_parquet('s3://overturemaps-us-west-2/release/{release}/theme=transportation/type=segment/*')"


cache = os.path.join(os.path.dirname(out), "rails")
os.makedirs(cache, exist_ok=True)


# One box for each query: the server can then skip most of the files. A finished box stays in the cache for the next run.
def rails(box):
    file = os.path.join(cache, hashlib.sha1(json.dumps([release, box]).encode()).hexdigest() + ".json")
    if os.path.exists(file):
        with open(file) as f:
            return json.load(f)
    w, s, e, n = box
    rows = db.cursor().execute(f"""
        select id, class, st_asgeojson(geometry) from {source}
        where bbox.xmin between {w - 0.5} and {e} and bbox.xmax between {w} and {e + 0.5} and bbox.ymin between {s - 0.5} and {n} and bbox.ymax between {s} and {n + 0.5}
        and subtype = 'rail' and class not in ('tram', 'subway', 'light_rail', 'funicular', 'monorail')
    """).fetchall()
    with open(file + ".part", "w") as f:
        json.dump(rows, f)
    os.replace(file + ".part", file)
    return rows


found = {}
with ThreadPoolExecutor(8) as pool:
    for k, part in enumerate(pool.map(rails, boxes)):
        found.update({i: (c, g) for i, c, g in part})
        print(k + 1, "of", len(boxes), len(part), flush=True)
rows = list(found.values())
lines = [[[round(x, 5), round(y, 5)] for x, y, *_ in json.loads(g)["coordinates"]] for _, g in rows]
with gzip.open(out, "wt") as f:
    json.dump(lines, f, separators=(",", ":"))
print(len(lines), "lines", {c: sum(r[0] == c for r in rows) for c in {r[0] for r in rows}})
