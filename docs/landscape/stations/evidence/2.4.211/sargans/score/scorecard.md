# Landscape scorecard: Sargans (`sargans`), v2.4.211

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 13 levels; merge blocked by: completeness, stability, performance.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | – | layout not measured (run verify:stations --layout) |
| Detail by view distance | **–** | 3 | – | – | – |
| Richness | **3** | 0 | – | – | 2 tree model(s) in view |
| Material and light | **–** | 3 | – | – | – |
| Roads against the OSM network | **0** | 3 | 0 | – | road network within 500 m: top-down road mask overlaps OSM by IoU 0.07 (recall 0.13, precision 0.13; pass ≥ 0.6); 19 of 174 OSM junctions within 500 m have a scene junction within 12 m (11 %); patchy road pieces within 500 m: 94 gaps where OSM is continuous (0 on bridges; 5.7 per km, 188 dangling ends); junctions not one surface within 500 m: 98.67 % of 75 simple junctions (notched corners, missing junction fill 98.67 %; markings running through 2.67 %); road network within 2000 m: top-down road mask overlaps OSM by IoU 0.05 (recall 0.1, precision 0.1; pass ≥ 0.6); 68 of 1171 OSM junctions within 2000 m have a scene junction within 12 m (6 %); patchy road pieces within 2000 m: 539 gaps where OSM is continuous (0 on bridges; 4.67 per km, 1078 dangling ends); painted crossings within 500 m: 0 % present of 20 in OSM |
| Completeness and correctness (blocks merge) | **2** | 1 | – | – | horizon sweep not measured |
| Stability (blocks merge) | **2** | 1 | – | – | stability tests not run |
| Performance (blocks merge) | **2** | 1 | – | – | route stability run not measured |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **fidelity** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): layout not measured (run verify:stations --layout)
2. **stability** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): stability tests not run
3. **performance** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): route stability run not measured

Other causes: completeness ≤ 2: horizon sweep not measured; roads ≤ 0: patchy road pieces within 500 m: 94 gaps where OSM is continuous (0 on bridges; 5.7 per km, 188 dangling ends); roads ≤ 0: patchy road pieces within 2000 m: 539 gaps where OSM is continuous (0 on bridges; 4.67 per km, 1078 dangling ends); roads ≤ 0: painted crossings within 500 m: 0 % present of 20 in OSM; roads ≤ 0: junctions not one surface within 500 m: 98.67 % of 75 simple junctions (notched corners, missing junction fill 98.67 %; markings running through 2.67 %); roads ≤ 0: road network within 2000 m: top-down road mask overlaps OSM by IoU 0.05 (recall 0.1, precision 0.1; pass ≥ 0.6); roads ≤ 0: 68 of 1171 OSM junctions within 2000 m have a scene junction within 12 m (6 %); roads ≤ 0: road network within 500 m: top-down road mask overlaps OSM by IoU 0.07 (recall 0.13, precision 0.13; pass ≥ 0.6); roads ≤ 0: 19 of 174 OSM junctions within 500 m have a scene junction within 12 m (11 %); roads ≤ 1: all roads the same width within 500 m: major roads ×0.93 the residential width (OSM ×1.08); roads ≤ 1: all roads the same width within 2000 m: major roads ×0.93 the residential width (OSM ×1.08); roads ≤ 1: road widths within 500 m 93.28 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median; roads ≤ 1: road widths within 2000 m 71.49 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median; roads ≤ 2: road surface within 2000 m falls into 293 separate pieces where OSM has 34; roads ≤ 2: road centrelines within 2000 m sit 13.36 m (p90) off OSM (limit 4 m); roads ≤ 2: road centrelines within 500 m sit 12.8 m (p90) off OSM (limit 4 m)

## Horizon sweep (completeness)


## Roads (OSM street channel against top-down renders)

Top-down street-only renders (`stationRoads` isolation) against the OSM street graph drawn at its tagged or class width in the same screen; rules in `scripts/lib/landscapeScore.mjs` (`scoreRoads`).

| Zone | IoU | Recall / precision | Centreline error median / p90 | Junctions matched (OSM, scene) | Gaps (on bridges) per km | Parts scene / OSM |
| --- | --- | --- | --- | --- | --- | --- |
| inner (500 m) | 0.07 | 0.13 / 0.13 | 5.92 / 12.8 m | 19 of 174 (scene 167) | 94 (0), 5.7 / km | 20 / 22 |
| outer (2000 m) | 0.05 | 0.1 / 0.1 | 6.48 / 13.36 m | 68 of 1171 (scene 1022) | 539 (0), 4.67 / km | 293 / 34 |

Width by class within 500 m (median per way, 144 ways): scene major 7.64 m, tertiary 14.75 m, minor 8.18 m; OSM 6.5 / 8.5 / 6 m. major to minor: scene ×0.93, OSM ×1.08; median width error 93.28 %.

Width by class within 2000 m (median per way, 452 ways): scene major 7.9 m, tertiary 7.29 m, minor 8.5 m; OSM 6.5 / 8.5 / 6 m. major to minor: scene ×0.93, OSM ×1.08; median width error 71.49 %.

Junction surfaces within 500 m (75 simple junctions): notched corners 98.67 %, markings running through 2.67 %, either 98.67 % (median fill 0.31).

Street furniture: traffic signals OSM 16 nodes at 4 junctions, scene 9; painted crossings within 500 m OSM 20, scene 0; tram OSM 0 km, scene covers – %; bus stops OSM 65, tram stops OSM 0. Scene street props: lamps 445, cars 350, signals 9.

![roads top-down, 500 m](./roads-topdown-inner.webp)
![roads top-down, 2 km](./roads-topdown-outer.webp)

_Street data © OpenStreetMap contributors, ODbL 1.0 (docs/landscape/stations/streets)._

## Matched viewpoints (fidelity, detail, richness)

No matched viewpoint yet.

Missing references:

## Near shots (station kit pixels)

| Shot | Mask % | Edge density | Row periodicity | Palette bins |
| --- | --- | --- | --- | --- |
| arrive (stationKits) | 9.092 | 0.212 | 0.161 | 8 |
| depart (stationKits) | 5.716 | 0.189 | 0.026 | 6 |
| exterior (stationKits) | 63.01 | 0.287 | 0.018 | 7 |
| aerial (stationKits) | 73.215 | 0.331 | 0.007 | 6 |

Materials in the scene near the stop (largest first): ConcentricTerrainSystem/MeshStandardNodeMaterial 100k tris, 80000 per instance × 2, maps: colorNode, normalNode, roughnessNode; stationKits/StationKitFacadeNear 65k tris, 15954 per instance × 15, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitFacadeFar 64k tris, 9168 per instance × 22, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitRoad 62k tris, 17521 per instance × 15, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitRoad 43k tris, 7611 per instance × 15, maps: colorNode, normalNode, roughnessNode, emissiveNode; PooledCorridorProps/TrackSleeperConcrete 38k tris, 12 per instance × 3200, maps: map, normalMap, roughnessMap; stationKits/StationKitFacadeNear 34k tris, 9149 per instance × 15, maps: colorNode, normalNode, roughnessNode, emissiveNode; ForestLodSystem/tree.js leaves 26k tris, 6912 per instance × 6, maps: map, colorNode

## Performance: frame-time stability on the route run

Route run not measured.

### Render load at the station shots (diagnostic, not scored; 0 runs, mean ± spread)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |

Budgets: fail. Console/page errors: 0. Stability tests: fail.
