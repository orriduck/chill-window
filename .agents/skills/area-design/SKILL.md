---
name: area-design
description: The order of work and the proof for one whole area - a station, the ride in and out of it, and the hand-over to the open country. Load it when you take an area card from docs/landscape/areas/, or when you write one.
---

# Area design

One area is one station and the ride on both sides, until the measured land ends. This skill holds only the **order** and the **proof**. The how-to stays in the skills of the table below.

**The test of this method:** a new worker gets this skill and one filled area card, and delivers without a question about the method.

| You need | Read |
| --- | --- |
| The input of the area | Its card in [`docs/landscape/areas/`](../../../docs/landscape/areas/TEMPLATE.md) |
| Scripts, inputs, outputs, and what is still fixed to one place | [`TOOLS.md`](../../../docs/landscape/areas/TOOLS.md) |
| The checks before each PR | [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md) |
| Line, tracks, turnouts, yard | [`station-track`](../station-track/SKILL.md), [`railway-craft`](../railway-craft/SKILL.md) |
| City, roads, ground of the kit | [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md) |
| Station building | [`station-craft`](../station-craft/SKILL.md) |
| Open line, forest, far land | [`en-route-scenery`](../en-route-scenery/SKILL.md) |
| Scoring | [`landscape-acceptance`](../landscape-acceptance/SKILL.md) |

## Round 0: look before you build

1. **Fix the line.** Print the traced line as lat/lon at 0, 5 and 10 km on both sides. Compare it with the map.
2. **Find a cab video of the same line.** Write down where the video and the game part. Beyond that point the video proves nothing.
3. **Ride the whole area in the game before the first fix.** Take the sheet of views from [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md). Look from above and from the seat.
4. **Make the strip list.** One row per 100 m to 3 km, then one per 500 m. For each side: height of the ground against the rail, what stands within 50 m, what crosses and at which level.
5. **Fill the card.** Mark each input: have, missing, or not needed. Do not guess a missing input.

Heights come from a survey, not from map tags. A map tag says that a road crosses. It often does not say if the road is above or below.

## Work packages

Do them in this order. Each one is one PR that can go live alone.

| Package | Input | Output | Done when |
| --- | --- | --- | --- |
| **A. Data** | Card, open data | Line, rail height, ground beside the line, tracks, roads | The three agree: line, rail height and ground |
| **B. Ground and tracks** | A | Yard, beds, ballast, grass | No track ends in the open, no bed floats |
| **C. Roads and edges** | A, B | Bridges, cuttings, walls, fences | No road is pressed to rail height, no bare bank beside the seat |
| **D. Station building** | A, photos | Hall, front, platforms | Each front faces the right street |
| **E. Hand-over** | A, C | Open line, towns, horizon | The end of the city data cannot be seen |

- A and D can run at the same time.
- B and C cannot. Both change `StationKitGeometry.ts`, `bakeGlb.mjs` and the pack size.
- C and E cannot. Both change `WorldStreamer.ts` and `RailwayContinuity.ts`.
- If D is good enough today, do B, C and E first. The rider sees the throat longer than the front.

## Round n: one loop

1. Take the views of the card. Use the same camera, hour and weather each time. Take them from the release build too.
2. List the gaps. Rank them by share of the picture × seconds in view.
3. Take the top gap. Ask first: do other stations have it? If yes, change the shared step. If no, change the data of this area.
4. When gaps tie, use this order: height and openness, ground and tracks, edges near the line, buildings, furniture.
5. Take the views again. Keep the change only if the view is closer to the real picture.
6. Stop after three rounds in one package, or after two rounds with no closer view. Report the gap that is left.

Two matched pictures per change are enough. Run the full scorer once, at the end of a package.

## Rules that Zürich paid for

- **Take the real thing before you tune a copy.** The real houses took one script. A scatter of houses would need tuning for each town.
- **All layers read the same land.** Ground, forest, grass, houses, fences, crags, water, fog and skyline must use one source. The layer that does not is the visible edge.
- **Use a rule, not a list of places.** A wall follows from ground height, houses and clearance. Then the next station gets it for free.
- **Use a ratio, not a size.** "Falls more than 0.36 of its length" removes a house on a cliff. "Falls more than 5 m" also removed a real village.
- **Join two data sets by footprint, not by distance.** A distance rule drew houses twice at the seam.
- **Say what you saw.** "Old fault" needs a picture of the release build. A test with fakes is not proof.

## Accept

- A person who knows the place names it from the views without a caption.
- Every check in [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md) passes, or the PR body names the one that does not.
- The PR body lists measured and estimated values apart.
- 45 fps, standing and moving, after an empty page ran at full rate on the same display. If the display is off, write **not run**.
- The budgets in [`AGENTS.md`](../../../AGENTS.md) hold. Count draw calls from the moving seat.

Each PR body has three lines: top gap before, top gap after, rounds used.

## Many areas at once

- A shared code change lands first and alone. Look at two other areas before the merge.
- After that, an area worker changes only the data, card and models of the area.
- Data and models run side by side. Frame rate runs and merges go one at a time.
- With one worker at a time, the PR raises the version in its last commit (`npm run version:bump`): the merge script finds the live site by its version. With more workers, the version is set at the merge.
- Files that collide: `StationKitGeometry.ts`, `bakeGlb.mjs`, `WorldStreamer.ts`, `src/generated/*`, `package.json`.

Surveyed rail height works behind a reversing station and on both sides of a through station ([`TOOLS.md`](../../../docs/landscape/areas/TOOLS.md), "Rail height at a through station").

## Learn

Add one row per area. If two areas hit the same gap, make it a shared step or a check, not a note. Keep this file under 120 lines.

| Area | PRs | Rounds | Top gap left | What the method missed |
| --- | --- | --- | --- | --- |
| Zürich HB to Sargans, 2026-12-23 | #493 to #499 | 25 | Gardens and small roads stop at the end of the kit | Nobody looked along the whole ride first. The reviewer found four faults that the worker had not seen ([`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md)). |

Rule to delete next, if the second area agrees: "one strip row per 100 m to 3 km". At Zürich the ground tiles gave the same answer faster.
