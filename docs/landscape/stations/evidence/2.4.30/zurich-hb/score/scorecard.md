# Landscape scorecard: Zürich HB (`zurich-hb`), v2.4.28

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 12 levels; merge blocked by: completeness, performance.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **1** | 2 | – | 1.42 (1) | – |
| Detail by view distance | **1** | 2 | – | 1.33 (1) | – |
| Richness | **1** | 2 | – | 1.08 (1) | – |
| Material and light | **1** | 2 | – | 1.33 (1) | – |
| Completeness and correctness (blocks merge) | **2** | 1 | 4 | 2.08 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **0** | 3 | 0 | – | aerial: triangles 2.39 × the limit; horizon-0: triangles 2.39 × the limit; horizon-90: triangles 2.38 × the limit |

## Top causes (largest gap first)

1. **performance** (caps at 0, −3): aerial: triangles 2.39 × the limit
2. **performance** (caps at 0, −3): horizon-0: triangles 2.39 × the limit
3. **performance** (caps at 0, −3): horizon-90: triangles 2.38 × the limit

Other causes: performance ≤ 2: approach run, depart phase: 120-frame mean 1280814 triangles > 850000; fidelity ≤ 2: station building footprint IoU 0.42 against OSM (pass ≥ 0.85); performance ≤ 2: approach run, approach phase: 120-frame mean 1102036 triangles > 850000; fidelity ≤ 2: colour palette distance to matched photos 0.47 (≤ 0.30 to pass)

## Horizon sweep (completeness)

Level camera 25 m above the stop, 12 headings, compared with the card's OSM skyline (`rings.skyline`, 2° bins). Band present in 98.889 % of bearings; open sky where OSM has hills or a skyline 0.556 %; band standing ≥ 1.5° above the OSM skyline 1.111 %; band hanging ≥ 1° above the ground line 0 %; holes 0.556 %; band profile RMS 0.453° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.

![horizon sweep 1](./horizon-sweep-1.webp)
![horizon band 1](./horizon-band-1.webp)
![horizon sweep 2](./horizon-sweep-2.webp)
![horizon band 2](./horizon-band-2.webp)

Largest runs: overshoot 296–300° (2.887°); gap 230–232° (7.5°); holes 320–322°

## Matched viewpoints (fidelity, detail, richness)

| Viewpoint | Licence | Colour distance | Edge density render / photo | Palette bins render / photo | Skyline IoU |
| --- | --- | --- | --- | --- | --- |
| [panoramax-005e2eee](https://api.panoramax.xyz/#focus=pic&pic=005e2eee-1b37-43c8-9480-c97d10e2ab06) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-15fe5792](https://api.panoramax.xyz/#focus=pic&pic=15fe5792-e07d-44c3-82dd-fd95d356443f) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-58269fe2](https://api.panoramax.xyz/#focus=pic&pic=58269fe2-1686-4539-9fc6-3f50bc0b7d73) | CC-BY-SA-4.0 | 0.585 | 0.245 / 0.246 (1×) | 9 / 16 | 0.767 |
| [panoramax-3183f856](https://api.panoramax.xyz/#focus=pic&pic=3183f856-b609-495a-a93f-51f0cfe52c28) | CC-BY-SA-4.0 | 0.416 | 0.248 / 0.384 (0.65×) | 9 / 11 | 0.764 |
| [panoramax-5fb8c308](https://api.panoramax.xyz/#focus=pic&pic=5fb8c308-4bce-451a-b742-92187c986876) | CC-BY-SA-4.0 | 0.5 | 0.293 / 0.339 (0.86×) | 9 / 14 | 0.794 |
| [panoramax-e19d1eaf](https://api.panoramax.xyz/#focus=pic&pic=e19d1eaf-19b4-4109-9db6-8ada7a9c4e25) | CC-BY-SA-4.0 | 0.423 | 0.22 / 0.299 (0.74×) | 7 / 13 | 0.819 |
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
| platform (stationKits) | 0.886 | 0.394 | null | 4 |
| arrive (stationKits) | 44.028 | 0.312 | 0.077 | 5 |
| depart (stationKits) | 42.997 | 0.199 | 0.026 | 4 |
| exterior (stationKits) | 67.597 | 0.358 | 0.117 | 6 |
| aerial (stationKits) | 92.791 | 0.394 | 0.013 | 5 |

Materials in the scene near the stop (largest first): stationKits/StationKitFacadeNear 153k tris, 16425 per instance × 16, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitFacadeFar 57k tris, 18784 per instance × 4, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitRoad 43k tris, 43034 per instance × 1, maps: colorNode, roughnessNode; ConcentricTerrainSystem/MeshStandardNodeMaterial 40k tris, 20000 per instance × 2, maps: normalMap, colorNode, normalNode, roughnessNode; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 324 per instance × 91, maps: normalMap, roughnessMap; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 12 per instance × 2432, maps: map, normalMap, roughnessMap; stationKits/StationKitStreetProps 22k tris, 36 per instance × 600, maps: colorNode, roughnessNode; stationKits/StationKitStreetProps 20k tris, 56 per instance × 350, maps: colorNode, roughnessNode

## Performance (3 runs; mean ± spread = max − min over runs)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |
| platform | 1954k ± 0k (1954k) | 166 | 45.1 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| arrive | 723k ± 0k (723k) | 191 | 45.13 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| depart | 617k ± 0k (617k) | 140 | 45.29 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| exterior | 1294k ± 0k (1294k) | 131 | 45.25 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| skyline | 658k ± 0k (658k) | 152 | 45.12 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| top-2km | 1937k ± 0k (1937k) | 140 | 45.12 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| aerial | 2029k ± 0k (2029k) | 151 | 45.13 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-0 | 2027k ± 0k (2027k) | 152 | 45.27 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-90 | 2027k ± 0k (2027k) | 151 | 45.12 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-180 | 2020k ± 0k (2020k) | 155 | 45 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-270 | 2025k ± 0k (2025k) | 152 | 45.28 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |

Approach: approach worst120 1102036, mean 750291, 45 fps, slow 0, draws 205; dwell worst120 717327, mean 717156, 45.01 fps, slow 0, draws 194; depart worst120 1280814, mean 748901, 45 fps, slow 0, draws 209

Budgets: pass, initial JS 531.8 KB gzip. Console/page errors: 0. Stability tests: pass.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.42 | 2.08, 1.33, 1.42 | 4 | 1 |
| detail | 1.33 | 1.33, 1.17, 1.42 | 4 | 1 |
| richness | 1.08 | 1.08, 1.17, 1.08 | 4 | 1 |
| material | 1.33 | 1.33, 1.17, 1.58 | 4 | 1 |
| completeness | 2.08 | 2.08, 2.08, 1.83 | 4 | 1 |
