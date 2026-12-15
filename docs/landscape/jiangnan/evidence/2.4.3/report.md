# Jiangnan pilot PR 4 — v2.4.3 evidence

Box-girder viaduct on the Jiangnan legs (replaces the cable-stayed crossing), stone hump-back arch
footbridges, visible town canals, and the house notes from the PR 3 review: lower roofs with upturned
eaves and ridge ends, taller stepped horse-head firewalls, two-storey fronts with balconies on the
canal, staggered rows along a meandering canal, houses along the side canals. Base: `origin/main`
6d64842 (v2.4.2). Seed 20261213. Procedure: [`VERIFY.md`](../../VERIFY.md).

## E1 — Jiangnan shot pack (head)

| Shot | Draws | Triangles | fps | avg ms | p95 ms | max ms | Trees | Float |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| window-left | 169 | 773,810 | 44.75 | 22.22 | 33.4 | 33.4 | 2919 | 0 |
| window-right | 127 | 711,296 | 45.27 | 22.22 | 33.4 | 33.4 | 2918 | 0 |
| window-dusk | 167 | 833,208 | 45.32 | 22.22 | 33.4 | 33.4 | 3046 | 0 |
| exterior-bridge | 128 | 256,490 | 45.37 | 22.22 | 33.4 | 33.4 | 2471 | 0 |
| hub-approach | 184 | 544,094 | 45.17 | 22.22 | 33.4 | 33.4 | 2658 | 0 |
| hub-platform | 147 | 686,206 | 45.35 | 22.22 | 33.4 | 33.4 | 2252 | 0 |
| border-in | 163 | 729,606 | 45.36 | 22.22 | 33.4 | 33.4 | 3650 | 0 |
| border-out | 168 | 779,324 | 45.25 | 22.22 | 33.4 | 33.4 | 3641 | 0 |
| platform-wet | 149 | 691,198 | 45.13 | 22.22 | 33.4 | 33.4 | 2223 | 0 |
| bridge-low-sun | 151 | 267,614 | 44.92 | 22.22 | 33.4 | 33.5 | 2471 | 0 |
| window-glass | 159 | 758,014 | 44.92 | 22.22 | 33.4 | 33.4 | 2919 | 0 |
| cabin-night | 164 | 755,024 | 45.28 | 22.22 | 33.4 | 33.4 | 2918 | 0 |

Max draws 184 (v2.4.2: 191; limit 220). Max triangles 833 k (limit 850 k window views). Each house
variant is now one mesh (walls and roof share one material), with a detailed mesh within 300 m of the
train and a plain one beyond; plain houses cast no shadow. The viaduct merges per chunk.

## E1 — Jiangnan before → after (mean abs diff vs v2.4.2)

Sheet: [`jiangnan-before-after.webp`](jiangnan-before-after.webp). Crops:
[`town-crops.webp`](town-crops.webp) (window-right town; canal with arch bridge; side canal with
firewall gables; viaduct). Dusk: [`town-dusk.webp`](town-dusk.webp) (exterior debug view, lit windows).

| Shot | Diff | Shot | Diff |
| --- | ---: | --- | ---: |
| window-left | 0.90 | border-in | 1.16 |
| window-right | 2.44 | border-out | 1.14 |
| window-dusk | 0.59 | bridge-low-sun | 7.70 |
| exterior-bridge | 8.31 | cabin-night | 1.14 |
| hub-approach | 1.48 | window-glass | 1.16 |
| hub-platform | 0.03 | platform-wet | 0.58 |

## E2 — Control pack vs v2.4.2

Sheet: [`control-before-after.webp`](control-before-after.webp).

| Region | Max diff | Mean diff |
| --- | ---: | ---: |
| alps | 1.63 | 0.50 |
| central-china | 0.84 | 0.29 |
| north-china-plain | 1.39 | 0.58 |
| hokkaido | 1.18 | 0.61 |

All within run-to-run noise.

## E3 — Isolation and kit audits

- `jiangnanIsolation.test.ts`: the v2.3.3 outside snapshot still matches. New: a leg gets the
  box-girder kit only when Jiangnan dominates its viaduct middle; every other leg keeps its own bridge.
- `worldSpline.test.ts`: the Shanghai Hongqiao leg keeps `cable-stayed` in the network data; the
  region kit renders it as `box-girder`.
- `jiangnanWaterTowns.test.ts`: new check that no house stands in a canal, every footbridge stands on
  canal water, and no canal-front house overlaps a footbridge.
- Canal water: the corridor terrain columns (84 / 112 / 145 m) are too coarse for a 9 m canal, so the
  kit draws the canal water itself and the terrain no longer carves town canals.

## E4 — AI pre-check (blind subagent, 20 images)

| Region | Correct | v2.4.2 |
| --- | ---: | ---: |
| jiangnan | 5 / 5 | 5 / 5 |
| alps | 5 / 5 | 5 / 5 |
| central-china | 5 / 5 | 2 / 5 |
| north-china-plain | 0 / 5 | 3 / 5 |

Jiangnan 100 %, 0 alps confusions, overall 75 %. The reviewer never answered north-china-plain; this
PR does not touch that region (controls within noise).

## E6 — Budgets

| Item | Base | Head | Budget |
| --- | ---: | ---: | ---: |
| Initial JS gzip | 540.4 KB | 542.0 KB | 550 KB |
| Lazy `WaterTownKit` chunk | 3.44 KB | 5.35 KB gzip | loads near Jiangnan |
| GLB / textures | 6.64 / 2.43 MB | 6.64 / 2.43 MB | 10 / 4 MB |

## E7 — Border soak

| Segment | Distance | fps | p95 ms | max ms | Slow |
| --- | ---: | ---: | ---: | ---: | ---: |
| central-china → jiangnan | 25,321 m | 44.99 | 33.4 | 33.5 | 0 |
| jiangnan → north-china-plain | 24,960 m | 45.00 | 33.4 | 33.5 | 0 |
| shanghai-hongqiao hold (platform) | 0 m | 45.00 | 33.4 | 33.5 | 0 |
| shanghai-hongqiao hold (window) | 0 m | 45.00 | 33.4 | 33.5 | 0 |

## E9 — Release gates

`npm run verify:release` (full, WebGPU): all passed, 176 tests (2 todo).

## What still looks wrong

- window-right shows fewer houses than v2.4.2: about half the towns now keep the near bank open so
  the canal and the far-bank fronts show, and the open bank hides fewer rows.
- At the ends of side canals, house gables read as large blank white boxes.
- The arch footbridges are plain grey stone with no step or balustrade detail; no boats yet.
- The viaduct piers are clean and uniform; no wet band shows at this distance.
- hub-approach still shows no skyline (next PR), and the flooded paddies are still bright.
