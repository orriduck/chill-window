# Wien city approach stall (v2.4.41)

Route stability (`npm run verify:route-stability`, v2.4.35) found one 367 ms frame on the Wien Hbf approach.
All runs below: headless Chrome WebGPU, 1440x900 at dpr 1.5, `scripts/debug-wien-stall.mjs` (rides one route
segment and lists every render pipeline created while riding) and the route stability script.

## The stalled frame (before)

| Run | Frame | JS tick before / after | Long tasks | Draw calls |
|---|---|---|---|---|
| route, v2.4.35 | 367 ms | not recorded | not recorded | not recorded |
| repro, s = 45494191.7 (166 m before the stop) | 249.9 ms | 3.3 ms / 4.6 ms | none > 50 ms | 175 -> 183 |

The main thread was idle. The time is in the GPU process: on that frame the Wien station's merged static mesh
(`Merged_MergedStatic < StationStaticMerged < Station_196_WienHauptbahnhof`) first comes into view and three
creates its render pipeline synchronously (`device.createRenderPipeline`), so the GPU process compiles the
shader before it can present. Chrome's shader cache hides the cost on some runs; the synchronous create is
the reliable signal and shows on every run.

## Why the precompile never covered it (three r187)

1. Stations were never precompiled; their pipelines were created at first sight.
2. `compileAsync` targeted the wrong render context. It compiled for the 4x MSAA screen target, but the scene
   draws into the `pass()` render target (1 sample). Pipeline key diff: `...,4,srgb-linear,...` vs `...,1,,...`.
   This made every precompile in the app miss (boot warmup, station kits).
3. `compileAsync` is not reentrant. All calls share `renderer._precompilationState`; an overlapping call nulls
   it, the other call throws in `_finishPreCompile` and leaves `renderer._callDepth` raised for good (seen: 11 at
   a compile, 28 at a draw; the error was swallowed by `.catch(() => undefined)`). Each depth step makes new render
   contexts, so every object rebuilds its nodes; a rebuild that numbers its uniforms differently gets a new
   pipeline (the late Wien pipeline differed from a cached one only in `nodeUniformN` order).

## Fix

- `Engine.compileForScenePass`: one chain for every `compileAsync` (boot warmup, station kits, stations); the
  scene pass target is sized as the pass sizes it and set for the synchronous collection step; the subtree is
  made drawable for that step only (compileAsync skips hidden roots and frustum-culled meshes).
- `StationManager` precompiles each station when its build finishes (about 2.2 km out, still hidden). Until a
  pipeline is ready, three skips that draw rather than waiting, so a precompile cannot stall a frame.
- v2.4.43: a whole-station precompile still held frames for 133-183 ms (GPU process busy with many pipelines;
  `verify:visual` ui-stress, v2.4.40: 33 ms). It now compiles one mesh per material and geometry layout, one
  frame apart: ui-stress 33.4 ms, Wien approach worst frame 33.5 ms, no station pipeline created at first sight.
- The station static merge (14 ms in one frame) now runs in 3 ms slices (`beginStaticMerge` / `stepStaticMerge`).

## After (v2.4.41)

| Check | Before | After |
|---|---|---|
| Wien approach worst frame (route run) | 367 ms | 33.5 ms (45 fps, 0 hitches) |
| Sync pipelines created on the Wien approach | 1 (station mesh) | 0 |
| Station build completion frame, CPU | 30.5 ms (with first precompile try) | 17.4 ms, largest merge slice 7.7 ms |
| Route stability, all 6 segments | 1 hitch (city approach) | 0 hitches, all at level 4, no console errors |

## Not fixed (inferred / out of scope)

- World chunks still create a few pipelines at first sight on other segments (seen once each: a Swiss
  settlement `Merged_MergedStatic`, `WetlandMarshReedsFar`). No hitch in the route run. Same remedy applies:
  route `WorldStreamer` chunk builds through `compileForScenePass`.

## v2.4.47: precompiles back on the canvas

Precompiling in the scene pass context froze the composited view on the frame of the first station precompile: the
live loop kept drawing (draw counts follow the camera), but the canvas, screenshots and `captureFrame` showed the
old frame, with post-processing on or off. Seen with the pass target set from outside the pipeline, with a separate
target of the same attachment state, and with the precompile started inside the pass render. Bisect on two Zurich HB
shots: 6f9c857 (v2.4.40) distinct, 1aed668 and 28730f7 identical.

| Check (headless WebGPU) | v2.4.46 | v2.4.47 (canvas precompile) |
|---|---|---|
| Zurich HB platform vs aerial shot | identical image | distinct |
| `verify:visual` view change over 3 s cruising | 0 | 92.26 |
| Wien approach worst frame | 33.5 ms | 33.5 ms |
| Sync pipelines on the Wien approach | 0 | 1 (`Merged_MergedStatic`, 0.1 ms create) |

Caveat (inferred): canvas keys miss the pass pipeline for the Wien merged static mesh again; Chrome's shader cache hid
its cost in this run, the v2.4.35 route run did not (367 ms). A pass-keyed precompile needs a way to compile for the
pass attachment state without touching the live render contexts.
