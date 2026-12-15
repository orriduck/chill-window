# Station surroundings — reference pipeline

Goal of the art track: station by station, make the land within 5 km of each station, the station
building and the nearby buildings and roads look close to what OpenStreetMap and photos say is there.
This folder holds the references. Collection reaches 10 km; detail follows view distance (four rings). Verification:
[`VERIFY.md`](VERIFY.md). Hand collection: [`COLLECTING.md`](COLLECTING.md). All stations:
[`INDEX.md`](INDEX.md).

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
├── README.md, COLLECTING.md, VERIFY.md, INDEX.md
├── manifest.json            station table (id, name, lat/lon, region, tier, style, platform side, bearings)
├── run-log.json             last run per station and Overpass mirror results
├── <id>.md                  station card
├── maps/<id>.png            2 km top-down map from the OSM data (< 100 KB)
├── osm/<id>.json            derived OSM data, rings, visibility, cost (ODbL)
├── osm/<id>.massing.json.gz ring B massing (ODbL)
└── refs/<id>.json           photo, street, video and 3D links with licences (+ <id>.manual.json by hand)
tools/station-refs/
├── cli.mjs                  npm run refs:stations -- manifest|prefetch|osm|visual|cards|status
├── catalog/open-3d.json     open 3D datasets and their licences
├── overrides.json           (optional) hand-fixed station points
└── lib/                     geo, http (cache, back-off), extract, osm, derive, rings, outer, terrain, raster, visual, videos, cards
```

## Sources

Default source: Geofabrik regional extracts (`.osm.pbf`), cut per station with `osmium-tool`
(`brew install osmium-tool`): the smallest region holding the station plus neighbours that hold the
corners of a 29 km box, filtered to the tags used, exported to GeoJSON. A region file is deleted when
its last station is done (`--keep-extracts` keeps it). `--source overpass` uses the public Overpass
mirrors instead (rings A–C only; slower and rate-limited). Geofabrik serves about 0.8 MB/s per
connection, so run `prefetch --jobs 3` beside `osm` to download regions ahead; `osm` waits for a
region that is still downloading. Raw downloads stay in
`.cache/station-refs/` (git-ignored): extracts, Overpass results, terrain tiles, API responses. A run resumes where it stopped; `--refresh` refetches, `--rederive` rebuilds from the cache.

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
| KartaView API (`api.openstreetcam.org`) | No answer (connection fails) |
| Sketchfab search API | Works (licence needs a second call per model) |
| Geofabrik downloads (`download.geofabrik.de`) | Works; used for the 10 km collection |
| YouTube search and watch pages | Work (no API key; links and chapters only) |

When every mirror fails, `osm` pauses 10 minutes and retries the same station (up to 12 times).

## Licences

Map data © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/).
Derived files in `osm/` and `maps/` are ODbL. Photos, street images, videos and 3D captures are
linked, never copied; each link carries its licence. Terrain: AWS Terrain Tiles
([attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)).
