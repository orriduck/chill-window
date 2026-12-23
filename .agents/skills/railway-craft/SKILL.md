---
name: railway-craft
description: Author, debug, and verify Chill Window railway geometry and trackside engineering — realTrack OSM tracing, overrides.json, LINE_VIA & maxTurnDeg, ALLOW_TUNNEL_SNAP, terminus/through-reverse/forward-Schleife routing, ballast clearance, trackside signals/signs/sleepers/catenary/level-crossings/bridges, and future physical Border Neutral Section coasting. Load before editing tools/station-refs/lib/track.mjs, derive.mjs, overrides.json, src/world/realTrack.ts, src/world/terminus.ts, src/world/trackside/*, or src/stations/StationMotion.ts.
---

# Railway Craft (Real Track, Routing, Trackside & Kinematics)

> The order of work, the proof and the checks are in [`area-design`](../area-design/SKILL.md). This skill only says how this part is built.

This skill governs the **railway itself** — how the 1:1 continuous line follows real OSM tracks near stations, how termini and junctions reverse or loop, how rails/ballast/sleepers/catenary/signals/bridges/crossings are constructed, and how train kinematics respond to physical railway infrastructure.

> **Scope boundary:** For yard-ladder turnout solvers and `kitTrackGraph.ts` OSM rail stitching math, also load [`station-track`](../station-track/SKILL.md). For station buildings/platforms use [`station-craft`](../station-craft/SKILL.md); for 0–10 km urban rings use [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md); for forests/horizons use [`en-route-scenery`](../en-route-scenery/SKILL.md).

---

## 1. Real-Track Tracing & Frame Resolution (`0–10 km`)

Near every kit station, the continuous spline follows the real OSM main-line track (`tools/station-refs/lib/track.mjs`, `derive.mjs`, `src/world/realTrack.ts`) instead of moving real buildings to fit a procedural curve.

### Core Constants (`tools/station-refs/lib/track.mjs` & `derive.mjs`)

- `REAL_ZONE_M = 9_600` (real OSM curvature), `REAL_BLEND_END_M = 10_000` (short `400 m` curvature blend back to the global route — never a long linear blend), `REAL_STEP_M = 8` m (`track.bin` Int16 LE `1e-6/m`, `5.0 KB` per station).
- Pure-pursuit tracer: `LOOKAHEAD_M = 80`, `PURSUIT_STEP_M = 4`, `START_RAMP_M = 130`, `MAX_KAPPA_RATE = 7.5e-5 /m²`, `REAL_MAX_CURVATURE = 1 / 190` (tighter than the open-line `480 m` limit to follow real station throats).
- `snapToTrack` (`derive.mjs`): prefers a `usage=main` through track within `PLATFORM_TRACK_LEFT_M = 12 m` of the nearest through track; keeps `service=siding` (many platform tracks carry it, e.g. `basel-sbb`, `tbilisi-central`) and `tunnel=building_passage` (`belgrade-centar`, `budapest-keleti`); skips only `yard`, `spur`, `crossover`, and ordinary tunnels.
- `rawTrack` (`track.mjs`): queries both `railway=rail` and `railway=construction` (`construction=rail|railway`, cost penalty `f = 3.5`, excluding tram/subway) so modernized corridors (`sofia-central`) remain continuous.

### Per-Station Overrides (Use Only When Real Geography Demands It)

| Mechanism | File | When to Use |
| --- | --- | --- |
| **`overrides.json`** | `tools/station-refs/overrides.json` (honored by `extract.mjs` `cutStation()`) | Rounded route-table lat/lon sits `> 4.5 km` from the real passenger station (`yozgat` `5.45 km`, `akhalkalaki` `9.89 km`) or points to a cargo-only quay (`aktau-port` -> `Mangistau` `+13.09 km`). |
| **`ALLOW_TUNNEL_SNAP`** | `tools/station-refs/lib/derive.mjs` | Deep bored-tunnel passenger line sits below a dead-end historic surface terminal (`istanbul-marmaray` beneath Sirkeci Garı). |
| **`STOP_ALONG_M`** | `tools/station-refs/lib/derive.mjs` | Station OSM node sits near a throat curve inside the `330 m` straight platform; slide along the straight track while keeping `[-277, +33]` m on real platforms (values and reasons: [`NOTES.md`](../../../docs/landscape/stations/NOTES.md)). |
| **`LINE_VIA` & `maxTurnDeg`** | `tools/station-refs/lib/track.mjs` | Branching throats where bearing alone picks the wrong line (`innsbruck-hbf`, `gyor`, `nis`, `budapest-keleti`, `szeged`, `sivas`, `baku-central`) or coarse OSM digitization kinks exceed the default `12°` turn cap (`ganja: 14`, `nis`/`sivas`/`kars`/`akhalkalaki: 15`, `istanbul-marmaray: 16`, `erzincan`/`erzurum: 17`). **Always print endpoint lat/lon** — never trust low `max`/`p90` alone! |

---

## 2. Reversal Modes & Junction Geometry

| Mode | Flag (`GlobalRailNetwork.ts` / `derive.mjs`) | Behavior & Invariants |
| --- | --- | --- |
| **Dead-End Terminus** | `reversal: 'terminus'` + `TERMINUS_IDS` (`zurich-hb`, `budapest-keleti`, `szeged`, `baku-central`) | `orientTerminusAxis` flips axis toward buffers (`TERMINUS_BUFFER_AHEAD_M = 32 m`), keeps `490 m` stub (`TERMINUS_STUB_M`), train arrives, reverses on same platform track, and leaves on real outbound line. `makePlacer.track()` guards straight-frame fallback strictly to `Math.hypot(x, z) < TERMINUS_STRAIGHT_M (2000 m)` for loop-in termini. Level crossings suppressed inside the 3 km fold (`toIsReversal`). Track even/odd reversal parity across the loop! |
| **Through-Reverse** | `reversal: 'through-reverse'` (tested via `setStationReversalOverrideForTest`) | Separates dead-end buffer truncation (`terminusEndAlong === Infinity`, no buffers, untruncated platforms) from spline-fold pathing (`reversalFoldAlong`); continues Track 1 & 2 to `throughContinuationEndZ` matching `ex.ballast`/`ex.rails`. |
| **Forward Schleife / Through** | `reversal: null` (default, incl. `sargans` `890 -> 881 -> 880`) | Prefer real forward junctions when OSM has an actual connecting chord (`sargans` Buchs branch joins at east throat `+306 m`, `R >= 385 m`). |

---

## 3. Ballast Clearance, Trackbed & Trackside Infrastructure

| Element | Code Location | Key Constants & Visual Rules |
| --- | --- | --- |
| **Yard Ladder & Kit Rails** | `src/stations/yardTrackGraph.ts`, `yardTrackGeometry.ts`, `src/world/stations/kitTrackGraph.ts` | See [`track-tool`](../track-tool/SKILL.md) for the shapes and [`station-track`](../station-track/SKILL.md) for the graph. Main ballast envelope `MAIN_BALLAST_LEFT = [-DOUBLE_TRACK_SPACING_M - 4.8, 4.5]`; road overpasses set `KIT_ROAD_FLAG_NO_BALLAST_CUT = 32` (`RAIL_CLEARANCE_M = 6.5 m`) so bridges do not cut ballast or get cut by it. Kit 3D rails `< 150 m` (`RAIL_3D_MAX_M`) (`metalness = 0.3`), 3D sleepers `< 25 m`. |
| **Ballast & Sleepers** | `src/world/trackBedPattern.ts`, `src/world/trackside/sleepers.ts`, `src/world/lineTracks.ts` | Ballast from the licensed scan at real stone size, grey granite with rust beside the rails (`ballastSurface`, rules in [`track-tool`](../track-tool/SKILL.md)); flat cess strip `+5 cm` above corridor ground for a clean toe line. `SLEEPER_PITCH_M = 0.6`, `SLEEPER_WIDTH_M = 0.26`, `SLEEPER_HALF_LENGTH_M = 1.3`, `MAX_SLEEPERS = 4_800`; 3D sleepers fade `60–90 m` into `fwidth`-filtered bed pattern. Offset the parallel track horizontally before banking either bed about its own centre. Keep both beds above the bridge deck and preserve sleeper phase through a reversal. North America (`us`) uses timber (`#4e3b2e`), all others concrete (`#aeaeaa`). |
| **Signals & Signs** | `src/world/trackside/TracksideSignals.ts`, `signalStyles.ts`, `TracksideSigns.ts` | `BLOCK_SIGNAL_SPACING_M = 1500`, `SIGNAL_PHASE_M = 30` (midway between `30 m` catenary portals), `MAST_LAT_M = 3.1`, home `-630 m`, distant `-1830 m`, starter `+330 m`, station block clear `2400 m`. Shared pooled `InstancedMesh` per signal family + 1 emissive lamp mesh (`toneMapped = false`). |
| **Bridges, Tunnels & Crossings** | `src/world/WorldStructures.ts`, `WorldSpline.ts`, `GlobalRailNetwork.ts` | Animated level-crossing gates + alternating lamps (`AnimatedCrossing`), masonry/steel viaducts, box-girder bridges (`BoxGirderBridge.ts` in Jiangnan), mountain & subsea tunnels (`subsea-tunnel` legs), snow sheds. |

### Future Hook — Border Neutral Section (`40–50 km/h` Coasting)

When implementing international voltage/frequency border crossings (e.g. `15 kV 16.7 Hz` ↔ `25 kV 50 Hz`, or `1435 mm ↔ 1520 mm` gauge-change approaches like `akhalkalaki`):
- **Kinematics (`src/stations/StationMotion.ts`):** Introduce a short deterministic neutral-section speed envelope (`40–50 km/h` or traction-cutout coast `tractionEffort = 0`, `isCoasting = true`) keyed purely off `GlobalRailNetwork.ts` country-border `s` coordinates.
- **Pure Physical Audio-Visual (`Soundscape.ts` + `TrainConsist.ts` + `WorldStructures.ts`):** Pantograph brief drop/raise, faint blue overhead contact-wire arc spark at night/dusk, circuit-breaker relay thump, traction inverter whine drop into pure rail-clack coasting, and trackside neutral-section phase-break sign (`TracksideSigns.ts`).
- **Hard UX Invariant:** **Zero UI popups, zero toast banners, zero switches** (Zero-Switch Immersion UX in `AGENTS.md`).

---

## 4. Exact Commands & Verification Gates

```sh
# Trace real track and rebuild pack after any derive/track change
npm run refs:stations -- track --only <id>           # add --terminus <id> for dead-end termini
npm run refs:stations -- corridor --only <id>
npm run refs:stations -- kit --only <id>
npm run packs:bake

# Mandatory rail & routing test suite (pure Node / Vitest, no GPU)
npx vitest run \
  src/__tests__/realTrack.test.ts \
  src/__tests__/terminus.test.ts \
  src/__tests__/worldSpline.test.ts \
  src/__tests__/yardTrackGraph.test.ts \
  src/__tests__/trackConnections.test.ts \
  src/__tests__/stationRings.test.ts \
  src/__tests__/worldMapData.test.ts

# Muted visual verification of track joins (dev server required for /src imports)
npx vite --port 5297 &
node scripts/probe-track-joins.mjs --url http://127.0.0.1:5297/ --station <id> --shots shots.json --label after
```

---

## 5. Domain-Specific Gotchas (File-Cited)

1. **Always re-run `track`, `corridor`, and `kit` after `osm --rederive`:** Rederiving shifts `resolved.snap` and `travelBearingDeg`; an old `.line.json` will be misaligned by tens of metres.
2. **Streamed `track.bin` jump race (`Engine.ts` / `StationSurroundings.ts`):** A synchronous atlas jump can land in the same `anchorS` bucket while evicting the previous station on the same tick; track `WorldSpline.getRebaseVersion()` and diff sorted nearby loaded real-track IDs so kits always re-anchor onto the real line.
3. **Never trust low `max`/`p90` without checking lat/lon endpoints:** At `nis` and `innsbruck-hbf`, tracing the wrong branch still reported `~2 m` max error because the tracer hugged the wrong rail cleanly!
4. **Consecutive termini (`budapest-keleti` -> `szeged`):** Create 4-waypoint atlas legs (`[from, fromJunction, toJunction, to]`) and share throat corridors out to `~3.7–4.5 km` (`sepStartM` in `terminus.test.ts`).
5. **Small/sparse stations run floor (`trackConnections.test.ts`):** Stations with few non-main sidings (`edirne` 12, `izmit` 9, `yozgat` 2) have low non-game-ballast run counts once the game double track sits cleanly on the real main line; never disable zero-cut, junction, turnout, buffer, or bed-grounding invariants.
6. **XML-safe shot labels (`probe-track-joins.mjs`):** Avoid `&` in `--shots` labels; labels embed directly into an SVG string parsed by `sharp`.

---

## 6. Cross-Composition & Handoff Matrix

| Neighbour Skill | Interface Contract | Who Owns What |
| --- | --- | --- |
| [`station-track`](../station-track/SKILL.md) | `solveYardTrackGraph`, `buildKitTrackGraph`, `shiftLateral`, `kitFlatY` | `station-track` is the deep reference for yard-ladder & OSM rail-stitching algorithms; `railway-craft` covers the broader main-line trace, routing, trackside furniture, and kinematics. |
| [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md) | `osm/<id>.json` frame, `track.bin`, `ex.ballast`, `KIT_ROAD_FLAG_NO_BALLAST_CUT` | `railway-craft` produces the authoritative track geometry & clearance envelopes; `station-surroundings-10km` routes roads/buildings around them. |
| [`station-craft`](../station-craft/SKILL.md) | `Track 1/2` envelopes, `platformSideInGame`, `terminusEndZM`, `evaluateTrack2LateralOffset` | `railway-craft` fixes track centerline & reversal mode; `station-craft` shapes platforms/canopies/buffers to clear them. |
| [`en-route-scenery`](../en-route-scenery/SKILL.md) | `signalClearanceSitesInRange`, `TRACK_CLEAR_M`, viaduct/tunnel/crossing clear zones | `railway-craft` defines signal/structure positions; `en-route-scenery` keeps forest crowns and grass outside sightline & structure envelopes. |

---

## 7. Iteration Log & Open Gaps

- **2026-12-18 – 2026-12-20 (v2.4.102–v2.4.181):** Generalized `terminus` & `through-reverse` modes, added `ALLOW_TUNNEL_SNAP`, `overrides.json` in `cutStation()`, `construction=rail` fallback, `building_passage` retention, streamed `track.bin` (PR #339), and Sargans real forward `890 -> 881 -> 880` Schleife routing.
- **2026-12-20 (Exterior Consist LOD + WaterTownKit `NEAR_LOD_M`):** Sculpted a `6,456`-tri (`121.8 KB` meshopt/quantized, 0 textures, `< 2 mm` bounds parity) Blender 5.3 exterior coach LOD (`coach-lounge-lod.glb`) wired into `TrainConsist.ts` with shared palette/glazing materials and boot warmup (`LOD0` preserved `< 48 m` exterior / `< 30 m` adjacent window, single-source-of-truth `carMatrices[i]`), plus tightened `WaterTownKit` `NEAR_LOD_M` (`300 -> 180 m`) and empty-mesh hiding.
- **Measured Impact (historical verification):** Cut `verify:visual` exterior cruise from `2,474k -> 1,214k` avg tris (`-50.9%`), `03-exterior-snow-afternoon` from `2,129k -> 948k` (`-55.5%`, `-6` draws), `04-exterior-snow-night` from `1,919k -> 734k` (`-61.7%`), and Jiangnan `exterior-bridge` / `bridge-low-sun` from `1,858k -> 582k / 581k` (`-68.7%`, `-8` draws, `0.01%–0.02%` pixel diff); `public/models/` `7.84 MB <= 10 MB`, `initial JS` `542.5 KB` gz (`+0 KB`), `0` console/page errors.
- **2026-12-20 (Wave 2C — Dynamic Trackside Signal Aspects + En-Route Railway Micro-Details):** Replaced static role-based signal bulbs in `src/world/trackside/TracksideSignals.ts` and `signalStyles.ts` with a zero-allocation `evaluateLiveSignalAspect()` solver subscribed to `useTrainStore` telemetry (`distanceM`, `speedKmh`, `stationPhase`, `nextStationDistanceM`, `daylightFactor`) driving crisp emerald-green cruise (`#34d399`), country-authentic compound approach aspects (`ch`/`de`/`cn`/`osjd`/`jp` green+amber, `fr`/`uk` double-amber, `us` searchlight amber), braking/home caution (`#f59e0b`), and live red (`#ef4444`) on trailing occupied blocks (`<= 1800 m` behind locomotive), dwelling starters, opposing Track 2 occupied blocks, and dead-end terminus buffers (`zurich-hb`, `budapest-keleti`). Added WebGPU TSL Fresnel optical lens shading (`uSignalGain` / `uDuskGlow` calibrated to the `1.12` bloom threshold with photocell night moderation, zero `PointLight`s), merged concrete mast plinths + lineside relay cabinets + deeper sun visors into `signalStyles.ts`, and added diamond speed plaques, 200 m hectometre reflector bollards, 3-2-1 distant approach countdown boards, and whistle boards inside the existing 3 instanced meshes of `TracksideSigns.ts`.
  - **Measured Impact (historical verification):** `+0` draw calls across all views (`36/37/86/41`, live cruise `147 <= 220`), muted WebGPU `42.8 fps` (`p95 33.4 ms`, `0` console/page errors), `0 B` pack bloat, `0` new textures, `initial JS` `545.0 KB` gz (`+0.3 KB` gz vs `544.7 KB` baseline, `5.0 KB` headroom under `550.0 KB` cap; lazy `trackside` chunk `5.21 KB` gz).
  - **Border Neutral Section Hook (Prepared, Zero-UI):** Future border phase-break boards can plug directly into `TracksideSigns.microDetailSitesInRange()` (using the existing `posts`/`plates`/`segments` pools at country-border `s` coordinates from `GlobalRailNetwork.ts` where adjacent leg countries change voltage/gauge) and pair with `evaluateLiveSignalAspect()`'s `speedLimitKmh` input + `StationMotion.ts` (`40–50 km/h` coast with `tractionEffort = 0`, `isCoasting = true`) and `Soundscape.ts` relay/arc cues, keeping strictly zero UI popups or switches.
- **2026-12-20 (Near-Ground Railway Continuity — Catenary Far Queue, 1px-Floor Wires, 40 m+ Fence Ribbon & Continuous Bridge Handrails):** Kept near full-sculpted 27-box Warren catenary portals (`±270 m`, preserving 100% near quality) in `WorldStreamer.ts` with per-mast tunnel/station/bridge checks (removing chunk-wide tunnel gaps) and moved all four near-ground continuity layers into lazy-chunked `src/world/trackside/RailwayContinuity.ts`: (1) `PooledCatenaryMastsFar` ultra-low-poly 3-box far mast queue (`36` tris vs `324`, deep-grounded `-0.85 m`, unbroken through `500–800 m` out to `+2,400 m`); (2) `PooledCatenaryWire` single-draw camera-billboarded quad-strip ribbon (`[-360..+380] m`) using WebGPU/TSL `positionGeometry` screen-space `>= 1 px` floor (`2.0 px` AA ribbon), energy-conserving coverage, parabolic messenger sag, and monotonic `180..340 m` distance alpha fade (zero sub-pixel shimmer, zero mid-air cutoffs); (3) `TracksideChainLinkFence` non-cutout `fwidth`-filtered diamond mesh `< 40 m` transitioning smoothly across `24..40 m` into a translucent grey continuous ribbon (`260..420 m` far fade, zero `alphaTest` moiré); and (4) `TracksideGuardrailHandrail` + `TracksideGuardrailPosts` unbroken dual-rail longitudinal bridge & steep-embankment handrail out to `+620 m` with vertical stanchions smoothly fading `32..58 m` to eliminate post pop-in.
  - **Measured Impact (historical verification):** Muted WebGPU `43.2 fps` avg (`44.2 / 41.8 / 43.6 / 43.2 fps`, `p95 = 33.4 ms`, `74–159 <= 220` draw calls, `-20k` to `-37k` fewer triangles on chase/viaduct views, `0` console/page/WGSL errors), `initial JS` `546.8 KB` gz on `v2.4.194` (net reduction vs `v2.4.194` baseline by moving far masts & wires into lazy `trackside` chunk `9.40 KB` gz), `0` new textures (`3.61 MB`), `0` new GLBs.
- **2026-12-20 (Wave 3C — Throat Turnout Hardware & `beyneu` SE Wye Switch-Gap Fix):** Added shared procedural turnout hardware module `src/stations/turnoutHardware.ts` (`158` tris/turnout: tapered closed/open switch blades, stretcher bars & drive rod, precision V-frog + baseplate + flared wing rails, raised check rails opposite the frog on both outer stock rails, and ballast-grounded trackside point-machine box + motor cap + rodding trunking) using curved `frameAt(s)` centerline sampling so blades, frogs, and check rails hug curved station throats with zero tangent drift. Merged directly into `YardTrackRails` (`src/stations/yardTrackGeometry.ts`, all yard ladder turnouts: `632–1,264` tris) and `buildRails` (`src/world/stations/StationKitGeometry.ts`, detected kit turnouts & true `2.5°–38°` diverging junctions prioritized within `120 m` of station stops, `10 m` dedup, capped at `28` kit sites -> `2,212` tris at `beyneu`, `3,476` tris at `zurich-hb`, `5,688` tris at `wien-hbf`, all `<= 6k` tris/station, `0` extra draw calls, `0` new textures). Fixed the generic `beyneu` SE wye switch gap in `src/world/stations/kitTrackGraph.ts` & `StationSurroundings.ts`: (1) disconnected open ends `>= 30 m` long within `18 m` laterally of a game track whose forward tangent converges at `sin >= 0.12` (`>= 6.9°`) into game ballast within `28 m` are promoted to smooth subdivided turnouts (`beyneu` `way/921551057` SE wye gap closed, plus 7 other converging branch mouths across the 33 kits); (2) added `KitTrackPlacer.railY(x, z, ga)` so outbound turnouts on reversing stations (`beyneu`, `zurich-hb`, `baku-central`) land at the true outbound branch rail height instead of the inbound elevation (`0.82–3.36 m` vertical step eliminated).
  - **Measured Impact (historical verification):** Muted WebGPU locked-camera before/after on `wien-hbf` (`+99 m` yard ladder frog/check rails & switch toe/point machine) & `beyneu` (`-1395 m` SE wye): **`+0` draw calls** across all shots (`55 -> 55`, `161 -> 161`, `141 -> 141 <= 220`), `+5,532` tris at `wien-hbf` / `+2,336` tris at `beyneu`, `51.9–58.0 fps` (45 FPS limiter / rAF cadence), `0` console/page/WGSL errors, `initial JS` `463.1 KB` gz (**`+0.0 KB`** delta, lazy station chunks), `public/models/` `8.01 MB`, `public/textures/` `3.61 MB`, `175/175` track/turnout tests passing across all 33 kits & 190 yards.
- **Open Gap — Country Sleeper Pitch, Fasteners & Trackside Detail:** Differentiate regional sleeper pitch/clip silhouettes, catenary registration arms/tension weights, acoustic noise barriers near dense urban approaches, and masonry/concrete viaduct transition abutments.
- **Open Gap — Physical Border Neutral Section Coasting:** Wire the documented `microDetailSitesInRange()` neutral-section sign hook together with zero-UI `40–50 km/h` coasting + pantograph/arc/relay audio-visual cues at international voltage/gauge boundaries in `StationMotion.ts` & `Soundscape.ts`.
- **2026-12-21 (signal sightlines):** In `signalStyles.ts`, rotate the half-cylinder hood by −π/2 about X to put it above the lens. End the mast below the glass. In `signalSightlines.test.ts`, 57 of 160 CPU sightlines failed before the fix and none after, including checks from both sides of 32 heads. This checks geometry only.
- **2026-12-21 (fence and handrail continuity):** The reversed lounge sits 283 m behind the train reference. Keep the fence through its rear fade and the 4 m shoulder segment on the same post grid as its deck. At Hefei South, two rebuilds lost 11 and 10 projected fence segments on main and zero after the fix. Matched window frames include the Swiss bridge control.
