# Landscape scorecard: Zürich HB (`zurich-hb`), v2.4.15

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 12 levels; merge blocked by: completeness, performance.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **1** | 2 | – | 1.17 (1) | – |
| Detail by view distance | **1** | 2 | – | 1.17 (1) | facades sample no texture or normal map on 100 % of their triangles: flat walls with a painted window grid, no window depth, cornices or balconies |
| Richness | **1** | 2 | – | 1.17 (1) | – |
| Material and light | **1** | 2 | – | 1.17 (1) | – |
| Completeness and correctness (blocks merge) | **0** | 3 | 0 | 1.42 (1) | horizon band over the 360° sweep: open sky where OSM has hills or a skyline in 32.222 % of bearings (26–126°, 304–312°, 244–248°); band pieces hanging in the sky (bottom ≥ 1° above the ground line) in 27.778 % (136–236°) |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **2** | 1 | 3 | – | approach run, approach phase: 120-frame mean 1270192 triangles > 850000; approach run, depart phase: 120-frame mean 1313555 triangles > 850000 |

## Top causes (largest gap first)

1. **completeness** (caps at 0, −3): horizon band over the 360° sweep: open sky where OSM has hills or a skyline in 32.222 % of bearings (26–126°, 304–312°, 244–248°); band pieces hanging in the sky (bottom ≥ 1° above the ground line) in 27.778 % (136–236°)
2. **detail** (caps at 1, −2): facades sample no texture or normal map on 100 % of their triangles: flat walls with a painted window grid, no window depth, cornices or balconies
3. **fidelity** (caps at 2, −1): far skyline and terrain silhouette (band) off the OSM profile by 10.759° RMS (V3 ring D: ≤ 0.3°)

Other causes: material ≤ 2: facades have no roughness or normal variation: one uniform sheen reads as plastic; fidelity ≤ 2: colour palette distance to matched photos 0.85 (≤ 0.30 to pass); performance ≤ 2: approach run, depart phase: 120-frame mean 1313555 triangles > 850000; performance ≤ 2: approach run, approach phase: 120-frame mean 1270192 triangles > 850000; fidelity ≤ 2: station building footprint IoU 0.42 against OSM (pass ≥ 0.85); richness ≤ 2: colour variety 0.37 × the matched photos (palette bins); fidelity ≤ 2: band stands ≥ 1.5° above the OSM skyline and terrain (0–10 km) in 27.778 % of bearings (136–236° by 14.037°)

## Horizon sweep (completeness)

Level camera 25 m above the stop, 12 headings, compared with the card's OSM skyline (`rings.skyline`, 2° bins). Band present in 27.778 % of bearings; open sky where OSM has hills or a skyline 32.222 %; band standing ≥ 1.5° above the OSM skyline 27.778 %; band hanging ≥ 1° above the ground line 27.778 %; holes 0 %; band profile RMS 10.759° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.

![horizon sweep 1](./horizon-sweep-1.webp)
![horizon band 1](./horizon-band-1.webp)
![horizon sweep 2](./horizon-sweep-2.webp)
![horizon band 2](./horizon-band-2.webp)

Largest runs: gap 26–126° (7.94°); floating 136–236°; overshoot 136–236° (14.037°); gap 304–312° (1.56°); gap 244–248° (3.91°); gap 264–266° (2.06°); gap 268–270° (2.15°)

## Matched viewpoints (fidelity, detail, richness)

| Viewpoint | Licence | Colour distance | Edge density render / photo | Palette bins render / photo | Skyline IoU |
| --- | --- | --- | --- | --- | --- |
| [panoramax-005e2eee](https://api.panoramax.xyz/#focus=pic&pic=005e2eee-1b37-43c8-9480-c97d10e2ab06) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-15fe5792](https://api.panoramax.xyz/#focus=pic&pic=15fe5792-e07d-44c3-82dd-fd95d356443f) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-58269fe2](https://api.panoramax.xyz/#focus=pic&pic=58269fe2-1686-4539-9fc6-3f50bc0b7d73) | CC-BY-SA-4.0 | 0.917 | 0.204 / 0.246 (0.83×) | 7 / 16 | 0.814 |
| [panoramax-3183f856](https://api.panoramax.xyz/#focus=pic&pic=3183f856-b609-495a-a93f-51f0cfe52c28) | CC-BY-SA-4.0 | 0.612 | 0.177 / 0.384 (0.46×) | 4 / 11 | 0.765 |
| [panoramax-5fb8c308](https://api.panoramax.xyz/#focus=pic&pic=5fb8c308-4bce-451a-b742-92187c986876) | CC-BY-SA-4.0 | 0.919 | 0.214 / 0.339 (0.63×) | 5 / 14 | 0.815 |
| [panoramax-e19d1eaf](https://api.panoramax.xyz/#focus=pic&pic=e19d1eaf-19b4-4109-9db6-8ada7a9c4e25) | CC-BY-SA-4.0 | 0.934 | 0.17 / 0.299 (0.57×) | 6 / 13 | 0.798 |
| [panoramax-bacac31f](https://api.panoramax.xyz/#focus=pic&pic=bacac31f-ff10-4d79-8797-177570649179) | CC-BY-SA-4.0 | 0.858 | 0.189 / 0.334 (0.57×) | 4 / 18 | 0.786 |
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
| platform (stationKits) | 0.535 | 0.402 | null | 5 |
| arrive (stationKits) | 45.244 | 0.312 | 0.068 | 5 |
| depart (stationKits) | 43.771 | 0.153 | 0.032 | 4 |
| exterior (stationKits) | 73.007 | 0.346 | 0.126 | 6 |
| aerial (stationKits) | 93.587 | 0.338 | 0.012 | 3 |

Materials in the scene near the stop (largest first): stationKits/StationKitFacadeNear 153k tris, 16425 per instance × 16, maps: none; stationKits/StationKitFacadeFar 57k tris, 18784 per instance × 4, maps: none; stationKits/StationKitFacade 42k tris, 36554 per instance × 3, maps: none; ConcentricTerrainSystem/MeshStandardNodeMaterial 40k tris, 20000 per instance × 2, maps: normalMap, colorNode, normalNode, roughnessNode; stationKits/StationKitRoad 39k tris, 39494 per instance × 1, maps: none; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 324 per instance × 91, maps: normalMap, roughnessMap; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 12 per instance × 2432, maps: map, normalMap, roughnessMap; PooledRailRibbon/MeshStandardNodeMaterial 19k tris, 15288 per instance × 2, maps: normalMap, colorNode, roughnessNode

## Performance (3 runs; mean ± spread = max − min over runs)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |
| platform | 788k ± 0k (788k) | 156 | 45.14 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| arrive | 696k ± 0k (696k) | 189 | 45.13 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| depart | 585k ± 0k (585k) | 134 | 45.23 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| exterior | 550k ± 0k (550k) | 112 | 45.11 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| skyline | 626k ± 0k (626k) | 150 | 45.12 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| top-2km | 480k ± 0k (480k) | 113 | 45.26 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| aerial | 573k ± 0k (573k) | 124 | 45.13 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| horizon-0 | 572k ± 0k (572k) | 125 | 45 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| horizon-90 | 572k ± 0k (572k) | 124 | 45 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-180 | 566k ± 0k (566k) | 125 | 45.12 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-270 | 570k ± 0k (570k) | 125 | 45.2 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |

Approach: approach worst120 1270192, mean 743905, 45 fps, slow 0, draws 206; dwell worst120 688084, mean 688050, 45.01 fps, slow 0, draws 192; depart worst120 1313555, mean 719889, 45.01 fps, slow 0, draws 193

Budgets: pass, initial JS 548.5 KB gzip. Console/page errors: 0. Stability tests: pass.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.17 | 1.17, 1.67, 1.08 | 4 | 1 |
| detail | 1.17 | 1.17, 1.25, 1.08 | 4 | 1 |
| richness | 1.17 | 1.17, 1.25, 0.67 | 4 | 1 |
| material | 1.17 | 1.17, 1.33, 1.17 | 4 | 1 |
| completeness | 1.42 | 1.42, 2.08, 1.17 | 4 | 1 |
