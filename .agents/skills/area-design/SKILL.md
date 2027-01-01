---
name: area-design
description: The one method for building scenery - a station area and the line to the next stop. Five rounds - collect the data, build it, refine it, find suspicious places, check them against a second source and fix them. Load it before you build or improve a station, its surroundings or the open line, before you choose the next scenery task, and when you write an area card.
---

# Area design

One area is one station and the line to the next stop. This skill is the only method and the only place for the order of work. The other skills say **how** to build one part.

**The test:** a new worker gets this skill, one area card and one brief, and delivers without a question.

```mermaid
flowchart LR
  R1[1 Collect] --> R2[2 Build] --> R3[3 Refine] --> R4[4 Find suspicious places] --> R5[5 Cross-check and fix]
  R5 -- a place is left --> R4
  R5 -- an input was wrong --> R1
  R5 -- list closed --> Open[Open the station]
  I([Inspector of the open line]) -. baseline .-> R2
  I -. after each pass .-> R3
  I -. ranked list .-> R4
  I -. nothing new .-> Open
```

| You need | Read |
| --- | --- |
| The input and the state of an area | Its card in [`docs/landscape/areas/`](../../../docs/landscape/areas), made from [`TEMPLATE.md`](../../../docs/landscape/areas/TEMPLATE.md). Filled example: [Zürich HB](../../../docs/landscape/areas/zurich-hb.md) |
| Swarm-ready `20 km × 5 km` corridor refinement pass (6 lenses) | [`corridor-segment-refine`](../corridor-segment-refine/SKILL.md), planner [`planSegments.mjs`](../../../tools/station-refs/planSegments.mjs), card [`docs/landscape/segments/TEMPLATE.md`](../../../docs/landscape/segments/TEMPLATE.md) |
| Desktop WINDOW review with shared photos, offline assignment and coverage gaps | [`DESKTOP_REVIEW.md`](../../../docs/landscape/DESKTOP_REVIEW.md) |
| Rounds 1 and 2: scripts, their order, traps of the data | [`TOOLS.md`](../../../docs/landscape/areas/TOOLS.md) |
| The inspector, and rounds 3 to 5: which check, when, and how to run it | [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md) |
| Pins, sources and faults of a known station | [`NOTES.md`](../../../docs/landscape/stations/NOTES.md) |
| Work that is ready to start | Briefs: [California Zephyr westward kickoff](../../../docs/landscape/areas/brief-california-zephyr.md), [lake-side seat](../../../docs/landscape/areas/brief-lake-seat.md), [Innsbruck, Salzburg and Sargans stations](../../../docs/landscape/areas/brief-alpine-stations.md), [Boston to Portland, the rest](../../../docs/landscape/areas/brief-boston-portland.md) |

**Who owns what.** Each fact about a part is in one skill.

| Part | Skill |
| --- | --- |
| Where the line runs, stops, reversals, signals, bridges and tunnels of the line | [`railway-craft`](../railway-craft/SKILL.md) |
| Every rail, sleeper, switch, yard and bed | [`track-tool`](../track-tool/SKILL.md) |
| City to 10 km: streets, road levels, houses, ground, station packs | [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md) |
| Station building, platforms, signs | [`station-craft`](../station-craft/SKILL.md) |
| Open line: land, forest, grass, horizon, regions; all water and shores | [`en-route-scenery`](../en-route-scenery/SKILL.md) |
| Look of a region | [`LANDSCAPE_PLAN.md`](../../../docs/LANDSCAPE_PLAN.md) |
| Trains, outside and inside | [`rolling-stock-craft`](../rolling-stock-craft/SKILL.md) |
| Score of a finished area or of a train | [`landscape-acceptance`](../landscape-acceptance/SKILL.md), [`train-acceptance`](../train-acceptance/SKILL.md) |

## One command runs in every round

```sh
node tools/station-refs/runLeg.mjs <west>-<east> --base origin/main --look 8                               # checks, faults with a level, what is new, pictures
node tools/station-refs/runLeg.mjs <west>-<east> --profile PROFILE.json.gz --extract REGION.osm.pbf       # bakes the map data first
```

It bakes the leg if you give it the data, runs `verifyPass1.mjs`, the rail heights and the inspector, and gives each fault a level: **P0, P1 or P2**. The levels and all fault classes that we know are in one file, [`faults.mjs`](../../../tools/station-refs/lib/faults.mjs) (`runLeg.mjs --faults` prints the table). No skill repeats them. The report has the place, the size and the reason of each row. Details: [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md), "The inspector of the open line".

| When | Go on when |
| --- | --- |
| **Before the first change**, on fresh `main` | You have the baseline counts of each leg you will touch |
| **Round 2, after each package** | No blocking P0/P1 or worsened row |
| **Round 3, before and after each pass** | The class you worked on went down; no row worsened (`fresh` = `added` ∪ `worsened`) |
| **Rounds 4 and 5**, after each fix and the last bake | Zero current P0/P1 (including unresolved `needs-review`) and zero worsened rows |
| **Before the PR is ready**, with `--base origin/main` | It ends with `0`. The comparison table is in the PR text |

- **PR #676 blocking semantics:** `diff.json` lists `added`, `gone`, `worsened`, and `fresh` (`added` ∪ `worsened`). **Current P0/P1 rows always block** — including unchanged baseline rows and unresolved `needs-review` rows — and **any worsened row blocks, even within P2**. A likely false positive keeps its measured severity and review reason; the tool never auto-waives it. Pass-1 always runs full-leg `strict: true` (dep/arr 5 km, landmark ±1 km, highway ±0.5 km), even when `--from`/`--to` limits the comparison table.
- **Faults & scope:** New fault classes go into `faults.mjs` (fix in builder first, else check; skill text last). One-line data: that leg. Station kit/ground/rail height: both adjacent legs. Shared code: `--line all`. Fix top-down by root cause; inspect rows, not counts alone. Add new stations to `openStations.ts` first (the tool reads open legs only).
- **Not measured by `runLeg.mjs`:** trees, landmark models, masts, signals, signs, rails/ballast, station kit geometry, paint, and real-world accuracy (compared only against our own data). Rounds 4–5 and the visual gate cover those.

## Fixed decisions of the owner

- The line follows the real track. Never move a building to make room for the line: a building on the path is a track fault.
- No leg opens on a made-up line or height.
- Never lower the detail of anything near the camera. Save cost far away or out of view.
- **Levels and ground type come first**, detail after: [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md#levels-and-ground-first).
- **Road markings are on hold** (owner, 2027-01-01). No agent draws or extends road markings until the owner starts that work again.
- **One rule for detail in the whole game.** What is shown, and how finely, depends only on the distance from the active camera. It does not depend on the name of the view or on the position of the train. Check it from the seat, the chase view and the high view. The code does not follow this everywhere yet: the rails still have one rule for the window and one for outside (`RAIL_DISTANCE_WINDOW` and `RAIL_DISTANCE_OUTSIDE` in `src/world/trackBedPattern.ts`).
- **Each scenery PR shows rider views** before and after: [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md#rider-views-before-and-after).
- A steady 45 fps on a named machine decides. Draw calls and triangles only help to find a cause.
- The first 150 m beside the train need cover: grass, fields, trees, fences. True ground alone looks empty (#511).
- One season model: date, latitude and height set leaves, grass and snow. No rule for one place.
- The train goes through an open stop without a turn, a jump or a rebuild (#566).
- Look at Google Earth, satellite pictures, videos and photos. Never copy them. Write each data source and its licence in `REFERENCES.md`.
- Limits are in [`AGENTS.md`](../../../AGENTS.md) and [`ASSET_LOADING.md`](../../../docs/ASSET_LOADING.md): shared files, files of one leg, one station pack.

## Round 1: collect the data

**Input:** station id, next stop, and area card. **Tools:** `npm run refs:stations -- <step>`, `openline.py`, `legscape.py`, `legtowns.py`, `legcrossings.py`, `legroads.py`, `lines.mjs` ([`TOOLS.md`](../../../docs/landscape/areas/TOOLS.md)).

1. **Fix the line:** Trace real tracks; verify lat/lon at 0, 5, 10 km both sides and length vs real rail distance.
2. **Height datum:** Rail and ground in one datum (LiDAR class 2/17 where available; else DEM marked **estimated**, no hand-entered heights). Run `npm run check:heights` (`-- --fetch` for new/moved lines).
3. **Map data:** Tracks, streets (`lanes`, `oneway`, `surface`, crossings), houses (`building:material`, `building:colour`, `roof:shape`), water/coastlines, bridges (`bridge:structure`/`material`), land cover.
4. **References:** Cab video, station photos, aerial views bound to km/side/valid span (near `0–150 m`, mid `150–600 m`, far `600 m–2 km` / `2–10.5 km` SDF).
5. **Strip list & card:** One row per 100 m to 3 km, then per 500 m (sides, crossings, levels; start from [issue #574](https://github.com/orriduck/chill-window/issues/574) for NY→Vancouver). Mark every input (`have`/`missing`/`not needed`) and value (`measured`/`mapped`/`estimated`).

**"Not in the map" requires proof** ([`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md), "What does the map hold here"); log the query in the card. **Stop when** line, rail height, and ground agree, `check:heights` is `ok`, and every input is marked.

## Round 2: build it

**Input:** the card, and the baseline of the inspector. Take pictures of its worst places (`--each 1 --sheet`) and of your views as "before".

**Steps.** Do the packages in this order. Each one is one PR that can go live alone. Place first, look later: put each thing at its real place, level and count, with the shared parts. Tune nothing yet.

| Package | Needs | Output | Done when |
| --- | --- | --- | --- |
| **A. Data** | Open data | Round 1 | Round 1 may stop |
| **B. Ground and tracks** | A | Yard, beds, ballast, grass, water | No track ends in the open, no bed floats, the line has the tracks of the map: two where it has two, and each junction and flyover |
| **C. Roads and edges** | A, B | Bridges, cuttings, walls, fences | Each crossing of the strip list stands at its level: deck, opening or level crossing. The inspector has no new `street-*`, `bridge-*` or `land-*` row. The eye finds no wrong side, missing deck or double copy: the tool cannot see these. Meet the build-time baseline below (outer-curb signals, crossings, `BRIDGE=128`); leave deep polish, photo calibration and edge cases for round 3 |
| **D. Station building** | A, photos | Hall, front, platforms | Each front faces the right street |
| **E. Line to the next stop** | A, C | Open line, towns, horizon | The inspector has a verdict for the worst 20 rows of the leg. The end of the city data cannot be seen, the next stop is reached at its real height, and the 2 km seam between 3D streets and painted streets shows no break |

- If D is good enough today, do B, C and E first. The rider sees the throat longer than the front.
- **Take the real thing before you tune a copy.** Real tracks, land, houses and streets each took one script.
- **All layers read the same land.** Ground, forest, grass, houses, fences, water, fog and skyline use one source. The layer that does not is the visible edge.
- **Use a rule, not a list of places. Use a ratio, not a size.** "Falls more than 0.36 of its length" removes a house on a cliff. "Falls more than 5 m" also removed a real village.
- **One model for each place and each thing.** When the new model stands, take the old one out in the same PR. The Columbus Avenue bridge showed twice (#568).

**Tools:** the skill of each part, then `npm run packs:bake` and `npm run build`.

**Output:** one PR for each package, with a bake that passes.

### Pass-1 Single-Shot Flow + 4-Quadrant Full-Frame Visual Gate (v3)

1. **Leg settings:** `runLeg.mjs` lists missing fields in `tools/station-refs/lines/<west>-<east>.json`.
2. **Hero and landmarks:** Station hero GLB (`tools/asset-studio/`), leg landmark GLBs (`tools/asset-studio/build-leg-landmarks.mjs`), and photo-backed [`station-signage`](../station-signage/SKILL.md).
3. **Run `runLeg.mjs`** until zero blocking P0/P1, unresolved `needs-review`, or worsened rows remain (settings, materials, bearings, tunnel covers, heights, imports, streets, bridges, motorways, land, houses).
4. **Run the 4-Quadrant Full-Frame Visual Gate** (canonical rules: [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md#before-you-trust-a-picture)): verify real-world satellite/photo ref **before** editing roads/interchanges, capture `13:00`/`18:36`/`21:18` + moving `INTERIOR`/`WINDOW` (dep/arr `2.5 km`, landmarks `±1 km`, bird's-eye + close-up for touched interchanges/approaches), `kit.reveal >= 0.99`, under `/tmp/<task>/`, **no "better than before" PASS**.

**Stop when** package "Done when" holds, `runLeg.mjs` exits `0`, and the visual gate is clean. Leave deep polish and edge cases for round 3 and `corridor-segment-refine`.

## Round 3: refine it

**Input:** a built package, photos, and a fresh `runLeg.mjs` / inspector list. **Tools:** [`scene-toolkit`](../scene-toolkit/SKILL.md) for each place you touch, `runLeg.mjs`, `suspects.mjs --line`, `probe-track-joins.mjs`, `probe-station-hero.mjs` ([`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md)).

1. **[Levels and ground first](../../../docs/landscape/areas/CHECKS.md#levels-and-ground-first).** Then ref first, then list: run `npm run scene -- all <leg> --at KM` **before** editing any road, highway, bridgehead, ramp, or interchange. Gather geometry faults from `runLeg.mjs` / inspector; use `npm run scene -- scan` for city ends (50 m to 11 km), tunnel mouths (5 m), open line (5 km), and viaduct street views, plus paused/muted cab-video stills.
2. **Sort by cause & fix root:** Train/rail blockers first, then largest visual share (height/openness → ground/tracks → edges → buildings → furniture). Fix shared builders across two other places; never hard-code one station or delete real objects.
3. **Corridor detail & assets:** Refine the five detail bars in [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md) §12 (bridge materials, outer-curb signals, interchange levels, building facades). Classify assets as **Shared** or **Leg** within [`ASSET_LOADING.md`](../../../docs/ASSET_LOADING.md), preserving dwell/throat preload buffer.
4. **Prove:** Recapture before/after with identical date, hour, and weather. For repeated types, test three samples beside photos before scaling.

**Output:** before/after counts, pictures, top gap left, and pass count in chat and PR. **Stop when** `runLeg.mjs` has no worsened/blocking rows and no rider-visible sweep fault remains (or after 3 passes / 2 non-improving passes, leaving package open).

## Round 4: find suspicious places

Change nothing; build the list after a fresh bake and build.

1. **Automated lists (no GPU):** Run `node tools/station-refs/runLeg.mjs <west>-<east>` (full-leg `strict: true` Pass-1 + open-line inspector) and `node tools/station-refs/suspects.mjs <id>` (station 3 km).
2. **Manual & area checks:** Execute every applicable row of [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md) ("Which checks", §0–12): bake clearance/track checks (`trackCheck.mjs`), `npm run audit:loop -- --leg <first>`, `npm run check:heights`, `corridorCheck.mjs --levels` (where LiDAR exists), `npm run check:budgets`, landmarks/masts/signals/signs by eye, data-end seams, horizon low-angle count, Itinerary label check, and through-stop rides (`seamlessRide.test.ts`).
3. **One cruise audit (noon + low sun):** Run the dep/arr 2-min + landmark `±1 km` visual gate (ref: [`landscape-acceptance`](../landscape-acceptance/SKILL.md) §4c) and `npm run verify:route-stability` on the same build.

**Output:** "Suspicious places" table in the area card (worst 20 rows, worst 3 per kind via `--each 3 --limit 60`, plus eye findings; no verdict yet). **Stop when** every applicable check ran once on this build in both lights.

## Round 5: cross-check and fix

For each row in round 4, top down:

1. **Stand at it** (`--open N` or `--sheet`) and locate the source object by km/side (pre-Boston lat/lon can be ~100 m off).
2. **Ask an independent second source** (two OSM layers are one source): satellite/aerial + map query for existence/shape; LiDAR/DEM/cab video/street photo for level; side photo for arch/hanging bridges; operator timetable/federal rail map for trace; published survey for numbers (>5 % gap stays open).
3. **Verdict & root fix:** Mark `right as drawn`, `wrong map data`, `our step is wrong`, or `not decided`. Fix shared builders first, then data; shorten `clearanceKnown.json` / `trackKnown.json` (never add entries). Two or more rows with one root become one pattern fix.
4. **Prove:** Re-run `runLeg.mjs <west>-<east> --base origin/main` (all legs for shared code) and recapture after the **last** bake.

**Output:** verdict, second source, and result per card row (`not decided` under PR "Caveats"). **Stop when** every row has a verdict, `runLeg.mjs` exits `0` (zero blocking P0/P1, `needs-review`, or worsened rows), and no `thing-in-train` or `land-over-rail` remains (or 3 passes).

## Proof

- **Proven** is a picture or a number from a real run. An old fault needs a picture of the old build. A test with fakes or code reading is **inferred**: say so.
- Which checks a PR needs, and which are red on `main` today: [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md), "Which checks".
- The PR text has: the counts of the inspector for each leg you touched (before, after, new, gone) with a verdict for each new row, top gap before, top gap after, passes used, places found and their verdicts, and measured, mapped and estimated values apart. Report pictures and scores in chat; commit none.
- At the end of a package, run the full scorer once ([`landscape-acceptance`](../landscape-acceptance/SKILL.md)).

## Open a station

- A finished station opens with one id in `src/world/openStations.ts`, next to an open one. A section needs two stations or more. `?stations=all` opens every station: use it to look at a closed one.
- Before you open it: rounds 1 to 5 are closed for the station **and** its leg, the inspector has no `thing-in-train` and no `land-over-rail` on the legs of both sides, the leg is solid on the Itinerary and has a row with `ok` in `npm run check:heights`, and the ride goes through both of its stops.
- The map draws a leg as real when `MEASURED_LINES` holds a line file with both stations. `node tools/world-map/build.mjs DIR` draws the lines again. Look at the result.

## What may run in parallel

| Together | One at a time |
| --- | --- |
| A and D of one area | B and C: both change `StationKitGeometry.ts`, `bakeGlb.mjs` and the pack size |
| Data and models of two areas | C and E: both change `WorldStreamer.ts` and `RailwayContinuity.ts` |
| Tests, type check and build, if the computer is free | Frame rate runs and merges. The inspector takes 60 % of the processor: give it `--jobs 3` beside other work |

- A shared code change lands first and alone. Look at two other areas before the merge. After that, an area worker changes only data, card and models.
- `boston-district.glb` is baked from shared kit code and from the rail height. After a change of either, run `node tools/station-refs/boston-entry/bake.mjs` and look at Boston South.
- Generated files (`src/generated/*`, packs) are never merged by hand: rebase and bake again.
- **Version bumps (`major.feature.openStations.patch`):** Opening a station sets `<openStations>` to match `OPEN_STATION_COUNT` and resets `<patch>` to `0`: `npm run version:bump -- --to <major>.<feature>.<openStations>.0`, then `npm run docs:sync`. Patch PRs use `npm run version:bump` (single worker) or let `npm run merge:pr` bump at merge (parallel workers).

## Learn

A fact about one station goes in `NOTES.md` or its card. A trap of a script goes in `TOOLS.md`, a fault that can come back in `CHECKS.md`, a rule for one part in the skill of that part. If two areas hit the same gap, make it a shared step. Add no diary to any skill, and replace text rather than add it. Tests follow the test rule in [`AGENTS.md`](../../../AGENTS.md#tests).
