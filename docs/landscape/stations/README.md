# Station surroundings — reference pipeline

Goal of the art track: station by station, make the land within 5 km of each station, the station
building and the nearby buildings and roads look close to what OpenStreetMap and photos say is there.
This folder holds the references. Collection reaches 10 km; detail follows view distance (four rings). Verification:
[`VERIFY.md`](VERIFY.md). Hand collection: [`COLLECTING.md`](COLLECTING.md). All stations:
[`INDEX.md`](INDEX.md). Hand notes per station: [`NOTES.md`](NOTES.md). How to build an area:
[`area-design`](../../../.agents/skills/area-design/SKILL.md).

## Rings

| Ring | Distance | Stored as |
| --- | --- | --- |
| A | 0–0.5 km | Per building: footprint (track-local and lat/lon centre), height and its source, roof shape, colours, material, name (`osm/<id>.json` → `buildings`) |
| B | 0.5–2 km | Per building massing: 2 m footprint and height (`osm/<id>.massing.json.gz`) |
| C | 2–5 km | 250 m tiles (count, footprint, mean / p90 / max height, seen from track), far landmarks, skyline profile (`osm/<id>.json` → `rings`) |
| D | 5–10 km | Buildings of 40 m and taller with a height tag, landmarks, water, main roads and rail (0–10 km, 50 m simplified, 10 m units), land-use mix, skyline and terrain silhouette (`rings.D`, `rings.skyline.outer` / `.terrain`); mostly horizon-band content |

Each `osm/<id>.json` also holds the station building, platforms, canopies, rails, roads, water,
landmarks, a 0–2 km summary (heights, roofs, building types, road density, land-use mix) and a list of
what OSM is missing. Geometry is in the track-local frame `[along, left]` metres (origin at the OSM
station point, `along` towards the next station); features within 300 m of the station also carry
lat/lon per vertex, all others a lat/lon centre. `tools/station-refs/lib/geo.mjs` `makeFrame()`
converts both ways from `frame.origin` and `frame.travelBearingDeg`.

`rings` adds a visibility estimate from up to five track viewpoints (−2 to +2 km) with terrain from
AWS Terrain Tiles to 10 km and buildings as occluders, and a cost estimate (triangles, draw calls) against the
850 k / 220 budget. The model is in [`VERIFY.md`](VERIFY.md#cost-model).

## Files

```text
docs/landscape/stations/
├── README.md, COLLECTING.md, VERIFY.md, INDEX.md, NOTES.md
├── manifest.json            station table (id, name, lat/lon, region, tier, style, platform side, bearings)
├── run-log.json             last run per station and Overpass mirror results
├── <id>.md                  station card
├── maps/<id>.png            2 km top-down map from the OSM data (< 100 KB)
├── osm/<id>.json            derived OSM data, rings, visibility, cost (ODbL)
├── osm/<id>.massing.json.gz ring B massing (ODbL)
├── osm/<id>.decks.json      mapped outlines of wide road bridges (ODbL; `refs:stations -- decks --only <id> --ways <OSM ways>`)
├── streets/<id>.json        OSM street graph within 2 km for the scorer's roads dimension (ODbL; `refs:stations -- streets`)
└── refs/<id>.json           photo, street, video and 3D links with licences (+ <id>.manual.json by hand)
public/stations/<id>.json   runtime kit (rings A–D, roads, canopies) for stations in src/world/stations/stationKits.ts (ODbL)
src/world/stations/          kit registry, lazy runtime (StationSurroundings), geometry and shared materials
tools/station-refs/
├── cli.mjs                  npm run refs:stations -- manifest|prefetch|osm|streets|visual|cards|kit|corridor|status
├── overture_buildings.py    offline Overture Maps buildings supplement (DuckDB anonymous S3 GeoParquet)
├── catalog/open-3d.json     open 3D datasets and their licences
├── overrides.json           (optional) hand-fixed station points
└── lib/                     geo, http (cache, back-off), extract, osm, derive, streets, rings, outer, terrain, raster, visual, videos, cards, corridor
```

## Runtime path

A station gets real surroundings when its id is in `src/world/stations/stationKits.ts` and its kit exists:

1. `npm run refs:stations -- kit` packs `osm/<id>.json` and the ring B massing into `public/stations/<id>.json`
   (`tools/station-refs/lib/kit.mjs`). `npm run packs:bake` (also run before `vite` and `vite build`) copies it into
   a content-hashed station pack under `public/packs/` with the terrain grid and the real-track line, so it is
   fetched, never bundled ([station packs](../../../.agents/skills/station-surroundings-10km/SKILL.md#4-station-packs-and-streaming)).
2. `StationPackLoader` downloads the kit when the stop is 60 km ahead, or 20 minutes ahead on a faster train. Within 30 km of the stop, `WorldStreamer`
   imports the `StationSurroundings` chunk, which takes the held kit and builds rings A–D and the roads 3 ms per frame, compiles them off the frame and fades them in (screen dither,
   the meshes stay opaque). It frees them beyond 32 km.
3. The kit lays the OSM frame rigidly on the stop (origin and heading of the track there), so every building
   keeps its real position and shape. Buildings and roads that reach the game line (−12 to +8 m) or the
   StationBuilder yard are left out; trees and settlement clusters are left out within 2 km of the stop.
   Ring B footprints are simplified (Douglas–Peucker, 3 m) when the kit is packed.
   `npm run refs:stations -- track` traces the real OSM main line out to 10 km on both sides of the stop
   (`tools/station-refs/lib/track.mjs`, written to `osm/<id>.line.json`) and steers a curvature profile onto it
   (`src/generated/realTrack.ts`). The drawn track runs on the real line out to 9.6 km, at most 190 m radius and
   straight along the platform, and joins the game route in a short curvature blend from 9.6 to 10 km (`src/world/realTrack.ts`). A terminus
   keeps its stub and joins the real departure line at the throat.
4. Within 2.1 km of the stop the land flattens to the local track height (blend out to 2.8 km,
   `applyStationKitFlatten`); the rail bed keeps its grading. Beyond it the real ground replaces the procedural
   relief out to 7.5 km (blend out to 9 km, and in from 60 to 240 m off the line): `refs:stations -- kit` also writes
   `public/stations/<id>.terrain.json`, a 150 m grid of AWS Terrain Tiles heights in the track frame, which the
   engine fetches before the world is built. The ground shader drops its altitude snow line there (real heights are
   far above the game's compressed snow line); weather snow cover still applies. Every drivable street within 2 km is kept
   (`derive.mjs`) and drawn in dark asphalt on a paved grid. Beside the line: ballast next to and between the
   tracks, then paving only near the tracks and in built-up ground; OSM railway tracks draw the track field; OSM water areas draw the rivers and
   lakes. OSM trees within 1.2 km grow in the forest system as broadleaf trees (`stationKitTrees`), with the
   same near/mid/far LOD as other trees; park trees inside the city use the same species. Canopies stand on posts.
5. Near the line inside the city there is no grass, snow fence or rock. Forest trees stay out of the city except in
   OSM parks, woods and cemeteries (`green`), and thin out in built-up 250 m tiles 2–5 km out (`bt`).
6. Ring B draws per building (pitched or flat roofs, 16 window styles) within about 1.5 km of the camera and as
   merged block hulls (`bf`) beyond it, crossfading by screen dither between 1.3 and 1.7 km.
7. One shared material set (facade with procedural windows, road) serves every station. Ring A, streets and
   paving, rings C and D are one draw each; ring B is one draw per chunk (`RING_B_CHUNK_M`, `RING_B_FAR_CHUNK_M`).
8. `verify:stations -- --earth-view '@lat,lon,<alt>a,<range>d,<fov>y,<heading>h,<tilt>t'` adds a drone shot from
   the same viewpoint as a Google Earth 3D view, to compare side by side. Earth is only looked at, never copied.
9. When the kit loads, `StationPanorama.ts` paints a closed 360° city ring seen from the stop (ring B blocks beyond
   1.1 km, ring C tiles split into buildings, ring D towers, OSM terrain silhouette) into two canvases. The horizon
   band system draws it as the `city-ring` band ([horizons README](../horizons/README.md)); no file ships for it.

## Sources

Default source: Geofabrik regional extracts (`.osm.pbf`), cut per station with `osmium-tool`
(`brew install osmium-tool`): the smallest region holding the station plus neighbours that hold the
corners of a 29 km box, filtered to the tags used, exported to GeoJSON. A region file is deleted when
its last station is done (`--keep-extracts` keeps it). `--source overpass` uses the public Overpass
mirrors instead (rings A–C only; slower and rate-limited). Geofabrik serves about 0.8 MB/s per
connection, so run `prefetch --jobs 3` beside `osm` to download regions ahead; `osm` waits for a
region that is still downloading. Raw downloads stay in
`.cache/station-refs/` (git-ignored): extracts, Overpass results, terrain tiles, API responses. A run resumes where it stopped; `--refresh` refetches, `--rederive` rebuilds from the cache.

Opt-in Overture Maps buildings supplement (offline bake only, zero runtime API calls): pass
`--buildings-supplement overture` (with optional `--overture-release 2026-12-16.0`) to
`npm run refs:stations -- osm`, `npm run refs:stations -- corridor`, or
`node tools/station-refs/rebakeLeg.mjs`. `tools/station-refs/overture_buildings.py` (run via
`uv run --with duckdb`) queries `s3://overturemaps-us-west-2/release/2026-12-16.0/theme=buildings/type=building/*`
anonymously with explicit `bbox.xmin/xmax/ymin/ymax` row-group pushdown and caches raw `.geojsonl`
and height maps only under git-ignored `~/.cache/chill-window/station-refs/overture/`. All existing
Geofabrik OSM elements stay intact; only non-OSM Overture footprints are appended and missing
heights on OSM building ways are backfilled when available.

## Network notes (2026-12-15)

| Host | Result from this network |
| --- | --- |
| `overpass.openstreetmap.fr` | Worked, then HTTP 429 and refused connections after about 20 heavy queries |
| `maps.mail.ru/osm/tools/overpass` | Works; behind the office TLS proxy Node needs `NODE_OPTIONS=--use-system-ca` |
| `overpass-api.de` | Mostly "at capacity" (HTTP 502) |
| `overpass.kumi.systems`, `overpass.private.coffee` | Answer with a database error page |
| `overpass.osm.ch` | Works, Switzerland only |
| `overpass.atownsend.org.uk` | Works, Great Britain only |
| AWS Terrain Tiles (S3) | Works |
| Wikimedia Commons and Wikidata APIs | Work |
| Panoramax API | Works |
| Mapillary Graph API | Needs an access token (`MAPILLARY_ACCESS_TOKEN`) |
| KartaView API (`api.openstreetcam.org`) | No answer. The code uses `api.kartaview.org` now; not measured here |
| Sketchfab search API | Works (licence needs a second call per model) |
| Geofabrik downloads (`download.geofabrik.de`) | Works; used for the 10 km collection |
| YouTube search and watch pages | Work (no API key; links and chapters only) |

When every mirror fails, `osm` pauses 10 minutes and retries the same station (up to 12 times).

## Licences

Map data © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/).
Derived files in `osm/` and `maps/` are ODbL. When `--buildings-supplement overture` is used,
derived `osm/<id>.{json,massing.json.gz,corridor.json.gz}` and `src/generated/lines/<LINE>/towns.ts`
carry the combined ODbL attribution: `Overture Maps Foundation (overturemaps.org, release 2026-12-16.0, ODbL 1.0); © OpenStreetMap contributors (ODbL 1.0); Microsoft ML Buildings (ODbL 1.0); Esri Community Maps contributors (CC BY 4.0); USGS 3DEP (Public Domain)`.
Photos, street images, videos and 3D captures are linked, never copied; each link carries its licence. Terrain: AWS Terrain Tiles
([attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)).
