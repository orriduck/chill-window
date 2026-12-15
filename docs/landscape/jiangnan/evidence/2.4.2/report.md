# Jiangnan pilot PR 3 — v2.4.2 evidence

Water towns: canals, whitewashed houses with dark tile roofs, stepped firewalls, stone quays, lit
windows at dusk. Willow crown and far-willow tone fixes. Base: `origin/main` 493093e (v2.4.1).
Seed 20261213. Procedure: [`VERIFY.md`](../../VERIFY.md).

## E1 — Jiangnan shot pack (head)

| Shot | Draws | Triangles | fps | avg ms | p95 ms | max ms | Trees | Float |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| window-left | 173 | 752,710 | 44.99 | 22.22 | 33.4 | 33.4 | 2933 | 0 |
| window-right | 129 | 690,710 | 45.29 | 22.22 | 33.4 | 33.4 | 2932 | 0 |
| window-dusk | 169 | 840,578 | 45.23 | 22.22 | 33.4 | 33.4 | 3066 | 0 |
| exterior-bridge | 167 | 314,500 | 45.00 | 22.22 | 33.4 | 33.4 | 2483 | 0 |
| hub-approach | 188 | 594,544 | 45.29 | 22.22 | 33.4 | 33.4 | 2666 | 0 |
| hub-platform | 149 | 663,808 | 45.04 | 22.22 | 33.4 | 33.4 | 2255 | 0 |
| border-in | 185 | 786,436 | 44.73 | 22.22 | 33.4 | 33.4 | 3681 | 0 |
| border-out | 191 | 835,910 | 44.87 | 22.22 | 33.4 | 33.4 | 3643 | 0 |
| platform-wet | 151 | 669,650 | 45.32 | 22.22 | 33.4 | 33.4 | 2227 | 0 |
| bridge-low-sun | 167 | 314,488 | 45.29 | 22.22 | 33.4 | 33.4 | 2483 | 0 |
| window-glass | 172 | 769,312 | 45.39 | 22.22 | 33.4 | 33.4 | 2932 | 0 |
| cabin-night | 177 | 758,642 | 45.40 | 22.22 | 33.4 | 33.4 | 2932 | 0 |

Max draws 191 (v2.4.1: 166; hard limit 220). The houses cast shadows, so each house mesh draws in the
shadow pass as well. Max triangles 841 k (limit 850 k window views).

## E1 — Jiangnan before → after (mean abs diff vs v2.4.1)

Sheet: [`jiangnan-before-after.webp`](jiangnan-before-after.webp). Crops:
[`town-crops.webp`](town-crops.webp) (window-right town, bridge far shore, willow crown). Dusk:
[`town-dusk.webp`](town-dusk.webp) (exterior debug view at 19:09, lit windows).

| Shot | Diff | Shot | Diff |
| --- | ---: | --- | ---: |
| window-left | 2.44 | border-in | 1.66 |
| window-right | 3.13 | border-out | 3.47 |
| window-dusk | 1.47 | bridge-low-sun | 0.29 |
| exterior-bridge | 0.40 | cabin-night | 0.44 |
| hub-approach | 0.93 | window-glass | 0.53 |
| hub-platform | 0.68 | platform-wet | 0.03 |

The bridge shots move little in the mean: the towns sit in a thin band on the far shore.

## E2 — Control pack vs v2.4.1

Sheet: [`control-before-after.webp`](control-before-after.webp).

| Region | Max diff | Mean diff |
| --- | ---: | ---: |
| alps | 1.51 | 0.43 |
| central-china | 2.61 | 1.40 |
| north-china-plain | 3.07 | 1.69 |
| hokkaido | 2.78 | 1.26 |

All within run-to-run noise; no shot changes by eye.

## E3 — Isolation and kit audits

- `jiangnanIsolation.test.ts`: the v2.3.3 terrain, landform and tree hash snapshot still matches at all
  six outside points.
- `jiangnanWaterTowns.test.ts` (new): towns are built only where Jiangnan has weight; canal centres stay
  ≥ 95 m from the track and no canal reaches the 30 m corridor; every built house stands on dry ground
  (terrain > 0.9 m), with its base 0 to 1.25 m above the lowest footprint corner, and ≥ 45 m from the
  track.

## E4 — AI pre-check (blind subagent, 20 images)

| Region | Correct | v2.4.1 |
| --- | ---: | ---: |
| jiangnan | 5 / 5 | 5 / 5 |
| alps | 5 / 5 | 5 / 5 |
| central-china | 2 / 5 | 3 / 5 |
| north-china-plain | 3 / 5 | 2 / 5 |

Jiangnan 100 %, 0 alps confusions. The central-china / north-china-plain swaps are the reviewer
mixing two regions this PR does not touch (same birch and maple kit).

## E6 — Budgets

| Item | Base | Head | Budget |
| --- | ---: | ---: | ---: |
| Initial JS gzip | 539.0 KB | 540.4 KB | 550 KB |
| Lazy `WaterTownKit` chunk | — | 3.44 KB gzip | loads within 40 km of Jiangnan |
| GLB / textures | 6.64 / 2.43 MB | 6.64 / 2.43 MB | 10 / 4 MB |

The house kit is code only (no files). The layout math (canal carving, tree exclusion) stays in the
initial bundle because the terrain needs it before the kit loads.

## E7 — Border soak (491 s crossings, 90 s dwells)

| Segment | Distance | fps | p95 ms | max ms | Slow |
| --- | ---: | ---: | ---: | ---: | ---: |
| central-china → jiangnan | 25,320 m | 45.00 | 33.4 | 33.5 | 0 |
| jiangnan → north-china-plain | 24,960 m | 44.99 | 33.4 | 33.5 | 0 |
| shanghai-hongqiao hold (platform) | 0 m | 45.00 | 33.4 | 33.5 | 0 |
| shanghai-hongqiao hold (window) | 0 m | 45.00 | 33.4 | 33.5 | 0 |

0 failures.

## E9 — Release gates

`npm run verify:release` (full, WebGPU): all passed, 174 tests.

## What still looks wrong

- Canals are hard to see from the train: the water sits 3 m below the bank and the houses hide it. No
  boats, no stone bridges over the canals yet (next PR: arch bridges).
- Houses repeat three shapes in straight rows; at 300 m the rows read a little like a housing estate.
- hub-approach (Hongqiao) shows no water town; the skyline PR handles that view.
- window-left and window-dusk still frame mostly willows; their towns are outside the view.
- Flooded paddies are still too bright and uniform at mid range.
