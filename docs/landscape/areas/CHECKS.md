# Checks before a PR

Five faults on the way from Zürich to Sargans were seen by the reviewer or late. Each one is now a check. Run them all before you open the PR, and once in Round 0: most areas have these faults today.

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

## 1. The horizon is closed

*Fault:* at Sargans the horizon was flat and open, like a sea. The kit knew no mountain beyond 9 km. The fault was old, and the worker found it only after a question.

```sh
node -e 'const k=require("./public/stations/"+process.argv[1]+".json").skyline;const t=k.terrain;const b=t.flatMap((x,i)=>Math.max(x??0,k.mountains?.[i]??0)<1.5?[i*2]:[]);console.log(b.length,"of 180 directions under 1.5 degrees:",b.join(" "))' <id>
```

- Low directions before and after the fix: Sargans 34 and 0, Zürich 41 and 17. Innsbruck has 19 today.
- If there are low directions near mountains, run `farskyline.py` ([`TOOLS.md`](TOOLS.md)).
- **Pass:** each direction that stays low is really open on the map. Look in that direction in the game, within 3 km of the stop: the ring fades out from 3 to 7 km.
- The number alone is not proof. At Zürich the first fix changed the number and not the picture, because a station with a 10 km ground file does not read `skyline.terrain`.

## 2. No house stands alone on a steep slope

*Fault:* houses of the kit stood on cliffs, and some hung in the air.

- Take the "slopes" view to both sides. Take it again at each place where a hill comes closer than 1 km.
- Look for pale boxes on a mountain side, and for a wall that ends above the ground.
- **Pass:** no box on a slope without a road or neighbours in the aerial photo.
- *Fix:* the `maxSlope` ratio of the kit. It is on for each coarse ground grid. Do not use a limit in metres: it also removed a real village.

## 3. The city does not end at a line

*Fault:* at 11.0 km there were dense houses, and at 11.5 km almost none. The worker had looked at each place, but not at two places side by side.

- Find where each data set ends: the kit (10.5 km along the line), `trackside`, `legScape`, `legTowns`.
- At each end, take the same view 500 m before it, at it, and 500 m and 2 km after it. Put the four pictures in one row.
- Compare houses, ground colour, trees, walls and roads. Name each layer that changes.
- **Pass:** no layer stops within 500 m, unless the map shows the same.
- Look for doubles too: two roofs in one another at the seam.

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
- Keep the same `hour` and `--date` for both sheets. The sun and the grass follow the date.
- **Pass:** yard ballast only where three or more tracks lie side by side. No third track beside the two running tracks.

## 7. What else cost rounds

| Work | Rounds | Why | Do this instead |
| --- | --- | --- | --- |
| Open line to Sargans (#497) | 7 | A pit at 13 km, a hill on a road bridge at 12.4 km, pale far mountains, sunk houses. Each came from one layer with its own idea of the ground | Before the first fix, list the layers and the ground that each one reads |
| Walls and fences (#496) | 5 | A wall half-way up a bank looks wrong. A mapped service road became a bare slab beside the train | Put the wall on the last ground column that is level with the bed. Leave out a road with no bank in the survey |
| Seebahn cutting (#495) | 4 | A tag says "bridge", not how high. Decks took their height from the ground below and sagged | Carry the deck from rim to rim |
| Yard (#493) | 3 | Ground samples made the build slower than its limit | Time the kit build before you push |

- A survey calls the space under a wide road bridge a tunnel. Under 60 m, put no hill on it.
- Compare heights on one spline only. Two splines have two origins: the difference looked like 1,000 m.
- Count draw calls from the moving seat. A parked view shows about 35 fewer or more.
