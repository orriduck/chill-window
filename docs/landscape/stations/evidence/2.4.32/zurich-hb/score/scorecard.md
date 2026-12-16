# Landscape scorecard: Zürich HB (`zurich-hb`), v2.4.32

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 13 levels; merge blocked by: performance.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | – | station building footprint IoU 0.42 against OSM (pass ≥ 0.85); colour palette distance to matched photos 0.47 (≤ 0.30 to pass) |
| Detail by view distance | **–** | 3 | – | – | – |
| Richness | **3** | 0 | – | – | colour variety 0.59 × the matched photos (palette bins) |
| Material and light | **–** | 3 | – | – | – |
| Roads against the OSM network | **0** | 3 | 0 | – | traffic signals missing at signalised junctions (scene 0 signals): 0 % present of 168 in OSM; tram tracks: 0 % of 74.67 km of OSM tram line drawn |
| Completeness and correctness (blocks merge) | **4** | 0 | 4 | – | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **0** | 3 | 0 | – | aerial: triangles 2.39 × the limit; horizon-0: triangles 2.39 × the limit; horizon-90: triangles 2.38 × the limit |

## Top causes (largest gap first)

1. **performance** (caps at 0, −3): aerial: triangles 2.39 × the limit
2. **performance** (caps at 0, −3): horizon-0: triangles 2.39 × the limit
3. **performance** (caps at 0, −3): horizon-90: triangles 2.38 × the limit

Other causes: roads ≤ 0: traffic signals missing at signalised junctions (scene 0 signals): 0 % present of 168 in OSM; roads ≤ 0: tram tracks: 0 % of 74.67 km of OSM tram line drawn; roads ≤ 1: junctions not one surface within 500 m: 38 % of 150 simple junctions (notched corners, missing junction fill 32 %; markings running through 15.33 %); roads ≤ 1: patchy road pieces within 2000 m: 231 gaps where OSM is continuous (5 on bridges; 0.74 per km, 462 dangling ends); performance ≤ 2: approach run, depart phase: 120-frame mean 1280641 triangles > 850000; fidelity ≤ 2: station building footprint IoU 0.42 against OSM (pass ≥ 0.85); roads ≤ 2: painted crossings within 500 m: 70 % present of 124 in OSM; performance ≤ 2: approach run, approach phase: 120-frame mean 1101691 triangles > 850000; roads ≤ 2: road widths within 500 m 28.91 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median; roads ≤ 2: road centrelines within 2000 m sit 4.45 m (p90) off OSM (limit 4 m); roads ≤ 2: patchy road pieces within 500 m: 9 gaps where OSM is continuous (1 on bridges; 0.41 per km, 18 dangling ends); roads ≤ 2: 2359 of 2902 OSM junctions within 2000 m have a scene junction within 12 m (81 %); fidelity ≤ 2: colour palette distance to matched photos 0.47 (≤ 0.30 to pass); roads ≤ 2: 166 of 191 OSM junctions within 500 m have a scene junction within 12 m (87 %)

## Horizon sweep (completeness)

Level camera 25 m above the stop, 12 headings, compared with the card's OSM skyline (`rings.skyline`, 2° bins). Band present in 98.889 % of bearings; open sky where OSM has hills or a skyline 0.556 %; band standing ≥ 1.5° above the OSM skyline 1.111 %; band hanging ≥ 1° above the ground line 0 %; holes 0.556 %; band profile RMS 0.453° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.

![horizon sweep 1](./horizon-sweep-1.webp)
![horizon band 1](./horizon-band-1.webp)
![horizon sweep 2](./horizon-sweep-2.webp)
![horizon band 2](./horizon-band-2.webp)

Largest runs: overshoot 296–300° (2.887°); gap 230–232° (7.5°); holes 140–142°

## Roads (OSM street channel against top-down renders)

Top-down street-only renders (`stationRoads` isolation) against the OSM street graph drawn at its tagged or class width in the same screen; rules in `scripts/lib/landscapeScore.mjs` (`scoreRoads`).

| Zone | IoU | Recall / precision | Centreline error median / p90 | Junctions matched (OSM, scene) | Gaps (on bridges) per km | Parts scene / OSM |
| --- | --- | --- | --- | --- | --- | --- |
| inner (500 m) | 0.71 | 0.85 / 0.81 | 0.47 / 3.44 m | 166 of 191 (scene 173) | 8 (1), 0.41 / km | 16 / 21 |
| outer (2000 m) | 0.66 | 0.85 / 0.75 | 1.21 / 4.45 m | 2359 of 2902 (scene 2399) | 226 (5), 0.74 / km | 132 / 148 |

Width by class within 500 m (median per way, 463 ways): scene major – m, tertiary 8.53 m, minor 6.4 m; OSM – / 6.5 / 6 m. tertiary to minor: scene ×1.33, OSM ×1.08; median width error 28.91 %.

Width by class within 2000 m (median per way, 4584 ways): scene major 18.22 m, tertiary 10.93 m, minor 7.29 m; OSM 6.5 / 6.5 / 6 m. major to minor: scene ×2.5, OSM ×1.08; median width error 21.47 %.

Junction surfaces within 500 m (150 simple junctions): notched corners 32 %, markings running through 15.33 %, either 38 % (median fill 0.99).

Street furniture: traffic signals OSM 514 nodes at 168 junctions, scene 0; painted crossings within 500 m OSM 124, scene 87; tram OSM 74.67 km, scene covers 0 %; bus stops OSM 132, tram stops OSM 186. Scene street props: lamps 600, cars 350, bollards 72.

![roads top-down, 500 m](./roads-topdown-inner.webp)
![roads top-down, 2 km](./roads-topdown-outer.webp)

_Street data © OpenStreetMap contributors, ODbL 1.0 (docs/landscape/stations/streets)._

## Matched viewpoints (fidelity, detail, richness)

| Viewpoint | Licence | Colour distance | Edge density render / photo | Palette bins render / photo | Skyline IoU |
| --- | --- | --- | --- | --- | --- |
| [panoramax-005e2eee](https://api.panoramax.xyz/#focus=pic&pic=005e2eee-1b37-43c8-9480-c97d10e2ab06) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-15fe5792](https://api.panoramax.xyz/#focus=pic&pic=15fe5792-e07d-44c3-82dd-fd95d356443f) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-58269fe2](https://api.panoramax.xyz/#focus=pic&pic=58269fe2-1686-4539-9fc6-3f50bc0b7d73) | CC-BY-SA-4.0 | 0.585 | 0.246 / 0.246 (1×) | 9 / 16 | 0.767 |
| [panoramax-3183f856](https://api.panoramax.xyz/#focus=pic&pic=3183f856-b609-495a-a93f-51f0cfe52c28) | CC-BY-SA-4.0 | 0.412 | 0.247 / 0.384 (0.64×) | 9 / 11 | 0.764 |
| [panoramax-5fb8c308](https://api.panoramax.xyz/#focus=pic&pic=5fb8c308-4bce-451a-b742-92187c986876) | CC-BY-SA-4.0 | 0.5 | 0.286 / 0.339 (0.84×) | 9 / 14 | 0.794 |
| [panoramax-e19d1eaf](https://api.panoramax.xyz/#focus=pic&pic=e19d1eaf-19b4-4109-9db6-8ada7a9c4e25) | CC-BY-SA-4.0 | 0.423 | 0.217 / 0.299 (0.73×) | 7 / 13 | 0.819 |
| [panoramax-bacac31f](https://api.panoramax.xyz/#focus=pic&pic=bacac31f-ff10-4d79-8797-177570649179) | CC-BY-SA-4.0 | 0.45 | 0.241 / 0.334 (0.72×) | 7 / 18 | 0.774 |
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
| platform (stationKits) | 0.854 | 0.431 | null | 4 |
| arrive (stationKits) | 44.028 | 0.312 | 0.077 | 5 |
| depart (stationKits) | 42.999 | 0.199 | 0.026 | 4 |
| exterior (stationKits) | 67.912 | 0.356 | 0.118 | 6 |
| aerial (stationKits) | 91.469 | 0.371 | 0.012 | 4 |

Materials in the scene near the stop (largest first): stationKits/StationKitFacadeNear 153k tris, 16425 per instance × 16, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitFacadeFar 57k tris, 18784 per instance × 4, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitRoad 43k tris, 43034 per instance × 1, maps: colorNode, roughnessNode; ConcentricTerrainSystem/MeshStandardNodeMaterial 40k tris, 20000 per instance × 2, maps: normalMap, colorNode, normalNode, roughnessNode; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 324 per instance × 91, maps: normalMap, roughnessMap; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 12 per instance × 2432, maps: map, normalMap, roughnessMap; stationKits/StationKitStreetProps 22k tris, 36 per instance × 600, maps: colorNode, roughnessNode; stationKits/StationKitStreetProps 20k tris, 56 per instance × 350, maps: colorNode, roughnessNode

## Performance (3 runs; mean ± spread = max − min over runs)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |
| platform | 1954k ± 0k (1954k) | 166 | 45.13 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| arrive | 723k ± 0k (723k) | 191 | 45.02 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| depart | 617k ± 0k (617k) | 140 | 45.3 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| exterior | 1294k ± 0k (1294k) | 131 | 44.98 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| skyline | 658k ± 0k (658k) | 152 | 45 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| top-2km | 1937k ± 0k (1937k) | 140 | 45.13 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| aerial | 2029k ± 0k (2029k) | 151 | 45.01 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| horizon-0 | 2027k ± 0k (2027k) | 152 | 45.16 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-90 | 2027k ± 0k (2027k) | 151 | 45.24 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-180 | 2020k ± 0k (2020k) | 155 | 45.02 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-270 | 2025k ± 0k (2025k) | 152 | 45.1 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |

Approach: approach worst120 1101691, mean 750193, 45 fps, slow 0, draws 205; dwell worst120 717327, mean 717156, 45.01 fps, slow 0, draws 194; depart worst120 1280641, mean 748832, 45 fps, slow 0, draws 209

Budgets: pass, initial JS 531.6 KB gzip. Console/page errors: 0. Stability tests: pass.
