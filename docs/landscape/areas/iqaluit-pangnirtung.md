# Iqaluit → Pangnirtung · Polar Wave 2, segment 6

[Item 206 / #611](https://github.com/orriduck/chill-window/issues/611) proposes a fictional railway across Baffin Island. This CPU draft keeps both stops closed and the existing turnaround at Oreway. **Strict checks fail.** Visual, performance and release checks remain pending.

## Shared frames

Coordinates are WGS84 latitude and longitude. The rail datum is metres above project sea zero. Bearings are clockwise from true north, sides face northbound and both stations use `America/Iqaluit` (UTC−5 standard time).

| Station | Coordinates | Rail | Forward / reverse | Platform |
| --- | --- | ---: | --- | --- |
| Iqaluit · ᐃᖃᓗᐃᑦ | 63.7645000, −68.6010000 | +34 m | 025.0° / 205.0° | Right |
| **Pangnirtung · ᐸᖕᓂᖅᑑᖅ** | **66.1573000, −65.6635000** | **+25 m** | **055.0° / 235.0°** | **Left** |

The west frame and inbound samples come from [#972 at 003ea7f5](https://github.com/orriduck/chill-window/pull/972). This leg supplies the departure at Iqaluit and the arrival at Pangnirtung. Segment 7 must preserve that arrival, replace the provisional outbound tangent and resurvey the station corridor. The placeholder is excluded from OSM corridor extraction.

## Siting the halt

The approximate issue pin at 66.15, −65.70 has only 4.7 m of DSM elevation and lies 68 m from the mapped shore. The selected shelf is 1,837 m northeast. A WGS84 geodesic sampled every 20 m along ±200 m returned 21 dry GLO-30 water-mask samples with surface heights 23.54–28.44 m, including 28.44 m at the pin. The design allows a shallow cut. The kit water test covers the two tracks and platform at 10 m intervals, with fjord water 250 m left. The aerial detail shows bare ground near an access road. The approach turns inland to avoid houses and the runway.

The [Geofabrik extract](https://download.geofabrik.de/north-america/canada/nunavut/qikiqtaaluk.html) timestamp was 2026-12-31T21:24:20Z. The survey used `osmium extract -b -65.92,66.06,-65.48,66.23` and `osmium export -a type,id -f geojsonseq`. Distances below are minimum planar distances in UTM 19N, rounded to metres. The counts include mapped features of all sizes in that box.

| OSM layer | Features | Pin | ±200 m tangent |
| --- | ---: | ---: | ---: |
| [Pangnirtung Fjord shoreline](https://www.openstreetmap.org/way/1473394668) | 30 | 175 | 157 |
| [Water, wetland or waterway](https://www.openstreetmap.org/way/422186200) | 589 | 344 | 148 |
| [Runway 06/24 centreline](https://www.openstreetmap.org/way/326372935) | 1 | 2,203 | 2,003 |
| [Other aeroway](https://www.openstreetmap.org/way/422205377) | 5 | 2,155 | 1,956 |
| [Highway](https://www.openstreetmap.org/way/422209600) | 135 | 62 | 58 |
| [Building](https://www.openstreetmap.org/way/516420253) | 892 | 523 | 327 |
| [Residential area](https://www.openstreetmap.org/way/516426726) | 4 | 946 | 747 |

The last 9 km clear buildings by 51 m and the runway centreline by 1,067 m. [Road 422209573](https://www.openstreetmap.org/way/422209573) passes over the planned bore about 930 m before the halt. Verify roof clearance, meltwater drainage at 562 and 351 m before the stop, and access beyond the platform. The onward tangent meets a road beyond the platform. The Canadian tide gauge uses chart datum. These checks establish a dry map location only. Flood design, aviation limits and railway engineering still require dedicated surveys.

## Proposed line and water

[Alignment and grade controls](../../../tools/station-refs/lines/iqaluit-pangnirtung.json) yield **345,439.529 m** projected length, **345.440 km** design length and **345.447 km** on the ride grid. First and last chords measure 024.99999° and 054.99987°. The 10 m runtime sweep reached +607 m with peak absolute grade 17.2‰. The first 450 m are level, followed by 9.8‰ to 2.2 km to allow for platform easing.

| Design km from Iqaluit | Geography and priority checks |
| --- | --- |
| 0–19.490 | The +14 m inland channel crosses the 0.530–1.800 km deck. Check the transition to the 1.980–19.490 km bore. At 5 and 10 km the route reaches 63.807702, −68.576263 and 63.852219, −68.577001. |
| 19.490–190 | Hall Peninsula plateau. Preserve open granite, scree and wind-exposed snowfields. Check pass portals against the ridges. |
| 190–218 | Drainage on separate +3 m and +25 m planes at 190.6 and 215.3 km. Inspect the elevated spans and side valleys. |
| 218–335.820 | Island channels and Cumberland Sound share project sea zero. The longest deck spans 274.540–332.280 km, with continuous marine cells for about 55.6 km. **This is a fictional crossing.** Bathymetry, navigation, ice loading and foundations remain unresolved. |
| 335.820–345.440 | Cumberland Peninsula granite ridge, bore from 335.890 to 344.760 km, then the fjord shelf toward Auyuittuq. At 10 and 5 km before arrival the line passes 66.105532, −65.832063 and 66.123716, −65.730991. |

The design uses 67 elevated spans totalling 147.810 km and 55 bores totalling 117.190 km. Steensby provides a permafrost and drainage precedent. Screened box girders use 343 sections of at most 480 m so each opening can stream locally. One deck may span multiple channels. The minimum sampled DSM height above the design rail in a bore is 8.00 m. This does not establish crown cover. The 5 m marine shelf and 4 m inland shelves are rendering depths.

The GLO-30 grid uses 3,455 rows every 100 m with 75 offsets per side to 5.6 km. Distant rays follow the broader valley axis to prevent a tight bend swinging a mountain through the view. The terrain shader puts granite and low heath under seasonal snow. Zero tree density suppresses field rows, street infill, grass blades, meadow tufts and station lawns. An in-memory CPU instance check found 111 heather shrubs and no trees or grass at km 64. At 150 m before the halt both vegetation systems were empty. A visual check of summer colour and snow coverage remains necessary.

## Reproduce the CPU bake

Use the checked-in station frames. Set `D` to a scratch directory and `N` to the Qikiqtaaluk PBF. Under `$D/cop`, place the GLO-30 DEM and matching AUXFILES WBM GeoTIFFs for N63 W069–W068 and N64 through N66 W069–W066. Include adjacent tiles if expanding the corridor. The sampler rejects missing cells.

```sh
export BAFFIN_DEM="$D/cop"
L=iqaluit-pangnirtung
uv run tools/station-refs/cumberland.py "$D/profile.json.gz"
node tools/station-refs/lib/railProfile.mjs "$L" "$D/profile.json.gz"
uv run tools/station-refs/rideways.py "$L" "$D/profile.json.gz"
CHILL_REFS_CACHE_DIR="$D" node tools/station-refs/rebakeLeg.mjs "$L" --profile "$D/profile.json.gz" --extract "$N" --steps crossings,roads,towns
node tools/station-refs/lib/lines.mjs
```

Refresh the manifest with `npx tsx tools/station-refs/cli.mjs manifest`. For station data use `npm run refs:stations -- <step> --only pangnirtung --keep-extracts` with osm and streets before the alignment, then corridor and kit. Rebuild the real track index with `writeRealTrackModule` from the station line files. Use the route simplification and encoding in `tools/world-map/build.mjs` for the ride and the two adjacent provisional links. The kit contains 71 road records and 194 ring B buildings. The open-line extraction adds 118 houses.

The CPU pack used `loadNetworkFacts` with bake modules, `buildPacks` with `only: ['pangnirtung']` and `bakeStationGlb`, then `sizeReport` in memory. No other pack was baked.

| Output | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Pangnirtung pack | 186,950 | 108,142 |
| Scene within pack | 134,844 | 76,595 |
| Six lazy line modules compressed separately | 2,158,524 | 541,075 |
| Terrain and cover within those modules | 2,073,657 | 522,992 |

## CPU verification

Typecheck and docs checks passed. The 12 targeted Vitest files ran with `--maxWorkers=1` across core, track, land and stations. All five Cumberland Sound checks passed. Of 56 tests, 53 passed, including the four seamless ride tests on the unchanged open network. The remaining three failures in `realTrack` and `grassPopInContinuity` reproduced with identical assertions on clean main at `3917628a`. The shared Iqaluit frame and inbound samples match #972 exactly.

## Sequential verifier handoff

1. Integrate #972 first. Replace the temporary Oreway link with its predecessors, keep the west departure here and recheck the +22.2 m start lift against the integrated datum. Rebuild the Iqaluit kit and both shared indexes. Segment 7 replaces the temporary link beyond Pangnirtung.
2. **Strict CPU blockers.** `node tools/station-refs/verifyPass1.mjs --leg iqaluit-pangnirtung --strict --skip-suspects` flags the two approach bores at 1.980–19.490 and 335.890–344.760 km for missing urban cover guards. Review actual rock and road cover before assigning a roof. It also flags 4,071 cells below −150 m relative to rail, with zero cliff spikes. At km 15.9, 2.7 km left, the DSM is +77.59 m against +286.05 m design rail. Cross-check these valleys with an independent DEM. Both hero assets and the Iqaluit kit are absent on this branch. The bearing check reports 1.2° difference at Pangnirtung.
3. **Comparison unavailable.** `npm run scene -- where iqaluit-pangnirtung --at 0` and the suspect scan in `node tools/station-refs/runLeg.mjs iqaluit-pangnirtung --base origin/main` require an open leg. Main has no segment 6 baseline. Run the comparison on the integrated verifier network. Resolve all P0/P1, unresolved review rows and any worsened rows.
4. Review 18 strips of 20 km × 5 km in sequence, shortening the last one. Compare with aerial references, then check all four quadrants, overhead and close views, 13:00, 18:36 and 21:18 lighting, and moving INTERIOR and WINDOW in both directions. Verify saved journeys, seamless stops, the landscape scorecard, stable 45 FPS, browser errors and release gates before opening.

## Sources checked 2027-01-01

- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. [Esri World Imagery overview](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/13/2068/2601) and [detail](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/16/16545/20814) were inspected for siting only. [Canadian Hydrographic Service station 04029](https://www.tides.gc.ca/en/stations/04029) gives tidal context.
- [Parks Canada on Auyuittuq habitats](https://parks.canada.ca/pn-np/nu/auyuittuq/nature/environnement-environment/habitats) and [granite and glacial terrain](https://parks.canada.ca/pn-np/nu/auyuittuq/nature). Climate inputs use #972's Iqaluit coastal proxy. [Steensby Railway application](https://steensbyrailway.baffinland.com/_resources/pdf/Application_for_a_Railway_Line_ENG.pdf#page=102) describes permafrost embankments.
- [AWS Terrain Tiles attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) for station relief. [GLO-30 DSM and WBM](https://registry.opendata.aws/copernicus-dem/) for the corridor. [Copernicus DEM attribution](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM). Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA, all rights reserved.
