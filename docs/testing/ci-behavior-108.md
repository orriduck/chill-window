# Item 108: behavior tests and release latency

Base: `acfa87bf4db4bb9c71d8c94718a394f2c29264f1` (PR 458). Evidence checked on 2026-12-22 UTC.
The complete file, command and timing inventory is in [ci-behavior-108.inventory.json](ci-behavior-108.inventory.json).

## Scope

Tests and their execution are simplified. Chen separately requested removal of the **Standby view** button from Options; that entry and its CSS are removed. The visibility listener, background motion, persistence, standby overlay and resume controls remain available. The two existing browser probes now exercise the visibility event instead of clicking the removed entry.

No railway, scenery, physics, storage format, asset, frame limit, build output policy, deployment job or branch protection is changed. PR 458 production acceptance belongs to the other workflow.

## Delete, rewrite, retain

| Removed category | Cases | Representative reason |
| --- | ---: | --- |
| Source/CSS/DOM and decorative UI constraints | 29 | Internal spelling/order is not player behavior |
| Private adapters, grouping, fixed configuration and telemetry | 15 | Fake internal state does not establish rendered behavior |
| Duplicate coverage, repeated generation and construction smoke checks | 43 | Stronger independent behavior/release gates remain |
| Unimplemented todo placeholders | 2 | They never executed an assertion |
| Removed standby-entry feature | 1 | Chen explicitly removed that button |

- Remove 90 old cases: 88 executable cases and two unimplemented `todo` placeholders. Add nine cases covering persisted-journey compatibility and safe reuse of CI evidence. Retain 1,109 old cases. Final suite: 1,118 executable cases, no skips or todos.
- Rewrite 37 existing test files; remove one test file and the six stored Jiangnan snapshots; add two behavior test files. All six Jiangnan isolation transects remain, checking species leakage instead of exact historic tree coordinates and hashes.
- Delete source/CSS spelling checks: shader expressions, dynamic imports, roof formulas, grass telemetry wiring, file-length limits, retired state keys, and CSS selectors. Real shader/runtime and release gates remain.
- Delete fake private-renderer pipelines, fake tree telemetry, component/mesh-parent names, fixed DOM order, decorative markup and color assertions. Retain actual camera, input, resource-lifetime and rendered geometry results.
- Delete 33 generator-equals-generated-kit comparisons. Independent station-frame projections, pack decoding, ground contact, corridor clearance and all 33 complete station-path checks remain. Delete duplicate asset-gate invocations; `check:budgets` still runs the actual interior, region, pack and hero gates.
- Consolidate read-only A/B geometry generation per station. Corridor checks still visit every placement; wall checks still visit every eligible vertex, with the same thresholds. Region-weight checks still use every original route sample and the same numerical tolerance.
- Build one real temporary Git fixture for pruner classification and removal. Preserve main, current, keep, recent, dirty tracked/untracked, unmerged, Git-locked and index-locked cases, plus actual deletion of eligible clean merged/detached worktrees. Keep the complete version-race integration test.

The two removed construction/telemetry smoke cases timed out on this loaded host. Their removal follows the duplicate/private-implementation rule: the retained streaming, vegetation, ground-contact and resource tests independently exercise the real systems. No failing behavior assertion was disabled or weakened, and no timeout was increased.

## Timing and critical path

Local runs use the same Apple M1 Max host, Node 26.6.0, npm 11.8.0 and Vitest 3.2.4, prepared station packs and JSON reporter. The intentional execution change caps workers at four, retaining the smaller existing default on small CI hosts. This is a shared, variably loaded workstation; timings are observations, not an isolated performance benchmark.

| Run | Result | Test wall time |
| --- | --- | --- |
| Prepared base, default nine workers | 1,196 pass, one pruner timeout, two todos | 202.142 s |
| First cleanup, nine workers | version Git fixture timeout | 211 s |
| Bounded workers, before final smoke cleanup | two construction/telemetry timeouts | 199.9 s |
| Final head, bounded workers | 1,118 pass; no skips/todos | 167.644 s |

Observed local reduction: 34.498 s (17.1%). The station-ring file fell from 198.324 to 99.940 s, region weights from 6.065 to 0.895 s, pruner from 10.343 to 1.093 s, and version-race integration from 24.980 to 8.827 s. File times overlap and must not be added to estimate wall time.

The cold unprepared run also exposed a missing `public/packs/index.json`; station packs must be baked before tests. That failure is retained in local evidence, rather than hidden by a fallback fixture.

Historical [PR run 50954819715](https://github.com/orriduck/chill-window/actions/runs/50954819715) took 392 s in `release-guard`: typecheck 10 s, build 8 s, tests 335 s. The [main run at the identical SHA](https://github.com/orriduck/chill-window/actions/runs/50956312362) took 397 s: typecheck 9 s, build 8 s, tests 329 s. There is one Vite build in each guard; deploy already consumes its artifact. Removing another build would not address this measured path.

Main can now reuse full tests only when the latest PR run is completed successfully, from this repository, for this exact SHA and CI workflow, with a successful `release-guard` and successful **Run full test suite** in that exact attempt. Forks, different SHAs, missing/truncated/malformed evidence, pending/failed runs and skipped tests all fall back to full tests. Read-only `actions: read` is added for this evidence. Existing version-only bump policy is retained. Main still runs typecheck, build, targeted release tests, budgets, release checks, docs, dry-run and the original deploy job.

Read-only live validation accepted run 50954819715 for the exact base SHA. Saving roughly the duplicate 329 s minus API/targeted-test overhead is a **projection for an eligible identical-SHA main push**, not a new measured CI duration. New PR CI and the first post-merge use must confirm the actual effect; squash/different-head merges conservatively run full tests.

Among the last 75 historical runs inspected, three had failure conclusions. One was the obsolete standby `data-active="false"` assertion ([50950665534](https://github.com/orriduck/chill-window/actions/runs/50950665534)); the others involved platform geometry or generated station data, and are not labelled false positives. Local pruner timeout was reproduced at 6.575 s before cleanup.

## Recoverable counterexamples

Each mutation was made only in this checkout, tested separately, and restored in `finally`. No production mutation remains.

| Temporary change | Retained behavior that failed |
| --- | --- |
| Advance motion on zero-delta pre-boarding frames | Station position/event freeze |
| Change the saved-journey storage key | Loading an existing v2 save |
| Ignore pointer cancellation | A cancelled touch must not activate a cabin fixture |
| Treat dirty worktrees as disposable | Actual Git fixture classification/protection |
| Wrap “Board train” in a child span | Passed: equivalent button markup is accepted |

Exact results and failing case names are in the inventory. The four regression probes took 2.32–4.54 s each; the equivalent markup probe passed in 4.64 s.

## Reusable local validation

- Entry/menu, boarding readiness, persistence, CI evidence and wayfinding: `npm test -- src/__tests__/nordicUi.test.ts src/__tests__/stationScene.test.ts src/__tests__/journeyPersistence.test.ts src/__tests__/verifiedTests.test.ts src/__tests__/wayfindingUi.test.ts` — measured 7.76 s, 22 cases passed.
- Final asset-data, paint-attribute and background-motion delta: `npm test -- src/__tests__/assetsFoundry.test.ts src/__tests__/runtimePolishDebt.test.ts src/__tests__/solariDitherUi.test.ts` — measured 0.897 s, five cases passed, including the original 200 ms background-advance bound.
- Worktree safety: `npm test -- src/__tests__/pruneWorktrees.test.ts`. This only creates/deletes its own temporary fixtures.
- Full pre-commit gate: `npm run verify:release`. `npm run verify:release -- --ci` retains all non-browser gates when running in CI.
- Full entry lifecycle, using a matching existing build and preview: `node scripts/verify-entry-choice.mjs http://127.0.0.1:4173/ 1280 /tmp/cw-entry`. This intentionally waits beyond station dwell boundaries; it is not the default command for a small menu edit.

Reuse a build or scene result only when its relevant inputs still match. Run small deltas first, then one necessary final full gate; do not push intermediate validation attempts.

## Final validation and limits

| Check | Result |
| --- | --- |
| Typecheck, build, all 1,118 tests | PASS |
| Budgets, release, docs, Wrangler dry-run | PASS |
| Full local WebGPU player sweep | FAIL: six findings across 136 viewpoints; zero bad asset responses |
| Subsequent visual, region and temporal browser stages | Not run: the release command stopped at the player failure |
| Options, neighboring view controls, visibility pause/resume | PASS in 21.218 s; zero page/console errors |

The player findings are two lounge rays at 0.527/0.540 m against the 0.55 m clearance bound, and draw calls of 246/225/240 in Deluxe plus 223 in Bistro against the unchanged 220 cap. This PR leaves the train, world, Engine, models, textures and player-check inputs untouched. A separate baseline browser sweep was not replayed, so this is **not** a claim that baseline GPU acceptance was reverified or that the complete release gate is green. Home must carry these findings alongside CI; this task does not repair the unrelated rendering surface or relax its gate.

The local Options probe reused the matching built preview at `http://127.0.0.1:4218/?mute=1`. Desktop 1280×800 and narrow 390×844 screenshots were visually inspected: the standby entry is absent, the four carriages and About links remain, and the menu fits both viewports. Exterior/window controls work. A visibility event pauses rendering at zero fresh frames, advances the train in the background, and resumes rendering with the window camera. This exercises the visibility listener with a synthetic event, not an OS/device background experiment. Screenshots and the reusable local probe are `/tmp/cw-108-options/{desktop,narrow}.png` and `/tmp/cw-108-options-probe.mjs` (`/usr/bin/lockf -k -t 0 /tmp/chill-window-gpu.lock node /tmp/cw-108-options-probe.mjs`). Browser plugin was not available; the repository's Playwright helpers were used.

Full run reports, earlier failed attempts and the temporary reporter/GPU-lock wrapper remain under `.verify/ci-behavior-108/`; the wrapper only adds the same JSON reporter used for the base and serializes browser probes under the existing GPU lock. The inventory includes 109 final test files, all 147 files under `scripts/` and `tools/`, npm entry points and both workflows.

Desktop Chrome evidence does not establish physical iPhone/Safari performance. CI evidence reuse has conservative fallback and has not been exercised by a new main deployment in this task. No merge, manual deployment, notification or waiting automation is performed.
