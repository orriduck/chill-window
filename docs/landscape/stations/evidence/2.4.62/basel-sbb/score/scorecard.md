# Landscape scorecard: Basel SBB (`basel-sbb`), v2.4.62

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 7 levels; merge blocked by: nothing.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | – | colour palette distance to matched photos 0.69 (≤ 0.30 to pass) |
| Detail by view distance | **3** | 0 | – | – | edge density 0.68 × the matched photos |
| Richness | **2** | 1 | – | – | colour variety 0.46 × the matched photos (palette bins) |
| Material and light | **–** | 3 | – | – | – |
| Roads against the OSM network | **1** | 2 | 1 | – | road widths within 500 m 74.99 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median; junctions not one surface within 500 m: 48.11 % of 106 simple junctions (notched corners, missing junction fill 44.34 %; markings running through 12.26 %) |
| Completeness and correctness (blocks merge) | **3** | 0 | 3 | – | horizon band over the 360° sweep: open sky where OSM has hills or a skyline in 1.667 % of bearings (24–26°, 68–70°, 172–174°) |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **fidelity** (caps at 2, −1; far-terrain + near-ground + track + trees + buildings + roads + water + station: route 44 %, seat 46 %, rank 0.439): colour palette distance to matched photos 0.69 (≤ 0.30 to pass)
2. **richness** (caps at 2, −1; far-terrain + near-ground + track + trees + buildings + roads + water + station: route 44 %, seat 46 %, rank 0.439): colour variety 0.46 × the matched photos (palette bins)
3. **roads** (caps at 1, −2; roads: route 0 %, seat 0 %, rank 0): road widths within 500 m 74.99 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median

Other causes: roads ≤ 1: junctions not one surface within 500 m: 48.11 % of 106 simple junctions (notched corners, missing junction fill 44.34 %; markings running through 12.26 %); roads ≤ 2: painted crossings within 500 m: 67 % present of 95 in OSM; roads ≤ 2: road centrelines within 500 m sit 4.27 m (p90) off OSM (limit 4 m); roads ≤ 2: patchy road pieces within 2000 m: 55 gaps where OSM is continuous (2 on bridges; 0.33 per km, 110 dangling ends); roads ≤ 2: 1434 of 1704 OSM junctions within 2000 m have a scene junction within 12 m (84 %)

## Horizon sweep (completeness)

Level camera 25 m above the stop, 12 headings, compared with the card's OSM skyline (`rings.skyline`, 2° bins). Band present in 100 % of bearings; open sky where OSM has hills or a skyline 1.667 %; band standing ≥ 1.5° above the OSM skyline 1.111 %; band hanging ≥ 1° above the ground line 0 %; holes 0 %; band profile RMS 0.6° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.

![horizon sweep 1](./horizon-sweep-1.webp)
![horizon band 1](./horizon-band-1.webp)
![horizon sweep 2](./horizon-sweep-2.webp)
![horizon band 2](./horizon-band-2.webp)

Largest runs: overshoot 42–46° (4.579°); gap 24–26° (2.22°); gap 68–70° (3.36°); gap 172–174° (3.32°)

## Roads (OSM street channel against top-down renders)

Top-down street-only renders (`stationRoads` isolation) against the OSM street graph drawn at its tagged or class width in the same screen; rules in `scripts/lib/landscapeScore.mjs` (`scoreRoads`).

| Zone | IoU | Recall / precision | Centreline error median / p90 | Junctions matched (OSM, scene) | Gaps (on bridges) per km | Parts scene / OSM |
| --- | --- | --- | --- | --- | --- | --- |
| inner (500 m) | 0.69 | 0.93 / 0.72 | 0.47 / 4.27 m | 109 of 120 (scene 110) | 1 (0), 0.06 / km | 11 / 16 |
| outer (2000 m) | 0.71 | 0.92 / 0.75 | 1.21 / 3.64 m | 1434 of 1704 (scene 1445) | 53 (2), 0.33 / km | 53 / 39 |

Width by class within 500 m (median per way, 265 ways): scene major 19.02 m, tertiary 8.18 m, minor 6.75 m; OSM 6.5 / 6.5 / 6 m. major to minor: scene ×2.82, OSM ×1.08; median width error 74.99 %.

Width by class within 2000 m (median per way, 1726 ways): scene major 16.4 m, tertiary 13.36 m, minor 7.29 m; OSM 6.5 / 6.5 / 6 m. major to minor: scene ×2.25, OSM ×1.08; median width error 21.47 %.

Junction surfaces within 500 m (106 simple junctions): notched corners 44.34 %, markings running through 12.26 %, either 48.11 % (median fill 0.95).

Street furniture: traffic signals OSM 186 nodes at 58 junctions, scene 186; painted crossings within 500 m OSM 95, scene 64; tram OSM 62.93 km, scene covers 100 %; bus stops OSM 122, tram stops OSM 180. Scene street props: lamps 600, cars 350, bollards 24, signals 186.

![roads top-down, 500 m](./roads-topdown-inner.webp)
![roads top-down, 2 km](./roads-topdown-outer.webp)

_Street data © OpenStreetMap contributors, ODbL 1.0 (docs/landscape/stations/streets)._

## Matched viewpoints (fidelity, detail, richness)

| Viewpoint | Licence | Colour distance | Edge density render / photo | Palette bins render / photo | Skyline IoU |
| --- | --- | --- | --- | --- | --- |
| [commons-20851563](https://commons.wikimedia.org/wiki/File:Basel_2012-08_Mattes_1_(250).JPG) | CC BY 2.0 de | 0.596 | 0.325 / 0.461 (0.7×) | 5 / 9 | 0.802 |
| [commons-20851580](https://commons.wikimedia.org/wiki/File:Basel_2012-08_Mattes_1_(251).JPG) | CC BY 2.0 de | 0.777 | 0.334 / 0.508 (0.66×) | 6 / 17 | 0.772 |

![commons-20851563](./ref-commons-20851563.webp)
![commons-20851580](./ref-commons-20851580.webp)

_Photos: Panoramax contributors, licence per row (link). Renders and photos are cropped to the same frame; poses are approximate (station frame, 2.2 m eye)._

Missing references: **platform**: Commons platform photo: add it to refs/basel-sbb.manual.json "viewpoints" with lat, lon and heading read off the OSM map (platform number, canopy line); **arrive**: Cab-ride or window video in the card (look only): note the timestamp and the route distance in "viewpoints" with "serves": ["arrive"]; no frame is copied; **depart**: As arrive, for the departure side; **exterior**: Google Earth view at the station building (look only): pass it with --earth-view; or a Commons exterior photo with its camera point; **skyline**: Commons or Panoramax photo from a raised point (bridge, tower) looking at the skyline bearing in the card; add its camera point and heading; **aerial**: Google Earth oblique view (look only, --earth-view) or a Commons aerial photo with a known camera point; **horizon**: Panoramax 360° picture from a raised open point within 2 km, or a Commons panorama with its camera point

## Near shots (station kit pixels)

| Shot | Mask % | Edge density | Row periodicity | Palette bins |
| --- | --- | --- | --- | --- |
| platform (stationKits) | 1.958 | 0.555 | null | 8 |
| arrive (stationKits) | 19.813 | 0.249 | 0.047 | 5 |
| depart (stationKits) | 36.515 | 0.119 | 0.036 | 4 |
| exterior (stationKits) | 62.753 | 0.294 | 0.016 | 4 |
| aerial (stationKits) | 88.211 | 0.414 | 0.008 | 6 |

Materials in the scene near the stop (largest first): stationKits/StationKitFacadeNear 173k tris, 59236 per instance × 5, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitRoad 78k tris, 77519 per instance × 1, maps: colorNode, roughnessNode; stationKits/StationKitFacadeFar 49k tris, 16853 per instance × 5, maps: colorNode, normalNode, roughnessNode, emissiveNode; ConcentricTerrainSystem/MeshStandardNodeMaterial 40k tris, 20000 per instance × 2, maps: normalMap, colorNode, normalNode, roughnessNode; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 324 per instance × 91, maps: normalMap, roughnessMap; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 12 per instance × 2432, maps: map, normalMap, roughnessMap; stationKits/StationKitStreetProps 28k tris, 36 per instance × 786, maps: colorNode, roughnessNode; stationKits/StationKitFacade 20k tris, 16466 per instance × 3, maps: colorNode, normalNode, roughnessNode, emissiveNode

## Performance: frame-time stability on the route run

Each segment rides 40 s in real time at the 45 fps cap after a rebuild (approach segments ride to the stop). Held = share of 1 s windows at >= 43 fps; hitch = a frame over 50 ms.

| Segment | Station | Country | fps | Held | p95 ms | p99 ms | max ms | Hitches | Level | Max tris / draws (diagnostic) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| dense city | zurich-hb | Switzerland | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 730k / 176 |
| mountains | sargans | Switzerland | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1119k / 181 |
| station approach | innsbruck-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 873k / 211 |
| open country | linz-hbf | Austria | 44.99 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1061k / 186 |
| city approach | wien-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 737k / 201 |
| border plain | wien-hbf | Austria | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1011k / 188 |

### Render load at the station shots (diagnostic, not scored; 1 run, mean ± spread)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |
| platform | 2077k ± 0k (2077k) | 164 | 45.15 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| arrive | 751k ± 0k (751k) | 143 | 45.19 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| depart | 663k ± 0k (663k) | 169 | 45.21 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| exterior | 1398k ± 0k (1398k) | 126 | 45.19 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| skyline | 805k ± 0k (805k) | 153 | 44.9 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| top-2km | 1950k ± 0k (1950k) | 139 | 45.21 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| aerial | 2125k ± 0k (2125k) | 145 | 45.2 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-0 | 2138k ± 0k (2138k) | 149 | 45.21 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-90 | 2139k ± 0k (2139k) | 148 | 45.2 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-180 | 2132k ± 0k (2132k) | 151 | 45.2 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-270 | 2139k ± 0k (2139k) | 147 | 45.19 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |

Approach: approach worst120 1352018, mean 791214, 45 fps, slow 0, draws 210; dwell worst120 835622, mean 835588, 45.01 fps, slow 0, draws 188; depart worst120 1218570, mean 786214, 45 fps, slow 0, draws 208

Budgets: pass, initial JS 537.1 KB gzip. Console/page errors: 0. Stability tests: pass.
