# Checks before a PR

Each check comes from a fault that the reviewer saw, or that the worker saw late. The table "Which tests" in [`area-design`](../../../.agents/skills/area-design/SKILL.md) says when each one is necessary. This file says how to run it. Run them all once in Round 0. A check that passed before the last bake proves nothing: at Innsbruck a later `kit` run opened the horizon again.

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

### Before you trust a picture

- **Warm up.** Put the first view twice and judge the second. After a jump the old scene stays until the kit is ready: about 10 seconds.
- **Same light.** Keep `hour` and `--date` equal in both sheets. Two sheets with different dates had another sun and another grass.
- **Same state.** Bake both sides new. A forced bake of one station can leave an old cache entry: compare the hash of the served pack. A changed hash is a reason to look, never a saving.
- **The train moves with the camera.** At a terminus the train can stay at the stop for `at` near 0. If two views look the same, move the camera with `along`. Parked trains far from the train are low-poly.
- **The view moves.** A frozen view passes the frame rate, draw call and blank tests. Check that the pictures differ from each other.
- **Restart** `vite preview` after each bake: it keeps the old pack list. Never bake or change the branch while a picture run uses the folder. Use a second worktree for "before".
- Do not write `&` in a label: the sheet fails.
- **Delete the old sheet first.** When the script stops early, the old picture stays and looks like a new one. Read `errors=0` in the last line.

## Suspect places of a station

*Fault:* streets ran into the water, bridges ended in the air and a harbour was a lawn. We guessed at the cause without the map.

```sh
npm run build
node tools/station-refs/suspects.mjs <id>
node tools/station-refs/suspects.mjs <id> --kind bridge-on-water --limit 6 --sheet /tmp/suspects/<id>
```

1. **Flag.** The first run lists the places that break a rule: a street or a house in the water, a street that ends in the water, a bridge with no street behind it, a street through a house, a very large building. It also lists each bridge over water.
2. **Look.** `--at ALONG,LEFT` (more than once) shows places of your own, `--half 25` a close-up. The second run puts three pictures side by side: the game from above, the game from the side, and a satellite picture of the same 180 m. They are for the eye only: never copy or trace them, and keep them outside the repository.
3. **Decide** what it is: right as drawn (a garage over a street is real), wrong map data, or a wrong shared step.
4. **Fix** the shared step first, then the data. Run the list again and look at one other station.

Check the tool before you trust it: a house corner and a bridge end must meet in the two top views. Boston South has its own frame, and the first sheets were 70 m off.

## 0. Ride the line, not only the places

*Fault:* the owner rode from Zürich to 190 km/h and saw streets and walls inside the tunnel mouths. Our pictures stood at eleven fixed distances and missed all of them.

```sh
npm run build
node scripts/ride-sweep.mjs --station <id> --s <route metre of its stop> --from 0 --to <m> --step 50 --near <cover and bridge distances, with commas> --label before
```

- A terminus has two legs. Sweep the way in too: `--s <route metre of the next arrival> --ranges "-1500--500:50"`. At Zürich the fix of the way out put a ramp of ballast across the way in.
- The sweep waits for the station, not for the houses and streets of the open line. After 11 km they can be speckled: they fade in for 1.6 s after each jump. In a moving ride they are ready 4 km ahead (seen at 150 m/s, 12 to 21 km).
- `--jobs 1` is enough beside other work. 32 places take about 5 minutes on a busy Mac.
- The ride to Portland is not on the world loop, so this script does not reach it. Start from a saved ride: the brief [Boston to Portland](brief-boston-portland.md) has the format.
- **A real ride video:** open it, mute it and pause it before you jump to a time. Take a still, close the tab. A reload turns the sound on again. An advert is a video too.
- `--to` is the distance at 190 km/h plus 1 km. `--near` adds a picture every 5 m from 60 m before to 60 m after each place: tunnel mouths, covers, bridges, streets over the line.
- Four views at each place: above, front, left window, right window. Look at **every** sheet in `.verify/ride-sweep/<id>/`. A sheet that nobody opened proves nothing.
- Without `--url` the script serves `dist`, the built site. Use `--url` with the live site for "before". Keep `--hour` and `--date` equal.
- The near grass is a private library. A workspace without `vendor/grassworks` shows less grass than the live site, so link it before you judge the ground. Git ignores the link: never commit it.

**The box of the train is free.** `node tools/station-packs/bake.mjs` cuts all kit geometry with a box of 1.62 m to each side and 0.12 to 5.6 m over the rail, on both running tracks. It stops with an error on a new hit and names the builder and the distance. Faults that were there before are in `tools/station-packs/clearanceKnown.json`. Remove a row when you fix it. Never add a row to pass.

**The tracks are whole.** The same bake looks for crossed sleepers, steps and holes in the bed, buried tracks and ends in the air. Old faults are in `tools/station-packs/trackKnown.json`; causes and commands are in [`track-tool`](../../../.agents/skills/track-tool/SKILL.md).

- For a kit with `railMouths` the check also builds the tunnel mouths, the railway bridges and the yard masts. It moves the mast rows in steps of 10 m, because their places change on each lap.
- The bake does not see the terrain, the bores, the portals of the open line, the signs and the signals, because the game builds them. `src/__tests__/track/coverMouths.test.ts` guards the ground at the mouths. For the rest, use the front view.
- **Pass:** no hit, no hole beside a portal, no wall that ends before the headwall, and the contact wire goes on through the cover.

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

*Fault:* houses of the kit stood on cliffs, and some hung in the air.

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
- Look at the ground on both sides 500 m after each end. Where the line curls, a stretch 10 km further on can lie beside this one: at Innsbruck two levels met in a cliff at -9.5 km. `legScape.test.ts` guards it.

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
- Look for a tree on a new track, and for a building within 6 m of the track.
- Keep each test file under 60 seconds. A longer one fails at random with "Timeout calling onTaskUpdate", although every test passed.
- A track must not rise and fall with the ground beside it. `yardThroat.test.ts` limits the grade of the mapped tracks near the line.
- **Pass:** no footprint on the path, no open track end, no tree on a track, no second copy of a running track beside the train.

## 8. A viaduct and a river are right from below

*Fault:* the seat view passed, but from the street the houses had windows in the ground, and the river had no bed.

- Take one view from the street to each side of a viaduct, and one from each bank of a river, at 2 to 8 m over the ground.
- **Pass:** arches stand on the ground, streets go through, the water is flat and stays between its banks, and no window is cut by the ground.

## 9. What else cost rounds

| Work | Rounds | Why | Do this instead |
| --- | --- | --- | --- |
| Open line to Sargans (#497) | 7 | A pit at 13 km, a hill on a road bridge at 12.4 km, pale far mountains, sunk houses. Each came from one layer with its own idea of the ground | Before the first fix, list the layers and the ground that each one reads |
| Walls and fences (#496) | 5 | A wall half-way up a bank looks wrong. A mapped service road became a bare slab beside the train | Put the wall on the last ground column that is level with the bed. Leave out a road with no bank in the survey |
| Seebahn cutting (#495) | 4 | A tag says "bridge", not how high. Decks took their height from the ground below and sagged | Carry the deck from rim to rim |
| Yard (#493) | 3 | Ground samples made the build slower than its limit | Time the kit build before you push |

- A survey calls the space under a wide road bridge a tunnel. Under 60 m, put no hill on it.
- Compare heights on one spline only. Two splines have two origins: the difference looked like 1,000 m.
- Count draw calls from the moving seat. A parked view shows about 35 fewer or more.
- Frame rate: production build, 1440 x 900 at 2x, moving train, 20 s for each place, a browser without a window on the real GPU. First check that an empty page runs at the full rate of the display. Write the machine, the average and the slowest frame.
