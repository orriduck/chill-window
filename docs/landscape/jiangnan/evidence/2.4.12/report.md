# Jiangnan baseline drift — v2.4.12 evidence

`npm run verify:regions -- --region jiangnan` failed on `origin/main` with window-glass 7.45 and border-out
5.99–6.6 (limit 6). Base: `origin/main` e3d7ce8 (v2.4.11). Seed 20261213. Chrome 159.0.8154.59 (unchanged
since 2026-12-08, before the baselines were written).

## Bisect (current baselines, one shot per run, `--shot`)

| Commit | What | window-glass | border-out |
| --- | --- | ---: | ---: |
| b29c477 (v2.4.4) | wrote the baselines | 7.46 | 5.88 |
| 9410864 (v2.4.6) | | 7.45 | 5.88 |
| f80587f (v2.4.7) | horizon bands (hills in the sky) | 7.45 | 5.99 |
| f8c4261, 522dbd0, 22e293a, 442ba40 | haze, reed LOD, Zurich skyline, atlas boarding | 7.45 | 5.98–5.99 |
| 313a010 | tree shadow proxies, far cascade cadence | 7.49 | 6.58 |
| e3d7ce8 (main) | | 7.49 | 6.58 |

Full 12-shot runs of one build moved by 2 per shot: main gave window-glass 3.49–5.52 and border-out
5.03–5.81 over five runs; b29c477 gave 5.46 and 5.09.

## Cause

No commit broke these shots. The baselines did not reproduce at the commit that wrote them.

1. **Wall-clock animation phase.** `Engine.elapsed` drives wind, water, cloud shadow and the seat
   micro-cadence. It counts real time since boot, so each capture took a random phase. The order of
   `--shot` filters changed the result (window-glass alone 5.28, after window-left 7.46).
2. **Uneven diff.** The baseline went 2160 → 640 WebP → 320 px; the capture went 2160 → 320 px. The same
   frame diffed against its own WebP gave 1.7–3.1, half the limit.

The later commits add small intended changes on top: f80587f +0.11 on border-out (horizon hills), 313a010
+0.59 (tree shadows from leaf-card proxies). The view did not move; the interior framing is identical.

## Fix

- `setElapsedForTest(seconds)`: the shot pack pins the clock at 120 s and steps it by 1/45 s per tick.
- The capture is encoded as the same 640 px WebP before the diff.
- All 12 Jiangnan baselines refreshed: the old ones held a random phase.

## Result

| Check | window-glass | border-out | All 12 shots, max |
| --- | ---: | ---: | ---: |
| Run 1 vs new baselines | 0 | 0.39 | 2.25 (hub-platform) |
| Run 2 vs new baselines | 0 | 0.40 | 2.25 (hub-platform) |
| `--shot window-left --shot window-glass --shot border-out` | 0 | 0.35 | 1.24 |

Before (old baseline) → after (new baseline): [`window-glass-before-after.webp`](window-glass-before-after.webp),
[`border-out-before-after.webp`](border-out-before-after.webp); window crops
[`window-glass-crop.webp`](window-glass-crop.webp), [`border-out-crop.webp`](border-out-crop.webp).

Control pack (`--review`: jiangnan, alps, central-china, north-china-plain): PASSED.
