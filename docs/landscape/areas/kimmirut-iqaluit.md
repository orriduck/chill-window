# Kimmirut → Iqaluit · Polar Wave 2, segment 5

[Item 206 / #611](https://github.com/orriduck/chill-window/issues/611) proposes a fictional permafrost railway across the Meta Incognita Peninsula. Both stops are closed. This CPU draft adds no boarding option and leaves Oreway as the northern turnaround. **Strict checks fail.** Visual and performance review are pending.

## Shared station frames

Coordinates are WGS84 latitude and longitude. Rail heights are design metres above project sea zero. Bearings use true north. Platform sides face northbound. Both stops use `America/Iqaluit` (UTC−5 in standard time).

| Stop | WGS84 | Rail | Forward / reverse | Platform | Continuation |
| --- | --- | ---: | --- | --- | --- |
| Kimmirut | 62.8495000, −69.8550000 | +35 m | 020.0° / 200.0° | Left | [#971](https://github.com/orriduck/chill-window/pull/971) owns the inbound line and station kit |
| Iqaluit · ᐃᖃᓗᐃᑦ | 63.7645000, −68.6010000 | +34 m | 025.0° / 205.0° | Right | Preserve this pin and inbound line for Pangnirtung |

The Iqaluit hub sits on a dry shelf about 4.3 km northwest of the approximate issue pin. It avoids the airport, tidal shore and urban buildings at the cost of a separate access link to town. That link remains undesigned. A 20 m sample interval along the ±200 m station tangent gave 21 dry GLO-30 water mask cells, surface elevations 29.78–35.78 m and 33.70 m at the pin. The station kit also clears the two tracks and platform in the water test. Esri imagery shows tundra and small ponds on this side of the airport.

### Iqaluit map checks

Distances in metres are shortest planar separations in UTM 19N (EPSG:32619) to mapped features. The OSM extract covered 68.75°W–68.28°W and 63.65°N–63.87°N. Shoreline distance alone cannot certify high-water or aviation clearances.

| Nearest mapped feature at station | Pin | ±200 m tangent |
| --- | ---: | ---: |
| [Frobisher Bay shore](https://www.openstreetmap.org/way/1562025651) | 1,378 | 1,191 |
| [Water / wetland](https://www.openstreetmap.org/way/1562446810) | 205 | 87 |
| [Runway 16/34](https://www.openstreetmap.org/way/122080799) | 1,299 | 1,220 |
| [Iqaluit Airport perimeter](https://www.openstreetmap.org/way/650829816) | 1,081 | 985 |
| [Highway feature](https://www.openstreetmap.org/way/522612724) | 813 | 810 |
| [Building](https://www.openstreetmap.org/way/554352384) | 1,596 | 1,595 |
| [Residential area](https://www.openstreetmap.org/way/514546684) | 3,409 | 3,331 |
| [Sylvia Grinnell Territorial Park](https://www.openstreetmap.org/way/662169371) | 779 | 776 |

The closest ways change along the tangent for [shore](https://www.openstreetmap.org/way/1562025650) and [water](https://www.openstreetmap.org/way/1562446510). The straight 10 km departure is a provisional frame excluded from corridor extraction. It intersects water and [way 331224560](https://www.openstreetmap.org/way/331224560). Segment 6 must survey the actual departure and rebuild the station surroundings.

## Alignment and terrain

[Design controls](../../../tools/station-refs/lines/kimmirut-iqaluit.json) give **139,109.858 m** in UTM 19N, rounded to **139.110 km** for the line and **139.069 km** on the game grid. The first and last 10 m chords measure 020.00003° and 024.99997°. The 10 m runtime check reached +605.53 m and 17.42‰ maximum absolute grade. Chainages below use design metres from Kimmirut.

| Chainage | Treatment and inspection priority |
| --- | --- |
| 0–3,760 | Check drainage at [stream 1582219250](https://www.openstreetmap.org/way/1582219250) near 65 and 96 m, the 380–1,460 m rock bore and the 1,930–3,760 m deck over [the lake](https://www.openstreetmap.org/relation/22175653). |
| 25,100–30,800 | Keep [lake 21432477](https://www.openstreetmap.org/relation/21432477) at +308.6 m and [lake 21432476](https://www.openstreetmap.org/relation/21432476) at +309.3 m. Check the bank between them. |
| 30,800–115,000 | Treeless uplands, rock bores and braided drainages. Review Soper at 73,053 m and Armshow crossings near 84,742 and 98,366 m. |
| 115,000–138,280 | Check Jordan near 118,310 m and the Frobisher Bay deck at 132,630–138,280 m. Check pier spacing and the water seam at the station kit. |
| 138,280–139,110 | Decks at 138,420–138,560 and 138,720–138,820 m cross separate approach ponds. The kit uses estimated +26.9 and +26.5 m pond planes above the 0 m tide plane. |

The concept carries 80 elevated spans (63,650 m) and 18 bores (32,030 m). To limit cuts into ice-rich ground and leave drainage open, it uses screened box girders with up to 32 m pier spacing. The 184 openings divide long decks into sections up to 480 m. One continuous deck can cross several channels. Suppressing a synthetic stream for each section avoids repeating transverse sheets across the bay. Small inland channels still need an independent hydrography pass. Minimum sampled surface above rail in bores is 8.07 m. Geology, crown cover, foundations and thaw stability remain unverified.

The terrain grid has 1,392 rows at 100 m and 57 offsets on each side out to 5.6 km. Only outer samples beyond 2.5 km receive longitudinal smoothing. The sea mask gets a 5 m submerged shelf, the two inland lake masks get 4 m shelves. These are rendering depths. The Iqaluit kit includes 12 road records and two buildings. The open-line extraction found no additional eligible roads or houses.

## Reproduce the CPU inputs

Set `D` to a scratch directory and `N` to the Qikiqtaaluk PBF. Put the paired GLO-30 DEM and WBM GeoTIFFs in `$D/cop` with suffixes `_DEM.tif` and `_WBM.tif`. The working set used latitude tiles N62 and N63, longitude tiles W069 through W071. Run from the project root with the checked-in station frames.

```sh
export BAFFIN_DEM="$D/cop" CHILL_REFS_CACHE_DIR="$D"
L=kimmirut-iqaluit
osmium getid "$N" -r r21432477 r21432476 -o "$D/lakes.osm.pbf"
osmium export "$D/lakes.osm.pbf" --geometry-types=polygon -a type,id -f geojsonseq -o "$D/lakes.geojsonl"
uv run tools/station-refs/baffinIsland.py "$D/profile.json.gz" "$D/lakes.geojsonl"
node tools/station-refs/lib/railProfile.mjs "$L" "$D/profile.json.gz"
uv run tools/station-refs/rideways.py "$L" "$D/profile.json.gz"
node tools/station-refs/rebakeLeg.mjs "$L" --profile "$D/profile.json.gz" --extract "$N" --steps crossings,roads,towns
```

Use the station reference CLI with `--only iqaluit` for OSM, streets, corridor and kit. For the station pack use `loadNetworkFacts` with bake modules, `buildPacks` with `only: ['iqaluit']` and `bakeStationGlb`, then `sizeReport`. The pack was measured in memory. No global bake or published pack was produced.

| CPU output | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Iqaluit pack | 263,488 | 175,225 |
| Scene within pack | 208,948 | 144,216 |
| Six lazy line source modules, compressed separately | 677,305 | 230,888 |
| Terrain and cover module within those six | 635,311 | 218,750 |

## Verification and sequential handoff

Typecheck and docs check passed. Vitest with one worker passed 40 tests across eight files in core, track, stations and land. This includes both closed platforms, pin and datum, deck openings, inland water, the summit and grade, atlas, measured-line indexing and the region contract.

1. **Integrate #971 first.** The Kimmirut frame and inbound samples match `0b97f509`. Preserve this departure and #971's arrival. Reconcile the shared bake helpers, replace the temporary Oreway link and recheck the +23.2 m start lift against the integrated datum. Rebuild Kimmirut's kit and both station indexes. Keep Iqaluit's arrival when replacing the placeholder toward Nuuk with the Pangnirtung departure.
2. **Resolve two strict failures.** `verifyPass1.mjs --leg kimmirut-iqaluit --strict --skip-suspects` flags the missing approach cover guard over 380–1,460 m and 6,351 cells below −150 m relative to rail, with zero cliff spikes. The sampler rejects missing DSM cells. At 27.4 km, 5.5 km right, the measured ground is +25.70 m against +357.53 m rail. Validate the remaining valleys independently before changing geometry or thresholds. The Kimmirut kit bearing and both hero assets are absent here. Iqaluit's bearing check reports 0.6° difference.
3. **Run the full comparison on an integrated verifier network.** `node tools/station-refs/runLeg.mjs kimmirut-iqaluit --base origin/main` stops in the suspect scan because no open leg starts at Kimmirut. No added/gone/worsened counts are available. Review all current P0/P1 and any worsened rows before acceptance.
4. **Review the seven 20 km × 5 km strips in sequence.** Check overhead and close ground views, all four quadrants at 13:00, 18:36 and 21:18, moving INTERIOR and WINDOW both ways, station continuity and saved journeys. Inspect water, portals, deck joins, access and terrain against independent references. The landscape scorecard, stable 45 FPS, errors and release gates remain for the sequential verifier.

## Sources checked 2027-01-01

- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, [Geofabrik Qikiqtaaluk](https://download.geofabrik.de/north-america/canada/nunavut/qikiqtaaluk.html), data timestamp 2026-12-31T21:24:20Z. [Esri World Imagery overview](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/13/2196/2534) and [station detail](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/16/17575/20279) informed the dry shelf choice.
- [Steensby Railway application](https://steensbyrailway.baffinland.com/_resources/pdf/Application_for_a_Railway_Line_ENG.pdf#page=102), including [permafrost design context](https://steensbyrailway.baffinland.com/_resources/pdf/Application_for_a_Railway_Line_ENG.pdf#page=118). The concept borrows active-layer and drainage principles. No engineering certification is implied.
- [Canadian Hydrographic Service, Iqaluit 04140](https://www.tides.gc.ca/en/stations/04140) provides tidal context with a separate chart datum. [ECCC Iqaluit 1991–2020 normals](https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=2402590&dispBack=0&lstProvince=&searchType=stnProv&txtCentralLatMin=0&txtCentralLatSec=0&txtCentralLongMin=0&txtCentralLongSec=0) supply the coastal climate proxy.
- [AWS Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) for station relief. [GLO-30 DSM and WBM](https://registry.opendata.aws/copernicus-dem/) for the corridor. [Copernicus DEM attribution](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM). Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA, all rights reserved.
