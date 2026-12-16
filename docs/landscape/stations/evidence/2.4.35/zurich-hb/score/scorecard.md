# Landscape scorecard: Zürich HB (`zurich-hb`), v2.4.35

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 11 levels; merge blocked by: performance.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | – | station building footprint IoU 0.82 against OSM (pass ≥ 0.85); colour palette distance to matched photos 0.48 (≤ 0.30 to pass) |
| Detail by view distance | **–** | 3 | – | – | – |
| Richness | **3** | 0 | – | – | colour variety 0.59 × the matched photos (palette bins) |
| Material and light | **–** | 3 | – | – | – |
| Roads against the OSM network | **0** | 3 | 0 | – | traffic signals missing at signalised junctions (scene 0 signals): 0 % present of 168 in OSM; tram tracks: 0 % of 74.67 km of OSM tram line drawn |
| Completeness and correctness (blocks merge) | **4** | 0 | 4 | – | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **2** | 1 | 2 | – | city approach (wien-hbf, Austria): 1 frames over 100 ms |

## Top causes (largest gap first)

1. **roads** (caps at 0, −3): traffic signals missing at signalised junctions (scene 0 signals): 0 % present of 168 in OSM
2. **roads** (caps at 0, −3): tram tracks: 0 % of 74.67 km of OSM tram line drawn
3. **roads** (caps at 1, −2): junctions not one surface within 500 m: 38.83 % of 103 simple junctions (notched corners, missing junction fill 32.04 %; markings running through 16.5 %)

Other causes: roads ≤ 1: patchy road pieces within 2000 m: 190 gaps where OSM is continuous (4 on bridges; 0.74 per km, 380 dangling ends); performance ≤ 2: city approach (wien-hbf, Austria): 1 frames over 100 ms; roads ≤ 2: painted crossings within 500 m: 72 % present of 74 in OSM; roads ≤ 2: road widths within 500 m 25.78 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median; roads ≤ 2: road widths within 2000 m 25.25 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median; roads ≤ 2: road centrelines within 2000 m sit 4.86 m (p90) off OSM (limit 4 m); roads ≤ 2: patchy road pieces within 500 m: 6 gaps where OSM is continuous (0 on bridges; 0.41 per km, 12 dangling ends); fidelity ≤ 2: colour palette distance to matched photos 0.48 (≤ 0.30 to pass); roads ≤ 2: 2370 of 2902 OSM junctions within 2000 m have a scene junction within 12 m (82 %); roads ≤ 2: 170 of 191 OSM junctions within 500 m have a scene junction within 12 m (89 %); fidelity ≤ 2: station building footprint IoU 0.82 against OSM (pass ≥ 0.85)

## Horizon sweep (completeness)

Level camera 25 m above the stop, 12 headings, compared with the card's OSM skyline (`rings.skyline`, 2° bins). Band present in 98.889 % of bearings; open sky where OSM has hills or a skyline 0.556 %; band standing ≥ 1.5° above the OSM skyline 1.111 %; band hanging ≥ 1° above the ground line 0 %; holes 0 %; band profile RMS 0.452° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.

![horizon sweep 1](./horizon-sweep-1.webp)
![horizon band 1](./horizon-band-1.webp)
![horizon sweep 2](./horizon-sweep-2.webp)
![horizon band 2](./horizon-band-2.webp)

Largest runs: overshoot 296–300° (2.887°); gap 230–232° (7.5°)

## Roads (OSM street channel against top-down renders)

Top-down street-only renders (`stationRoads` isolation) against the OSM street graph drawn at its tagged or class width in the same screen; rules in `scripts/lib/landscapeScore.mjs` (`scoreRoads`).

| Zone | IoU | Recall / precision | Centreline error median / p90 | Junctions matched (OSM, scene) | Gaps (on bridges) per km | Parts scene / OSM |
| --- | --- | --- | --- | --- | --- | --- |
| inner (500 m) | 0.72 | 0.87 / 0.81 | 0.47 / 2.84 m | 170 of 191 (scene 173) | 6 (0), 0.41 / km | 11 / 14 |
| outer (2000 m) | 0.66 | 0.86 / 0.75 | 1.21 / 4.86 m | 2370 of 2902 (scene 2399) | 186 (4), 0.74 / km | 113 / 131 |

Width by class within 500 m (median per way, 322 ways): scene major – m, tertiary 8.53 m, minor 6.4 m; OSM – / 6.5 / 6 m. tertiary to minor: scene ×1.33, OSM ×1.08; median width error 25.78 %.

Width by class within 2000 m (median per way, 3894 ways): scene major 19.44 m, tertiary 10.93 m, minor 7.29 m; OSM 6.5 / 6.5 / 6 m. major to minor: scene ×2.67, OSM ×1.08; median width error 25.25 %.

Junction surfaces within 500 m (103 simple junctions): notched corners 32.04 %, markings running through 16.5 %, either 38.83 % (median fill 0.99).

Street furniture: traffic signals OSM 514 nodes at 168 junctions, scene 0; painted crossings within 500 m OSM 74, scene 53; tram OSM 74.67 km, scene covers 0 %; bus stops OSM 132, tram stops OSM 186. Scene street props: lamps 600, cars 350, bollards 72.

![roads top-down, 500 m](./roads-topdown-inner.webp)
![roads top-down, 2 km](./roads-topdown-outer.webp)

_Street data © OpenStreetMap contributors, ODbL 1.0 (docs/landscape/stations/streets)._

## Matched viewpoints (fidelity, detail, richness)

| Viewpoint | Licence | Colour distance | Edge density render / photo | Palette bins render / photo | Skyline IoU |
| --- | --- | --- | --- | --- | --- |
| [panoramax-005e2eee](https://api.panoramax.xyz/#focus=pic&pic=005e2eee-1b37-43c8-9480-c97d10e2ab06) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-15fe5792](https://api.panoramax.xyz/#focus=pic&pic=15fe5792-e07d-44c3-82dd-fd95d356443f) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-58269fe2](https://api.panoramax.xyz/#focus=pic&pic=58269fe2-1686-4539-9fc6-3f50bc0b7d73) | CC-BY-SA-4.0 | 0.586 | 0.226 / 0.246 (0.92×) | 9 / 16 | 0.784 |
| [panoramax-3183f856](https://api.panoramax.xyz/#focus=pic&pic=3183f856-b609-495a-a93f-51f0cfe52c28) | CC-BY-SA-4.0 | 0.414 | 0.248 / 0.384 (0.65×) | 9 / 11 | 0.762 |
| [panoramax-5fb8c308](https://api.panoramax.xyz/#focus=pic&pic=5fb8c308-4bce-451a-b742-92187c986876) | CC-BY-SA-4.0 | 0.502 | 0.268 / 0.339 (0.79×) | 9 / 14 | 0.825 |
| [panoramax-e19d1eaf](https://api.panoramax.xyz/#focus=pic&pic=e19d1eaf-19b4-4109-9db6-8ada7a9c4e25) | CC-BY-SA-4.0 | 0.423 | 0.22 / 0.299 (0.74×) | 7 / 13 | 0.818 |
| [panoramax-bacac31f](https://api.panoramax.xyz/#focus=pic&pic=bacac31f-ff10-4d79-8797-177570649179) | CC-BY-SA-4.0 | 0.45 | 0.236 / 0.334 (0.71×) | 7 / 18 | 0.793 |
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
| platform (stationKits) | 0.835 | 0.388 | null | 4 |
| arrive (stationKits) | 43.883 | 0.364 | 0.058 | 6 |
| depart (stationKits) | 42.46 | 0.356 | 0.102 | 4 |
| exterior (stationKits) | 66.887 | 0.275 | 0.074 | 7 |
| aerial (stationKits) | 92.088 | 0.401 | 0.013 | 5 |

Materials in the scene near the stop (largest first): stationKits/StationKitFacadeNear 153k tris, 16425 per instance × 16, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitFacadeFar 57k tris, 18810 per instance × 4, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitRoad 41k tris, 40592 per instance × 1, maps: colorNode, roughnessNode; ConcentricTerrainSystem/MeshStandardNodeMaterial 40k tris, 20000 per instance × 2, maps: normalMap, colorNode, normalNode, roughnessNode; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 12 per instance × 2432, maps: map, normalMap, roughnessMap; PooledCorridorProps/MeshStandardNodeMaterial 28k tris, 324 per instance × 85, maps: normalMap, roughnessMap; stationKits/StationKitStreetProps 22k tris, 36 per instance × 600, maps: colorNode, roughnessNode; stationKits/StationKitStreetProps 20k tris, 56 per instance × 350, maps: colorNode, roughnessNode

## Performance: frame-time stability on the route run

Each segment rides 40 s in real time at the 45 fps cap after a rebuild (approach segments ride to the stop). Held = share of 1 s windows at >= 43 fps; hitch = a frame over 50 ms.

| Segment | Station | Country | fps | Held | p95 ms | p99 ms | max ms | Hitches | Level | Max tris / draws (diagnostic) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| dense city | zurich-hb | Switzerland | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 623k / 175 |
| mountains | sargans | Switzerland | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1113k / 177 |
| station approach | innsbruck-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 865k / 208 |
| open country | linz-hbf | Austria | 44.99 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1063k / 182 |
| city approach | wien-hbf | Austria | 44.87 | 99 % | 33.4 | 33.4 | 366.7 | 1 | 2 | 729k / 197 |
| border plain | wien-hbf | Austria | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1004k / 184 |

### Render load at the station shots (diagnostic, not scored; 3 runs, mean ± spread)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |
| platform | 1938k ± 0k (1938k) | 169 | 45.27 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| arrive | 724k ± 0k (724k) | 193 | 45.26 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| depart | 604k ± 0k (604k) | 139 | 45.25 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| exterior | 1270k ± 0k (1270k) | 131 | 45.25 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| skyline | 620k ± 0k (620k) | 154 | 45.26 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| top-2km | 1917k ± 0k (1917k) | 140 | 45.27 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| aerial | 2004k ± 0k (2004k) | 150 | 45.27 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-0 | 2000k ± 0k (2000k) | 152 | 45.27 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-90 | 2003k ± 0k (2003k) | 151 | 45.25 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-180 | 2001k ± 0k (2001k) | 152 | 45.26 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| horizon-270 | 1996k ± 0k (1996k) | 151 | 45.25 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |

Approach: approach worst120 1098699, mean 744961, 45 fps, slow 0, draws 205; dwell worst120 700948, mean 700891, 45.01 fps, slow 0, draws 194; depart worst120 1002981, mean 622708, 45 fps, slow 0, draws 200

Budgets: pass, initial JS 533.5 KB gzip. Console/page errors: 0. Stability tests: pass.
