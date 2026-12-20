---
name: scale-out
description: The plan for taking Chill Window scenery from one hand-built station to all stations and every distance. Load before you build or improve any station, any en-route or far scenery, or any new region, and before you pick what to work on next. Read its Gotchas first, and add to them what your task learned.
---

# Scale-out

One station was built by hand. The other stations must come from the same data, rules and bake, not from more hand work.
This skill says how. It does not restate the other skills and docs; it points to them:

- Judge scenery with [`landscape-acceptance`](../landscape-acceptance/SKILL.md); judge trains with
  [`train-acceptance`](../train-acceptance/SKILL.md); build rolling stock with [`rolling-stock-craft`](../rolling-stock-craft/SKILL.md).
- Yard and kit track joins (ladder, stitching, turnouts, checks): [`station-track`](../station-track/SKILL.md).
- Techniques already measured (kept, dropped, retry conditions): [`docs/landscape/TECH-STACK.md`](../../../docs/landscape/TECH-STACK.md).
- Frame stalls and pipeline compiles: [`docs/perf/`](../../../docs/perf/) (start with
  [`wien-approach-stall.md`](../../../docs/perf/wien-approach-stall.md)).
- Station cards, shot pack and pass tables: [`docs/landscape/stations/`](../../../docs/landscape/stations/README.md) and
  [`VERIFY.md`](../../../docs/landscape/stations/VERIFY.md).

## 1. When to use

- You build or improve a station (any of the stations in `src/world/GlobalRailNetwork.ts`).
- You build or improve en-route scenery (between stations) or far scenery (beyond the station rings).
- You add a landscape region (`src/world/regions/`).
- You choose the next scenery task.

## 2. Station compiler

Goal: a station is the output of one compiler run over open data, not a hand-written kit.

**Data in.** Fetch and derive with the reference pipeline in [`tools/station-refs`](../../../tools/station-refs)
(`npm run refs:stations -- <command>`). Use, per station:

- OSM buildings: `height`, `building:levels`, `roof:shape`, `building:material`, `building:colour`, `roof:colour`.
- OSM rail: platforms, platform roofs, station buildings, train sheds, tracks.
- Open 3D building data where it exists: swissBUILDINGS3D (Switzerland), 3D BAG (Netherlands), PLATEAU (Japan).
  Prefer it to OSM heights where both exist.
- Store derived data only, with its licence (ODbL for OSM), as the streets pipeline does.

**The track follows the real railway near a kit station (Chen, 2026-12-17).** The buildings come from the real map, so
the line must too. Within 5 km of a kit stop the game track runs on the real OSM main-line track (`railway=rail`, not
yards or sidings) that the real trains of that route use. The kit's buildings come from the real map out to 10 km, so
from 5 to 10 km the track keeps following the real line and leaves it only as far as the join needs, finished by
10 km; minimise the distance from the real line, never a long linear blend. The game route has no fixed position (the
spline is built from curvature), so the join is a short curvature blend (9.6 to 10 km) and nothing else. A terminus keeps its reversal: the train
arrives on a real platform track, reverses on the same track and leaves on the real outbound line. Fetch the real
track out to 10 km with the station's OSM data. Never move buildings to make room for a game-made line; a kit building
on the train's path is a track bug. Check every new kit with the whole-path test in `stationRings.test.ts` (out to
10.5 km on both sides), `realTrack.test.ts`, the route
45 fps run, and the approach and departure shots (Zürich and Basel first).

**Region style packs.** One pack per landscape region: facade, roof and material rules. Measure the palette and the
window statistics (window size, spacing, rows per floor, wall-to-window ratio) from the reference photos of that region's
stations; do not pick them by eye. Buildings with no tags take the pack's measured distribution.

**Landmark overrides.** Hand-model a station building only where the scorer's frame share shows it dominates the shots.
Everything else comes from the compiler.

**Offline bake, per station.**

- Merge meshes per material; pack textures into atlases.
- Bake far impostors for the rings beyond Ring A.
- Write the list of render pipelines (material × geometry layout) the station will draw, so the client can precompile them
  (see Gotchas on how).
- Write one streamed pack per station (section 8).

**Batch scoring.** Score all stations in one batch with `landscape-acceptance`. Rank the top causes across all stations by
`frame share × gap` (gap = 3 minus the dimension score). That ranking drives section 4.

**Every real railway near a kit station is real track (Chen, 2026-12-17).** Besides the running line, draw every OSM
rail way inside the kit (parallel main lines, station tracks, yards, sidings; tram lines stay street track) as a
ballast bed with sloped shoulders, sleepers and two rails. Pick detail by distance from the line under the 0.25 px
rule: the bed and its filtered sleeper-and-rail pattern everywhere, 3D rails within 270 m (a 72 mm head at about
965 px focal length), 3D sleepers within 25 m. Merge it into the kit's road mesh by material code (`RAIL_BED_CODE`,
`RAIL_STEEL_CODE`), so no draw call is added. Tracks on the game's own ballast are left to the game line.

## 3. One rule for all distances

**Screen-space error budget.** Every object picks its level of detail so its geometric error, projected to the screen, stays
under N pixels. The far coach LOD used N = 0.25 px
([7a8b5b2](https://github.com/orriduck/chill-window/commit/7a8b5b2), `FAR_COACH_MAX_ERROR_PX`). Near objects keep full
detail by construction, because their error projects large (Chen's near-object rule). No fixed distance switch, no box
proxies.

**Terrain.** Real DEM with quadtree or clipmap LOD under the same error budget.

**Ground and vegetation.** Ground material and vegetation density from global land cover (for example ESA WorldCover
10 m), not per-region guesses.

**Far ring (beyond 10 km).** A continuous horizon built from DEM ridgelines, plus town impostors placed by OSM building
density. Add aerial perspective only under its retry condition in
[`TECH-STACK.md`](../../../docs/landscape/TECH-STACK.md#physical-aerial-perspective) (fix the band shape first).

## 4. Order of work

1. Biggest `frame share × gap` first, from the batch ranking.
2. Shared tech (compiler, style pack, bake, LOD rule) before any single landmark.
3. A landmark override only when the ranking puts that building at the top.

## 5. Verification

Run all four, before and after, on the same shots and the same build settings:

- The `landscape-acceptance` scorecard (commit it with the PR).
- Route stability: 45 fps held, no hitches (the performance dimension, PR
  [#254](https://github.com/orriduck/chill-window/pull/254)).
- `npm run verify:visual`: no blank or black view.
- Before and after images of the same shots.

## 6. Gotchas

Every task that uses this skill adds what it learned here, one line, with an evidence link (PR, commit or doc).

- Finish the start station behind the loading screen: kit build in big slices, compile, then ready. Built at 3 ms a frame after entry, Zurich showed no buildings for about 7 s (live v2.4.44, [zurich-cold-start.md](../../../docs/perf/zurich-cold-start.md)); gate it with `npm run probe:zurich`.
- A frozen 3D view passes frame-time and long-task checks (the HUD and rAF keep running); compare shots of the scene region over time, as `probe:zurich` does ([zurich-cold-start.md](../../../docs/perf/zurich-cold-start.md)).
- Precompile render pipelines against the target that really draws them; compiling against the scene pass target before that pass drew a frame left the canvas black (PR [#259](https://github.com/orriduck/chill-window/pull/259) broke it, [#260](https://github.com/orriduck/chill-window/pull/260) fixed it; live v2.4.41 black for about an hour).
- A whole-station precompile in one go spiked ui-stress from 33 ms to 133–183 ms; precompile one mesh per material and layout, one frame apart (PR [#261](https://github.com/orriduck/chill-window/pull/261), [wien-approach-stall.md](../../../docs/perf/wien-approach-stall.md)).
- `compileAsync` is not reentrant in three r187; overlapping calls leaked `renderer._callDepth`; serialise every precompile (PR [#259](https://github.com/orriduck/chill-window/pull/259)).
- A first-sight synchronous pipeline compile in the GPU process shows as a long frame with only 3–5 ms of JS; look at pipeline creation, not JS ([wien-approach-stall.md](../../../docs/perf/wien-approach-stall.md)).
- Route stability measures frame time only; it passed on a black canvas. Always run `verify:visual` too (PR [#260](https://github.com/orriduck/chill-window/pull/260)).
- Never swap near trains to box models; PR [#239](https://github.com/orriduck/chill-window/pull/239) and an older player-train swap drew box cars at 40–100 m (fixed in PR [#247](https://github.com/orriduck/chill-window/pull/247)). Use the screen-space error rule.
- Static triangle caps are diagnostics only; performance is route frame-time stability (PR [#254](https://github.com/orriduck/chill-window/pull/254)).
- Judged scores from different judge sets are not comparable; compare measured caps when the judge set changed (Chen's scale-out brief, 2026-12-16; no PR record yet).
- Scorer cameras ease any other field of view back to 44°; set shots at 44° or hold the FOV. Near shots must wait for the kit fade-in to reach 1 (PR [#251](https://github.com/orriduck/chill-window/pull/251)).
- The train scorer passing shot shows one model only (Giruno on the Swiss route); new models need their own shots. `passing-cr220j`, `passing-avelia-liberty` and `passing-tgv-m` now spawn their model (`passingModel` in `TRAIN_SHOTS`, v2.4.45).
- Paint that is not a function of height (the TGV M rising swoosh) goes in a per-vertex glTF attribute (`_PAINTLIFT`, three loads it as `_paintlift`). A TSL `attribute()` missing on a geometry warns and reads 0, so fill zeros on every geometry that shares the material (v2.4.45, `PassingTrainSystem.addShapeSet`).
- With parallel workers, a GPU run can wait 10+ minutes for the lock; queue the scorer early and do CPU work meanwhile. `/tmp` is cleared on restart: keep evidence in the repo or `.verify/` (v2.4.45 session).
- OSM roads that cross on another level (bridge, tunnel, `layer` tag) are not junctions (PR [#251](https://github.com/orriduck/chill-window/pull/251), [b30946b](https://github.com/orriduck/chill-window/commit/b30946b)).
- Snow comes from real elevation and season, never from per-kit special cases (PR [#248](https://github.com/orriduck/chill-window/pull/248)).
- Terminus stations are a generic per-station flag with same-track reversal (PR [#250](https://github.com/orriduck/chill-window/pull/250), landed as [5588886](https://github.com/orriduck/chill-window/commit/5588886)).
- Headless and headed WebGPU can differ; check both before you claim a render result (PR [#260](https://github.com/orriduck/chill-window/pull/260)).
- A frozen 3D view passes frame-time, draw-call and blank-view checks: the live loop keeps drawing while the canvas shows an old frame. `verify:visual` now fails when the cruising view does not change over 3 s, and the shot packs fail on identical shot images or shots timed over fewer than 10 drawn frames (`scripts/lib/captureCheck.mjs`, v2.4.47). Compare shot hashes, not only stats.
- Time shots by frames the engine drew (`getPerfProfile().frameCount`), not by page rAF ticks: with vsync off, rAF ticks far faster than the 45 fps cap, so 120 ticks drew 1 frame on the first shot (score:train reported 0 fps for seat-day and ext-front until v2.4.47).
- Never run `compileAsync` in the scene pass context (pass target bound, from outside or inside the pass render): it froze the view after the first station precompile (v2.4.39-v2.4.46, bisect 6f9c857 good / 1aed668 bad). Precompile against the canvas ([wien-approach-stall.md](../../../docs/perf/wien-approach-stall.md)).
- A hung GPU run can hold the GPU and time out later runs; wrap every GPU run in the GPU lock and check for leftovers you started ([TECH-STACK.md](../../../docs/landscape/TECH-STACK.md#add-on-techniques-measured-on-zurich-hb-hex-tiling-gtao-aerial-perspective)).
- Parallel PRs used to collide on the patch version. Do **not** manually bump `package.json`, `package-lock.json`, or `README.md` versions on feature or station PRs; keep the version from `origin/main` while CI runs, then run `npm run merge:pr` (`scripts/merge-pr.mjs` + `scripts/bump-version.mjs`) at fast-forward merge time to rebase onto `origin/main`, assign the next patch version, run `docs:sync`, verify `build` + `check:release` + `docs:check`, commit as `orriduck`, and fast-forward push to `main` (retrying cleanly if `origin/main` moves). Preview first with `npm run merge:pr -- --dry-run`.
- Stacked PRs landed by fast-forward leave the upper PR open; close it with a note (PR [#250](https://github.com/orriduck/chill-window/pull/250)).
- The local wrangler dry run needs a CodeArtifact login; skip it locally, CI covers it ([shadows report](../../../docs/shadows/evidence/2.4.11/report.md)).
- Old station cards were derived before trees, green and streets existed: the Basel SBB kit from its old card had 0 trees, 0 green and 759 road pieces (2,897 after a rederive). Run `osm --rederive` from the Geofabrik extract before `kit` ([prototype A](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md)).
- `streets` and `osm` delete the region extract when they finish; chain `streets`, `osm --rederive` and `kit` with `--keep-extracts`, or each step downloads the extract again (Basel: 730 MB for Switzerland, Alsace and Freiburg) ([prototype A](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md)).
- A border station needs every region extract it touches; Basel SBB needs three ([prototype A](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md)).
- Panoramax has no photos with a known camera for some stations (Basel SBB: 0); then the refs part measures nothing and fidelity rests on the judges ([prototype A](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md)).
- Try a compiled kit behind `?kits=<id>` (`STATION_KIT_PREVIEW_IDS`); `CHILL_PAGE_QUERY=kits=<id>` passes the flag to every script that starts a preview ([prototype A](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md)).
- The GPU lock is shared by every worker; a scorer run can wait 20 minutes or more behind another worker's job. Start the run first, then do CPU work ([prototype A](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md)).
- Check that the shot pack images differ before you trust a scorecard: on 2026-12-16 every shot in `.verify/landscape/<id>/run-1` had the same MD5 (Basel SBB in seapen, Zürich HB in gramma), so the shot-based scores were invalid while route stability still passed ([prototype A](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md)).
- Ask the engine whether a station has a kit (`hasStationKitForTest`), not whether one is loaded: the scorer read "loaded" before the camera reached the station, so a kit that is not the boot station (Basel SBB) scored as "no station kit" and its layout check found no placements; Zürich hid it because it builds at boot ([prototype A](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md)).
- A batch rederive of all cards needs every region extract at once: 82 regions, 15.9 GB, 71 minutes with 4 downloads at a time. Start the downloads first and rederive each station as soon as its regions are complete; never let two processes resume the same `.part` file ([rederive evidence](../../../docs/landscape/stations/evidence/2.4.50/rederive/README.md)).
- London St Pancras and Paris Gare de Lyon run out of Node heap in `osm --rederive`; run them with `NODE_OPTIONS=--max-old-space-size=14000` ([rederive evidence](../../../docs/landscape/stations/evidence/2.4.50/rederive/README.md)).
- A card changes the app only where a kit draws it; rederiving cards is data work until the station gets a kit ([rederive evidence](../../../docs/landscape/stations/evidence/2.4.50/rederive/README.md)).
- Shot scripts and the scorer serve the built `dist/` (`vite preview`); rebuild after each code change or the shots show the old scene (PR [#257](https://github.com/orriduck/chill-window/pull/257) work, 2026-12-16).
- A machine restart empties `/tmp`, including shot scripts, logs and the GPU lock helper; keep task scripts and logs outside `/tmp` (two restarts on 2026-12-17 lost a scorer run each).
- A station facade wall hides any detail placed behind its line; put glazing or doors in front of the wall, or the opening reads as solid stone (Zurich HB portal arch, this PR).
- A jump to another lap rebuilds the same station's kit; a readiness check by station id alone passes on the old kit, so wait for the kit built for the shot's stop (`waitStationReady(..., stopS)`, this PR; PRs [#269](https://github.com/orriduck/chill-window/pull/269) and [#270](https://github.com/orriduck/chill-window/pull/270) shipped pre-kit evidence shots).
- A station kit lives in the spline frame it was built in. A jump of more than 40 km rebases the spline, so a kit that fades out after the jump is drawn around the new stop (the Zurich HB facade over Jiangnan, for 2.5 s after an atlas jump). A jump or a clock reset now frees a kit the train is no longer near at once (`dropUnlessNear`), and a moved spline frame frees it on the next update; `npm run build && node scripts/probe-kit-jump.mjs` checks the atlas jump headless.
- The OSM station node often sits on the station building, and the game line runs through the card origin, so the corridor cut the building in two (Basel SBB IoU 0.24). The compiler now moves the origin onto the nearest open-air track across the travel axis (`snapToTrack`, recorded as `resolved.snap`); rederive a card to apply it ([prototype A round 2](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-2-compiler-fixes-v2461)).
- Station tracks are often tagged `service=siding` (Basel SBB tracks by the building); a main-line-only filter snapped Basel 155 m away instead of 42.5 m. Skip only `yard`, `spur`, `crossover` and tunnels ([prototype A round 2](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-2-compiler-fixes-v2461)).
- OSM `building:part` rows can cover only some of the outline (Basel SBB: 3 parts, 78 % of it); draw the whole outline at the building height and add only the parts that rise above it ([prototype A round 2](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-2-compiler-fixes-v2461)).
- House levels (3.2 m) make station buildings low; the median of 122 OSM station buildings with both `height` and `building:levels` is 4.0 m a level (`STATION_LEVEL_M`) ([prototype A round 2](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-2-compiler-fixes-v2461)).
- The procedural station house and its yard reserve stood where a compiled station building stands; compiled kits skip them (`kitDrawsStationHouse`), only the hand-tuned Zürich HB keeps them ([prototype A round 2](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-2-compiler-fixes-v2461)).
- Raw photo colours carry exposure and shade: k-means over Commons photos first gave dark greys (#4f4a46 at 18 %) and a saturated orange from vehicles. Scale each photo so its 90th-percentile building value is 0.9 and drop clusters above saturation 0.5 before using them as wall colours (`palette` command) ([prototype A round 2](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-2-compiler-fixes-v2461)).
- Preview kits read `?kits=` from `window.location`; an offline vite-node check sees no kit until it stubs `window` before importing the station modules ([prototype A round 2](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-2-compiler-fixes-v2461)).
- Commons structured data has no camera heading for station photos (P7787 on 0 of 100 files near York and Basel SBB, P1259 on all); the heading sits in the `{{Location|...|heading:...}}` wikitext (5 of 50 York files, 12 of 50 Basel). `viewpoints` reads it (`commonsHeading`) and takes the camera point from the GeoData primary coordinate ([prototype A round 3](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-3-compiler-fixes-v2462)).
- The Commons API answers a busy search with HTTP 200 and `error.code = cirrussearch-too-busy-error`; a cache that stores every 200 kept York at 0 Commons photos. Check `json.error`, drop the cache file and retry ([prototype A round 3](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-3-compiler-fixes-v2462)).
- York had no `viewpoints` file at all, so its richness fell back to the absolute 6-bin rule while Panoramax had 7 usable pictures; run `viewpoints` for every compiled station before scoring ([prototype A round 3](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-3-compiler-fixes-v2462)).
- Kit vertex tints are sRGB hex values; the road material used them as linear albedo, so paving 0x8e8a81 drew at 0.56 albedo and every kit ground read near white. The road material now converts the tint (`pow(2.2)`) ([prototype A round 3](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-3-compiler-fixes-v2462)).
- Ring B in 1 km chunks gave Basel SBB 16 facade draws; 2 km chunks give at most 4 with the same triangles. Merge by material first, chunk only as far as culling pays ([prototype A round 3](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-3-compiler-fixes-v2462)).
- A through station building with no `roof:shape` (York) gets a round vault over the corridor; a tagged gabled or hipped roof gets a ridge. A flat slab read as a car park roof in the exterior shot ([prototype A round 3](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-3-compiler-fixes-v2462)).
- `compileAsync` skips invisible meshes: the kit precompile ran after the distance LOD had hidden the ring B blocks, so York compiled their pipeline on first sight 2.6 km out (one 333 ms frame). Keep every mesh visible while the kit compiles off-scene; York's approach max frame went 333 ms → 33.5 ms ([prototype A round 3](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-3-compiler-fixes-v2462)).
- A roof added on top of the building height breaks the horizon sweep (camera 25 m above the stop): York vaults on 12 m walls dropped completeness 4 → 2. Keep generated roofs inside the OSM height ([prototype A round 3](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-3-compiler-fixes-v2462)).
- With matched photos the scorer measures fidelity, detail and richness against them instead of capping them as unmeasured; scores can drop when photos arrive (York fidelity 3 → 2 at palette distance 0.61). Compare against the same reference set ([prototype A round 3](../../../docs/landscape/scale-out/prototype-a-basel-sbb.md#round-3-compiler-fixes-v2462)).
- At a terminus the game path does not end at the buffers: past the fold it retraces the platform track, crosses over and leaves on the outbound line. `placer.track()` returned the route distance of the nearest path point, so next to the outbound line it gave an `along` past `trackEndAlong`, and `blocked()` let the building stand. Zürich drew 58 ring B and C buildings on the departure line (from 960 m past the stop). Past the fold, `track()` now keeps the straight `along`, so the corridor holds on every line the train runs. That is a guard, not the fix: the outbound line was game-made and cut through the real city, so it left a gap through real blocks; the fix is the real-track rule in section 2. `stationRings.test.ts` walks the whole real path (inbound, return, outbound) with the car width and fails on any footprint on it; check new kits with it, not only the inbound corridor.
- Real track (`refs:stations -- track`, v2.4.69): a curvature profile beats moving the kit. Pure pursuit (80 m lookahead, 4 m step, rate limit 7.5e-5 /m²) put the drawn path within 2 m (p90) of the OSM line at Zürich and Basel; a 110 m lookahead cut corners (p90 4 m) and a 200 m start ramp left Basel 95 m off. Real throats curve tighter than the game's 480 m limit (Zürich about 300 m, Basel about 245 m), so the real zone allows 190 m. The platform must stay straight for 330 m (the parked consist and `worldSpline.test.ts`); where the real throat bends inside that (Basel west), the line misses by up to 76 m at the platform end. Keep platform tracks (`service=siding`) in the graph: Basel's platform tracks carry that tag, and without them the trace starts 100 m off the stop. A terminus must keep its 490 m stub (the parked train and the corridor map retrace it, `terminus.test.ts`), so the real departure line starts at the throat.
- All-tracks (v2.4.69): Zürich draws 35 km of OSM track for 190k triangles in the road mesh, no new draw call; 3D sleepers out to 40 m cost 237k, so they stop at 25 m and the material pattern takes over. Metalness 0.75 rail steel renders black in the kit (no environment map), so rail steel uses 0.3. The Basel platform cannot follow its curved throat yet: `StationBuilder` builds each station as one rigid straight group at the stop, so a curved platform needs the station builder to bend along the spline (caveat in the PR).
- Station tracks running under a station slab/deck (e.g. Belgrade Centar / Prokop) carry `tunnel=building_passage` in OSM; `track.mjs` must keep `building_passage` in the rail graph (like `derive.mjs` already does) or the stop has zero tracks within 200 m.
- When a synchronous jump lands near a station whose `track.bin` streams asynchronously, `WorldSpline.rebaseToS(snap.s)` keeps the same `anchorS` bucket and a same-tick eviction of the previous station can overwrite `lastChangedRealTrackId()`; track `WorldSpline.getRebaseVersion()` in `StationSurroundings` and diff the sorted nearby loaded real-track IDs in `Engine` so kits always re-anchor onto the real line instead of staying on the pre-rebase procedural spline.
- `building=roof` duplication fix (zurich-hb hero pilot): `derive.mjs` previously emitted every `building=roof` canopy inside 600 m into both `osm.buildings[]` (`kit.a`, drawn as a 3.2 m walled pitched-roof box) and `osm.station.canopies[]` (7 m flat canopy). `derive.mjs` now excludes `building=roof`, `building=no`, and `man_made=canopy` within 600 m from `buildings[]` and `massing`, with a belt-and-suspenders guard in `kit.mjs`.
- Hero GLB quantization precision (zurich-hb hero pilot): `quantizePosition: 14` on a 216 m platform furniture mesh quantizes Y to 13.2 mm steps, which can violate the `+5 mm` float contact gate; use `quantizePosition: 16` (`meshopt` delta-encodes 16-bit positions cleanly) for sub-2 mm vertical contact precision, and decode accessors via `posAcc.getElement()` in pure-Node CI gates rather than reading raw Int16 `.getArray()`.
- Blender `bmesh` merge keys (zurich-hb hero pilot): fresh `bmesh` vertices have `v.index == -1` until `index_update()`; key vertex maps directly by the `BMVert` object (`vmap[v]`) when merging color-tagged bmeshes so geometry is never dropped.
- Road Stage A1 (`kit.mjs` v2 roads): 7 of 13 stations have `streets/<id>.json` frames shifted relative to rederived `osm/<id>.json` (`sargans` by 43 m / 13.3°); transform `streets` into `osm.frame` via `makeFrame`, and index surface (`!tunnel && layer >= 0`) ways separately from subsurface ways before matching so surface streets passing above tunnels never inherit tunnel/negative-layer tags.
- Through-reverse stations (`reversal: 'through-reverse'`, e.g. Sargans): separate dead-end buffer truncation (`terminusEndAlong === Infinity`, no buffer stops, untruncated platforms/corridor) from spline-fold pathing (`reversalFoldAlong` for `kitGamePath` and `makePlacer`), extrapolate `StationBuilder`/`makePlacer.line` straight ahead past `foldS`, and continue Track 1 & 2 to `throughContinuationEndZ` matching `ex.ballast`/`ex.rails` so OSM kit tracks join without open cuts.
- Road Stage A2 (`StationSurroundings.ts` / `StationKitGeometry.ts` / `bakeGlb.mjs`): `kitGamePath()` clamps `s` at ±10.6 km so passing it to `sampleRing0TriangleHeight()` produced 30 m phantom height spikes near corridor edges (`zurich-hb` `-10,251 m`) — always project with `surface.evaluateWorldSurface(wx, wz)` for Ring 0 sampling; preview kits (`basel-sbb`, `york`) were skipped by `applyStationKitFlatten` in Node offline baking until `setBakePreviewKitId()`; and zeroing unused `_SPAN` on `code < 8` road/ground/skirt vertices plus `spanScale: 0.1` / `normalSnap: 8` on `roads_outer` saved >200 KB gzip in `scene.glb`.
- Mountain forest framing (`ForestFraming.ts`): `@casmo/tree.js` spruce has a 7.72 m crown radius at `scale = 1.0` (`14.95 m` tall) and scales LOD distance by `dist / scale` while doubling variant storage buffers past `4,096` trees/variant; enforce kinematic crown-tip clearance (`|lat| - crownRadius * sy >= envelope`), keep native biome conifers only (flat shadow casters), and use fuller far impostor crowns beyond 175 m instead of crossing the 4,096/variant cliff ([evidence](../../../docs/landscape/open-line/evidence/mountain-forest-framing-before-after.webp)).
- Tier 2 regional stations (`linz-hbf` Pilot #2, `station_tier2.py`): a single rectangular `socket_ground_footprint_*` box over both long platforms and a side headhouse wipes out adjacent OSM landmarks (Linz Terminal Tower `a[28]` and LDZ `a[59]`); emit grouped `socket_exclude_<group>_0..3` boxes for exact multi-box OSM exclusion (`heroFootprintBoxes`), skip duplicate `kind=10` `kit.a` rows matching `kit.station.pts` in `buildRingA`, omit canopy Y-columns over kiosks/booths, and snap signs/clocks strictly to mid-bay so zero columns bisect signage ([evidence](../../../docs/landscape/stations/evidence/linz-hbf/hero-contact.webp)).
- Small border stations with long straight main-line ways (e.g. `edirne`, 34 OSM rail ways / 20.84 km) can leave fewer than 20 non-game-ballast kit runs (`12` at Edirne) once the game double track sits cleanly on the real main line; `trackConnections.test.ts` minimum run floor is now `> 10` (still enforcing zero open cuts, junctions, turnouts, buffers, and bed grounding).
- Road Stage B1b (`bakeGlb.mjs` / `StationKitGeometry.ts` / `StationKitMaterials.ts`): baking 3,450 full 8.5-vertex filleted junction polygons out to 2 km inflated `zurich-hb` `roads_outer` by `+139 KB` gzip; keep full filleted junctions, crossings, and bridge soffits inside 600 m (and soffits on all rail bridges), simplify outer junctions (`> 600 m`) to 3–4 vertices, mark junction polygons with `tint.b = 1` on `ROAD_MARK_CODE + dominantCls` (zero draw calls, `streetish = 1`, zero lane dashes), and canonicalize unused `_SPAN`/`tint.rgb`/sub-8% normals on outer unmarked roads (`cls >= 5`) to land `zurich-hb` `-3.1 KB` gzip under baseline while stripping raw `roadGraph` from `kit.json` ([evidence](../../../docs/landscape/stations/evidence/road-stage-b1b-compare.webp)).
- Tier 2 Alpine scale-out (`innsbruck-hbf`, `salzburg-hbf`, `sargans`): on even stations (`platformSide = -1`), Track 2 S-curves from `-8.76 m` back to `-4.20 m` for `z > +55 m` (`evaluateTrack2LateralOffset`), so player island platforms in `[-7.08, -1.68]` must terminate by `along <= +50 m` while orienting signs/travelers toward Track 1 (`x = 0`), butterfly canopy hanging rods must clamp to the lower valley spine height (`eave + 0.25 * rise`), and `probe-station-hero.mjs` must wait for `k.id === stationId` rather than `st.every(...)` so Shot 1 never captures pre-jump boot scenery ([innsbruck](../../../docs/landscape/stations/evidence/innsbruck-hbf/hero-contact.webp), [salzburg](../../../docs/landscape/stations/evidence/salzburg-hbf/hero-contact.webp), [sargans](../../../docs/landscape/stations/evidence/sargans/hero-contact.webp)).
- Deep bored-tunnel stations beneath historic surface terminals (e.g. `istanbul-marmaray` beneath Sirkeci Garı) fail `snapToTrack` on the surface stub (`through: false`, dead-end west); per-station `ALLOW_TUNNEL_SNAP` in `derive.mjs` and `maxTurnDeg` passed to outbound in `track.mjs` trace the real Marmaray main line cleanly (inbound 3.2 m / p90 1.5 m, outbound 3.5 m / p90 1.4 m).
- Rural stations whose rounded route-table point sits `> 4.5 km` from the real OSM station (e.g. `yozgat`: `5.46 km` SW of `Yozgat YHT Garı`) need `tools/station-refs/overrides.json` honored in `extract.mjs`'s `cutStation()` so the 14.5 km cut box covers the full 10 km corridor.
- Steep hillside cuts above bored tunnels (e.g. İstanbul Üsküdar at +4.6 km outbound, 53–77 m real DEM relief carved to 0 m across `60–240 m` lateral blend) expose `buildRingB` using `groundSpan(..., false)` in `StationKitGeometry.ts`: 67 corridor buildings float `> 2 m` (max `14.2 m`); `placedBlocked()` also uses AABB/vertex-only checks that miss a diagonal building edge clipping a reserve box corner (worked around on `istanbul-marmaray` via `STOP_ALONG_M = 20`; both follow-ups belong in `StationKitGeometry.ts`).
- Tier 1 `wien-hbf` *Rautendach* hero: on tapered folded-diamond canopies, clamp hanging sign/clock suspension rods to exact local soffit height `y_soffit(x, z)` (never a constant ridge height) so zero rods poke through the roof, avoid `kiosk` in non-furniture glass mesh names matched by `check-station-heroes.mjs`'s `0.96 m` contact regex, and re-pin `setRouteDistanceForTest(s)` in `probe-station-hero.mjs` after the async pack-ready wait so Shot 1 stays at exact `stopS` ([wien-hbf](../../../docs/landscape/stations/evidence/wien-hbf/hero-contact.webp)).
- Road Stage B2 (`bakeRoadSplat.mjs` / `WorldStreamer.ts` / `StationKitMaterials.ts`): `terrainMat` already sat at WebGPU's 16-sampled-texture Fragment-stage baseline limit, so adding the 4-bit grayscale SDF `roads.png` pushed it to 17 and failed pipeline validation until granite and snow micro-roughness were derived from existing albedo/noise nodes (15/16 textures, -4 fetches/px); also bind the shared `roads.png` (with a separate dedicated 1×1 placeholder) on `StationKitRoad` corridor `buildGround` slabs (`roadCode < 1.5`, `r > 1985 m`) so corridor roads stay visible across built-up `cityTiles` as well as open terrain, cutting `zurich-hb` pack gzip by `-122.7 KB` (`21 KB -> 144 KB` headroom) with `geoΔ = 0, texΔ = 0` ([evidence](../../../docs/landscape/stations/evidence/road-stage-b2-splat-compare.webp)).
- Surface roads touching a tunnel portal (e.g. `ankara-yht` `primary_link` with `oneway`/`lanes` but no `layer` tag, meeting tunnel `240476113`) inherited `meta.layer = -1` from `streetMeta`'s subsurface fallback in `tools/station-refs/lib/kit.mjs`, tripping `roadMetrics.test.ts`; ignore `meta.tunnel || meta.layer < 0` when filling missing `layer` on surface roads.
- Tier 1 `budapest-keleti` west-end terminus hero: on `add_mondaine_clock(..., facing='z')`, `rod_top_y=None` emits only the `-Z` dial (hiding exterior `+Z` facade clocks behind the drum — pass `rod_top_y=y` to emit both dials with zero rod), mount platform signs/clocks inside tall `31 m` barrel vaults on freestanding platform portal posts grounded at `0.96 m` rather than long ceiling rods, and snap open-canopy hanging signs strictly to mid-bay (`z = -160, -208`) so canopy posts never bisect signage ([budapest-keleti](../../../docs/landscape/stations/evidence/budapest-keleti/hero-contact.webp)).
- Steep Ring B grounding, coastline sea polygonization & rebase `stopWorldPos` (`StationKitGeometry.ts`, `coastline.mjs`, `UnifiedWorldSurface.ts`, `WorldStreamer.ts`): sampling all corners (`<= 16` verts) in `buildRingB`/`buildRingBFar`/`buildRingC`/`buildRingD` drops Istanbul Üsküdar & İzmit floating buildings to `0` (`maxGap <= -1.4 m`); `placedBlocked()` now runs exact Liang-Barsky segment-vs-AABB checks on reserve boxes; `natural=coastline` ways follow OSM left=land / right=water (closed clockwise on the bbox boundary with CCW islands as holes) and large sea polygons refine edges `> 250 m` in `buildWater` so water hugs terrain ramps cleanly; and `UnifiedWorldSurface` / `WorldStreamer` / `ForestLodSystem` must refresh their `stopWorldPos` closure on `spline.getRebaseVersion()` (and `WorldStreamer` must call `rebuildAround` when `terrain.bin` arrives within 15 km) so `stopPosCaches` never pins terrain DEM to a pre-real-track jump pose ([evidence](../../../docs/landscape/stations/evidence/steep-ringb-coast-before-after.webp)).
- Tier 2 Danube/Balkan scale-out (`gyor`, `szeged`, `belgrade-centar`): hoist country-specific operator signage (`Hungary` MÁV, `Serbia` Srbija Voz) above `stationStyle` in `StationBuilder.ts` so `granite-terminal` stations like `szeged` reuse MÁV boards; extend `station_tier2.py` with reusable `terminus` buffer stops + `crossConcourse`, `deck-concourse` elevated over-track slabs (`soffitY >= 7.40 m`, platform-aligned piers, split `canopyRuns`), and explicit `windowSignAlongZs` on `-X` islands so reversed-consist stops still frame operator signage from the window seat ([gyor](../../../docs/landscape/stations/evidence/gyor/hero-contact.webp), [szeged](../../../docs/landscape/stations/evidence/szeged/hero-contact.webp), [belgrade-centar](../../../docs/landscape/stations/evidence/belgrade-centar/hero-contact.webp)).
- Tier 1 `istanbul-marmaray` Orientalist Sirkeci/Marmaray hero: Blender 5.3's glTF exporter defaults to `export_vertex_color='MATERIAL'`, which writes all-white `COLOR_0` unless a `ShaderNodeVertexColor` is wired into the Principled BSDF Base Color, and converts `bm.loops.layers.color` ByteColor from sRGB to linear on export — wire `ShaderNodeVertexColor` and pass sRGB `[0..1]` RGBA directly (never pre-linearized) to avoid double-gamma darkening on multi-tone `ablaq` brick/stone masonry ([istanbul-marmaray](../../../docs/landscape/stations/evidence/istanbul-marmaray/hero-contact.webp)).
- Remote break-of-gauge border halts (`akhalkalaki`): the route-table point `(41.41, 43.49)` matched the town bus station (`way/1408903516`), 9.89 km north of `Akhalkalaki International Railway Station` (`node/3242484462`, `Q86664865`, `41.322844, 43.513352`); overriding it and setting `maxTurnDeg: 15` in `track.mjs` traces straight across the 1435 mm (Kars) ↔ 1520 mm (Tbilisi) bogie-change yard (inbound max `7.9 m` / p90 `1.2 m`, outbound max `3.4 m` / p90 `0.9 m`), and small-N rural-halt floors in `stationRings.test.ts` handle `20` Ring A / `39` Ring B / `6` zebra tris / `304` wall verts without relaxing urban stations ([evidence](../../../docs/landscape/stations/evidence/akhalkalaki/review.webp)).
- Tier 2 Balkan completion (`nis`, `sofia-central`, `plovdiv`, 100% sculpted heroes across `#1–#13`): add reusable `entranceSide: "neg"` / `side: "neg"` support in `station_tier2.py` so `-X` headhouses (`nis`, `sofia-central`) orient their entrance portal, forecourt canopy columns, and terrace step onto the `-X` city plaza instead of the tracks; add bilingual Bulgarian BDŽ signage (`Bulgaria`) + Niš Cyrillic `НИШ` in `StationBuilder.ts`; and check `kit.rails` lateral X at `along = 0` before setting platform widths so parallel OSM tracks (`+6.6 m` at Niš, `+6.3 m` at Plovdiv) stay open and unburied ([nis](../../../docs/landscape/stations/evidence/nis/hero-contact.webp), [sofia-central](../../../docs/landscape/stations/evidence/sofia-central/hero-contact.webp), [plovdiv](../../../docs/landscape/stations/evidence/plovdiv/hero-contact.webp)).
- Tier 1 `ankara-yht` curved ATG & 1937 Ankara Garı hero: on even hubs (`platformSide = -1`, unreversed window looking `+X`), mount window-facing signs at `y = 2.24 m` and push spanning-bridge V-piers to `z = ±25.5 m` so Car 02's window frames uncropped TCDD signage cleanly; account for `heroSandstoneMat`'s `#f2e6cf` warm tint multiplier with bright ivory vertex colors (`#fffaf0`) and plunge curved roadside podium skirts to `-3.6 m` on dipping boulevard verges ([ankara-yht](../../../docs/landscape/stations/evidence/ankara-yht/hero-contact.webp)).
- Swiss-end `basel-sbb` promotion & `sargans` line 880/881: in real OSM data Sargans's Buchs branch (`ref=880`) joins the **east** throat (`+306 m`, `way/103562685`), not the west throat, so westbound reversal cannot reach it; switching `sargans` to forward through-run (`reversal: null`) traces the real `890 -> 881` (Sarganser Schleife) `-> 880` line cleanly (max `3.5 m` / p90 `0.7 m`, `R >= 385 m`) while preserving `through-reverse` synthetically via `setStationReversalOverrideForTest`, and promoting `basel-sbb` (#190, `87.17 km` before `zurich-hb`) puts `zurich-hb - 60 km` inside `basel-sbb`'s `30 km` kit load ring.

## 7. Station fill recipe

The generic order for filling one station. Each station worker adds one subsection under "Per-station notes" for their own station only. On a rebase conflict in this file, keep every subsection.

1. **Card.** Rederive the card from the region extract: `npm run refs:stations -- streets --only <id> --keep-extracts`, then `osm --rederive --only <id> --keep-extracts`. Check `resolved.snap` in `docs/landscape/stations/osm/<id>.json`: the origin must sit on a track, or the real-track tracer fails with "rederive the card".
2. **Real track.** `npm run refs:stations -- track --only <id>` (add `--terminus <id>` for a terminus). Read the printed `max` and `p90` errors; a large `max` near the stop comes from the 330 m straight platform against the card axis, not from the tracer.
3. **Kit.** `npm run refs:stations -- kit --only <id>`, then try it with `?kits=<id>` (`STATION_KIT_PREVIEW_IDS`) before you add it to `STATION_KIT_IDS`.
4. **Track joins.** Follow [`station-track`](../station-track/SKILL.md). Run `npx vitest run src/__tests__/trackConnections.test.ts src/__tests__/yardTrackGraph.test.ts`; both must pass with the new kit. Fix a failure in the graph code, never with a per-station case.
5. **Look.** `node scripts/probe-track-joins.mjs --station <id> --shots <file>` on a base build and on yours, same shots, muted. Include ground level at the joins, a high view and dusk.
6. **Score.** `npm run score:landscape` (see [`landscape-acceptance`](../landscape-acceptance/SKILL.md)), route stability, and the shot hash check in section 6.
7. **Ship.** One evidence image (before and after, joins visible) and the lessons as one line each in section 6. Leave `package.json` / `package-lock.json` / `README.md` versions untouched on the PR branch so parallel station PRs do not collide; once PR CI is green, run `npm run merge:pr` (or preview with `npm run merge:pr -- --dry-run`) to rebase on `origin/main`, assign the next patch version, sync docs, verify release gates, and fast-forward push to `main`.

### Per-station notes

#### Zürich HB (station 1, v2.4.107)

Station 1 in route order is index 0 of `GLOBAL_STATIONS` (`zurich-hb`, `stationDistanceM = 0`, terminus). Ring B ends at 2 km; past it the line ran through empty fields while the real line crosses Wiedikon, Enge, Kilchberg and Rüschlikon (departure) and Altstetten and Schlieren (arrival).

**Corridor step (2 to 10 km).** After step 2, run `npm run refs:stations -- corridor --only <id>`, then step 3. It reads the station cut (`.cache/station-refs/extracts/stations/<id>.osm.pbf`, made by `osm`) and the real line, and writes `osm/<id>.corridor.json.gz`: OSM buildings within 700 m of the real line whose centre is outside ring B, roads (main 700 m, minor 400 m), water within 1.8 km clipped to 7.4 km (where the kit's real terrain ends), parks and woods within 900 m, and 250 m building-cover tiles. `kit` adds them as `e`, `ef`, `ct` and `rM`. Tiles with 20 % cover or more count as city (paved ground, no procedural trees, grass or settlements); any corridor tile stops procedural settlements. Zürich: 11,955 buildings, 1,948 roads, 20 water areas; kit 1.28 → 2.46 MB (908 KB transfer, behind the loading screen; build 3.0 s, `probe:zurich` passes).

**Checks.** `stationRings.test.ts` (whole-path test out to 10.5 km on both legs); muted shots that wait for the kit to be ready after each jump; draw calls in the window view (Zürich: max 162 → 168).

Gotchas (each proven on the Zürich run, v2.4.107):
- Use the ring B rule for the corridor's inner edge (building centre within 2 km), not the 2.04 km clip square: the square's corners belonged to neither ring, and part of Wiedikon next to the line stayed empty.
- At a terminus `placer.track()` used the straight frame for every point ahead of the buffers, so the departure line beyond 2 km had no corridor: 43 corridor buildings stood on the game path between 5.5 and 10.3 km. Now the straight frame holds only within 2 km; beyond the junction a point near the departure line gets `along = -100 km` (line corridor only).
- The terrain cache covers ±6.5 km of route around the train. The placer used it for the nearest track point and for ground height, so a kit built at the stop got wrong `along` values beyond 6.5 km and houses floated 9 km out. The placer now has its own game-path lookup (`kitGamePath`) and samples the ground with the cache centred on the point (`withCacheFocus`). Kits built from 30 km away (every kit but the boot station) depend on this.
- `placedBlocked()` boxed the `left` values of all samples of a footprint. Between two lines (a junction, or a terminus's inbound and departure lines) the samples project onto different lines with opposite signs, so the box spanned the track and every building in the wedge was dropped (present before v2.4.107; empty wedge at Wiedikon). It now tests each sample on its own.
- Corridor far blocks in 4 km chunks: 2 km chunks pushed the station cruise to 220 draw calls.
- A shot taken right after a jump of more than 40 km shows the scene before the kit is rebuilt; wait for `getStationSurroundingsDiagnostics().stations[0].state === 'ready'` and `reveal >= 1`.
- `score:landscape`, `probe:zurich` and `verify:visual` click the entry button, which starts the train sound; use muted shots (`probe-track-joins.mjs` or a debug-camera script) when the brief says previews stay muted.
- Forest beyond the corridor follows the land-cover grid (`lc`, v2.4.109): rebuild the kit after `osm --rederive` so ring D carries `cover`. Zürich lost the region trees on the fields at 8 km on the departure side and on the arrival side.
- After a tracer change, a rerun of `track` can move the line by tens of metres (Zürich v2.4.109: outbound 60 m off the old line past 9 km, still 2.9 m from the real track) and break the curvature-rate tests (`realTrack`, `worldSpline`) and the far-hills ring test. Run the full test suite after `track`; keep the last passing `line.json` and report the tracer result to the rail owner instead of shipping it.

#### Innsbruck Hbf (station 3, v2.4.115)

Station 3 in route order is index 2 of `GLOBAL_STATIONS` (`innsbruck-hbf`, `stationDistanceM = 268,186`, through station, platform tracks on a curve). It had no kit: the route ran through generic forest and fields.

**Steps run.** `streets` (downloads `austria`, 818 MB, about 11 min), `osm --rederive`, `track`, `visual`, `viewpoints`, `palette`, `corridor`, `kit`, then `innsbruck-hbf` in `STATION_KIT_IDS`. Kit: 487 ring A, 7,938 ring B and 8,560 corridor buildings, 6,267 road pieces, 1.77 MB.

Gotchas (each proven on the Innsbruck run):
- The tracer follows the travel axis backwards, so the inbound line went south onto the Brenner line (47.18° N at 10 km). Trains from Sargans come in on the Arlbergbahn from the west. Pin the real line with a `LINE_VIA` end point on the right line about 11 km out (`'innsbruck-hbf': { inbound: [47.2637, 11.2629] }` in `track.mjs`). Check every new line by printing its points as lat/lon, not only its error numbers.
- A curved platform track has no stop slide that fits both rules. Slide 230 m gave 4 m inbound, but the stop sat 89 m past the platform end on a siding. Slide 120 m keeps the whole train on the real platforms; it leaves 20.6 m inbound at about 380 m, where the game's 330 m straight platform ends and the real track bends. Print the platform spans (`station.platforms[].local`) for each slide before you pick one.
- Changing the slide moves the snap to another track (`resolved.snap.track`); read `snap.leftM` and `snap.service` after each rederive.
- The route projection is a 24 m polyline. On the outer side of a tight bend a wedge of points projects onto one vertex, so `placer.track()` returns one `along` for all of them and the turnout Newton solve in `shiftLateral` stopped. A turnout landed 19.2 m off its game track (`trackConnections.test.ts` at -586 m). Where the Jacobian is singular, the solve now steps along the line frame (`kitTrackGraph.ts`).
- `probe-track-joins.mjs` imports `/src/...`, so it needs a dev server (`--url`); with `vite preview` it fails on the station lookup.
- The city ring image held ridges up to 9.8° only. Innsbruck's Nordkette rises to 17.4° from the stop, so the ring painted a flat-topped pale slab over the real mountains. The ring now grows taller per kit to fit its highest ridge (square pixels, 224 rows at Innsbruck, 128 everywhere else); check the high and chase shots against the sky for flat bands.
- Six workers share the GPU lock; a shot run waited up to 40 minutes. A boot that waits more than 60 s on the page is lock contention, not a broken build; check boot once with a small console logger before you suspect the kit.

#### Salzburg Hbf (station 4, v2.4.108 and v2.4.113)

Station 4 in route order (`salzburg-hbf`, `getStationStopS(4)` = 431,191 m). A through station on the border: the Innsbruck trains arrive from Freilassing (Bavaria), so the card needs both the `austria` and the `oberbayern` extracts (`regionsFor` picks them; about 20 minutes while three other workers downloaded Austria at the same time).

**Order that worked.** `streets --keep-extracts` → `visual` (needed before `palette`) → `palette` → `viewpoints` → `osm --rederive --keep-extracts` → `track` → `corridor` → `kit` → add the id to `STATION_KIT_IDS` (one id per line). Rerun `osm`, `track`, `corridor` and `kit` together after any compiler change: the line, the corridor and the kit all read the card frame.

**Track first.** Read the `track` errors before anything else. Salzburg started at 86 m off inside the first kilometre; two compiler fixes (v2.4.108) brought it to 11 m (inbound) and 4 m (outbound), p90 about 1 m; the stop-track fit of v2.4.112 then gave 9.3 m and 3.8 m:
- The card axis now follows the real track under the game's 330 m straight on both sides of the stop (`platformAxis` in `derive.mjs`). The old axis averaged all main lines within 450 m and was 2 to 3° off.
- `STOP_ALONG_M` in `derive.mjs` slides a stop along the line when the station node sits within 330 m of a curve. Pick the value from the line errors: Salzburg 155 m gave 24 m, 200 m gave 15 m, 220 m gave 11 m. Keep the game platform (277 m behind, 33 m ahead of the stop) on the real platforms.

**Land cover (2–10 km).** `osm --rederive` writes `rings.D.cover` and `kit` copies it as `lc`; the forest keeps region trees only on wooded cells. Salzburg: 28 % forest, 34 % fields, 15 % built up, 2 % water cells. At 5 km before the stop the conifer wall became open fields with scattered trees, as on the real map.

Gotchas (proven on the Salzburg runs unless marked):
- Wrap every GPU run in the shared lock (`python3 gpu-flock.py /tmp/chill-window-gpu.lock <cmd>`, the same `fcntl.flock` wrapper the other workers use). Without it the engine did not start within the probe's 60 s while four other workers held the GPU.
- `probe-debug-views.mjs --station` needs the dev server; on a build pass `--s` from `getStationStopS(index)` (index is 1-based, Zürich is 1).
- Serve a frozen copy of `dist/` (`vite preview --outDir <copy>`) for long shot runs, so a rebuild for the next PR does not change the scene mid-run.
- The first cell after a jump shows the old scene while the kit builds; take one warm-up hour first (`--hours 12,13,...`) and use the later cells.
- `palette` fails with "no refs/<id>.json" until `visual` has run for the station.
- (Inferred) One yard turnout 0.5 km past the stop shows a sharp S-kink in the opposite-track view; it comes from the kit track graph, not from the station data.
- (Inferred) At 9.8 km before the stop a corridor building stands about 9 m from the game track: in the join zone the game line leaves the real line, and the corridor keeps only the car width clear.

#### Linz Hbf (station 5, v2.4.113)

Station 5 in route order is index 4 of `GLOBAL_STATIONS` (`linz-hbf`, `stationDistanceM = 550,480`). Before: no kit, so the stop showed generic forest and two timber houses. Chain that worked (about 30 min, most of it the 818 MB Austria extract): `streets`, `osm --rederive`, `viewpoints`, `visual`, `palette`, `track`, `corridor`, `kit`, all with `--only linz-hbf --keep-extracts`, then `assets:hashes`.

Gotchas (each from the Linz run, v2.4.102–v2.4.113):
- Run `track` after every `osm --rederive`: the rederive moves the origin (snap 5.3 m, axis 26.7° → 29.9°), and a line built on the old card is off by that much.
- Read the line's error per distance band, not only the printed max: the tracer measures from the end of the straight, and `realTrack.test.ts` from 1 km out, so 27 m at 400 m passed both. Integrate `kappa` and measure against `line` in the `.line.json`.
- At Linz, turnouts and sidings within 12 m of the stop track pulled the all-tracks axis fit 3.2° the wrong way; the axis now follows the stop track itself where the train stands (PR [#330](https://github.com/orriduck/chill-window/pull/330)).
- Each real-track line added about 3.8 KB gzip to the initial JS; the first new station broke the 550 KB limit. The tables load as a lazy chunk now (PR [#323](https://github.com/orriduck/chill-window/pull/323)).
- The whole-path test (no kit building on the game path) ran for the first kit in `STATION_KIT_IDS` only; it now runs for every listed kit.
- `probe-track-joins.mjs` and `probe-debug-views.mjs` import `/src/...` for the stop position, so point them at a dev server (`--url`); against `vite preview` they time out. Never rebuild `dist/` or switch branches while a shot run serves the tree; do other branches in a second `git worktree`.
- `npm ci` failed on a self-signed certificate here; `cp -Rc` the `node_modules` of a sibling worktree with the same lockfile (APFS clone, seconds).
- The Linz station slate roof (and pitched station roofs at 100–200 m) showed concentric Moiré arcs; A/B isolation proved CSM `receiveShadow = false` changed nothing (Ring A has `castShadow = false`), while disabling `roofN` course perturbation removed ~95% and the remaining ~5% came from unfaded `tileAlb`/`gap` roughness. Fix: filter `tileJit`, `gap` (mean-preserving at `0.13`), and `roofN` by `fwidth(along)/course` pixel footprint and replace `step(n.y, 0.97)` with `float(1).sub(smoothstep(0.93, 0.985, n.y))` in `StationKitMaterials.ts` (zero pack-byte overhead; evidence `docs/landscape/stations/evidence/linz-hbf/vault-banding-before-after.webp`).

#### Sargans (station 2, v2.4.116)

Station 2 in route order is index 1 of `GLOBAL_STATIONS` (`sargans`), a wedge station (Keilbahnhof): the station building stands between the Walensee and Chur line (890 to 900) on one side and the Rheintal line to Buchs (880) on the other. The card box crosses into Austria, so `streets` needs the `switzerland` and `austria` extracts (about 1.4 GB together; copy them from another worktree's `.cache/station-refs/extracts` when present).

Real line: inbound max 2.9 m, p90 0.3 m; outbound max 3.5 m, p90 0.7 m within 9.6 km. Kit 1.08 MB with the corridor (5,325 corridor buildings).

Gotchas (each proven on the Sargans data, v2.4.116):
- The nearest-track snap put the origin on the Buchs branch, which bends away 44° right behind the platform; the inbound trace doubled back (379 m off). `snapToTrack` now prefers a through track: rail within 20° of the axis 300 m ahead and behind; the nearest track is only the fallback (`resolved.snap.through`).
- Real Zürich to Buchs trains reverse at Sargans: there is no west-to-north chord (881 runs south to north for Chur to Buchs). The game runs through on the Zürich to Chur path (890 in, 900 out); following the Railjet would need a through-station reversal mode (not built).
- A curved real stop track did not need a curved game platform: the real track is straight behind the stop and bends 9° from 150 m ahead, so the `[-290, 60]` axis fit and the 60 m outbound lead bring both legs within 4 m.
- An OSM `building:part` that rises 2 m above the station outline with a tagged pitched roof got a 3 m roof: its eave fell below the wall base and the walls turned inside out (24 inverted faces). Roof height is now capped at the part's rise above the outline.
- The kit ground paved the whole 2 km city with a 40 m grid and the trackside 104 m each side of the line, which suits central Zürich but turned Sargans fields and gardens beige. Ground now follows building cover per 3 x 3 cells (kit `a`, `b` and corridor `e`): no building within the cells keeps the terrain, under 10 % cover is garden grass, more is paving; trackside paving stays within 12 m of a track bed. Sargans: 47 % of city cells keep the terrain; Zürich HB 8 %.
- `trackConnections.test.ts` asked for more than 50 runs; a small station drew 41 once the game line sat on its real track (the shared tracks are left to the game line). The floor is now 20.
- `probe-debug-views.mjs` jumps and shoots without waiting for the kit, so its first cells show the base scene; use `probe-track-joins.mjs --shots` for kit shots, and run it against `npx vite` (it imports `/src` modules), not `vite preview`.
- CI failed three times in a row on vitest's "Timeout calling onTaskUpdate" with every test passing. The worker reads RPC replies only in a macrotask (timeout 60 s), and vitest awaits only microtasks between synchronous tests, so a file of them that runs over 60 s fails: `horizonBands` took 66 s and `stationRings` 81–92 s with four live kits. A global `afterEach` now yields one macrotask after each test (`src/__tests__/setup/yieldBetweenTests.ts`). The same failure hit #327, #328, #330 and #333 at random, because those files sat near 60 s.

#### Sofia Central (station 12)

Station 12 in route order (`sofia-central`, Bulgaria, regional, region `balkans`, through station). Extract: `bulgaria` (~4.5 min). Origin snapped cleanly onto `way/22565785` (`usage=main`, `leftM: 30.8`, `through: true`, axis 116.2° along Platform I `[-406, +222]` m). Real line: inbound max 2.3 m / p90 1.0 m (via Voluyak/Kostinbrod toward Niš); outbound max 2.2 m / p90 1.0 m (via Poduyane/Iskar toward Plovdiv). Kit: 231 Ring A, 8,971 Ring B, 10,126 corridor buildings, 4,866 roads, 26 canopies; v2 pack 2.28 MB raw / 1.00 MB gzip (`scene.glb` 824 KB raw / 446 KB gzip). Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/sofia-central/review.webp).

Gotchas (proven on the Sofia Central run):
- Main-line segments under active OSM modernization (`railway=construction` with `construction=rail|railway`, 3–5.4 km outbound past Poduyane) broke `track` because `rawTrack` queried `railway=rail` only. `track.mjs` now includes `construction=rail|railway` ways at a penalty (`f = 3.5`, excluding `tram`/`subway`), so operational tracks always win unless there is a construction gap.
- Adjacent bus stations tagged `amenity=bus_station` + `building=transportation` + `public_transport=station` (Central Bus Station Sofia, 300 m away) outscored an unnamed `building=train_station` right on Platform I (`way/1575151092`). `findStationBuilding` in `derive.mjs` now skips `amenity=bus_station` unless it is also a train station.
- `sideQuad` in `StationKitGeometry.ts` only checked triangle `(a,b,c)` winding and reused its sign for `(a,c,d)`, emitting 2 downward-facing rail-head triangles at a sharp turnout bend (`stationRings.test.ts`). Orienting each triangle independently against `n` fixes it generically.
- Open visual caveat (all kit stations): OSM `building=roof` platform canopies (19 in Sofia Central) are present in both `kit.canopies` (7 m flat canopy on posts) and `kit.a` (drawn as a low 3.2 m walled building with an untagged pitched terracotta roof cutting through the canopy posts).
- `stationRings.test.ts` looped all `STATION_KIT_IDS` in a single 5 s test (`ships a kit for every listed station`); splitting it into `it.each(STATION_KIT_IDS)` with a 15 s timeout prevents flakes as the kit list grows.

#### Győr (station 7)

Station 7 in route order (`gyor`, Hungary, region `danube`, through station on MÁV Line 1 between Wien Hbf and Budapest-Keleti). Bounding box clips the Slovak border, so `streets` and `osm --rederive` pull both `hungary` and `slovakia` extracts (~670 MB total). Snap landed cleanly on main through-track `way/348178834` (`leftM: 4.7`, `bearingDeg: 62`), `rings.D.cover` 200x200 populated. Pack: 1.37 MB raw / 623 KB gzip (`scene.glb` 540 KB raw / 314 KB gzip, `kit.json` 796 KB raw / 289 KB gzip, `terrain.bin` 29 KB, `track.bin` 5 KB). Evidence: [`docs/landscape/stations/evidence/gyor/review.webp`](../../../docs/landscape/stations/evidence/gyor/review.webp).

Gotchas (proven on the Győr run):
- Without `LINE_VIA`, `track --only gyor` traced the inbound leg onto GYSEV Line 8 (Sopron, WSW) because Győr's 62° station axis aligns backwards with the Sopron branch rather than curving NW onto MÁV Line 1 across the Rába. Pinning `'gyor': { inbound: [47.7158, 17.496] }` in `tools/station-refs/lib/track.mjs` keeps inbound on MÁV Line 1 via Abda/Öttevény (inbound max 5.0 m / p90 0.3 m; outbound max 2.7 m / p90 0.5 m).
- `probe-track-joins.mjs --shots` embeds shot labels directly into an SVG string without XML escaping; avoid `&` in custom shot labels or `sharp` fails with `xmlParseEntityRef`.

#### Wien Hauptbahnhof (station 6)

Station 6 in route order (`wien-hbf`, `GLOBAL_STATIONS` index 5, through station, hub, region `danube`, Westbahn inbound from Linz / Meidling, Ostbahn outbound toward Himberg / Győr). Needs the `austria` Geofabrik extract only.

**Stop slide (`STOP_ALONG_M`).** At `0`, the OSM station node sits near the west throat curve (`94.1°` axis vs `102.2°` dead-straight platform tracks), giving 42.1 m inbound / 18.4 m outbound error. Sliding `'wien-hbf': 210` in `tools/station-refs/lib/derive.mjs` places the entire `[-277, +33]` m game platform inside Wien Hbf's main through platforms (`[-398, +53]` m), snaps cleanly onto `way/749257227` (`usage=main`, `through=true`, axis `103.9°`), and cuts errors to 16.3 m inbound / 9.1 m outbound (p90 1.0 m / 1.1 m) with no `LINE_VIA` needed. Re-run `streets`, `viewpoints`, `palette`, `track`, `corridor`, and `kit` after setting `STOP_ALONG_M` so every file shares the shifted frame.

**Pack and checks.** Kit: 280 ring A, 8,493 ring B, 13,516 corridor buildings (2–10 km), 5,204 road pieces, 50 canopies, `rings.D.cover` 200×200 land-cover grid; v2 pack 2,997,420 B raw (2.86 MB) / 1,307,740 B gzip (1.25 MB). Muted `ride-wien-hbf`: 44.8 fps, p95 33.4 ms, max 195 draw calls, prefetch 248 ms at 33.7 km ahead, `parseMs` 18.1 ms, `buildMs` 2,935 ms (`worstStepMs` 23.1 ms), 0 errors. Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/wien-hbf/review.webp).

#### Niš (station 11)

Station 11 in route order (`nis`, Serbia, regional, region `balkans`, through station between Belgrade Centar and Sofia Central). Extract: `serbia` (shared cache hardlink). Pre-built refs from `4b32bbb`: snapped cleanly onto `way/1098300084` (`Београд—Ниш`, `usage=main`, `leftM: -1.2`, `through: true`, axis 88.2° along platform 2), `rings.D.cover` 200x200 populated, 34 Commons photos, 24-photo wall palette, 2 viewpoints, 1,391 street ways. Real line: inbound max 3.9 m / p90 1.4 m (via `Београд—Ниш` + `Трупале—Међурово` + `ref=127` chord `way/170772570`); outbound max 2.1 m / p90 1.0 m (via `Ниш - Димитровград` toward Sofia). Corridor: 13,693 buildings, 671 roads, 17 water, 71 green. Kit: 921 ring A, 14,669 ring B, 275 ring C, 5 ring D, 13,693 corridor buildings, 2,003 roads, 2 canopies. v2 pack: 2,662,689 B raw (2.54 MB) / 1,063,687 B gzip (1.01 MB) (`scene.glb` 726 KB raw / 381 KB gzip, `kit.json` 1.90 MB raw / 657 KB gzip, `terrain.bin` 29 KB, `track.bin` 5 KB). Muted WebGPU jump probe: ready in 2,606 ms (`parseMs` 13.8, `buildMs` 1,105, worst step 19.2 ms), 44.81 fps, draw calls avg 174 / max 184, 0 errors. Evidence: [`docs/landscape/stations/evidence/nis/review.webp`](../../../docs/landscape/stations/evidence/nis/review.webp).

Gotchas (proven on the Niš run):
- Without `LINE_VIA`, `track --only nis` followed `Ниш—Прешево` south toward North Macedonia (43.22° N) instead of `Београд—Ниш` NW toward Belgrade (43.39° N). Pinning `nis: { inbound: [43.39087, 21.78689], maxTurnDeg: 15 }` in `tools/station-refs/lib/track.mjs` keeps inbound on the real Belgrade line; the real ~220 m west-throat chord `way/170772570` (`ref=127`) has a single 13.4° OSM digitization kink above the default 12° `tracePath` cap.
- Always convert real-track `line` endpoints back to lat/lon before trusting low `max`/`p90` numbers: Niš's wrong southern leg reported max 2.1 m / p90 1.1 m.

#### Belgrade Centar (station 10)

Station 10 in route order (`belgrade-centar`, Serbia, regional, region `balkans`, through-station at Prokop). Extract: `serbia` (~200 MB). Card rederive snapped 4.1 m onto main through track `way/23893539` (`travelBearingDeg: 114`), with `rings.D.cover` populated (`200 × 200`, 100 m cells), 31 Commons + 4 Panoramax refs, 15-photo palette, and 8 viewpoints. Real line: inbound crosses the Sava bridge through Novi Beograd and Zemun (`max(>=1km) 2.4 m`, `p90 1.2 m`; 46.3 m near-stop offset at `-384 m` from Prokop's curved platforms against the 330 m straight platform); outbound curves through Dedinje / Topčider / Rakovica / Resnik (`max(>=1km) 1.9 m`, `p90 1.5 m`). Kit: 296 Ring A, 7,555 Ring B, 11,238 corridor buildings, 4,481 roads; v2 pack 2.31 MB raw / 1.03 MB gzip (`scene.glb` 807 KB raw / 465 KB gzip, `kit.json` 1.58 MB raw / 589 KB gzip). Evidence: [`docs/landscape/stations/evidence/belgrade-centar/review.webp`](../../../docs/landscape/stations/evidence/belgrade-centar/review.webp).

Gotchas (proven on the Belgrade run):
- Prokop's 10 platform tracks run beneath the concrete station deck (`way/309442446`) and are tagged `tunnel=building_passage` in OSM; `track.mjs` previously skipped `building_passage`, leaving zero tracks at the stop. Keeping `building_passage` in `buildGraph` lets Prokop trace cleanly without affecting other stations.
- Jumping from Zürich to Belgrade exposed a streamed-`track.bin` race: `Engine` checked only `lastChangedRealTrackId()` (overwritten when Zürich evicted on the same tick) and `StationSurroundings` checked only `frameAnchorS` (unchanged when `rebaseToS` ran in the same 24 m bucket), leaving `scene.glb` aligned to the pre-rebase procedural curve and burying the Dedinje +1 km track under paving. Fixed via `WorldSpline.getRebaseVersion()` and nearby loaded real-track tracking in `Engine.ts`.

#### Plovdiv (station 13)

Station 13 in route order (`plovdiv`, `GLOBAL_STATIONS` index 12, through station, regional, region `balkans`, Bulgaria, outbound border leg toward Edirne / Türkiye). Needs the `bulgaria` Geofabrik extract only.

**Main-track snap.** `snapToTrack` originally picked `way/637855147` (`service=siding`, `leftM: -18.3`), leaving `stopTrackL()` in `track.mjs` to start 6.6 m away on `way/637855146` (`usage=main`, `maxspeed=80`). Preferring a `usage=main` through track within `PLATFORM_TRACK_LEFT_M` (12 m) of the nearest through track in `tools/station-refs/lib/derive.mjs` aligns Plovdiv's origin with `way/637855146` (`leftM: -24.9`, `axis: 76.2°`, `stopL: 0.00` on both legs) without affecting Basel SBB (where main was 112.5 m further away). Real line: inbound max 2.4 m / p90 0.3 m (west toward Sofia); outbound max 2.1 m / p90 0.9 m (east/SE toward Edirne / Türkiye).

**Pack and checks.** Kit: 437 ring A, 9,972 ring B, 64 ring C tiles, 6 ring D landmarks, 2,354 corridor buildings (2–10 km), 3,249 roads, 1 canopy, `rings.D.cover` 200×200 land-cover grid; v2 pack 1,595,638 B raw (1.52 MB) / 727,764 B gzip (0.69 MB) (`scene.glb` 589 KB raw / 344 KB gzip). Muted `jump-plovdiv`: 45.0 fps, p95/max 33.4 ms, max 188 draw calls, 0 hitches after ready, `parseMs` 10.2 ms, `buildMs` 902 ms (`worstStepMs` 24.3 ms), 0 errors. Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/plovdiv/review.webp).

Gotchas (proven on the Plovdiv run):
- Always re-run `kit` after re-running `streets` for a shifted snap frame; `stationRings.test.ts` asserts `public/stations/<id>.json` matches `buildKit(osm, streets, corridor, palette)`.
- All three Commons viewpoints in `plovdiv.viewpoints.json` sit at `42.13411111, 24.741` (`left: -1.4 m` in the main-track frame, inside `TRACK_CLEAR_M = 6 m`).
- Open visual caveats: flat 40 m brownish-beige yard-ground patches between sparse throat tracks, and an underpass/overpass road (`bul. Hristo Botev`, +300 m east) rendering at flat kit ground level.

#### Budapest-Keleti (station 8)

Station 8 in route order (`budapest-keleti`, Hungary, hub, region `danube`, **west-end dead-end terminus**, `reversal: 'terminus'`). Extract: `hungary` (shared cache hardlink). `orientTerminusAxis` in `tools/station-refs/lib/derive.mjs` flips dead-end termini (`TERMINUS_IDS`) toward the buffers/headhouse (`90.1° → 270.1°`, westbound into Baross tér) and `STOP_ALONG_M['budapest-keleti'] = 27` aligns hall platforms 5–11 (`along: -477.4 .. +32.5 m`) squarely onto `TERMINUS_BUFFER_AHEAD_M = 32 m`. Snapped cleanly onto `way/102621416` (`usage=main`, `leftM: -5.5`, `tunnel=building_passage` under the train shed). Real line (`LINE_VIA` pins inbound to MÁV Line 1 via Budaörs/Kelenföld/Ferencváros `[47.4472, 18.975]` and outbound to MÁV Line 120a via Rákos `[47.4797, 19.2111]`): inbound max 2.4 m / p90 1.3 m; outbound max 5.5 m / p90 1.3 m within 9.6 km. Kit: 413 ring A, 6,443 ring B, 50 ring C, 119 ring D, 5,460 corridor buildings (2–10 km), 4,369 roads, 10 canopies; v2 pack 1,900,575 B raw (1.81 MB) / 903,621 B gzip (0.86 MiB) (`scene.glb` 817,568 B raw / 482,255 B gzip). Muted WebGPU jump probe: ready 6,357 ms (`fetchMs` 17, `parseMs` 6.9, `buildMs` 523, `worstStepMs` 23.3 ms), 45.4 fps, p95/max 33.4 ms, draw calls avg 188 / max 190, 0 errors. Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/budapest-keleti/review.webp).

Gotchas (proven on the Budapest-Keleti run):
- `makePlacer.track()` in `StationSurroundings.ts` previously returned `[a, straight]` whenever `along < foldAlong && a > foldAlong`; because MÁV Line 1 approaches from the west via Ferencváros before entering Keleti westbound, its western half (`s = -6..-10.5 km`) had `a = +741..+8,144 m > foldAlong`, leaving 5 corridor buildings (`B#8895..B#6955`) unblocked on the inbound path. Guarding straight-frame fallback strictly to `Math.hypot(x, z) < TERMINUS_STRAIGHT_M` (line 286) fixes loop-in termini generically.
- `buildLegStructures` in `GlobalRailNetwork.ts` placed level crossings at `lengthM - 2220` inside the 3 km reversal fold zone for non-alpine reversing stations (`toIsReversal` now suppresses them).
- `stationRings.test.ts` checked `p.clearM > 15` instead of `TRAIN_CLEAR_HEIGHT_M` (6 m); Budapest-Keleti's 12 m outer-tagged shed soffit clears tracks at 9 m. Open visual note: the procedural stone lintel/shed is a candidate for a Tier 1 hero station (1884 glazed iron barrel vault, `way/1512257036`, `h: 31 m`).

#### Szeged (station 9)

Station 9 in route order (`szeged`, Hungary, regional, region `balkans`, **dead-end terminus**, `reversal: 'terminus'` — completes the 100% contiguous `#1–#13` European run `zurich-hb` → `plovdiv`). Extracts: `hungary`, `serbia` (shared cache hardlinks), and `romania` (downloaded and hardlinked back to `/Users/ruyyi/.cache/chill-window-extracts/romania.osm.pbf`). Real-world Szeged Nagyállomás terminates at Indóház tér buffers (the old Tisza bridge was never rebuilt after WWII), with both MÁV Line 140 (from Budapest-Keleti) and MÁV Line 136 (to Röszke/Subotica) entering through the SW throat near Szeged-Rendező. Adding `szeged` to `TERMINUS_IDS` with `STOP_ALONG_M.szeged = 50` in `tools/station-refs/lib/derive.mjs` flips the axis NE toward the buffers (`21.7°`), snaps onto `way/682785120` (`leftM: 3.5`), places `Nagyállomás` (`way/96573781`) beside the left platform (`c: [-23, 22.7]`), and aligns main platform `way/189060391` (`along: -377.9 .. 32.6 m`) onto `TERMINUS_BUFFER_AHEAD_M = 32 m`. Real line (`LINE_VIA` pins inbound to MÁV 140 `[46.3102, 20.0663]` and outbound to MÁV 136 `[46.1922, 20.0295]`): inbound max 2.0 m / p90 1.0 m; outbound max 4.0 m / p90 1.1 m within 9.6 km. Kit: 521 ring A, 6,339 ring B, 20 ring C, 13 ring D, 1,837 corridor buildings (2–10 km), 1,843 roads, 1 canopy; v2 pack 1,156,502 B raw (1.13 MB) / 541,420 B gzip (529 KB) (`scene.glb` 463,940 B raw / 271,275 B gzip, `kit.json` 658,280 B raw / 251,887 B gzip). Muted WebGPU jump probe: ready 1,400 ms (`fetchMs` 23, `parseMs` 4.5, `buildMs` 407, `worstStepMs` 29 ms), 45.08 fps, p95/max 33.4 ms, draw calls avg 199 / max 209, 0 errors. Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/szeged/review.webp).

Gotchas (proven on the Szeged run):
- Consecutive dead-end termini (`budapest-keleti` → `szeged`) place two spur junction points inside the connecting atlas leg (4 waypoints: `[from, fromJunction, toJunction, to]`), so `worldMapData.test.ts` checks `inLeg[inLeg.length - 2] === outLeg[1]` and counts total spur points rather than asserting length 3.
- Szeged-Rendező shares the real throat corridor between MÁV 140 and MÁV 136 out to ~3.7 km before diverging cleanly (840 m at 4.5 km, 7.8 km at 12 km); `terminus.test.ts` uses `sepStartM = 4500` for `szeged` (same pattern as `budapest-keleti`'s `4000`).
- With 4 reversals per lap (even), lap 1 now starts with the same consist orientation as lap 0 (`zurich-hb` F→T, `sargans` T→F, `budapest-keleti` F→T, `szeged` T→F).

#### Edirne (station 14)

Station 14 in route order (`edirne`, Türkiye, regional, region `balkans`, through station, `stopS = 2,037.39 km` — gateway into Türkiye; border city with Greece/Bulgaria inside the 14.5 km box). Extracts: `turkey.osm.pbf` (627 MB) and `greece.osm.pbf` (328 MB), both downloaded and hardlinked back to `/Users/ruyyi/.cache/chill-window-extracts/` for reuse by stations `#15–#23` (`bulgaria.osm.pbf` also hardlinked from shared cache). Origin snapped cleanly onto `way/1566923216` (`usage=main`, `leftM: -28.6`, `through: true`, axis `134.5°` along Platform 1 `[-203.9, +181.3]` m); `Edirne Gar` (`way/624205943`) sits beside the right platform (`c: [-31.9, 25]`). Real line (zero `LINE_VIA` or `STOP_ALONG_M` pins needed): inbound max 6.9 m / p90 0.9 m (WNW toward Kapıkule / Svilengrad / Plovdiv, ending at `41.69719, 26.45693`); outbound max 2.2 m / p90 0.7 m (SE toward Pehlivanköy / Halkalı / İstanbul, ending at `41.58397, 26.66702`). Kit: 82 ring A, 2,065 ring B, 131 ring C, 12 ring D, 778 corridor buildings (2–10 km), 1,972 roads, 2 canopies, `rings.D.cover` 200×200 land-cover grid; v2 pack 695,575 B raw (679 KB) / 363,413 B gzip (355 KB) (`scene.glb` 389,880 B raw / 233,798 B gzip, `kit.json` 271,413 B raw / 106,617 B gzip). Muted WebGPU jump probe: ready 4,085 ms (`fetchMs` 11 kit / 36 all, `parseMs` 3.2, `buildMs` 229, `worstStepMs` 24.9 ms), 44.87 fps, p95/max 33.4 ms, draw calls avg 178.8 / max 183, 0 errors. Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/edirne/review.webp).

Gotchas (proven on the Edirne run):
- `edirne` has 34 OSM rail ways (20.84 km) mostly composed of long straight double-track main lines plus 4 parallel customs/freight sidings, leaving 12 non-game-ballast runs after subtracting the game double track; lowered `trackConnections.test.ts` minimum run floor from `> 20` to `> 10`.
- Open visual caveats: procedural gabled `Edirne Gar` facade (`way/624205943`, no height/roof/colour tags in OSM) shows minor glazing-edge speckle at dusk, flat brownish-beige trackside paving apron beside the sparse western corridor (same as Plovdiv), and only 1 Commons viewpoint (`panoramax: 0`).

#### İstanbul Marmaray (station 15)

Station 15 in route order (`istanbul-marmaray`, Türkiye, hub, region `balkans`, through station, `stopS = 2,277.25 km` — mega-city crossing toward Anatolia; outbound leg `izmit` carries `inKind: 'subsea-tunnel'`, whose bore sits halfway to İzmit far beyond the 10 km kit radius). Extract: `turkey.osm.pbf` (hardlinked from shared cache, zero download; 23 MB station cut, 408,180 raw building polygons).

**Tunnel snap & real track.** Historic surface `İstanbul-Sirkeci` (`relation/21063255`) only connects to the single-track `Sirkeci - Kazlıçeşme` heritage loop (`way/1428774663`, `through: false`, dead end west). Adding per-station `ALLOW_TUNNEL_SNAP = new Set(['istanbul-marmaray'])` + `STOP_ALONG_M['istanbul-marmaray'] = 20` in `tools/station-refs/lib/derive.mjs` snaps cleanly onto the real underground Marmaray double-track main line (`way/1184415278`, `usage=main`, `through: true`, axis `80.0°`, 667 m dead-straight tangent right through Sirkeci Marmaray). Adding `maxTurnDeg: 16` in `tools/station-refs/lib/track.mjs` (and forwarding `maxTurnDeg` to `outbound`) handles the 13.1°/14.7° OSM digitization turns near Yenikapı and Ayrılık Çeşmesi: inbound max `3.2 m` / p90 `1.5 m` (Yenikapı → Kazlıçeşme → Bakırköy, ending at `40.98018, 28.85864`); outbound max `3.5 m` / p90 `1.4 m` (Bosphorus → Üsküdar → Ayrılık Çeşmesi → Bostancı, ending at `40.96080, 29.08278`).

**Refs, kit & Pack v2.** `streets`: 2,274 ways, 2,148 junctions, 130 signals, 193 crossings, 21 tram, 89 stops. `visual`: 38 Commons, 6 Panoramax; 5 viewpoints; 26-photo palette (`#736a63`–`#f7f4ee` warm plaster/stone + `#a47d61` terracotta). `rings.D.cover`: 200×200. Kit: 683 Ring A, 10,128 Ring B, 53 Ring C, 143 Ring D, 23,366 corridor buildings (2–10 km), 4,564 roads, 4 canopies. Pack v2 fits under the cap with zero culling changes: `3,259,448 B` raw (`3,183 KB`, `934,856 B` headroom under 4 MB) / `1,375,316 B` gzip (`1,343 KB` / `1.31 MiB`, `197,548 B` headroom under `1.50 MiB` after Stage B1b): `scene.glb` `963,076 B` raw / `605,686 B` gzip (`590,762 B` brotli), `kit.json` `2,262,090 B` raw / `750,737 B` gzip, `terrain.bin` `29,282 B`, `track.bin` `5,000 B`.

**Muted WebGPU check.** `readyMs` `9,370 ms` (`wallReadyMs` `9,589 ms`, `fetchMs` `69`, `parseMs` `10.3`, `buildMs` `1,008`, `worstStepMs` `39`), `realFps` `44.94 fps`, `frameDeltaMs` `avg 22.25` / `p95 33.4` / `max 33.5 ms`, `drawCalls` `avg 168.7` / `p95 180` / `max 181`, `consoleErrors: 0`, `pageErrors: 0`, 6/6 unique shots. Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/istanbul-marmaray/review.webp).

**Open caveats (strictly follow-ups outside this station PR):**
- **Üsküdar slope floating buildings (`StationKitGeometry.ts`):** `terrain.bin` carries real AWS DEM (`-19 m` Bosphorus seabed, `+53..+77 m` Üsküdar hill above the deep Marmaray bore); `applyStationKitFlatten` cuts a `60–240 m` valley around the flat `0 m` track, and `buildRingB` passes `corners = false` to `groundSpan()`, leaving 67 corridor buildings around `+3.8..+4.8 km` floating `> 2 m` (14 `> 5 m`, max `14.2 m`, visible in `review.webp` shot 5). Fix belongs in `StationKitGeometry.ts` (`corners = true` on steep slopes).
- **Diagonal reserve-box corner (`placedBlocked()`):** `b[5760]` at `STOP_ALONG_M = 0` clipped the corner of `[-600, 320]` while all 4 vertices lay outside; `STOP_ALONG_M = 20` avoids it cleanly, and the generic fix belongs in `StationKitGeometry.ts`.
- **Coastline water polygons:** Bosphorus, Golden Horn, and Sea of Marmara are tagged `natural=coastline` (872 ways) rather than `natural=water`, so open water shows flat terrain instead of a water mesh (requires coastline-to-water extraction in `extract.mjs`/`corridor.mjs`).
- **Tier 1 hero follow-up:** Sirkeci Garı historic facade (`relation/21063255`) / Marmaray hub is a strong Tier 1/2 hero candidate.

#### İzmit (station 16)

Station 16 in route order (`izmit`, Türkiye, regional, region `anatolia`, through station, `stopS = 2,365.21 km` — first Asian-side Anatolia station across the Bosphorus Marmaray subsea tunnel). Extract: `turkey.osm.pbf` (hardlinked from shared cache, zero download). Origin snapped cleanly onto `way/1576738051` (`usage=main`, `leftM: -3.4`, `through: true`, axis `96.9°` along main platforms `[-229, +184]` m); `İzmit Garı` (`way/200976540`) sits beside the left platform (`c: [-12.5, 55.6]`). Real line (zero `LINE_VIA` or `STOP_ALONG_M` pins needed): inbound max 17.1 m (at 432 m, west throat curve past the 330 m straight platform) / p90 1.0 m (`>=1 km`: max 1.5 m / p90 0.7 m, ending at `40.74783, 29.79116`); outbound max 1.9 m / p90 0.9 m (`>=1 km`: max 0.9 m / p90 0.3 m, ending at `40.73046, 30.05885`). Refs: 32 Commons + 4 Panoramax, 24-photo wall palette, 8 viewpoints. Corridor: 9,719 buildings, 369 tiles, 1,280 roads, 19 water, 405 green. Kit: 429 ring A, 7,066 ring B, 196 ring C, 50 ring D, 9,719 corridor buildings, 2,806 roads, 3 canopies, terrain `-7..605 m`; v2 pack 2,110,324 B raw (2.01 MiB, headroom 1.99 MiB) / 946,846 B gzip (0.90 MiB, headroom 0.60 MiB) (`scene.glb` 747 KB raw / 446 KB gzip, `kit.json` 1,329 KB raw / 476 KB gzip). Muted WebGPU jump probe: ready 7,063 ms (`fetchMs` 11 kit / 109 all, `parseMs` 7.5, `buildMs` 672, `worstStepMs` 45.5 ms), 45.12 fps, p95/max 33.4 ms, draw calls avg 176.89 / max 181, 0 errors. Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/izmit/review.webp).

Gotchas (proven on the İzmit run):
- İzmit Garı sits in a tight coastal corridor between Seka Park/Gulf of İzmit (south) and the D-100 multi-lane highway (north), leaving only 3 residential/unclassified ways within 600 m (`42` parked cars vs `600` lamps) and `9` non-game-ballast rail runs from 20 OSM rail ways (19.1 km); lowered `stationRings.test.ts` car floor to `> 30` and `trackConnections.test.ts` run floor to `> 8`.
- Open visual caveats: procedural gabled `İzmit Garı` headhouse (no OSM height/roof/colour tags, 12 m default — Tier 2 candidate), hazy/muted Gulf of İzmit water edge in the high overview, and flat trackside apron strip parallel to the D-100 roadway.

#### Eskişehir (station 17)

Station 17 in route order (`eskisehir`, Türkiye, regional, region `anatolia`, through station, `stopS = 2,505.51 km` — central Anatolian junction on the Istanbul–Ankara YHT corridor). Extract: `turkey.osm.pbf` (hardlinked from shared cache, zero download). Origin snapped cleanly onto `way/1503061120` (`usage=main`, `highspeed=yes`, 25 kV ETCS-2 Track 6, `leftM: 2.6`, `through: true`, axis `77.5°` along straight platforms `[-304.5, +132.8]` m); `YHT İstasyonu` (`way/625914308`) sits beside the right forecourt (`c: [232.5, -69.9]`). Real line (zero `LINE_VIA` or `STOP_ALONG_M` pins needed): inbound max 1.2 m / p90 0.4 m (`Ankara - İstanbul yüksek hızlı demiryolu`, ending at `39.79714, 30.37970`); outbound max 1.2 m / p90 0.1 m (`Ankara - İstanbul yüksek hızlı demiryolu`, ending at `39.79516, 30.62745`). Refs: 9 Commons + 0 Panoramax, 6-photo wall palette, 3 viewpoints. Corridor: 9,514 buildings, 202 tiles, 545 roads, 23 water, 89 green. Kit: 309 ring A, 12,991 ring B, 139 ring C, 2 ring D, 9,514 corridor buildings, 2,594 roads, 0 canopies, terrain `-14..457 m`; v2 pack 2,042,835 B raw (1.95 MiB, headroom 2.05 MiB) / 900,399 B gzip (0.86 MiB, headroom 0.64 MiB) (`scene.glb` 648 KB raw / 400 KB gzip, `kit.json` 1,360 KB raw / 477 KB gzip). Muted WebGPU jump probe: ready 7,966 ms (`fetchMs` 15, `parseMs` 6.5, `buildMs` 786, `worstStepMs` 24.2 ms), 45.19 fps, p95 36.8 ms (max 39.8 ms), draw calls avg 189.9 / max 193, 0 errors. Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/eskisehir/review.webp).

Gotchas (proven on the Eskişehir run):
- Custom jump probes that call `setRouteDistanceForTest(stopS)` without `setFreezeForTest({ motion: true })` cruise hundreds of metres past the platform during kit build + frame sampling, hiding the procedural platform canopy in `platform eye` and `dusk station` shots.
- Open visual caveats: procedural gabled `YHT İstasyonu` headhouse (no OSM height/roof/colour tags — Tier 2 candidate) and timber procedural platform, flat brownish-beige apron patches between sparse throat tracks, and `panoramax: 0` (3 Commons viewpoints).

#### Ankara YHT (station 18)

Station 18 in route order (`ankara-yht`, Türkiye, hub, region `anatolia`, through station, `stopS = 2,739.117 km` — Türkiye's capital high-speed rail hub). Extract: `turkey.osm.pbf` (hardlinked from shared cache, zero download). Origin snapped cleanly onto `way/1334302725` (`usage=main`, `leftM: -9.2`, `through: true`, axis `125.2°` along Platform 1 `[-335, +107]` m); `Ankara Tren Garı (ATG)` (`way/1079040723`) sits on the right (`c: [68.2, -104.7]`). Real line (zero `LINE_VIA` or `STOP_ALONG_M` pins needed): inbound max `1.8 m` / p90 `0.9 m` (`Ankara - İstanbul yüksek hızlı demiryolu` west via Marşandiz/Etimesgut, ending at `39.92654, 32.71543`); outbound max `2.9 m` / p90 `1.5 m` (`Ankara - Sivas yüksek hızlı demiryolu` east via Sıhhiye/Mamak/Kayaş, ending at `39.91364, 32.96711`). Refs: `streets` 1,995 ways / 1,782 junctions / 181 signals / 306 crossings / 3 tram / 254 stops; `visual` 41 Commons (`panoramax: 0`); 28-photo palette (`#727476`–`#f3f4f0` stone/travertine); 3 Commons viewpoints. Corridor: 6,920 buildings, 319 tiles, 1,082 roads, 26 water, 202 green. Kit: 150 ring A, 6,245 ring B, 380 ring C, 99 ring D, 6,920 corridor buildings, 3,008 roads, 25 canopies, `rings.D.cover` 200×200 land cover, terrain `-44..+535 m`. v2 pack: `2,054,753 B` raw (`2,007 KB`, `2,139,551 B` headroom under 4 MB) / `950,053 B` gzip (`928 KB` / `0.91 MiB`, `622,811 B` headroom under `1.50 MiB`): `scene.glb` `875,320 B` raw / `493,084 B` gzip (`478,026 B` brotli), `kit.json` `1,145,151 B` raw / `429,487 B` gzip, `terrain.bin` `29,282 B`, `track.bin` `5,000 B`. Muted WebGPU jump probe: ready `1,722 ms` (`fetchMs` `17`, `parseMs` `6.7`, `buildMs` `668`, `worstStepMs` `31.9`), `45.07 fps`, `phaseP95Ms` `33.4 ms` (`deltaAvgMs` `22.14` / `deltaP95Ms` `37.6` / `deltaMaxMs` `41.8`), draw calls avg `175.2` / max `186`, `0` console/page errors, `6/6` unique shots. Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/ankara-yht/review.webp).

- Open visual caveats: procedural `Ankara Tren Garı (ATG)` (`way/1079040723`) spans tracks `4B–6C` without open rail-level underpass portals (Tier 1 hero candidate), procedural timber-plank platform deck stands in for concrete/granite pavers, sparse flat brownish-beige trackside paving apron beside the wide western yard (same as Plovdiv/Edirne/İzmit), and `panoramax: 0` (3 Commons viewpoints only).

#### Yozgat YHT (station 19)

Station 19 in route order (`yozgat`, Türkiye, regional, region `anatolia`, through station, `stopS = 2,937.01 km` — rural central Anatolian plateau stop on the Ankara–Sivas YHT high-speed corridor). Extract: `turkey.osm.pbf` (hardlinked from shared cache, zero download). The rounded route-table point (`39.72, 34.80`) sits `5.46 km` SW of real `Yozgat YHT Garı` (`node/10820058344`, `Q43401044`, `39.758201, 34.840114`), beyond the `4.5 km` auto-resolve radius; adding `yozgat` to `tools/station-refs/overrides.json` and honoring `overrides.json` in `extract.mjs`'s `cutStation()` centers the 14.5 km cut box on the real station. Origin snapped cleanly onto `way/903781712` (`usage=main`, `highspeed=yes`, `leftM: -37.1`, `through: true`, axis `72.2°` along straight 400 m platforms `way/903778902` / `way/903778903`); `Yozgat YHT Garı` (`way/934295389`) sits beside the left platform (`c: [-1.3, 38]`). Real line (zero `LINE_VIA` or `STOP_ALONG_M` pins needed): inbound max `1.8 m` / p90 `0.4 m` (WSW toward Ankara YHT, ending at `39.70868, 34.71338`); outbound max `1.7 m` / p90 `0.4 m` (ENE toward Sivas, ending at `39.78658, 34.97592`). Refs: 4 ground Commons photos kept after removing 3 high-altitude Aeroflot aircraft shots that tinted the initial palette sky-blue (`#8ca4d5 22%`), giving warm Anatolian stone/terracotta (`#a98572`, `#8c6c5b`, `#aca99b`, `#cacab8`, `#7c8982`, `#f2f7ef`); `panoramax: 0`, 0 viewpoints. Kit: 63 ring A, 270 ring B, 51 ring C, 3 ring D, 1 corridor building, 123 roads, 0 canopies, `rings.D.cover` 200×200; v2 pack (with Road Stage B2) `159,424 B` raw (`156 KB`, `4,034,880 B` headroom under 4 MB) / `96,723 B` gzip L9 (`95 KB`, `1,476,141 B` headroom under 1.50 MiB). Muted WebGPU jump probe: ready `3,089 ms` (`fetchMs` `16` kit / `58` all, `parseMs` `1.8`, `buildMs` `77`, `worstStepMs` `35.4 ms`), `44.75 fps`, `frameDeltaMs` `avg 22.22` / `p95 33.4` / `max 33.4 ms`, `drawCalls` `avg 178.83` / `p95 182` / `max 182`, `0` errors, 6/6 unique shots. Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/yozgat/review.webp).

Gotchas (proven on the Yozgat run):
- Rural stations whose rounded route-table coordinate sits `> 4.5 km` from the real OSM station need `tools/station-refs/overrides.json` *and* `cutStation()` in `extract.mjs` centering on the override so the full 10 km corridor is cut.
- Commons geosearch near rural Anatolian towns can return high-altitude aircraft-window photos (`20250928 View from aircraft in Turkey`), poisoning `palette.mjs` with `#8ca4d5` sky blue on 100% untagged villages; filter them out before running `palette`.
- Rural HSR stations have sparse street/crosswalk/siding counts (`yozgat`: 24 zebra tris, 7,292 street tris, 2 non-game-ballast rail runs); lowered those urban-density test floors in `stationRings.test.ts` and `trackConnections.test.ts`.
- Open visual caveats: procedural gabled `Yozgat YHT Garı` headhouse (Tier 2 candidate), wide flat beige trackside paving apron along the rural double-track throats, patchy high-elevation December snow textures in aerial views, small blue reservoir water triangle clip mid-right in `high overview`, and `panoramax: 0`.

#### Sivas (station 20)

Station 20 in route order (`sivas`, Türkiye, regional, region `anatolia`, through station, `stopS = 3,157.143 km` — eastern terminus of the Ankara–Sivas YHT high-speed corridor and western gateway to the `Ankara-Kars demiryolu` line toward Erzincan). Extract: `turkey.osm.pbf` (hardlinked from shared cache, zero download). Origin snapped cleanly onto `way/903798993` (`usage=main`, `leftM: -5.5`, `through: true`, axis `60.4°` along `[-290, +60]` m stop track); `Sivas Garı` (`way/591393884`) sits on the left (`c: [-5.4, 61.7]`). Real line (`LINE_VIA` pins `sivas: { inbound: [39.7241, 36.8714], maxTurnDeg: 15 }` in `tools/station-refs/lib/track.mjs`): inbound max `11.9 m` (at `384 m`) / p90 `1.3 m` (`>=1 km`: max `2.09 m` / p90 `1.05 m`, via `Yapı YHT Kavşağı` → `Ankara - Sivas yüksek hızlı demiryolu`, ending at `39.72414, 36.87170`); outbound max `11.5 m` (at `168 m`) / p90 `1.4 m` (`>=1 km`: max `2.47 m` / p90 `1.11 m`, via `Ankara-Kars demiryolu` south toward Bostankaya / Erzincan, ending at `39.64203, 37.00683`). Refs: `streets` 1,737 ways / 2,553 junctions / 18 signals / 88 crossings / 0 tram / 206 stops; `visual` 27 Commons (`panoramax: 0`); 21-photo palette (`#7b7475`–`#fbfbfc`, `#845e4c`, `#ad8767`); `viewpoints: 0`. Corridor: 1,570 buildings, 135 tiles, 370 roads, 4 water, 117 green. Kit: 169 ring A, 10,310 ring B, 167 ring C, 47 ring D, 1,570 corridor buildings, 2,076 roads, 0 canopies, `rings.D.cover` 200×200 land cover, terrain `-20..+451 m`. v2 pack (incl. Stage B2 `roads.png` SDF): `1,391,076 B` raw (`1,358 KB`, `2,803,228 B` headroom under 4 MB) / `661,236 B` gzip (`646 KB` / `0.63 MiB`, `911,628 B` headroom under `1.50 MiB`): `scene.glb` `397,436 B` raw / `245,795 B` gzip (`238,498 B` brotli), `roads.png` `42,564 B` raw / `41,883 B` gzip, `kit.json` `916,794 B` raw / `346,433 B` gzip, `terrain.bin` `29,282 B`, `track.bin` `5,000 B`. Muted WebGPU jump probe: ready `6,236 ms` (`wallReadyMs` `6,458 ms`, `fetchMs` `9` kit / `88` all, `parseMs` `15.8`, `buildMs` `552`, `worstStepMs` `29.2`), `45.08 fps`, `phaseP95Ms` `33.4 ms` (`deltaAvgMs` `22.13` / `deltaP95Ms` `33.4` / `deltaMaxMs` `33.4`), draw calls avg `182.88` / max `186`, `0` console/page errors, `6/6` unique shots. Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/sivas/review.webp).

- Open visual caveats: procedural untagged `Sivas Garı` (`way/591393884`, 12 m default gabled box — Tier 2 hero candidate), flat 40 m olive/beige ground-cover grid patches beside the station square and east throat yard (same as Plovdiv/Edirne/İzmit/Ankara), and `viewpoints: 0` (`panoramax: 0`, no Commons camera headings).

#### Erzurum (station 22)

Station 22 in route order (`erzurum`, Türkiye, regional, region `anatolia`, through station, `stopS = 3,585.45 km` — high-elevation **1,859 m** eastern Anatolian mountain city on the `Ankara-Kars demiryolu` line between Erzincan and Kars, backed by Palandöken peaks rising `+1,285 m` above the stop). Extract: `turkey.osm.pbf` (hardlinked from shared cache, zero download; 637 m from route table so no `overrides.json` needed). Origin snapped cleanly onto `way/1566089235` (`usage=main`, `leftM: -3.1`, `through: true`, axis `48.5°` along `[-290, +60]` m stop track); `Erzurum Garı` (`way/172474689`, 1,131 m²) sits beside the right platform (`c: [-5.5, -32.1]`). Real line (`erzurum: { maxTurnDeg: 17 }` in `tools/station-refs/lib/track.mjs` for single coarse Bing-traced vertex turns of `15.37°` on `way/194074824` at `6.86 km` and `16.0–16.5°` on `way/194074827` at `8.9 km`): inbound max `3.7 m` / p90 `0.7 m` (west toward Erzincan, ending at `39.94612, 41.11950`); outbound max `4.8 m` / p90 `2.0 m` (ENE toward Kars, ending at `39.94713, 41.38590`). Refs: `streets` 1,650 ways / 2,421 junctions / 14 signals / 25 crossings / 0 tram / 18 stops; `visual` 35 Commons (`panoramax: 0`); 29-photo basalt/stone palette (`#767067`–`#f2f1ef`, `#d9b077`); 3 Commons viewpoints (incl. `TCDD_ERZURUM_GAR_BİNASI_ARKA_YÜZ.jpg`). Corridor: 273 buildings, 66 tiles, 275 roads, 1 water, 52 green. Kit: 112 ring A, 3,544 ring B, 75 ring C, 6 ring D, 273 corridor buildings, 1,922 roads, 0 canopies, `rings.D.cover` 200×200 land cover, terrain `-105..+1,285 m`. v2 pack (incl. Stage B2 `roads.png` SDF): `674,788 B` raw (`659 KB`, `3,519,516 B` headroom under 4 MiB) / `380,519 B` gzip (`372 KB` / `0.36 MiB`, `1,192,345 B` headroom under `1.50 MiB`): `scene.glb` `325,580 B` raw / `221,587 B` gzip (`217,122 B` brotli), `roads.png` `32,900 B` raw / `31,618 B` gzip, `kit.json` `282,026 B` raw / `100,284 B` gzip, `terrain.bin` `29,282 B`, `track.bin` `5,000 B`. Muted WebGPU jump probe: ready `5,262 ms` (`wallReadyMs` `5,485 ms`, `fetchMs` `9` kit / `32` all, `parseMs` `12.1`, `buildMs` `438`, `worstStepMs` `30.1`), `44.90 fps`, `deltaAvgMs` `22.27` / `deltaP95Ms` `33.4` / `deltaMaxMs` `33.4 ms`, draw calls avg `185.28` / max `189`, `0` console/page errors, `6/6` unique shots. Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/erzurum/review.webp).

- Open visual caveats: sharp December snow-vs-green contrast where kit procedural garden/lawn patches stay summer olive-green and trackside aprons stay flat beige against the snowy `1,859 m` plain, procedural untagged `Erzurum Garı` headhouse (`way/172474689`, 12 m default gabled box — Tier 2 hero candidate) with timber platform deck, and `panoramax: 0` (3 Commons viewpoints).

#### Akhalkalaki (station 24)

Station 24 in route order (`akhalkalaki`, Georgia, `halt`, region `caucasus`, `stopS = 3,894.3 km` — 1,705 m high-elevation **1435 mm ↔ 1520 mm gauge-change border station** on the Kars–Tbilisi–Baku railway). Extracts: `georgia.osm.pbf` (99 MB, downloaded and hardlinked back to `/Users/ruyyi/.cache/chill-window-extracts/georgia.osm.pbf` for reuse by `#25 tbilisi-central`) and `turkey.osm.pbf` (hardlinked from shared cache). The rounded route-table point `(41.41, 43.49)` previously auto-resolved to the town bus station `way/1408903516` (`41.413403, 43.483962`), `9.89 km` north of real `Akhalkalaki International Railway Station` (`node/3242484462`, `Q86664865`, `way/844180510`, `41.322844, 43.513352`); added to `tools/station-refs/overrides.json` and snapped cleanly onto `way/844180504` (`usage=main`, `leftM: 5.3`, `through: true`, axis `121.2°`). Real line (`akhalkalaki: { maxTurnDeg: 15 }` in `tools/station-refs/lib/track.mjs`): inbound `1435 mm` max `7.9 m` / p90 `1.2 m` (SW from Kars/Kartsakhi, ending at `41.2785, 43.3921`); outbound `1520 mm` max `3.4 m` / p90 `0.9 m` (E/SE toward Tbilisi, ending at `41.2738, 43.6220`). Refs: `streets` 43 ways / 40 junctions / 0 signals / 0 crossings / 0 tram / 0 stops; `visual` 3 Commons (`panoramax: 0`); 3-photo palette (`#e0e0dc`–`#7f7e6d`, `#b2a363`); `viewpoints: 0`. Corridor: 333 buildings, 29 tiles, 62 roads, 9 water, 19 green. Kit: 20 ring A, 39 ring B, 9 ring C, 5 ring D, 333 corridor buildings, 113 roads, 0 canopies, terrain `-183..+510 m`. v2 pack (incl. Stage B2 `roads.png` SDF): `177,746 B` raw (`174 KB`, `3,922 KB` headroom under 4 MiB) / `97,372 B` gzip (`95 KB`, `1,441 KB` headroom under `1.50 MiB`). Muted WebGPU jump probe: ready `17,361 ms` (`wait` `4,052 ms`, `fetchMs` `9`, `parseMs` `10.4`, `buildMs` `247`, `worstStepMs` `29.9`), `45.3 fps`, `frameDeltaMs` `avg 22.22` / `p95 33.4` / `max 33.4 ms`, `drawCalls` `avg 173.2` / `p95 177` / `max 177`, `0` console/page errors. Evidence: [`review.webp`](../../../docs/landscape/stations/evidence/akhalkalaki/review.webp).

- Open visual caveats: procedural untagged `Akhalkalaki International Railway Station` hall (`way/844180510`, 3,527 m², 12 m gabled box — strong Tier 2/landmark candidate for J. MAYER H.'s cantilevered design), green/beige rectangular ground-cover patches against the snowy Javakheti plateau, faint lake-polygon striping on the far right edge of `high overview`, and `viewpoints: 0` (`panoramax: 0`).

## 7b. Station Building & Platform Craft

While §7 fills the 10 km urban & landscape surroundings around a station, §7b governs the **station headhouse, train shed, platforms, canopies, wayfinding signage, clocks, platform furniture, underpasses/footbridges, and forecourt edge** — mirroring `docs/CARRIAGE_INTERIOR_PIPELINE.md` and `.agents/skills/rolling-stock-craft/SKILL.md`.

### Three-Tier Archetypes (All 190 Stations)

| Tier | Scope | Authoring Strategy | Delivery | Target Budget |
|---|---|---|---|---|
| **Tier 1 — Sculpted Hero Landmarks** | ~23–37 major hubs (`zurich-hb`, `wien-hbf`, `budapest-keleti`, `paris-gare-de-lyon`, …) | Dedicated Blender 5.3 Python module (`tools/asset-studio/blender/stations/<id>.py`) driven by `docs/landscape/stations/arch/<id>.arch.json`, OSM footprints, LoD2, and Commons/Panoramax refs. Shared canonical PBR material names only (**0 new files** in `public/models/` or `public/textures/`). | Streamed `hero-station.glb` (`files.hero`) inside Pack v2 (`public/packs/stations/<id>/<hash>/`) compressed with `KHR_mesh_quantization` (16-bit pos) + `EXT_meshopt_compression`. | `≤ 280–400 KB` raw, `≤ 110–160 KB` gzip, `≤ 10–12` draw calls |
| **Tier 2 — Regional Stations** | ~125 regional stops (`linz-hbf`, `innsbruck-hbf`, `salzburg-hbf`, `gyor`, `sofia-central`, …) | Parametric Blender 5.3 assembly via `tools/asset-studio/blender/station_tier2.py` driven by `docs/landscape/stations/arch/<id>.arch.json` (`oebb-wave-arch` / `butterfly` / `cantilever-glass` canopies, concrete-glass headhouse, underpass elevator kiosks, glass waiting booths, benches, operator-authentic signs/clocks) with zero embedded textures. | Streamed `hero-station.glb` (`files.hero`) in Pack v2 (`~27 KB` gzip net `+25 KB` after OSM dedup, `11` draw calls; `linz-hbf` Pilot #2). | `≤ 250 KB` raw, `≤ 40–80 KB` gzip, `≤ 11` draw calls |
| **Tier 3 — Halts & Shelters** | ~28 rural/alpine halts | Clean shared halt GLBs with regional platform surface (`asphalt` / `paving_stones` / `timber`) and operator enamel signage. | Existing Wave 2 shared GLBs + `StationBuilder`. | `0 KB` extra pack size |

### Five-Stage Hero Station Pipeline

1. **Architecture Spec (`docs/landscape/stations/arch/<id>.arch.json`).** Record real headhouse dimensions/bay rhythm/heights (overriding bad OSM level counts), train-shed nave layout, platform surface (`asphalt` / `concrete-pavers` / `granite` — never timber planks at European concrete/asphalt hubs!), safety strip style, operator signage/clock identity, underpass/footbridge kiosks, forecourt paving, and pinned open-licence Commons/Panoramax/Open-3D reference links. **Country- & operator-specific signage is mandatory from real photo refs:** inspect actual Wikimedia Commons / Panoramax platform-sign photos for each country/operator (`Category:Railway station signs in <Country>`) and pin the photo URL in `signageAndFurniture.signPhotoRef` — never reuse another country's sign style or invent borders/bars not present in the photo (e.g., SBB Switzerland is pure borderless cobalt `#193670` with bold left-aligned white Helvetica; ÖBB Austria, DB Germany, MÁV Hungary, BDZ Bulgaria, SNCF France, JR Japan, China HSR, and Amtrak each have distinct layouts, typography, borders, and bilingual rules).
2. **Blender 5.3 Foundry (`tools/asset-studio/blender/station_common.py` + `stations/<id>.py`).** Author in canonical track-local coordinates (`+X = flatLeft`, `+Y = up`, `+Z = forward`, origin at `stopS` on Track 1 railhead `y = 0`). Keep `PLATFORM_TOP_Y = 0.96 m` flush with carriage doors, preserve 100% clear Track 1/2 kinematic envelopes (`±1.68 m`, `y ∈ [0, 6.2 m]`), plunge headhouse plinths `≤ -1.0 m`, place warm window glazing *in front* of backing walls, export named `socket_*` Empties (`socket_sign_*`, `socket_clock_*`, `socket_canopy_light_0..1` ≤ 2, `socket_traveler_0..3`, `socket_ground_footprint_0..3`), and build with `node tools/asset-studio/build-station-hero.mjs --only <id>`.
3. **Static CI Gate (`npm run check:station-heroes`, wired into `check:budgets`).** Pure-Node verification of meshopt/quantization, 0 embedded images, required sockets & 2-light cap, exact decoded-triangle Track 1/2 clearance, platform furniture contact (`[-20 mm, +5 mm]` around `0.96 m`), headhouse plinth plunge (`≤ -1.0 m`), and size/draw-call caps.
4. **Pack v2 & Runtime Handoff.** `tools/station-packs/bake.mjs` packs `public/stations/<id>.hero.glb` as `files.hero` and instructs `bakeGlb.mjs` to omit `kit.station` and overlapping `kit.canopies` from `scene.glb`. At runtime `StationSurroundings` streams `hero-station.glb` via `StationPackLoader.kitHero(id)`, binds pre-warmed shared PBR materials + live clock/sign `CanvasTexture`s + 2-`PointLight` / 4-traveler pools via `StationManager.bindHeroStationGlb()`, and `StationBuilder` skips redundant procedural house/shed/platforms/canopies/buffers when `hasHeroStation(id)` is true. If a dense mega-hub pack exceeds `1.50 MB` gzip, never degrade hero geometry — split `corridor` (`e`/`ef`) into a separate lazy file in `manifest.json`.
5. **Muted 8-Shot Visual Acceptance (`node scripts/probe-station-hero.mjs --station <id>`).** Capture day/dusk/night contact sheet (`window-platform`, `platform-eye`, `facade-3q`, `shed-aerial`, `approach-throat`, `west-concourse`) strictly muted (`?mute=1` + `--mute-audio`, never clicking entry), inspect every shot, and verify `probe:zurich`, `probe-station-packs.mjs`, `score:landscape`, and `verify:release`.

### Reusable Tier 2 Parametric Recipe (`station_tier2.py`, Proven on `linz-hbf` Pilot #2)

To author any of the remaining ~125 regional through-stations without bespoke geometry code:
1. Write `docs/landscape/stations/arch/<id>.arch.json` recording `headhouse` (footprint, heights, optional `notchedSouthWingLocalM`, `forecourtCanopy`, `forecourtApron`, palette), `platforms[]` (OSM-aligned `leftMin..leftMax`, `alongMin..alongMax`, `canopyAlongMin..Max`, `canopyType`: `'oebb-wave-arch' | 'butterfly' | 'cantilever-glass'`), `circulation` (`elevatorKiosks`, `secondaryStairKiosks`, `waitingBooths`), `excludeBoxes[]` (per-wing boxes that replace OSM canopies/elevators without touching neighboring towers), and `signageAndFurniture` (with pinned Commons/Panoramax `signPhotoRef`).
2. Add a ~20-line driver `tools/asset-studio/blender/stations/<id_snake>.py` calling `build_tier2_station_from_arch(arch_path, out_path)` (optional `extra_builder` hook for station-specific quirks).
3. Run `node tools/asset-studio/build-station-hero.mjs --only <id>`, `npm run check:station-heroes`, `npm run packs:bake`, and `node scripts/probe-station-hero.mjs --station <id>` (muted, GPU-locked). `hasHeroStation(id)` discovers `files.hero` automatically from `public/packs/index.json` with zero changes to `stationKits.ts`.

## 8. Station packs and streaming

Goal: every station's scenery comes as one content-hashed pack, fetched ahead of the train, so 190 stations cost no
more initial JS and no more boot time than five. v1 (v2.4.118) does this for the kit, terrain and real-track data
that exist today. Code: [`tools/station-packs/bake.mjs`](../../../tools/station-packs/bake.mjs) (bake),
[`src/world/stations/StationPackLoader.ts`](../../../src/world/stations/StationPackLoader.ts) (client),
[`scripts/ci/check-packs.mjs`](../../../scripts/ci/check-packs.mjs) (gate),
[`scripts/probe-station-packs.mjs`](../../../scripts/probe-station-packs.mjs) (muted real-browser probe).

**Layout.** `npm run packs:bake` (also `predev` and `prebuild`) reads `public/stations/` and the real-track table and
writes `public/packs/` (gitignored, deterministic, about 150 ms):

```
public/packs/index.json                      v, shared[], packs[]: id, name, lon, lat, routeKm, path, hash, bytes, files
public/packs/stations/<id>/<hash>/
    manifest.json                            the pack's own entry (files, sizes, hashes, shared deps)
    kit.json                                 the compiled kit, byte-identical to public/stations/<id>.json
    terrain.bin                              real terrain grid: Int16 LE decimetres, n x n (n and cellM in the index)
    track.bin                                real-track curvature, Int16 LE 1e-6/m per 8 m: inbound then outbound
```

`<hash>` is the first 12 hex of SHA-256 over the file entries, and each file entry carries its own hash, so a changed
kit gets a new folder and old clients never read a mix. `shared/` is empty in v1: no data is shared by several
stations yet (textures and GLBs stay in `/textures` and `/models`).

**Cache headers** (`public/_headers`). `/packs/*` is `public, max-age=31536000, immutable`; `/packs/index.json`
detaches that value (`! Cache-Control`) and sets `no-cache`. Cloudflare joins the values of every matching rule
unless a rule detaches them. A missing pack file still falls through to `worker/index.js` (404 `no-store`). Checked
with `wrangler dev` and by `check:release`.

**Rings** (route distance from the train to the stop, `StationPackLoader.update`, re-checked every 250 m):

| Ring | Distance | What happens |
|---|---|---|
| prefetch | stop 60 km ahead or nearer (`PACK_PREFETCH_AHEAD_M`) | kit bytes download in the background and are held as text |
| ready | 30 km (`STATION_KIT_LOAD_M`) | `StationSurroundings` parses and builds the kit in per-frame slices, compiles it off-scene, fades it in |
| evict | stop more than 32 km behind (`PACK_KEEP_BEHIND_M` = `STATION_KIT_RELEASE_M`) | GPU kit freed, held bytes dropped |

A jump or a cold start inside the ready ring fetches on demand (`kitText`), and a second caller shares the first
request. Every pack file goes through Cache Storage (`chill-window-packs-v1`): a hit never touches the network, so a
second visit downloads only `index.json`. `init()` deletes cached files that are no longer in the index. The loader is
its own 1.5 KB gzip chunk, loaded with the boot terrain; initial JS did not grow.

**Formats, measured (v2.4.118).** Kit JSON stays JSON: its numbers are already integer metres, and a delta + zigzag
varint binary of every integer array gave only 4 % less gzip and 3 % more brotli on Zürich and Linz, so it is not
worth a second decoder. Terrain moved from base64 JSON (39.2 KB) to raw Int16 (29.3 KB), with no base64 decode.
The track is 5.0 KB per station (3.0–3.9 KB gzip).

| Station | kit raw | kit gzip | kit brotli | terrain before → after | track | pack raw |
|---|---|---|---|---|---|---|
| zurich-hb | 2,480,770 | 915,382 | 718,434 | 39,240 → 29,282 | 5,000 | 2,515,052 |
| sargans | 1,081,914 | 398,093 | 297,757 | 39,238 → 29,282 | 5,000 | 1,116,196 |
| innsbruck-hbf | 1,764,275 | 662,684 | 548,333 | 39,244 → 29,282 | 5,000 | 1,798,557 |
| salzburg-hbf | 1,661,731 | 638,676 | 524,072 | 39,243 → 29,282 | 5,000 | 1,696,013 |
| linz-hbf | 1,791,536 | 675,380 | 565,874 | 39,239 → 29,282 | 5,000 | 1,825,818 |

Bytes; brotli at quality 9. Main-thread `JSON.parse` of a kit took 3.6–5.5 ms in Chrome (`parseMs` in the kit
diagnostics), so v1 decodes on the main thread: a Web Worker would hand the object back by structured clone, which
costs about the same on the main thread.

**Measured (v2.4.118, muted headless Chrome, WebGPU, `scripts/probe-station-packs.mjs`,
[timeline](../../../docs/perf/evidence/2.4.118/station-packs/timeline.webp)).** Each kit was downloaded once and
built from the held copy; no ride made a second request.

| Run | Pack request | Download | Frames |
|---|---|---|---|
| Cold start, Zürich HB | at boot: index 888 B + 5 terrain.bin + kit 916 KB gzip | kit 76 ms | loading curtain 10.5 s; 45 fps |
| Reload, Zürich HB | index.json only; kit and terrain from Cache Storage | 0 B | curtain 9.9 s |
| Cold start, Linz Hbf | at boot: kit 676 KB gzip | 51 ms | curtain 8.5 s |
| Jump Zürich → Linz platform | kit 676 KB gzip on demand; Zürich bytes dropped | 53 ms | ready 12 s after the jump; 45 fps |
| Ride Zürich → Sargans (39 min, continuous) | Sargans 59,993 m ahead; Zürich evicted 32.2 km past it | 50 ms | 45.00 fps; 1 frame of 66.7 ms at 16.9 km, away from any pack event |
| Ride into Innsbruck, Salzburg, Linz (16 min each, from 34 km) | 34,000 m ahead | 86–91 ms | 45.00 / 45.00 / 44.99 fps; worst frame 33.5 ms; none on arrival |

**Budgets** (`check:packs`, part of `check:budgets`): each pack at most 4 MB raw and 1.5 MB gzip; `index.json` at most
32 KB gzip (888 B for seven packs, about 25 KB at 190); every kit in `public/stations` has exactly one current pack;
every file matches its size and hash; each manifest matches its index entry. Initial JS stays under 550 KB gzip.

**Add a station.** Build the kit as before (section 2, `npm run refs:stations -- kit --only <id>`), add the id to
`STATION_KIT_IDS` (or `STATION_KIT_PREVIEW_IDS`), and run `npm run packs:bake`. The pack, the index entry and the
hash come from the bake; there is nothing to edit by hand. Then `npm run check:packs` and
`node scripts/probe-station-packs.mjs ride-<id>` (muted; needs `npm run build`).

**Gotchas.**

- The probe's frame deltas read 16.7 / 33.4 ms in turn: that is the 45 fps cap on a 60 Hz rAF, not a hitch. Count only
  gaps above 33.4 ms.
- `KHR_mesh_quantization` scales `positionLocal` and shifts it by the node translation, which breaks TSL facade/road shaders (`u`, `yb`, `camLocal`, `roadNoise`) unless the shader reconstructs kit-local metres via `uMeshScale` / `uMeshOffset` (`UniformNode.onObjectUpdate`, v2 packs). Keep uniform XYZ scale on 3D facade meshes so normals stay exact; flat upward-facing streets (`normal = (0, 1, 0)`) use an independent Y scale (~1 mm precision) so the 0.02 m ground-to-road lift never Z-fights.
- Pre-extruding all 24k Ring B + corridor buildings (`b`, `e`, `bf`, `ef`) of Zürich HB into meshopt glTF produces ~11.2 MB raw / 5.1 MB gzip (exceeding the 4 MB / 1.5 MB pack cap), whereas baking Ring A + C + D + near/outer streets (`water`, `trackside`, `ground`, `roads`, `tram`) + `EXT_mesh_gpu_instancing` street props (`lamps`, `cars`, `bollards`, `signals`) into `scene.glb` (1.22 MB raw / 718 KB gzip) and keeping only compact 2D footprints for live-frame Ring B/Bfar and 3D rails trims main-thread build work by ~50–60% while keeping every pack under 4 MB raw / 1.5 MB gzip and preserving exact live-spline alignment on 3D rails and 2–10 km corridor terrain.
- `bake.mjs` caches baked GLBs under `.cache/station-packs/` keyed by input SHA-256 + `bakeGlb.mjs` hash: cold bake of 7 stations takes ~24 s; incremental `predev`/`prebuild` takes ~370 ms.

**Pack v2 (v2.4.119–v2.4.124, Step 1 of #338).**

- **Streamed `track.bin` & `terrain.bin`** (PR #339, v2.4.119): dropped `dist/assets/realTrackLines-*.js` (44.3 KB / 13.6 KB gzip) completely (`check:packs` guards 0 `realTrackLines` chunks); boot calls `ensureWindow(bootS)` so only nearby stations fetch `track.bin` (5 KB) and `terrain.bin` (29 KB) instead of every station in the network; both stream at prefetch and evict past 32 km behind.
- **Multi-kit `StationSurroundings` + ETA prefetch** (PR #340, v2.4.120): `StationSurroundingsSystem` holds multiple simultaneous kits in a `Map` with one shared nearest-first build budget and per-object TSL `uReveal` + country road-marking colours (`UniformNode.onObjectUpdate`, zero extra materials or shader compiles); `StationPackLoader.update(trainS, speedMs)` extends prefetch ahead to `max(60 km, speedMs * 1200 s)` capped at 250 km.
- **Baked `scene.glb` (`EXT_meshopt_compression` + `EXT_mesh_gpu_instancing`)** (`tools/station-packs/bakeGlb.mjs`, [evidence](../../../docs/perf/evidence/step1-meshopt-packs/zurich-linz-grid.webp)): each pack ships `scene.glb` + trimmed `kit.json` + `terrain.bin` + `track.bin` + `manifest.json` (`PACK_FORMAT_VERSION = 2`). Measured on muted WebGPU headless Chrome: Zürich HB cold curtain 12.4–13.9 s, reload 4/4 Cache Storage hits in 4 ms (`index.json` 1,037 B only), Linz jump ready in 7 s (vs 16 s before) with 0 hitches, 45.0 fps, `parseMs` 9.2 ms, `buildMs` 1,076 ms, max 182 draw calls (Zürich 206); `zurich-hb` 3.12 MB raw / 1.42 MB gzip, `sargans` 1.46 MB / 665 KB, `innsbruck-hbf` 2.31 MB / 1.08 MB, `salzburg-hbf` 2.09 MB / 997 KB, `linz-hbf` 2.22 MB / 1.02 MB.

**Next steps (remaining for Step 2+).**

1. Put shared parts in `shared/` once they exist (region facade atlases, shared prop meshes), as KTX2 for textures.
2. Write each pack's render-pipeline list (section 2, offline bake) so the scene-pass warmup can start at prefetch time.
3. Optional: bake Ring B/Bfar into separate per-chunk streamed meshopt sub-packs (or binary extruded descriptors) once R2 pack hosting is live, if further reducing the remaining ~1.0–1.7 s Ring B build time is needed.
