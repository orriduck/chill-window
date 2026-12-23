---
name: station-track
description: How station track joins up in Chill Window - the game yard ladder (sidings and turnouts) and the compiled OSM track graph of a station kit (stitching, turnouts onto the game line, buffer stops, bed heights). Load before you change station yards, kit rails, track beds or anything that must meet the game rails, and before you judge a "broken rail" report. Add what your task learned to the Gotchas.
---

# Station track

Two systems draw track at a station. Both must join the game main line without gaps, overlaps or floating beds.

| System | Where | What it draws |
| --- | --- | --- |
| Yard ladder | `src/stations/yardTrackGraph.ts` (solver), `yardTrackGeometry.ts` (mesh) | Every station: Track 2, the sidings and a full turnout from each siding end to its parent |
| Kit track graph | `src/world/stations/kitTrackGraph.ts`, emitted by `buildRails` in `StationKitGeometry.ts` | Kit stations only: the OSM tracks out to the kit radius |

Each system is generic. Never fix one station with a special case: change the solver or the graph and let every station pick it up.

## 1. Yard ladder

`solveYardTrackGraph` places the turnouts of each throat as a ladder:

- Siding `k` leaves its parent (Track 2 for the first siding, the previous siding after that) by a turnout of length `clamp(10 m × |dx|, 42, 90)`.
- Turnouts of one throat sit end to end with a 6 m gap. A turnout never crosses a platform (3 m clearance).
- A terminus has one throat; its sidings end at the buffers (`terminusEndZ`).
- The turnout lateral offset is a smootherstep, so its ends meet the parent and the siding with matching tangents.

`yardTrackGraphFor(layout)` feeds both the mesh and the corridor exclusion (`stationExclusion` in `StationSurroundings.ts`), so kit buildings and kit track keep clear of the real siding spans.

`StationBuilder` passes a `YardLineMap`: `track2X(z)` follows the Track 2 S-curve and `toLocal` follows the spline. Yard track therefore bends with the line; the rigid map (`rigidYardLine`) is only the fallback for tests.

## 2. Kit track graph

`buildKitTrackGraph` turns the kit `rails` rows into runs:

1. **Stitch.** Snap every open way end within 3 m onto another way; fade the move over 16 m. The compiler simplifies at 2 m, so T-junction ends miss by up to 2 m.
2. **Pieces.** Densify at 8 m. Cut where a way runs on the game ballast (the game draws that track) or leaves the kit radius.
3. **Topology.** Drop open pieces shorter than 30 m. Check each junction end against the other runs (segment search). An end that has no partner becomes a turnout (within 40 m of a game track) or a dead end.
4. **Turnouts.** Ease the lateral offset onto the nearest game track with a smootherstep. Invert `placer.track()` with Newton steps (`shiftLateral`) to find the join point; do not use `placer.line()` there (see Gotchas).
5. **Heights.** Flat kit surfaces and beds sit at `kitFlatY`: the fine terrain (`mid`) near the line, the ring max (`high`) from 96 m out. Within 4-9 m of a game track the bed eases to the rail height. The bed toe goes down to `low`.
6. **Re-stitch.** A turnout can move a junction partner; move each junction end onto its partner's built run again.
7. **Ends.** A buffer stop at each dead end.

## 3. Checks

- `src/__tests__/yardTrackGraph.test.ts`: all stations; turnout ends meet within 0.02 m, tangents continuous, two turnouts per siding (one at a terminus), no turnout across a platform.
- `src/__tests__/trackConnections.test.ts`: every kit (production and preview ids); no cut ends, every junction meets a run within 0.05 m, every turnout lands on a game track centre line and rail height within 0.05 m, a buffer at each dead end, no ballast overlap, no open run under 30 m, bed toe at or under the ground.
- `stationRings.test.ts` keeps paving face-up and off the game bed; rails are excluded there because turnouts must reach the game rails.

Run `npx vitest run src/__tests__/trackConnections.test.ts src/__tests__/yardTrackGraph.test.ts` after any change here.

## 4. Look at it

`scripts/probe-track-joins.mjs` opens a muted preview (it never clicks the entry screen), jumps to the station, waits for the kit and takes shots:

```sh
npx vite --port 5297 &
node scripts/probe-track-joins.mjs --url http://127.0.0.1:5297/ --station sargans --shots shots.json --label after
```

A shots file is a list of debug-camera poses: `{at, hour, label, position: {along, left, up}, lookAt: {...}, fov}`. `at` is metres from the stop. Without `--shots` it takes a top view (`--from --to --up`) and a ground view. Take the same shots on a base build (a detached worktree on another port) for the before images. Check ground level at the joins, a high view, and dusk (`hour` 18.4).

## 5. Gotchas

- The compiler dropped every yard, siding and crossover track more than 600 m from the station, so all throats were empty. Refresh a card with `npm run refs:stations -- rails --only <id>`: tracks only, 0.3 m tolerance, shared switch nodes kept. Only Zürich HB has them so far.
- On `shared` ballast only a copy of a game track is left out. A track steeper than 1:4 against the line passes over or under it; do not draw it level.
- A way that ends on the game track at an angle keeps that angle (`bendAtSwitch`). Forcing it parallel in 24 m made a zigzag.
- Sleepers stand 9-10 cm proud of the ballast on every track. The ground under the ballast must stay below the crown (`trackCrownY`), or grass shows between them.
- A track that joins or crosses the main line rests on bearers in line with the main sleepers (`emitBearers`). Without them it reads as bare lines.
- `bakeGlb.mjs` lists the kit fields that reach the pack. A new kit field is missing at runtime until it is added there (`railUse`, v2.4.247).
- Tracks that all stop on one line are the data edge, not a fault of the graph. With `osm/<id>.line.json` the `rails` command keeps every track within 120 m of the real line out to 10.5 km (`railM`), and the yard ballast follows it.
- The baked ground and the runtime rails must read the same line height. Zürich HB is at route km 0, so the bake asked for `s = -2300` and the game for the end of the loop; the profile gave two heights and the ballast covered the rails. `evaluateElevation` now folds `s` into one lap.
- The game line stays nearly level where the real one falls 12 m, so real terrain heights against the stop leave a hill beside the track. `trackDatum` in `<id>.terrain.json` keeps the ground at its real height against the real track (Zürich HB only so far).
- The two lines leave a reversing station through one yard, so `evaluateElevation` keeps them at one height for 1.17 km past the fold (1.5 km before v2.4.249) and parts them after that. They stood up to 1.5 m apart, the terrain took the height of the wrong line, and a 100 m stretch of yard tracks was under grass (v2.4.247). Look at the yard from the seat every 100 m, not only at the usual view points.
- The ground beside the bed drops to the ballast foot. Boston South keeps the old level apron (`LEVEL_APRON_KIT_IDS`), because its surveyed streets and tunnel rims were fitted to it.
- The pack stores outline rows as steps from point to point (`kitRows.mjs`, `kitRows.ts`). Read a pack kit through `unpackKitRows`.
- The track bed is flat in the middle with a raised shoulder at both ends. The section is shared (`trackBedPattern.ts`): main line, station yard and surveyed tracks all read it.
- `vite preview` lists its files at start. Restart it after a new bake, or the old pack or the index page comes back.
- On reversing departures the first coordinate from `placer.track()` can be the station-axis projection while the second follows the curved branch. Shift a turnout along the local signed-distance gradient and refresh its along coordinate. Pinning the station projection folded a Zürich turnout back on itself and shrank it below 30 m.

- The old yard joined each siding to Track 2 with one lone diagonal box rail: no second rail, no bed, outer sidings crossing inner ones. It showed as a single rail in the grass (v2.4.101; fixed by the ladder, v2.4.102).
- Kit beds on `ground.high` floated 0.4-2.5 m over the game rail near the line; `high` is the max of the terrain rings. Use `kitFlatY` for every flat kit surface, or beds sink under the paving (v2.4.102).
- At a terminus the inbound and outbound game lines run side by side, so `placer.line(along)` and `placer.track(x, z)` disagree by up to 56 m. Find join points by inverting `track()` (`shiftLateral`), never through `line()` (v2.4.102).
- Shots taken before the kit builds show the base scene only; the probe waits for every station to be ready with reveal 1 (v2.4.102).
- A turnout pass can move a partner of a junction (York: 11 m gap); re-stitch junctions after the turnouts (v2.4.102).
- Only Zürich HB has a production kit and a real-track line; the other stations draw the yard ladder only (v2.4.102).
- The real-track tracer (`tools/station-refs/lib/track.mjs`) started a leg on any track node within 200 m of the stop, so the line opened with a straight chord across other tracks (Linz: a node 116 m out on both legs; Sargans: 151 m ahead, then back). It now starts on the stop track where it crosses the stop, then a buffer end, then a node ahead; a card whose origin is not on a track fails with a clear error. The 330 m straight platform still sets the error near the stop: fix that in the card axis, not the tracer (v2.4.103).
- Yard grass is baked as 4 m cells (`tools/station-packs/yardGrass.mjs`: land, or gap between tracks) and drawn by the Grassworks field, not by the kit. The runtime keeps blades 2.7 to 4.4 m clear of every drawn track, and tiles with no blades move out of the draw layer, which took the view at 1.3 km from 326 draws to about 205 (v2.4.248).
- Count draws from the moving seat, not from a parked view: at 0.3 km the own train bends into the window and adds about 35. City meshes in 1 to 2 km chunks cost more there than they saved, so each ring is now one mesh centred on the stop (254 to 217 draws, v2.4.248).
- `LEVEL_APRON_KIT_IDS` keeps the old level ground from bed to paving at Boston South. A ground value that changes with the distance from the track opens grass slivers there, because the paving strips are 20 m wide (v2.4.248).
- A surveyed line needs three inputs that agree: plan (`track.mjs`), rail height (`railProfile.mjs`) and ground beside it (`trackside.py`). The 75 m grid blurs a cutting away; the 2 m tiles at the lateral terrain vertices keep it (v2.4.249).
- When a surveyed rail stands far over the general line, move the general land by the same height (`evaluateSurveyLift`): its rivers and marshes have fixed levels and would become deep holes. End the fine ground outside the 2,000 m of the kit ground (v2.4.256).
- A bridge that takes its height from the ground below sags into the cutting. Carry the deck from rim to rim and run the roads behind it down at 8 % through their junctions (`carryDecksOverCuttings`, v2.4.249).
- The general water plane lies at height 0. Hide it where a surveyed line runs near or below that (`lowM`); the kit draws the real lake (v2.4.249).
- Walls and fences beside a surveyed line follow a rule, not a list of places (`railEdges.ts`): ground height behind the edge, houses nearby and the clearance of the tracks choose the kind. A wall goes on the last terrain column still level with the bed; half-way up the bank it looks wrong. `EdgeStyle` holds the national sizes (v2.4.250).
- A mapped service road that ends at a deck or bridge without a bank in the survey becomes a bare slab beside the train. Leave it out (`carryDecksOverCuttings`, v2.4.250).
