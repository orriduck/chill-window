# Landscape scorecard: Zürich HB (`zurich-hb`), v2.4.68

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 11 levels; merge blocked by: completeness, fidelity (regressed), detail (regressed), roads (regressed).

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **1** | 2 | – | 1 (1) | – |
| Detail by view distance | **1** | 2 | – | 1 (1) | – |
| Richness | **1** | 2 | – | 1 (1) | – |
| Material and light | **1** | 2 | – | 1 (1) | – |
| Roads against the OSM network | **1** | 2 | 1 | 2 (1) | patchy road pieces within 500 m: 10 gaps where OSM is continuous (0 on bridges; 0.68 per km, 20 dangling ends); junctions not one surface within 500 m: 41.75 % of 103 simple junctions (notched corners, missing junction fill 34.95 %; markings running through 17.48 %); patchy road pieces within 2000 m: 239 gaps where OSM is continuous (5 on bridges; 0.93 per km, 478 dangling ends) |
| Completeness and correctness (blocks merge) | **2** | 1 | 4 | 2 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **detail/richness/material/completeness** (caps at 1, −2; near-ground: route 29 %, seat 19 %, rank 0.578): judges name near-ground in 6 note clauses, e.g. "item-06: The foreground is an empty flat beige plain with no tracks visible beside the train"
2. **fidelity** (caps at 2, −1; far-terrain + near-ground + track + trees + buildings + roads + water + station: route 44 %, seat 46 %, rank 0.439): colour palette distance to matched photos 0.45 (≤ 0.30 to pass)
3. **detail/richness/material/completeness** (caps at 1, −2; trees: route 14 %, seat 26 %, rank 0.29): judges name trees in 2 note clauses, e.g. "item-11: lollipop trees."

Other causes: detail/richness/material/completeness ≤ 1: judges name buildings in 46 note clauses, e.g. "item-01: museum is a pale generic block with cone spires."; detail/richness/material/completeness ≤ 1: judges name station in 11 note clauses, e.g. "item-03: the platform is warm wood planks"; detail/richness/material/completeness ≤ 1: judges name roads in 9 note clauses, e.g. "item-01: the big dark station roof over the street is missing"; detail/richness/material/completeness ≤ 1: judges name water in 8 note clauses, e.g. "item-01: Render has water/teal surface where the station hall overhang"; roads ≤ 1: patchy road pieces within 2000 m: 239 gaps where OSM is continuous (5 on bridges; 0.93 per km, 478 dangling ends); roads ≤ 1: junctions not one surface within 500 m: 41.75 % of 103 simple junctions (notched corners, missing junction fill 34.95 %; markings running through 17.48 %); roads ≤ 1: patchy road pieces within 500 m: 10 gaps where OSM is continuous (0 on bridges; 0.68 per km, 20 dangling ends); roads ≤ 2: painted crossings within 500 m: 72 % present of 74 in OSM; roads ≤ 2: road widths within 500 m 25.78 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median; roads ≤ 2: road widths within 2000 m 25.25 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median; roads ≤ 2: road centrelines within 2000 m sit 4.86 m (p90) off OSM (limit 4 m); roads ≤ 2: 2351 of 2902 OSM junctions within 2000 m have a scene junction within 12 m (81 %); roads ≤ 2: 169 of 191 OSM junctions within 500 m have a scene junction within 12 m (88 %)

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
| inner (500 m) | 0.69 | 0.86 / 0.79 | 0.47 / 3.08 m | 169 of 191 (scene 179) | 10 (0), 0.68 / km | 15 / 14 |
| outer (2000 m) | 0.65 | 0.84 / 0.75 | 1.21 / 4.86 m | 2351 of 2902 (scene 2405) | 234 (5), 0.93 / km | 140 / 131 |

Width by class within 500 m (median per way, 321 ways): scene major – m, tertiary 8.53 m, minor 6.4 m; OSM – / 6.5 / 6 m. tertiary to minor: scene ×1.33, OSM ×1.08; median width error 25.78 %.

Width by class within 2000 m (median per way, 3855 ways): scene major 19.44 m, tertiary 10.93 m, minor 7.29 m; OSM 6.5 / 6.5 / 6 m. major to minor: scene ×2.67, OSM ×1.08; median width error 25.25 %.

Junction surfaces within 500 m (103 simple junctions): notched corners 34.95 %, markings running through 17.48 %, either 41.75 % (median fill 0.99).

Street furniture: traffic signals OSM 514 nodes at 168 junctions, scene 509; painted crossings within 500 m OSM 74, scene 53; tram OSM 74.67 km, scene covers 100 %; bus stops OSM 132, tram stops OSM 186. Scene street props: lamps 600, cars 350, bollards 72, signals 509.

![roads top-down, 500 m](./roads-topdown-inner.webp)
![roads top-down, 2 km](./roads-topdown-outer.webp)

_Street data © OpenStreetMap contributors, ODbL 1.0 (docs/landscape/stations/streets)._

## Matched viewpoints (fidelity, detail, richness)

| Viewpoint | Licence | Colour distance | Edge density render / photo | Palette bins render / photo | Skyline IoU |
| --- | --- | --- | --- | --- | --- |
| [panoramax-005e2eee](https://api.panoramax.xyz/#focus=pic&pic=005e2eee-1b37-43c8-9480-c97d10e2ab06) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-15fe5792](https://api.panoramax.xyz/#focus=pic&pic=15fe5792-e07d-44c3-82dd-fd95d356443f) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-58269fe2](https://api.panoramax.xyz/#focus=pic&pic=58269fe2-1686-4539-9fc6-3f50bc0b7d73) | CC-BY-SA-4.0 | 0.501 | 0.24 / 0.246 (0.98×) | 9 / 16 | 0.798 |
| [panoramax-3183f856](https://api.panoramax.xyz/#focus=pic&pic=3183f856-b609-495a-a93f-51f0cfe52c28) | CC-BY-SA-4.0 | 0.546 | 0.267 / 0.384 (0.7×) | 8 / 11 | 0.761 |
| [panoramax-5fb8c308](https://api.panoramax.xyz/#focus=pic&pic=5fb8c308-4bce-451a-b742-92187c986876) | CC-BY-SA-4.0 | 0.449 | 0.289 / 0.339 (0.85×) | 11 / 14 | 0.83 |
| [panoramax-e19d1eaf](https://api.panoramax.xyz/#focus=pic&pic=e19d1eaf-19b4-4109-9db6-8ada7a9c4e25) | CC-BY-SA-4.0 | 0.353 | 0.249 / 0.299 (0.83×) | 8 / 13 | 0.817 |
| [panoramax-bacac31f](https://api.panoramax.xyz/#focus=pic&pic=bacac31f-ff10-4d79-8797-177570649179) | CC-BY-SA-4.0 | 0.414 | 0.261 / 0.334 (0.78×) | 7 / 18 | 0.796 |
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
| platform (stationKits) | 2.131 | 0.428 | null | 4 |
| arrive (stationKits) | 30.856 | 0.324 | 0.067 | 6 |
| depart (stationKits) | 46.094 | 0.276 | 0.096 | 6 |
| exterior (stationKits) | 64.059 | 0.247 | 0.068 | 6 |
| aerial (stationKits) | 90.46 | 0.419 | 0.008 | 6 |

Materials in the scene near the stop (largest first): stationKits/StationKitFacadeNear 151k tris, 41927 per instance × 4, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitRoad 99k tris, 98734 per instance × 1, maps: colorNode, roughnessNode; stationKits/StationKitFacadeFar 56k tris, 18810 per instance × 4, maps: colorNode, normalNode, roughnessNode, emissiveNode; ConcentricTerrainSystem/MeshStandardNodeMaterial 40k tris, 20000 per instance × 2, maps: normalMap, colorNode, normalNode, roughnessNode; stationKits/StationKitStreetProps 40k tris, 36 per instance × 1109, maps: colorNode, roughnessNode; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 12 per instance × 2432, maps: map, normalMap, roughnessMap; PooledCorridorProps/MeshStandardNodeMaterial 28k tris, 324 per instance × 85, maps: normalMap, roughnessMap; stationKits/StationKitFacade 20k tris, 14347 per instance × 3, maps: colorNode, normalNode, roughnessNode, emissiveNode

## Performance: frame-time stability on the route run

Each segment rides 40 s in real time at the 45 fps cap after a rebuild (approach segments ride to the stop). Held = share of 1 s windows at >= 43 fps; hitch = a frame over 50 ms.

| Segment | Station | Country | fps | Held | p95 ms | p99 ms | max ms | Hitches | Level | Max tris / draws (diagnostic) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| dense city | zurich-hb | Switzerland | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 734k / 176 |
| mountains | sargans | Switzerland | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1123k / 184 |
| station approach | innsbruck-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 878k / 214 |
| open country | linz-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1066k / 189 |
| city approach | wien-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 742k / 204 |
| border plain | wien-hbf | Austria | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1016k / 191 |

### Render load at the station shots (diagnostic, not scored; 3 runs, mean ± spread)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |
| platform | 2096k ± 0k (2096k) | 170 | 45.06 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| arrive | 864k ± 0k (864k) | 197 | 45.23 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| depart | 735k ± 0k (735k) | 142 | 45.11 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| exterior | 1415k ± 0k (1415k) | 130 | 45.11 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| skyline | 814k ± 0k (814k) | 159 | 45.09 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| top-2km | 1994k ± 0k (1994k) | 142 | 45.1 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| aerial | 2148k ± 0k (2148k) | 149 | 45.11 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-0 | 2155k ± 0k (2155k) | 152 | 45.23 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-90 | 2154k ± 0k (2154k) | 151 | 45.24 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| horizon-180 | 2153k ± 0k (2153k) | 151 | 45.18 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-270 | 2151k ± 0k (2151k) | 150 | 45.04 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |

Approach: approach worst120 1215590, mean 878852, 45 fps, slow 0, draws 212; dwell worst120 868564, mean 868507, 45.01 fps, slow 0, draws 199; depart worst120 1135870, mean 758753, 45 fps, slow 0, draws 197

Budgets: pass, initial JS 537.2 KB gzip. Console/page errors: 0. Stability tests: pass.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 93 % of pairs.

| Dimension | Median of shot medians | Per judge (mean) | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1 | 1.31, 1.54, 1.69 | 4 | 1 |
| detail | 1 | 1.08, 1.08, 1.38 | 4 | 1 |
| richness | 1 | 1.38, 1.46, 1.77 | 4 | 1 |
| material | 1 | 1.15, 1.15, 1.31 | 4 | 1 |
| completeness | 2 | 1.46, 1.92, 2.15 | 4 | 1 |
| roads | 2 | 1.8, 1.9, 2.2 | 4 | 1 |
