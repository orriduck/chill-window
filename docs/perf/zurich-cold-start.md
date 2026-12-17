# Zurich HB cold start (v2.4.44 → v2.4.46)

Probe: `npm run build && npm run probe:zurich -- --headed --secs 60` (`scripts/probe-zurich-cold.mjs`).
Fresh profile and cache, waits for the entry buttons, clicks Continue, then watches 60 s. Real Chrome with WebGPU (Metal), under the GPU lock, 2026-12-16.

## Before and after

| Measure | Live v2.4.44 (headed) | This branch (headed) |
|---|---|---|
| Page open to entry buttons | 5.0–5.4 s | 5.5–5.8 s |
| Station kit state at entry | `building`, reveal 0 | `ready`, reveal 1 |
| Entry to first kit building | 6.7–6.9 s | 0 s (already shown) |
| Entry to kit fully faded in | 9.1–9.5 s | 0 s |
| Kit build CPU (`buildMs`) | 1.17–1.19 s, in 3 ms slices | 1.18 s, in 14 ms slices behind the loading screen |
| Longest main-thread block after entry | 0 ms | 0 ms |
| Longest frame after entry | 150–166 ms | 0 ms over 100 ms |
| Longest main-thread block while loading | 1.19 s | 1.22 s (same; see below) |
| 3D view after entry (shots 22–58 s) | 10 identical shots: frozen | 10 identical shots: frozen (PR 259 render target; fixed in a separate PR) |

Same picture headless (live: first building 7.1 s after entry, no long task) and with `--pick --dpr 2` (atlas boarding, Retina scale).

## Freeze control

The probe fails when the 3D view stops changing. Control run on main with the scene pass render target left out of
`compileForScenePass` (local only, not shipped): 10 different shots, no freeze. With it (live, main, this branch): 10 identical shots.

## Left over

- One 1.2 s main-thread block while loading, before and after this change: the first `RenderPipeline.render()` builds the
  post-processing node materials synchronously (about 80 % of the block), plus `Soundscape.prewarmAudioDevice` (about 12 %).
  CPU profile of the boot, `Profiler` sampling at 200 µs.
