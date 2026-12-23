---
name: track-tool
description: The one automatic tool for all railway track in Chill Window - rails, sleepers, ballast, switches and track ends from a connected graph of centre lines. Load before you add, change or judge any track bed, switch, siding, yard, throat or open line, and before you write code that draws a rail, a sleeper or ballast.
---

# Track tool

One input, one output, no exceptions: a station or a line gives the tool a graph, and the tool draws the track. Never draw a rail, a sleeper or ballast anywhere else, and never repair one station by hand. Change the tool.

Status: the tool lays every track of the game: the running lines, the station kits, the station yards and the Boston to Portland line. [`station-track`](../station-track/SKILL.md) describes the graph builders that feed the tool.

| File | Holds |
| --- | --- |
| `src/world/trackNetwork.ts` | The graph: shared bed, borders, heights at joints, sleepers |
| `src/world/trackSection.ts`, `trackMeshes.ts` | Dimensions; meshes from the laid pieces |
| `src/stations/trackSwitches.ts`, `turnoutHardware.ts` | Where a switch lies; blades, frog, check rails, drive |
| `src/world/lineTracks.ts` | The running lines around the train, in tiles of 60 m |
| `src/world/secondTrack.ts` | Where the running line has a second track, and how far it lies from the first |
| `src/world/lineJoins.ts` | Places where a track joins a running line |
| `src/world/trackBedPattern.ts` | Look of ballast and sleepers, near and far |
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
| Sleeper pitch | 0.60 m | [St. Pölten thesis, 4.1.3](https://phaidra.ustp.at/api/object/o:3903/download); US 19.5 in (0.495 m): [UP drawing 5015](https://www.up.com/emp/engineering/mapcontent/standards/track%20standard%20drawings/5015.pdf) |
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

**Ends.** Slab, tunnel, bridge and platform edge each have a square end piece. A dead end has a buffer stop. An edge that leaves the data must be out of view or covered.

**Textures.** Ballast follows the world position, so it has no seam. The stones have one real size (3 to 6 cm) on every bed. Where a stone gets smaller than a pixel, clumps of the same scan take over, so the bed stays rough and does not turn into sand. Rust lies beside the rails, oil between them, clean stones on the shoulder. Sleepers and rails follow the track. A change of ballast colour takes at least 20 m. Use only licensed sets that are in the repo or listed in `REFERENCES.md`.

**Ground.** The land beside a track, and between two tracks up to 18 m apart, is painted as grit by a map (`yardGround.ts`): 5.5 m from a side track, 3.6 m from the open line. Paving beside a line gets the same rough grain. It is not extra geometry, so it has no hard edge. Banks steeper than about 15 degrees keep their grass. Where the measured ground stands over a bed, `trackCuts.mjs` writes a cut into the `trackside` block. Run it again after a change of rails, ground or grades, then bake.

**Distance.** 3D sleepers fade to the bed pattern between 60 and 90 m. Never show less than that near the camera.

## 4. Where the shapes are made

Station tracks: on load, in a web worker, while the page builds the rest of the station. The pack holds centre lines only: the Zürich pack has about 100 KB gzip left and full shapes would not fit, and the position of the game line is known only on load. The bake runs the same code to check the result.

Running lines: while the train rides, about 1 ms per frame, 1 ms for a tile. The line is 44,771 km long, so it cannot be baked. A tile is laid again when a side track joins it, when the train passes the fold of a terminus, or when the origin of the line moves.

## 5. Limits

- 45 fps with a moving train on the target Mac, no frame above 50 ms from the tool.
- Pack 4 MB raw and 1,536 KB gzip. Initial JS 550 KB gzip.
- At most four draw calls per station for the tool: bed, ballast, rails and sleepers. Four more for the running lines.

## 6. Checks in the bake

`bake.mjs` lays the tracks of each station and looks at all places within 60 m of the line and 5 km of the stop.

| Check | Fails when |
| --- | --- |
| Crossed sleepers | Two sleepers cross |
| Step, hole | The bed has a step above 12 cm or a hole |
| Bed over sleepers | A bed stands over the sleepers of a track |
| In the ground | The land stands more than 0.42 m over the base of a track |
| End in the air | A dead end hangs more than 1.5 m over the land |

`trackAnchoring.test.ts` lays the running lines at every stop of the game and fails on a crossed sleeper, a step or a bed over a rail.

A fault that is not in `tools/station-packs/trackKnown.json` stops the bake. The list may get shorter, never longer. `node tools/station-packs/trackCheck.mjs` prints all faults in about 45 s; `--write` writes the list anew, so use it only after you have removed a fault.

Causes of the rows that are left:

- **Hole**: a gap of a few centimetres where three or more borders meet in a crossing of two tracks. No picture shows one.
- **Step, bed over sleepers**: tracks that cross at different heights (Zürich: flyovers), or a track that the map holds twice.
- **Crossed sleepers**: one place at Zürich: a branch starts beside its parent in the map, so one sleeper of each stands at the start.
- **In the ground**: short places where a track passes under a bank. The 19 rows of Szeged are false: past about 1.5 km the check reads coarser land than the game draws, and the track is in full view there.

## Next step: lines over water

At York, Paris, Beijing and Istanbul the line crosses water on a bank, not on a bridge. The input has no bridge there. Read the mapped bridges into the graph (track type "bridge"), report each crossing of water without one, and give the bed a clean end at both abutments.

## 7. Known traps

- Two beds drawn over each other flicker, and the sleepers of one stick out of the other. Lifting one bed by 1 cm only hides it from far away.
- A centre line simplified to 2 m misses its switch. Stitch the ends first (`kitTrackGraph.ts`).
- On a reversing station the line has two branches. Ask for the branch, not only for the nearest point.
- Boston track is canted. A bed without the cant cuts the lower sleeper ends.
- Terrain has three detail rings. The foot of the slope must reach the lowest one, or the bed floats.
- Grass and yard plants need the new track lines too (`trackClearance.ts`).
- The rail in a kit and the rail of the game line meet at the switch. Compare height and direction there, not only position.
- A picture from above hides steps. Look from the ground, from the seat and from the front too.
- A pad of ballast can hide a hole in the terrain. The pads at Zürich hid 90 m without land behind the return of the terminus. Look at the land itself after you remove ground geometry.
- Tracks that meet must have one height at the joint. A track that is levelled alone leaves sleepers in the air there.
- The world position of the line changes on a jump and on a recentre of the origin. Compare `getRebaseVersion` and the pose before you reuse a tile, or the track lies beside its place.
- At a terminus the two branches run beside each other: 0.9 km at Zürich, 2.8 km at Budapest, 3.8 km at Szeged. There the other branch is the right-hand track of the rider. Where the branches part, the second track of the travelled branch takes over in the same place (`sharedWay` in `secondTrack.ts`), so the rider always has two tracks. Without a survey, the other branch takes the height of the travelled one and is not drawn past that place, because the land follows the travelled branch.
- Two pieces can each expect the other to draw a track, and then nobody draws it. The test "draw both tracks of the branch that the train uses" looks at the drawn tracks, not at the rule.
- The bed ends at its own foot. A tunnel needs a floor from wall to wall, with its own corner points, or the light of the floor climbs the wall.
- The railway ground colour follows the line. Leave it out above a tunnel, or a brown strip lies on the grass.
- A track can start in the middle of a segment of its neighbour. Split the neighbour there first, then look for the places where the shape changes. Without this, 41 more small holes stood in the bed.
- three.js sends only the listed ranges of a buffer when there is one. When a whole buffer changes, list it as a range too. Without this, old tracks stayed in view after a move of the origin.
- 3D sleepers of the running lines end 320 m from the middle of the train. A test camera farther ahead sees none.
- A street that goes under or over a yard must stop at the first track (`betweenTracks`). A piece between two tracks shows as a grey plate.
- The place in the check list is measured along the axis of the stop, not along the line. On a curve the two differ.
