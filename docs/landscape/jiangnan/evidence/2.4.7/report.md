# Far horizon bands, PR 1 — v2.4.7 evidence

Issue [#224](https://github.com/orriduck/chill-window/issues/224). Beyond 2 km, offline panoramas replace
3D far content: the `horizon-jiangnan-plain` ring and the `skyline-shanghai` arc near Shanghai Hongqiao.
The 3D Lujiazui cluster is gone; the generic Hongqiao towers, towns, viaduct and trees stay 3D.
Base: `origin/main` 9410864 (v2.4.6). Seed 20261213. Procedure: [`VERIFY.md`](../../VERIFY.md).
Asset contract: [`docs/landscape/horizons/README.md`](../../../horizons/README.md).

## E1 — Jiangnan shot pack, base → head

Sheet: [`jiangnan-before-after.webp`](jiangnan-before-after.webp) (left base, right head: hub-approach,
hub-platform, window-dusk, window-left). Crops: [`skyline-crop.webp`](skyline-crop.webp) (top base 3D
boxes, bottom head band), [`skyline-looks.webp`](skyline-looks.webp) (hub-approach at day, dusk, night,
rain, mist).

| Shot | Draws base → head | Triangles mean base → head | fps head | p95 ms | Diff |
| --- | ---: | ---: | ---: | ---: | ---: |
| window-left | 169 → 171 | 754,809 → 755,179 | 44.87 | 33.4 | 0.23 |
| window-right | 135 → 137 | 725,528 → 725,980 | 45.30 | 33.4 | 0.27 |
| window-dusk | 177 → 179 | 837,792 → 838,037 | 45.25 | 33.4 | 0.79 |
| exterior-bridge | 156 → 158 | 263,258 → 263,653 | 44.91 | 33.4 | 0.76 |
| hub-approach | 185 → 189 | 554,452 → 554,150 | 45.29 | 33.4 | 0.99 |
| hub-platform | 148 → 152 | 667,862 → 667,192 | 44.86 | 33.4 | 1.15 |
| border-in | 175 → 177 | 749,502 → 749,882 | 44.87 | 33.4 | 1.71 |
| border-out | 177 → 179 | 770,834 → 769,158 | 45.29 | 33.4 | 2.82 |
| platform-wet | 150 → 154 | 672,854 → 672,184 | 45.24 | 33.4 | 0.84 |
| bridge-low-sun | 156 → 158 | 263,336 → 263,728 | 44.88 | 33.4 | 1.27 |
| window-glass | 168 → 170 | 773,052 → 771,533 | 45.28 | 33.4 | 3.23 |
| cabin-night | 173 → 175 | 755,578 → 756,021 | 44.87 | 33.4 | 2.18 |

Each band is one draw and 192 (ring) or 80 (arc) triangles. Max draws 189 (limit 220). 0 floating trees.

**Triangles do not drop in this PR, and the band cannot make them drop.** A per-object breakdown at
window-dusk (847,849 mean in that probe) shows no 3D content beyond 2 km to replace: TerrainRing2 is
20,000 triangles and there is no skyline there. The 3D Lujiazui plus Hongqiao towers was under 10,000
triangles at hub-approach. The large items are `WetlandMarshReeds` 231,936, the train and interior about
240,000, forest 158,000 (all within 1.14 km) and grass 63,000. The reed fix is the next PR of this set.

## What the band looks like

- Skyline: Shanghai Tower, SWFC, Jin Mao and the Oriental Pearl Tower read clearly 3 km out of the left
  window on the approach; base showed pale untextured boxes.
- Edges: no dark fringe or white halo at the silhouette (`assets:horizons` fills the colour under
  transparent texels; checked at full resolution).
- Ground line: the band fades out over its lowest 28 m, so it meets the far water and terrain haze with
  no second colour (first attempt fogged the base and showed a light strip above the blue far water).
- Day, dusk (pink haze, first lights), night (emissive lights, dimmed by haze), rain (ghost outline),
  mist (washed out): [`skyline-looks.webp`](skyline-looks.webp).
- Parallax: the arc aims at the city's real position each frame, so it moves across the window on curves
  and widens on approach (26° to 60°). The plain ring is camera-centred (no parallax, correct at 4.7 km).

## Distance, haze and refraction

The skyline arc is drawn at a fixed 4.45 km, but its haze uses the real camera-to-city distance D, and the
arc sinks by the net Earth curvature less standard refraction, `(1 − 0.13) · D² / 2R`.

| Shot (window-right, clear 14:30) | Track distance | D | Weight | Sink | What shows |
| --- | --- | --- | --- | --- | --- |
| hub-approach | 1.4 km | 3.07 km | 1.00 | 0.6 m | Clear Pudong skyline (the shot in E1) |
| hub-approach − 10.5 km | 12.0 km | 4.33 km | 1.00 | 1.3 m | Faint grey towers behind the hills |
| hub-approach − 23.5 km | 24.9 km | 9.63 km | 0.27 | 6.3 m | City outside the window, weight low |

At 2–5 km the sink is under 2 m (under 1 px), so refraction changes nothing at the near hub; the distance
haze is what makes the far approach read right.

## E2 — Control pack, base → head

Sheet: [`control-before-after.webp`](control-before-after.webp). PR 1 ships no band outside Jiangnan.

| Region | Max diff | Mean diff | Base vs base (noise) |
| --- | ---: | ---: | ---: |
| alps | 0.86 | 0.38 | max 1.39, mean 0.49 |
| central-china | 4.34 | 1.51 | — |
| north-china-plain | 5.35 | 3.33 | — |
| hokkaido | 9.25 | 2.99 | max 8.21, mean 3.87 |

Both sides ran the same command (`--region alps --region central-china --region north-china-plain
--region hokkaido`). A first head run taken inside `review:regions` (Jiangnan first) gave alps up to
8.73: the earlier shots leave the window camera a few pixels off, so the order of regions matters.
All four are at the noise floor.

## E3 — Tests

- `horizonBands.test.ts` (new): file names, region-only loading, the 30 km / 15 km skyline fade, the
  Shanghai arc aimed out of the left window on the approach, no shadows, ≤ 200 triangles a band, off
  outside Jiangnan, textures dropped the moment the region assets are released.
- `regionAssetGate.test.ts`: horizon checks (name, 2048x512, alpha, size caps, missing emissive, URL leaks).
- `jiangnanIsolation.test.ts` unchanged and passing.

## E4 — AI pre-check (blind subagent, 20 images)

Jiangnan 5 / 5, alps 3 / 5, central-china 1 / 5, north-china-plain 0 / 5; 0 `alps` confusions; PASSED.
The reviewer named "Shanghai Pudong skyline (Shanghai Tower, SWFC, Jin Mao, Oriental Pearl Tower)" in
the hub-approach view. Ten autumn-woodland views got `not-sure` (same as v2.4.6).

## E6 — Budgets

| Item | Base | Head | Limit |
| --- | ---: | ---: | ---: |
| Initial JS gzip | 542.5 KB | 543.5 KB | 550 KB |
| `HorizonBandSystem` lazy chunk | — | 2.33 KB gzip | loads near Jiangnan |
| Horizon textures | — | 215.2 KB (3 files) | 1.5 MB, 256 KB albedo, 128 KB emissive |
| Textures total | 2.43 MB | 2.64 MB | 4 MB |

## E9 — Release gates

`npm run verify:release` (full, WebGPU): see the PR.

## What still looks wrong

- The Shanghai band reads hazier than a clear day would allow at 3 km; it matches the delta haze of the
  other far content.
- From 15–30 km the arc is held at 26° wide, larger than true size, so the city reads from afar.
- The jiangnan plain ring shows soft hills all round, also on legs with no hills in that direction.
