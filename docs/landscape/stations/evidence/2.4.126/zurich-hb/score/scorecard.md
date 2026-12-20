# Landscape scorecard: Zürich HB (`zurich-hb`), v2.4.126

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 16 levels; merge blocked by: completeness, performance, roads (regressed), performance (regressed).

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | – | layout not measured (run verify:stations --layout); far skyline and terrain silhouette (band) off the OSM profile by 2.576° RMS (V3 ring D: ≤ 0.3°); colour palette distance to matched photos 0.54 (≤ 0.30 to pass) |
| Detail by view distance | **–** | 3 | – | – | – |
| Richness | **–** | 3 | – | – | – |
| Material and light | **–** | 3 | – | – | – |
| Roads against the OSM network | **0** | 3 | 0 | – | patchy road pieces within 500 m: 100 gaps where OSM is continuous (0 on bridges; 6.58 per km, 200 dangling ends); junctions not one surface within 500 m: 51.89 % of 106 simple junctions (notched corners, missing junction fill 45.28 %; markings running through 14.15 %) |
| Completeness and correctness (blocks merge) | **2** | 1 | 2 | – | horizon band over the 360° sweep: sky through holes in the band in 13.889 % (88–136°, 320–322°) |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **1** | 2 | 1 | – | mountains (sargans, Switzerland): 0 % of seconds at >= 43 fps; open country (linz-hbf, Austria): 0 % of seconds at >= 43 fps; city approach (wien-hbf, Austria): 0 % of seconds at >= 43 fps |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **performance** (caps at 1, −2; frame: route 100 %, seat 100 %, rank 2): mountains (sargans, Switzerland): 0 % of seconds at >= 43 fps
2. **performance** (caps at 1, −2; frame: route 100 %, seat 100 %, rank 2): open country (linz-hbf, Austria): 0 % of seconds at >= 43 fps
3. **performance** (caps at 1, −2; frame: route 100 %, seat 100 %, rank 2): city approach (wien-hbf, Austria): 0 % of seconds at >= 43 fps

Other causes: fidelity ≤ 2: layout not measured (run verify:stations --layout); fidelity ≤ 2: colour palette distance to matched photos 0.54 (≤ 0.30 to pass); fidelity ≤ 2: far skyline and terrain silhouette (band) off the OSM profile by 2.576° RMS (V3 ring D: ≤ 0.3°); completeness ≤ 2: horizon band over the 360° sweep: sky through holes in the band in 13.889 % (88–136°, 320–322°); roads ≤ 0: patchy road pieces within 500 m: 100 gaps where OSM is continuous (0 on bridges; 6.58 per km, 200 dangling ends); roads ≤ 0: junctions not one surface within 500 m: 51.89 % of 106 simple junctions (notched corners, missing junction fill 45.28 %; markings running through 14.15 %); roads ≤ 1: patchy road pieces within 2000 m: 205 gaps where OSM is continuous (5 on bridges; 0.89 per km, 410 dangling ends); roads ≤ 2: road widths within 500 m 31.24 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median; roads ≤ 2: painted crossings within 500 m: 70 % present of 74 in OSM; roads ≤ 2: road centrelines within 2000 m sit 4.85 m (p90) off OSM (limit 4 m); roads ≤ 2: 163 of 198 OSM junctions within 500 m have a scene junction within 12 m (82 %); roads ≤ 2: 2375 of 2909 OSM junctions within 2000 m have a scene junction within 12 m (82 %)

## Horizon sweep (completeness)

Level camera 25 m above the stop, 12 headings, compared with the card's OSM skyline (`rings.skyline`, 2° bins). Band present in 98.889 % of bearings; open sky where OSM has hills or a skyline 0 %; band standing ≥ 1.5° above the OSM skyline 7.222 %; band hanging ≥ 1° above the ground line 0 %; holes 13.889 %; band profile RMS 2.576° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.

![horizon sweep 1](./horizon-sweep-1.webp)
![horizon band 1](./horizon-band-1.webp)
![horizon sweep 2](./horizon-sweep-2.webp)
![horizon band 2](./horizon-band-2.webp)

Largest runs: holes 88–136°; overshoot 104–120° (11.317°); overshoot 90–96° (10.271°); overshoot 296–300° (2.887°); holes 320–322°

## Roads (OSM street channel against top-down renders)

Top-down street-only renders (`stationRoads` isolation) against the OSM street graph drawn at its tagged or class width in the same screen; rules in `scripts/lib/landscapeScore.mjs` (`scoreRoads`).

| Zone | IoU | Recall / precision | Centreline error median / p90 | Junctions matched (OSM, scene) | Gaps (on bridges) per km | Parts scene / OSM |
| --- | --- | --- | --- | --- | --- | --- |
| inner (500 m) | 0.63 | 0.75 / 0.81 | 0.83 / 3.91 m | 163 of 198 (scene 179) | 100 (0), 6.58 / km | 12 / 15 |
| outer (2000 m) | 0.66 | 0.85 / 0.75 | 1.21 / 4.85 m | 2375 of 2909 (scene 2405) | 200 (5), 0.89 / km | 112 / 117 |

Width by class within 500 m (median per way, 310 ways): scene major – m, tertiary 8.53 m, minor 6.4 m; OSM – / 6.5 / 6 m. tertiary to minor: scene ×1.33, OSM ×1.08; median width error 31.24 %.

Width by class within 2000 m (median per way, 3484 ways): scene major 19.43 m, tertiary 10.92 m, minor 7.29 m; OSM 6.5 / 6.5 / 6 m. major to minor: scene ×2.67, OSM ×1.08; median width error 21.55 %.

Junction surfaces within 500 m (106 simple junctions): notched corners 45.28 %, markings running through 14.15 %, either 51.89 % (median fill 0.95).

Street furniture: traffic signals OSM 514 nodes at 168 junctions, scene 507; painted crossings within 500 m OSM 74, scene 52; tram OSM 74.67 km, scene covers 100 %; bus stops OSM 132, tram stops OSM 186. Scene street props: lamps 600, cars 350, bollards 72, signals 507.

![roads top-down, 500 m](./roads-topdown-inner.webp)
![roads top-down, 2 km](./roads-topdown-outer.webp)

_Street data © OpenStreetMap contributors, ODbL 1.0 (docs/landscape/stations/streets)._

## Matched viewpoints (fidelity, detail, richness)

| Viewpoint | Licence | Colour distance | Edge density render / photo | Palette bins render / photo | Skyline IoU |
| --- | --- | --- | --- | --- | --- |
| [panoramax-005e2eee](https://api.panoramax.xyz/#focus=pic&pic=005e2eee-1b37-43c8-9480-c97d10e2ab06) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-15fe5792](https://api.panoramax.xyz/#focus=pic&pic=15fe5792-e07d-44c3-82dd-fd95d356443f) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-58269fe2](https://api.panoramax.xyz/#focus=pic&pic=58269fe2-1686-4539-9fc6-3f50bc0b7d73) | CC-BY-SA-4.0 | 0.473 | 0.184 / 0.246 (0.75×) | 11 / 16 | 0.885 |
| [panoramax-3183f856](https://api.panoramax.xyz/#focus=pic&pic=3183f856-b609-495a-a93f-51f0cfe52c28) | CC-BY-SA-4.0 | 0.648 | 0.482 / 0.384 (1.26×) | 15 / 11 | 0.783 |
| [panoramax-5fb8c308](https://api.panoramax.xyz/#focus=pic&pic=5fb8c308-4bce-451a-b742-92187c986876) | CC-BY-SA-4.0 | 0.379 | 0.202 / 0.339 (0.6×) | 8 / 14 | 0.958 |
| [panoramax-e19d1eaf](https://api.panoramax.xyz/#focus=pic&pic=e19d1eaf-19b4-4109-9db6-8ada7a9c4e25) | CC-BY-SA-4.0 | 0.796 | 0.227 / 0.299 (0.76×) | 10 / 13 | 0.775 |
| [panoramax-bacac31f](https://api.panoramax.xyz/#focus=pic&pic=bacac31f-ff10-4d79-8797-177570649179) | CC-BY-SA-4.0 | 0.421 | 0.235 / 0.334 (0.7×) | 9 / 18 | 0.841 |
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
| arrive (stationKits) | 10.431 | 0.274 | null | 6 |
| depart (stationKits) | 35.974 | 0.456 | 0.088 | 8 |
| exterior (stationKits) | 74.379 | 0.286 | 0.037 | 8 |
| aerial (stationKits) | 91.534 | 0.428 | 0.015 | 7 |

Materials in the scene near the stop (largest first): stationKits/StationKitRoad 253k tris, 137406 per instance × 3, maps: colorNode, roughnessNode; stationKits/StationKitFacadeNear 191k tris, 50341 per instance × 7, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitFacadeFar 140k tris, 22916 per instance × 15, maps: colorNode, normalNode, roughnessNode, emissiveNode; ForestLodSystem/tree.js bark 127k tris, 6600 per instance × 36, maps: map, normalMap, colorNode, normalNode, roughnessNode; ForestLodSystem/tree.js leaves 101k tris, 6912 per instance × 36, maps: map, colorNode; ConcentricTerrainSystem/MeshStandardNodeMaterial 100k tris, 80000 per instance × 2, maps: normalMap, colorNode, normalNode, roughnessNode; stationKits/StationKitStreetProps 40k tris, 36 per instance × 1107, maps: colorNode, roughnessNode; PooledCorridorProps/TrackSleeperConcrete 38k tris, 12 per instance × 3200, maps: map, normalMap, roughnessMap

## Performance: frame-time stability on the route run

Each segment rides 40 s in real time at the 45 fps cap after a rebuild (approach segments ride to the stop). Held = share of 1 s windows at >= 43 fps; hitch = a frame over 50 ms.

| Segment | Station | Country | fps | Held | p95 ms | p99 ms | max ms | Hitches | Level | Max tris / draws (diagnostic) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| dense city | zurich-hb | Switzerland | 44.55 | 90 % | 33.4 | 33.4 | 66.7 | 1 | 2 | 952k / 178 |
| mountains | sargans | Switzerland | 28.84 | 0 % | 50.1 | 66.7 | 99.9 | 83 | 1 | 957k / 169 |
| station approach | innsbruck-hbf | Austria | 44.84 | 97 % | 33.4 | 33.4 | 66.7 | 4 | 2 | 970k / 203 |
| open country | linz-hbf | Austria | 26.65 | 0 % | 66.6 | 83.3 | 100 | 123 | 1 | 1064k / 175 |
| city approach | wien-hbf | Austria | 36.13 | 0 % | 50 | 50.1 | 83.4 | 89 | 1 | 784k / 190 |
| border plain | wien-hbf | Austria | 29.53 | 0 % | 50.1 | 66.7 | 100.1 | 67 | 1 | 1086k / 171 |

### Render load at the station shots (diagnostic, not scored; 1 run, mean ± spread)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |
| arrive | 1058k ± 0k (1058k) | 188 | 33.43 | 29.86 ± 0 | 50 ± 0 | 83.3 |
| depart | 892k ± 0k (892k) | 134 | 35.19 | 28.33 ± 0 | 50 ± 0 | 50.1 |
| exterior | 864k ± 0k (864k) | 86 | 25.45 | 39.17 ± 0 | 66.6 ± 0 | 66.7 |
| skyline | 1044k ± 0k (1044k) | 164 | 36.95 | 27.08 ± 0 | 50 ± 0 | 66.7 |
| top-2km | 2168k ± 0k (2168k) | 136 | 45.3 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| aerial | 2329k ± 0k (2329k) | 142 | 44.61 | 22.5 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-0 | 2321k ± 0k (2321k) | 134 | 45.14 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| horizon-90 | 1793k ± 0k (1793k) | 123 | 45.22 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-180 | 2364k ± 0k (2364k) | 144 | 45.23 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-270 | 1824k ± 0k (1824k) | 129 | 45.13 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |

Budgets: pass, initial JS 541.9 KB gzip. Console/page errors: 0. Stability tests: pass.
