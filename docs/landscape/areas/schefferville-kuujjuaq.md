# Schefferville to Kuujjuaq

[Item 206, Polar Corridor #611](https://github.com/orriduck/chill-window/issues/611) · Wave 2, segment 1 · proposed Nunavik railway · checked 2027-01-01

The game continues from the mapped passenger platform at [Schefferville](menihek-schefferville.md) to Kuujjuaq. This is a fictional extension. Actual Tshiuetin passenger service ends at Schefferville. The registered Baffin stops remain closed.

## Shared stop frames

Coordinates are WGS84 latitude then longitude. Bearings are true clockwise from north in the direction of increasing chainage. Vertical values are design rail metres above the project's zero sea plane. They are estimates without a surveyed geodetic datum tie.

| Stop | Latitude | Longitude | Forward | Rail m | Terrarium z14 m |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Schefferville node 7172889783](https://www.openstreetmap.org/node/7172889783) | 54.8152016 | -66.8352623 | 323.8° | 521 | 506.27 |
| [Kuujjuaq proposed stop](https://www.openstreetmap.org/#map=16/58.11630/-68.36960) | 58.1163000 | -68.3696000 | 350.0° | 39 | 38.68 |

Kangirsuk must start at the second row on the same tangent, reciprocal 170°. Keep `America/Toronto`, the left platform travelling north and the 39 m rail level. Ground rises to about 70 m at +200 m. Survey a rock cut before extending the line. The provisional outbound straight supplies a tangent only. The station survey keeps the core and the 10 km arrival, excluding the unsurveyed extension.

[Kuujjuaq village node 107364752](https://www.openstreetmap.org/node/107364752) is at 58.1066864, -68.4038778. The stop sits northeast of the settlement on the west bank. The [visitor map and photograph, p. 2](https://www.nunavik-tourism.com/files/PDFs/Kuujjuaq_brochure.pdf#page=2) and [NAV CANADA, p. 198](https://www.navcanada.ca/en/lawm-ontario-quebec-en.pdf#page=198) give geographic context. OSM distances use EPSG:32619, rounded to metres. These are horizontal distances to mapped geometry, with no allowance for survey uncertainty or aviation protection surfaces.

| Nearest feature | From stop | Minimum along ±180 m |
| --- | ---: | ---: |
| [Koksoak shoreline](https://www.openstreetmap.org/way/1021813181) | 410 | 269 |
| [Road](https://www.openstreetmap.org/way/1561751093) | 73 | 48 |
| [Building](https://www.openstreetmap.org/way/502899043) | 182 | 181 |
| [Runway](https://www.openstreetmap.org/way/358391768) | 2,689 | 2,616 |

The nearest [inland water](https://www.openstreetmap.org/way/1360536325) is 492 m away. The [airfield](https://www.openstreetmap.org/way/472806501) is 2,597 m away. The search includes the [second runway](https://www.openstreetmap.org/way/51828022). Polygonizing the tidal coastline within (-68.46, 58.05, -68.25, 58.17) using the water seed (-68.375, 58.092) places the platform on dry ground.

## Design and source limits

[Québec’s legislative response, p. 184](https://www.cesis.gouv.qc.ca/fileadmin/documents/48_P-372_Questions_off_PQ_et_credit.pdf#page=184) records the GENIVAR prefeasibility study delivered on 17 October 2011. The Nunavik concept inspired the extension. All control points, structures and station designs here are fictional. [Québec geology, p. 66](https://gq.mines.gouv.qc.ca/documents/examine/MB201112/MB201112.pdf#page=66) informs the discontinuous permafrost context. The raised formation leaves room for drainage over muskeg. Ground ice, flood levels, navigation, foundations and seasonal movement still require engineering study. Kuujjuaq uses the existing `north-atlantic` region and climate at 58.1163°N, including the latitude input to `GlobalClimateClock`. No weather override or custom aurora switch.

* [Control points, lake levels and grade settings](../../../tools/station-refs/lines/schefferville-kuujjuaq.json) define a smoothed UTM 19N alignment of 388,369.58 m, rounded to **388,370 m**. The game allocates 388,339 m on its route grid. Use the survey distances for cross-segment work. The itinerary uses 90 simplified points.
* [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) supply Terrarium PNGs (`terrarium/{z}/{x}/{y}.png`) at z14 every 10 m along the centre and z12 every 100 m on 13 offsets per side from 16 to 5,600 m. The bake yields 38,838 centre samples and 3,884 transverse sections. Highest centre DEM sample is 647.02 m at 163,490 m (56.1590988, -67.7962435), rail 594.53 m.
* © [OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright). Geofabrik extracts for [Québec](https://download.geofabrik.de/north-america/canada/quebec.html) at 2026-12-26 21:21:21 UTC and [Newfoundland and Labrador](https://download.geofabrik.de/north-america/canada/newfoundland-and-labrador.html) at 2026-12-31 21:24:20 UTC supply mapped water, streams, marsh, forest, settlements, streets and buildings. Coverage varies. Line intersections at 10 m resolution give 63,440 m wet and 15,640 m wetland, counted independently.
* [Generator](../../../tools/station-refs/nunavik.py) targets local ground plus 1.5 m on land, 6 m above muskeg and 9 m over water before smoothing. Water runs separated by up to 140 m share a deck, with 30 m seats. There are 234 bridge intervals totalling 81,580 m and 22 provisional bores totalling 20,380 m. The 259 crossing records include mapped channels and 121 polygon openings. More than one channel can pass under a deck. The runtime has no bridge interval without an opening.
* The Koksoak viaduct spans 384,560–387,730 m. Both channels share the 0 m tide plane. The mapped river centre at 387,047.4 m uses a water offset of −33.49 m relative to the game rail after station easing. The 350° station frame carries the same water plane into the station scene. The island remains in the OSM polygon.

| Survey m | Latitude | Longitude | DEM m | Rail m |
| ---: | ---: | ---: | ---: | ---: |
| 384,560 | 58.0826027 | -68.3583819 | 13.38 | 29.14 |
| 386,140 | 58.0965785 | -68.3630325 | 14.23 | 30.00 |
| 387,730 | 58.1106427 | -68.3677153 | 11.84 | 35.85 |

## Station and approach

The west survey joins the mapped arrival without reversing. Its 521 m anchor places the Koksoak tide plane at zero. At the north end, gravel and heath replace boreal woods. Low scrub and seasonal snow use the treeless ground treatment. A proposed gravel spur meets the surveyed street end at −4.5 m along and 207.3 m left. The turning loop and nameplate are estimates.

[Belug’s Kuujjuaq panorama](https://commons.wikimedia.org/wiki/File:Kuujjuaq_vue_generale.jpg) supplies the village and shoreline reference. The loading portrait is an AI-assisted oil painting adaptation with early snow and evening light. Both works use [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) informed the access alignment.

Short water traces stop inside deep valleys. Rounded bank ends return the channel to local relief gradually. Multiple meanders beneath one viaduct use the same square abutments on both tracks.

The proposed Blender hall sits on a deep stone foundation between the gravel loop and the platform. A glazed storm porch and a timber gallery shelter the two entrances. The red siding and light trim take their palette from Belug’s village photograph above. For the distant skyline, sample the DEM beyond the graded station area and average neighbouring bearings so the nearby cut does not appear as a mountain range. The 121 × 121 local DEM at 150 m spacing ranges from −38 to +145 m relative to the stop. The local kit includes 78 roads. The street network has 91 ways and 117 junctions. There are 25 corridor water areas. The open line retains one mapped track road. The station exclusions take 704 building records, leaving zero eligible open-line houses. This line explicitly permits an empty town table so its roads still load.

## Rebuild only this segment

1. Use the checked-in station inputs and the two provincial snapshots above. In a scratch folder, run the following with the provincial files named as shown. Keep the original PBF files outside Git. Do not retrace the fictional line as OSM rail.

```sh
osmium extract -s smart -b -68.65,54.73,-66.6,58.24 quebec.osm.pbf -o qc.osm.pbf
osmium extract -s smart -b -68.65,54.73,-66.6,58.24 newfoundland-and-labrador.osm.pbf -o nl.osm.pbf
osmium merge qc.osm.pbf nl.osm.pbf -o both.osm.pbf
osmium time-filter both.osm.pbf -o leg.osm.pbf
osmium tags-filter leg.osm.pbf a/natural=water,wetland,wood,scrub a/landuse=forest,residential,industrial,commercial,retail,farmyard a/waterway=riverbank w/natural=coastline w/waterway=river,stream -o cover.osm.pbf
osmium export cover.osm.pbf -a id,type -f geojsonseq -o cover.jsonl
```

2. From the repository root set `D` to that folder. For a fresh station survey, first refresh the manifest with `npx tsx tools/station-refs/cli.mjs manifest`, then use `npm run refs:stations -- osm --rederive --only kuujjuaq --keep-extracts` and the corresponding `streets --only kuujjuaq --keep-extracts` with Québec cached. Keep the bearing override. The generator keeps the mapped Schefferville approach, fits the proposed departure and writes the Kuujjuaq arrival and provisional departure.

```sh
line=schefferville-kuujjuaq
uv run tools/station-refs/nunavik.py "$D/cover.jsonl" "$D/profile.json.gz"
node tools/station-refs/lib/railProfile.mjs "$line" "$D/profile.json.gz"
uv run tools/station-refs/rideways.py "$line" "$D/profile.json.gz"
npm run refs:stations -- corridor --only kuujjuaq --keep-extracts
npm run refs:stations -- kit --only kuujjuaq
```

3. Regenerate the real-track registry from existing line files. Keep the 90-point ride way and update its map row with the simplifier in `tools/world-map/build.mjs`. Keep the Baffin trace and update the provisional link to Pangnirtung.

```sh
node --input-type=module <<'JS'
import { writeRealTrackModule } from './tools/station-refs/lib/track.mjs'
import { readdirSync } from 'node:fs'
writeRealTrackModule(readdirSync('docs/landscape/stations/osm')
  .filter(f => f.endsWith('.line.json')).map(f => f.replace('.line.json', '')))
JS
```

4. Use the checked-in Schefferville outline for the roads and towns. Review polygon centre entries after any source change by taking bridge midpoints without an intersecting water or underpass row from `legcrossings.trace`. Recheck the Koksoak centre and water offset against runtime elevation.

```sh
node tools/station-refs/rebakeLeg.mjs "$line" --profile "$D/profile.json.gz" \
  --extract "$D/leg.osm.pbf" --steps crossings,roads,towns
```

5. Check the single station with clearance enabled. This does not publish packs.

```sh
node --input-type=module <<'JS'
import { buildPacks, loadNetworkFacts, sizeReport } from './tools/station-packs/bake.mjs'
import { bakeStationGlb } from './tools/station-packs/bakeGlb.mjs'
const facts = await loadNetworkFacts(process.cwd(), { withBakeModules: true })
try {
  const { index, files } = await buildPacks({
    stationsDir: 'public/stations', stations: facts.stations, tracks: facts.tracks,
    only: ['kuujjuaq'], bakeScene: opts => bakeStationGlb({ ...opts, mods: facts.mods })
  })
  console.log(sizeReport(index, files))
} finally { await facts.close() }
JS
```

## Next segment and terrain review

The Kangirsuk survey should replace only the provisional outbound frame and itinerary connector. Recheck the uphill cut, ponds, runway protection, both channels and the tidal datum after any grade change.

The static terrain check flags 236 samples below −150 m **relative to the rail**. Their lateral offsets are 2,000 m (27), 3,400 m (42) and 5,600 m (167). Decoding against the 100 m rail profile places them between 153.4 and 444.28 m above the project datum. Keep the original relief for review. The largest lateral step is 215 m. The high fills and the 22 bores are design estimates.
