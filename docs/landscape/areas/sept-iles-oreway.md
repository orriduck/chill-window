# Sept-Îles → Oreway — Track Polar, Wave 1 / Segment 1

Part of [#611](https://github.com/orriduck/chill-window/issues/611). **Implementation-only draft; Oreway remains closed.** No release, version bump, visual acceptance or opening is implied.

## Anchors and source decisions

| Stop | Latitude | Longitude | Rail datum | Northbound bearing | Basis |
| --- | ---: | ---: | ---: | ---: | --- |
| Sept-Îles | 50.2007416 | −66.3657056 | 12 m | 51.3° | Fixed #941 handoff, preserved |
| Oreway | 52.5695570 | −65.8803277 | 535.0 m | 320.6° | OSM node **1869232493**, main way **868466977** |

OSM's named Oreway locality node [1869162674](https://www.openstreetmap.org/node/1869162674) is at 52.5684809, −65.8779818. The shared handoff uses the nearby connected main-line node, rather than the locality off the rails or the boarding track (`service=yard`, way 176396969). The approximate #611 pin (52.08, −65.70, 615 m) is superseded. Both segment workers received the exact shared main-line anchor.

Coordinates and structures are **mapped**. Station elevations and rail profiles are **estimated**, not a rail survey: AWS Terrarium zoom 14 gives 534.991 m at Oreway, rounded to the shared 535.0 m datum. Bearing 320.6° is the WGS84 northbound tangent between neighbouring mapped main-line nodes. The plateau summit along this leg is approximately **634.24 m**, not the Oreway platform level.

Sources checked 2027-01-01: [OSM main-line node](https://www.openstreetmap.org/node/1869232493), [main way](https://www.openstreetmap.org/way/868466977), [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), [QNS&L employee timetable, Wacouna subdivision](https://www.multimodalways.org/docs/railroads/companies/QNS%26L/QNS%26L%20ETTs/QNSL%20Moisie%20Div%20ETT%20%2316%2011-18-1979.pdf), and [Schefferville museum mining/rail history](https://museevirtuel.schefferville.ca/en/sujet/mining-and-rail/). Historical timetable mileage is context, not a current rail-height survey.

## Inputs and implementation

| Input | State | Basis / limitation |
| --- | --- | --- |
| Plan alignment | Mapped | Connected QNS&L Wacouna graph, 300,017.531 m in EPSG:32619; game grid approximately 300,018 m |
| Rail profile | Estimated | 10 m DEM sampling; tunnel/bridge interpolation, median/mean smoothing, 18‰ grade cap, level 400 m platform aprons; 100 m runtime samples |
| Tunnels and bridges | Mapped | 2 tunnels (666 + 407 m); 10 bridges, approximately 813 m total |
| Ground / land cover | Have | Lazy 100 m corridor grid, OSM water/forest/rock polygons, AWS relief; 150 m station terrain disk |
| Roads / crossings | Have | 9 crossings, mapped roads and streams; sparse-distance encoding preserves >32.767 km gaps |
| Towns / rivers | Have | 26 open-line houses plus 5 wings; mapped Moisie / Nipissis / Nipisso river lines |
| Station / yard | Have | Exact main-line frame, OSM camp buildings, water and yard tracks; no surveyed rail heights or mapped station hall |
| Hero | Estimated | Blender 5.3 platform and modest weather refuge; 894 triangles, 9 materials/draws, 19 sockets, 0 embedded images |
| Photos / aerial / rider views | Missing | Sequential verifier must collect and compare; museum history is not proof of current shelter or sign design |
| Corridor refinement / performance | Pending | Full 20 km × 5 km passes, tri-light views and moving INTERIOR/WINDOW remain unperformed |

The hero's accessible platform, shelter, signs and furniture are game adaptations beside the main-line handoff. They do not claim an existing passenger hall at that exact node. OSM camp buildings remain. The hero uses existing bound PBR material keys and no new textures. The following Oreway→Nuuk map line remains an unopened provisional great-circle placeholder until subsequent Polar segments replace it.

The local ±11.5 km Oreway rail profile follows mapped rails and estimates heights from the same DEM. It prevents the unimplemented onward leg from pulling the station throat down. Segment 2 should reconcile this collar with its profile, retaining the shared 535.0 m datum. Lake planes use the median of zoom-14 DEM samples **inside each mapped water polygon** in the station's geographic frame; their heights remain estimated. This avoids lifting water onto the coarse bank grid.

## Strip / verifier priorities

| Chainage | Feature | Required independent check |
| --- | --- | --- |
| 0–10 km | #941 platform, yard departure and Arnaud connection | Both directions, no platform/camera jump; preserve the exact Sept-Îles anchor |
| 17.650–18.558 km | First canyon tunnel and Moisie bridge | Portal cover, bridge abutments, water clearance, tight road/rail-level views |
| 60.863–83.038 km | Mapped canyon tributary bridges | Source water levels, deck supports and window-side cover |
| 103.813–104.220 km | Second mapped tunnel | Portal/terrain contact in both directions |
| 163.663–232.826 km | Plateau bridges and summit approach | DEM/rail agreement; mapped river openings after long empty gaps |
| 283.519–300.018 km | Last bridge, plateau lakes, Oreway yard | Lake planes, yard joins, shelter position and overlap, saved ride preview |
| Oreway +5.3–5.5 km | North-side lake bank | The initial coarse water mesh failed clearance; check final flat lake planes visually and against imagery |

## Reproduce (one station only)

Use Geofabrik Québec (cached 2026-12-26) and Newfoundland/Labrador (downloaded 2027-01-01), © OpenStreetMap contributors, ODbL 1.0. Crop both to `-66.55,50.15,-65.2,52.75`, merge and retain only the latest version of duplicate boundary objects, then export `w/railway=rail` as GeoJSON sequence with `--geometry-types=linestring -a id,type`. Do not draw a spline through the old provisional pins.

1. `uv run tools/station-refs/oreway.py RAIL.jsonl PROFILE.json.gz`
2. `node tools/station-refs/lib/railProfile.mjs sept-iles-oreway PROFILE.json.gz`; `uv run tools/station-refs/rideways.py sept-iles-oreway PROFILE.json.gz`.
3. `node tools/station-refs/rebakeLeg.mjs sept-iles-oreway --profile PROFILE.json.gz --extract REGION.osm.pbf --steps crossings,roads,towns,scape`.
4. `npx tsx tools/station-refs/cli.mjs manifest`; station CLI `osm --only oreway --keep-extracts`; `node tools/station-refs/orewayStation.mjs` preserves the exact main-line node instead of an interpolated generic snap.
5. Station CLI `streets`, `track`, `corridor`, `kit`, each with `--only oreway` (and `--keep-extracts` on streets). Then `uv run tools/station-refs/orewayWater.py`.
6. `uv run tools/station-refs/orewayStop.py RAIL.jsonl`; `node tools/station-refs/lib/stops.mjs`; `node tools/world-map/insert-leg.mjs sept-iles-oreway`.
7. `node tools/asset-studio/build-station-hero.mjs --only oreway`. Use exported `buildPacks({only:['oreway'], ...})` with `loadNetworkFacts`, `bakeStationGlb` and `writePacks`; **do not invoke the all-station bake CLI**.

## Sequential WebGPU handoff

CPU results are reported in the PR/chat; no generated verification media or scorecards are committed. `runLeg.mjs` and `scene where` were attempted, but both require an open leg and reject this deliberately closed draft. No inspector comparison or visual score is claimed. The verifier must run the full-leg strict/base comparison, scene reference/guide/scan workflow, both-direction saved rides, tri-light full-frame gate, moving INTERIOR/WINDOW, and the requested performance/landscape checks on the integrated build before opening Oreway. No GPU lock was acquired by this worker.
