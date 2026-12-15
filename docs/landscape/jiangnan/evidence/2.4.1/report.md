# Jiangnan pilot PR 2 — v2.4.1 evidence

Paddies, fish ponds, lakes and weeping willows. Base: `origin/main` f0333b4 (v2.4.0). Seed 20261213.
Procedure: [`VERIFY.md`](../../VERIFY.md).

## E1 — Jiangnan shot pack (head)

| Shot | Draws | Triangles | fps | avg ms | p95 ms | max ms | Trees | Float |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| window-left | 143 | 664,072 | 44.99 | 22.22 | 33.4 | 33.4 | 3023 | 0 |
| window-right | 110 | 639,186 | 45.20 | 22.22 | 33.4 | 33.4 | 3022 | 0 |
| window-dusk | 150 | 780,960 | 45.17 | 22.22 | 33.4 | 33.4 | 3202 | 0 |
| exterior-bridge | 127 | 234,732 | 45.23 | 22.22 | 33.4 | 33.4 | 2581 | 0 |
| hub-approach | 156 | 501,434 | 45.06 | 22.22 | 33.4 | 33.5 | 2759 | 0 |
| hub-platform | 138 | 669,444 | 45.24 | 22.22 | 33.4 | 33.4 | 2288 | 0 |
| border-in | 155 | 703,088 | 45.41 | 22.22 | 33.4 | 33.4 | 3846 | 0 |
| border-out | 166 | 797,930 | 44.77 | 22.22 | 33.4 | 33.4 | 3685 | 0 |
| platform-wet | 140 | 674,660 | 45.40 | 22.22 | 33.4 | 33.4 | 2273 | 0 |
| bridge-low-sun | 142 | 245,076 | 45.21 | 22.22 | 33.4 | 33.4 | 2581 | 0 |
| window-glass | 147 | 695,144 | 45.36 | 22.22 | 33.4 | 33.4 | 3022 | 0 |
| cabin-night | 147 | 664,200 | 45.00 | 22.22 | 33.4 | 33.5 | 3023 | 0 |

All draw counts stay under 220 (max 166, same as v2.4.0). Triangles stay under 850 k (max 798 k,
border-out). Baselines in `tests/baselines/regions/jiangnan/` are updated.

## E1 — Jiangnan before → after (mean abs diff vs v2.4.0, 0–255)

Sheet: [`jiangnan-before-after.webp`](jiangnan-before-after.webp). Willow crops:
[`willow-crops.webp`](willow-crops.webp) (window-left, border-in, border-out, window-dusk, cabin-night).

| Shot | Diff | Shot | Diff |
| --- | ---: | --- | ---: |
| window-left | 6.89 | border-in | 4.57 |
| window-right | 2.80 | border-out | 9.12 |
| window-dusk | 3.15 | bridge-low-sun | 0.69 |
| exterior-bridge | 1.30 | cabin-night | 2.08 |
| hub-approach | 2.74 | window-glass | 0.20 |
| hub-platform | 0.59 | platform-wet | 0.58 |

The bridge shots move little in the mean because the change sits in a thin horizon band: the flat
empty plain behind the bridge now shows paddy cells, fish ponds and willow clumps.

## E2 — Control pack (alps, central-china, north-china-plain, hokkaido) vs v2.4.0

Sheet: [`control-before-after.webp`](control-before-after.webp).

| Region | Max diff | Mean diff | Notes |
| --- | ---: | ---: | --- |
| alps | 1.58 | 0.70 | none over the noise floor |
| central-china | 2.93 | 1.53 | none over the noise floor |
| north-china-plain | 5.59 | 2.42 | border-in sits inside the Jiangnan 25 km blend (as in v2.4.0: 5.60); the rest look identical by eye |
| hokkaido | 5.27 | 2.35 | run-to-run noise: two runs of the same build differ by up to 8.6 (falling snow) |

## E3 — Isolation test

`src/__tests__/jiangnanIsolation.test.ts`: the six transect points outside the band keep Jiangnan weight
0, `regionGrowsSpecies(w, 'weeping-willow')` is false there, and the terrain, landform and tree hash
snapshot recorded on v2.3.3 still matches. A new case checks that the willow swap is on inside each
Jiangnan blend band and off 50 m outside it.

## E4 — AI pre-check (blind subagent, 20 images)

| Region | Correct | v2.4.0 |
| --- | ---: | ---: |
| jiangnan | 5 / 5 | 5 / 5 |
| alps | 5 / 5 | 5 / 5 |
| central-china | 3 / 5 | 5 / 5 |
| north-china-plain | 2 / 5 | 2 / 5 |

Overall 75 % (v2.4.0: 85 %). Jiangnan 100 %, 0 alps confusions: gate passed. The two lost
central-china points are two dusk/night views answered `not-sure`; central China is not changed by this
PR. The reviewer named "weeping willows" and "silvery flooded paddies" on every Jiangnan view.

## E5 — Material notes (ground-scene realism rule)

| Surface | Seen | Likely cause | Next test |
| --- | --- | --- | --- |
| Paddy water (window-right) | Flooded cells read as pale silver plates; no plant rows break the reflection | Flat roughness 0.14 per cell with no row mask | Add a row mask to roughness and colour in the paddy node, A/B at fixed camera |
| Far lake water (bridge-low-sun) | Water meets the haze without a seam; the sun path is the existing water shader | Unchanged water material | Revisit with the canal PR |
| Fish ponds (exterior-bridge horizon) | Rectangles read correctly as ponds at range | — | — |

## E6 — Budgets

| Item | Base | Head | Budget |
| --- | ---: | ---: | ---: |
| Initial JS gzip | 536.0 KB | 539.0 KB | 550 KB |
| GLB total | 6.64 MB | 6.64 MB | 10 MB |
| Textures (files) | 2.43 MB | 2.43 MB | 4 MB |
| Region assets | 0 | 0 | lazy |

The willow leaf map is a 256 × 512 canvas texture made at boot (no file). The paddy node and willow
geometry add 3 KB gzip to the initial bundle; they move into the lazy Jiangnan chunk with the
building kit.

## E7 — Border soak (full: 491 s cross, 90 s dwell)

| Segment | Distance | fps | p95 ms | max ms | Slow |
| --- | ---: | ---: | ---: | ---: | ---: |
| central-china → jiangnan | 25,320 m | 44.99 | 33.4 | 33.5 | 0 |
| jiangnan → north-china-plain | 24,960 m | 44.99 | 33.4 | 33.5 | 0 |
| shanghai-hongqiao hold (platform) | 0 m | 45.00 | 33.4 | 33.5 | 0 |
| shanghai-hongqiao hold (window) | 0 m | 45.00 | 33.4 | 33.5 | 0 |

0 failures. Tree audit on both crossings: 0 floating, 0 out of terrain bounds.

## E9 — Release gates

`npm run verify:release` (full, WebGPU): typecheck, build, test (171 passed), check:budgets,
check:release, docs:check, wrangler dry-run, player baseline, visual/ground contact/FPS, region shot pack.
All passed.

## What still looks wrong

- The near willow in window-left sits behind the embankment and reads as one large mound; its top still
  shows a faint lighter sheen where the dome strands overlap.
- Flooded paddies are too uniform and too bright at mid range (see E5).
- No houses, canals or arch bridges yet; the crossing is still the generic cable-stayed bridge.
- At night (cabin-night) the willow is a dark dome with no strand detail; acceptable, but flat.
