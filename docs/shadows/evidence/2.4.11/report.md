# Tree shadow flicker at speed — v2.4.11 evidence

Base: v2.4.6 (`9410864`) plus the probe commit `a74818c`. Head: v2.4.11 (rebased on v2.4.10, which adds far horizon bands, reed LOD and atlas click-to-board; none casts tree shadows). Base numbers were measured on v2.4.6 plus the probe.

## Cause

The set of trees that cast shadows changed every frame. `ForestLodSystem.packVisibleInstances`
repacks about every 2 frames at cruise. Only trees within 42 m of the viewer cast, so trees crossed
that edge every frame and their shadows popped. A species with fewer than 14 casters lost all its
shadows, so a whole grove's shadow vanished in one frame when the count crossed 14 (see
`before-spike-frames.jpg`). The cascade maps themselves were already texel-snapped and stable.

## Probe

`npm run probe:shadows` (scripts/probe-shadows.mjs). Virtual 45 fps clock, seed 20261213, 17.8 h
local time, clear, train at cruise (~190 km/h), 135 frames per stretch. Each frame is drawn again
from the previous camera pose with trains hidden and the cascade fit frozen, so scene motion
cancels and only shadow change remains. Control run with shadows off: 0.00 on the window stretches, 0.12 % toggle on the exterior one.

| stretch | camera | mad (luma) | toggle % mean | toggle % max step | shadow-map renders/s |
|---|---|---|---|---|---|
| basel-zurich | window | 0.142 → 0.016 | 0.329 → 0.002 | 26.1 → 0.03 | 112.3 → 62.0 |
| zurich-sargans | window | 0.124 → 0.010 | 0.267 → 0.002 | 20.7 → 0.06 | 112.3 → 62.0 |
| salzburg-linz | window | 0.210 → 0.024 | 0.738 → 0.007 | 43.7 → 0.13 | 112.3 → 62.0 |
| salzburg-linz-ext | exterior | 1.468 → 0.241 | 3.084 → 0.194 | 78.7 → 3.3 | 114 → 114 |

The probe skips steps it cannot compensate: one origin shift per stretch, and on the exterior stretch
two frames where the exterior camera boom snaps in to clear a canopy.
Gate: `npm run probe:shadows -- --max-toggle 0.3` fails when the mean toggle on any stretch exceeds
0.3 % (base 0.27-3.08 %, head 0.002-0.194 %). It needs a local WebGPU Chrome, like verify:visual.

"toggle" = share of pixels whose luma changes by more than 1.4x between frames (a lit/unlit flip).

## Arena

Three runners on `a74818c`, one cross-judge. All runners and the judge are Claude (fable high, opus
high, parent model; judge opus high), so the "judge from another vendor" check could not be met.

| candidate | approach | window toggle max | renders/s | judge |
|---|---|---|---|---|
| A (parent model) | world-cell stipple fade of full canopies to 58 m, 66 m caster radius, 1/2/4 cadence in every mode | 0.03-1.44 % | 78.7 | 14/25 |
| B (opus) | shadow-only mid-crown proxies in a track box, slide-away fade, window cascades on drift/age | 0.004-0.09 % | 58.7 | 20/25 |
| C (fable) | shadow-only alpha-tested proxies in a view-placed track box, shrink-to-crown fade, window 1/2/4 with drift guard | 0.06-0.13 % | 78.7 | 21/25 |

Base: C. Best stability in every view (exterior 0.279 % vs 1.03 % B, 1.13 % A in the runners' own runs), natural dappled
shadows from the leaf map, cadence limited to the window seat so the train's own shadow never lags
outside, explicit origin-shift handling. The judge picked the same base.

Grafts:
- From B: window-seat cascades 1 and 2 render every 4th and 8th frame (C had 2nd and 4th), with
  8 m and 16 m spare cover and C's early render on drift. Renders 78.7 → 62/s.
- From A: wider PCF radius on the far cascades (1.5 and 2.0 texels) for softer, steadier far edges.
- From the judge: proxy cap 256 → 400 per species, so dense stands never hit a count cliff.

Rejected:
- A's stipple fade: it hashes the wind-swayed position, so fading trees sparkle; its full-detail
  casters out to 66 m add shadow-pass triangles; its cadence makes the train shadow judder outside.
- B's opaque proxy: the mid crown is alpha-cut cards, so crowns cast solid card shapes.
- B's per-tree track offset: C's side fade drifts slowly on curves but never pops; not worth the
  extra per-tree data.

## Release gates (v2.4.11)

On the v2.4.11 head (rebased on v2.4.10 at `442ba40`): typecheck, build, test, check:budgets,
check:release, docs:check, verify:player and verify:visual passed (max 156 draws, worst p95 33.4 ms,
~45 fps, 0 floating trees, 0 console errors). The probe numbers above are unchanged on this head.

Not passing, both outside this change:
- wrangler dry-run: `npx wrangler@4` could not install, because the local npm registry login had
  expired (E401). CI's release-guard runs it against public npm.
- verify:regions: 10 of 12 jiangnan shots pass (max 182 draws, 0 floating trees). window-glass
  differs from its baseline by 7.48 here and 7.45 on `origin/main` alone (limit 6). border-out is 6.6
  here and 5.99 on `origin/main`; the diff is a shifted view (the willows sit elsewhere), not shadows.
  The jiangnan baselines need a refresh on main.

`npm run bench:lighting -- --label after --compare before`:

| scene | avg ms | p95 ms | draws | triangles |
|---|---|---|---|---|
| exterior-golden-hour | 2.23 → 2.28 | 2.9 → 3.0 | 80 → 76 | 759,796 → 593,838 |
| exterior-overcast-snow | 2.23 → 2.24 | 3.6 → 3.4 | 67 → 70 | 559,016 → 495,784 |
| window-night-cabin | 2.76 → 2.68 | 3.5 → 3.6 | 160 → 163 | 713,154 → 657,014 |

## Images

- `before-spike-frames.jpg`, `after-same-frames.jpg`: two consecutive frames at the worst base step.
- `heat-<stretch>.jpg`: summed frame-to-frame change over 135 frames, same scale both sides.
- `frame-<stretch>.jpg`: the first probe frame (trains hidden).

## Visual cost

- Tree shadows come from low-detail leaf cards, so their edges are softer and less exact.
- Trees more than ~40 m to the side of the track no longer cast (base: 42 m circle).
- Places where the base dropped a species' shadows now have them (salzburg-linz).
- In the window seat, far shadows of other cars can lag up to 8 frames on curves.
