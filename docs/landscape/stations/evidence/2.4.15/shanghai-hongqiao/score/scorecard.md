# Landscape scorecard: Shanghai Hongqiao (`shanghai-hongqiao`), v2.4.15

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 9 levels; merge blocked by: completeness.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **1** | 2 | – | 1 (1) | – |
| Detail by view distance | **1** | 2 | – | 1.14 (1) | – |
| Richness | **1** | 2 | – | 1 (1) | – |
| Material and light | **1** | 2 | – | 1.29 (1) | – |
| Completeness and correctness (blocks merge) | **2** | 1 | 4 | 1.86 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **3** | 0 | 3 | – | approach run (P2, P3) not measured in this scorecard |

## Top causes (largest gap first)

1. **fidelity** (caps at 2, −1): no station kit: buildings are procedural, not placed from OSM (V1 does not apply)
2. **fidelity** (caps at 2, −1): band stands ≥ 1.5° above the OSM skyline and terrain (0–10 km) in 49.444 % of bearings (0–44° by 5.668°, 96–138° by 3.943°, 256–298° by 4.248°)
3. **fidelity** (caps at 2, −1): far skyline and terrain silhouette (band) off the OSM profile by 2.301° RMS (V3 ring D: ≤ 0.3°)

## Horizon sweep (completeness)

Level camera 25 m above the stop, 12 headings, compared with the card's OSM skyline (`rings.skyline`, 2° bins). Band present in 97.222 % of bearings; open sky where OSM has hills or a skyline 0 %; band standing ≥ 1.5° above the OSM skyline 49.444 %; band hanging ≥ 1° above the ground line 0 %; holes 0 %; band profile RMS 2.301° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.

![horizon sweep 1](./horizon-sweep-1.webp)
![horizon band 1](./horizon-band-1.webp)
![horizon sweep 2](./horizon-sweep-2.webp)
![horizon band 2](./horizon-band-2.webp)

Largest runs: overshoot 0–44° (5.668°); overshoot 96–138° (3.943°); overshoot 256–298° (4.248°); overshoot 332–360° (11.745°); overshoot 178–200° (4.248°)

## Matched viewpoints (fidelity, detail, richness)

No matched viewpoint yet.

Missing references: **platform**: Commons platform photo: add it to refs/shanghai-hongqiao.manual.json "viewpoints" with lat, lon and heading read off the OSM map (platform number, canopy line); **arrive**: Cab-ride or window video in the card (look only): note the timestamp and the route distance in "viewpoints" with "serves": ["arrive"]; no frame is copied; **depart**: As arrive, for the departure side; **exterior**: Google Earth view at the station building (look only): pass it with --earth-view; or a Commons exterior photo with its camera point; **skyline**: Commons or Panoramax photo from a raised point (bridge, tower) looking at the skyline bearing in the card; add its camera point and heading; **aerial**: Google Earth oblique view (look only, --earth-view) or a Commons aerial photo with a known camera point; **horizon**: Panoramax 360° picture from a raised open point within 2 km, or a Commons panorama with its camera point

## Near shots (station kit pixels)

| Shot | Mask % | Edge density | Row periodicity | Palette bins |
| --- | --- | --- | --- | --- |
| platform (nonSky) | 98.657 | 0.282 | 0.032 | 14 |
| arrive (nonSky) | 85.735 | 0.169 | 0.027 | 13 |
| depart (nonSky) | 81.823 | 0.218 | 0.081 | 14 |
| exterior (nonSky) | 83.301 | 0.204 | 0.041 | 12 |
| aerial (nonSky) | 87.605 | 0.146 | 0.011 | 7 |

Materials in the scene near the stop (largest first): ForestLodSystem/MeshStandardNodeMaterial 65k tris, 96 per instance × 679, maps: colorNode, normalNode, emissiveNode, opacityNode; ConcentricTerrainSystem/MeshStandardNodeMaterial 40k tris, 20000 per instance × 2, maps: normalMap, colorNode, normalNode, roughnessNode; StreamedChunks/MeshStandardNodeMaterial 34k tris, 8208 per instance × 18, maps: normalMap, roughnessMap, colorNode, roughnessNode; GroundCoverRing/MeshStandardNodeMaterial 31k tris, 50 per instance × 614, maps: colorNode; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 324 per instance × 91, maps: normalMap, roughnessMap; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 12 per instance × 2432, maps: map, normalMap, roughnessMap; PooledRailRibbon/MeshStandardNodeMaterial 19k tris, 15288 per instance × 2, maps: normalMap, colorNode, roughnessNode; PooledCorridorTerrainGroup/MeshStandardNodeMaterial 19k tris, 18720 per instance × 1, maps: normalMap, colorNode, normalNode, roughnessNode

## Performance (2 runs; mean ± spread = max − min over runs)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |
| platform | 667k ± 0k (667k) | 152 | 45.09 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| arrive | 608k ± 0k (608k) | 191 | 44.86 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| depart | 497k ± 0k (497k) | 148 | 45.08 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| exterior | 438k ± 0k (438k) | 108 | 45.23 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| skyline | 564k ± 0k (564k) | 186 | 45.21 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| top-2km | 473k ± 0k (473k) | 116 | 45.25 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| aerial | 481k ± 0k (481k) | 120 | 45.03 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| horizon-0 | 490k ± 0k (490k) | 125 | 45.3 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| horizon-90 | 478k ± 0k (478k) | 122 | 45.22 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-180 | 481k ± 0k (481k) | 123 | 45.29 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-270 | 475k ± 0k (475k) | 121 | 45.24 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |

Budgets: pass, initial JS 548.5 KB gzip. Console/page errors: 0. Stability tests: pass.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in – % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1 | 1, 1.57, 1 | – | 1 |
| detail | 1.14 | 1.14, 1.14, 1.14 | – | 1 |
| richness | 1 | 1, 1, 1 | – | 1 |
| material | 1.29 | 1.29, 1.43, 1.29 | – | 1 |
| completeness | 1.86 | 1.86, 2, 1.86 | – | 1 |
