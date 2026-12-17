# Landscape scorecard: Zürich HB (`zurich-hb`), v2.4.29

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 12 levels; merge blocked by: completeness, performance.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **1** | 2 | – | 1.42 (1) | – |
| Detail by view distance | **1** | 2 | – | 1.17 (1) | – |
| Richness | **1** | 2 | – | 1.08 (1) | – |
| Material and light | **1** | 2 | – | 1.17 (1) | – |
| Completeness and correctness (blocks merge) | **2** | 1 | 4 | 1.75 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **0** | 3 | 0 | – | aerial: triangles 2.36 × the limit; horizon-90: triangles 2.36 × the limit; horizon-180: triangles 2.35 × the limit |

## Top causes (largest gap first)

1. **performance** (caps at 0, −3): aerial: triangles 2.36 × the limit
2. **performance** (caps at 0, −3): horizon-90: triangles 2.36 × the limit
3. **performance** (caps at 0, −3): horizon-180: triangles 2.35 × the limit

Other causes: fidelity ≤ 2: station building footprint IoU 0.42 against OSM (pass ≥ 0.85); performance ≤ 2: approach run, approach phase: 120-frame mean 1099222 triangles > 850000; performance ≤ 2: approach run, depart phase: 120-frame mean 1002994 triangles > 850000; fidelity ≤ 2: colour palette distance to matched photos 0.47 (≤ 0.30 to pass)

## Horizon sweep (completeness)

Level camera 25 m above the stop, 12 headings, compared with the card's OSM skyline (`rings.skyline`, 2° bins). Band present in 98.889 % of bearings; open sky where OSM has hills or a skyline 0.556 %; band standing ≥ 1.5° above the OSM skyline 1.111 %; band hanging ≥ 1° above the ground line 0 %; holes 0 %; band profile RMS 0.452° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.

![horizon sweep 1](./horizon-sweep-1.webp)
![horizon band 1](./horizon-band-1.webp)
![horizon sweep 2](./horizon-sweep-2.webp)
![horizon band 2](./horizon-band-2.webp)

Largest runs: overshoot 296–300° (2.887°); gap 230–232° (7.5°)

## Matched viewpoints (fidelity, detail, richness)

| Viewpoint | Licence | Colour distance | Edge density render / photo | Palette bins render / photo | Skyline IoU |
| --- | --- | --- | --- | --- | --- |
| [panoramax-005e2eee](https://api.panoramax.xyz/#focus=pic&pic=005e2eee-1b37-43c8-9480-c97d10e2ab06) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-15fe5792](https://api.panoramax.xyz/#focus=pic&pic=15fe5792-e07d-44c3-82dd-fd95d356443f) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-58269fe2](https://api.panoramax.xyz/#focus=pic&pic=58269fe2-1686-4539-9fc6-3f50bc0b7d73) | CC-BY-SA-4.0 | 0.585 | 0.245 / 0.246 (1×) | 9 / 16 | 0.767 |
| [panoramax-3183f856](https://api.panoramax.xyz/#focus=pic&pic=3183f856-b609-495a-a93f-51f0cfe52c28) | CC-BY-SA-4.0 | 0.415 | 0.248 / 0.384 (0.65×) | 9 / 11 | 0.761 |
| [panoramax-5fb8c308](https://api.panoramax.xyz/#focus=pic&pic=5fb8c308-4bce-451a-b742-92187c986876) | CC-BY-SA-4.0 | 0.501 | 0.292 / 0.339 (0.86×) | 9 / 14 | 0.794 |
| [panoramax-e19d1eaf](https://api.panoramax.xyz/#focus=pic&pic=e19d1eaf-19b4-4109-9db6-8ada7a9c4e25) | CC-BY-SA-4.0 | 0.422 | 0.219 / 0.299 (0.73×) | 7 / 13 | 0.817 |
| [panoramax-bacac31f](https://api.panoramax.xyz/#focus=pic&pic=bacac31f-ff10-4d79-8797-177570649179) | CC-BY-SA-4.0 | 0.45 | 0.243 / 0.334 (0.73×) | 7 / 18 | 0.774 |
| [panoramax-ba6f7220](https://api.panoramax.xyz/#focus=pic&pic=ba6f7220-0889-4c40-9739-3595e8f2cbf4) | CC-BY-SA-4.0 | left out: the "sky" is grey and dim (a ceiling or tunnel, not sky) | | | |

![panoramax-58269fe2](./ref-panoramax-58269fe2.webp)
![panoramax-3183f856](./ref-panoramax-3183f856.webp)
![panoramax-5fb8c308](./ref-panoramax-5fb8c308.webp)
![panoramax-e19d1eaf](./ref-panoramax-e19d1eaf.webp)

_Photos: Panoramax contributors, licence per row (link). Renders and photos are cropped to the same frame; poses are approximate (station frame, 2.2 m eye)._

Missing references: **platform**: Commons platform photo: add it to refs/zurich-hb.manual.json "viewpoints" with lat, lon and heading read off the OSM map (platform number, canopy line); **arrive**: Cab-ride or window video in the card (look only): note the timestamp and the route distance in "viewpoints" with "serves": ["arrive"]; no frame is copied; **depart**: As arrive, for the departure side; **exterior**: Google Earth view at the station building (look only): pass it with --earth-view; or a Commons exterior photo with its camera point; **skyline**: Commons or Panoramax photo from a raised point (bridge, tower) looking at the skyline bearing in the card; add its camera point and heading; **aerial**: Google Earth oblique view (look only, --earth-view) or a Commons aerial photo with a known camera point; **horizon**: Panoramax 360° picture from a raised open point within 2 km, or a Commons panorama with its camera point

## Near shots (station kit pixels)

| Shot | Mask % | Edge density | Row periodicity | Palette bins |
| --- | --- | --- | --- | --- |
| platform (stationKits) | 0.989 | 0.379 | null | 4 |
| arrive (stationKits) | 43.824 | 0.363 | 0.059 | 6 |
| depart (stationKits) | 42.459 | 0.356 | 0.102 | 4 |
| exterior (stationKits) | 66.671 | 0.357 | 0.122 | 6 |
| aerial (stationKits) | 91.419 | 0.4 | 0.012 | 5 |

Materials in the scene near the stop (largest first): stationKits/StationKitFacadeNear 152k tris, 16425 per instance × 16, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitFacadeFar 57k tris, 18705 per instance × 4, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitRoad 41k tris, 40712 per instance × 1, maps: colorNode, roughnessNode; ConcentricTerrainSystem/MeshStandardNodeMaterial 40k tris, 20000 per instance × 2, maps: normalMap, colorNode, normalNode, roughnessNode; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 12 per instance × 2432, maps: map, normalMap, roughnessMap; PooledCorridorProps/MeshStandardNodeMaterial 28k tris, 324 per instance × 85, maps: normalMap, roughnessMap; stationKits/StationKitStreetProps 22k tris, 36 per instance × 600, maps: colorNode, roughnessNode; stationKits/StationKitStreetProps 20k tris, 56 per instance × 350, maps: colorNode, roughnessNode

## Performance (3 runs; mean ± spread = max − min over runs)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |
| platform | 1938k ± 0k (1938k) | 169 | 45.1 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| arrive | 724k ± 0k (724k) | 193 | 45.26 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| depart | 604k ± 0k (604k) | 139 | 45.11 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| exterior | 1270k ± 0k (1270k) | 131 | 44.99 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| skyline | 620k ± 0k (620k) | 154 | 45.24 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| top-2km | 1917k ± 0k (1917k) | 140 | 45.25 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| aerial | 2004k ± 0k (2004k) | 150 | 45.28 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-0 | 2000k ± 0k (2000k) | 152 | 45.14 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| horizon-90 | 2003k ± 0k (2003k) | 151 | 45.11 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| horizon-180 | 2001k ± 0k (2001k) | 152 | 45.26 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-270 | 1996k ± 0k (1996k) | 151 | 45.25 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |

Approach: approach worst120 1099222, mean 744928, 45 fps, slow 0, draws 205; dwell worst120 701032, mean 700892, 45.01 fps, slow 0, draws 194; depart worst120 1002994, mean 622706, 45 fps, slow 0, draws 200

Budgets: pass, initial JS 532.9 KB gzip. Console/page errors: 0. Stability tests: pass.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.42 | 1.33, 1.42, 1.42 | 4 | 1 |
| detail | 1.17 | 1.17, 1.08, 1.17 | 4 | 1 |
| richness | 1.08 | 1.08, 1.08, 1.33 | 4 | 1 |
| material | 1.17 | 1.17, 1.08, 1.42 | 4 | 1 |
| completeness | 1.75 | 1.75, 1.67, 2.08 | 4 | 1 |
