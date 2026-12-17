# Landscape scorecard: York (`york`), v2.4.61

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 9 levels; merge blocked by: nothing.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **3** | 0 | – | – | band profile 0.538° RMS from OSM (≤ 0.3° for 4); no matched-viewpoint photo: fidelity to the place is unmeasured |
| Detail by view distance | **–** | 3 | – | – | – |
| Richness | **2** | 1 | – | – | only 5 colour bins hold ≥ 1 % of the buildings in view |
| Material and light | **–** | 3 | – | – | – |
| Roads against the OSM network | **1** | 2 | 1 | – | junctions not one surface within 500 m: 31.3 % of 131 simple junctions (notched corners, missing junction fill 25.19 %; markings running through 12.98 %); patchy road pieces within 2000 m: 134 gaps where OSM is continuous (0 on bridges; 0.54 per km, 268 dangling ends) |
| Completeness and correctness (blocks merge) | **4** | 0 | 4 | – | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **roads** (caps at 1, −2; roads: route 0 %, seat 0 %, rank 0): junctions not one surface within 500 m: 31.3 % of 131 simple junctions (notched corners, missing junction fill 25.19 %; markings running through 12.98 %)
2. **roads** (caps at 1, −2; roads: route 0 %, seat 0 %, rank 0): patchy road pieces within 2000 m: 134 gaps where OSM is continuous (0 on bridges; 0.54 per km, 268 dangling ends)
3. **roads** (caps at 2, −1; roads: route 0 %, seat 0 %, rank 0): painted crossings within 500 m: 70 % present of 37 in OSM

Other causes: roads ≤ 2: patchy road pieces within 500 m: 7 gaps where OSM is continuous (0 on bridges; 0.42 per km, 14 dangling ends); richness ≤ 2: only 5 colour bins hold ≥ 1 % of the buildings in view; roads ≤ 2: 2093 of 2492 OSM junctions within 2000 m have a scene junction within 12 m (84 %)

## Horizon sweep (completeness)

Level camera 25 m above the stop, 12 headings, compared with the card's OSM skyline (`rings.skyline`, 2° bins). Band present in 90.556 % of bearings; open sky where OSM has hills or a skyline 0.556 %; band standing ≥ 1.5° above the OSM skyline 0 %; band hanging ≥ 1° above the ground line 0 %; holes 0 %; band profile RMS 0.538° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.

![horizon sweep 1](./horizon-sweep-1.webp)
![horizon band 1](./horizon-band-1.webp)
![horizon sweep 2](./horizon-sweep-2.webp)
![horizon band 2](./horizon-band-2.webp)

Largest runs: gap 284–286° (1.15°)

## Roads (OSM street channel against top-down renders)

Top-down street-only renders (`stationRoads` isolation) against the OSM street graph drawn at its tagged or class width in the same screen; rules in `scripts/lib/landscapeScore.mjs` (`scoreRoads`).

| Zone | IoU | Recall / precision | Centreline error median / p90 | Junctions matched (OSM, scene) | Gaps (on bridges) per km | Parts scene / OSM |
| --- | --- | --- | --- | --- | --- | --- |
| inner (500 m) | 0.74 | 0.89 / 0.81 | 0.36 / 1.78 m | 150 of 166 (scene 156) | 7 (0), 0.42 / km | 34 / 37 |
| outer (2000 m) | 0.72 | 0.9 / 0.78 | 1.21 / 2.83 m | 2093 of 2492 (scene 2120) | 134 (0), 0.54 / km | 175 / 113 |

Width by class within 500 m (median per way, 327 ways): scene major 11.37 m, tertiary 8.53 m, minor 6.4 m; OSM 6.5 / 7.5 / 6 m. major to minor: scene ×1.78, OSM ×1.08; median width error 11.14 %.

Width by class within 2000 m (median per way, 3220 ways): scene major 12.15 m, tertiary 9.41 m, minor 7.29 m; OSM 6.5 / 6.5 / 6 m. major to minor: scene ×1.67, OSM ×1.08; median width error 21.47 %.

Junction surfaces within 500 m (131 simple junctions): notched corners 25.19 %, markings running through 12.98 %, either 31.3 % (median fill 1).

Street furniture: traffic signals OSM 212 nodes at 79 junctions, scene 205; painted crossings within 500 m OSM 37, scene 26; tram OSM 0 km, scene covers – %; bus stops OSM 252, tram stops OSM 0. Scene street props: lamps 600, cars 350, bollards 16, signals 205.

![roads top-down, 500 m](./roads-topdown-inner.webp)
![roads top-down, 2 km](./roads-topdown-outer.webp)

_Street data © OpenStreetMap contributors, ODbL 1.0 (docs/landscape/stations/streets)._

## Matched viewpoints (fidelity, detail, richness)

No matched viewpoint yet.

Missing references: **all**: npm run refs:stations -- viewpoints --only york

## Near shots (station kit pixels)

| Shot | Mask % | Edge density | Row periodicity | Palette bins |
| --- | --- | --- | --- | --- |
| platform (stationKits) | 6.988 | 0.331 | null | 6 |
| arrive (stationKits) | 25.986 | 0.222 | 0.02 | 5 |
| depart (stationKits) | 48.164 | 0.143 | 0.036 | 4 |
| exterior (stationKits) | 71.794 | 0.241 | 0.012 | 5 |
| aerial (stationKits) | 89.631 | 0.429 | 0.012 | 5 |

Materials in the scene near the stop (largest first): stationKits/StationKitFacadeNear 128k tris, 14981 per instance × 16, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitFacadeFar 55k tris, 16177 per instance × 4, maps: colorNode, normalNode, roughnessNode, emissiveNode; ConcentricTerrainSystem/MeshStandardNodeMaterial 40k tris, 20000 per instance × 2, maps: normalMap, colorNode, normalNode, roughnessNode; stationKits/StationKitRoad 35k tris, 34651 per instance × 1, maps: colorNode, roughnessNode; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 324 per instance × 91, maps: normalMap, roughnessMap; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 12 per instance × 2432, maps: map, normalMap, roughnessMap; stationKits/StationKitStreetProps 29k tris, 36 per instance × 805, maps: colorNode, roughnessNode; stationKits/StationKitStreetProps 20k tris, 56 per instance × 350, maps: colorNode, roughnessNode

## Performance: frame-time stability on the route run

Each segment rides 40 s in real time at the 45 fps cap after a rebuild (approach segments ride to the stop). Held = share of 1 s windows at >= 43 fps; hitch = a frame over 50 ms.

| Segment | Station | Country | fps | Held | p95 ms | p99 ms | max ms | Hitches | Level | Max tris / draws (diagnostic) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| dense city | zurich-hb | Switzerland | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 706k / 180 |
| mountains | sargans | Switzerland | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1119k / 181 |
| station approach | innsbruck-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 871k / 211 |
| open country | linz-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1061k / 186 |
| city approach | wien-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 737k / 201 |
| border plain | wien-hbf | Austria | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1011k / 188 |

### Render load at the station shots (diagnostic, not scored; 1 run, mean ± spread)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |
| platform | 1866k ± 0k (1866k) | 161 | 45.19 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| arrive | 591k ± 0k (591k) | 141 | 44.91 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| depart | 581k ± 0k (581k) | 170 | 45.22 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| exterior | 1212k ± 0k (1212k) | 125 | 45.2 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| skyline | 586k ± 0k (586k) | 149 | 45.18 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| top-2km | 1893k ± 0k (1893k) | 134 | 45.2 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| aerial | 1956k ± 0k (1956k) | 143 | 45.24 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-0 | 1947k ± 0k (1947k) | 149 | 44.92 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-90 | 1960k ± 0k (1960k) | 145 | 45.26 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| horizon-180 | 1951k ± 0k (1951k) | 148 | 45.16 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-270 | 1946k ± 0k (1946k) | 144 | 45.16 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |

Approach: approach worst120 961136, mean 664618, 44.96 fps, slow 1, draws 203; dwell worst120 651860, mean 651816, 45.01 fps, slow 0, draws 185; depart worst120 1050716, mean 700992, 45 fps, slow 0, draws 199

Budgets: pass, initial JS 537.1 KB gzip. Console/page errors: 0. Stability tests: pass.
