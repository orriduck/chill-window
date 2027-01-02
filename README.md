# Menihek, PR 963

Release 2.4.42.87 at 9f69b325e8f79b91604a646bcba221f0ba02c87b. Scene toolkit on Apple M1 Max, WebGPU, 60 FPS target after #973. The entry and itinerary show the normal passenger experience. The station and dam previews use diagnostic camera positions. Passenger service ends at Menihek. The dam is about 1.7 km beyond it and was inspected with the normally closed continuation enabled.

All published JPEGs and both moving trials were captured on the rebased release. The station scenes use a local Menihek-only pack bake. Unchanged neighbouring preview packs were hash-checked against the deployed index.

## Observations

- Exact main-line lock for Schefferville is 54.4585219, −66.5987006, estimated rail elevation 489.0 m, bearing 328.6°, through way 189707451. Keep the next profile above the upstream reservoir at 484.5 m. The 466 m lower pool is separate.
- Miron and the second inlet are the two mapped railway bridge intervals. The inlet is a short polygon opening. Snow scenes show winter ground cover. No additional trestles or ice physics were added.
- The dam crest, generating hall, service road, sheds, windbreaks and tank are estimated. The banks below the dam are steep. The conifer mix uses the available spruce and pine models.
- A resumed ride at Emeril remained on the same station from dwell at 37296593.00 m through departure at 37296593.57 m and 37296628.88 m.
- Moving WINDOW and chase, each over 1.06 km at 960 × 540 DPR 1 after 5 s warm-up. WINDOW and chase both measured 60 FPS. Both had 16.7 ms p95, 16.8 ms max, zero hitches over 50 ms and zero severe hitches over 100 ms. Peak draws were 263 and 167. See perf.json for frame counts and route positions.
- Direct Vite production build, typecheck, docs check and all 94 targeted tests in 20 files passed. The Menihek-only bake passed clearance and all eight pack checks, including meshopt and GPU instancing. The pack measured 414 KB raw and 235 KB gzip.

## Full-leg strict results

| Leg | Base | P0/P1/P2 before | After | Added | Worsened | Gone |
| --- | --- | --- | --- | --- | --- | --- |
| Emeril Junction → Menihek | 196cbe0c, opened before fixes | 0/1/2 | 0/0/2 | 0 | 0 | 1 P1 |
| Oreway → Emeril Junction | f2d3dfc0, main | 0/0/0 | 0/0/0 | 0 | 0 | 0 |
| Sept-Îles → Oreway | f2d3dfc0, main | 0/0/1 | 0/0/1 | 0 | 0 | 0 |

Main ends at Emeril. The new line comparison uses its first open revision for the same route and the same measurements. The bridge-as-bank at game km 113.529 is gone. The two unchanged P2s are lateral highway grades near km 1.910 and 1.945. Coarse wilderness relief remains an estimate.

## Separate high-resolution station check

The prior stock 1440 × 900 DPR 1.5 station run at ffcb8328 (v2.4.42.86, before the frame limiter changed in #973) failed 14 thresholds. All ten views exceeded 850k triangles (2.22–2.54 million mean). Departure peaked at 242 draw calls against 220. Exterior measured 39.11 FPS, 25.55 ms mean, p95 50 ms and 50.1 ms max. Other shots measured 44.91–45.24 FPS. These are separate from the moving WINDOW/chase samples. This package does not claim a full landscape acceptance pass.

The scoped landscape score (runs and near shots) returned **NOT ACCEPTED**. Fidelity, richness, material, roads, completeness, stability and performance each scored 2. Detail was unscored. Layout, the horizon sweep, the stability suite and the full route run were outside these two parts. The moving tests above were repeated under the new adaptive 60 FPS policy. The older moving samples were 43.26 and 43.71 FPS under the 45 FPS cap with no hitches.

| View | Frames | FPS | Mean triangles | Max draws | p95 ms | Max ms |
| --- | --- | --- | --- | --- | --- | --- |
| arrive | 120 | 45.22 | 2515488 | 194 | 33.4 | 33.4 |
| depart | 120 | 45.22 | 2543797 | 242 | 33.4 | 33.4 |
| exterior | 120 | 39.11 | 2336660 | 143 | 50 | 50.1 |
| skyline | 120 | 45.2 | 2501237 | 198 | 33.4 | 33.4 |
| top-2km | 120 | 45.19 | 2217681 | 166 | 33.4 | 33.5 |
| aerial | 120 | 44.92 | 2299081 | 181 | 33.4 | 33.4 |
| horizon-0 | 120 | 44.91 | 2414246 | 190 | 33.4 | 33.4 |
| horizon-90 | 120 | 45.19 | 2462471 | 196 | 33.4 | 33.4 |
| horizon-180 | 120 | 45.24 | 2347306 | 187 | 33.4 | 33.4 |
| horizon-270 | 120 | 44.92 | 2370454 | 187 | 33.4 | 33.4 |
