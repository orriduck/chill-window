# Pangnirtung → Qikiqtarjuaq · Polar Wave 2, segment 7 of 7

[Item 206 / #611](https://github.com/orriduck/chill-window/issues/611) proposes a fictional railway through Auyuittuq National Park. This CPU draft leaves both stops closed. The open Canadian service still turns at Menihek. The links from there to Pangnirtung and from Qikiqtarjuaq to Nuuk are provisional. Through travel to Greenland depends on integration of the adjoining drafts.

## Locked frames

WGS84 latitude and longitude, rail head in metres above project sea zero, clockwise true bearings. Both use the left platform facing forward and `America/Iqaluit`.

| Stop | Latitude, longitude | Rail | Forward / return | Interface |
| --- | --- | ---: | --- | --- |
| Pangnirtung | 66.1573000, −65.6635000 | +25.00 | 055.0° / 235.0° | [#974](https://github.com/orriduck/chill-window/pull/974) at `ac5a5b5f` |
| Qikiqtarjuaq | 67.5651800, −64.0173261 | +12.00 | 000.0° / 180.0° | [#969](https://github.com/orriduck/chill-window/pull/969) at `7bdd9562` |

Both frame objects match the adjoining surveys. The Pangnirtung arrival from #974 is unchanged. This leg supplies its departure and the Qikiqtarjuaq arrival. The latter's straight outbound placeholder yields to #969. The [design controls](../../../tools/station-refs/lines/pangnirtung-qikiqtarjuaq.json) give **197,135.681 m** in UTM 20N, **197.136 km** rounded chainage, **197.198 km** summing WGS84 geodesics and **197.193 km** on this branch's ride grid. The first and last unrounded chords measure 55.00003° and 359.99999°. The integrated network can change the grid rounding.

## Route and grades

| Design km | Terrain, alignment and checks |
| --- | --- |
| 0–28 | The shelf at Pangnirtung gives way to the glacial fjord. At km 5 and 10 the track is at 66.191191, −65.593361 and 66.230205, −65.539028. Inspect the access road at 286 m and the two underpass records at 1,221 and 1,245 m sharing the first deck. |
| 28–57.9 | Weasel River floodplain, then the climb beside the granite walls of Akshayuk Pass. The low ground opens toward Thor Peak. Check the long elevated stretches against rock outcrops. |
| 57.9–71.9 | At km 62 (66.640012, −65.164913) the railway reaches +391 m, 16 m over the estimated Summit Lake surface. The mapped lake surrounds a rocky projection. The pass bore leaves the lake at 65.650 km. |
| 71.9–116 | Descent through the Owl River valley. Retain exposed dark scree, low tundra scrub and snowfields on the high slopes. Inspect drainage and river widths under the floodplain decks. |
| 116–160 | North Pangnirtung Fiord, tidal water at project zero. The line crosses the inlet near km 141 (67.162809, −64.282159) then takes a headland bore. |
| 160–197.136 | Island channels, granite ridges and the Broughton Island approach facing Davis Strait. At 10 and 5 km before the stop the track passes 67.497361, −64.106250 and 67.541278, −64.096125. The western approach swings north on a nominal 195 m curve. |

The design uses rock bores and elevated box girders across meltwater channels and frozen ground. [Steensby](https://steensbyrailway.baffinland.com/_resources/pdf/Application_for_a_Railway_Line_ENG.pdf#page=102) informed the concern for active-layer thaw and drainage. Rail heights, structural lengths, widths and foundation choices here are estimates for the simulation. Ice loading, tidal range, foundation stability, navigation and legal or environmental feasibility have no engineering sign-off.

### Structural intervals

Kilometres along the design from Pangnirtung. A bridge interval can contain multiple openings. Water decks stream in sections of at most 480 m. The first deck uses the mapped road openings.

| Design km by entrance | Tunnels | Bridges and elevated decks |
| --- | --- | --- |
| 0–20 | 1.580–1.980, 4.910–8.610, 12.440–15.320, 15.990–18.020 | 1.060–1.420, 2.530–3.710, 8.850–11.760, 12.020–12.200, 18.160–19.990 |
| 20–40 | 20.680–22.570, 25.190–25.670, 37.580–42.750 | 23.020–23.930, 25.810–26.110, 27.210–28.520, 28.660–34.470, 34.880–36.240, 36.350–37.410 |
| 40–60 | 44.480–47.820, 55.010–56.120, 57.720–57.860, 58.930–59.930 | 42.860–44.410, 47.940–54.970, 56.230–56.540, 56.660–57.640, 57.920–58.870, 59.980–65.600 |
| 60–80 | 65.650–71.520 | 71.940–83.020 |
| 80–100 | — | 84.970–102.470 |
| 100–120 | 103.150–107.440, 110.670–115.950 | 102.870–103.070, 108.360–110.250, 116.280–121.580 |
| 120–140 | 121.730–122.080, 122.100–133.380 | 133.590–145.060 |
| 140–160 | 145.970–146.690, 152.560–160.110 | 145.370–145.730, 146.710–152.470 |
| 160–180 | 164.030–165.380, 168.170–182.830 | 160.130–163.990, 165.610–168.160 |
| 180–197.136 | 188.940–191.280 | 182.910–188.770, 191.390–196.550 |
| Total | 21 bores · 75.830 km | 29 decks · 104.640 km |

## Data and checks · 2027-01-01

- [Parks Canada](https://parks.canada.ca/pn-np/nu/auyuittuq/info/plan/gestion-management-2010) places Summit Lake between the Weasel and Owl systems. The [granite walls and glacial valleys](https://parks.canada.ca/pn-np/nu/auyuittuq/nature), [tree-free terrain](https://parks.canada.ca/pn-np/nu/auyuittuq/securite-safety/navigation) and [climate](https://www.parks.canada.ca/pn-np/nu/auyuittuq/nature/environnement-environment/climat-climate) guide the art. January −26 °C and July +6 °C at +25 m are coastal design estimates. Snow follows the existing weather, altitude and season model. The zero-density treatment shared with #974 suppresses trees, station lawns, grass blades and meadow tufts. Dark granite and low heath remain exposed where snow recedes.
- Inspected Esri World Imagery at [Pangnirtung](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/13/2068/2601), [the pass](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/9/127/163), [the north fjord](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/10/251/328) and [Qikiqtarjuaq](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/13/1986/2639). Reference only.
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, [Geofabrik Qikiqtaaluk](https://download.geofabrik.de/north-america/canada/nunavut/qikiqtaaluk.html). The first 10 km clear the nearest mapped building by 523 m and runway centreline by 2,202 m. The last 10 km clear [building 512948362](https://www.openstreetmap.org/way/512948362) by 11.1 m and [runway 325456699](https://www.openstreetmap.org/way/325456699) by 1,167 m. These are plan distances from the proposed centreline. Recheck the second track, overhangs and the street near the curve when #969's kit loads.
- [Copernicus GLO-30](https://registry.opendata.aws/copernicus-dem/) DSM and WBM sampled at 10 m along the design. All 4,039 wet samples fall on decks. The water mask omits [Summit Lake](https://www.openstreetmap.org/relation/20162102), so the lake uses its OSM polygon and a +375 m plane. The marine and lake rendering shelves are 5 and 4 m deep. Weasel and Owl stream widths of 42 and 55 m are estimates. The minimum sampled surface above rail in a bore is 10.10 m. Ice, loose rock and snow can all contribute to that height.
- The terrain grid has 3,943 rows at 50 m spacing and 116 offsets per side to 5.6 km. The largest along-line jump lies 2.5 km left near km 50.4. GLO-30 falls from 1,607 to 1,195 m there. [AWS Terrarium](https://registry.opendata.aws/terrain-tiles/) z14 gives 1,415 to 1,356 m at the same points. At km 62.35, 4.25–4.30 km left, the two datasets give 1,769 to 1,333 m and 1,740 to 1,544 m respectively. Retain the measured relief for review. See [attribution](../../../REFERENCES.md#pangnirtungqikiqtarjuaq-via-akshayuk-pass-2027-01-01).

## Reproduce the CPU bake

Set `D` to scratch space, `N` to the Qikiqtaaluk PBF and place the Copernicus COG DEM and AUXFILES WBM tiles N66–N67 × W066–W064 under `$D/cop`. Start with the committed station frames and Pangnirtung source records.

```sh
export BAFFIN_DEM="$D/cop"
L=pangnirtung-qikiqtarjuaq
osmium extract -b -65.9,66.05,-63.65,67.72 "$N" -o "$D/area.osm.pbf"
osmium export -a type,id -f geojsonseq "$D/area.osm.pbf" > "$D/features"
uv run tools/station-refs/auyuittuq.py "$D/profile.json.gz" "$D/features"
node tools/station-refs/lib/railProfile.mjs "$L" "$D/profile.json.gz"
uv run tools/station-refs/rideways.py "$L" "$D/profile.json.gz"
npm run refs:stations -- corridor --only pangnirtung --keep-extracts
npm run refs:stations -- kit --only pangnirtung --keep-extracts
CHILL_REFS_CACHE_DIR="$D" node tools/station-refs/rebakeLeg.mjs "$L" --profile "$D/profile.json.gz" --extract "$D/area.osm.pbf" --steps crossings,roads,towns --keep
# These OSM centre lines include waterway=stream.
uv run --with numpy --with pyproj --with pillow python tools/station-refs/legtowns.py "$L" "$D/profile.json.gz" "$D/legs/$L/buildings.geojsonl" "$D/legs/$L/water.geojsonl"
node tools/station-refs/lib/lines.mjs
```

Regenerate track deltas with `writeRealTrackModule` over the station line files. Regenerate the manifest with `npx tsx tools/station-refs/cli.mjs manifest`. Use the simplification and encoding from `tools/world-map/build.mjs` for the ride and two provisional curves. The in-memory station bake used `loadNetworkFacts` with bake modules, `buildPacks` with `only: ['pangnirtung']`, `bakeStationGlb` and `sizeReport`. Qikiqtarjuaq's station pack belongs to #969. No global pack index was written.

| CPU output | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Pangnirtung station pack | 199,576 | 120,873 |
| Scene within that pack | 135,520 | 76,791 |
| Seven lazy line modules compressed separately | 3,729,371 | 1,293,591 |
| Terrain and cover within those modules | 3,660,004 | 1,272,735 |

## Remaining checks for the sequential verifier

1. Combine #974's inbound kit and this departure at Pangnirtung. Keep #969's Qikiqtarjuaq customs kit and outbound design with this arrival. Deduplicate both station rows, the treeless climate implementation and the opt-in deck splitter. Preserve the two locked heights and check the +13.2 m departure lift against the integrated datum. Rebuild the two shared packs, line, route and label indexes. Inspect the two approach street crossings near km 196.56–196.60.
2. Typecheck and docs passed on the draft based on `11afea78`. Single-worker Vitest ran 55 tests across core, land, track and UI. All five new tests and all 11 targeted core tests passed. The three failures in `realTrack` and `measuredStops` reproduced on clean main with all 23 assertion messages identical, including the Oreway grade. The runtime sweep measured 16.9‰ peak grade and a maximum island approach curvature change of 0.000060975 per square metre.
3. `node tools/station-refs/verifyPass1.mjs --leg pangnirtung-qikiqtarjuaq --strict --skip-suspects` reported WARN with zero failures, zero terrain voids and five warnings. The two station heroes and the eastern kit are absent, 1,152 height jumps exceed 120 m (largest 412.5 m), and the suspect scan was excluded. Inspect rock faces and the short gap between bores at 122.08–122.10 km. Check the 2.4° difference between the simplified map chord and the west platform tangent.
4. `npm run scene -- where pangnirtung-qikiqtarjuaq --at 62` and `node tools/station-refs/runLeg.mjs pangnirtung-qikiqtarjuaq --base origin/main` reject the closed line. Main lacks this segment. P0/P1, added, gone, worsened and fresh counts are unavailable. Run the full comparison on the integrated verifier network and resolve all current P0/P1, unresolved reviews and worsened rows before opening.
5. Inspect ten successive 20 km × 5 km strips, shortening the last to 17.136 km. Check overhead and close views, all four quadrants, 13:00, 18:36 and 21:18 lighting and moving INTERIOR and WINDOW in both directions. Verify summer snowfields, treeless ground, piers, water continuity and tunnel cover. Repeat saved journeys and seamless stops on the integrated network. WebGPU, landscape score, browser errors, steady 45 FPS and release checks remain pending.
