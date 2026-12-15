# Jiangnan pilot final PR — v2.4.6 evidence

Closes the Jiangnan pilot (Phase 1 of [`LANDSCAPE_PLAN.md`](../../../../LANDSCAPE_PLAN.md)): the blind
A/B pack (E10) and the full-loop audit, with the tool that builds the pack (`npm run review:ab`).
The silent ride (E11) is dropped (Chen, 2026-12-15). No scene or art change: base `origin/main` 153507a
(v2.4.5). Seed 20261213. Procedure: [`VERIFY.md`](../../VERIFY.md).

## Pilot summary (v2.3.3 → v2.4.6)

| Item | Pilot base v2.3.3 | Final v2.4.6 |
| --- | --- | --- |
| AI pre-check, Jiangnan views named | 0 / 5 (overall 15 %) | 5 / 5, 0 `alps` confusions |
| AI A/B, "after" looks more like Jiangnan | — | 15 / 16 pairs (93.8 %) |
| What the window shows | birch and maple woodland, cable-stayed bridge in hills | delta plain, paddies and ponds, willows, canal towns with white walls and black roofs, stone arch footbridges, box-girder viaduct, Shanghai skyline |

PRs: v2.4.0 plain and palette, v2.4.1 paddies and willows, v2.4.2 water towns, v2.4.3 viaduct and
arch bridges, v2.4.4 skyline and dusk walls, v2.4.5 triangle gate, v2.4.6 this PR.

## E1 — Jiangnan shot pack (head)

Triangles are the mean over the 120-frame sample window (gate since v2.4.5), with the peak frame.

| Shot | Draws (max) | Triangles mean | Peak | fps | p95 ms | max ms | Float |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| window-left | 169 | 754,783 | 796,106 | 44.83 | 33.4 | 33.4 | 0 |
| window-right | 135 | 724,716 | 761,560 | 45.33 | 33.4 | 33.4 | 0 |
| window-dusk | 177 | 836,948 | 881,700 | 45.28 | 33.4 | 33.5 | 0 |
| exterior-bridge | 156 | 263,258 | 270,562 | 45.30 | 33.4 | 33.4 | 0 |
| hub-approach | 185 | 554,452 | 589,426 | 45.35 | 33.4 | 33.4 | 0 |
| hub-platform | 148 | 667,862 | 689,210 | 45.16 | 33.4 | 33.4 | 0 |
| border-in | 175 | 749,668 | 788,538 | 45.36 | 33.4 | 33.4 | 0 |
| border-out | 177 | 771,011 | 811,626 | 44.99 | 33.4 | 33.4 | 0 |
| platform-wet | 150 | 672,854 | 694,202 | 45.24 | 33.4 | 33.4 | 0 |
| bridge-low-sun | 156 | 263,336 | 270,842 | 45.19 | 33.4 | 33.4 | 0 |
| window-glass | 168 | 773,045 | 809,964 | 45.30 | 33.4 | 33.4 | 0 |
| cabin-night | 173 | 755,687 | 795,772 | 45.24 | 33.4 | 33.4 | 0 |

Diff vs v2.4.4 run: all shots ≤ 1.01 (no art change; run-to-run noise). Baselines unchanged.

## E2 — Control pack vs v2.4.4

| Region | Max diff | Mean diff |
| --- | ---: | ---: |
| alps | 1.14 | 0.32 |
| central-china | 3.39 | 1.77 |
| hokkaido | 6.22 | 2.47 |
| north-china-plain | 4.69 | 2.67 |

No scene code changed since v2.4.4. Two runs of one build differed by up to 8.26 in the v2.4.4 report,
so these are run-to-run noise.

## E4 — AI pre-check (blind subagent, 20 images)

Jiangnan 5 / 5, alps 3 / 5, central-china 0 / 5, north-china-plain 0 / 5; 0 `alps` confusions; PASSED.
The reviewer answered `not-sure` on twelve autumn-woodland views and noted that central-china and the
North China Plain show no landmark of their own (later waves).

## E6 — Budgets

Initial JS 542.5 KB gzip (limit 550). Lazy `WaterTownKit` chunk 8.55 KB gzip. GLB 6.64 MB, textures
2.43 MB. The new scripts are dev tools and do not ship.

## E7 — Border soak

| Segment | Distance | fps | p95 ms | max ms | Slow |
| --- | ---: | ---: | ---: | ---: | ---: |
| central-china → jiangnan | 25,320 m | 45.00 | 33.4 | 33.5 | 0 |
| jiangnan → north-china-plain | 24,961 m | 45.00 | 33.4 | 33.5 | 0 |
| shanghai-hongqiao hold (platform) | 0 m | 44.99 | 33.4 | 33.5 | 0 |
| shanghai-hongqiao hold (window) | 0 m | 45.00 | 33.4 | 33.5 | 0 |

## E8 — Audits

`npm test` passes. `npm run audit:loop`: PASSED, 23,210 samples (570 bridge, 252 tunnel), 0 failures, 123.7 M tree checks; min track clearance 14.3 m, deck 17.92 m, tunnel cover 20.43 m (base: 23,210 samples, 0 failures).

## E9 — Release gates

`npm run verify:release` (full, WebGPU): all passed.

## E10 — Blind A/B pack

- Page: `.verify/jiangnan/blind-ab/index.html` (1.0 MB, 16 pairs, WebP inlined, no labels or file
  names). Key: `.verify/jiangnan/blind-ab-key/answer-key.json`, never inside the page.
- Pairs: the 12 region shots plus 4 window views (Hongqiao − 3 km left, − 7 km right, − 12 km left,
  and the box-girder lake crossing at − 117.2 km). Base: v2.3.3 (0a7d0ad), the pilot base. Head: v2.4.6.
- Order and sides from a seeded shuffle (seed 20261215); head is on the left in 10 of 16 pairs.
- AI pre-check (`ai-ab-answers.json`): head chosen as more Jiangnan on 15 / 16; more real on 3 / 4
  material pairs. The miss is `platform-wet`, where both builds look almost the same.
- Chen can open the page later; his answers save as `ab-answers.json` (score with
  `npm run review:ab -- score <file>`). The pilot does not wait on his review (Chen, 2026-12-15).
- No labelled before/after sheet of these views is committed, so the pack stays blind.

## What still looks wrong

- The skyline is a pale silhouette with no facade detail; the Oriental Pearl stands apart from the cluster.
- A red generic station village still stands near Shanghai Hongqiao (existing station kit).
- Viaduct weathering is subtle at shot distance; arch footbridges have no steps or balustrades; no boats.
- Flooded paddies stay bright in low sun.
- From 12 km out, the skyline shows at a bearing set for the 1.5 km approach view.
