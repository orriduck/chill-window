# Landscape scorecard: Innsbruck Hbf (`innsbruck-hbf`), v2.4.211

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

Missing references:

## Near shots (station kit pixels)

| Shot | Mask % | Edge density | Row periodicity | Palette bins |
| --- | --- | --- | --- | --- |
| arrive (stationKits) | 11.909 | 0.19 | null | 5 |
| depart (stationKits) | 38.551 | 0.173 | 0.019 | 7 |
| exterior (stationKits) | 72.754 | 0.289 | 0.028 | 5 |
| aerial (stationKits) | 92.052 | 0.402 | 0.01 | 5 |

Materials in the scene near the stop (largest first): stationKits/StationKitRoad 125k tris, 16474 per instance × 20, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitFacadeNear 117k tris, 16738 per instance × 17, maps: colorNode, normalNode, roughnessNode, emissiveNode; ConcentricTerrainSystem/MeshStandardNodeMaterial 100k tris, 80000 per instance × 2, maps: colorNode, normalNode, roughnessNode; stationKits/StationKitFacadeFar 98k tris, 17763 per instance × 19, maps: colorNode, normalNode, roughnessNode, emissiveNode; stationKits/StationKitRoad 81k tris, 15510 per instance × 13, maps: colorNode, normalNode, roughnessNode, emissiveNode; PooledCorridorProps/TrackSleeperConcrete 38k tris, 12 per instance × 3200, maps: map, normalMap, roughnessMap; ForestLodSystem/tree.js leaves 26k tris, 6912 per instance × 6, maps: map, colorNode; PooledRailRibbon/MeshStandardNodeMaterial 24k tris, 15288 per instance × 2, maps: colorNode, normalNode, roughnessNode

## Performance: frame-time stability on the route run

Route run not measured.

### Render load at the station shots (diagnostic, not scored; 0 runs, mean ± spread)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |

Budgets: fail. Console/page errors: 0. Stability tests: fail.
