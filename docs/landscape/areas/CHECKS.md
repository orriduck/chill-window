# Checks

How to look, how to find suspicious places and how to check them: the commands of rounds 3 to 5 of [`area-design`](../../../.agents/skills/area-design/SKILL.md). Each check comes from a fault that the reviewer saw, or that the worker saw late. A check that passed before the last bake proves nothing: at Innsbruck a later `kit` run opened the horizon again.

## Which checks

| Check | When | Reason |
| --- | --- | --- |
| **All checks of a leg: `node tools/station-refs/runLeg.mjs <west>-<east> [--base REF]`**, 10 s to 1 min | Every PR that adds or changes a leg, land, streets, bridges, rivers or houses | One report: settings, hero materials, bearings, tunnel covers, height data, imports (`verifyPass1.mjs`), rail heights and the inspector. Each fault has a level, P0 to P2 ([`faults.mjs`](../../../tools/station-refs/lib/faults.mjs)) |
| **4-Quadrant Full-Frame Visual Gate (dep/arr 2-min + landmark `±1 km` + `cls <= 1` + moving `INTERIOR`)** | Every leg/corridor initial implementation, refinement, and verification PR | Verify real-world satellite/aerial + photo ref **before** editing roads/interchanges; capture bird's-eye + road-level close-ups + tri-light + moving `INTERIOR`/`WINDOW`, scanning all 4 quadrants with **no "better than before" PASS**. Full rules: [Before you trust a picture](#before-you-trust-a-picture) |
| **Levels and ground type: `npm run scene -- layers`, then `runLeg.mjs --levels`** | First on each stretch, before any detail, and again before the PR | [Levels and ground first](#levels-and-ground-first) |
| **Rider views: seat, chase and high, before and after** | Each scenery PR | [Rider views before and after](#rider-views-before-and-after) |
| Ride sweep, before and after | Each PR that changes a picture: the changed stretch. At the end of a package the city end of the leg, tunnel mouths, covers and one place each 5 km. For geometry of the open line take the sheets of the inspector | Found what fixed pictures missed: four tunnel mouths and a paved street over the tracks at Zürich (#512), a village in the lake (#523) |
| **The inspector of the open line**, 50 s for all legs, 5 to 20 s for one | Each PR that changes land, streets, bridges, rivers, houses, a kit or a line: before the first change, after each package and pass, and on the last commit. Not for models, trees, signals or paint: it does not see them | A bridge wall stood across the rails between Boston and Portland, and nobody had looked there (#596) |
| Real side, order and level of roads, decks and water, against map, photo and LiDAR | End of round 2 (packages C and E), before round 3 | The inspector compares the game with its own data only |
| Corridor detail checks (bridges, markings, signals, levels, facades) | Round 3–4 when refining a station or approach | Covers bridge material mismatch, stray markings, mis-placed signals, interchange steps/clearances, and flat/repetitive facades |
| Asset class & departure buffer | When adding materials, facade atlases, or changing dwell/departure speed | Ensures Shared/Leg caps ([`ASSET_LOADING.md`](../../ASSET_LOADING.md)) and smooth preload/compile during dwell + slow throat exit |
| Suspicious places of a station, rounds 4 and 5 | After each bake that changes data or shared code | Streets ran into the water and nobody had asked the map (#571, #573) |
| Rails from above: `node scripts/probe-far-rails.mjs`, 40 s, needs `npm run build` | Each change of the look of rails, sleepers or ballast, or of a distance rule for them | New rails looked right from the seat and were gone from 40 m up (#884, #886) |
| Real heights: `npm run check:heights`, 3 s | Rounds 1 and 4, each change of a line, and before a station opens | The line to Portland was level for 311 km. The owner found it, no test did |
| Clearance and tracks in the bake | Always: the bake runs them | Cost nothing extra and found old hits at 19 stations (#512) |
| Test groups, types, budgets, release, docs | Once, before the PR: `npm run test:areas`, then `npm run verify:release -- --ci`. While you work, only the test files of the code you touch | GitHub runs only `core` ([rule](../../../AGENTS.md#tests)). Data changes broke tests far away (#503, #505) |
| Frame rate on the moving train, machine named | Before the PR when you add geometry, material or draw calls | The number of draw calls did not say if a rider sees it. The frame rate does (#517, #521) |
| Ride through the stops, both ways | When you change a stop, a line, a rail height or streaming | At Boston South the train turned round and the station went away for 1 s (#566) |
| Photo beside the picture | Each new building or structure type | The map gives an outline, not walls, roof or platform height (#513) |
| Two other places | Only when shared code changed | Gravel at Boston sank after a Zürich change (#493, repaired in #494) |
| Land without holes, along the line | Only when terrain or streaming code changed | #522 left holes far from the place it looked at (#524) |
| Three dates: summer, autumn, winter | Only when plants, ground cover or season code changed | Coloured leaves in December came from one timing value (#515) |
| Night | Only when lights, windows or tunnels changed | |
| Horizon and city end | Only when `kit`, land or skyline data changed | A new `kit` run once dropped the mountains |
| Full scorer | Once, at the end of a package | It ranks a finished area. It rarely names a new fault |
| Pictures after a rebase | Only when the new commits touch the same files | A version change moves nothing |
| The same picture on dev server and built site | Never both: the built site counts | The dev server can show an old pack |
| All stations for a local change | Never | Compare the pack hashes: 37 of 39 were equal in #503 |
| Frame rate with the display off or the Mac loaded | Never | An empty page also ran at 19 fps (#494). Write "not run". A browser without a window on the real GPU works (#517) |

### Red on `main`

These end with an error on `main` too (`audit:loop` seen 2026-12-25, the others 2026-12-24):

- `verify:visual`, `verify:player` and `verify:regions`. Their limits of 220 draw calls and 850,000 triangles are older than the decision that the frame rate decides, and some reference pictures are old.
- `audit:loop` on the leg from Zürich to Sargans: six paths that climb or turn beside the line, at 10.8, 27.1, 31.4, 66.9 (two) and 73.6 km. The ground at the edge of the bed is less than 1.5 m under the rail there.
- `audit:loop` from Poughkeepsie to New York Penn: ten places under the city from 109.1 km on, "tunnel cover -6.72 m". From New York Penn to New Haven: two bridges at 10.2 km, less than 1.5 m free. The legs from Syracuse, Albany, New Haven and Providence pass. The ride past Boston South has a route of its own, which this script does not know.
- **Non-`core` Vitest baseline failures (seen 2026-12-26 on #675/#676/#677, 7 assertions):** `src/__tests__/land/horizonBands.test.ts` (1, Osceola skyline), `src/__tests__/stations/portlandStations.test.ts` (3, triangle caps), `src/__tests__/ui/worldMapData.test.ts` (1, Osceola map offset), `src/__tests__/track/providenceBoston.test.ts` (1, bridge clearance), and `src/__tests__/track/realTrack.test.ts` (1, Lincoln track alignment). Parallel-load timeouts in `roadMetrics`, `cityCutting`, `legHeights`, `mappedDecks`, and `throughStation` pass when re-run serially.

So `npm run verify:release` without `-- --ci` stops at the first of them and skips the rest. Run `-- --ci`, then run each browser check that your change needs on its own, on `main` and on your branch. Report only what is new, and the numbers that got worse.

## Levels and ground first

A stretch first gets two basics right. Detail comes after.

1. **Levels:** where roads, rails, ramps and paths cross, which one is on top and by how much.
2. **Ground:** what each piece of land is: road, other paved ground, green land, water or a building plot.

```sh
npm run build
npm run scene -- layers <leg> --from KM --to KM --out DIR        # the game against the map, the measured heights and the open photo
node tools/station-refs/runLeg.mjs <west>-<east> --levels DIR    # each wrong place with its km, in the report of the leg
```

- List each place as right, wrong or **not sure**. It is not sure when the sources do not agree. Do not guess it.
- Put the three counts, before and after, in the PR.
- How the check reads a place, and where it has measured heights: [`scene-toolkit`](../../../.agents/skills/scene-toolkit/SKILL.md#levels-and-ground).

## One sheet of views

```sh
npm run build
npx vite --port 5297 --host 127.0.0.1 --strictPort &
node scripts/probe-track-joins.mjs --url http://127.0.0.1:5297/ --station <id> --shots shots.json --label today
```

The sheet is `.verify/track-joins/<id>/today-shots.jpg`. Twelve views take about 40 seconds. The script needs the dev server: with a preview build it fails and leaves its server running on port 4233. Stop your servers at the end.

Run `node tools/station-packs/bake.mjs` after each change of a kit or a pack tool. `npx vite` does not do it, and then the picture shows the old pack.

`at` is metres from the stop. At a terminus the line folds at the stop, so "along" and "left" can turn round there: use a view at 1 km for a compass direction. `left` is positive to the left of the train. A first `shots.json`:

```json
[
  { "at": -11600, "hour": 13, "label": "-11.6 km", "position": { "along": -60, "left": -22, "up": 45 }, "lookAt": { "along": 140, "left": 30, "up": -5 }, "fov": 70 },
  { "at": 0, "hour": 13, "label": "horizon left", "position": { "along": 0, "left": 15, "up": 25 }, "lookAt": { "along": 0, "left": 200, "up": 25 }, "fov": 90 },
  { "at": 0, "hour": 13, "label": "slopes", "position": { "along": -200, "left": 0, "up": 400 }, "lookAt": { "along": 600, "left": 300, "up": 0 }, "fov": 80 }
]
```

Repeat the first view at -10, -6, -3, -1, -0.4, 0.4, 1, 3, 6, 10 and 11.6 km. The camera stays outside. Look from the seat in the game as well.

### Rider views before and after

Each scenery PR shows the changed places as a rider sees them: **seat (left and right), chase and high view**, main beside the PR, same date, hour and weather. A map from above alone is not enough. In PR #916 the counts were good, but the seat view still showed a second deck under a bridge and a loose piece of wall.

Take the pictures with `npm run scene -- scan <leg> --from KM --to KM --views left,right,chase,high`, and for main from a second worktree. Link them in the PR; do not commit them to `main`.

### Before you trust a picture

- **Run `runLeg.mjs` first.** A picture of a leg with a P0 shows a fault that the report has already.
- **4-Quadrant Full-Frame Visual Gate (dep/arr 2-min + landmark `±1 km` + tri-light + moving `INTERIOR`).** First verify real-world **satellite/aerial layout and photo references BEFORE** editing or rebaking any road, highway, bridgehead, ramp, or complex interchange (never guess or patch blind from `suspects` numbers alone). Capture **first 2 min after departure (`0..+2.5 km`)**, **last 2 min approaching arrival (`-2.5..0 km`)**, **every landmark bridge (`±1 km`)**, and **both (a) a bird's-eye top-down overview (ramp/deck connectivity) and (b) a tight road-level close-up** for every touched complex interchange, traffic circle, or bridgehead, plus **1–2 dense town/station road intersections**, at `13:00` midday, `18:36` golden hour, `21:18` dusk/night, and **moving `INTERIOR` / seated `WINDOW` progression** (never exterior stills alone; check pop-ins, window shadows/spills, eye-height clipping/floating, and smooth motion) with `0` console/page errors, `kit.reveal >= 0.99`, saved strictly under `/tmp/<task>/`. Scan **all 4 quadrants + edges** (never the center subject alone) with **no "better than before" PASS**: any visible stub road plunging into a wall, kinked/floating guardrail, colliding/stacked masonry retaining walls, hollow tented deck, unnatural roller-coaster hump, missing ramp, twisted deck, broken/cut-off street, floating slab/wing/pier, broken curb, buried signal pole, water/track clipping, or stretched masonry UV anywhere in frame is an automatic **FAIL**, even if pre-existing or if `suspects` counts dropped (**never mark `PASS (non-blocking)`**).
- **Same light.** Keep `hour` and `--date` equal in both sheets. Two sheets with different dates had another sun and another grass.
- **Same state.** Bake both sides new. A forced bake of one station can leave an old cache entry: compare the hash of the served pack.
- **The train moves with the camera.** At a terminus the train can stay at the stop for `at` near 0. If two views look the same, move the camera with `along`.
- **The view moves.** A frozen view passes the frame rate, draw call and blank tests. Check that the pictures differ from each other.
- **Restart** `vite preview` after each build or bake: it keeps the old page and the old pack list, and new files give 404. Never bake or change the branch while a picture run uses the folder. Use a second worktree for "before". `vite preview --outDir <old build>` does not work for "before": for an address with `?mute=1` it sends the page of `dist`. Serve the old build with `python3 -m http.server -d <old build>`.
- Do not write `&` in a label: the sheet fails.
- **Delete the old sheet first.** When the script stops early, the old picture stays and looks like a new one. Read `errors=0` in the last line.

## Suspicious places of a station

*Fault:* streets ran into the water, bridges ended in the air and a harbour was a lawn. We guessed at the cause without the map.

```sh
node tools/station-refs/suspects.mjs <id>                                    # the list, in seconds
npm run build                                                                # the pictures need the built site
node tools/station-refs/suspects.mjs <id> --kind bridge-on-water --limit 6 --sheet /tmp/suspects/<id>
```

1. **List.** Seven kinds: `street-in-water`, `ends-in-water`, `bridge-end`, `bridge-on-water`, `house-in-water`, `house-on-street`, `large-building`. Each row has metres along and left of the stop, lat/lon and what it is. `--reach` changes the 3 km. A flag is a question, not a fault: `bridge-on-water` lists every bridge over water.
2. **Look.** `--sheet` puts three pictures side by side: the game from above, the game from the side, and a satellite picture of the same 180 m. `--at ALONG,LEFT` (more than once) shows places of your own, `--half 25` a close-up. The pictures are for the eye only: never copy or trace them, and keep them outside the repository.
3. **Decide and fix:** round 5 of the method.

Check the tool before you trust it: a house corner and a bridge end must meet in the two top views. Boston South has its own frame, and the first sheets were 70 m off. The list reads the kit of a station. The open line has a list of its own, the inspector below.

## The inspector of the open line

*Fault:* between the stations a bridge wall stood across the rails and a river ran over them. Nobody had looked there: the lists read stations, and a ride is too long to watch.

`suspects.mjs --line` builds each open leg in node with the code of the game and measures the land, the streets and the houses that the game draws, up to 600 m from the line. It needs no build and no bake. [`area-design`](../../../.agents/skills/area-design/SKILL.md) says when to run it.

```sh
node tools/station-refs/suspects.mjs --line boston-south                     # one leg, by its first station
node tools/station-refs/suspects.mjs --line all --json /tmp/before.json      # all open legs (23), 50 s on an M-series Mac
node tools/station-refs/suspects.mjs --line boston-south --from 40 --to 60   # 20 km of a leg, while you work on them
node tools/station-refs/suspects.mjs --line boston-south --each 3 --limit 60 # the worst 3 of each kind
```

Each row has the leg, the km from its first stop, the side, the kind, the size and lat/lon. The worst place comes first: kind, size, and how near it is to the train. It prints 24 rows without `--limit`; `--json` holds all of them.

### Stand at a place

`--sheet` and `--open` show the built site: run `npm run build` first. They also work past Boston. For one place with its map, streets and buildings use the [`scene-toolkit`](../../../.agents/skills/scene-toolkit/SKILL.md) skill.

```sh
node tools/station-refs/suspects.mjs --line boston-south --kind street-gap --limit 6 --sheet /tmp/line   # from above, from the train, satellite
node tools/station-refs/suspects.mjs --line boston-south --open 1                                        # stand at place 1 of the list, muted
node tools/station-refs/suspects.mjs --line boston-south --at 48.66,0 --open 1                           # any km, metres left of the line
```

### Compare before and after

`node tools/station-refs/runLeg.mjs <west>-<east> --base origin/main` measures both commits with the checks of your branch. It matches each place once and lists added, gone and worsened rows (a worse tier or larger original size). `diff.json` also includes `fresh`, the union of added and worsened current rows. The table goes in the PR text. Current P0/P1 rows always block, including unchanged baseline rows and unresolved **needs-review** rows; any worsened row also blocks, even within P2. A likely false positive retains its measured severity and a review reason; the tool does not treat it as a visual verdict or automatically waive it.

Pass-1 always runs with `strict: true`. One full-leg scan supplies the departure/arrival 5 km, landmark ±1 km and highway ±0.5 km windows, including empty windows. `--from`/`--to` only limits the comparison table and `faults.json`; full-leg checks and current P0/P1 blockers remain in force. `full-leg-faults.json` and `pass1.json` retain the complete rows and window breakdown outside the repository.

- The same code gives the same list each time, so a difference comes from your change. A new row with a size just over its limit (a street that hangs 1.2 m, land 0.1 m over a street) was often there before, just under the limit. Look at it, then say so.
- A line that was traced again has other kilometres: all its rows look new. Compare the counts and the worst 20 there.

### What a kind means, and where its cause often lies

| Kind | What it means | Look first at |
| --- | --- | --- |
| `thing-in-train`, `land-over-rail` | Something stands in the box of the train, or the land covers a rail. Fix these before all others | `legCrossings.ts` (piers, abutments, walls), `legRoads.ts`, the trace of the line |
| `land-step`, `land-seam` | A cliff in the land; a cliff where the land of two stretches of a winding line meets | `legscape.py`, `legScape.ts`, the end of a data set |
| `bridge-as-bank` | A mapped bridge of the line stands on solid land or in the water: nothing is open under it. A landmark model on top does not change that | `legcrossings.py`: no crossing in the data cuts the ground there |
| `bridge-end-in-air`, `street-cut-by-line`, `street-ends-at-line`, `street-gap` | A street over, under or beside the line does not go on | `legcrossings.py`, then `legroads.py`: one leaves out what the other draws |
| `support-in-street`, `support-too-big` | A pier or an end wall stands in a street, is far longer than its deck is wide, or reaches past it | `buildDeck` in `legCrossings.ts`, `emitAbutment` in `legRoads.ts` |
| `streets-collide`, `carriageways-overlap`, `median-step`, `highway-uneven` | Two streets lie in each other, the two halves of a motorway overlap or stand at two heights, or a motorway goes up and down | `highwayGrade.ts`, `levelStreet` and `giveWayToCrossings` in `legRoads.ts` |
| `street-in-air`, `street-under-land`, `street-in-water`, `street-too-steep` | The pavement does not lie on its land | `legRoads.ts`, the ground beside a crossing |
| `house-in-air`, `house-in-land`, `house-in-water`, `house-on-street` | The house does not stand on free ground | `legtowns.py`, `standHouse` in `LegTowns.ts`, the width of the street |

- **A row is a question.** Of 59 places checked in the game, mostly the worst of each kind of a leg, 50 were real faults, 1 was not, and 8 did not show in the picture. Of the first 20 of the whole list, 18 were real and 2 did not show. Nobody has sampled the lower ranks. The weak kinds are `house-in-land` (a house on a slope), `bridge-end-in-air`, and `land-seam` (trees hide it).
- **The km and the side are exact; lat/lon is not.** On the legs before Boston the map line in the repository is simplified, so the point can be some 100 m off along the line, more in the Alps. Past Boston it is exact.
- **It does not see** trees (`npm run audit:loop`), landmark models, masts, signals, signs, rails and ballast (the bake and `trackCheck.mjs`), paint and colours, the inside of a tunnel, and what a station kit draws. Past Boston it also has no `bridge-as-bank`, and it does not know the streets of the stops: a `street-gap` beside a stop can be a street that the stop draws.
- **It does not know the real place.** It finds what is broken, not what is missing in the data or stands at a wrong height. The second source of round 5 finds that.
- **Honest deck & wall recognition (`#638`):** `tools/station-refs/lib/openLine.mjs` recognizes both `road.bridge` (`BRIDGE=128`) decks and `EDGE_CONCRETE_CODE` retaining walls so properly grade-separated bridges and smoothed overbridge ramps are not falsely flagged as `street-in-air`.
- **It reads the open legs only.** For a new leg, add the station to `src/world/openStations.ts` on your branch.
- It is not in the CI: it lists known faults, and it has no limit to pass. The limit is the comparison with `main`.

## What does the map hold here

*Fault:* #571 said that OpenStreetMap had only the centre line of the wharf at Boston South. The outline was there as `man_made=bridge` (#573). The step had asked only for streets.

Ask for every way and relation round the place, and for each area that covers it. No tag in the question:

```sh
LAT=42.34585 LON=-71.05671
curl -s -A chill-window-refs https://overpass-api.de/api/interpreter --data-urlencode \
  "data=[out:json][timeout:25];(way(around:60,$LAT,$LON);rel(around:60,$LAT,$LON);is_in($LAT,$LON);way(pivot););out tags;" \
  | jq -c '.elements[] | select(.tags) | [.type, .id, .tags]'
```

This example prints `way/858275980` with `man_made=bridge`. Things that often hide behind another tag:

| You look for | Also look at |
| --- | --- |
| A wide bridge, a wharf, a pier | `man_made=bridge`, `man_made=pier` as an area |
| A harbour, the sea | `natural=coastline`, which is a line and no water area (`coast.mjs`) |
| A platform roof, a shelter | `building=roof`, `man_made=canopy`, `amenity=shelter` |
| Parts of a high building | `building:part`, and a relation in place of a way |
| A street under a building | `tunnel=building_passage`, `covered=yes`, `layer` |

If the answer is empty, compare with the satellite picture. Only then write "not in the map", with the query and the date.

## 0. Ride the line where no list looks

*Fault:* the owner rode from Zürich to 190 km/h and saw streets and walls inside the tunnel mouths. Our pictures stood at eleven fixed distances and missed all of them. The inspector does not see tunnel mouths and kits, so the sweep still does.

```sh
npm run build
npm run scene -- scan <leg> --from 0 --to <km> --step 50 --views above,front,left,right
npm run scene -- scan <leg> --from <km - 0.06> --to <km + 0.06> --step 5 --views front,left,right   # each cover and bridge
```

- A terminus has two legs. Scan the last kilometres of the leg before it too. At Zürich the fix of the way out put a ramp of ballast across the way in.
- `--jobs 1` is enough beside other work. Each picture waits until the streets and houses stand.
- On the open line one place each 5 km is enough (`--step 5000`). The faults of the geometry come from the inspector.
- **A real ride video:** open it, mute it and pause it before you jump to a time. Take a still, close the tab. A reload turns the sound on again. An advert is a video too.
- The first scan ends at the distance at 190 km/h plus 1 km. The second one looks at each tunnel mouth, cover, bridge and street over the line.
- Look at **every** sheet. A sheet that nobody opened proves nothing.
- Without `--url` the tool serves `dist`, the built site. Use `--url` with the live site for "before", with the same `--hours`.
- The near grass is a private library. A workspace without `vendor/grassworks` shows less grass than the live site, so link it before you judge the ground. Git ignores the link: never commit it.

**The box of the train is free.** `node tools/station-packs/bake.mjs` cuts all kit geometry with a box of 1.62 m to each side and 0.12 to 5.6 m over the rail, on both running tracks. It stops with an error on a new hit and names the builder and the distance. Faults that were there before are in `tools/station-packs/clearanceKnown.json`. Remove a row when you fix it. Never add a row to pass.

**The tracks are whole.** The same bake looks for crossed sleepers, steps and holes in the bed, buried tracks and ends in the air. Old faults are in `tools/station-packs/trackKnown.json`; causes and commands are in [`track-tool`](../../../.agents/skills/track-tool/SKILL.md).

- For a kit with `railMouths` the check also builds the tunnel mouths, the railway bridges and the yard masts. It moves the mast rows in steps of 10 m, because their places change on each lap.
- The bake does not see the terrain, the bores, the portals of the open line, the signs and the signals, because the game builds them. `src/__tests__/track/coverMouths.test.ts` guards the ground at the mouths. For streets, bridges and houses of the open line use the inspector (`thing-in-train`). For signs, signals, masts and models use the front view.
- **Pass:** no hit, no hole beside a portal, no wall that ends before the headwall, and the contact wire goes on through the cover.

## 0b. The rail lies at its real height

*Fault:* the line to Portland was level at the height of South Station for 311 km. The real line rises and falls by 55 m. All tests passed.

```sh
npm run check:heights
```

It prints one row for each open leg: how much the rail and the real ground rise, and the middle and the worst error between them. The two rises must be alike. It fails on a level or invented rail. `src/__tests__/track/legHeights.test.ts` runs the same check. After a line moved or a leg opened, run it once with `-- --fetch` and commit `tools/station-refs/openLegGround.json`.

Then look at three places in the game: the highest point, the longest bridge and one valley. `--at KM,0 --open 1` of the inspector puts you there.

## 1. The horizon is closed

*Fault:* at Sargans the horizon was flat and open, like a sea. The kit knew no mountain beyond 9 km. The fault was old, and the worker found it only after a question.

```sh
node -e 'const k=require("./public/stations/"+process.argv[1]+".json").skyline;const t=k.terrain;const b=t.flatMap((x,i)=>Math.max(x??0,k.mountains?.[i]??0)<1.5?[i*2]:[]);console.log(b.length,"of 180 directions under 1.5 degrees:",b.join(" "))' <id>
```

- Low directions before and after the fix: Sargans 34 and 0, Zürich 41 and 17, Innsbruck 19 and 1.
- If there are low directions near mountains, run `farskyline.py` ([`TOOLS.md`](TOOLS.md)).
- **Pass:** each direction that stays low is really open on the map. Look in that direction in the game, within 3 km of the stop: the ring fades out from 3 to 7 km.
- The number alone is not proof. At Zürich the first fix changed the number and not the picture, because a station with a 10 km ground file does not read `skyline.terrain`.

## 2. No house stands alone on a steep slope

*Fault:* houses of the kit stood on cliffs, and some hung in the air. On the open line the inspector finds these (`house-in-air`, `house-in-land`). For the kit houses:

- Take the "slopes" view to both sides. Take it again at each place where a hill comes closer than 1 km.
- Look for pale boxes on a mountain side, and for a wall that ends above the ground.
- **Pass:** no box on a slope without a road or neighbours in the aerial photo.
- *Fix:* the `maxSlope` ratio of the kit. It is on for each coarse ground grid, and for ring C on each grid. Do not use a limit in metres: it also removed a real village.

## 3. The city does not end at a line

*Fault:* at 11.0 km there were dense houses, and at 11.5 km almost none. The worker had looked at each place, but not at two places side by side.

- Find where each data set ends: the kit (10.5 km along the line), `trackside`, `legScape`, `legTowns`.
- At each end, take the same view 500 m before it, at it, and 500 m and 2 km after it. Put the four pictures in one row.
- Compare houses, ground colour, trees, walls and roads. Name each layer that changes.
- **Pass:** no layer stops within 500 m, unless the map shows the same.
- Look for doubles too: two roofs in one another at the seam.
- Where the line curls, a stretch 10 km further on can lie beside this one: at Innsbruck two levels met in a cliff at -9.5 km. The inspector lists these as `land-seam`, and `legScape.test.ts` guards that place.

## 4. No grass on a path

*Fault:* grass blades grew on the roads at 88 and 89 km. The terrain shader painted the road, and the grass did not know it.

- Take a view 20 m over a road that crosses or follows the line, once within 2 km of the stop and once at 3 to 10 km. The code for the two is different.
- Put the same view twice in `shots.json`. Judge the second picture: the grass grows some seconds after the kit. In the game, wait 10 seconds after a jump.
- **Pass:** roads, paths, gravel, platforms and floors have no blades. The grass beside them has.
- *Rule:* when a system paints or places something on the ground, all systems that stand things on the ground must read it.

## 5. No tree in a house

*Fault:* at 78 km a forest tree grew through a roof beside the seat. The forest read a coarse map of the built land, not the houses.

- Look from the seat and from 45 m above the line, once beside the open line (`legTowns`) and once beside the kit houses. At Sargans: 78 and 89 km.
- Look for a crown on a roof, and for a branch on a wall with no trunk below it.
- **Pass:** no trunk is in a house. Forest trees stand 3 m from each wall. Mapped street trees keep their place and stand 1 m from it.
- *Rule:* a new kind of house gives its outlines to `houseFootprints.ts`. A new system that places trees reads them there.

## 6. The open line keeps its bed, grass and fence

*Fault:* at Innsbruck the new tracks turned the open line at 4 km into a bare strip of ballast without a fence.

- Take the seat view to both sides at 3, 4, 6 and 8 km, before and after the change, on each leg. Use a second worktree with the old commit for "before".
- **Pass:** yard ballast only where three or more tracks lie side by side. No third track where the map has two.

## 7. The path is free and the tracks join

- The bake passes: it checks the clearance of both running tracks to 14.5 km and the side tracks near the line. `npx vitest run src/__tests__/track/realTrack.test.ts src/__tests__/core/terminus.test.ts` passes: the line follows the map.
- Run the full `npm test` after `track`, `rails`, `farskyline.py` or `kit`. New data broke tests that used the same station as their example.
- Look for a tree on a new track.
- Keep each test file under 60 seconds. A longer one fails at random with "Timeout calling onTaskUpdate", although every test passed.
- A track must not rise and fall with the ground beside it. `yardThroat.test.ts` limits the grade of the mapped tracks near the line.
- **Pass:** no footprint on the path, no open track end, no tree on a track, no second copy of a running track beside the train.

## 8. A viaduct and a river are right from below

*Fault:* the seat view passed, but from the street the houses had windows in the ground, and the river had no bed.

- Take one view from the street to each side of a viaduct, and one from each bank of a river, at 2 to 8 m over the ground.
- **Pass:** arches stand on the ground, streets go through, the water is flat and stays between its banks, and no window is cut by the ground.

## 9. The train goes through the stop

*Fault:* at Boston South the whole train turned round at the arrival, moved two car lengths, and the station faded in again. Unit tests passed.

- Ride the last 500 m, the dwell and the first 500 m at each inner stop of the section, both ways, on the built site and muted. Use the button once and the countdown once.
- `npx vitest run src/__tests__/core/seamlessRide.test.ts` checks the place of each car, frame by frame. It does not see the land and the station load.
- **Pass:** the picture changes from frame to frame no more than on the open line. No loading screen, no part that goes away and comes back.
- Two lines that meet at a stop need one rail height, one order of the cars and `WorldSpline.follow()` ([`railway-craft`](../../../.agents/skills/railway-craft/SKILL.md)).

## 10. The Itinerary says the truth

*Fault:* Boston to Portland was dotted, "Generated scenery", and the ride used the real rails (#572). The leg had its own code path. Innsbruck to Salzburg went by Zell am See on the map and by Rosenheim in the ride. New York to New Haven went through Manhattan on the map and over the Hell Gate Bridge in the ride.

- Open the Itinerary, select each open leg, then look at the whole route.
- **Pass:** a leg on real rails is solid from stop to stop, it goes the way of the ride, and its length is within 2 % of the ride. `src/__tests__/ui/worldMapData.test.ts` checks way and length.
- If it fails, run `rideways.py` and build the map again ([`TOOLS.md`](TOOLS.md)).

## 11. The frame rate holds

The ride chooses its step itself: 60, 40 or 30 fps at 120 Hz, 60 or 30 at 60 Hz. Open it with `?debug=1`: Options shows the real rate, the step and the refresh rate of the screen. A lower step on a fast machine is often another program on the same GPU: look at the GPU load before you blame the scenery. To measure, pin the step with `setFrameCapForTest(60)`, or take `null` for no limit.

Built site, 1440 x 900 at 2x, moving train, 20 s for each place, a browser without a window on the real GPU. First check that an empty page runs at the full rate of the display. Write the machine, the average, the 95th percentile and the slowest frame. Count draw calls from the moving seat: a parked view shows about 35 fewer or more.

`npm run verify:route-stability` rides fixed stretches in about 6 minutes, one of them in the forest of Maine. It also gives the worst frame and the share of frames over 16.7 ms (60 fps) and over 22.2 ms (the budget for slower machines) of CPU work: a late frame on the screen hides a spike that fits in the wait for the next refresh. No script measures a place of your choice yet: use the console of the built site.

## 12. Window corridor: place first, detail second

First used from Providence to Boston (#581), then on Innsbruck – Salzburg (#580) and the other lines of the Northeast (#583 to #598).

- **Bands:** **near (`0–150 m`)** for levels, bridge structure, stop lines, signals and detailed facades; **mid (`150–600 m`)** for 3D streets, lane rules, wide decks, mass and colours of houses; **far (`600 m–2 km` / `2–10.5 km` SDF)** for the skeleton of the streets and the shape of the land only.
- **Place (end of round 2):** first the inspector, so that nothing hangs, is buried or stops at the line. Then compare with map, photo and LiDAR what it cannot know: the side, the order of the crossings and the height. No break at 2 km between 3D and painted streets, no double deck.
- **Round 3 detail bars:**
  - *Bridge materials:* match structural class and colour tone (concrete, painted/weathering steel, masonry arch, cable-stayed/truss) plus matching parapets and underside shading; verify from below as well as from the seat (check 8).
  - *Road width:* take it before the paint. Order: mapped `width`, then `lanes` × the lane width of the class + the paved edge, then an estimate. A motorway carriageway has a hard shoulder outside its lanes. With one width per class, the A12 beside Innsbruck – Salzburg had five lanes each way instead of two, and no median (#580).
  - *Farm and forest tracks:* draw `highway=track` in the near band: gravel, earth or paved, from `surface` and `tracktype`. In Europe they are as long there as the residential streets (114 km against 106 km between Innsbruck and Salzburg).
  - *Road markings:* **on hold**, see the [fixed decisions](../../../.agents/skills/area-design/SKILL.md#fixed-decisions-of-the-owner). When the work starts again: follow real `lanes`/`oneway`/`surface` and country paint rules where mapped (estimated from width otherwise); keep stripe quads inside lane triangles; clear lane dashes inside junction polygons; place stop lines and arrows only inside `0–600 m`; add subtle wear. `lane_markings=no` means no paint. The dashes of a motorway have their own length (`motorwayPitch` in `roadMarkingRules.ts`): in Europe 6 m and a gap of 12 m.
  - *Intersection signals:* pole vs mast-arm/gantry follows road width and country rule, placed behind the stop line facing oncoming traffic, with simple shader-driven red/amber/green phase cycling and **no extra runtime `PointLight`**.
  - *Interchange levels:* **before** editing or rebaking any road, highway, bridgehead, ramp, or complex interchange during refinement, verify real-world **satellite/aerial layout and photo references** (e.g. flat traffic circle vs grade-separated deck vs retaining wall — never guess or patch blind from `suspects` numbers alone). Keep rail clearance (`>= 6.1 m` where applicable) and road clearance (`>= 4.6 m`), no step `> 0.2 m` in a street, piers clear of lanes, and one deck for ramps of one height, without a parapet between them. With LiDAR heights: `node tools/station-refs/corridorCheck.mjs --levels <id>`. Boston South has 0 steps and 0 low crossings since #584: keep it so. On the open line: the inspector.
  - *Building facades:* match regional wall/window/storefront templates, bay/cornice/sill relief, glass/interior parallax variation, and photo-calibrated colour palettes within the window corridor. Take the wall material from a tag or from the region, never from the wall colour: a test on the colour alone (red − blue ≥ 0.06) also takes 8 of the 12 plaster colours of the Alpine kits. `kitBrickShare` of a mesh turns the brick on, by country.
  - *Roofs and floors:* roof shape, colour and eaves tell the region sooner than the wall. Count the roof tags of the corridor first (Bavaria: 83 % gables, mostly red; Tyrol: 47 % gables, 33 % flat, mostly grey). Then count the window rows of a house against its floors.
- **Shared vs Leg assets & buffer time:** put reusable noise/detail rules, base shader parameters, and shared signal geometries in **Shared** (`public/models`, `public/textures`, `<= 20 MB`); put route/station-specific KTX2 facade atlases, landmark structures, and refined kit attributes in **Leg** (`<= 120 MB` per leg, `<= 8 MB raw / <= 3 MB gzip` per pack, registered in `src/world/legDownload.ts` and `scripts/ci/check-asset-classes.mjs`). Check `npm run check:budgets` and confirm dwell + slow-throat exit speed (target: `120 s` station/boot dwell, leg wait limit `120 s`, and a staged low-speed exit through `0–1.5 km`) gives enough buffer for preload and off-scene GPU compile with no stall or pop-in.
- **Lessons from `providence-boston` (#581):**
  - After changing `roadLevels.ts` or `StationKitGeometry.ts`, rebake `boston-district.glb` (`node tools/station-refs/boston-entry/bake.mjs`) before `npm run packs:bake`; `check:budgets` flags it as stale otherwise.
  - `backgroundAdvance.ts` fast-forwards open-line cruising at the `speedMs` reached when entering `cruising`; when tuning the `departing` launch ramp, re-run `shuttle.test.ts` and `bostonDeparture.test.ts`.
- **Lessons from `innsbruck-salzburg` (#580), an open line in Europe without LiDAR:**
  - Count signals before you build them. Within 150 m of 189 km stand 57 mapped signals, one in 3 km. Widths, tracks and roofs change every view, so they come first on an open line. Signals come first in a city.
  - The clearances above are values from the USA. The game hangs the contact wire at 5.65 m, so a limit of 6.1 m flags correct bridges in Europe. Use the value of the country. The values for Europe are still open.
  - The inspector shows a street that is missing or cut. It does not show one that lies beside its real place: compare the side offset with the map for a new line. Result here: 1 m in the middle, 2.2 m at p95.
  - The house and street materials read a tint as linear light. Turn a colour from a photo into linear light first. Without this, every red roof is pink.
- **Lessons from the Northeast (#583 to #598):**
  - A signal pole stands behind the stop line, on the outer kerb, clear of every lane, junction and crossing. Before #585, 73 of 263 poles at Providence stood in a street. `roadMetrics.test.ts` checks it.
  - Two roads of a motorway keep a gap: with a full hard shoulder on both sides they grew into one. On the lines of the USA the paved edge is 1 m for both sides together (`gradeSeparatedRoadsOnly` in the line file).
  - A street that the map calls a bridge needs a deck of its own also away from the line. Without it a motorway fell into the cut of the street below (#598).

- **Lessons from Full US 17-Station 2-Min Audit (Item 166):**
  - *Near-perpendicular `travelAxis` 180°-flip trap:* When a station's track axis is within `±15°` of perpendicular to the straight-line chord (`routeBearingDeg`), chord dot-product flips the entire 10 km city 180° (`chicago-union` N–S `177.7°/357.7°` vs `82.6°` chord). Always validate against `rideWays.json` / traced rail and enforce `arch.json` `platformSideInGame` parity (`usStationAuditGuards.test.ts`).
  - *Bidirectional urban tunnel covers (`isCityCover` / `rockBoreFactor`):* Guarding only one side of a hub (e.g. `onPennWestApproach` without `onPennEastApproach`) left `penn-new-haven` East River Tunnels (`+371..+4007 m`, `> FREE_COVER_MAX_M = 800 m`) as a 56.8 m alpine rock mountain slicing through Midtown Manhattan and Queens, and `chicago-union` South Approach (`+158..+718 m`) as a 55.3 m downtown rock cliff. Always guard **both** departure and arrival urban covers and verify surveyed `TUNNELS` bounds against real air-rights buildings (e.g. Chicago Old Post Office `205..455 m`).
  - *Waterfront tree exclusion (`insideStationKitWater`):* `ForestLodSystem.ts` previously imported `besideStationKitWater` for bank trees without excluding `insideStationKitWater` on general forest, mapped `kitTrees`, and `fieldRowTrees`, placing dozens of underwater trees in the Hudson River on the Penn West approach (`-1500 m`). Always filter every tree source against `insideStationKitWater(wx, wz)`.
  - *Assert target `s` on branch-route captures:* When capturing off-loop branches (`boston-portland`, `portland-freeport`, `freeport-brunswick`) via saved-ride `localStorage` (`chill-window:journey-progress:v2`), assert `|getMotionDiagnostics().s - expectedS| < 150` so stale storage keys never silently render the default start station.
- **Lessons from PRs #615–#640 (Lake Shore, Empire, NEC & Maine):**
  - *Overbridge ramps, twist & ridge poke-through (`#638`, `#640`):* Never plunge overbridges in fixed `BLEND_M = 8` — use dynamic `overbridgeRampM()` + smoothstep + concrete retaining walls. On divided highway ramps (`cls <= 1 || (cls === 5 && oneway)`), clamp lateral cross-slope with a unified deck weight (`syr-km233` pyramid crest fix). Check multi-width segment midpoints in `legRoads.ts` so terrain ridges never poke through asphalt.
  - *Real-OSM highway furniture (`#640`):* Drive Jersey barriers, W-beam guardrails, streetlights, and delineators solely from OSM (`cls`, `oneway`, `bridge`, `halfM`) + MUTCD/AASHTO norms in `highwayFurniture.ts` (never guess green exit/destination boards), and suppress ramp guardrails overlapping `overCrossingSegs` on merge lanes.
  - *Hero GLB material-key check (`#639`):* Unmapped Blender material names silently rendered 12 US stations as untextured plastic ("Play-Doh"). Audit every mesh material name against `StationBuilder.ts` (`bindHeroStationGlb`) at build time and verify at `13:00`, `18:36`, and `21:18`.
  - *Terrain voids, watertight portals & shore clearance (`#627`, `#631`, `#640`):* Scrub Terrarium/3DEP voids & row ringing in `scape.ts` (`-181 m` Niantic abyss) before opening; build watertight extruded tunnel portals (no floating domino voussoirs); keep `ShoreDressing.ts` `9.5 m` clear of rails.
  - *SSR, KTX2, texture slots & iOS JSC stack (`#617`, `#622`, `#626`, `#636`):* Lazy-init module caches in shared world helpers so Node v26 SSR `bake.mjs` avoids TDZ crashes (`kitWater.ts`); preserve KTX2 idle-mode queue draining (`56%` boot deadlock); keep `StationKitRoad <= 15/16` texture slots, sin-free IGN dithering, and `Fn().toVar()` build depth `<= 35`.

## What cost passes

| Work | Passes | Why | Do this instead |
| --- | --- | --- | --- |
| Open line to Sargans (#497) | 7 | A pit, a hill on a road bridge, pale far mountains, sunk houses. Each came from one layer with its own idea of the ground | Before the first fix, list the layers and the ground that each one reads |
| Walls and fences (#496) | 5 | A wall half-way up a bank looks wrong. A mapped service road became a bare slab beside the train | Put the wall on the last ground column that is level with the bed. Leave out a road with no bank in the survey |
| Seebahn cutting (#495) | 4 | Decks took their height from the ground below and sagged | Carry the deck from rim to rim |
| Bridges and streets of the Northeast (#592, #594, #595, #598, #599) | 5 PRs | Each PR looked at the places it knew. Seven walls stood in the train after four of them | Run the inspector on all legs before the first PR, and fix the cause at the top |
| US hero stations & highway polish (#631–#640) | 4 PRs | Unmapped Blender material names on 12 US heroes, missing `BRIDGE=128` on older legs, `BLEND_M = 8` ramp drops + twisted I-90 ramps, Terrarium `-181 m` coastal voids | Enforce Build-Time Refinement Baseline v2 on every new leg's first PR: verify `StationBuilder.ts` material keys, bake `BRIDGE=128` first pass, scrub `scape.ts` voids, and inspect tri-light close-ups at `kit.reveal >= 0.99` |
| Yard (#493) | 3 | Ground samples made the build slower than its limit | Time the kit build before you push |

Compare heights on one spline only. Two splines have two origins: the difference looked like 1,000 m.
