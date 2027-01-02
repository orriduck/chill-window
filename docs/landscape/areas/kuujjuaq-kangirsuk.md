# Kuujjuaq → Kangirsuk · Ungava Bay

[Item 206 / #611](https://github.com/orriduck/chill-window/issues/611) · Wave 2, segment 2 · checked 2027-01-01 · **CPU draft, both stops closed**. The railway, platforms, grades and structures are fictional. The open-station list is unchanged.

## Shared stop frames

Coordinates are latitude, longitude in WGS84. Heights are design rail metres above project sea zero. Bearings are true, along the station tangent. Both stations use `America/Toronto`.

| Stop | WGS84 | Rail | Northbound / reverse | Platform facing north |
| --- | --- | ---: | --- | --- |
| Kuujjuaq | 58.1163000, -68.3696000 | 39 m | 350.0° / 170.0° | left |
| Kangirsuk | 60.0244000, -70.0420000 | 45 m | 010.0° / 190.0° | right, toward the village |

[Segment 1, #965](https://github.com/orriduck/chill-window/pull/965) supplied Kuujjuaq's frame and inbound trace at `2cbf7f93e133d6f964ed4ad17515d8b1bbef1aab`. Only its departure was replaced. This branch carries no Kuujjuaq kit. For `kangirsuk-quaqtaq-portal` retain Kangirsuk's frame and inbound trace. Replace its provisional straight 10 km departure, excluded from corridor collection. The atlas links Sept-Îles → Kuujjuaq and Kangirsuk → Nuuk are temporary chords until the adjoining drafts land.

## Site survey and sources

[Avataq](https://www.avataq.qc.ca/en/Nunavimmiuts/The-land/14-villages-and-1-community/Kangirsuk) describes the setting on the north bank of the [Arnaud](https://www.openstreetmap.org/way/1587919142). The [settlement point](https://www.openstreetmap.org/node/1916529681) is 60.0178159, -70.0135443. A 360 m north-south line through the issue's approximate 60.02, -70.03 intersects mapped water, roads and buildings. Moving northwest and turning 10° keeps the platform on dry land. Checked [Esri World Imagery, site](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/14/4755/5004) and [estuary](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/12/1188/1251) for context only.

[Geofabrik Québec](https://download.geofabrik.de/north-america/canada/quebec.html), 2026-12-26T21:21:21Z, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Survey box W/S/E/N −70.19, 59.92, −69.85, 60.11. Construct ±180 m endpoints with the WGS84 geodesic, then measure minimum horizontal distances in UTM 19N (EPSG:32619), rounded to metres. These are map clearances only. Tides, flight surfaces and engineering clearances remain unverified.

| Nearest feature | Stop point | Entire tangent |
| --- | ---: | ---: |
| [Arnaud shore](https://www.openstreetmap.org/way/676051385) | 638 | 458 |
| [Inland water](https://www.openstreetmap.org/way/1370229141) | 248 | 81 |
| [Road](https://www.openstreetmap.org/way/358898255) | 221 | 84 |
| [Building](https://www.openstreetmap.org/way/903927164) | 241 | 179 |
| [Runway 03/21](https://www.openstreetmap.org/way/408652285) | 2,308 | 2,300 |
| [Aerodrome boundary](https://www.openstreetmap.org/way/727089991) | 2,123 | 2,112 |

[AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) Terrarium z14 under the centreline gives 38.68 and 44.74 m at the stops. [Copernicus GLO-30](https://registry.opendata.aws/copernicus-dem/) nearest DSM cells give 37.51 and 66.82 m. **Check the 22 m discrepancy on Kangirsuk's steep slope before grading the platform.** Keep the design datum fixed across both legs while checking cuts and retaining walls. GLO-30's water body mask supplements OSM polygons and streams. The DSM is a separate relief check. [Product and attribution](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) — produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA, all rights reserved.

The `ungava` profile uses `north-atlantic` with open coastal tundra, no tree scatter, raised bed and box-girder decks on continuous permafrost. Painted siding, metal roofs, weather weights and bridge forms are design estimates. January −24.7 °C and July 11.8 °C use Kuujjuaq as a regional proxy following [Québec's Kangirsuk study, section 5.1.1.1](https://www.ree.environnement.gouv.qc.ca/dossiers/3215-07-006/3215-07-006-25.pdf#page=17).

## Alignment and water

[Control points, grades and crossings](../../../tools/station-refs/lines/kuujjuaq-kangirsuk.json) feed [ungava.py](../../../tools/station-refs/ungava.py). Smoothed UTM centreline **276,203.158 m**, rounded to **276,203 m** for the survey and **276,159 m** on the runtime grid. Use survey metres for the table below, converted with `toGame` at runtime. The profile has 27,622 samples every 10 m including the exact final pin. The cross-sections have 2,763 rows every 100 m, 13 offsets on each side from 16 to 5,600 m, z12. The atlas uses a simplified 78-point ride trace.

| Tidal crossing | Wet interval (m) | Deck (m) | Rail at probe / water |
| --- | --- | --- | --- |
| Leaf River / Lac aux Feuilles | 125,960–131,470 | 125,930–131,570 | 32 m at 128 km / 0 m |
| Arnaud | 269,360–275,570 | 269,330–275,600 | 40 m at 272 km / 0 m |

The crossing centre offsets are −41.58 m at 131,539.8 m and −40 m at 272,154.2 m. The station bake sets only the Arnaud polygon to −45 m relative to the stop. Inland ponds have separate levels. Centreline water covers 41,380 m. No mapped wetland intersected the line, so unmapped muskeg remains a risk. Closing small gaps between wet cells and adding bank margins gives 177 bridge intervals totalling 55,220 m. All have openings. Check overlapping water rows near 40.62–45.30 km visually. Of 186 crossing rows, 185 are water (82 polygon-only) and one is at grade near 119.53 km.

Seven proposed bores total 7,110 m. Runtime 10 m peak grade is 17.58‰. Absolute rail-to-ground difference reaches 40.00 m at p95 and 116.40 m at 85.90 km (58.5145818, -69.5953223, ground 98.75 m, rail 215.15 m). Review this valley for a longer deck and check high banks before opening. The sparse road bake uses the existing direct encoding for gaps beyond 32,767.5 m and includes these roads in building exclusion. There are 16 decoded road parts and 21 open-line houses, with 144 houses left to the station kits.

## Segment-only CPU bake

Kangirsuk has 24 A and 144 B buildings, 34 roads and 20 corridor water features. Its 121 × 121 terrain at 150 m spacing ranges from −99 to +359 m relative to the stop, with one void repaired. No separate hero or corridor payload. The in-memory bake measures bytes as follows.

| Payload | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Scene GLB | 167,564 | 105,300 |
| Roads PNG | 2,456 | 1,947 |
| Kit JSON | 20,918 | 8,038 |
| Terrain and track binaries | 29,282 + 5,000 | included in total |
| **Kangirsuk pack** | **225,220** | **134,846** |
| Bends | 37,753 | 7,519 |
| Crossings | 12,274 | 6,361 |
| Profile | 14,613 | 5,030 |
| Roads | 4,051 | 2,016 |
| Scape | 287,654 | 84,789 |
| Towns | 4,504 | 506 |
| **Six lazy TypeScript sources before bundling** | **360,849** | **106,221** |

Set `Q` to the Québec PBF in the station reference cache and `D` to an empty scratch directory. Use the checked-in station frames. The WBM tiles below have matching DSM files under `NAME_DEM/NAME_DEM.tif` for relief checks.

```sh
L=kuujjuaq-kangirsuk
osmium extract -s smart -b -70.4,58.01,-68.15,60.19 "$Q" -o "$D/leg.osm.pbf"
osmium tags-filter "$D/leg.osm.pbf" a/natural=water,wetland,wood,scrub a/landuse=forest,residential,industrial,commercial,retail,farmyard a/waterway=riverbank w/natural=coastline w/waterway=river,stream -o "$D/cover.osm.pbf"
osmium export "$D/cover.osm.pbf" -a id,type -f geojsonseq -o "$D/cover.jsonl"
mkdir -p "$D/cop"
for cell in N58_00_W069 N58_00_W070 N58_00_W071 N59_00_W070 N59_00_W071 N60_00_W070 N60_00_W071
do
  name="Copernicus_DSM_COG_10_${cell}_00"
  curl -fsSL "https://copernicus-dem-30m.s3.amazonaws.com/${name}_DEM/AUXFILES/${name}_WBM.tif" -o "$D/cop/${cell}_WBM.tif"
done
npm run refs:stations -- manifest
npm run refs:stations -- osm --rederive --only kangirsuk --keep-extracts
npm run refs:stations -- streets --only kangirsuk --keep-extracts
uv run tools/station-refs/ungava.py "$D/cover.jsonl" "$D/profile.json.gz" "$D/cop"
node tools/station-refs/lib/railProfile.mjs "$L" "$D/profile.json.gz"
uv run tools/station-refs/rideways.py "$L" "$D/profile.json.gz"
npm run refs:stations -- corridor --only kangirsuk --keep-extracts
npm run refs:stations -- kit --only kangirsuk
CHILL_REFS_CACHE_DIR="$D" node tools/station-refs/rebakeLeg.mjs "$L" --profile "$D/profile.json.gz" --extract "$D/leg.osm.pbf" --steps crossings,roads,towns
```

After any alignment edit, review the lake windows and use `legcrossings.trace` on the new profile. Keep a `polygonOpenings` midpoint only where a bridge lacks a mapped water or underpass row. Recheck the two tidal offsets. Use the `tools/world-map/build.mjs` simplifier only on the three affected atlas rows. Refresh the track index and measure the one pack from the repository root.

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
    only: ['kangirsuk'], bakeScene: opts => bakeStationGlb({ ...opts, mods: facts.mods })
  })
  console.log(sizeReport(index, files), index.packs[0].files)
} finally { await facts.close() }
JS
```

## CPU status and sequential verification

- `npm run typecheck` and `npm run docs:check` passed. Single-worker Vitest with a 30 s test timeout covered track (kangirsuk, measuredLines, septIles, realTrack), core (globalNetworkAndClimate, atlasBoarding, seamlessRide), land (regionContract) and stations (stationKitTerrain, stationRings). 45 passed. One `realTrack` distance test fails identically on `f79a5bae` at Denver Union, Fort Morgan, Hastings, Jackman, Lincoln, McCook and Waterville.
- `node tools/station-refs/verifyPass1.mjs --leg kuujjuaq-kangirsuk --strict --skip-suspects` **failed**. Resolve missing urban cover guards over Kuujjuaq's 400–2,980 m and 4,320–5,680 m tunnels. Warnings include the absent west kit, both missing hero models, skipped suspects and 162 terrain jumps over 120 m (max 311 m, zero void cells). Six lazy imports passed.
- `npm run scene -- where kuujjuaq-kangirsuk --at 272` and `runLeg.mjs kuujjuaq-kangirsuk --base origin/main` could not select a closed leg. No added/gone/worsened/fresh counts or severity clearance are available.

1. Integrate adjacent drafts in order. Deduplicate Kuujjuaq, preserve both incoming traces, and recalculate `startLiftM` (currently 27.2 m above the temporary 11.8 m base). Rebuild both frames, kits and atlas links. Recheck 39/45 m in both directions and saved rides. Keep the stops closed pending acceptance.
2. In the sequential verifier's integrated test network, resolve terrain and cover issues, then rerun full strict `runLeg.mjs` against the integration base including suspects. Report all P0/P1 and worsened rows. Check each 20 × 5 km window, especially the two tidal crossings, the 85.9 km valley and station slopes.
3. Perform the four-quadrant visual review in both directions with overhead, road-level, three lighting conditions and moving INTERIOR/WINDOW views. Check continuity, water and pier seating, error logs and steady 45 FPS. Run the landscape scorecard and release checks in sequence. GPU, visual, performance, release and production acceptance are outside this draft.
