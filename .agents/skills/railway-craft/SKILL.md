---
name: railway-craft
description: Author, debug, and verify Chill Window railway geometry and trackside engineering — realTrack OSM tracing, overrides.json, LINE_VIA & maxTurnDeg, ALLOW_TUNNEL_SNAP, terminus/through-reverse/forward-Schleife routing, ballast clearance, trackside signals/signs/sleepers/catenary/level-crossings/bridges. Load before editing tools/station-refs/lib/track.mjs, derive.mjs, overrides.json, src/world/realTrack.ts, src/world/terminus.ts, src/world/trackside/*, or src/stations/StationMotion.ts.
---

# Railway Craft (Real Track, Routing, Trackside & Kinematics)

> Order of work, proof, checks and who owns which part: [`area-design`](../area-design/SKILL.md). This skill only says how this part is built.

This skill governs the **railway itself** — how the 1:1 continuous line follows real OSM tracks near stations, how termini and junctions reverse or loop, how rails/ballast/sleepers/catenary/signals/bridges/crossings are constructed, and how train kinematics respond to physical railway infrastructure.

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
| **Signals & Signs** | `src/world/trackside/TracksideSignals.ts`, `signalStyles.ts`, `TracksideSigns.ts` | `BLOCK_SIGNAL_SPACING_M = 1500`, `SIGNAL_PHASE_M = 30` (midway between the catenary masts), `MAST_LAT_M = 3.1`, home `-630 m`, distant `-1830 m`, starter `+330 m`, station block clear `2400 m`. Shared pooled `InstancedMesh` per signal family + 1 emissive lamp mesh (`toneMapped = false`) + 1 glow mesh that shares its matrices, shown from dusk. |
| **Overhead line & poles** | `src/world/electrification.ts`, `src/world/trackside/catenaryMast.ts`, `catenaryWire.ts`, `UtilityPoles.ts` | `hasOverheadLine(s)` decides for the open line, the yard and the kit. One cantilever mast per track (`catenarySites`), wires hang on the same sites, droppers every 8 m. Pole lines only where there is no overhead line (USA, Canada) and on `osjd` lines. |
| **Bridges, tunnels and crossings of a measured line** (all open legs) | `src/world/regions/LegStructures.ts`, `src/world/crossings.ts`, `src/world/stations/legCrossings.ts` | They come from the map and the survey: `legcrossings.py` writes the data, `crossings.ts` cuts the land, `legCrossings.ts` builds decks, abutments, piers and barriers. No made-up level crossing, viaduct or tunnel stands there (#592). |
| **The same on every other line** | `src/world/WorldStructures.ts`, `WorldSpline.ts`, `GlobalRailNetwork.ts` | Made up from the route: animated level-crossing gates (`AnimatedCrossing`), viaducts, box-girder bridges (`BoxGirderBridge.ts` in Jiangnan), mountain and subsea tunnels, snow sheds. |

**Bridges on a measured line.**

- **The bridge data draws nothing by itself.** A row in `profile.bridges` without a crossing under it is a bank, and the inspector lists it as `bridge-as-bank`. A bank is right where the map shows nothing under a short bridge; a long one over water or a valley is a fault.
- **All parts keep out of the train:** 1.62 m to each side, 0.12 to 5.6 m over the rail, on both tracks. A pier, abutment or wall stands along the track, not across the street: on a skewed bridge it reaches into the rails.
- The bake does not see these bridges. The inspector does (`thing-in-train`): run it after each change of a crossing, a trace, a rail height or this code.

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

# Open line, both sides of the station: before and after (docs/landscape/areas/CHECKS.md, "The inspector of the open line")
node tools/station-refs/suspects.mjs --line <first station of the leg> --json /tmp/after.json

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
8. **Order after a retrace** of a line with a survey: `track --only` > `rails` > `kit` > `trackside.py` > `trackCuts.mjs` > `legcrossings.py` > `legroads.py` > `lines.mjs` > `bake.mjs --jobs 6`. A step left out shows as tracks beside their own ground, and as many new rows in the inspector.
9. **A retrace turns the world behind it.** Far pictures can shift a little. Compare the near things: rail height, shore, houses, crossings.
10. **A short leg zooms the Itinerary map very far in (`useMapView.ts`, `RouteAtlasModal.tsx`).** Freeport to Brunswick (14 km) shows the world at about 1,000 px per map unit. The GPU then draws a whole circle, or dashes a whole path, even where only a piece of it is in view, and the map stutters while the main thread is idle. Draw a parallel with `parallelNear`, and give each leg its own path. After you open a short leg or add a map layer, take a browser profile of a click between its stations: the `GPUTask` time for each frame must be about that of Sargans to Innsbruck.

---

## 6. Open Gaps

- **Country sleeper pitch, fasteners and trackside detail:** sleeper pitch of Russia, Japan and the UK, clip shapes per country, tension weights of the overhead line, hand levers in Austrian side tracks (a third of them), noise barriers near dense cities, abutments between viaduct and bank.
- **Border neutral section (not built):** where the current changes at a country border, the train would coast at 40 to 50 km/h, with a sign (`microDetailSitesInRange()` in `TracksideSigns.ts`) and sound. No message on the screen.

Kept lessons:

- Ask first whether a part stands on this line at all. Boston to Portland has almost no poles, and the old New Haven beams end at New Haven. Mapped counts and sources: `docs/research/trackside-by-country.md`.
- A beam takes the place of the masts within 50 m (`catenarySites` leaves them out), and the wires must read both `catenarySites` and `beamSites`.
- The land beside the line is level for 8 to 12 m. A test for a cutting must look 15 m past the drain.
- Far things need no second mast or wire builder: masts and wires read `catenarySites`, or a wire hangs beside its mast.
- A signal lamp of 10 cm is smaller than a pixel past about 150 m. The glow keeps it visible at night; more gain on the lens only turns it white.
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
- The Boston stops were surveyed for 16 cars (`BOSTON_SURVEY_CAR_COUNT`). The change of ends at Allston keeps this length free behind the switch.
