---
name: railway-craft
description: Author, debug, and verify Chill Window railway geometry and trackside engineering — realTrack OSM tracing, overrides.json, LINE_VIA & maxTurnDeg, ALLOW_TUNNEL_SNAP, terminus/through-reverse/forward-Schleife routing, ballast clearance, trackside signals/signs/sleepers/catenary/level-crossings/bridges, and future physical Border Neutral Section coasting. Load before editing tools/station-refs/lib/track.mjs, derive.mjs, overrides.json, src/world/realTrack.ts, src/world/terminus.ts, src/world/trackside/*, or src/stations/StationMotion.ts.
---

# Railway Craft (Real Track, Routing, Trackside & Kinematics)

> The order of work, the proof and the checks are in [`area-design`](../area-design/SKILL.md). This skill only says how this part is built.

This skill governs the **railway itself** — how the 1:1 continuous line follows real OSM tracks near stations, how termini and junctions reverse or loop, how rails/ballast/sleepers/catenary/signals/bridges/crossings are constructed, and how train kinematics respond to physical railway infrastructure.

> **Scope boundary:** For every rail, sleeper, switch and bed, and for the yard and kit graphs, use [`track-tool`](../track-tool/SKILL.md). For station buildings/platforms use [`station-craft`](../station-craft/SKILL.md); for 0–10 km urban rings use [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md); for forests/horizons use [`en-route-scenery`](../en-route-scenery/SKILL.md).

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
| **Yard Ladder & Kit Rails** | `src/stations/yardTrackGraph.ts`, `yardTrackGeometry.ts`, `src/world/stations/kitTrackGraph.ts` | See [`track-tool`](../track-tool/SKILL.md). Main ballast envelope `MAIN_BALLAST_LEFT = [-DOUBLE_TRACK_SPACING_M - 4.8, 4.5]`; road overpasses set `KIT_ROAD_FLAG_NO_BALLAST_CUT = 32` (`RAIL_CLEARANCE_M = 6.5 m`) so bridges do not cut ballast or get cut by it. Kit 3D rails `< 150 m` (`RAIL_3D_MAX_M`) (`metalness = 0.3`), 3D sleepers `< 25 m`. |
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
npx vitest run src/__tests__/track/ src/__tests__/core/terminus.test.ts \
  src/__tests__/stations/stationRings.test.ts src/__tests__/ui/worldMapData.test.ts

# Muted visual verification of track joins (dev server required for /src imports)
npx vite --port 5297 &
node scripts/probe-track-joins.mjs --url http://127.0.0.1:5297/ --station <id> --shots shots.json --label after
```

---

## 5. Domain-Specific Gotchas (File-Cited)

1. **Always re-run `track`, `corridor`, and `kit` after `osm --rederive`:** Rederiving shifts `resolved.snap` and `travelBearingDeg`; an old `.line.json` will be misaligned by tens of metres.
2. **Streamed `track.bin` jump race (`Engine.ts` / `StationSurroundings.ts`):** A synchronous atlas jump can land in the same `anchorS` bucket while evicting the previous station on the same tick; track `WorldSpline.getFrameVersion()` and diff sorted nearby loaded real-track IDs so kits always re-anchor onto the real line.
3. **Never trust low `max`/`p90` without checking lat/lon endpoints:** At `nis` and `innsbruck-hbf`, tracing the wrong branch still reported `~2 m` max error because the tracer hugged the wrong rail cleanly!
4. **Consecutive termini (`budapest-keleti` -> `szeged`):** Create 4-waypoint atlas legs (`[from, fromJunction, toJunction, to]`) and share throat corridors out to `~3.7–4.5 km` (`sepStartM` in `terminus.test.ts`).
5. **XML-safe shot labels (`probe-track-joins.mjs`):** Avoid `&` in `--shots` labels; labels embed directly into an SVG string parsed by `sharp`.
6. **A measured line is right only where the plan lies on the surveyed track.** A small `max` in the trace does not show this: Zürich ran 229 m beside the survey with a clean trace, and the ride looked right. Compare plan and survey every 100 m, with the frame of `tools/station-refs/lib/geo.mjs`. A flat 111,320 m per degree is 3.5 m off at 13 km.
7. **Via points of `LINE_VIA`:** take exact nodes of the surveyed track. A node of the track beside it gives "no real outbound line", or a plan 10 m off through a station.
8. **Order after a retrace:** `track --only` > `rails` > `kit` > `trackside.py` > `trackCuts.mjs` > `legcrossings.py` > `legroads.py` > `lines.mjs` > `bake.mjs --jobs 6`. A step left out shows as tracks beside their own ground.
9. **A retrace turns the world behind it.** Far pictures can shift a little. Compare the near things: rail height, shore, houses, crossings.
10. **A short leg zooms the Itinerary map very far in (`useMapView.ts`, `RouteAtlasModal.tsx`).** Freeport to Brunswick (14 km) shows the world at about 1,000 px per map unit. The GPU then draws a whole circle, or dashes a whole path, even where only a piece of it is in view, and the map stutters while the main thread is idle. Draw a parallel with `parallelNear`, and give each leg its own path. After you open a short leg or add a map layer, take a browser profile of a click between its stations: the `GPUTask` time for each frame must be about that of Sargans to Innsbruck.

---

## 6. Cross-Composition & Handoff Matrix

| Neighbour Skill | Interface Contract | Who Owns What |
| --- | --- | --- |
| [`track-tool`](../track-tool/SKILL.md) | `solveYardTrackGraph`, `buildKitTrackGraph`, `shiftLateral`, `kitFlatY` | `track-tool` draws every track and builds the yard and kit graphs; `railway-craft` covers the broader main-line trace, routing, trackside furniture, and kinematics. |
| [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md) | `osm/<id>.json` frame, `track.bin`, `ex.ballast`, `KIT_ROAD_FLAG_NO_BALLAST_CUT` | `railway-craft` produces the authoritative track geometry & clearance envelopes; `station-surroundings-10km` routes roads/buildings around them. |
| [`station-craft`](../station-craft/SKILL.md) | `Track 1/2` envelopes, `platformSideInGame`, `terminusEndZM`, `evaluateTrack2LateralOffset` | `railway-craft` fixes track centerline & reversal mode; `station-craft` shapes platforms/canopies/buffers to clear them. |
| [`en-route-scenery`](../en-route-scenery/SKILL.md) | `signalClearanceSitesInRange`, `TRACK_CLEAR_M`, viaduct/tunnel/crossing clear zones | `railway-craft` defines signal/structure positions; `en-route-scenery` keeps forest crowns and grass outside sightline & structure envelopes. |

---

## 7. Open Gaps

- **Country sleeper pitch, fasteners and trackside detail:** regional sleeper pitch and clip shapes, catenary registration arms and tension weights, noise barriers near dense cities, abutments between viaduct and bank.
- **Border neutral section:** signs through `microDetailSitesInRange()` in `TracksideSigns.ts` at the country borders, with the coasting described in section 2.

Kept lessons:

- The half-cylinder hood of a signal turns by −π/2 about X to stand above the lens. The mast ends below the glass (`signalStyles.ts`).
- The last coach sits far behind the train reference (`TERMINUS_CAR_COUNT`). Keep the fence through its rear fade, and the 4 m shoulder segment on the same post grid as its deck (`RailwayContinuity.ts`).
- On a reversing station take the rail height of the right branch (`KitTrackPlacer.railY`). The other branch gave a step of up to 3.36 m.
- The train runs back with `heading = -1`: `s` goes down and no car changes its place. Ask `StationMotion.distanceToStop()` for the way left; `stopS - s` is wrong on the way back and at a reversing station.
- `TrainConsist.reversed` tells which end leads (lamps, rain, seat labels). The order of the cars along `s` is a different thing (`flipped`).
- On the Northeast Corridor car 10 sets out in front on both lines (`setsOutTailFirst`). So the rider's window shows the platform at six of the seven stops; Freeport has it on the other side. The two lines must keep the same order, or the train turns round at Boston South.
- Two lines meet at Boston South, each with its own coordinates. Change with `WorldSpline.follow()` only: it turns the new line into the world that is already there. A rebase or `syncAfterJump()` there took the whole station away for 1 s in front of the rider.
- World `x` and `z` are not survey coordinates. Use `toSurvey()` before a survey lookup (`bostonGeo`, a DEM), and add `surveyTurn` to a model that is turned by its survey.
- `getRebaseVersion()` changes with the line, `getFrameVersion()` with the world. What stands beside the train asks for the frame; what samples the line farther on asks for the rebase.
- The two lines must have the same rail height where they meet (`PLATFORM_Y` in `BostonDeparture.ts`).
- The loaded window is longer ahead than behind. New streaming code must turn with `spline.heading`, or the scenery ahead appears late on the way back.
- The Boston stops were surveyed for 16 cars (`BOSTON_SURVEY_CAR_COUNT`). With the real car count the Worcester route does not load. Fit the stops again when that section opens.
