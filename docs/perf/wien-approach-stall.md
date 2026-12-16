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

## Next

1. Log the pipeline cache key (`_getRenderCacheKey`) of the precompiled and the late pipeline and diff them.
2. Precompile that variant too (or remove the state change that creates it).
3. Spread the precompile over frames (one station sub-group per frame) to remove the 30 ms CPU frame.
4. Re-run the debug script and one `verify:route-stability`, then bump the version and open the PR.
