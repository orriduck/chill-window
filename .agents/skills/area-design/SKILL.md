---
name: area-design
description: The one method for building scenery - a station area and the line to the next stop. Order of work, proof, checks, and what may run in parallel. Load it before you build or improve a station, its surroundings or the open line, before you choose the next scenery task, and when you write an area card.
---

# Area design

One area is one station and the line to the next stop. This skill is the only method. The other skills say **how** to build one part. If one of them gives another order or another proof, this file wins.

**The test:** a new worker gets this skill and one area card, and delivers without a question about the method.

| You need | Read |
| --- | --- |
| The input of the area | Its card, from [`TEMPLATE.md`](../../../docs/landscape/areas/TEMPLATE.md). Filled example: [Zürich HB](../../../docs/landscape/areas/zurich-hb.md) |
| Pins, sources and faults of a known station | [`NOTES.md`](../../../docs/landscape/stations/NOTES.md) |
| Scripts, their order, and what is fixed to one place | [`TOOLS.md`](../../../docs/landscape/areas/TOOLS.md) |
| The checks before each PR | [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md) |
| Line, reversal, signals; yard and turnouts | [`railway-craft`](../railway-craft/SKILL.md); [`station-track`](../station-track/SKILL.md) |
| City, roads, water, packs | [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md) |
| Station building | [`station-craft`](../station-craft/SKILL.md) |
| Open line, forest, far land | [`en-route-scenery`](../en-route-scenery/SKILL.md) |
| Scoring; the look of a region | [`landscape-acceptance`](../landscape-acceptance/SKILL.md); [`LANDSCAPE_PLAN.md`](../../../docs/LANDSCAPE_PLAN.md) |

## Fixed decisions of the owner

- The line follows the real track. Never move a building to make room for the line: a building on the path is a track fault.
- Never lower the detail of anything near the camera. The player's train stays at full detail. Save cost far away or out of view.
- 45 fps is the cap and the target. At most 220 draw calls.
- One season model: date, latitude and height set leaves, grass and snow. No season or snow rule for one place.
- Limits are in [`AGENTS.md`](../../../AGENTS.md) and the CI scripts. A pack has at most 4 MB raw and 1.5 MB gzip.
- Look at Google Earth, videos and photos. Never copy them. Write each data source and its licence in `REFERENCES.md`.

## Round 0: look before you build

1. **Fix the line.** Print the traced line as lat/lon at 0, 5 and 10 km on both sides. Compare it with the map. A small error number is no proof: the tracer can follow the wrong branch well.
2. **Find a cab video of the same line.** Write down where the video and the game part. Beyond that point the video proves nothing.
3. **Ride the whole area in the game before the first fix.** Take the sheet of [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md) and run every check once. Look from above and from the seat. At a viaduct or a high bank, look from the street too: from the seat a viaduct is only a parapet.
4. **Make the strip list.** One row per 100 m to 3 km, then one per 500 m. For each side: ground height against the rail, what stands within 50 m, what crosses and at which level. A long bridge also needs its deck width, the pitch of its arches or piers, each street or river under it, and a photo from below.
5. **Fill the card.** Mark each input: have, missing, or not needed. Do not guess a missing input.

Heights come from a survey, not from map tags. A tag says that a road crosses. It often does not say if the road is above or below.

## Work packages

Do them in this order. Each one is one PR that can go live alone.

| Package | Input | Output | Done when |
| --- | --- | --- | --- |
| **A. Data** | Card, open data | Line, rail height, ground beside the line, tracks, roads | Line, rail height and ground agree, in one height datum |
| **B. Ground and tracks** | A | Yard, beds, ballast, grass | No track ends in the open, no bed floats, the open line keeps two tracks |
| **C. Roads and edges** | A, B | Bridges, cuttings, walls, fences | No road is pressed to rail height, no bare bank beside the seat |
| **D. Station building** | A, photos | Hall, front, platforms | Each front faces the right street |
| **E. Line to the next stop** | A, C | Open line, towns, horizon | The end of the city data cannot be seen, and the next stop is reached at its real height |

If D is good enough today, do B, C and E first. The rider sees the throat longer than the front. No rail survey: estimate the rail height from a fine ground model, where the rail lies on the ground, and from the surface model on bridges. Mark it as estimated. Then do C ([`TOOLS.md`](../../../docs/landscape/areas/TOOLS.md), "Rail height without a survey").

## Round n: one loop

1. Take the views of the card. Use the same camera, hour, date and weather each time.
2. List the gaps. Rank them by share of the picture × seconds in view.
3. Take the top gap. Do other stations have it? If yes, change the shared step. If no, change the data of this area. Never add code for one station.
4. When gaps tie: height and openness, ground and tracks, edges near the line, buildings, furniture.
5. Change one thing. Take the views again. Keep the change only if the view is closer to the real picture.
6. Stop after three rounds in one package, or after two rounds with no closer view. Report the gap that is left.

Two matched pictures per change are enough. Run the full scorer once, at the end of a package.

## Rules that Zürich and Innsbruck paid for

- **Take the real thing before you tune a copy.** The real houses took one script. A scatter of houses would need tuning for each town.
- **All layers read the same land.** Ground, forest, grass, houses, fences, water, fog and skyline use one source. The layer that does not is the visible edge.
- **Use a rule, not a list of places. Use a ratio, not a size.** "Falls more than 0.36 of its length" removes a house on a cliff. "Falls more than 5 m" also removed a real village.
- **A river needs its own bed.** A 75 m grid cannot hold one. Give a centre line, a width and a water level from the ground model, and cut the ground down to it.
- **Join two data sets by footprint, not by distance.** A distance rule drew houses twice at the seam.
- **Count things on the ground, not rows in the map.** One track that the map cuts into three ways is one track. Counted as three, it became a yard and took the grass of the open line.
- **A tool run can undo older work.** A new `kit` run once dropped the far mountains. Run the checks again after the **last** bake, not only after the change you looked at.

## Proof

- **Proven** is a picture or a number from a real run. A test with fakes or code reading is **inferred**: say so.
- "Old fault" needs a picture of the old build with the same camera and light. Say what you saw.
- Before and after differ in one change only: same date, hour and weather, both freshly baked.
- Every check in `CHECKS.md` passes after the last bake, or the PR body names the one that does not.
- 45 fps standing and moving, after an empty page ran at full rate on the same display. Display off: write **not run**.
- Count draw calls from the moving seat.
- A person who knows the place names it from the views without a caption.

The PR body has: top gap before, top gap after, rounds used, and measured and estimated values apart. Report pictures and scores in chat; commit none.

## What may run in parallel

| Together | One at a time |
| --- | --- |
| A and D of one area | B and C: both change `StationKitGeometry.ts`, `bakeGlb.mjs` and the pack size |
| Data and models of two areas | C and E: both change `WorldStreamer.ts` and `RailwayContinuity.ts` |
| Tests, type check and build, if the computer is free | Frame rate runs, GPU runs and merges |

- A shared code change lands first and alone. Look at two other areas before the merge. Check too if `boston-district.glb` changes: it is baked from shared kit code. After that, an area worker changes only data, card and models.
- Generated files (`src/generated/*`, packs) are never merged by hand: rebase and bake again.
- One worker: the PR raises the version in its last commit (`npm run version:bump`). More workers: leave the version alone; `npm run merge:pr` sets it at the merge.

## Learn

If a fault can come back, make it a test or a check. If two areas hit the same gap, make it a shared step. A fact about one station goes in `NOTES.md` or its card. Add no diary to any skill. Keep this file under 120 lines.
