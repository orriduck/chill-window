---
name: runtime-ux-resilience
description: Rules for what the rider sees when graphics start, compile, fail or stall, and for the HUD. Covers the WebGPU to WebGL 2 breaker, the cover during unpacking and shader compiling, and the one-key hidden HUD. Load it before you change renderer start-up, the boot or jump cover, the error screen, device-loss handling, keyboard shortcuts or the HUD.
---

# Runtime UX resilience

The rider must never stand in front of a dead screen. If the good way fails, take the simple way by yourself, and keep the ride.

**Status.** "Planned" means that no code does it yet. Do not describe it as a feature.

| Rule | State | What the code does today |
| --- | --- | --- |
| WebGL 2 when WebGPU cannot start | On `main` | `Engine.init()` asks for an adapter. If there is none, or `renderer.init()` throws, it makes a new renderer with `forceWebGL` in place, without a reload |
| Breaker with flag and one reload | **Planned** | Nothing. A lost device freezes the picture. A failed pipeline leaves its object out. Any other start-up error shows "Renderer Unavailable" (`src/ui/App.tsx`), and "Retry Journey" runs into the same error |
| Cover while the ride loads | On `main` | A picture with inline CSS in `index.html`, then the loading screen, which fades by `opacity` in 620 ms |
| Hidden HUD on one key | **Planned** | No key. The shortcuts are in `src/ui/keyboardShortcuts.ts` |

## File map

| File | Holds |
| --- | --- |
| `src/core/Engine.ts` | Renderer start, fallback, post-process ladder, compile queue |
| `src/core/loadingGate.ts`, `src/core/slicedWork.ts` | When the cover lifts, how full the bar is, work in steps |
| `src/core/bootPipelineWarmup.ts` | `compileAsync` in batches, the line on the cover |
| `src/core/mobileCompat.ts` | What WebGL 2 and phones leave out |
| `src/main.tsx` | Catches a start-up error and sets `bootError` |
| `index.html`, `src/ui/App.tsx`, `src/styles/overlays.css` | Cover, loading screen, error screen |

## 1. The breaker (planned)

```mermaid
flowchart LR
  A[Start] --> B{Flag set for this version?}
  B -- yes --> G[WebGL 2]
  B -- no --> W[WebGPU]
  W -- init throws --> P[New WebGL 2 renderer in place]
  W -- device lost, or a boot pipeline fails --> S[Save the ride, set the flag]
  S -- flag reads back --> R[Reload once] --> G
  S -- storage is blocked --> E[Error screen]
  G -- fails too --> E
```

- **Reload only after the first frame, or when the device is lost.** Before that, the fallback in place is faster and is there already. After it, the canvas holds a WebGPU context, and a canvas cannot change its type. That is why a reload is needed.
- **A failed pipeline does not throw.** three.js 0.187 catches the error, logs it and leaves the object out, and `compileAsync` still resolves. A `try/catch` breaker never fires. Listen to `renderer.onDeviceLost` and `renderer.onError`, and to the log through `setConsoleFunction`. Keep three's own `onDeviceLost`: it stops the drawing.
- One failed pipeline of a small prop is no reason to reload. Trip on device loss, on a failed boot pipeline of the land, the train or the sky, or on a cover that stands still past its limit.
- **The flag:** key `chill-window:renderer-fallback:v1`, value `{ version, reason, at }`. It counts for that app version only, so the next release tries WebGPU again. A flag without an end would keep the rider on WebGL 2 for ever.
- **Write, read back, then reload.** `localStorage` can throw or lose the value (private window, blocked storage). Without the read-back the page reloads for ever. Never reload twice.
- Save the ride first (`persistJourneySnapshot()`).
- **The reload ends the permission to play sound.** The rider sees the entry screen again and the sound waits for the click. Do not try to get around that.
- The error screen stays, for the case that WebGL 2 fails too. It says what to do in plain words.
- WebGL 2 is the simple picture, not a second product: no feature is written for it alone.

## 2. The cover

- The first cover is inline CSS in `index.html`. It needs no script, no font and no request except its picture.
- Animate `opacity` and `transform` only. The compositor moves them while the main thread is busy. A progress bar that changes `width` or a spinner in JavaScript stops when it is needed most.
- Heavy work leaves the main thread: kit tracks in `src/world/stations/kitTrackWorker.ts`, KTX2 textures in the three.js workers. What must stay (upload, `compileAsync`) runs in steps under the cover.
- Lift the cover when the first full frames are drawn, not when a promise resolves.
- **100 % means that nothing loads any more.** `LoadingGate` (`src/core/loadingGate.ts`) waits for the station, land, trees, towns, tracks and shaders. Never add a timed release: it showed "ready" for Québec City 111 s before the station stood. It gives up only after 45 s without any piece of work done.
- **Cut long work into steps.** Write it as a generator that yields about every 5 ms and run it with `runSteps` (`src/core/slicedWork.ts`). Count the yields before every `continue`, or a run of skipped rows becomes one long task. A new kind of scenery needs a `pending` flag in `WorldStreamer.sceneryPending()`.
- A station change during the ride goes back to the cover first. A cancel after the jump loads the old place behind the cover too.
- **WebGL 2 is the weak spot.** The driver can compile in the graphics process, and then CSS can stop too. Compile less there (`shouldRunFullBootPipelineWarmup`).
- Respect `prefers-reduced-motion`.
- No cover at a normal stop: the train goes through without one ([`AGENTS.md`](../../../AGENTS.md), rule 4).

## 3. The HUD

- More than 95 % of the picture stays free, with the HUD on.
- One key hides all of it (planned: `H`, which is free today) and shows it again. On a touch screen a tap on the free picture brings it back.
- Hidden means `inert` and no focus, not only `opacity: 0`. An error, a message that needs an answer, and the keyboard focus bring it back.
- Add the key to `SHORTCUT_ROWS`, then run `npm run docs:sync`: the README table comes from there.
- Hiding the HUD is the only new control. No switch for weather, time of day or region, also not behind the key.
- **One small type in the bar.** The place label has the size of the other cells and commas between its parts. Do not add an offset to a cell to match its text: all cells centre on one line.
- **The sign at the left of the bar takes turns**, in the ride and on the entry board: the station (`Next …` between stops), then the place of the train now. It changes every 10 s, or at once on a click. The place face never repeats the address of a station. `src/ui/currentPlace.ts` names it only as exactly as the data tells: town, else state, else region. To get more towns, add known points there; do not widen the 1.5 km reach, or Cambridge reads as Boston.
- **One time cell, one weather cell.** `TimeBlock` and `WeatherBlock` in `src/ui/SolariBlock.tsx` show an icon and a value in every bar. A press on the time shows the time zone for a moment.
- **A short message slides, its text fades.** The row above the bar (`Doors closing`, `Departing …`) comes up from behind the bar and goes back down in 480 ms on an ease-out curve (`--strip-time`, `--strip-easing`). A curve that does most of the way in the first 80 ms looks like a sudden appearance: sample the positions of the built app before you judge it. A message that joins the loading row rises too. Only the text changes opacity. Keep the last text mounted until the row is closed: when it leaves with the store value, an empty row slides away.

## Exact commands

```sh
npx vitest run src/__tests__/core/mobileCompat.test.ts src/__tests__/core/pipelineWarmup.test.ts src/__tests__/core/iosStackSafety.test.ts src/__tests__/core/loadingCover.test.ts src/__tests__/ui/
npm run probe:boot
```

To prove a breaker, break the real thing: call `device.destroy()` for a loss (three ignores the reason `destroyed`, so call `renderer.onDeviceLost()` too), or start Chrome without WebGPU. A test with a fake renderer is **inferred**.

## Gotchas

- **iPhone and iPad have a small call stack** (#586). A long chain of TSL nodes, or `push(...array)` and `Math.min(...array)` with some ten thousand values, ends the start with "Maximum call stack size exceeded", and only there. Wrap a long shader chain in `Fn()` with `toVar()` (build depth caps: `<= 35` on `kit.road`/`water`/`trackBed`, `<= 38` on `kit.facade`, `<= 45` on `terrainMat`), and use `appendAll`, `arrayMin` and `arrayMax` from `src/core/stackSafe.ts`. `src/__tests__/core/iosStackSafety.test.ts` checks both.
- **KTX2 loader queue transitions (`#622`):** `src/core/ktx2Loader.ts` tracks `configVersion` and drains idle mode switches (`compressed` vs `rgba`) cleanly; never leave queued loads stranded behind a disposed loader or ride boot deadlocks at 56% (`src/__tests__/core/ktx2Loader.test.ts`).
- `src/debug/localDebugSession.ts` keeps saves in memory for `?debugControls=1`, and from the first use of Fixed Speed until the next page load. A breaker flag written through it is gone after the reload. Write the flag to `localStorage` itself.
- `pagehide` disposes the engine. Save before you call `location.reload()`.
- `onMissingCode` in `src/core/appVersion.ts` also reloads once after a release. Two reload guards must not start each other.

- **A full `Map` is a slow cache.** `map.delete(map.keys().next().value)` walks all deleted slots first, so each miss of a full cache costs more and more. Use `PointCache` (`src/world/pointCache.ts`) for coordinates, or clear the map.
- **A cache key holds only what changes the result.** The river bank at Québec had the centre of the projection cache in its key. That centre moves every 768 m and changes no height, but each move built 4,600 cells again and stopped the ride for about 4 s. Measure at 192 km/h in the seat view, in a cold session: the ride from a jump can hide it.
- **Build the next one behind the one in view.** A piece that the rider sees and that takes more than about 5 ms goes into spare buffers, a part in each frame, and is shown in one swap when it is complete (`updateBesideBank` in `ConcentricTerrainSystem.ts`). Only what must change together with something else, such as the hole under the near ground, runs in the same frame. Test that the result equals a build in one go.
- **Build ahead when the place is known.** The masts, wires, fences, signals, signs and rocks of the next 60 m window are built while the train is still in the window before, and shown when it crosses the edge (`stepProps` and `moveProps` in `WorldStreamer.ts`). The work takes what the other scenery work of the frame leaves of `FRAME_WORK_MS`; `spareMs` raises the share as the edge comes near, so the work never starves. Work that is not ready at the edge is finished there in one go: late scenery is worse than one slow frame.
- **The renderer may read an instance array in any frame.** three.js binds small instance arrays as uniform buffers and sends them without `needsUpdate`. Write instances into an `InstanceStage` (`src/core/instanceStage.ts`) and show them in one go. Plain geometry attributes may be filled in place: they go out only after `needsUpdate`.
- **A budget holds only if each step is short.** `runSteps` cannot stop inside a step. A loop over all tracks, roads, triangles or picture columns of a station needs its own `yield`, about every millisecond. Time each `next()` at some large stations (Zürich, Innsbruck, Denver, Boston) after you add work to a station or a street tile: a step over 5 ms is a fault. The towns of the line and the station kits share one budget.
- **Work on hand is tied to a frame of places.** A floating-origin shift or a rebase makes half-built positions wrong: start again. Roads and tracks that arrive later only start a new build.
- **The frame rate has steps, and the machine picks its own.** `FrameLimiter.ts` draws one frame in every `n` refreshes: uneven gaps look worse than a lower even rate. It knows only its own frames: the gaps between screen callbacks, the CPU work and, with WebGPU, the GPU time. Callbacks come up to 1 ms early or late, so take the mean of many gaps before you name a screen rate. Never test for a device name.
- **A budget in milliseconds belongs to a frame length.** At 60 fps a second has a third more frames than at 45. Wrap a per-frame budget of a live ride in `liveMs()` (`src/core/slicedWork.ts`), or the scenery work of a second grows with the frame rate.
- **Another program can take the GPU.** A second tab with the game keeps a GPU 70 to 80 % busy and pushes the ride to a lower step. Look at the GPU load before you blame the scenery.
- **Never put big data in `texture.userData`.** `Texture.clone()` sends it through JSON. Decoded pixels there cost 3 s at each start.
- `vite preview` serves the packed files from `dist` also with another `--outDir`. Build into `dist` before you measure.

## Open gaps

The breaker and the HUD key have no code yet. Nobody has measured if the cover keeps moving on WebGL 2.
