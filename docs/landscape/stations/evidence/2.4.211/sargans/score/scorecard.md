# Landscape scorecard: Sargans (`sargans`), v2.4.211

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 11 levels; merge blocked by: completeness, performance.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | – | layout not measured (run verify:stations --layout); far skyline and terrain silhouette (band) off the OSM profile by 2.654° RMS (V3 ring D: ≤ 0.3°) |
| Detail by view distance | **–** | 3 | – | – | – |
| Richness | **3** | 0 | – | – | 2 tree model(s) in view |
| Material and light | **–** | 3 | – | – | – |
| Roads against the OSM network | **2** | 1 | – | – | roads not measured |
| Completeness and correctness (blocks merge) | **1** | 2 | 1 | – | horizon band over the 360° sweep: open sky where OSM has hills or a skyline in 13.333 % of bearings (322–360°, 0–4°, 230–234°) |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **2** | 1 | – | – | route stability run not measured |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **fidelity** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): layout not measured (run verify:stations --layout)
2. **performance** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): route stability run not measured
3. **completeness** (caps at 1, −2; far-terrain: route 0 %, seat 0 %, rank 0.006): horizon band over the 360° sweep: open sky where OSM has hills or a skyline in 13.333 % of bearings (322–360°, 0–4°, 230–234°)

Other causes: fidelity ≤ 2: far skyline and terrain silhouette (band) off the OSM profile by 2.654° RMS (V3 ring D: ≤ 0.3°); roads ≤ 2: roads not measured

## Horizon sweep (completeness)

Level camera 25 m above the stop, 12 headings, compared with the card's OSM skyline (`rings.skyline`, 2° bins). Band present in 100 % of bearings; open sky where OSM has hills or a skyline 13.333 %; band standing ≥ 1.5° above the OSM skyline 0 %; band hanging ≥ 1° above the ground line 0 %; holes 0 %; band profile RMS 2.654° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.

![horizon sweep 1](./horizon-sweep-1.webp)
![horizon band 1](./horizon-band-1.webp)
![horizon sweep 2](./horizon-sweep-2.webp)
![horizon band 2](./horizon-band-2.webp)

Largest runs: gap 322–360° (25.56°); gap 0–4° (17.99°); gap 230–234° (13.88°); gap 200–202° (11.52°)

## Roads (OSM street channel against top-down renders)

Not measured: run with --parts roads.

## Matched viewpoints (fidelity, detail, richness)

No matched viewpoint yet.

Missing references:

## Near shots (station kit pixels)

| Shot | Mask % | Edge density | Row periodicity | Palette bins |
| --- | --- | --- | --- | --- |
| arrive (stationKits) | 8.021 | 0.197 | 0.145 | 7 |
| depart (stationKits) | 5.883 | 0.196 | 0.022 | 6 |
| exterior (stationKits) | 63.142 | 0.29 | 0.021 | 6 |
| aerial (stationKits) | 73.207 | 0.331 | 0.009 | 6 |

Materials in the scene near the stop (largest first): ConcentricTerrainSystem/MeshStandardNodeMaterial 100k tris, 80000 per instance × 2, maps: colorNode, normalNode, roughnessNode; stationKits/StationKitFacadeNear 65k tris, 15954 per instance × 15, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitFacadeFar 64k tris, 9168 per instance × 22, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitRoad 62k tris, 17521 per instance × 15, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitRoad 43k tris, 7611 per instance × 15, maps: colorNode, normalNode, roughnessNode, emissiveNode; PooledCorridorProps/TrackSleeperConcrete 38k tris, 12 per instance × 3200, maps: map, normalMap, roughnessMap; stationKits/StationKitFacadeNear 34k tris, 9149 per instance × 15, maps: colorNode, normalNode, roughnessNode, emissiveNode; ForestLodSystem/tree.js leaves 26k tris, 6912 per instance × 6, maps: map, colorNode

## Performance: frame-time stability on the route run

Route run not measured.

### Render load at the station shots (diagnostic, not scored; 0 runs, mean ± spread)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |

Budgets: pass, initial JS 467.3 KB gzip. Console/page errors: 0. Stability tests: pass.
