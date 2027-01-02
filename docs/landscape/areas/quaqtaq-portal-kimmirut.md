# Quaqtaq Portal → Kimmirut

[Item 206, issue #611](https://github.com/orriduck/chill-window/issues/611) · Wave 2 segment 4 · 2027-01-01 · CPU implementation draft. Both stops stay closed. This is a fictional railway across Hudson Strait.

## Shared station frames

WGS84 latitude, longitude. Rail elevations use project sea zero. Bearings are true and platform sides face northbound.

| Station | Pin | Rail | Forward / reverse | Side | Time zone |
| --- | --- | ---: | --- | --- | --- |
| Quaqtaq Portal | 61.0710000, −69.5940000 | +32 m | 356° / 176° | left | America/Toronto |
| **Kimmirut** | **62.8495000, −69.8550000** | **+35 m** | **020° / 200°** | **left** | **America/Iqaluit** (UTC−5 standard) |

The [west frame](../stations/osm/quaqtaq-portal.line.json) preserves the inbound trace from [#970 at 73116d6b](https://github.com/orriduck/chill-window/pull/970). The [east frame](../stations/osm/kimmirut.line.json) carries this arrival and a provisional straight departure for segment 5. Retain the inbound line when replacing the departure. The straight extension intersects [lake 22175653](https://www.openstreetmap.org/relation/22175653) around +2.5 to +3.1 km. Survey the onward route around or beneath the lake before rederiving the corridor.

### Kimmirut site selection

The [Government of Nunavut](https://www.gov.nu.ca/en/communities/kimmirut) places Kimmirut near the Soper River mouth on southern Baffin Island. Its [community profile](https://www.gov.nu.ca/sites/default/files/documents/2026-10/Kimmirut_-_Community_Profile_-_EN.pdf) identifies Glasgow Inlet. The [hamlet](https://www.openstreetmap.org/node/107350257) and gravel runway occupy the west side of the harbour. The design uses the opposite rock shelf. The left platform faces the settlement. A physical shore connection is unresolved.

Checked the [Esri overview](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/13/2243/2506), [shore](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/15/8973/10025) and [rock outcrop](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/16/17946/20051) by eye. Imagery was used for context only. The GLO-30 cell at the stop reads 35.01 m. The 400 m tangent sampled every 20 m is dry on the water mask, with surface elevations of 25.24–39.20 m. The west cell reads 32.08 m.

Minimum horizontal distances in metres from the pin and the ±200 m platform tangent, projected to UTM 19N. These are distances to OSM geometry. Flight surfaces, geology, flood levels and construction clearances remain unverified.

| Feature | Pin | Tangent |
| --- | ---: | ---: |
| [Shore](https://www.openstreetmap.org/way/1582209094) | 353 | 177 |
| [Inland water](https://www.openstreetmap.org/way/1582219270) | 240 | 240 |
| [Runway 15/33](https://www.openstreetmap.org/way/436974549) | 970 | 853 |
| [Airport boundary](https://www.openstreetmap.org/way/507841707) | 950 | 833 |
| [Building](https://www.openstreetmap.org/way/507838718) | 724 | 594 |
| [Road](https://www.openstreetmap.org/way/437075413) | 639 | 587 |
| [Residential area](https://www.openstreetmap.org/way/507852831) | 716 | 587 |

## Alignment and vertical section

The [control points](../../../tools/station-refs/lines/quaqtaq-portal-kimmirut.json) give a smoothed UTM length of 213,452.722 m. Survey length is **213,453 m** versus the issue's approximate 211 km. The alignment bows east to the selected depth band. On the runtime grid the leg is **213,422 m**. The 31 m adjustment occurs between km 10 and 40, leaving the 16 km enclosure intact. Use `toGame` on survey distances.

| Survey metres | Treatment |
| --- | --- |
| 230–1,050 | Rock bore through the Quaqtaq coastal ridge |
| 1,100–47,900 | South approach, open deck rising to +56 m |
| **48,000–64,000** | **Subsea enclosure**, runtime 47,969–63,969 m, 320 seconds at 180 km/h |
| 64,100–202,600 | North approach, +56 m cruise deck descending to Baffin Island |
| 202,690–202,830 · 204,900–205,120 · 205,400–205,680 | Three short pond decks |
| 207,530–211,850 | Rock bore beneath the coastal upland and lakes |
| 211,920–213,110 | Inlet bridge, followed by 343 m to the stop |

The design portals at 61.4234164, −69.1160000 and 61.5670523, −69.1160010 stand on artificial rock islands at rail +12 m. The centre is at 61.4952347, −69.1159999. The [NOAA ETOPO 2022 N75W075 grid](https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/15s/15s_surface_elev_gtif/ETOPO_2022_v1_15s_N75W075_surface.tif) gives 346–374 m water depth, median 358 m, along this span at 10 m sampling. The source is a 15 arc-second grid. Repeated cells are not independent soundings. The 360 m design label approximates this local saddle. No claim of a strait-wide minimum.

**The rail bottoms at −87 m in a fictional submerged tube.** At the 15‰ design limit, 8 km gives at most 120 m of descent. A seabed bore at these depths cannot fit the prescribed 16 km portal interval. Rock approaches, 100 m island seats and the standard subsea lining represent the transition. The visible sea uses a −5 m render shelf and a zero water plane. Pier foundations, ice loading and the undersea structural system are outside this model. The closure includes both sloping ends above the waterline.

The survey uses 10 m stations and the exact final pin. Terrain has 2,135 rows at 100 m with 22 lateral samples per side to 5.6 km. The six decks have 393 openings of at most 480 m so the streamer can build them locally. Tidal screens and standard rail bridge geometry use the existing track system. No polar GLB or texture was edited. The halt uses the district kit with 152 mapped buildings. The open line has no additional houses. The empty town module still loads the street and bridge tiles.

The first pack found water in both track envelopes. The approach now carries a +45 m deck above [pond 1582220546](https://www.openstreetmap.org/way/1582220546). The bake uses 33.1 m there, 45.1 m for the onward lake and zero on the three tidal polygons. The station grid uses relative terrain. Review lake depths and the 7.54 m minimum DSM-to-rail difference in the rock bores. This difference includes the tunnel envelope and does not establish rock cover. The deepest open cut is 20.72 m.

## Sources and CPU bake

- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Geofabrik [Québec](https://download.geofabrik.de/north-america/canada/quebec.html) 2026-12-26T21:21:21Z and [Qikiqtaaluk](https://download.geofabrik.de/north-america/canada/nunavut/qikiqtaaluk.html) 2026-12-31T21:24:20Z. The station-only extract uses Qikiqtaaluk. The leg combines both cuts, retaining one version per object.
- [GLO-30 DSM and WBM](https://registry.opendata.aws/copernicus-dem/), [Copernicus DEM attribution](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM). Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA, all rights reserved. [AWS Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) for the 121 × 121 station grid. The climate is a temporary Ungava proxy from #970.
- [NOAA NCEI ETOPO 2022](https://doi.org/10.25921/fd45-gt74) for the depth check. All track, structures and station design values are estimates.

Only Kimmirut was packed in memory. Pack gzip uses the repository's level 6 report. Line sizes sum the six unbundled lazy modules compressed individually at level 9.

| Payload | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Station scene | 142,740 | 95,030 |
| Road raster | 7,558 | 7,256 |
| Kit JSON | 23,516 | 8,360 |
| Terrain + track | 29,282 + 5,000 | included below |
| **Station pack** | **208,096** | **133,259** |
| Bends | 24,846 | 2,923 |
| Profile | 7,805 | 1,020 |
| Crossings | 25,025 | 3,838 |
| Scape | 376,073 | 11,691 |
| Roads + towns | 707 | 556 |
| **Line sources** | **434,456** | **20,028** |

### Reproduce only this segment

Use an empty scratch directory `D`, the two OSM extracts `Q` and `N`, and the linked ETOPO tile at `$D/etopo.tif`. Start with the checked-in frames and kit.

```sh
L=quaqtaq-portal-kimmirut
export CHILL_REFS_CACHE_DIR="$D" HUDSON_DEM="$D/cop"
mkdir -p "$HUDSON_DEM"
osmium extract -s smart -b -69.88,60.99,-69.25,61.17 "$Q" -o "$D/south.osm.pbf"
osmium extract -s smart -b -70.28,61.17,-68.92,63.06 "$N" -o "$D/north.osm.pbf"
osmium merge "$D/north.osm.pbf" "$D/south.osm.pbf" -o "$D/both.osm.pbf"
osmium time-filter "$D/both.osm.pbf" 2027-01-01T00:00:00Z -o "$D/combined.osm.pbf"
for cell in N61_00_W070 N62_00_W070 N61_00_W071 N62_00_W071
do
  name="Copernicus_DSM_COG_10_${cell}_00"
  url="https://copernicus-dem-30m.s3.amazonaws.com/${name}_DEM"
  curl -fsSL "$url/${name}_DEM.tif" -o "$HUDSON_DEM/${cell}_DEM.tif"
  curl -fsSL "$url/AUXFILES/${name}_WBM.tif" -o "$HUDSON_DEM/${cell}_WBM.tif"
done
uv run tools/station-refs/hudsonStrait.py "$D/etopo.tif" "$D/profile.json.gz"
node tools/station-refs/lib/railProfile.mjs "$L" "$D/profile.json.gz"
uv run tools/station-refs/rideways.py "$L" "$D/profile.json.gz"
node tools/station-refs/rebakeLeg.mjs "$L" --profile "$D/profile.json.gz" --extract "$D/combined.osm.pbf" --steps crossings,roads,towns
```

After frame changes run `npx tsx tools/station-refs/cli.mjs manifest`, then `npm run refs:stations --` with each of `osm --rederive`, `streets`, `corridor`, `kit` and the flags `--only kimmirut --keep-extracts`. Use the Qikiqtaaluk-only index for the station. Rebuild the track module from the checked-in line files and refresh just the three affected atlas rows with the world-map simplifier. From the repository root, measure the station without publishing packs.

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
    only: ['kimmirut'], bakeScene: opts => bakeStationGlb({ ...opts, mods: facts.mods })
  })
  console.log(sizeReport(index, files))
} finally { await facts.close() }
JS
```

## CPU results and sequential verifier handoff

- Typecheck and docs check passed. Single-worker Vitest across core (globalNetworkAndClimate, atlasBoarding, seamlessRide), track (hudsonStrait, measuredLines, septIles, realTrack), stations (stationRings, stationKitTerrain) and land (regionContract) passed 46 of 47 distinct tests. All five Hudson tests passed. The realTrack distance test produced the same 18 deviations on base `5dd02d02` and this draft, all outside the new stops.
- `node tools/station-refs/verifyPass1.mjs --leg quaqtaq-portal-kimmirut --strict --skip-suspects` **failed** on the two rock approaches. The urban cover guards are missing for 230–1,050 m and 207,530–211,850 m. Resolve the correct exposed-rock treatment before opening. Zero terrain voids and cliff spikes, maximum profile grade 13.8‰, six lazy imports. Neither stop has a hero. The west kit belongs to #970.
- `npm run scene -- where` and `runLeg.mjs` cannot select the closed segment. No added, gone, worsened or fresh counts are available. No visual, scorecard, performance or release clearance is claimed.

1. Integrate #970 first. Deduplicate the west stop and preserve its incoming shape. Recheck the temporary +20.2 m lift once the arrival controls the datum. Replace the temporary Sept-Îles → Quaqtaq and Kimmirut → Nuuk atlas links in order. Rebuild both affected station packs and confirm both directions, saved rides, platform sides and the +32/+35 m frames.
2. On the integrated verifier network resolve the two guards and run full strict Pass-1 and `node tools/station-refs/runLeg.mjs quaqtaq-portal-kimmirut --base origin/main`. Review every P0, P1 and worsened row. Check all eleven 20 × 5 km windows, especially the island seats, deck joins, bore roof, lake approaches and sea-plane seams.
3. Inspect overhead and close ground views, three lighting conditions and moving INTERIOR/WINDOW views in both directions. Check continuous travel, portal lighting and audio transitions, console errors, 45 FPS pacing, the landscape scorecard and release gates sequentially. Keep both stops closed pending acceptance.
