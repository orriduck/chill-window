# Kangirsuk → Quaqtaq Portal

[Item 206, #611](https://github.com/orriduck/chill-window/issues/611) · Wave 2 segment 3 · surveyed 2027-01-01 · **CPU draft, closed at both ends**. The proposed line crosses treeless Ungava tundra, passes beneath the lake plateau and approaches a rocky headland on the south side of Hudson Strait. The stations, railway and structures are fictional.

## Shared frames

WGS84 latitude and longitude. Rail heights are metres above project sea zero. Bearings are true. Platform sides face northbound. Both stops use `America/Toronto` and `north-atlantic`.

| Stop | WGS84 | Rail | Northbound / reverse | Side |
| --- | --- | ---: | --- | --- |
| Kangirsuk | 60.0244000, −70.0420000 | +45 m | 010.0° / 190.0° | right |
| **Quaqtaq Portal** | **61.0710000, −69.5940000** | **+32 m** | **356.0° / 176.0°** | **left** |

Kangirsuk retains the frame and inbound trace from [#968 at 9368b168](https://github.com/orriduck/chill-window/pull/968). Its departure belongs to this leg. Segment 4 should keep [Quaqtaq’s frame and inbound trace](../stations/osm/quaqtaq-portal.line.json) and replace the provisional 10 km outbound tangent. Corridor collection skips that tangent. The initial geodesic bearing to the issue’s Kimmirut reference is 355.94°. The planned 16 km subsea section belongs to the next leg. No sea tunnel is active here.

## Why this site

The [regional master plan](https://www.krg.ca/en-CA/assets/maps/Quaqtaq_Master%20Plan%202025_Document.pdf#page=12) locates the settlement by Diana Bay where Hudson Strait meets Ungava Bay. [Air Inuit](https://www.airinuit.com/en/destinations/quaqtaq) describes the northern hills. The [town node](https://www.openstreetmap.org/node/107351567) is at 61.0407114, −69.6310759. A 356° approach to the issue’s approximate 61.05, −69.63 passes through mapped buildings and water in the last 3.5 km. Its ±180 m platform tangent comes within 1 m of a pond.

The selected site lies northeast of town. [Esri World Imagery overview](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/12/1164/1256), [ridge](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/14/4658/5024) and [site](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/16/18635/20098) show bare rock and a valley below the crest. Imagery was inspected for context only. The [Québec OSM extract](https://download.geofabrik.de/north-america/canada/quebec.html) dated 2026-12-26T21:21:21Z has 79 coastline features and no tagged cliff in the site box W/S/E/N −69.80, 60.96, −69.38, 61.14. The cliff shape comes from measured relief. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

Minimum plan distances in metres, UTM 19N (EPSG:32619). The platform test uses WGS84 geodesic endpoints 180 m either side of the pin. The final tangent extends 3.5 km south. Flight surfaces, geotechnical conditions, tides and construction clearances remain unverified.

| Mapped feature | Pin | Platform tangent | Last 3.5 km including platform |
| --- | ---: | ---: | ---: |
| [Shore](https://www.openstreetmap.org/way/1022441694) | 601 | 540 | 540 |
| [Inland water](https://www.openstreetmap.org/way/502427096) | 2,535 | 2,449 | 993 |
| [Road or track](https://www.openstreetmap.org/way/431798704) | 1,273 | 1,154 | 0 |
| [Building](https://www.openstreetmap.org/way/1593568092) | 2,214 | 2,180 | 1,181 |
| [Runway 18/36](https://www.openstreetmap.org/way/326371618) | 2,705 | 2,566 | 1,278 |
| [Airport boundary](https://www.openstreetmap.org/way/431799404) | 2,626 | 2,486 | 1,135 |

[Copernicus GLO-30](https://registry.opendata.aws/copernicus-dem/) DSM gives 32.08 m at the pin, 65 m at +300 m, 109 m at +700 m and sea at +1,200 m. The water mask is dry across the platform. The station’s [AWS Terrarium](https://registry.opendata.aws/terrain-tiles/) z12 grid uses **relative** relief. Its centre reads 12.8 m and the sea lies 31.7 m below it at +1,500 m. At +600 m the grid rises 64.2 m above the stop. The bake fixes only the offshore polygon to −32 m. Preserve the absolute rail datum and verify ridge and sea continuity on integration. At Kangirsuk the GLO-30 cell reads 66.82 m, 21.82 m above design. Review the cut into the slope with #968.

[Copernicus DEM attribution](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) — produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA, all rights reserved. [Terrain Tiles attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). The proposed Ungava profile follows #968’s Kuujjuaq climate proxy and estimated painted siding, metal roofs and box girders. Local weather weights are estimates.

## Alignment, water and rock

[Control points and limits](../../../tools/station-refs/lines/kangirsuk-quaqtaq-portal.json) feed the [corridor generator](../../../tools/station-refs/quaqtaqPortal.py). The smoothed UTM trace is 119,780.747 m, rounded to **119,781 m** in the survey and **119,834 m** on the runtime grid. Convert survey metres using `toGame`. The 11,980 centreline samples include the last pin. The terrain has 1,198 rows at 100 m intervals and 16 samples on each side from 16 to 5,600 m. The itinerary trace has 29 points before atlas simplification.

- The design rail ranges from 9.07 to 144.11 m. Peak grade is 17.5‰. At the steepest departure cutting the ground rises 95.2 m above rail at 1,530 m, inside the bore. The absolute difference at p95 is 35.49 m.
- OSM water, streams and the DSM water mask intersect 3,010 m of centreline. No mapped wetland crosses the trace. Unmapped permafrost and muskeg need review. At the first lakes the design runs beneath the plateau. Minimum water-surface-to-rail separation there is 16.43 m. Lake depth and actual rock cover are unknown.
- Six bores total 10,920 m. The first runs from 400 to 8,100 m and the last from 118,390 to 119,380 m. The final 401 m is an open approach to the platform, with rock rising ahead for the next portal.
- Seventeen decks total 3,190 m. Centreline rail stands at least 8.88 m over sampled wet cells outside the bore. Four crossings use stream centrelines and 13 use polygon openings. All bridge spans have openings. At 57,250–57,340 m the OSM coastline cuts the trace. The deck runs from 57,220 to 57,370 m. Its −30.97 m centre offset places the inlet on sea zero after runtime smoothing. Check the lake near 75.34 km and the Rue Iitua crossing at 116.29 km.
- The town bake places 130 buildings. The isolated halt has no nearby mapped building, yard tracks or planted trees. The district supplies water, one corridor road and a 121 × 121 relative grid at 150 m spacing. The track tool and standard halt supply the playable platform and rail.

## Segment-only CPU bake

Only Quaqtaq Portal was packed, in memory. Terrain and track payloads are included in the total. The six lazy source files are measured before bundling, gzip level 9.

| Payload | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Scene GLB | 329,560 | 197,561 |
| Kit JSON | 4,829 | 1,603 |
| Terrain and track | 29,282 + 5,000 | included below |
| **Station pack** | **368,671** | **212,412** |
| Bends | 16,382 | 3,433 |
| Crossings | 1,683 | 949 |
| Profile | 6,117 | 2,402 |
| Roads | 1,634 | 1,280 |
| Scape | 153,660 | 51,665 |
| Towns | 1,753 | 1,153 |
| **Lazy line sources** | **181,229** | **60,882** |

### Reproduce the draft

Use the checked-in frames and kit, an empty scratch directory `D` and the Québec extract `Q`. Use a Québec-only extract index for a fresh station cut. Merging a differently dated Qikiqtaaluk snapshot produced duplicate node IDs. Discard any partial station export before retrying.

```sh
L=kangirsuk-quaqtaq-portal
export CHILL_REFS_CACHE_DIR="$D" QUAQTAQ_DEM="$D/cop"
mkdir -p "$QUAQTAQ_DEM"
osmium extract -s smart -b -70.4,59.90,-69.25,61.22 "$Q" -o "$D/leg.osm.pbf"
osmium tags-filter "$D/leg.osm.pbf" a/natural=water,wetland,wood,scrub a/landuse=forest,residential,industrial,commercial,retail,farmyard a/waterway=riverbank w/natural=coastline w/waterway=river,stream -o "$D/cover.osm.pbf"
osmium export "$D/cover.osm.pbf" -a id,type -f geojsonseq -o "$D/cover.jsonl"
for cell in N59_00_W071 N59_00_W070 N60_00_W071 N60_00_W070 N61_00_W070
do
  name="Copernicus_DSM_COG_10_${cell}_00"
  url="https://copernicus-dem-30m.s3.amazonaws.com/${name}_DEM"
  curl -fsSL "$url/${name}_DEM.tif" -o "$QUAQTAQ_DEM/${cell}_DEM.tif"
  curl -fsSL "$url/AUXFILES/${name}_WBM.tif" -o "$QUAQTAQ_DEM/${cell}_WBM.tif"
done
uv run tools/station-refs/quaqtaqPortal.py "$D/cover.jsonl" "$D/profile.json.gz"
node tools/station-refs/lib/railProfile.mjs "$L" "$D/profile.json.gz"
uv run tools/station-refs/rideways.py "$L" "$D/profile.json.gz"
node tools/station-refs/rebakeLeg.mjs "$L" --profile "$D/profile.json.gz" --extract "$D/leg.osm.pbf" --steps crossings,roads,towns
```

After an alignment edit, recheck the lake windows and use `legcrossings.trace` to identify the decks without mapped waterway or underpass rows. Only those need `polygonOpenings`. Recheck the tidal offset. Refresh `manifest` via `npx tsx tools/station-refs/cli.mjs manifest`. Run the `osm --rederive`, `streets`, `corridor` and `kit` commands through `npm run refs:stations --` with `--only quaqtaq-portal --keep-extracts` for the east end. Use the atlas simplifier in `tools/world-map/build.mjs` for the three affected rows. To refresh the track module and measure just the east pack, run from the repo root.

```sh
node --input-type=module <<'JS'
import { writeRealTrackModule } from './tools/station-refs/lib/track.mjs'
import { readdirSync } from 'node:fs'
writeRealTrackModule(readdirSync('docs/landscape/stations/osm')
  .filter(f => f.endsWith('.line.json')).map(f => f.replace('.line.json', '')))
JS
node --input-type=module <<'JS'
import { buildPacks, loadNetworkFacts, sizeReport } from './tools/station-packs/bake.mjs'
import { bakeStationGlb } from './tools/station-packs/bakeGlb.mjs'
const facts = await loadNetworkFacts(process.cwd(), { withBakeModules: true })
try {
  const { index, files } = await buildPacks({
    stationsDir: 'public/stations', stations: facts.stations, tracks: facts.tracks,
    only: ['quaqtaq-portal'], bakeScene: opts => bakeStationGlb({ ...opts, mods: facts.mods })
  })
  console.log(sizeReport(index, files), index.packs[0].files)
} finally { await facts.close() }
JS
```

## CPU results and sequential handoff

- `npm run typecheck` and `npm run docs:check` passed. Single-worker Vitest covered core (globalNetworkAndClimate, atlasBoarding, seamlessRide), track (quaqtaqPortal, septIles, measuredLines, realTrack), land (regionContract) and stations (stationKitTerrain, stationRings). **45/46 passed**, including all four new tests. The sole failure was the realTrack distance test. All 18 deviations were identical on base `5dd02d02` at Denver Union, Fort Morgan, Hastings, Jackman, Lincoln, McCook and Waterville.
- `verifyPass1.mjs --leg kangirsuk-quaqtaq-portal --strict --skip-suspects` **failed**. The approach bores at 400–8,100 m and 118,390–119,380 m lack the required urban cover guards. Review the rock profiles in both directions before choosing the correct treatment. The west kit belongs to #968, neither stop has a dedicated hero and suspects were skipped. Six lazy imports passed. Adding three actual DEM samples per side between 3.4 and 5.6 km resolved the 28 far-slope warnings at km 90.2–95.7. Final voids and cliff spikes are both zero.
- `npm run scene -- where` and `node tools/station-refs/runLeg.mjs kangirsuk-quaqtaq-portal --base origin/main` cannot select a closed leg. No added, gone, worsened or fresh counts are available. No severity, visual or performance clearance is claimed.

1. Integrate adjacent drafts in travel order, deduplicate Kangirsuk and reconcile the shared Ungava profile. Recheck the 33.2 m provisional lift above the current 11.8 m base once #968 owns the arrival height. Replace the temporary Sept-Îles → Kangirsuk and Quaqtaq → Nuuk atlas chords, then rebuild both station frames, packs and atlas indices. Check saved rides, platform sides and +45/+32 m in both directions.
2. On the integrated verifier network, resolve both tunnel guards and run full strict Pass-1 and suspects against the integration base. Report every P0/P1 and worsened row. Inspect all six 20 × 5 km windows, especially the plateau bore, inlet, headland, ice and water seams, Rue Iitua and both approaches.
3. Complete the four-quadrant review with overhead, close ground views, three lighting conditions and moving INTERIOR/WINDOW views both ways. Check uninterrupted through travel, console errors, steady 45 FPS, the landscape scorecard and release gates in sequence. Both stops stay closed pending acceptance.
