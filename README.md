# PR 962 · Sept-Îles → Oreway

Release candidate `2.4.40.84` at `999de01ccd0af2645c8419116a30a62cce883eca` on main `f79a5bae49715c943f5874fb1e0560ee8b630aa0`. Oreway is open. The [itinerary](guide.jpg) reads 39 of 194 open, up from 38. The version increments the third segment of 2.4.39.84.

## Seven refreshed views · Apple M1 Max · 2027-01-01

* [Chase](station-chase-day.jpg) and [overhead](station-overhead-day.jpg) show the pine and spruce fringe, gravel service lane, shed, relay cabin and tank. The service details are estimates.
* [Lounge 0](station-seat0-day.jpg) looks into the clearing. [Lounge 1](station-seat1-day.jpg) shows the lined wall and window behind the station sign.
* [Tunnel 1 south](tunnel1-south-day.jpg) has concrete returns over the exposed grass wedge. [Tunnel 2 north](tunnel2-north-day.jpg) shows continuous rails and sleepers through the arch. At km 104.217 the last daylight terrain sample changed from 0.34 m above rail level to 0.42 m below.
* Typecheck, docs check, 73 targeted tests in 13 files with one worker, five scoped hero checks and the scoped Vite build passed. The final lane and tree adjustment also passed the 9 Oreway and Sept-Îles tests. The new Oreway pack is 551,310 bytes raw and 328,345 bytes gzip. See [capture metadata](refresh.json).

## Earlier comparison and diagnostics

All other images and measurements below come from the earlier preview at `e3fb26a71cfd36f0523519dbc771f457c614a257`, evidence `038a1a58a4dce672a919781db3a5015d6a8955e6`. Its CPU, performance, budget and journey reports were retained as historical data. The seven linked files above replace the prior images in this archive. The previous frame rates predate the new trees.

## Strict comparison

| Section | Before P0/P1/P2 | After P0/P1/P2 | Added | Gone | Worsened | Fresh |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| New leg · full CPU | 2/9/7 | 0/0/1 | 0 | 17 | 0 | 0 |
| New leg · 10 ground windows | 0/0/205 | 0/0/172 | 21 | 54 | 61 | 82 |
| New leg · combined | 2/9/212 | 0/0/173 | 21 | 71 | 61 | 82 |
| Previous leg · full CPU | 0/0/7 | 0/0/7 | 0 | 0 | 0 | 0 |
| Previous leg · combined | 0/0/19 | 0/0/19 | 0 | 0 | 0 | 0 |

Main `156deddd5f02961b014cf05d4084bd605e2e408a` has no open leg starting at Sept-Îles. The new-leg comparison uses draft `cf2e1aa21d55e1e363a2843c7548810abcd12b99` with the same preview-only stop change on each side. The previous leg is paired directly against main, including the 600 m square at km 39.676. Strict Pass 1 always covered each full leg. The initial new-leg height check also lacked its reference row, separately from the fault counts.

The scene tool compared 600 m squares at km 4.94, 17.65, 18.45, 61.44, 82.989, 103.813, 163.67, 212.03, 230.295, 299.991. These are samples. Eight sites had no dependable street fit. The grade-order check matched 6 of 6 comparisons, clustered by the southern road crossing. Keep the ground flags and the global warning for 1,698 steep DEM steps (maximum 339 m). The only remaining CPU row is a 0.45 m road overlap near km 4.82. The height check sampled 149 places, with median error 1.5 m and maximum 24.2 m versus terrain. The 535 m platform datum is an estimate.

Full CPU rows and layer rows were graded and compared using the repository fault functions. The new leg had no main baseline. Review [rows](faults.json), [strict totals](strict.json), [layer details](levels.json), [changes](diff.json) and [Port-Cartier regression](sept-iles.json). Paired views use the same game coordinates. The km 29–34 blend only affects the distant hillside, and the final road split changed km 4.94 and the northern access road. Unaffected captures were reused. Both affected layer windows were remeasured.

## Rider checks

* [Loading](loading.jpg) uses a painted adaptation of [QuincyMorgan's CC0 Emeril photo](https://commons.wikimedia.org/wiki/File:Looking_north_from_Trans-Labrador_highway_rail_crossing_at_Emeril_zoomed.jpg), a regional Labrador reference. [Route guide](guide.jpg) and [northbound selection](sept-guide.jpg) show the itinerary in the preview.
* [Chase](station-chase-day.jpg), [platform](station-platform-day.jpg), [overhead](station-overhead-day.jpg), [seat 0](station-seat0-day.jpg), [seat 1](station-seat1-day.jpg). The name is readable. These station cameras were positioned on the rail with the train held still.
* Sept-Îles [dwell](seam-dwell.jpg), [release](seam-0.jpg), [departure](seam-1.jpg) and [moving](seam-2.jpg) advance 0, 0.026, 1.49 and 14.92 m without a visible reset. The through-ride test exercised the three stops both ways. Platform and moving saves resumed in both directions. [Browser reload](journey.json) retained the trip toward Sept-Îles within 0.1 m, while departure at 18.1 km/h resumed in cruise at 60 km/h. [Window after continue](continued.jpg).
* [Moving WINDOW](moving-seat.jpg) 43.67 FPS (877 frames, lowest second 41), [chase](moving-chase.jpg) 41.82 FPS (842 frames, lowest second 38.71). Both ran at 960 × 540 DPR 1, 5 s warm-up then 20 s measured, from about km 60.95 to 61.99. Zero frames over 50 ms or 100 ms, p95 33.4 ms in both. Within the requested 35–45 FPS band. See [timings](perf.json) and [capture metadata](views.json).
* Typecheck and docs check passed. Scoped Vitest with one worker passed 19 tests plus 3 in the open preview. Pack sizes, raw / gzip bytes, were Oreway 501342 / 312853, Sept-Îles 697497 / 347011 and Port-Cartier 892817 / 435332. The new leg measured about 1.73 MB. Only scoped packs and Vite previews were built.

## Visual review

Both tunnels have visible rail passages from both directions. The first portal is rectangular. The older light studies predate the wing repair. The Moisie abutments and channel edges look angular. Five openings with missing centreline data resemble short rectangular pools, especially near km 61.44 and 82.99. They preserve rail clearance but lack continuous stream geometry. River shapes and worsened ground rows remain outside this refresh.

| Clear weather · local solar hours | Day 13 | Golden 18.65 | Night 21.4 |
| --- | --- | --- | --- |
| Moisie | [day](moisie-bridge-day.jpg) | [golden](moisie-bridge-golden.jpg) | [night](moisie-bridge-night.jpg) |
| Moisie chase | [day](moisie-chase-day.jpg) | [golden](moisie-chase-golden.jpg) | [night](moisie-chase-night.jpg) |
| Tunnel 1 south | [day](tunnel1-south-day.jpg) | [golden](tunnel1-south-golden.jpg) | [night](tunnel1-south-night.jpg) |
| Tunnel 1 north | [day](tunnel1-north-day.jpg) | [golden](tunnel1-north-golden.jpg) | [night](tunnel1-north-night.jpg) |
| Tributary 60.89 | [day](tributary-bridge-day.jpg) | [golden](tributary-bridge-golden.jpg) | [night](tributary-bridge-night.jpg) |
| Canyon 61.44 | [day](canyon-bridge-day.jpg) | [golden](canyon-bridge-golden.jpg) | [night](canyon-bridge-night.jpg) |
| Canyon chase | [day](canyon-chase-day.jpg) | [golden](canyon-chase-golden.jpg) | [night](canyon-chase-night.jpg) |
| River 82.99 | [day](river83-bridge-day.jpg) | [golden](river83-bridge-golden.jpg) | [night](river83-bridge-night.jpg) |
| Tunnel 2 south | [day](tunnel2-south-day.jpg) | [golden](tunnel2-south-golden.jpg) | [night](tunnel2-south-night.jpg) |
| Tunnel 2 north | [day](tunnel2-north-day.jpg) | [golden](tunnel2-north-golden.jpg) | [night](tunnel2-north-night.jpg) |

Additional daylight bridges at [64.852 km](km64.852-bridge-day.jpg), [163.674 km](km163.674-bridge-day.jpg), [212.033 km](km212.033-bridge-day.jpg), [219.844 km](km219.844-bridge-day.jpg), [232.768 km](km232.768-bridge-day.jpg), [283.521 km](km283.521-bridge-day.jpg).

### Scope and limitations

The station [shot pack](station.json) has 10 WebGPU views. Its automated budget check failed on all 10 mean triangle counts (2.33–2.67 million versus 850,000), plus 241 departure draw calls versus 220. The ground check counted 104 trees in one shot, zero in the others, with no floating or out-of-bounds results. The partial landscape score was **not accepted**. Fidelity, roads, completeness, stability and performance each scored 2. Detail, richness and materials were unscored. Extra near, sweep and roads capture was stopped after the station pack to release the shared GPU. This score uses the completed pack only. Layout, dedicated stability, the global route run, full corridor refinement and blind review remain unmeasured.

The road at km 230.295 was long enough to disappear when its starting tile unloaded. Compare [original](road-original.jpg), [intermediate](road-long.jpg) and [split](road-split.jpg). The Moisie [overhead](moisie-overhead.jpg) and [km 82.99](river83-overhead.jpg) illustrate unresolved channel edges. The [hairpin](bend-overview-day.jpg) now blends both arms of the hillside. [Moving interior](ride-interior-2.jpg) was sampled separately from the measured rides.

No global station bake or release suite was run. No production verification or human review is claimed.

A second replay of the same save showed the [window](returnWindow.jpg), [daylight exterior](returnExterior.jpg) and [later exterior](returnLater.jpg). The train stayed on land beside the lake, which fills the window. The shoreline looks angular and the camp needs denser tree cover. The HUD shows “Maritimes, Canada” after departure. See [replay samples](return.json).

The largest increases in mapped ground discrepancy were a blank classification near km 18.48 (+3,883 m²) and grass over mapped water near km 83.04 (+3,348 m²). A “blank” mask alone does not prove a physical terrain hole. The CPU pass found no void cells. None of these flags was waived.
