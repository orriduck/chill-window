# Jiangnan pilot — verification plan

Written before any Jiangnan art (phase 1 of [`../../LANDSCAPE_PLAN.md`](../../LANDSCAPE_PLAN.md)).
Every phase 1 PR must bring the evidence below. References: [`README.md`](README.md).

## 1. Terms

| Term | Meaning |
| --- | --- |
| Jiangnan zone | Route distances `s` where `sampleRegionWeights(s)` gives `jiangnan` a weight above 0: the legs of stations 61–66 (Wuhu → Nanjing South) plus the two 25 km blend bands into `central-china` and `north-china-plain` |
| Outside | Every other `s`. Nothing there may change |
| Base | The `origin/main` commit the pilot starts from (phase 0 part 3 merged). Its shots are the "before" side of every comparison |
| Shot pack | The 12 fixed shots of `npm run verify:regions -- --region jiangnan` (seed 20261213), see section 3 |
| Material shots | `platform-wet`, `bridge-low-sun`, `window-glass`, `cabin-night`: the 4 shots that follow Chen's ground-scene realism rule |
| Noise floor | The largest 320 px mean diff between two runs of the same commit. Phase 0 measured 2–4; since v2.4.12 (fixed-step animation clock, both sides diffed as the same 640 px WebP) it is 0–2.3 |

## 2. Evidence each PR attaches

| # | Evidence | Command | Pass rule |
| --- | --- | --- | --- |
| E1 | Jiangnan shot pack, before and after, with diff images | `npm run verify:regions -- --region jiangnan` at base and at head | The shots the PR targets (section 5) change; frame gates of E6 hold; baselines updated on purpose with `--update-baseline` |
| E2 | Outside control pack | `npm run verify:regions -- --region alps --region central-china --region north-china-plain --region hokkaido --out-dir <dir>` at base and at head, then the two folders diffed with `scripts/lib/imageDiff.mjs` (controls have no committed baselines) | Every control shot outside a Jiangnan blend band diffs at or below the noise floor (+1). `border-*` shots of the two neighbours may change only inside the band |
| E3 | Outside isolation test (headless) | `npm test` (new `jiangnanIsolation.test.ts`, first PR) | For a fixed transect where the Jiangnan weight is 0: palette uniforms, discrete kit picks and the hash of all tree, house and bridge placements equal the committed base snapshot |
| E4 | AI pre-check scores, before and after | `npm run review:regions`, then the AI answers scored with `-- --score` | Jiangnan correct count never drops between PRs; final pilot PR ≥ 80 % (4 of 5 Jiangnan views) and 0 confusions with `alps`. Before: Jiangnan 0/5, overall 15 % |
| E5 | Material review (section 4) | Fixed-camera A/B of the 4 material shots | Each item in section 4 passes, or the PR names the gap and the next test |
| E6 | Frame timing and render cost | Shot pack JSON + `npm run soak:borders -- --region jiangnan` | See section 6 |
| E7 | Asset budgets | `npm run check:budgets` (includes `check:regions`) | See section 6 |
| E8 | Audits | `npm test`, `npm run audit:loop` | 0 failures (section 7) |
| E9 | Release gates | `npm run verify:release` locally (WebGPU) and CI `release-guard` | All green |

The final pilot PR also brings E10 (blind A/B pack, section 8). E11 (silent ride, section 9) is dropped.

**Where evidence goes.** Raw PNG and JSON stay in `.verify/jiangnan/<version>/` (not in git). Each PR
commits one before | after | diff contact sheet per shot group as WebP (≤ 250 KB total) under
`docs/landscape/jiangnan/evidence/<version>/` and links it from the PR body. Long tables (per-shot
timing, diff numbers, AI answers) go in a PR comment or `evidence/<version>/report.md`.

## 3. Shot pack

The 12 shots come from `src/world/regions/RegionShots.ts` (phase 0 part 3). Jiangnan pins these through
`verificationShots` once the art exists:

| Shot | Must show after the pilot |
| --- | --- |
| `window-left`, `window-right` | Paddy grid with bunds, canals, a water-town cluster (white walls, dark roofs) within 300 m |
| `window-dusk` | Same land at 18:36, lit windows in the houses, haze over water |
| `exterior-bridge` | Pinned to a canal or lake crossing: box-girder viaduct on T-piers, water below |
| `hub-approach` | Shanghai Hongqiao approach: slab towers, far skyline cards (Lujiazui mixture) |
| `hub-platform` | Hongqiao platform with the surrounding kit, no alpine ridges behind |
| `border-in`, `border-out` | Kits mixed at 75 % and 25 % of the band; no seam, no hard edge |
| `platform-wet` | Rain on the Hongqiao platform (material) |
| `bridge-low-sun` | Same crossing as `exterior-bridge` at 17:48, sun path on the water (material) |
| `window-glass` | Oblique view across glass and table with the Jiangnan scene behind (material) |
| `cabin-night` | Seat 0 at 22:30 (material) |

## 4. Material review (Chen's ground-scene realism rule)

Scope: lakes, far water, canal and paddy water, the train and the carriage interior. Method: judge at
delivery size first; change one variable at a time with a fixed camera; keep a nearby untouched surface
as the comparison; recheck in the final shot and in the border soak. Each PR that touches one of these
surfaces records, per item: what is seen, the likely cause, and the next test.

| Surface | Shot | Pass when |
| --- | --- | --- |
| Far lake water (Taihu, Yangcheng) | `bridge-low-sun`, `window-left` | Water reads lighter and lower in contrast toward the horizon and meets the haze without a seam; the sun path is a narrow streak that follows the sun, not a white sheet |
| Canal water | `window-left`, `exterior-bridge` | Walls and bridges reflect only where the water is still and open; the bank shows a darker wet band at the waterline; no floating look where walls meet water |
| Paddy water | `window-right` | Flooded cells reflect the sky between rows of plants; bunds stay dry and matte; the reflection breaks where plants stand |
| Bridge piers in water | `exterior-bridge`, `bridge-low-sun` | A contact shadow and wet band at each pier foot; no gap or halo at the waterline |
| Wet platform | `platform-wet` | Dry, damp and pooled zones on one slab; reflections only in pools; joints and texture still readable through the damp film |
| Window glass | `window-glass` | The outside outline stays readable through the glass; the reflection edge moves with the view; no white-out over the Jiangnan scene |
| Train paint | `exterior-bridge` | Paint and glass reflect the bright sky and dark ground differently from the concrete deck; no shared plastic sheen |
| Cabin at night | `cabin-night` | One clear key light; the dark side of seats and table keeps depth; window shows the dark landscape, not a flat grey |

Test pattern for a doubtful item: render the same frame twice with one change (for example, hide a
bright reflected source, or flatten one roughness map) and compare. Attach both frames.

## 5. Expected change per PR

| PR (planned) | Shots that should change | Shots that must not change beyond the noise floor |
| --- | --- | --- |
| Terrain and water palette | window-*, border-*, hub-approach, exterior-bridge ground | cabin-night interior, all control shots |
| Canals and lakes | window-*, exterior-bridge, bridge-low-sun | hub-platform, cabin-night interior, controls |
| Water-town building kit | window-*, window-dusk, border-* | platform shots, controls |
| Paddies and field pattern | window-*, border-* | platform shots, controls |
| Arch bridges and box-girder viaduct | exterior-bridge, bridge-low-sun, window-* | platform shots, controls |
| Shanghai skyline mixture | hub-approach, hub-platform | window-left/right mid-leg, controls |

A shot that changes when the table says it must not is a finding: explain it in the PR or fix it.

## 6. Performance and budgets

| Check | Limit | Source |
| --- | --- | --- |
| Frame rate | 45 fps cap held on every shot (avg 22.2 ms ± 0.5) | shot JSON `timing` |
| Frame time p95 | ≤ 34 ms, and not worse than base by more than 2 ms | shot JSON, soak |
| Slow frames | No frame > 50 ms on shots; soak may not exceed the base count (20 frames in the two bands) | soak report |
| Draw calls | ≤ 210 at Shanghai Hongqiao (target), ≤ 220 anywhere (hard); max over the 120-frame sample window | shot JSON |
| Triangles | ≤ 850 k window views, ≤ 1.1 M platform; mean over the 120-frame sample window (the per-frame count cycles with the staggered shadow cascades; `trianglesMax` is reported) | shot JSON |
| GLB total / textures total | ≤ 10 MB / ≤ 4 MB | `check:budgets` |
| Jiangnan region assets | ≤ 90 KB GLB, ≤ 40 KB textures (shared kit ≤ 1 MB / 0.5 MB) unless a waiver with a reason | `check:regions` |
| Initial JS gzip | ≤ 550 KB (base ~544 KB: region code must load with `import()`) | `check:budgets` |
| Lazy loading | 0 requests to `regions/jiangnan/` at boot outside the zone; files load within 40 km ahead and release after leaving (`geoΔ = 0`, `texΔ = 0`) | soak |
| Heap and GPU counts | No growth over the soak (limits in `soak-borders.mjs`) | soak report |

Each PR body lists base → head for every row.

## 7. Audits

- `npm test`: region contract, palette distinctness (ΔE ≥ 12 vs `alps` and neighbours), headless
  world audits on the Jiangnan transects, `renderStability.test.ts`. 0 failures.
- `floatingTreeCount === 0 && outOfTerrainBoundsTrees === 0` on every transect.
- New kit items add their own audit rows: every `socket_ground_*` within −0.5 m / +0.05 m of rendered
  terrain; every `socket_pier_foot_*` within 0.3 m of ground or water; canal and paddy water below the
  ballast; no tree trunk in water deeper than 0.2 m (willow excepted); no building within 6 m of a track.
- `npm run audit:loop` before the final PR: 0 failures (base: 23,210 samples, 0 failures).

## 8. Blind A/B pack for Chen (final pilot PR)

- Pairs: each of the 12 shots at base (A side source) and at the final head, plus 4 extra window
  views at fixed points along the zone (16 pairs).
- Each pair is shown left/right in a seeded random order; labels, HUD and file names are removed.
- One self-contained HTML page (`.verify/jiangnan/blind-ab/index.html`, images inlined as WebP data
  URLs). Question per pair: "Which one looks more like Jiangnan?" and, for material shots, "Which one
  looks more real?". Chen's answers save as `ab-answers.json`.
- The answer key is a separate file (`answer-key.json`), never inside the page.
- The AI pre-check answers the same page first (`ai-ab-answers.json`).
- Pass: "after" chosen on ≥ 80 % of pairs by Chen; the AI pre-check is a signal only.
- Commands: `npm run review:ab -- plan`, then `node <head>/scripts/blind-ab.mjs capture --plan … --out …`
  once in the base checkout and once in the head checkout (each serves its own `dist/`), then
  `npm run review:ab -- build --base … --head …` and `npm run review:ab -- score <answers.json>`.
  The key goes to `.verify/jiangnan/blind-ab-key/answer-key.json`.

## 9. Silent ride recording (final pilot PR)

- 60–90 s of a ride through the zone, captured headless with WebGPU (`scripts/lib/browser.mjs`).
- Frames are stepped at a fixed 30 fps with time-based `dt` at cruise speed, read with
  `captureFrame()`, and encoded with `ffmpeg -an` (H.264, yuv420p).
- No sound: Chrome runs with `--mute-audio`, the app's Web Audio stays muted (boot default; the run
  never unmutes), and the file has no audio track (`ffprobe` shows 0 audio streams).
- The segment is chosen so the clip shows a water town, a lake or canal crossing, paddies and the
  Hongqiao skyline approach. If the art is spread wider than 90 s at cruise speed, the clip uses a
  stated route-distance speed-up instead of cuts.
- Output: `.verify/jiangnan/ride/jiangnan-ride.mp4`, a contact sheet of one frame per 5 s, and the
  network log for the lazy-loading row of section 6.
- Dropped for the pilot (Chen, 2026-12-15): no ride recording is needed.

## 10. Pilot exit criteria

1. E1–E9 green on the last PR, with base → head tables.
2. AI pre-check: Jiangnan ≥ 80 %, 0 `alps` confusions.
3. Blind A/B pack delivered as an artifact Chen can open later; the pilot does not wait on his review
   (Chen, 2026-12-15). The silent ride is dropped.
4. Zero meaningful diff outside the zone (E2, E3).
