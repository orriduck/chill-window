# Jiangnan pilot PR 5 — v2.4.4 evidence

Shanghai skyline on the Hongqiao approach, plus the two taste notes from the PR 4 review: lime-washed
walls stay pale grey-blue at dusk, and the box-girder viaduct gets concrete weathering, pier-foot wet
bands and a contact collar at the waterline. Base: `origin/main` 876e9e0 (v2.4.3). Seed 20261213.
Procedure: [`VERIFY.md`](../../VERIFY.md).

## E1 — Jiangnan shot pack (head)

| Shot | Draws | Triangles | fps | avg ms | p95 ms | max ms | Trees | Float |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| window-left | 169 | 783,780 | 45.06 | 22.22 | 33.4 | 33.4 | 2918 | 0 |
| window-right | 135 | 739,058 | 45.29 | 22.22 | 33.4 | 33.4 | 2918 | 0 |
| window-dusk | 177 | 862,724 | 45.22 | 22.22 | 33.4 | 33.4 | 3046 | 0 |
| exterior-bridge | 153 | 268,878 | 45.36 | 22.22 | 33.4 | 33.4 | 2471 | 0 |
| hub-approach | 185 | 547,098 | 45.35 | 22.22 | 33.4 | 33.4 | 2658 | 0 |
| hub-platform | 148 | 689,210 | 45.13 | 22.22 | 33.4 | 33.4 | 2252 | 0 |
| border-in | 163 | 729,606 | 45.26 | 22.22 | 33.4 | 33.4 | 3650 | 0 |
| border-out | 175 | 789,834 | 44.71 | 22.22 | 33.4 | 33.5 | 3642 | 0 |
| platform-wet | 150 | 694,202 | 44.84 | 22.22 | 33.4 | 33.4 | 2223 | 0 |
| bridge-low-sun | 128 | 257,210 | 45.30 | 22.22 | 33.4 | 33.4 | 2471 | 0 |
| window-glass | 159 | 766,626 | 45.33 | 22.22 | 33.4 | 33.5 | 2918 | 0 |
| cabin-night | 173 | 783,446 | 45.38 | 22.22 | 33.4 | 33.4 | 2918 | 0 |

Max draws 185 (limit 220). The skyline is one merged mesh, built only within 22 km of Shanghai
Hongqiao; it adds one draw to hub-approach.

**Triangle reading for window-dusk.** The count is one frame, and it cycles frame to frame with the
staggered shadow-cascade updates (164 / 167 / 173 / 177 draws). The release run of the same build read
833,488. A 400-frame probe at the window-dusk spot gives the same spread on base and head:

| Build | Mean | Min | Max |
| --- | ---: | ---: | ---: |
| v2.4.3 (876e9e0) | 821,641 | 777,142 | 880,996 |
| v2.4.4 (head) | 821,957 | 758,524 | 873,978 |

This PR adds no triangles at that spot (no viaduct, no skyline there). The peaks above 850 k exist on
main too; they come from the shadow cascades, not from Jiangnan art.

## E1 — Jiangnan before → after (mean abs diff vs v2.4.3)

Sheet: [`jiangnan-before-after.webp`](jiangnan-before-after.webp). Crops:
[`skyline-crop.webp`](skyline-crop.webp) (hub-approach, left window: Oriental Pearl, Shanghai Tower,
SWFC, Jin Mao in haze), [`viaduct-crop.webp`](viaduct-crop.webp) (exterior-bridge: weathered piers,
wet bands, contact collars), [`town-dusk-before-after.webp`](town-dusk-before-after.webp) (top v2.4.3,
bottom v2.4.4: walls pale grey-blue instead of brick red).

| Shot | Diff | Shot | Diff |
| --- | ---: | --- | ---: |
| window-left | 0.57 | border-in | 0.33 |
| window-right | 0.42 | border-out | 0.72 |
| window-dusk | 0.32 | bridge-low-sun | 0.50 |
| exterior-bridge | 0.61 | cabin-night | 0.38 |
| hub-approach | 0.96 | window-glass | 0.38 |
| hub-platform | 0.02 | platform-wet | 0.56 |

## E2 — Control pack vs v2.4.3

Sheet: [`control-before-after.webp`](control-before-after.webp).

| Region | Max diff | Mean diff | Head vs head (noise) |
| --- | ---: | ---: | ---: |
| alps | 1.62 | 0.49 | — |
| central-china | 1.84 | 1.00 | — |
| north-china-plain | 2.89 | 1.59 | max 8.26, mean 2.91 |
| hokkaido | 2.44 | 1.35 | max 6.44, mean 2.19 |

Two runs of the same head build differ more than base vs head, so these diffs are run-to-run noise.
Mean luma moves by at most 0.3.

## E3 — Isolation and kit audits

- `jiangnanSkyline.test.ts` (new): every generic tower site stands ≥600 m from the track and inside
  Jiangnan; the skyline builds near the hub with 4 landmarks and nearest tower ≥600 m from the track
  (measured with the real track distance, not the track-frame offset), and clears 60 km away.
- `jiangnanIsolation.test.ts`: the v2.3.3 outside snapshot still matches.
- Skyline material: no scene fog (it would erase anything past ~3 km); its own haze, capped at 55 %,
  fades it to the sky horizon colour. Windows light at night.
- Tower heights and footprints: OpenStreetMap, ODbL 1.0 (row in `REFERENCES.md`).

## E4 — AI pre-check (blind subagent, 20 images)

| Region | Correct | v2.4.3 |
| --- | ---: | ---: |
| jiangnan | 5 / 5 | 5 / 5 |
| alps | 5 / 5 | 5 / 5 |
| central-china | 1 / 5 | 5 / 5 |
| north-china-plain | 0 / 5 | 0 / 5 |

Jiangnan 100 %, 0 alps confusions, PASSED. The reviewer named the skyline in the hub-approach view
("hazy Shanghai-like skyline (TV tower, supertall towers)"). It answered `not-sure` on eight plain
autumn-forest views; central-china and north-china-plain are not touched by this PR.

## E6 — Budgets

| Item | Base | Head | Budget |
| --- | ---: | ---: | ---: |
| Initial JS gzip | 542.0 KB | 542.5 KB | 550 KB |
| Lazy `WaterTownKit` chunk (with skyline) | 5.35 KB | 8.55 KB gzip | loads near Jiangnan |
| GLB / textures | 6.64 / 2.43 MB | 6.64 / 2.43 MB | 10 / 4 MB |

## E7 — Border soak

| Segment | Distance | fps | p95 ms | max ms | Slow |
| --- | ---: | ---: | ---: | ---: | ---: |
| central-china → jiangnan | 25,320 m | 44.99 | 33.4 | 33.5 | 0 |
| jiangnan → north-china-plain | 24,960 m | 44.99 | 33.4 | 33.5 | 0 |
| shanghai-hongqiao hold (platform) | 0 m | 44.99 | 33.4 | 33.5 | 0 |
| shanghai-hongqiao hold (window) | 0 m | 45.00 | 33.4 | 33.5 | 0 |

## E9 — Release gates

`npm run verify:release` (full, WebGPU): all passed.

## What still looks wrong

- The skyline is pale and flat: towers are untextured glass-grey boxes, with no facade bands. It reads
  as Shanghai by silhouette only.
- The Oriental Pearl stands well apart from the tower cluster in the hub-approach crop.
- A red-walled generic station village still stands near Shanghai Hongqiao (existing station kit).
- Viaduct deck: the weathering is subtle at shot distance; the deck side still reads mostly flat grey.
- Dusk houses: walls are now pale grey-blue, but the roofs and walls are close in value at a distance.
- Flooded paddies remain bright in low sun; arch footbridges still have no steps or balustrades.
