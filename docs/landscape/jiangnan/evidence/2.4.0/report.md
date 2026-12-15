# Jiangnan pilot PR 1 — v2.4.0 evidence

Delta plain, palette and willows. Base: `origin/main` 0a7d0ad (v2.3.3). Seed 20261213.
Procedure: [`VERIFY.md`](../../VERIFY.md).

## E1 — Jiangnan shot pack (head)

| Shot | Draws | Triangles | fps | avg ms | p95 ms | max ms | Trees | Float |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| window-left | 143 | 628,834 | 45.29 | 22.22 | 33.4 | 33.4 | 3048 | 0 |
| window-right | 114 | 604,018 | 45.30 | 22.22 | 33.4 | 33.4 | 3049 | 0 |
| window-dusk | 147 | 695,916 | 45.17 | 22.22 | 33.4 | 33.4 | 3236 | 0 |
| exterior-bridge | 127 | 223,944 | 45.12 | 22.22 | 33.4 | 33.4 | 2600 | 0 |
| hub-approach | 158 | 464,540 | 45.24 | 22.22 | 33.4 | 33.4 | 2812 | 0 |
| hub-platform | 138 | 639,140 | 44.93 | 22.22 | 33.4 | 33.4 | 2309 | 0 |
| border-in | 160 | 640,690 | 45.39 | 22.22 | 33.4 | 33.4 | 3846 | 0 |
| border-out | 166 | 707,940 | 45.21 | 22.22 | 33.4 | 33.4 | 3688 | 0 |
| platform-wet | 140 | 643,540 | 45.17 | 22.22 | 33.4 | 33.4 | 2309 | 0 |
| bridge-low-sun | 127 | 223,944 | 45.47 | 22.22 | 33.4 | 33.4 | 2600 | 0 |
| window-glass | 147 | 628,886 | 44.75 | 22.22 | 33.4 | 33.4 | 3049 | 0 |
| cabin-night | 152 | 633,270 | 45.24 | 22.22 | 33.4 | 33.5 | 3048 | 0 |

All draw counts stay under 220. Baselines in `tests/baselines/regions/jiangnan/` are updated.

## E1 — Jiangnan before → after (mean abs diff, 0–255)

Sheet: [`jiangnan-before-after.webp`](jiangnan-before-after.webp).

| Shot | Diff | Shot | Diff |
| --- | ---: | --- | ---: |
| window-left | 17.12 | border-in | 16.62 |
| window-right | 15.90 | border-out | 15.63 |
| window-dusk | 24.59 | bridge-low-sun | 13.30 |
| exterior-bridge | 11.56 | cabin-night | 7.08 |
| hub-approach | 16.64 | window-glass | 1.72 |
| hub-platform | 1.46 | platform-wet | 0.59 |

Platform and glass shots barely move: they frame the station and the cabin, not the land.

## E2 — Control pack (alps, central-china, north-china-plain, hokkaido)

Sheet: [`control-before-after.webp`](control-before-after.webp).

| Region | Max diff | Mean diff | Shots over the 2–4 noise floor |
| --- | ---: | ---: | --- |
| alps | 1.10 | 0.48 | none |
| central-china | 4.75 | 1.15 | border-out (inside the Jiangnan 25 km blend) |
| north-china-plain | 5.60 | 1.44 | border-in (inside the Jiangnan 25 km blend) |
| hokkaido | 1.52 | 0.46 | none |

## E3 — Isolation test

`src/__tests__/jiangnanIsolation.test.ts`: six transect points outside the blend band (alps, central
China, 10 km before and after the band, Jinan West, Asahikawa) keep a Jiangnan weight of 0, and their
terrain heights, landform weights and tree positions hash to the snapshot recorded on the base.

## E4 — AI pre-check (blind subagent, 20 images)

| Region | Correct | Before |
| --- | ---: | ---: |
| jiangnan | 5 / 5 | 0 / 5 |
| alps | 5 / 5 | — |
| central-china | 5 / 5 | — |
| north-china-plain | 2 / 5 (3 picked central-china) | — |

Overall 85 % (before 15 %). Alps confusions: 0. Gate (≥ 80 % Jiangnan, 0 alps) passed.

## E6 — Budgets

| Item | Base | Head | Budget |
| --- | ---: | ---: | ---: |
| Initial JS gzip | 535.4 KB | 536.0 KB | 550 KB |
| GLB total | 6.64 MB | 6.64 MB | 10 MB |
| Textures | 2.43 MB | 2.43 MB | 4 MB |
| Region assets | 0 | 0 | lazy |

## E7 — Border soak (short: 120 s cross, 60 s dwell)

| Segment | Distance | fps | p95 ms | max ms | Slow | Heap slope | Geo / tex slope |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| central-china → jiangnan | 5975 m | 44.99 | 33.4 | 33.5 | 0 | 0.47 MB/min | 0 / 0 |
| jiangnan → north-china-plain | 6253 m | 44.99 | 33.4 | 33.5 | 0 | 0.13 MB/min | 0 / 0 |
| shanghai-hongqiao hold (platform) | 0 m | 45.00 | 33.4 | 33.5 | 0 | 0 MB/min | 0 / 0 |
| shanghai-hongqiao hold (window) | 0 m | 45.00 | 33.4 | 33.4 | 0 | 0 MB/min | 0 / 0 |

Tree audit on both crossings: 0 floating, 0 out of terrain bounds.

## Known issues

- The riparian-willow model shows its branch skeleton at mid range. This is the existing asset;
  the water-town kit PR revisits willows.
- The far plain still reads as a flat green sheet. Paddy grids, fish ponds and lakes come next (v2.4.1).
