# Cabin review

The goal was to keep the facing chairs and table controls usable while reducing the cost of the new view. The fixed-angle checks separate changes to the cabin from changes in the scenery visible through the window.

Compared base `c9912ea6`, the [submitted implementation](../README.md) at `d16f1e41` and the review build at `b89e5921`. The submitted PR head `1d002ee7` differed from its implementation only in evidence. Both original production bundles reproduced byte for byte in an isolated checkout.

## What changed

- The browser could run a delayed update after the passenger picked the original coach again. Selecting 04 and then 02 from Car 02 ended in 04 in the original Chrome replay and regression test. Only the latest selection can now commit. Reduced motion also skips camera glides inside the train.
- Portrait framing depends on the viewport shape. A shorter viewport shows more of the window. A tall, narrow viewport keeps the opposite headrest and the wall switches in reach. The camera points a little lower to expose more of the journal above the controls.
- The 42 chairs were already grouped by material. A draw trace found separate back and front passes on the dust, sunbeams and tea steam. Each now uses one double-sided pass. Glass, lamps, shadow casters, object placement and picking stay intact. The cabin updates the selected coach’s blinds, privacy panels and door directly.

## What the draw trace found

On a separate production Chrome WebGPU pass with a 393×659 touch viewport, the renderer submitted these median workloads. The stopped fixed control used the original seat eye and rotation on all three builds.

| Build | Rest draws / triangles | Fixed draws / triangles | Geometries / textures |
|---|---:|---:|---:|
| Base | 177 / 655,861 | 177 / 655,861 | 915 / 488 |
| Submitted draft | 195 / 694,806 | 178 / 655,853 | 924 / 488 |
| Review | 188 / 679,838 | 175 / 655,775 | 924 / 488 |

At fixed pose, the draft drew the lantern in three batches in place of two blanket batches. The review removed one redundant pass each for the steam, dust and sunbeams, a total of three draws and 78 submitted triangles. The opaque mesh list and the rest of the scene matched the draft. At the new rest angle four fewer non-cabin draws accounted for the other 14,890 triangles. The scene still draws more than base at rest. The closer view of the chair, journal and fixtures costs some scenery through the window. No comparison establishes a timing gain.

![Chrome touch viewport showing base, submitted framing and reviewed framing](portrait.webp)

### Car 05 draw limit

One of 26 poses exceeded 220 draws. The suite corridor at yaw 0 recorded 232 draws in the sweep, compared with 233 in the submitted sweep. A separate Chrome WebGPU trace held all three builds at the same Alpine route position (11,200 m), seat 2, yaw 0, 1280×800 and DPR 1.5. Residual camera sway moved the eye less than 1 mm between captures. Median draws and triangles were 236 / 709,182 on base, 239 / 709,830 on the draft and 238 / 709,826 on review. The non-cabin submissions matched. The laptop display and two spyglass pieces added three draws. Steam lost one duplicate pass. The remaining two extra draws keep the mounted props present. The 220-draw limit remains exceeded here on all three builds.

## Interaction checks

The Chrome touch replay at 390×844 opened the page through the steam, stamped text containing the cabin shortcuts, selected both chairs across the table and operated both rockers, the kettle and the blind. The journal, lamp and cup remain mounted. The bottom controls still cover part of the table.

![Submitted journal entry, opposite chair and dimmed lantern on the table](touch.webp)

A draw observer tracked 48 lounge meshes and sampled 53 animation ticks across the turn. It compared coach-local transforms, material and geometry identities and the sets of submitted meshes on return. After the ride returned to the starting chair, all 40 visible tracked mesh IDs matched. The 32 visible tracked mesh IDs at the opposite seat matched after switching coaches and after going outside and back. All six mounts matched. The sleeper door, privacy curtain and selected seat survived a visit to another coach and a reload. The rapid 04 then 02 sequence ended in 02. Reduced motion, absent native transitions, rapid view and bracket keys and reversal labels passed. The checks cover these journeys only.

The desktop replay selected all four chairs by clicking their Blender surfaces. Fifty animation ticks showed no unexpected mesh or transform changes. Returning to the same seat after a coach or view change restored the same submitted mesh IDs. The journal accepted shortcut characters as text. Both Chrome journeys restored saved state and reported no new pipelines during the traced transitions.

## Desktop

Five alternating base and review runs at Zürich HB used Chrome WebGPU, 1280×800, DPR 1, clear weather at 10:39, seed 20261213 and the shipping 45 FPS limit. Each build had one warm tab. The inactive tab rendered zero frames during each sample. The fixed view used the same baseline eye, target and field of view. Rest and departure used each build’s own camera. The 30 short intervals had no page, console, HTTP or request errors.

| View | Frames, base / review | Base FPS, median and range | Review FPS, median and range | Draws, base / review | Triangles, base / review |
|---|---:|---:|---:|---:|---:|
| Rest | 327 / 327 | 45.20 (45.18–45.43) | 45.10 (44.62–45.28) | 195 / 197 | 706,493 / 707,939 |
| Fixed | 329 / 328 | 45.33 (45.19–45.36) | 45.18 (44.82–45.37) | 195 / 198 | 706,493 / 707,971 |
| Departure | 676 / 677 | 45.07 (44.92–45.18) | 44.93 (44.91–45.17) | 195 / 197 | 703,493 / 704,939 |

The departure intervals on both builds had a mean, p50, p95 and maximum of 22.22, 16.7, 33.4 and 33.5 ms respectively. CPU p95 changed from 6.1 to 6.8 ms. The review build had about 15.4 ms of CPU time left in a 22.22 ms interval. The renderer counted 915 geometries and 488 textures on base and 924–925 geometries and 488 textures on review. Timing ranges overlap. CPU submission does not establish GPU completion or sustained headroom.

See the [per-run measurements](runs.csv) for frame distributions, train time, submission time and workload counts.

## Safari Simulator

The iPhone 15 Simulator used iOS 17.2 Safari, WebGL 2, 393×659 at DPR 1 and the same weather, clock and train state. The baseline eye was (0.66, 2.47, −0.80) m in Car 02. At rest the fixed camera quaternions matched exactly. Both trains advanced to within 0.5 m of each other on the fixed departure. End-of-window counts can include different shadow passes.

| Fixed departure | Base | Review |
|---|---:|---:|
| Rendered frames | 155 | 152 |
| FPS | 23.46 | 23.15 |
| Mean / p50 / p95 / worst interval, ms | 42.61 / 37 / 48 / 433 | 43.13 / 37 / 48 / 510 |
| CPU / train / submission p95, ms | 14 / 1 / 10 | 13 / 1 / 9 |
| Draws / triangles | 184 / 752,243 | 182 / 752,157 |
| Geometries / textures | 279 / 150 | 293 / 153 |

Both builds missed 45 FPS. The baseline already needs about 20 ms less per frame. The fixed comparison does not isolate a speed difference. Other CPU tests and a pre-existing simulator remained active on this shared M1 Max. The browser and simulator probes held the same retained GPU lock. WebKit and the compositor can execute work after the CPU returns. No completed GPU timing, physical iPhone test or Chrome startup verdict is available. The broader mobile performance and crash investigation stays with PHONE.

### Ordinary Safari camera

The second pair used the shipping seat view for four seconds at rest and ten seconds after departure. Draws and triangles are per-frame medians. Geometries and textures are end counts. Frame intervals show mean / p50 / p95 / maximum. CPU shows total / train / submission p95.

| View | Build | Frames | FPS | Frame ms | CPU ms | Draws | Triangles | Geometries / textures |
|---|---|---:|---:|---|---|---:|---:|---|
| Rest | Base | 121 | 29.72 | 33.68 / 33 / 40 / 105 | 9 / 1 / 7 | 180 | 670,545 | 276 / 150 |
| Rest | Review | 115 | 28.12 | 35.51 / 35 / 42 / 53 | 10 / 1 / 8 | 191 | 694,522 | 290 / 153 |
| Departure | Base | 254 | 25.21 | 39.65 / 35 / 48 / 336 | 14 / 1 / 10 | 184 | 752,247 | 280 / 150 |
| Departure | Review | 236 | 23.33 | 42.83 / 38 / 50 / 334 | 15 / 1 / 10 | 195 | 699,272 | 294 / 153 |

The trains ended 0.04 m apart. The review camera sees different passing scenery. Its median departure workload had 11 more draws and 52,975 fewer triangles. The two builds used different resource pools, with 14 more geometries and three more textures on review. During the base and review runs the one-minute host load averages rose from 21 to 208 and from 18 to 237 respectively. Neither this pair nor the earlier submitted pair (21.99 vs 21.27 FPS) establishes a speed change. Both the ordinary and fixed baselines fall well short of the target.

After timing, synthetic touch pointer events in Safari opened the journal at (320,502), moved to the opposite chair at (330,258) and dimmed the lamps at (135,197). All four Simulator runs finished without a reported page error or unhandled rejection. These checks did not exercise physical touch input.

![Safari Simulator at rest and departing from Zürich HB with each build](simulator.webp)

## Scope of the result

The reviewed build passed the focused cabin interactions and all 26 interior poses. All 140 model and texture requests carried a matching content hash. The release check in CI mode passed all seven stages, including 1,132 tests with two todo. No station assets, frame limit, renderer policy, startup or audio code changed in this review. The short desktop runs were near the cap. **Cross-device 45 FPS with headroom remains unverified.**
