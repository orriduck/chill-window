# Landscape scorecard: York (`york`), v2.4.62

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 8 levels; merge blocked by: nothing.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | – | colour palette distance to matched photos 0.61 (≤ 0.30 to pass) |
| Detail by view distance | **2** | 1 | – | – | edge density 0.29 × the matched photos (detail proxy, ≥ 0.75 to pass) |
| Richness | **2** | 1 | – | – | colour variety 0.4 × the matched photos (palette bins) |
| Material and light | **–** | 3 | – | – | – |
| Roads against the OSM network | **1** | 2 | 1 | – | junctions not one surface within 500 m: 32.82 % of 131 simple junctions (notched corners, missing junction fill 25.95 %; markings running through 15.27 %); patchy road pieces within 2000 m: 134 gaps where OSM is continuous (0 on bridges; 0.54 per km, 268 dangling ends) |
| Completeness and correctness (blocks merge) | **4** | 0 | 4 | – | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **detail** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): edge density 0.29 × the matched photos (detail proxy, ≥ 0.75 to pass)
2. **richness** (caps at 2, −1; far-terrain + near-ground + track + trees + buildings + roads + water + station: route 44 %, seat 46 %, rank 0.439): colour variety 0.4 × the matched photos (palette bins)
3. **fidelity** (caps at 2, −1; far-terrain + near-ground + track + trees + buildings + roads + water + station: route 44 %, seat 46 %, rank 0.439): colour palette distance to matched photos 0.61 (≤ 0.30 to pass)

Other causes: roads ≤ 1: junctions not one surface within 500 m: 32.82 % of 131 simple junctions (notched corners, missing junction fill 25.95 %; markings running through 15.27 %); roads ≤ 1: patchy road pieces within 2000 m: 134 gaps where OSM is continuous (0 on bridges; 0.54 per km, 268 dangling ends); roads ≤ 2: painted crossings within 500 m: 70 % present of 37 in OSM; roads ≤ 2: patchy road pieces within 500 m: 7 gaps where OSM is continuous (0 on bridges; 0.42 per km, 14 dangling ends); roads ≤ 2: 2093 of 2492 OSM junctions within 2000 m have a scene junction within 12 m (84 %)

## Horizon sweep (completeness)

Level camera 25 m above the stop, 12 headings, compared with the card's OSM skyline (`rings.skyline`, 2° bins). Band present in 90.556 % of bearings; open sky where OSM has hills or a skyline 0.556 %; band standing ≥ 1.5° above the OSM skyline 0 %; band hanging ≥ 1° above the ground line 0 %; holes 0 %; band profile RMS 0.538° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.

![horizon sweep 1](./horizon-sweep-1.webp)
![horizon band 1](./horizon-band-1.webp)
![horizon sweep 2](./horizon-sweep-2.webp)
![horizon band 2](./horizon-band-2.webp)

Largest runs: gap 284–286° (1.15°)

## Roads (OSM street channel against top-down renders)

Top-down street-only renders (`stationRoads` isolation) against the OSM street graph drawn at its tagged or class width in the same screen; rules in `scripts/lib/landscapeScore.mjs` (`scoreRoads`).

| Zone | IoU | Recall / precision | Centreline error median / p90 | Junctions matched (OSM, scene) | Gaps (on bridges) per km | Parts scene / OSM |
| --- | --- | --- | --- | --- | --- | --- |
| inner (500 m) | 0.74 | 0.9 / 0.81 | 0.36 / 1.66 m | 150 of 166 (scene 156) | 7 (0), 0.42 / km | 34 / 37 |
| outer (2000 m) | 0.72 | 0.9 / 0.78 | 1.21 / 2.83 m | 2093 of 2492 (scene 2120) | 134 (0), 0.54 / km | 175 / 113 |

Width by class within 500 m (median per way, 325 ways): scene major 11.37 m, tertiary 8.53 m, minor 6.4 m; OSM 6.5 / 7.5 / 6 m. major to minor: scene ×1.78, OSM ×1.08; median width error 12.5 %.

Width by class within 2000 m (median per way, 3220 ways): scene major 12.15 m, tertiary 8.81 m, minor 7.29 m; OSM 6.5 / 6.5 / 6 m. major to minor: scene ×1.67, OSM ×1.08; median width error 21.47 %.

Junction surfaces within 500 m (131 simple junctions): notched corners 25.95 %, markings running through 15.27 %, either 32.82 % (median fill 1).

Street furniture: traffic signals OSM 212 nodes at 79 junctions, scene 205; painted crossings within 500 m OSM 37, scene 26; tram OSM 0 km, scene covers – %; bus stops OSM 252, tram stops OSM 0. Scene street props: lamps 600, cars 350, bollards 16, signals 205.

![roads top-down, 500 m](./roads-topdown-inner.webp)
![roads top-down, 2 km](./roads-topdown-outer.webp)

_Street data © OpenStreetMap contributors, ODbL 1.0 (docs/landscape/stations/streets)._

## Matched viewpoints (fidelity, detail, richness)

| Viewpoint | Licence | Colour distance | Edge density render / photo | Palette bins render / photo | Skyline IoU |
| --- | --- | --- | --- | --- | --- |
| [commons-18777620](https://commons.wikimedia.org/wiki/File:York_Station_down_Whit_Monday_excursion_passing_through_geograph-2847068-by-Ben-Brooksbank.jpg) | CC BY-SA 2.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-f276503a](https://api.panoramax.xyz/#focus=pic&pic=f276503a-2b78-43a1-86e3-96b0fa7227dd) | CC-BY-SA-4.0 | 0.622 | 0.158 / 0.606 (0.26×) | 6 / 14 | 0.816 |
| [panoramax-0257c965](https://api.panoramax.xyz/#focus=pic&pic=0257c965-24e9-41e2-943c-8e31333bc80f) | CC-BY-SA-4.0 | 0.545 | 0.213 / 0.48 (0.44×) | 7 / 15 | 0.862 |
| [panoramax-241d86d0](https://api.panoramax.xyz/#focus=pic&pic=241d86d0-079c-4ede-9938-84860757dfc8) | CC-BY-SA-4.0 | 0.665 | 0.178 / 0.669 (0.27×) | 7 / 17 | 0.7 |
| [panoramax-a8b83614](https://api.panoramax.xyz/#focus=pic&pic=a8b83614-6cb5-4754-b9ea-c96ed5a5154e) | CC-BY-SA-4.0 | left out: only 5 % open sky | | | |
| [panoramax-f9afd210](https://api.panoramax.xyz/#focus=pic&pic=f9afd210-3e11-4414-bc28-3126e5c90024) | CC-BY-SA-4.0 | left out: only 1 % open sky | | | |
| [panoramax-b0afe5d2](https://api.panoramax.xyz/#focus=pic&pic=b0afe5d2-258c-4ad3-8fb6-444d2d4b8495) | CC-BY-SA-4.0 | 0.534 | 0.152 / 0.538 (0.28×) | 8 / 19 | 0.707 |
| [panoramax-cde35b08](https://api.panoramax.xyz/#focus=pic&pic=cde35b08-3461-4765-8ed8-96cc7534d165) | CC-BY-SA-4.0 | 0.683 | 0.11 / 0.497 (0.22×) | 5 / 17 | 0.834 |

![panoramax-f276503a](./ref-panoramax-f276503a.webp)
![panoramax-0257c965](./ref-panoramax-0257c965.webp)
![panoramax-241d86d0](./ref-panoramax-241d86d0.webp)
![panoramax-b0afe5d2](./ref-panoramax-b0afe5d2.webp)

_Photos: Panoramax contributors, licence per row (link). Renders and photos are cropped to the same frame; poses are approximate (station frame, 2.2 m eye)._

Missing references: **platform**: Commons platform photo: add it to refs/york.manual.json "viewpoints" with lat, lon and heading read off the OSM map (platform number, canopy line); **arrive**: Cab-ride or window video in the card (look only): note the timestamp and the route distance in "viewpoints" with "serves": ["arrive"]; no frame is copied; **depart**: As arrive, for the departure side; **exterior**: Google Earth view at the station building (look only): pass it with --earth-view; or a Commons exterior photo with its camera point; **skyline**: Commons or Panoramax photo from a raised point (bridge, tower) looking at the skyline bearing in the card; add its camera point and heading; **aerial**: Google Earth oblique view (look only, --earth-view) or a Commons aerial photo with a known camera point; **horizon**: Panoramax 360° picture from a raised open point within 2 km, or a Commons panorama with its camera point

## Near shots (station kit pixels)

| Shot | Mask % | Edge density | Row periodicity | Palette bins |
| --- | --- | --- | --- | --- |
| platform (stationKits) | 8.417 | 0.36 | null | 5 |
| arrive (stationKits) | 26.067 | 0.208 | 0.029 | 6 |
| depart (stationKits) | 43.894 | 0.14 | 0.035 | 4 |
| exterior (stationKits) | 71.896 | 0.291 | 0.018 | 6 |
| aerial (stationKits) | 82.477 | 0.39 | 0.018 | 7 |

Materials in the scene near the stop (largest first): stationKits/StationKitFacadeNear 128k tris, 37761 per instance × 5, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitFacadeFar 55k tris, 16177 per instance × 4, maps: colorNode, normalNode, roughnessNode, emissiveNode; ConcentricTerrainSystem/MeshStandardNodeMaterial 40k tris, 20000 per instance × 2, maps: normalMap, colorNode, normalNode, roughnessNode; stationKits/StationKitRoad 37k tris, 37323 per instance × 1, maps: colorNode, roughnessNode; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 324 per instance × 91, maps: normalMap, roughnessMap; PooledCorridorProps/MeshStandardNodeMaterial 29k tris, 12 per instance × 2432, maps: map, normalMap, roughnessMap; stationKits/StationKitStreetProps 29k tris, 36 per instance × 805, maps: colorNode, roughnessNode; stationKits/StationKitStreetProps 20k tris, 56 per instance × 350, maps: colorNode, roughnessNode

## Performance: frame-time stability on the route run

Each segment rides 40 s in real time at the 45 fps cap after a rebuild (approach segments ride to the stop). Held = share of 1 s windows at >= 43 fps; hitch = a frame over 50 ms.

| Segment | Station | Country | fps | Held | p95 ms | p99 ms | max ms | Hitches | Level | Max tris / draws (diagnostic) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| dense city | zurich-hb | Switzerland | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 730k / 176 |
| mountains | sargans | Switzerland | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1119k / 181 |
| station approach | innsbruck-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 871k / 211 |
| open country | linz-hbf | Austria | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1061k / 186 |
| city approach | wien-hbf | Austria | 45 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 737k / 201 |
| border plain | wien-hbf | Austria | 44.98 | 100 % | 33.4 | 33.4 | 33.5 | 0 | 4 | 1011k / 188 |

### Render load at the station shots (diagnostic, not scored; 1 run, mean ± spread)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |
| platform | 1926k ± 0k (1926k) | 158 | 44.91 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| arrive | 642k ± 0k (642k) | 137 | 45.19 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| depart | 599k ± 0k (599k) | 166 | 45.21 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| exterior | 1295k ± 0k (1295k) | 122 | 45.21 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| skyline | 655k ± 0k (655k) | 147 | 45.19 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| top-2km | 1904k ± 0k (1904k) | 134 | 44.92 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |
| aerial | 2031k ± 0k (2031k) | 140 | 45.19 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-0 | 2038k ± 0k (2038k) | 147 | 45.2 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-90 | 2036k ± 0k (2036k) | 143 | 45.19 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-180 | 2033k ± 0k (2033k) | 146 | 45.2 | 22.22 ± 0 | 33.4 ± 0 | 33.4 |
| horizon-270 | 2033k ± 0k (2033k) | 142 | 45.19 | 22.22 ± 0 | 33.4 ± 0 | 33.5 |

Approach: approach worst120 986496, mean 702568, 45 fps, slow 0, draws 200; dwell worst120 733017, mean 732906, 45.01 fps, slow 0, draws 183; depart worst120 1089562, mean 723094, 44.98 fps, slow 1, draws 199

Budgets: pass, initial JS 537.1 KB gzip. Console/page errors: 0. Stability tests: pass.
