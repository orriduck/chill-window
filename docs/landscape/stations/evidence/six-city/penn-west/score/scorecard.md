# Landscape scorecard: New York Moynihan / Penn (`new-york-penn`), v2.4.226

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 13 levels; merge blocked by: completeness, performance.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | – | layout not measured (run verify:stations --layout) |
| Detail by view distance | **–** | 3 | – | – | – |
| Richness | **–** | 3 | – | – | – |
| Material and light | **–** | 3 | – | – | – |
| Roads against the OSM network | **2** | 1 | – | – | roads not measured |
| Completeness and correctness (blocks merge) | **2** | 1 | – | – | horizon sweep not measured |
| Stability (blocks merge) | **3** | 0 | 4 | – | V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3 |
| Performance (blocks merge) | **2** | 1 | – | – | route stability run not measured |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **fidelity** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): layout not measured (run verify:stations --layout)
2. **performance** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): route stability run not measured
3. **completeness** (caps at 2, −1; far-terrain: route 0 %, seat 0 %, rank 0.003): horizon sweep not measured

Other causes: roads ≤ 2: roads not measured

## Horizon sweep (completeness)


## Roads (OSM street channel against top-down renders)

Not measured: run with --parts roads.

## Matched viewpoints (fidelity, detail, richness)

No matched viewpoint yet.

Missing references:

## Near shots (station kit pixels)

| Shot | Mask % | Edge density | Row periodicity | Palette bins |
| --- | --- | --- | --- | --- |

Materials in the scene near the stop (largest first):

## Performance: frame-time stability on the route run

Route run not measured.

### Render load at the station shots (diagnostic, not scored; 0 runs, mean ± spread)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |

Budgets: pass, initial JS 486.9 KB gzip. Console/page errors: 0. Stability tests: pass.
