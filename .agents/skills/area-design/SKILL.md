---
name: area-design
description: The one method for building scenery - a station area and the line to the next stop. Order of work, proof, checks, and what may run in parallel. Load it before you build or improve a station, its surroundings or the open line, before you choose the next scenery task, and when you write an area card.
---

# Area design

One area is one station and the line to the next stop. This skill is the only method. The other skills say **how** to build one part. If one of them gives another order or another proof, this file wins.

**The test:** a new worker gets this skill, one area card and one brief, and delivers without a question.

| You need | Read |
| --- | --- |
| The input of the area | Its card, from [`TEMPLATE.md`](../../../docs/landscape/areas/TEMPLATE.md). Filled example: [Zürich HB](../../../docs/landscape/areas/zurich-hb.md) |
| Pins, sources and faults of a known station | [`NOTES.md`](../../../docs/landscape/stations/NOTES.md) |
| Scripts, their order, and what is fixed to one place | [`TOOLS.md`](../../../docs/landscape/areas/TOOLS.md) |
| The checks, and how to run them | [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md) |
| Work that is ready to start | Briefs: [lake-side seat](../../../docs/landscape/areas/brief-lake-seat.md), [Innsbruck, Salzburg and Sargans stations](../../../docs/landscape/areas/brief-alpine-stations.md), [Boston to Portland, the rest](../../../docs/landscape/areas/brief-boston-portland.md) |
| Line, reversal, signals; every track, yard and switch | [`railway-craft`](../railway-craft/SKILL.md); [`track-tool`](../track-tool/SKILL.md) |
| City, roads, water, packs; station building | [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md); [`station-craft`](../station-craft/SKILL.md) |
| Open line, forest, far land | [`en-route-scenery`](../en-route-scenery/SKILL.md) |
| Scoring; the look of a region | [`landscape-acceptance`](../landscape-acceptance/SKILL.md); [`LANDSCAPE_PLAN.md`](../../../docs/LANDSCAPE_PLAN.md) |

## Fixed decisions of the owner

- The line follows the real track. Never move a building to make room for the line: a building on the path is a track fault.
- Never lower the detail of anything near the camera. The player's train stays at full detail. Save cost far away or out of view.
- A steady 45 fps on a named machine decides. 220 draw calls is a guide: above it, look for the cause and let the frame rate decide.
- The first 150 m beside the train need cover: grass, fields, trees, fences. True ground alone looks empty (#511).
- One season model: date, latitude and height set leaves, grass and snow. No season or snow rule for one place.
- Limits are in [`AGENTS.md`](../../../AGENTS.md) and the CI scripts. A pack has at most 8 MB raw and 3 MB gzip.
- Look at Google Earth, videos and photos. Never copy them. Write each data source and its licence in `REFERENCES.md`.

## Round 0: look before you build

1. **Fix the line.** Print the traced line as lat/lon at 0, 5 and 10 km on both sides. Compare it with the map. A small error number is no proof: the tracer can follow the wrong branch well.
2. **Find a cab video of the same line.** Write down where the video and the game part. Beyond that point the video proves nothing.
3. **Ride the whole area in the game before the first fix**: step 2 of the loop below. Link the private grass library first ([`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md)).
4. **Make the strip list.** One row per 100 m to 3 km, then one per 500 m. For each side: ground height against the rail, what stands within 50 m, what crosses and at which level: one row for each street, motorway ramp, other railway and river that meets the line. A long bridge also needs its deck width, the pitch of its arches or piers, each street or river under it, and a photo from below.
5. **Fill the card.** Mark each input: have, missing, or not needed. Do not guess a missing input.

Heights come from a survey, not from map tags. A tag says that a road crosses. It often does not say if the road is above or below.

## Work packages

Do them in this order. Each one is one PR that can go live alone.

| Package | Input | Output | Done when |
| --- | --- | --- | --- |
| **A. Data** | Card, open data | Line, rail height, ground beside the line, tracks, roads | Line, rail height and ground agree, in one height datum |
| **B. Ground and tracks** | A | Yard, beds, ballast, grass | No track ends in the open, no bed floats, the line has the tracks of the map: two where it has two, and each junction and flyover |
| **C. Roads and edges** | A, B | Bridges, cuttings, walls, fences | Each crossing of the strip list stands at its level: deck, opening or level crossing. No street ends at the bed, no bare bank beside the seat |
| **D. Station building** | A, photos | Hall, front, platforms | Each front faces the right street |
| **E. Line to the next stop** | A, C | Open line, towns, horizon | The end of the city data cannot be seen, and the next stop is reached at its real height |

If D is good enough today, do B, C and E first. The rider sees the throat longer than the front. No rail survey: estimate the rail height from a fine ground model, where the rail lies on the ground, and from the surface model on bridges. Mark it as estimated. Then do C ([`TOOLS.md`](../../../docs/landscape/areas/TOOLS.md), "Rail height without a survey").

## The loop: make, look, list, sort, fix, prove

1. **Make.** Shared parts before single places. For many similar things (stops, houses, bridges), build three samples, put each beside its photo, correct the shared part, then build the rest. The 30 stops to Portland were made so (#513).
2. **Look.** Run the ride sweep of the whole stretch: above, front, left, right, every 50 m, and every 5 m at tunnel mouths, covers and bridges. Open each sheet. Then take stills from one real ride video at the same places, muted and paused. At a viaduct look from the street too.
3. **List all faults** before you fix one. Write place, side, and share of the picture x seconds in view. At a station `suspects.mjs` flags the odd places: compare each one with its satellite picture and write down what is really there before you change it ([`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md), "Suspect places").
4. **Sort by cause**, not by place. The first cause is the one with the largest share. When two tie: height and openness, ground and tracks, edges near the line, buildings, furniture.
5. **Fix the cause.** Do other stations have it? If yes, change the shared step and look at two other places. If no, change the data of this area. Never add code for one station, and never hide a fault by deleting a real thing.
6. **Prove.** Take the same places again on the built site: same date, hour and weather. Keep the change only if the picture is closer to the real one. Go to step 2 with the next cause.

**The loop ends** when a full sweep shows no fault that a rider sees from the seat, or after three rounds in one package, or after two rounds with no closer view. Report the gap that is left. A package is done only when its "done when" holds; a loop that ends on rounds leaves it open.

**Why a sweep.** At Zürich we judged pictures at fixed distances (#495 to #499). They missed the streets and walls inside four tunnel mouths, and a paved street over both tracks at 3.8 km. The owner met them on a ride, and the first sweep showed them all (#512). A later sweep showed a village in the lake at 22 km (#523).

## Which tests

| Test | When | Reason |
| --- | --- | --- |
| Ride sweep, before and after | Each PR that changes a picture: the changed stretch. Whole stretch at the start and the end of a package | Found what fixed pictures missed (#512, #520, #523) |
| Clearance check in the bake | Always: the bake runs it | Costs nothing extra and found old hits at 19 stations (#512) |
| Test groups, types, budgets, release, docs | Once, before the PR: `npm run test:areas`, or `verify:release` for all groups. While you work, only the test files of the code you touch | GitHub runs only `core` ([rule](../../../AGENTS.md#tests)). Data changes broke tests far away (#503, #505) |
| Frame rate on the moving train, machine named | Before the PR when you add geometry, material or draw calls | Four places had more than 220 draw calls (#497), and the number did not say if a rider sees it. The frame rate does (#517, #521) |
| Photo beside the picture | Each new building or structure type | The map gives an outline, not walls, roof or platform height (#513) |
| Two other places | Only when shared code changed | Gravel at Boston sank after a Zürich change (#493, repaired in #494) |
| Land without holes, along the line | Only when terrain or streaming code changed | #522 left holes far from the place it looked at (#524) |
| Three dates: summer, autumn, winter | Only when plants, ground cover or season code changed | Coloured leaves in December came from one timing value (#515) |
| Night | Only when lights, windows or tunnels changed | No PR from #493 to #524 reports a fault that only a night view showed |
| Horizon and city end | Only when `kit`, land or skyline data changed | A new `kit` run once dropped the mountains (Innsbruck card, point 11) |
| Full scorer | Once, at the end of a package | It ranks a finished area. No PR from #493 to #524 names a fault that it found |
| Pictures after a rebase | Only when the new commits touch the same files | A version change moves nothing. #523 looked again, because #522 changed its files |
| The same picture on dev server and built site | Never both: the built site counts | The dev server can show an old pack |
| All stations for a local change | Never | Compare the pack hashes: 37 of 39 were equal in #503 |
| Frame rate with the display off or the Mac loaded | Never | An empty page also ran at 19 fps (#494). Write "not run". A browser without a window on the real GPU works (#517) |

## Rules that Zürich and Innsbruck paid for

- **Take the real thing before you tune a copy.** Real tracks, land, houses and streets each took one script. Use them: `rails`, `legscape.py`, `LegTowns` with `legtowns.py`, `legRoads` with `legroads.py`, and `season.ts` ([`TOOLS.md`](../../../docs/landscape/areas/TOOLS.md), also for the rules for data).
- **All layers read the same land.** Ground, forest, grass, houses, fences, water, fog and skyline use one source. The layer that does not is the visible edge.
- **Use a rule, not a list of places. Use a ratio, not a size.** "Falls more than 0.36 of its length" removes a house on a cliff. "Falls more than 5 m" also removed a real village.
- **A tool run can undo older work.** Look again after the **last** bake, not only after the change you made.
- **Ask where a thing stands, not where it came from.** The bend of the game is not the bend of the map. A house with a map place far from the line can land in a lake or beside the track: read ground and water at its place in the game (#523).

## Proof

- **Proven** is a picture or a number from a real run. An old fault needs a picture of the old build. A test with fakes or code reading is **inferred**: say so.
- After a jump, houses and streets fade in for some seconds and grass comes last. Speckles in a sweep are this fade, not a fault (#523).
- The PR body has: top gap before, top gap after, rounds used, and measured and estimated values apart. Report pictures and scores in chat; commit none.

## What may run in parallel

| Together | One at a time |
| --- | --- |
| A and D of one area | B and C: both change `StationKitGeometry.ts`, `bakeGlb.mjs` and the pack size |
| Data and models of two areas | C and E: both change `WorldStreamer.ts` and `RailwayContinuity.ts` |
| Tests, type check and build, if the computer is free | Frame rate runs, GPU runs and merges |

- A shared code change lands first and alone. Look at two other areas before the merge. Check too if `boston-district.glb` changes: it is baked from shared kit code. After that, an area worker changes only data, card and models.
- Generated files (`src/generated/*`, packs) are never merged by hand: rebase and bake again.
- One worker: the PR raises the version in its last commit (`npm run version:bump`). More workers: leave the version alone; `npm run merge:pr` sets it at the merge.

## Open a station

- A finished station opens with one id in `src/world/openStations.ts`, next to an open one. A section needs two stations or more.
- `?stations=all` opens every station and restores the ride around the world. Use it to look at a closed station.
- The map line of a leg changes from generated to real by itself when `MEASURED_LINES` covers it. `node tools/world-map/build.mjs DIR` draws the lines again.
- Rail data: Overture Maps answers one small box at a time in seconds. One query for all boxes, or Overpass, takes too long. Keep each finished box on disk.
- Take all rails, not only `usage=main`: the station throats are missing there. Refuse a way that is over 1.4 times the length of the leg: it took another line.
- `vite preview` keeps the old `index.html` after a build. Restart it, or the page stays on the first picture.

## Learn

Tests follow the test rule in [`AGENTS.md`](../../../AGENTS.md). If two areas hit the same gap, make it a shared step. A fact about one station goes in `NOTES.md` or its card. Add no diary to any skill. Keep this file under 120 lines: replace text, do not add.
