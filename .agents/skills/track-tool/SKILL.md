---
name: track-tool
description: The one automatic tool for all railway track in Chill Window - rails, sleepers, ballast, switches and track ends from a connected graph of centre lines. Load before you add, change or judge any track bed, switch, siding, yard, throat or open line, and before you write code that draws a rail, a sleeper or ballast.
---

# Track tool

> Order of work, proof, checks and who owns which part: [`area-design`](../area-design/SKILL.md). This skill only says how this part is built.

One input, one output, no exceptions: a station or a line gives the tool a graph, and the tool draws the track. Never draw a rail, a sleeper or ballast anywhere else, and never repair one station by hand. Change the tool.

Status: the tool lays every track of the game: the running lines, the station kits, the station yards and the Boston to Portland line. Three builders feed it: the station yard, the station kit and the running lines.

| File | Holds |
| --- | --- |
| `src/stations/yardTrackGraph.ts`, `yardTrackGeometry.ts` | Builder of a station without a kit: Track 2, the sidings and their switches |
| `src/world/stations/kitTrackGraph.ts` | Builder of a kit station: the map tracks out to the kit radius |
| `src/world/trackNetwork.ts` | The graph: shared bed, borders, heights at joints, sleepers |
| `src/world/trackSection.ts`, `trackMeshes.ts` | Dimensions; meshes from the laid pieces |
| `src/stations/trackSwitches.ts`, `turnoutHardware.ts` | Where a switch lies; blades, frog, check rails, drive |
| `src/world/railJoints.ts` | Joints and welds of the rails |
| `src/world/lineTracks.ts` | The running lines around the train, in tiles of 60 m |
| `src/world/guardRails.ts` | Which bridges have guard rails, and the shape of their ends |
| `src/world/secondTrack.ts` | Where the running line has a second track, and how far it lies from the first |
| `src/world/lineJoins.ts` | Places where a track joins a running line |
| `src/world/stations/sideRails.ts` | Railways beside the line out of Boston (main lines, yards, metro), from `sideRails.json` |
| `src/world/trackBedPattern.ts` | Look of ballast and sleepers, near and far |
| `src/world/sleeperGeometry.ts` | Solid sleepers with plates, clips and spikes, one shape per kind |
| `src/world/stations/kitTrackLay.ts`, `kitTrackWorker.ts`, `kitTrackJob.ts` | Lays the tracks of one kit in a web worker |
| `src/world/stations/yardGround.ts`, `yardGroundMap.ts` | Railway ground between and beside the tracks |
| `tools/station-packs/trackCuts.mjs` | Cuts the measured ground under low tracks |
| `src/world/trackAudit.ts`, `tools/station-packs/trackCheck.mjs`, `trackKnown.json` | The check in the bake and the known faults |

## 1. Input

| Field | Meaning | When it is missing |
| --- | --- | --- |
| Nodes | Switches, crossings, ends, borders of the data | Report it; a track that stops without a node fails the check |
| Edges | Centre line points in metres, rail top height, cant | Report the edge; do not guess a height |
| Type | `main`, `side`, `yard`, `slab`, `tunnel`, `bridge`, `platform` | Use `side` and count it in the report |
| Country style | Sleeper, shoulder and slope (table below) | Take the country of the station |
| Switch | Main edge, branch edge, side, length or frog number | Fit the length to the centre lines and report it as estimated |

The running lines are edges too. The game line keeps its own position: other tracks join it, it never moves to them. Take the distance of its second track from `secondTrackAt`, never from a constant: it is 4.2 m on the open line and up to 8.76 m beside an island platform.

## 2. Dimensions

| Part | Value | Source |
| --- | --- | --- |
| Gauge | 1.435 m | Standard gauge |
| Sleeper pitch | 0.60 m; timber ties in North America 0.496 m (`TIMBER_PITCH_M`) | [St. Pölten thesis, 4.1.3](https://phaidra.ustp.at/api/object/o:3903/download); US 19.5 in (0.495 m): [UP drawing 5015](https://www.up.com/emp/engineering/mapcontent/standards/track%20standard%20drawings/5015.pdf) |
| Rail | 172 mm high, head 72 mm, foot 150 mm, web 19 mm wide in the model (a 60E1 rail has 16.5 mm) | EN 13674-1, profile 60E1 |
| Sleeper top, stones between sleepers | 185 mm and 225 mm below the rail top | Photos: a sleeper lies in the stones, only its top 4 cm show |
| Ballast past the sleeper end, Austria | 0.45 to 0.50 m | [St. Pölten thesis, 4.1.3](https://phaidra.ustp.at/api/object/o:3903/download) |
| Ballast past the tie end, USA | 6 to 12 in (0.15 to 0.30 m) | [TxDOT rail manual](https://www.txdot.gov/manuals/rrd/rho/exhibit_a_and_pse_design/track_design-i1005639/ballast-i1005789.html) |
| Ballast below the sleeper | 0.30 m, 0.40 m on fast lines; USA 9 to 12 in | The two sources above |
| Shoulder slope | 1 : 1.5; USA 1 : 2 | [ARTC section 4, note 11](https://extranet.artc.com.au/docs/eng/track-civil/procedures/ballast/Section4.pdf) (Australia); TxDOT |
| Track spacing, Austria | New line 4.00 m, new station track 4.50 m | [EisbBBV § 17](https://www.jusline.at/gesetz/eisbbbv/paragraf/17) |
| US switch, points to frog | No. 8: 20.7 m; No. 10: 24.0 m; No. 15: 38.5 m | [TI 850-02, table 6-9](https://buildingcriteria2.tpub.com/ufc_4_860_01fa/ufc_4_860_01fa0070.htm) |
| US switch ties | 9 to 16 ft (2.74 to 4.88 m), 54 ties for No. 8 | Same table |
| Tangent length, 190 m and 300 m switch, 1 : 9 | 10.52 m and 16.62 m | [Hanser track tables](https://files.hanser.de/Files/Article/ARTK_ZCO_9783446448940_0001.pdf) |

Not found: the Swiss rule for the shoulder, and an Austrian or Swiss rule for the slope. The tool uses 0.45 m and 1 : 1.5 there. These are estimates.

A measured centre line always wins over a table value.

## 3. Rules

**One bed surface.** The bed height at a point is the highest of the beds of all tracks there. Each track has a flat top to the shoulder edge, then a slope.

1. Each track draws only the ground that is nearer to it than to any other track. The border between two tracks is the line of equal distance, so both sides get the same height there: no overlap and no gap.
2. Two beds whose shoulders are less than 0.8 m apart are filled to one level bed. Up to 1.6 m the fill sinks to the "V". Beyond that each bed has its own slope down to the ground.
3. Tracks of different height: the slope starts at the shoulder of the higher track. When the space is too narrow for the slope, a wall stands at the border.
4. The game line owns its bed to its shoulder edge. Other tracks fill from there.

**Sleepers.** One sleeper per place. In a switch, one long sleeper carries both tracks from the points until two normal sleepers fit side by side (centre lines 2.7 m apart). Then two rows start. The first pair stands at the pitch of the long ones.

**Switch.** Blades, frog, wing rails, check rails and a drive. A rail never passes through the opposite rail without a gap at the frog.

**Steel.** `uv[0]` of every rail and switch face says what it is (`STEEL_*` in `trackSection.ts`). Below 1 it is the running surface, and the wheels polish its middle; the web, the foot, plates and painted boxes have their own code. A new steel part must set it, or it shines like a rail head.

**Sleeper kind.** `sleeperKindAtS` decides for the running lines, the yard and the kit: timber in North America, concrete elsewhere and on the electric Northeast Corridor. Do not take it from the country alone, or one switch gets two kinds in one row.

**Sleeper pitch.** The phase of a track counts sleepers, and one sleeper is always `SLEEPER_PITCH_M` in it, so the bed pattern needs no second value. A track gives its real pitch in `NetTrack.pitchM`. A new pitch must fit a whole number of times in 60 m, or the pieces of the line do not meet.

**Joints.** `railJoints.ts` places bolted, insulated and welded joints from `NetTrack.joints`. Coarse rails take none.

**Switch gear.** `switchGear` tells how a switch is worked and heated. A part that no wheel touches must not use the steel code of the kit (`DULL` in `kitTrackLay.ts`), or its top shines like a rail.

**Guard rails.** Two old rails between the running rails on a bridge, on both tracks. `judgeBridges` in `guardRails.ts` picks the bridges from the data of the line, so a new line gets them without extra work. Never place them by hand.

| | North America | Europe |
| --- | --- | --- |
| Bridges | A steel model of 38 m or more; 30 m or more in length and 12.2 m high; 60 m or more over water, a motorway or a trunk road | Only a bridge that a photo shows with them (`add` in `EXCEPTIONS`) |
| Free width to the running rail | 12 in on the bridge, 18 in outside it | 180 mm |
| Outside the bridge | 50 ft (15.24 m), closed to a point over the last 16 ft | 15 m, closed to a point over the last 5 m |
| Source | [UP drawing 4002D](https://www.up.com/emp/engineering/mapcontent/standards/track%20standard%20drawings/4002.pdf). The 60 m limit is our own | [Fangschiene](https://de.wikipedia.org/wiki/Fangschiene) for the gap; photos for the ends. The 15 m is an estimate |

- Look at a photo of the deck before you add a bridge in Europe. The Trisanna bridge has none; the Rhine truss at Buchs has them. Put a stone or concrete arch in North America in `skip`.
- They stop before a platform, a level street, a switch and the end of the track. A piece under 40 m is left out. Two bridges less than three end lengths apart share one pair.
- The head lies 12 mm under the running rail. The steel code is `STEEL_GUARD`: without it the head shines and grows with the distance like a running rail.
- Far away they sink into the stones (`guardRailSink`), by pixel size only, so a zoom brings them back.
- The bridge models of a leg arrive after its first tiles. `guardRailsVersion` rises then, and the tiles are laid again.
- Limit: only the running lines have them. A yard or side track on the same deck has none, because a kit lays its tracks in a worker that does not know the bridges of the line.

**Ends.** Slab, tunnel, bridge and platform edge each have a square end piece. A dead end has a buffer stop. An edge that leaves the data must be out of view or covered.

**Textures.** Ballast follows the world position, so it has no seam. The stones have one real size (3 to 6 cm) on every bed. Where a stone gets smaller than a pixel, clumps of the same scan take over, so the bed stays rough and does not turn into sand. Rust lies beside the rails, oil between them, clean stones on the shoulder. Sleepers and rails follow the track. A change of ballast colour takes at least 20 m. Use only licensed sets that are in the repo or listed in `REFERENCES.md`.

**Ground.** The land beside a track, and between two tracks up to 18 m apart, is painted as grit by a map (`yardGround.ts`): 5.5 m from a side track, 3.6 m from the open line. Paving beside a line gets the same rough grain. It is not extra geometry, so it has no hard edge. Banks steeper than about 15 degrees keep their grass. Where the measured ground stands over a bed, `trackCuts.mjs` writes a cut into the `trackside` block. Run it again after a change of rails, ground or grades, then bake.

**Distance.** 3D sleepers fade to the bed pattern between 60 and 90 m. Never show less than that near the camera. A rail head grows with the pixel (`farRailTop` in `trackBedPattern.ts`), with one rule for the window (`RAIL_DISTANCE_WINDOW`) and one for the outside views (`RAIL_DISTANCE_OUTSIDE`). This split does not follow the [one rule for detail](../area-design/SKILL.md#fixed-decisions-of-the-owner) yet.

## 4. Where the shapes are made

Station tracks: on load, in a web worker, while the page builds the rest of the station. The pack holds centre lines only: full shapes would make it much larger, and the position of the game line is known only on load. The bake runs the same code to check the result.

Running lines: while the train rides, about 1 ms per frame, 1 ms for a tile. The line goes round the world, so it cannot be baked. A tile is laid again when a side track joins it, when the train passes the fold of a terminus, or when the origin of the line moves.

## 5. Limits

- The frame rate and size limits are in [`AGENTS.md`](../../../AGENTS.md). The tool causes no frame above 50 ms.
- At most four draw calls per station for the tool: bed, ballast, rails and sleepers. Four more for the running lines.

## 6. Checks in the bake

`bake.mjs` lays the tracks of each station and looks at all places within 60 m of the line and 5 km of the stop.

| Check | Fails when |
| --- | --- |
| Crossed sleepers | Two sleepers cross |
| Step, hole | The bed has a step above 12 cm or a hole |
| Bed over sleepers | A bed stands higher than 8 cm below the rail top of a track |
| In the ground | The land stands more than 0.42 m over the base of a track |
| End in the air | A dead end hangs more than 1.5 m over the land |

`trackAnchoring.test.ts` lays the running lines at every tenth stop, and at all stops in the weekly run. It fails on a crossed sleeper, a step or a bed over a rail.

A fault that is not in `tools/station-packs/trackKnown.json` stops the bake. The list may get shorter, never longer. `node tools/station-packs/trackCheck.mjs` prints all faults in about 50 s; `--write` writes the list anew, so use it only after you have removed a fault.

Causes of the rows that are left:

- **Step at Ankara** (404 m left): the foot of one slope lies under the bed of the next track. The upper bed covers it.
- **Hole**: a gap of a few centimetres where three or more borders meet in a crossing of two tracks. No picture shows one.
- **Step, bed over sleepers**: tracks that cross at different heights (Zürich: flyovers), or a track that the map holds twice.
- **Crossed sleepers**: one place at Zürich: a branch starts beside its parent in the map, so one sleeper of each stands at the start.
- **In the ground**: short places where a track passes under a bank. The 19 rows of Szeged are false: past about 1.5 km the check reads coarser land than the game draws, and the track is in full view there.

## 7. The builders

**Yard** (`solveYardTrackGraph`). Each siding leaves its parent by a switch of `clamp(10 m x |dx|, 42, 90)`. The switches of one throat follow each other with a gap of 6 m and stay 3 m clear of a platform. A terminus has one throat; its sidings end at the buffers. The yard bends with the line.

**Kit** (`buildKitTrackGraph`), in this order:

1. Snap each open end within 3 m to another track. The compiler simplifies at 2 m, so ends miss their switch.
2. Cut where a track runs on the game bed or leaves the kit radius. Drop open pieces under 30 m.
3. An end without a partner becomes a switch (within 40 m of a game track) or a dead end with a buffer stop.
4. Ease a switch onto the nearest game track. Find the join by inverting `placer.track()` (`shiftLateral`), never with `placer.line()`: at a terminus the two disagree by up to 56 m.
5. Set each flat surface to `kitFlatY`; beds on `ground.high` floated up to 2.5 m. Within 4 to 9 m of a game track the bed takes the rail height.
6. Snap the joints again: a switch can move its partner (York: 11 m).

Look at a join: `node scripts/probe-track-joins.mjs --url <dev server> --station <id> --shots FILE` ([`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md)). It waits for the kit and makes no sound.

## 8. Known traps

- A sleeper that stands on the bed looks like a plank on a slab. Keep `TRACK_BED_Y` 4 cm below `TRACK_SLEEPER_TOP_Y`, and leave the painted pattern out where solid sleepers stand (`paintedSleeperShare`).
- Metal of 0.85 on a rail head turns black in the shade of the train: little light comes from the sky map. The heads use 0.5 and a light colour.
- A rail head is 72 mm wide, so from 40 m up it is less than a pixel. A bright band between brown sides then mixes to the grey of the stones, and the rails vanish while the sleepers stay. A close picture does not show it. After a change of rail, ballast or sleeper colour run `node scripts/probe-far-rails.mjs`: it measures the rails from 20, 40 and 80 m up. From above, a real rail is a dark rusty line with a thin bright core.
- Shade beside a rail must not end with the solid sleepers: past 60 m it is all that parts the rail from the stones (`bedContactShade`).
- Fastened sleepers have about 200 triangles. The running lines use them within 230 m of the middle of the train, and the plain shape past that.
- Two beds over each other flicker. Lifting one by 1 cm only hides it from far away.
- On a reversing station the line has two branches. Ask for the branch, not only for the nearest point.
- Boston track is canted. A bed without the cant cuts the lower sleeper ends.
- The foot of the slope must reach the lowest of the three terrain rings, or the bed floats. The ground under the ballast stays below the crown (`trackCrownY`), or grass shows between the sleepers.
- Grass and yard plants need the new track lines too (`trackClearance.ts`).
- Where a kit rail meets the game rail, compare height and direction, not only position. A track that ends on the game track at an angle keeps that angle (`bendAtSwitch`).
- A track steeper than 1 : 4 against the line passes over or under it. Do not draw it level.
- Tracks that all stop on one line are the edge of the data. The `rails` command keeps the tracks near the real line out to 10.5 km (`railM`; Zürich 13.3 km, `--line-m`).
- A new kit field is missing in the game until `bakeGlb.mjs` lists it. Read a pack kit through `unpackKitRows`.
- The bake and the game must read one line height. The two lines of a reversing station keep one height for 1.17 km past the fold (`evaluateElevation`), or the land buries the yard.
- A measured line needs plan, rail height and ground that agree. Move the general land with the rail (`evaluateSurveyLift`), hide the general water below it (`lowM`), and carry bridges from rim to rim (`carryDecksOverCuttings`).
- Boston South keeps its old level ground (`LEVEL_APRON_KIT_IDS`): its paving was fitted to it.
- A picture from above hides steps. Look from the ground, the seat and the front, every 100 m of a yard.
- A pad of ballast can hide a hole in the land. Look at the land after you remove ground geometry.
- Tracks that meet have one height at the joint.
- The world position of the line changes on a jump and on a move of the origin. Compare `getRebaseVersion` and the pose before you reuse a tile.
- At a terminus the two branches run beside each other for up to 3.8 km (Szeged). Where they part, the second track of the travelled branch takes over in the same place (`sharedWay` in `secondTrack.ts`), so the rider always has two tracks. Without a survey, the other branch takes the height of the travelled one and ends there.
- Two pieces can each expect the other to draw a track. Check the drawn tracks, not the rule.
- A tunnel needs a floor from wall to wall, with its own corner points. Leave out the railway ground colour above a tunnel.
- A track can start in the middle of a segment of its neighbour. Split the neighbour there first.
- When a whole three.js buffer changes, list it as a range too, or old tracks stay in view.
- 3D sleepers of the running lines end 320 m from the middle of the train. A camera farther ahead sees none.
- A railway beside the line takes its height from the point cloud, with at most 3.5 % grade and one height where two tracks meet. Else it climbs onto a road deck over it. Where the land model covers it (under a wide bridge), `sideCuts.json` cuts the land. The cut comes last, after the banks of the streets. Flag 4 in a row draws a deck over water; flag 8 is a track on ground or on a bridge that a station kit or a baked model draws, so it gets no deck of its own.
- A street under or over a yard stops at the first track (`betweenTracks`).
- The check list measures along the axis of the stop, not along the line. On a curve the two differ.
- New tracks beside a finished line meet things made for an empty bank: deck ends, banks up to a deck, stairs, masts, railings, tunnel mouths. Look at each one, from the seat and from above.
- A railing beside the line has two builders: `buildLineBridges` in the bake and the guardrail in `RailwayContinuity`. Change both.
- The ground model has no roofs and no bridges. Over a cover or a street it gives the lower level, and the tracks sink. Take the roof (`coverRoof`), or the line height at an opening (`onBridge`).
- The inspector of the open line (`suspects.mjs --line`) does not look at rails and ballast. It tells you when a new or moved track meets something else: a wall, a street edge or the land. Run it after a change of a running line or its second track.
- A picture hides a pier that ends 1 m over the ground. Measure in the running game: the foot of each wall against the drawn land, a road or bed without an underside, a pier inside a track. Solid abutments and yard masts give false hits.
- Ballast down to low ground beside the line hangs as a thin sheet. A deck (`span`) or a retaining wall (`wall`) must carry it.
- `gl` and the kit placer count left of the train as positive. `lat` in crossings and trackside counts right as positive.
- Keep the old `trees` of the kit after a `kit` run that is only about tracks. Else thousands of trees move.
- A step at a switch comes from the levelling of the graph, not from the cuts. Do not tune `GRADE` or `MAX_CUT` in `trackCuts.mjs` for it.

## 9. Open gap: lines over water

At York, Paris, Beijing and Istanbul the line crosses water on a bank, not on a bridge. The input has no bridge there. Read the mapped bridges into the graph (track type "bridge"), report each crossing of water without one, and give the bed a clean end at both abutments.
