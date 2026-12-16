# Landscape scorecard: Zürich HB (`zurich-hb`), v2.4.22

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 10 levels; merge blocked by: completeness, performance.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **1** | 2 | – | 1.42 (1) | – |
| Detail by view distance | **1** | 2 | – | 1.08 (1) | – |
| Richness | **1** | 2 | – | 1 (1) | – |
| Material and light | **1** | 2 | – | 1.08 (1) | – |
| Completeness and correctness (blocks merge) | **2** | 1 | 4 | 2 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **2** | 1 | 3 | – | approach run, approach phase: 120-frame mean 1221660 triangles > 850000; approach run, depart phase: 120-frame mean 1375400 triangles > 850000 |

## Top causes (largest gap first)

1. **performance** (caps at 2, −1): approach run, depart phase: 120-frame mean 1375400 triangles > 850000
2. **fidelity** (caps at 2, −1): colour palette distance to matched photos 0.83 (≤ 0.30 to pass)
3. **performance** (caps at 2, −1): approach run, approach phase: 120-frame mean 1221660 triangles > 850000

Other causes: fidelity ≤ 2: station building footprint IoU 0.42 against OSM (pass ≥ 0.85); richness ≤ 2: colour variety 0.42 × the matched photos (palette bins)

## Horizon sweep (completeness)

Level camera 25 m above the stop, 12 headings, compared with the card's OSM skyline (`rings.skyline`, 2° bins). Band present in 98.889 % of bearings; open sky where OSM has hills or a skyline 0.556 %; band standing ≥ 1.5° above the OSM skyline 1.111 %; band hanging ≥ 1° above the ground line 0 %; holes 0.556 %; band profile RMS 0.452° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.

![horizon sweep 1](./horizon-sweep-1.webp)
![horizon band 1](./horizon-band-1.webp)
![horizon sweep 2](./horizon-sweep-2.webp)
![horizon band 2](./horizon-band-2.webp)

Largest runs: overshoot 296–300° (2.887°); gap 230–232° (7.5°); holes 140–142°

## Matched viewpoints (fidelity, detail, richness)

| Viewpoint | Licence | Colour distance | Edge density render / photo | Palette bins render / photo | Skyline IoU |
| --- | --- | --- | --- | --- | --- |
| [panoramax-005e2eee](https://api.panoramax.xyz/#focus=pic&pic=005e2eee-1b37-43c8-9480-c97d10e2ab06) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-15fe5792](https://api.panoramax.xyz/#focus=pic&pic=15fe5792-e07d-44c3-82dd-fd95d356443f) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-58269fe2](https://api.panoramax.xyz/#focus=pic&pic=58269fe2-1686-4539-9fc6-3f50bc0b7d73) | CC-BY-SA-4.0 | 0.878 | 0.199 / 0.246 (0.81×) | 8 / 16 | 0.767 |
| [panoramax-3183f856](https://api.panoramax.xyz/#focus=pic&pic=3183f856-b609-495a-a93f-51f0cfe52c28) | CC-BY-SA-4.0 | 0.616 | 0.154 / 0.384 (0.4×) | 5 / 11 | 0.764 |
| [panoramax-5fb8c308](https://api.panoramax.xyz/#focus=pic&pic=5fb8c308-4bce-451a-b742-92187c986876) | CC-BY-SA-4.0 | 0.876 | 0.201 / 0.339 (0.59×) | 6 / 14 | 0.756 |
| [panoramax-e19d1eaf](https://api.panoramax.xyz/#focus=pic&pic=e19d1eaf-19b4-4109-9db6-8ada7a9c4e25) | CC-BY-SA-4.0 | 0.943 | 0.156 / 0.299 (0.52×) | 6 / 13 | 0.806 |
| [panoramax-bacac31f](https://api.panoramax.xyz/#focus=pic&pic=bacac31f-ff10-4d79-8797-177570649179) | CC-BY-SA-4.0 | 0.834 | 0.168 / 0.334 (0.5×) | 5 / 18 | 0.733 |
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
| platform (stationKits) | 0.676 | 0.438 | null | 4 |
| arrive (stationKits) | 44.025 | 0.312 | 0.077 | 5 |
| depart (stationKits) | 42.999 | 0.199 | 0.025 | 4 |
| exterior (stationKits) | 69.116 | 0.34 | 0.122 | 6 |
| aerial (stationKits) | 76.165 | 0.284 | 0.016 | 3 |

Materials in the scene near the stop (largest first): stationKits/StationKitFacadeNear 153k tris, 16425 per instance × 16, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitFacadeFar 57k tris, 18784 per instance × 4, maps: colorNode, normalNode, roughnessNode, emissiveNode; ConcentricTerrainSystem/MeshStandardNodeMaterial 40k tris, 20000 per instance × 2, maps: normalMap, colorNode, normalNode, roughnessNode; stationKits/StationKitRoad 39k tris, 39494 per instance × 1, maps: none; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 324 per instance × 91, maps: normalMap, roughnessMap; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 12 per instance × 2432, maps: map, normalMap, roughnessMap; stationKits/StationKitFacade 19k tris, 13962 per instance × 3, maps: colorNode, normalNode, roughnessNode, emissiveNode; PooledRailRibbon/MeshStandardNodeMaterial 19k tris, 15288 per instance × 2, maps: normalMap, colorNode, roughnessNode

## Performance (3 runs; mean ± spread = max − min over runs)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |
| platform | 775k ± 0k (775k) | 155 | 44.97 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| arrive | 678k ± 0k (678k) | 188 | 45.02 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| depart | 571k ± 0k (571k) | 137 | 45.01 | 22.34 ± 0.37 | 33.4 ± 0 | 33.4 |
| exterior | 538k ± 0k (538k) | 111 | 45.3 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| skyline | 612k ± 0k (613k) | 149 | 45.27 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| top-2km | 471k ± 0k (471k) | 112 | 45.28 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| aerial | 564k ± 0k (564k) | 123 | 45.28 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-0 | 561k ± 0k (561k) | 124 | 45.24 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-90 | 561k ± 0k (561k) | 123 | 45.27 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-180 | 555k ± 0k (555k) | 127 | 45.17 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| horizon-270 | 560k ± 0k (560k) | 124 | 45.27 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |

Approach: approach worst120 1221660, mean 751423, 44.99 fps, slow 0, draws 202; dwell worst120 671596, mean 671562, 45.01 fps, slow 0, draws 191; depart worst120 1375400, mean 807023, 45 fps, slow 0, draws 206

Budgets: pass, initial JS 530 KB gzip. Console/page errors: 0. Stability tests: pass.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.42 | 1.42, 1.42, 1.42 | 4 | 1 |
| detail | 1.08 | 1.08, 1.17, 1.08 | 4 | 1 |
| richness | 1 | 1.17, 1, 1 | 4 | 1 |
| material | 1.08 | 1.08, 1.17, 1.08 | 4 | 1 |
| completeness | 2 | 2.08, 2, 1.58 | 4 | 1 |
