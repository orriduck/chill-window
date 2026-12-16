# Wien city approach stall (WIP)

Route stability (`npm run verify:route-stability`, v2.4.35) found one 367 ms frame on the Wien Hbf approach.

## Findings so far (real runs, headless Chrome WebGPU, `scripts/debug-wien-stall.mjs`)

- Repro run 1 (route, then the Wien segment again in the same page): one 249.9 ms frame at s = 45494191.7,
  about 166 m before the stop. JS tick on both sides of it: 3.3 ms and 4.6 ms. No long task over 50 ms.
  Draw calls jump 175 -> 183 on that frame. The stall is outside the main-thread tick, in the GPU process.
- Repro run 2 (fresh page, pipeline trace via `takePipelineTraceForTest`): no stall that time, but exactly one
  render pipeline was created synchronously while riding: `Merged_MergedStatic < StationStaticMerged <
  Station_196_WienHauptbahnhof`, at s = 45494191, the same spot. A synchronous `createRenderPipeline` makes the
  GPU process compile the shader before the next frame; Chrome's shader cache hides it on some runs.
- Fix attempt 1 (this branch): `StationManager.precompileStation` runs `renderer.compileAsync` on each station
  when its build finishes (~2.2 km out). Result: two station pipelines now compile async at build time, but the
  same merged mesh still creates one SYNC main-pass pipeline at s = 45494191. So the late pipeline is a different
  variant (cache key differs from the precompiled one), probably a render-state or receive-shadow change that
  happens close to the platform. The precompile frame also costs 30.5 ms CPU (station 16.5, render 13.6).

## Session 2 (2026-12-16, rebased on v2.4.38, bumped to 2.4.39)

- Cache-key diff (`takePipelineTraceForTest` now logs `pipeline.cacheKey`): the precompiled variant ended in
  `...,4,srgb-linear,rgba16float,...` and the late one in `...,1,,rgba16float,...`. `compileAsync` compiled
  against the 4x MSAA screen target, while the scene draws into the `pass()` render target (1 sample).
  This hit every async precompile in the app (boot warmup, station kits). Fixed: `Engine.compileForScenePass`
  sets the scene pass target for the synchronous part of `compileAsync`; the boot warmup, the WorldStreamer
  kits and the stations use it.
- Precompile is now time-sliced: `StationManager` queues the meshes of a finished station and compiles them in
  a 1.5 ms per-frame budget (`drainPrecompileQueue`).
- Still open: the same merged mesh is flagged precompiled (`userData.precompiled`) yet the live frame at
  s = 45494191 creates one more SYNC pipeline with different program ids (309/310). The live frame's light list
  is `DirectionalLight* HemisphereLight PointLight x5 SpotLight` (SpotLight = loco headlight,
  `CarriageBuilder.ts` `headlightSpot`). The light list or another node-builder input differs between the
  compile at ~2.2 km and the live frame, so the program differs. Not yet seen in a stalled run after the fix:
  the stall itself is intermittent (Chrome shader cache), the sync create is the reliable signal.
- The build-completion frame still costs 27-31 ms CPU; the station build stage itself (`stationMs` ~19-22 ms),
  not the precompile, is now most of it.

## Next

1. Done (run `fix3`): the compile-time light list equals the live one
   (`DirectionalLight* HemisphereLight PointLight x5 SpotLight`), so lights are ruled out. Remaining node-builder
   inputs to diff: material `version` (something may set `needsUpdate` on that shared station material near the
   platform), the CSM light-node `version` that `LightsNode.customCacheKey` hashes for the shadow-casting sun,
   and the render object's `getCacheKey()`. Log all three at compile and at the late create.
2. Remove the input change (preferred) or re-queue the station's meshes for precompile when it changes.
3. Split the station build stage that costs ~20 ms on the completion frame.
4. Re-run `node scripts/debug-wien-stall.mjs <label> 4` (target: 0 SYNC pipelines while riding), then one
   `npm run verify:route-stability`, the remaining gates, and open the PR.

## Session 3 (paused)

- Added a passive `_objects.get` hook in `takePipelineTraceForTest` that keeps, per station mesh, every distinct
  (material key, material version, fog key, environment key, receiveShadow) tuple in `userData.roKeys`.
- Lesson: an earlier version also called `lightsNode.getCacheKey(true)` and `getDynamicCacheKey()` in that
  hook; forcing the lights key made every material in the scene recompile synchronously. Keep the hook passive.
- The last two `keys3` runs timed out in `waitForEngine` (45 s), right after a hung earlier run had held the
  GPU. Not yet known whether the hook or the GPU state caused it; re-run `node scripts/debug-wien-stall.mjs keys3 4`
  on an idle GPU first.
