# Alpine Leg Repair Guide

Use one branch and one writer per leg. Give each worker the base SHA, the leg ID from
`tools/station-refs/lines/`, its generated directory and a private scratch directory.
Assign a single owner to shared runtime or scanner changes. Record any overlapping
work before starting a new bake. A coordinator should rerun the full comparison
after combining changes to shared code.

## Establish the baseline

Run triage on the archived scan and rerun the actual base. The Sargans–Innsbruck
archive at `27607122` listed 212 P0s. The same leg at `6762f07c` produced 210.
Keep the tool revision, reach, job count and full-leg boundaries identical on both
sides. A short scan can miss failures that depend on the preceding tile.

```sh
LEG=sargans-innsbruck
OUT=$(mktemp -d)
BASE=$(git rev-parse origin/main)
npm run legs:triage -- "$SCAN_DIR" --corridor 'Alpine Europe' --out "$OUT/queue"
node tools/station-refs/runLeg.mjs "$LEG" --jobs 2 --out "$OUT/before"
```

Read `report.md`, `pass1.json` and `faults.json` even on exit 1. Separate whole-leg
checks from graded places. Group adjacent failures by the same road, tile or
structure. Record route metres, surveyed distance, signed right offset, class,
detector, size, visibility and level. A cluster with fifty samples may have one cause.

## Locate the object before editing

Fetch overhead imagery first. Use the kit centre at a station. Elsewhere
`latLonOf` uses simplified map waypoints, so check the result against the rail
axis, river banks, portals and real junctions. Check the road's level against
bridge and tunnel tags. Imagery alone cannot measure clearance.

```sh
npm run ref:fetch -- --station sargans --zoom 16 --size 768 --out "$OUT/station.jpg"
npm run ref:fetch -- --lat 47.074779 --lon 9.484365 --zoom 17 --size 768 --out "$OUT/road.jpg"
```

Keep the JSON sidecars with the image. They give the source, attribution, time,
centre, projection, pixel size and ground width. Use a second source where the
alignment is uncertain. This pilot used Esri World Imagery for the visible plan,
[OSM railway geometry](https://www.openstreetmap.org/copyright) for the bore
and [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) for elevation.

## Diagnose in this order

1. **Coordinate frame.** For jumps of hundreds of metres, sample the same point
   before and after building its tile. Watch `WorldSpline.getFrameVersion()` and
   the local anchor. At km 154.248 a retaining-wall overlap query projected
   crossings near the opposite end of the leg. That exceeded the spline's
   120 km rebase distance during tile construction. The resulting 528 m
   street clearance was spurious. `LegTowns` already provides a crossing list
   intersecting the tile and a 600 m margin on each side. Use that list and
   include crossings that span a tile boundary. Test with the real long leg.
2. **Bearing.** Compare directed bearings clockwise from true north. Check
   latitude/longitude ordering, wrapped angular difference, platform orientation
   and the tangent on each side of the first switch. At Sargans the kit is
   114.9°. The first 148 m point at 112.6°. The default 200 m chord crosses
   the turn toward Buchs and reads 2.1°. Sampling the first point beyond
   100 m on this departure gives a 2.3° difference. Keep the 45° limit and
   verify that reversing the trace fails. Leave the kit and arrival unchanged.
3. **Terrain.** Decode signed little-endian 16-bit cells with the file's
   `unitM`, `startM`, `stepM` and offsets. Each row stores left then right.
   Check raw DEM samples, rail datum, water, cover, both neighbours and the
   tunnel chainage. `legscape.py` subtracts centreline relief near the track.
   Over Moltertobeltunnel that centreline is on the mountain roof. Five cells
   fell below −150 m despite valid source pixels. Reconstruct the enclosed
   rows against the rail profile. Preserve valid negative valley relief.
4. **Road grade and bridge ends.** Compare a transverse section of ground,
   deck, approaches and rail. In Trübbach a coarse hillside rose about 107 m
   within 220 m of the track across an almost level valley floor. The pilot
   samples the left bank at 60 m intervals with overlapping lateral bands
   and retains fill along the decoded overpass. Recheck both abutments, pier
   clearance, rail exclusion, driveways and the edges of the edited area.
   If an object enters the train, inspect its actual triangles against the
   train envelope and verify both directions. Preserve the real crossing.

## Reproduce the Sargans terrain patch

After regenerating the original scape and crossings, use Python 3.11 with
Pillow and an Austrian OSM extract. Keep the extract date and tile hashes
with your working notes. The helper checks the western portal and bore length.
It covers the four complete 320 m sections inside km 108.138–109.782.
It averages 9 × 7 Terrarium z14 samples per inner band. The Trübbach section
uses the Staatsstrasse bridge as its OSM anchor and centre-relative heights.
At Buchs the residential Rheinaustrasse bridge meets a junction on the west.
Use the decoded deck and approach grade to carry the fill to that street. Review alignment
again if the trace changes. These portal coordinates, chainages, datum and
fill profile are specific to this leg.

```sh
osmium extract -b 10.43,47.09,10.53,47.14 "$AUSTRIA_PBF" -o "$OUT/valley.pbf"
osmium tags-filter "$OUT/valley.pbf" w/railway=rail -o "$OUT/rail.pbf"
osmium export "$OUT/rail.pbf" -f geojson -o "$OUT/rail.geojson"
python3 tools/station-packs/alpineTerrain.py "$OUT/rail.geojson"
git diff --stat -- "src/generated/lines/$LEG"
```

Regenerate twice. Check byte equality, cell boundaries and the unchanged
land-cover payload. Inspect where the revised valley meets each portal.
In this case the two affected rows at km 108.800 and 109.120 still descend
below the rail on the valley side.

## Verify and hand off

```sh
npx vitest run --maxWorkers=1 src/__tests__/roads/alpineCrossingFrame.test.ts src/__tests__/tools/alpineSurvey.test.ts
node tools/station-refs/runLeg.mjs "$LEG" --base "$BASE" --jobs 2 --out "$OUT/after"
/usr/bin/lockf -k -t 600 /tmp/chill-window-bake.lock npm run build
npm run check:budgets
/usr/bin/lockf -k -t 600 /tmp/chill-window-gpu.lock node "$CAPTURE" "$OUT"
npm run ref:compare -- --manifest "$OUT/compare.json" --out "$OUT/compare.html"
```

Repeat the build and capture in an isolated base checkout. Use a local preview,
a clean browser without extensions, and verify served bundles with SHA-256.
Check WebGPU, advancing renderer frames, complete station reveal, camera pose,
distance and draw calls. Station reveal can reach 1 before the road tile exists.
Check the visible meshes in `getSceneTriangleBreakdown()` and inspect the image
itself. At Trübbach the first short capture missed the retaining wall entirely.
After at least 365 frames the road mesh and wall were visible. On a failing
build, record any mid-shot change of frame as evidence and compare the pose
in train-local axes as well as world coordinates. Close the browser and preview in `finally` and exit the
capture process to release the lock. Match train direction, seat, sun, weather,
seed, lens and poses. Use a square north-up view with camera height
`groundWidthM / (2 × tan(verticalFov / 2))` over the same reference plane.
Scale varies with relief in perspective. Include oblique, tight road and moving
window views. Inside a tunnel, also check both portals.

The comparison manifest takes `tabs` with `title`, `ref`, `before`, `after`
and optional `obliques` entries containing `src` and `caption`. Keep review
images anonymous for an independent empty-history review. Report the verdict
separately from the geometry and performance results.

Return the exact SHA, counts by severity, added/gone/worsened/fresh rows,
remaining locations, evidence and test groups. Keep every unresolved P0/P1
and every worsening visible as a merge blocker. Check the full affected
corridor again after any shared fix. Follow [CHECKS.md](CHECKS.md) for the
remaining visual and motion gates.
