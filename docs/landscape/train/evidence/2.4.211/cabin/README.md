# Cabin interaction check

Compared v2.4.211 at `c9912ea6` with the cabin changes at `d16f1e41`. The local production builds ran on a shared M1 Max with 32 GB RAM. GPU tests ran one at a time. A pre-existing Safari simulator remained active during both builds. These are short local checks.

## Seat and controls

Left is the previous resting view. Right is the new one. The journal is within reach, the lantern stays mounted and the blanket has moved to the next bay.

![The same window seat before and after the framing change](comparison.webp)

Selecting the red headrest across the table moves the eye from Z −0.80 m to +0.80 m in the coach and changes its Z direction from +0.807 to −0.807. The upper rocker dims the cabin. The table light stays on its separate cove circuit.

![Reverse seat, then the same view after tapping the light switch](chairs.webp)

The touch replay opened the journal, used both window chairs, switched cars and restored separate light, cove and blind settings after a reload. Departing Zürich flipped the direction labels while the chair stayed in place.

![Chrome touch emulation at 390 by 844, showing the facing seats, journal and seat list](mobile.webp)

For the full seat sweep, run `node scripts/verify-interior-pipeline.mjs --out-dir .verify/interior` against a production build. All 26 seat and gaze combinations passed the 0.55 m obstruction check. The test observed 140 correctly versioned model and texture responses and saved a stamped note. The desktop walkthrough recorded zero new render pipelines during the tested seat, coach and view changes.

## Frame pacing

Chrome 159 WebGPU, 45 FPS cap, 1280 × 800 at DPR 1. The departure sample covers the last 600 frames of a 20-second run. Touch emulation used renderer DPR 1.25 on the same Mac. Each profile reports CPU submission and simulation work. It does not measure GPU time directly.

| Departure | Frames | FPS | Mean / p95 / max interval (ms) | CPU p95 (ms) |
|---|---:|---:|---:|---:|
| Desktop | 600 | 45.03 | 22.22 / 33.4 / 33.5 | 6.9 |
| Chrome touch emulation | 560 | 45.06 | 22.32 / 33.4 / 66.6 | 9.1 |
| Safari, iPhone 15 Simulator, iOS 17.2, WebGL 2 | 246 | 23.05 | 43.37 / 57 / 69 | 13 |

The desktop CPU p95 left about 15.3 ms against a 22.22 ms frame interval. The simulator missed the target. Physical phone behavior remains unverified.

At Zürich HB, fixed 22:30, clear weather, seed 20261213, the A–B–A–B runs averaged 45.12, 45.11, 45.00 and 44.94 FPS. Car 02 median draws changed from 199 to 204 and triangles from 706,685 to 708,209. Geometry count rose from 915 to 924 with textures steady at 488. The unchanged Car 04 camera measured 183 to 184 draws and 764,356 to 764,576 triangles. There is no reliable speed difference in these samples.

## Lighting comparison

The standard lighting benchmark used 240 uncapped frames per view at 1440 × 900, DPR 1.5. Before is on the left. The stress test had large spikes in both builds.

| View | Mean frame ms before / after | p95 ms before / after | Draws before / after |
|---|---:|---:|---:|
| Golden hour | 25.24 / 24.70 | 94 / 97.5 | 100 / 97 |
| Snow | 26.95 / 22.49 | 152.5 / 105.5 | 75 / 73 |
| Window at night | 25.34 / 20.04 | 132.7 / 88.5 | 159 / 164 |

![Golden hour, snow and cabin at night, with the base and candidate side by side](lighting.webp)

## Simulator control

An additional pair of clean Safari origins used the same iPhone 15 simulator, 393 × 659 at renderer DPR 1, WebGL 2, Zürich HB, 10:39 local time, clear weather, seed 20261213, lamps on and blinds open. Each build used its own resting Car 02 view. The candidate frames more of the opposite seat and table and less of the window in portrait.

| Stage | Base FPS | Candidate FPS | Base / candidate p95 interval (ms) | Base / candidate draws |
|---|---:|---:|---:|---:|
| Stopped | 26.92 | 25.98 | 43 / 49 | 180 / 203 |
| Departure | 21.99 | 21.27 | 50 / 60 | 184 / 208 |

At the moving endpoint the base drew 763,106 triangles with 280 geometries and 150 textures. The candidate drew 778,904 triangles with 297 geometries and 153 textures. CPU p95 was 16 and 15 ms respectively. This pair does not isolate the reason for the FPS difference. Both builds fell below the target.

![Safari Simulator at the platform and departing, each with base on the left and candidate on the right](simulator.webp)

## Train scoring scope

The [day and night seat scorecard](../score/scorecard.md) records a diagnostic failure under the historical rubric. The complete train capture exceeded its time window after four views. The focused rerun captured two seats under the older scoring protocol, without the live train-parts sweep or independent judges. It scored stability 2 and performance 0 on that scale. The ordinary gameplay observations above and the unresolved simulator frame rate are reported separately.
