# Landscape scorecard: Basel SBB (`basel-sbb`), v2.4.48

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 11 levels; merge blocked by: nothing.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | – | station building footprint IoU 0.24 against OSM (pass ≥ 0.85) |
| Detail by view distance | **–** | 3 | – | – | – |
| Richness | **2** | 1 | – | – | only 4 colour bins hold ≥ 1 % of the buildings in view |
| Material and light | **–** | 3 | – | – | – |
| Roads against the OSM network | **0** | 3 | 0 | – | traffic signals missing at signalised junctions (scene 0 signals): 0 % present of 58 in OSM |
| Completeness and correctness (blocks merge) | **3** | 0 | 3 | – | horizon band over the 360° sweep: open sky where OSM has hills or a skyline in 1.667 % of bearings (24–26°, 68–70°, 172–174°) |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (largest gap first)

1. **roads** (caps at 0, −3): traffic signals missing at signalised junctions (scene 0 signals): 0 % present of 58 in OSM
2. **roads** (caps at 1, −2): road widths within 500 m 53.12 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median
3. **roads** (caps at 1, −2): junctions not one surface within 500 m: 49.49 % of 99 simple junctions (notched corners, missing junction fill 47.47 %; markings running through 16.16 %)

Other causes: fidelity ≤ 2: station building footprint IoU 0.24 against OSM (pass ≥ 0.85); roads ≤ 2: painted crossings within 500 m: 64 % present of 97 in OSM; richness ≤ 2: only 4 colour bins hold ≥ 1 % of the buildings in view; roads ≤ 2: road centrelines within 500 m sit 4.62 m (p90) off OSM (limit 4 m); roads ≤ 2: 1428 of 1712 OSM junctions within 2000 m have a scene junction within 12 m (83 %); roads ≤ 2: patchy road pieces within 2000 m: 51 gaps where OSM is continuous (0 on bridges; 0.31 per km, 102 dangling ends); roads ≤ 2: 104 of 119 OSM junctions within 500 m have a scene junction within 12 m (87 %); roads ≤ 2: patchy road pieces within 500 m: 3 gaps where OSM is continuous (0 on bridges; 0.19 per km, 6 dangling ends)

## Horizon sweep (completeness)

Level camera 25 m above the stop, 12 headings, compared with the card's OSM skyline (`rings.skyline`, 2° bins). Band present in 100 % of bearings; open sky where OSM has hills or a skyline 1.667 %; band standing ≥ 1.5° above the OSM skyline 1.111 %; band hanging ≥ 1° above the ground line 0 %; holes 0 %; band profile RMS 0.606° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.

![horizon sweep 1](./horizon-sweep-1.webp)
![horizon band 1](./horizon-band-1.webp)
![horizon sweep 2](./horizon-sweep-2.webp)
![horizon band 2](./horizon-band-2.webp)

Largest runs: overshoot 42–46° (4.579°); gap 24–26° (2.22°); gap 68–70° (3.36°); gap 172–174° (3.32°)

## Roads (OSM street channel against top-down renders)

Top-down street-only renders (`stationRoads` isolation) against the OSM street graph drawn at its tagged or class width in the same screen; rules in `scripts/lib/landscapeScore.mjs` (`scoreRoads`).

| Zone | IoU | Recall / precision | Centreline error median / p90 | Junctions matched (OSM, scene) | Gaps (on bridges) per km | Parts scene / OSM |
| --- | --- | --- | --- | --- | --- | --- |
| inner (500 m) | 0.67 | 0.89 / 0.73 | 0.47 / 4.62 m | 104 of 119 (scene 110) | 3 (0), 0.19 / km | 13 / 21 |
| outer (2000 m) | 0.7 | 0.92 / 0.75 | 1.21 / 3.64 m | 1428 of 1712 (scene 1450) | 51 (0), 0.31 / km | 55 / 42 |

Width by class within 500 m (median per way, 265 ways): scene major 18.84 m, tertiary 8.18 m, minor 6.75 m; OSM 6.5 / 6.5 / 6 m. major to minor: scene ×2.79, OSM ×1.08; median width error 53.12 %.

Width by class within 2000 m (median per way, 1720 ways): scene major 17 m, tertiary 13.36 m, minor 7.29 m; OSM 6.5 / 6.5 / 6 m. major to minor: scene ×2.33, OSM ×1.08; median width error 21.47 %.

Junction surfaces within 500 m (99 simple junctions): notched corners 47.47 %, markings running through 16.16 %, either 49.49 % (median fill 0.94).

Street furniture: traffic signals OSM 186 nodes at 58 junctions, scene 0; painted crossings within 500 m OSM 97, scene 62; tram OSM 63.81 km, scene covers 100 %; bus stops OSM 122, tram stops OSM 182. Scene street props: lamps 600, cars 350, bollards 24.

![roads top-down, 500 m](./roads-topdown-inner.webp)
![roads top-down, 2 km](./roads-topdown-outer.webp)

_Street data © OpenStreetMap contributors, ODbL 1.0 (docs/landscape/stations/streets)._

## Matched viewpoints (fidelity, detail, richness)

No matched viewpoint yet.

Missing references: **platform**: Commons platform photo: add it to refs/basel-sbb.manual.json "viewpoints" with lat, lon and heading read off the OSM map (platform number, canopy line); **arrive**: Cab-ride or window video in the card (look only): note the timestamp and the route distance in "viewpoints" with "serves": ["arrive"]; no frame is copied; **depart**: As arrive, for the departure side; **exterior**: Google Earth view at the station building (look only): pass it with --earth-view; or a Commons exterior photo with its camera point; **skyline**: Commons or Panoramax photo from a raised point (bridge, tower) looking at the skyline bearing in the card; add its camera point and heading; **aerial**: Google Earth oblique view (look only, --earth-view) or a Commons aerial photo with a known camera point; **horizon**: Panoramax 360° picture from a raised open point within 2 km, or a Commons panorama with its camera point

## Near shots (station kit pixels)

| Shot | Mask % | Edge density | Row periodicity | Palette bins |
| --- | --- | --- | --- | --- |
| platform (stationKits) | 1.483 | 0.482 | null | 5 |
| arrive (stationKits) | 23.463 | 0.257 | 0.032 | 4 |
| depart (stationKits) | 42.652 | 0.191 | 0.049 | 4 |
| exterior (stationKits) | 64.217 | 0.455 | 0.116 | 5 |
| aerial (stationKits) | 95.594 | 0.38 | 0.013 | 4 |

Materials in the scene near the stop (largest first): stationKits/StationKitFacadeNear 175k tris, 21841 per instance × 16, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitRoad 77k tris, 76744 per instance × 1, maps: colorNode, roughnessNode; stationKits/StationKitFacadeFar 49k tris, 16721 per instance × 5, maps: colorNode, normalNode, roughnessNode, emissiveNode; ConcentricTerrainSystem/MeshStandardNodeMaterial 40k tris, 20000 per instance × 2, maps: normalMap, colorNode, normalNode, roughnessNode; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 324 per instance × 91, maps: normalMap, roughnessMap; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 12 per instance × 2432, maps: map, normalMap, roughnessMap; stationKits/StationKitStreetProps 22k tris, 36 per instance × 600, maps: colorNode, roughnessNode; stationKits/StationKitFacade 20k tris, 16122 per instance × 3, maps: colorNode, normalNode, roughnessNode, emissiveNode

## Performance: frame-time stability on the route run

Each segment rides 40 s in real time at the 45 fps cap after a rebuild (approach segments ride to the stop). Held = share of 1 s windows at >= 43 fps; hitch = a frame over 50 ms.

| Segment | Station | Country | fps | Held | p95 ms | p99 ms | max ms | Hitches | Level | Max tris / draws (diagnostic) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| dense city | zurich-hb | Switzerland | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 681k / 175 |
| mountains | sargans | Switzerland | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1113k / 177 |
| station approach | innsbruck-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 865k / 207 |
| open country | linz-hbf | Austria | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1055k / 182 |
| city approach | wien-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 730k / 197 |
| border plain | wien-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1004k / 184 |

### Render load at the station shots (diagnostic, not scored; 1 run, mean ± spread)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |
| platform | 1757k ± 0k (1757k) | 167 | 45.16 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| arrive | 679k ± 0k (679k) | 142 | 45.21 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| depart | 628k ± 0k (628k) | 169 | 45.24 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| exterior | 1320k ± 0k (1320k) | 133 | 45.2 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| skyline | 717k ± 0k (717k) | 155 | 45.19 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| top-2km | 1953k ± 0k (1953k) | 144 | 45.21 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| aerial | 2065k ± 0k (2065k) | 152 | 45.19 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-0 | 2039k ± 0k (2039k) | 156 | 45.18 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-90 | 2056k ± 0k (2056k) | 153 | 45.19 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-180 | 2062k ± 0k (2062k) | 156 | 45.21 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-270 | 2046k ± 0k (2046k) | 151 | 45.19 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |

Approach: approach worst120 1280759, mean 725212, 45 fps, slow 0, draws 208; dwell worst120 736340, mean 736306, 45.01 fps, slow 0, draws 192; depart worst120 1197254, mean 729294, 45 fps, slow 0, draws 206

Budgets: pass, initial JS 534.8 KB gzip. Console/page errors: 0. Stability tests: pass.
