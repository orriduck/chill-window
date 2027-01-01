---
name: scene-toolkit
description: The one set of tools to see, measure and draw a place beside any open line - real references, scan pictures, guide lines over the game and the aerial photo, the real road network, and which real buildings stand there. Load it before you build or repair any stretch of scenery, street, junction, bridge, tunnel, building or open ground, and when a picture shows something you cannot name.
---

# Scene toolkit

`npm run scene -- <command> <leg> --at KM[,LEFT]`. One place is a leg, the kilometres from its first stop, and the metres left of the rails (minus: right). `npm run scene -- --help` lists all options.

**The rule:** a new or repaired stretch goes through the six steps below, in this order. Do not write a screenshot, map or overlay script of your own. When the toolkit cannot do something, extend it in `tools/scene/`.

```mermaid
flowchart LR
  W[1 where] --> R[2 refs] --> G[3 guide] --> N[4 roads] --> B[5 buildings] --> X[build or fix] --> S[6 scan] --> P[pair: before, after]
  S -- a fault --> G
```

`npm run scene -- all <leg> --at KM` does steps 1 to 6 for one place and writes `report.md`. Output goes to `.verify/scene/`, which git ignores.

## The steps

| Step | Command | What you get | What you decide from it |
| --- | --- | --- | --- |
| 1 | `where` | Latitude, longitude, heading, and how well the map fits | No fit: do not trust steps 2 to 5 here. Compare by eye |
| 2 | `refs` | Aerial photo, land heights across and along the line, street photos with heading. `sources.json` has the licence of each | What is really there |
| 3 | `guide` | Game from above, aerial photo and a plan from the map, in one scale and one frame, with guide lines | What is in the wrong place, missing or too much |
| 4 | `roads` | Each real street: lanes, width and where the width comes from, one-way, bridge, tunnel, layer, level at the rail, junctions with their surfaces | The road network to draw. Start from these rows, not from the picture |
| 5 | `buildings` | Each real building: name, use, outline, floors or height, material, roof, photos that look at it. Then the open ground: car park, park, pitch | Which building stands there, and what an empty area is for |
| 6 | `scan` | `left`, `right`, `chase`, `ground`, `high` pictures with leg, kilometre, view and hour on each | Whether a rider sees it right. Use 13 h and low sun (`--hours 13,17.8`) |

Guide lines: pink is the rail, the chainage and the clearance. Cyan is a real building. Soft mint dashed fill is a real green space (park, garden, recreation ground, pitch, golf course, grass, meadow, village green, orchard, vineyard, allotments, cemetery, grassland). Green translucent fill is a real wood/forest (dashed outline: scrub), green dotted line is a real tree row, and green circles are mapped single trees. Bright lime dashed circles are game-placed trees (`ForestLodSystem`, saved with green spaces in `trees.json`). Orange dashes are game-drawn streets and houses. Red is real and not drawn. Lines on both sides of a street are its edges. Pass `--no-trees` to hide tree overlays on `guide` (green-space boundaries stay visible).

`layers` checks the two basics of a stretch, before any detail: which way is on top at each crossing and by how much, and what each piece of ground is. See [Levels and ground](#levels-and-ground).

Other commands: `shot` takes one picture from your own camera, `fps` measures a ride from the seat and from outside, `draw mark` puts red boxes on a picture, `draw pair` puts before and after side by side, `draw sheet` makes a contact sheet.

## One worked example

```sh
npm run build
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock npm run scene -- all zurich-sargans --at 30.0
npm run scene -- roads boston-south-allston --at 1.95,-30 --half 130          # no browser, no build
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock npm run scene -- scan boston-south --from 6 --to 9 --step 250 --hours 13,17.8
```

The first command writes `guide.jpg`, `roads.json`, `buildings.json`, `photos.jpg`, `heights.jpg`, `scan.jpg` and `report.md`. Read `report.md`, then open `guide.jpg`.

## Levels and ground

```sh
npm run build
npm run scene -- layers boston-south-portland-me --from 6.1 --to 12.1 --out /tmp/levels/north          # squares of 600 m, the game from above and the real place
npm run scene -- layers boston-south-portland-me --from 6.1 --to 12.1 --out /tmp/levels/north --again  # judges the same pictures again, without the game
node tools/station-refs/runLeg.mjs boston-portland --levels /tmp/levels/north                          # each fault with its km, in the report of the line
```

| Question | Real | Game |
| --- | --- | --- |
| Which way is on top, and by how much | Bridge, tunnel and layer of the map; deck and land of the USGS point cloud | Every surface that it draws, one above the other |
| What is this ground | Map areas and streets; houses and water of the point cloud; near infrared of the open photo | The names and colours of its meshes |

- A crossing is `right`, `wrong` (`order`, `flat`, `height`, `broken`, `not drawn`), `hidden` in a tunnel, or `not sure` where the sources do not agree. Do not guess a place that is not sure.
- Measured point clouds are listed in `CLOUDS` of `tools/scene/ground.mjs`. Without one only the map tells the order.
- Under a wide viaduct the cloud does not see the lower way. Then the check judges the order, not the height.
- In a stack of decks the check can follow the wrong surface. It reads each way again over or under the other one before it says `flat`. A path under a bridge counts on open ground too: the ground check looks at its paving.
- Before you believe a wrong place, look at what the game draws there. A wrong name or colour rule of the check looks the same as a fault of the game.
- Compare before and after with the same check: run `--again` on both folders after each change of `layers.mjs`.
- `layers` reads the built game (`dist`) and the sources through Vite. Do not change the shape of a data file while it starts, or it waits for ever.
- New ground or decks can reach past the land of their own leg, where the height is not finite. Draw nothing there: one such vertex breaks the whole mesh.
- After a change of levels look from the seat too, next to main. The counts do not see these three: a second deck under a baked bridge (`StationHero_r2-pike-*`, km 2.9–5.4 of the west cut), a track under the ground that a station kit draws itself (`StationKit_boston-south`, to km 2.15), and a loose piece of wall where a bank reaches under a road.
- A second worktree needs `public/packs`, which git ignores: copy the folder, or the kits are missing.

## Rules

- **Build the road network in this order:** rail and clearance, motorway and its decks, ramps, main streets, junction surfaces, side streets, footways, then markings. A street that the map shows as a tunnel goes on under the cover; it does not end at the mouth.
- **Level before shape.** `at the rail` in `roads` compares the level on the map with the game: over, under or level. Settle it first.
- **A junction is one surface,** not crossing ribbons. `--junctions N` gives the surface, kerbs, footways and islands of the N nearest junctions from `junction.py`. Write the JSON to your builder.
- **Name an empty area before you fill it.** The ground list and the building list say what it is. An area that is in neither list is a gap in the map: look at the aerial photo and say so.
- **Width "usual for its class" is a guess.** Measure it on the aerial photo before you build from it.
- **Licence.** Put a picture in a PR only when its source says `mayPublish`. A file with `LOOK-ONLY` in its name stays on your machine. In the USA the open photo has 1 m a pixel: `--sharp` gives a better one, for your eye only. Never use Google pictures in the tools; look at them by eye only.
- **Before and after** use the same command, place, view and hour.

## What to know

- The game keeps metres along and beside the line, and no longitude or latitude. Past the stations it also simplifies the bends of the line. So the tool finds the real track on the map and slides the streets of the game along it until they lie on the real ones (`tools/scene/fit.mjs`). `where` prints how many of them do. 40 % or more with a median under 1.5 m is a good fit; the rest is mostly streets that the map has as two lines or not at all.
- The aerial photo is bent to the line of the game. Straight houses can look slightly curved at the edge of a wide square. Use `--half 150` or less to measure.
- The picture from above has perspective: a tall roof leans away from the middle. Compare the foot of a wall, not the roof.
- Land heights are good to some metres. They find a missing hill or a wrong cutting, not a kerb.
- The lists know the streets, crossings and houses of the town data and the station kits. Parts from a builder of their own (the walls, ramps and drives of the Boston cut) are not in them: look at `game.jpg` before you call a red line missing.
- The map has a height for some buildings only. `height from: levels` is floors times 3.2 m.
- The map servers are public and slow. Answers stay in `~/.cache/chill-window`, so the second run of a place is fast.
- The pictures wait until the streets and houses stand. Pictures of a page that still loads were the cause of several wrong fault reports.
