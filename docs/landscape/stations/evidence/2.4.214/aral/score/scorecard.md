# Landscape scorecard: Aral (`aral`), v2.4.214

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 12 levels; merge blocked by: completeness, stability, performance.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | – | layout not measured (run verify:stations --layout) |
| Detail by view distance | **–** | 3 | – | – | – |
| Richness | **2** | 1 | – | – | only 5 colour bins hold ≥ 1 % of the buildings in view |
| Material and light | **–** | 3 | – | – | – |
| Roads against the OSM network | **2** | 1 | – | – | roads not measured |
| Completeness and correctness (blocks merge) | **2** | 1 | – | – | horizon sweep not measured |
| Stability (blocks merge) | **2** | 1 | – | – | stability tests not run |
| Performance (blocks merge) | **2** | 1 | – | – | route stability run not measured |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **fidelity** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): layout not measured (run verify:stations --layout)
2. **stability** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): stability tests not run
3. **performance** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): route stability run not measured

Other causes: completeness ≤ 2: horizon sweep not measured; roads ≤ 2: roads not measured; richness ≤ 2: only 5 colour bins hold ≥ 1 % of the buildings in view

## Horizon sweep (completeness)


## Roads (OSM street channel against top-down renders)

Not measured: run with --parts roads.

## Matched viewpoints (fidelity, detail, richness)

No matched viewpoint yet.

Missing references: **arrive**: Cab-ride or window video in the card (look only): note the timestamp and the route distance in "viewpoints" with "serves": ["arrive"]; no frame is copied; **depart**: As arrive, for the departure side; **exterior**: Google Earth view at the station building (look only): pass it with --earth-view; or a Commons exterior photo with its camera point; **skyline**: Commons or Panoramax photo from a raised point (bridge, tower) looking at the skyline bearing in the card; add its camera point and heading; **aerial**: Google Earth oblique view (look only, --earth-view) or a Commons aerial photo with a known camera point; **horizon**: Panoramax 360° picture from a raised open point within 2 km, or a Commons panorama with its camera point

## Near shots (station kit pixels)

| Shot | Mask % | Edge density | Row periodicity | Palette bins |
| --- | --- | --- | --- | --- |
| arrive (stationKits) | 14.022 | 0.058 | 0.185 | 5 |
| depart (stationKits) | 29.892 | 0.067 | 0.079 | 5 |
| exterior (stationKits) | 52.503 | 0.254 | 0.043 | 5 |
| aerial (stationKits) | 83.462 | 0.349 | 0.014 | 6 |

Materials in the scene near the stop (largest first): ConcentricTerrainSystem/MeshStandardNodeMaterial 100k tris, 80000 per instance × 2, maps: colorNode, normalNode, roughnessNode; stationKits/StationKitRoad 59k tris, 14821 per instance × 17, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitFacadeNear 55k tris, 10158 per instance × 14, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitRoad 45k tris, 14363 per instance × 17, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitFacadeFar 44k tris, 11309 per instance × 14, maps: colorNode, normalNode, roughnessNode, emissiveNode; PooledCorridorProps/TrackSleeperConcrete 38k tris, 12 per instance × 3200, maps: map, normalMap, roughnessMap; PooledRailRibbon/MeshStandardNodeMaterial 24k tris, 15288 per instance × 2, maps: colorNode, normalNode, roughnessNode; stationKits/StationKitRoad 23k tris, 4535 per instance × 12, maps: colorNode, normalNode, roughnessNode, emissiveNode

## Performance: frame-time stability on the route run

Route run not measured.

### Render load at the station shots (diagnostic, not scored; 0 runs, mean ± spread)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |

Budgets: fail. Console/page errors: 0. Stability tests: fail.
