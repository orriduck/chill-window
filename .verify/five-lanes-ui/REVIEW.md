# Readable wayfinding and standby

Goal: make the existing start, standby and timetable usable with keyboard input and a 390×844 touch layout.

The implementation starts at `c9912ea6c41408b3b62e7150967c83a155dbe928`. Build version remains `v2.4.211`. This is a draft candidate, not a merged or deployed release. The existing #433 progress/entry conditional swap is preserved.

## Ordinary journey

- Desktop Chrome 159.0.8154.110, Apple M1 Max, WebGPU/Metal 3, 1440×900. All 39 checks passed, including five rendered cruise windows. [Results](desktop-03/results.json).
- Desktop Chrome touch emulation, 390×844, WebGPU with renderer DPR 1.25. All 34 checks passed. This is not physical iPhone or iOS Simulator evidence. [Results](mobile-01/results.json).
- Both journeys used native entry and row activation, station search, Home/End navigation, focus trapping, Window/Exterior return, foreground standby, sound preference and resume. Both recorded zero console/page errors.
- Standby recorded zero 3D frames while position advanced. The desktop check advanced 3.481m over 3.2s. Escape and touch Resume both restarted rendering with elapsed position retained.

## Layout observations

The inherited read-only baseline used the same `v2.4.211` source and 390×844 touch viewport. Its mobile timetable scroll pane measured 189.2px. The candidate measures 446px with 15px station names. Desktop measures 511px with 16px station names. All 190 rows remain available, and the tested dialogs have no horizontal overflow.

| Surface | Before | Candidate |
| --- | --- | --- |
| Mobile timetable | [Baseline](before-mobile-timetable.png) | [Readable directory](mobile-01/timetable.png) |
| Mobile standby | [Baseline](before-mobile-standby.png) | [Full clock and region](mobile-01/standby.png) |
| Start | Existing progress/entry swap | [Desktop](desktop-03/start.png), [touch](mobile-01/start.png) |
| Two badges | Hover-only explanations on narrow screens | [Desktop](desktop-03/ride.png), [touch](mobile-01/ride.png) |
| Desktop timetable | Smaller directory and micro-badges | [Candidate](desktop-03/timetable.png) |
| Standby and resume | Hidden-tab implementation already existed | [Standby](desktop-03/standby.png), [resumed cabin](desktop-03/resumed.png) |

These captures were visually inspected. Small world-map labels retain their overview scale; the directory is the readable, keyboard-accessible station selector. Installed humanist fonts fall back to platform UI fonts. No Frutiger download or backdrop filter was added.

## Performance scope

Five ordinary eight-second Sargans departure/cruise windows kept the existing 45 FPS cap. No cap override, freeze, debug isolation or tracing was enabled. Each window contained 359–360 rendered frames.

FPS was 45.06, 44.97, 44.97, 44.98 and 44.84. Median was 44.97, with a range of 44.84–45.06. CPU p95 was 7.5–8.2ms against the 22.2ms cap interval. Frame interval p95 was 33.4ms. Render-submit p95 was 6.0–6.4ms; submission is not GPU completion time, so GPU reserve is not quantified.

End-of-run resources were 208 draws, 588,358 triangles, 904 geometries and 488 textures at 59.4 km/h. No models, textures or generated asset manifests changed.

The host was not performance-isolated. It had an inherited iOS 17.2 simulator/WebKit workload, and start load averages were 141.49 / 219.32 / 174.81. The persistent `lockf -k` inode was 995930483 before and after both successful probes. Earlier interrupted and split-lock attempts were not accepted as performance evidence. There is no controlled speedup claim or proof that every window strictly exceeded 45.00 FPS. Functional verification is complete; isolated GPU headroom remains unverified.

## Reproduce

`npm run verify:release -- --ci` passed all seven checks with one test worker and unchanged timeouts. The suite passed 1,133 tests across 99 files, with two existing TODOs. The initial JS budget check reports 468.5 KB gzip against 550 KB. The general WebGPU player/region/stability suites are skipped by `--ci`; the scoped real-browser journeys above were run separately. [Release log](release-serial.log).

Build first, then run one bounded probe at a time:

```sh
npm run build
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock timeout 148 node scripts/verify-wayfinding.mjs --mobile
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock timeout 148 node scripts/verify-wayfinding.mjs --perf
```

The harness reserves an unused preview port, keeps audio muted, records errors and actual renderer/device details, and closes its browser and preview. Optional-host fallback is covered by the scoped tests: a host without `enterStandby` omits the action.

The two approved shared hunks are the optional `TrainActions.enterStandby` declaration and its registration in `Engine.registerStoreActionsAndSubscriptions()`, which calls the existing `setBackgroundPaused(true)`. Motion, rendering policy, cabin state and persistence are unchanged.
