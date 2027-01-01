# Tools for one area

The scripts of rounds 1 and 2 of [`area-design`](../../../.agents/skills/area-design/SKILL.md), and their traps. After each script that writes land, streets, crossings or houses of a line, compare the inspector before and after ([`CHECKS.md`](CHECKS.md)): it reads the generated files, so it needs no bake. The head of each script gives its inputs and the `osmium` filters. Order of use is top to bottom. The last column lists what you must still change in the code for another area.

| Script or rule | Input | Output | Still fixed to one place |
| --- | --- | --- | --- |
| `npm run refs:stations -- osm\|streets\|corridor\|kit --only <id>` | OSM extract | `osm/<id>*.json`, `public/stations/<id>.json` | Order and traps: "Start a station" below. A new `kit` run keeps `gardenCover` and the far mountains. Run check 1 of [`CHECKS.md`](CHECKS.md) after it |
| `npm run refs:stations -- decks --only <id> --ways <OSM way>,<OSM way>` | OSM `man_made=bridge` outlines | `osm/<id>.decks.json`, kit field `decks` | For a bridge or a wharf that is wider than its street. It changes only that kit field. |
| `npm run refs:stations -- track --only <id>` | OSM rail | `osm/<id>.line.json` | `LINE_VIA` in `tools/station-refs/lib/track.mjs` pins the branch at a junction. Without `--only` it traces every station again. The last step, `lib/settle.mjs`, moves the line from the middle of the pair onto its left track. Read `settled` in the output: the largest error before and after, in metres |
| `npm run refs:stations -- rails --only <id>` | OSM rail | Surveyed yard tracks, kit fields `railUse` and `railM` | Nothing. Needs `line.json`. Run `kit` after it. Takes about 5 minutes. `--line-m <m>` sets how far along the line it takes tracks (10,500 without it, 13,300 at Zürich). Take new tracks and fine ground in one step: on coarse ground the yard at Hall lay on a false hill |
| `node tools/station-refs/lib/railProfile.mjs LINE PROFILE.json.gz` | Surveyed rail with heights (Git LFS, branch `data/global-rail-network`) | `src/generated/lines/<LINE>/profile.ts` | Nothing. A hole in the survey gets a straight grade. `profile.skewCovers` gives a surveyed tunnel a longer roof, where tracks cross it at a flat angle |
| `uv run tools/station-refs/swissalti3d/bake.py ID` | 2 m tiles, list with hashes `<ID>.tiles` | `public/stations/<ID>.terrain.json`, 75 m grid | Swiss tiles. Sisters for other countries: `3dep`, `massgis`, `ign-mnt`, `gedtm30` |
| `uv run tools/station-refs/tirol/bake.py ID` | Land Tirol 5 m ground model, from its WCS service | `public/stations/<ID>.terrain.json`, 75 m grid to 10 km | Tirol only |
| `uv run tools/station-refs/stoprail.py ID`, then `node tools/station-refs/lib/stops.mjs` | `tools/station-refs/stops/<ID>.json`, `line.json`, fine ground and surface tiles | `src/generated/stops/<ID>.ts`: **estimated** rail height on both sides of a stop | One source today, `tirol/tiles.py`. See "Rail height without a survey" |
| `uv run tools/station-refs/trackside.py LINE PROFILE.json.gz [arrive]` | Fine ground tiles, surveyed rail, `line.json` (it measures across the traced track) | `trackside` block in the terrain file: ground beside the line. Without `arrive` it measures behind the first station, with it before the last one | One source today, `swissalti3d/tiles.py`. A new source needs its own folder with a `tiles.py` |
| Track tool, rules in [`track-tool`](../../../.agents/skills/track-tool/SKILL.md) | Track centre lines as a graph | Rails, sleepers, ballast and switches of every track, made on load in a web worker; `tools/station-packs/trackCheck.mjs` checks them in the bake | Nothing |
| `node tools/station-packs/trackCuts.mjs ID` | Kit tracks, `trackside` block | `trackside.cuts` in the terrain file: ground cut down to low tracks | Needs a `trackside` block: today Zürich and Innsbruck. Run it for both after a change of rails, ground or grades, then bake |
| `tools/station-packs/yardGrass.mjs` (part of the pack bake) | Kit with `railM` | Grass cells between tracks | Nothing |
| Edge rule, `src/world/stations/railEdges.ts` (part of the pack bake) | `trackside` block, houses, tracks | Walls, fences, hedges, rim trees | `EdgeStyle` by country. Today Switzerland and Austria have one; the bake stops with an error for any other country. The open side comes from the line settings |
| Road decks, `carryDecksOverCuttings` (part of the pack bake) | `trackside` block, road graph | Level bridges, ramps at 8 % | Nothing. Runs only with a `trackside` block |
| `tools/station-refs/farskyline.py ID LAT LON` | AWS height tiles, zoom 10 | `skyline.mountains` in the kit | Nothing. Done for Zürich and Innsbruck. Sargans has the older form, inside `skyline.terrain`. Run `npm test` after it |
| `uv run tools/station-refs/openline.py LINE RAIL PROFILE` | OSM rail of the leg, ground model or AWS tiles | `PROFILE` for `legscape.py`, `legtowns.py` and `railProfile.mjs` when no survey exists. Its rail height is **estimated** | Sources: `tirol` and `terrarium`. See "Land and houses without a survey" |
| `uv run tools/station-refs/rideways.py LINE PROFILE`, then `node tools/world-map/build.mjs DIR` | Surveyed or traced rail | `rideWays.json` and the leg on the Itinerary map | Without it the map takes the shortest railway, which can be another one than the ride |
| `python tools/station-refs/legscape.py LINE PROFILE COVER` | Surveyed or traced rail, OSM land areas, AWS height tiles, zoom 12 | `src/generated/lines/<LINE>/scape.ts`, 26 KB for 80 km | Nothing |
| `node tools/station-refs/rebakeLeg.mjs LINE --profile PROFILE --extract REGION.osm.pbf` | The settings of the line, its rail, a Geofabrik extract | Runs the filters and the leg scripts in the right order, then `lines.mjs` and `trackCuts.mjs`. `--steps`, `--keep` | Nothing |
| `uv run tools/station-refs/trackside.py LINE PROFILE open` | Surveyed rail, 2 m ground tiles, `openGround` in the line settings: from and to | `src/generated/lines/<LINE>/ground.ts`: measured ground out to 220 m beside the open line, 27 KB gzip for 21 km, loaded on demand | Nothing |
| `python tools/station-refs/legtowns.py LINE PROFILE BUILDINGS` | Surveyed or traced rail, OSM buildings, the kits at both ends | `src/generated/lines/<LINE>/towns.ts`, 227 KB gzip for 41,458 houses | Nothing |
| `python tools/station-refs/legroads.py LINE PROFILE ROADS` | Surveyed or traced rail, OSM streets, `roads` in the line settings: from, to, reach | `src/generated/lines/<LINE>/roads.ts`, 120 KB gzip for 920 km of streets. 27 s. Always set `widths: "mapped"` (real widths + `BRIDGE=128` flags on the first pass; `#632`, `#634`), `tracksM` for farm tracks, `hardShoulders` and `signs` for a European motorway, and `boredM` for a stretch that stays in its tunnel | Nothing. Bake again after it: the painted streets of both kits leave out what it holds |
| `uv run tools/station-refs/legcrossings.py LINE PROFILE ROADS WATER` | Surveyed rail, OSM streets and streams, 2 m ground tiles, `crossings` in the line settings: source and ranges | `src/generated/lines/<LINE>/crossings.ts`, 9 KB gzip for 151 crossings, loaded before the land is built and not part of the first script. 25 s. `subways` are the ranges of foot tunnels without a surveyed bridge, `decks` the long footbridges with their pier places, `streetMouths` street tunnels beside the line, `yards` the sides of a crossing with station tracks: no bank and no railing there, `legs` the pier places between those tracks. `src/world/crossings.ts` cuts and banks the land, `legCrossings.ts` builds decks, bridges and barriers | It prints the height of each crossing: a level crossing far from 0 m means a wrong datum. Run it before `legroads.py` |
| `node tools/station-refs/lib/levelRails.mjs ID RAILS.json REACH_M`, then `uv run --with laspy --with lazrs --with numpy --with scipy python tools/station-refs/roadlevels.py ID RAILS.json` | `tools/station-refs/levels/ID.json` (boxes, point cloud, map boxes), the lines of the game | `levels/ID.out.json.gz` and the `levels` grid in the terrain file: roads, ground, walls, covers and tunnel mouths at real heights. 40 s with a warm cache | A point cloud with classes 2 and 17. `levelRails.mjs` knows the two lines of Boston; another station with two lines needs its own list. First use: Boston South |
| `node tools/station-refs/portland/cropCorridor.mjs` | The `levels` grid of Boston South | Plans of the Portland line without the parts that the kit draws | Boston only. Run it when the surveyed area grows, then `portland/strips.mjs` |
| `node tools/station-refs/lib/lines.mjs` | Line settings, the files above | `src/generated/lines/index.ts`. The game reads this index | Nothing. Run it after each change |
| `node tools/station-refs/coast.mjs ID COAST.json` | Overpass answer for `way["natural"="coastline"]` round the stop, with `out geom` | Sea areas in `water` of the kit, and `seas`, their number | A kit without its sea: a harbour is a coastline in OSM, not a water area. Done for Boston South |
| `python tools/station-refs/estuary.py LINE PROFILE COVER [COAST]` | Traced rail, OSM land areas, coastline | The `COVER` of `legscape.py` with the water that the line crosses, also at a tidal mouth | Needs `shapely`. First uses: [Penn](new-york-penn.md) and [New Haven](new-haven-providence.md) |
| `npm run scene -- <command> <leg> --at KM[,LEFT]` | The open legs; `dist` for pictures of the game | Every round, for each place you touch: references, guide lines, road network, buildings, scan pictures, frame rate | Open legs only. See [`scene-toolkit`](../../../.agents/skills/scene-toolkit/SKILL.md) |
| `node tools/station-refs/suspects.mjs ID` | The kit, its street graph | Round 4: a list of odd places, with `--sheet` beside satellite pictures | Nothing. See [`CHECKS.md`](CHECKS.md), "Suspicious places of a station" |
| `node tools/station-refs/runLeg.mjs LINE [--profile PROFILE --extract REGION.osm.pbf] [--base REF] [--look N]` | The settings of the line, its data | Bakes (with `--profile`), runs `verifyPass1.mjs`, the rail heights and the inspector, and grades each fault P0, P1 or P2: `/tmp/run-leg/LINE/report.md`. `--faults` prints the table of fault classes | Nothing. Run it on every new or changed leg |
| `node tools/station-refs/suspects.mjs --line FROM_STATION\|all` | The open legs as the game builds them (`lib/openLine.mjs`) | Every round: faults between the stations, the worst first; `--open N` stands at one in the game | Open legs only. See [`CHECKS.md`](CHECKS.md), "The inspector of the open line" |
| `node tools/station-refs/corridorCheck.mjs --levels ID` | `levels/ID.out.json.gz` | Steps and low crossings in streets with LiDAR heights, in under 1 s | Boston South is the only station with such a file |
| `uv run tools/station-refs/portland/crossings.py`, then `node tools/station-refs/portland/towns.mjs --roads` | OSM extract, 3DEP 1 m ground, the rail of the game | `towns/northCrossings.ts` and `coastCrossings.ts`: 263 bridges, underpasses and level crossings past Boston | That line only. Run `towns.mjs` after it, or streets lie twice |
| `uv run tools/station-refs/portland/cityGround.py GROUND`, then `node tools/station-refs/portland/cityLots.mjs AREAS BUILDINGS`, then `towns.mjs` | OSM extract, the open USGS/NAIP photo with near infrared | `cityGround.json`, `cityHouses.json` (large buildings part by part), `cityLots.json` (footways, car parks, yards, lawns, trees): the real ground of a city beside the line | Boston only, 1.4–9 km from Boston South. See "City ground" below |
| `npm run scene -- layers LEG --from KM --to KM --out DIR` | Built game, OSM, USGS point cloud, NAIP | `layers.json`, pictures: each wrong level and ground type with its km | USA for heights. `runLeg.mjs --levels DIR` puts the rows in the report |
| `node tools/station-refs/portland/railHeights.mjs` | USGS point cloud | `rail` of `northGround.json` between the switch and the Charles | After `ground.py` |
| `node tools/station-refs/portland/roadDecks.mjs west\|north --from KM --to KM --drawn DIR` | Road data, point cloud, a folder of `layers` | `towns/<leg>Decks.ts`: height of each road bridge and its banks | |
| `node tools/station-refs/portland/sideRails.mjs RAILS --drawn DIR` | OSM extract, point cloud | `sideRails.json`, `sideCuts.json` | `DIR` from before the side tracks |
| `node tools/station-refs/portland/sideDecks.mjs` and `sideWater.mjs` | OSM extract, point cloud | `sideDecks.json`, `sideWater.json` | `DIR` from before their own data |
| `node tools/asset-studio/build-leg-landmarks.mjs --leg LINE` | Blender script of the leg | Landmark models of the open line, `src/generated/lines/<LINE>/landmarks/`. Rules: [`station-craft`](../../../.agents/skills/station-craft/SKILL.md) | Add the leg to `LEGS` in the script |
| `gardenCover` in `public/stations/<id>.json` | Your eye | Open ground of a small town is garden, not paving | Set by hand, from the built share of the blocks. Innsbruck: 0.35 at the median within 800 m of the stop, 0.14 at 2 km; with 0.35 only the dense centre keeps its paving. Sargans has 0.3 |
| `maxSlope` in `makePlacer` (`StationSurroundings.ts`) | Ground of the kit | No house of a kit on a cliff | On for each station with a ground grid coarser than 75 m. A 75 m survey shows real slopes, so its real houses stay. The boxes of ring C stand at made-up places: they follow the rule on each grid |
| `node tools/station-packs/bake.mjs` | Kits, terrain files, lines | `public/packs/stations/<id>/` | Nothing. Same as `npm run packs:bake`. After a change of shared code add `--jobs 6`: 27 s in place of 98 s. It bakes every station and keeps the ones that did not change. The output is not committed; the build runs it |
| `node scripts/probe-track-joins.mjs --shots FILE` | Dev server | One sheet of views | Nothing. See [`CHECKS.md`](CHECKS.md) |

`LINE` is the name of a file in [`tools/station-refs/lines/`](../../../tools/station-refs/lines/zurich-sargans.json).

## Start a station

```sh
npm run refs:stations -- streets --only <id> --keep-extracts
npm run refs:stations -- osm --rederive --only <id> --keep-extracts
npm run refs:stations -- track --only <id>          # then rails, for the yard
npm run refs:stations -- visual --only <id>         # needed before palette
npm run refs:stations -- palette --only <id>
npm run refs:stations -- viewpoints --only <id>
npm run refs:stations -- corridor --only <id>
npm run refs:stations -- kit --only <id>
npm run packs:bake
```

- Add the id to `STATION_KIT_IDS` in `src/world/stations/stationKits.ts`. The pack and its index entry come from the bake.
- **After `osm --rederive`, run `track`, `corridor` and `kit` again.** The rederive can move the origin and the axis, and all of them read that frame. Then read `resolved.snap`: the origin must be on a track.
- Without `--keep-extracts` each step deletes the map extract and loads it again (Austria: 818 MB). A border station needs the extract of each country. Never let two processes continue the same `.part` file.
- `rails` takes about 5 minutes: it waits for the public map server.
- `london-st-pancras` and `paris-gare-de-lyon` need `NODE_OPTIONS=--max-old-space-size=14000` for `osm --rederive`.
- `palette` needs 3 ground photos or more; else the region colours apply. Remove photos from aircraft and from orbit first: they turned villages blue.
- Commons answers a busy search with HTTP 200 and an error in the body. Delete that cache file and run again.
- Real 3D building data beats OSM heights where it exists. Sources and licences: `tools/station-refs/catalog/open-3d.json`.
- `npm run refs:stations -- qa-overlay --only <id> --manifest` lists open aerial and street pictures to compare with. It blocks sources whose licence does not allow it.
- Rail data: Overture Maps answers one small box at a time in seconds. One query for all boxes, or Overpass, takes too long. Keep each finished box on disk. Take all rails, not only `usage=main`: the station throats are missing there.
- Pins for one station (`LINE_VIA`, `STOP_ALONG_M`, `overrides.json`) are in [`railway-craft`](../../../.agents/skills/railway-craft/SKILL.md), section 1. Their values and reasons are in [`NOTES.md`](../stations/NOTES.md).
- `npm ci` fails when the registry of the Mac does not have a version of the lockfile. Copy `node_modules` from a worktree with the same lockfile (`cp -cR`). Do not link it: `vite` fails on a link. Never commit a registry change.

### Ground height

Without a survey the kit uses AWS height tiles, zoom 12, on a 150 m grid. Look at the lowest and highest value after each run: single tiles had a hole of 190 m. The surveys in use, all at 75 m:

| Station | Source | Height datum |
| --- | --- | --- |
| Zürich HB | swissALTI3D, 2 m | LN02 |
| Innsbruck Hbf | Land Tirol, 5 m | Gebrauchshöhen Adria (EPSG:5778), not LN02 |
| Boston South | MassGIS 2021, 0.5 m | NAVD88, GEOID18 |
| New York Penn | USGS 3DEP, 1/3 arc-second | NAVD88 |
| Paris Gare de Lyon | IGN LiDAR HD, 0.5 m | NGF-IGN69 |

Mask water by polygon before you average: a coarse mask takes islands and wharves for sea. Check two tiles where they overlap. A new outer height can shift the rounding of the whole pack and move near houses by 0.15 m: keep the old vertical origin.

A new source needs an entry in four places: `tools/station-refs/lib/terrainGrid.mjs`, `REFERENCES.md`, `scripts/generate-about-page.mjs`, and the list of allowed addresses in `src/__tests__/core/aboutPage.test.ts`.

The game line follows the real line for 9.8 km only. At 11.6 km it can be more than 1 km off. Let real ground end before that: at Innsbruck it gives way between 8.6 and 9.9 km. Without this the train stood between two cliffs at 11 km.

## Start a new line

1. Copy `zurich-sargans.json` to `<from>-<to>.json`. Set the stations, the map grid (`epsg`), the height datum and the ranges.
2. Leave out `trackside`, `lakes`, `plain` or `pitsFromM` when you do not need them. `leadM` is 0 at a through station.
3. Run the tools in the order of the table, then `lines.mjs`, and pass `node tools/station-refs/runLeg.mjs <from>-<to>` + the [Pass-1 Single-Shot Flow + 4-Quadrant Full-Frame Visual Gate](../../../.agents/skills/area-design/SKILL.md#pass-1-single-shot-flow--4-quadrant-full-frame-visual-gate-v3). For the California Zephyr westward push from Chicago Union Station, follow [`brief-california-zephyr.md`](brief-california-zephyr.md).

Optional fields where the real tracks are not a pair at the usual distance:

| Field | Meaning |
| --- | --- |
| `secondTrack` | Rows of [metres past the fold, distance of the second track]. 0 is a single track |
| `secondTrackUnder` | Range where the second track runs in a tunnel of its own. The game does not draw it there |
| `trackside.fadeM` | Metres until the measured ground has full use at its start |
| `trackside.roof` | Highest ground over a bore, by offset. Use it where the arrival line is level and the real one dips |
| `startLiftM` | Height of the first stop over the general line, where the leg starts at a stop without a survey (Syracuse: 112 m) |
| `profile.kitCoverM`, `kitEndCoverM` | Metres at the start or the end of the leg where the kit owns the covers. A tunnel of the map that ends there is left out. At Syracuse it removes a "tunnel" that is a flat road bridge |
| `towns.buildingTags` | Use, roof shape and wall material of each house from its map tags. The USA lines use it |
| `roads.skipDriveways` | Leaves out driveways and car park lanes |
| `crossings.gradeSeparatedRoadsOnly` | A level crossing only where the map has one, and narrow shoulders on motorways. Without it a street that touches the line on the map becomes a crossing |
| `crossings.mappedRiverBridges` | A river under the line takes its width from `towns.rivers`. With `gradeSeparatedRoadsOnly` it also keeps the water crossings, which that field leaves out |

The kit tool writes `railMouths` (track ends at a mapped tunnel) and `railDecks` (long railway bridges with `layer` 2 or more). The height of a deck is **estimated**.
All heights of one line must use one datum. `farskyline.py` and `legscape.py` read tiles that are only good to some metres.

For a grid outside Switzerland, Python needs `pyproj`: `uv run --with numpy --with pillow --with pyproj python tools/station-refs/legscape.py ...`. The conversion for Tirol (EPSG:31254) was tried on one point only.

## Rail height at a through station

[`surveyedRail.ts`](../../../src/world/surveyedRail.ts) gives the height on both sides of a stop. Sargans is the first use, for its arrival. Set `arrive` in the line file:

| Field | Meaning |
| --- | --- |
| `surveyM` | Surveyed distance of the stop. `profile.reachM` must cover it |
| `fitM` | The survey takes up the difference to the game leg here: less than 60 m with `legM`, all of it without. Choose a part with no lake, tunnel or kit |
| `easeOutM` | After the stop the rail returns to the general line over this distance. Keep the grade under 10 ‰: 24 km for 73 m |
| `trackside` | Range of the fine ground, in metres along from the stop. Negative is the arrival side |

- The rail is level for 320 m on both sides of the stop and joins the survey at 2,100 m.
- A line that starts at a through station needs `profile` and `trackside`, as at Zürich, with `leadM` 0. This side has unit tests only: no line uses it yet.
- One station keeps one `trackside` block. The tool joins the two sides and leaves a `gap` for the yard.
- End `trackside` outside the 2,000 m of the kit ground. Inside it the two grounds cut through one another.
- The general land, its rivers and its water plane move up with the rail (`evaluateSurveyLift`). Measured land, houses and forest follow the stretch.

## Length of a leg

`legM` in the line file is the measured track length from stop to stop. The game leg then has this length, to the nearest 120 m of difference from the general rule (great circle times a factor). Every later stop moves, and its scenery moves with it.

- Real data (land, houses, streets, rail height) is stored in surveyed metres. A new `legM` needs `lines.mjs` only, no new bake of the data.
- Bake the station packs before and after. All packs outside the leg must stay byte for byte the same.
- Saved rides hold the scenery distance (`sceneryS`), so a new `legM` moves no saved ride away from its station.
- Write places in a card and in a test from the nearest stop, not from the start of the route.

## Rail height without a survey

A line file needs a survey for the whole leg. A stop file needs only fine ground on both sides of one stop. Innsbruck is the first use. Write `tools/station-refs/stops/<id>.json`:

| Field | Meaning |
| --- | --- |
| `source`, `epsg`, `heightDatum`, `credit` | The folder with `tiles.py`, its grid, its heights, its licence line |
| `fromM`, `toM` | Range on the traced line |
| `overM` | Height of the stop over the general line. The general water must stay under the rail |
| `easeM` | Distance back to the general line on each side. Keep the grade under 12.5 ‰ |
| `openSide` | As in a line file |

- Where the rail lies on the ground, its height is the ground model.
- On a bridge the ground model gives the street. Take the low part of the **surface** model there: the deck without trains and wires. A bridge under 120 m gets a straight grade.
- **In the USA** the ground tiles of USGS 3DEP cover every line. [`line.py`](../../../tools/station-refs/portland/line.py), [`ground.py`](../../../tools/station-refs/portland/ground.py) and [`features.py`](../../../tools/station-refs/portland/features.py) made Boston to Portland in 2 minutes: the way on the map, the rail and ground every 25 m, then bridges, level crossings and water.
- **Check it:** `npm run check:heights` compares every open leg with the ground of AWS Terrain Tiles in 3 s. Run it with `-- --fetch` after a line moved or opened.
- A new source needs `ground_at(station, points, layer)` with the layers `dgm` (ground) and `dom` (surface).
- The result is **estimated**. Write so in the card, with the difference between raw and smoothed height. A survey replaces it later.

- `viaduct` and `rivers` in the stop file add the arches, the parapet, the bed and the water level. [Innsbruck](../../../tools/station-refs/stops/innsbruck-hbf.json) is the example.

## Land and houses without a survey

A line file does not need a survey for land and houses. It needs `profile` and `trackside` only when the rail height of the leg is measured. Innsbruck uses this on both sides.

1. Copy `innsbruck-salzburg.json`. Set `trace`: the stop, the ground source, and points on the real line. Put the last point behind the end of the land. A line that arrives at the stop also needs `stopM`, the length of the game leg.
2. Filter the tracks, the land areas and the buildings from the OSM extract with `osmium`. The head of each script gives the command.
3. Run `openline.py`, `rideways.py`, `legscape.py`, `legtowns.py`, `legcrossings.py`, `legroads.py`, `lines.mjs` and the bake, in this order. Compare the printed points with the map.

- A whole leg can take its rail height from the estimate. [Sargans to Innsbruck](../../../tools/station-refs/lines/sargans-innsbruck.json) does: `profile`, `arrive` and `railProfile.mjs` as at Zürich. `profile.sigmaM` 250 smooths the noise of the tiles. Set `legM`, or `arrive.fitM` squeezes a real line that is longer than the game leg. Into a measured stop the line takes over the heights of the stop, and it keeps them where it leaves one. `trace.maxGrade` holds the rail to a real grade where the ground model carries tree tops: [Innsbruck to Salzburg](../../../tools/station-refs/lines/innsbruck-salzburg.json) uses 10 per mille.
- `scape.lazy` keeps the land of a long line out of the first script. The game loads it before it builds the land.
- `towns.rivers` gives river names and widths. `legtowns.py` then takes the OSM river lines as its fourth input. The game draws them flat on the land, in the mesh of the houses.
- `greatBridges` gives a tied-arch bridge of its own over a gorge: middle, span, rise, approaches and depth. The land is cut there, because a mean over 320 m fills a gorge.
- `fieldFence: false` removes the wooden field fence of the general landscape. Set it when the cab video shows open fields.
- Fields, plots of grass and tree rows come from the land types: `src/world/openFields.ts`. Ground, grass and trees read the same grid. The crops follow `src/atmosphere/season.ts`. The shape of a field is **estimated**.
- `legtowns.py` keeps small barns and sheds within 250 m of the track. The game draws a house under 40 m² in timber.
- Start the land before the kit ends, so that the two overlap: at Innsbruck 8.0 km against 10.5 km.

## Streets beside the open line

- The kit draws the streets within 2 km of the stop. `legroads.py` starts 14 m inside that circle, so the two overlap.
- A street goes on over a tunnel of the line and at a level crossing of the map (`n/railway=level_crossing` in the same extract). At every other place this script stops it at the bed; `legcrossings.py` draws the part over or under the line. If only one of the two ran, the inspector shows `street-cut-by-line` and `street-ends-at-line`.
- Up to 10.5 km the kit draws the bridges over the line, with 60 m of street behind each end. The tool leaves out 56 m there.
- The map calls a short passage under the line a tunnel. The tool keeps it, up to the bed. It leaves out each other street tunnel.
- A street of class tertiary or higher loses its paint where another one joins.

A line can bring its own check of baked plans: `planCheck` in `lines/<line>.json` names a module with `planCheck()`, which returns `{ check, text }` rows. Give each `check` a class in `lib/faults.mjs`. Boston uses it for the west cut (`portland/checkWest.mjs`).

## Traps of a measured line

**Heights**
- Check `scape.ts` for AWS Terrarium / 3DEP single-cell voids and row-ringing spikes (`#631` `-181 m` Niantic abyss, Mystic row ringing) right after `legscape.py` and verify `voidCells === 0` via `verifySegment.mjs`.
- No trees and no grass beside the line: the rail is under game height 0, where the game expects water. Print the lowest rail of the leg first and keep it over 12 m, with a higher `overM` on the stop at its top.
- Take lake levels from the map by lake name. The height tiles are metres off on water. Each row of the land shows one lake only, so a far end lake needs its own `lakes` row.
- In Germany the height tiles carry tree tops: false grades of 50 per mille. Set `trace.maxGrade`. Without `legM` a long line is squeezed, and the squeeze multiplies the grade.
- A line into a station without a measured stop needs `arrive.easeOutM`. With 0 the rail steps over 100 m behind the platform.
- The land is a mean over 320 m and fills a gorge: give the bridge a `greatBridges` row.
- The survey calls the space under a wide road bridge a tunnel. A tunnel under 60 m gets no hill.

**The line**
- A point off the through track pulls the trace into a siding and out again. The loop adds kilometres and lays land and streets across the track. `openline.py` cuts it. Compare the traced length with the real rail distance; refuse a way over 1.4 times the length of the leg.
- `lineRoads.test.ts` or the inspector says that a street lies on the track: look for a fault of the traced line first.
- The game line does not bend like the real one. A river or house 1.5 km out can fold onto the track, also from 3 km further on. Read ground, water and side distance at its place **in the game** (#523).

**Crossings** (`legcrossings.py`)
- First read the printed heights. Level crossings near 0 m prove the datum. If they are off, stop there.
- The survey has no bridge for a foot subway. Its place comes from the map, as a range in `subways`.
- A street under the line can meet a steep far side. Limit its fall (`UNDER_FALL_M`), or it dives into a pit.
- One bridge over several streets belongs to the widest. Else two decks lie in one place.
- Samples of a street are 3 m apart. Interpolate the place of a pier. A pier stands along the track: across a skewed street it reaches into the track.
- A foot takes the lowest ground below its whole width, and of the stream beside it.
- Without fine ground tiles, use `source: terrarium` with `underM`: the least room under a bridge for a street, lane, path and stream. The map proves the bridge, and the coarse ground does not show its depth. The room is then **estimated**. Set `lineBridgesOnly`: a road bridge over the line needs fine ground.
- A river of `rivers` meets its bridge in `src/world/rivers.ts`. Without the crossing, its bed stops at the bank of the line as a pond.
- Export the water as lines too (`waterway`). A point in the file is left out.
- Put a stair house only where no mapped house, track or street stands.
- Export the `level_crossing` nodes with the streets, or no street crosses the bed.

**City ground**
- A house with a yard is a relation in OSM. A query for ways only leaves out whole rows of brick houses.
- The map has few lawns and trees. The near infrared of the NAIP photo (`bandIds=3,0,1`, public domain) shows both, and where no plan says what lies there.
- Ask the photo server for small tiles, several at a time. One large picture fails or takes minutes.
- A colour that you read from a photo goes through `photo()` in `townLooks.ts`. Without it the walls come out nearly white.
- Cut a tall building into the parts of the map (`building:part`), and give all parts one street level, or they stand at different heights.
- A station plan can hold the same streets and houses as the town data. Take them out of one of the two, or the paving buries the streets.
- Do not pave land steeper than about 0.28, or nearer than 12 m to the rail and 6 m to a bridge.

**Runs**
- Two map extracts of different days give `Way ID twice`: run `osmium time-filter` on the merged file.
- Bake a whole leg in one run. A part-leg run removes the real land of the rest.
- Bake again after each change of the settings, and compare the counts and the inspector before and after. The Sargans houses were baked 2,200 m wide while the file said 1,800 m, so the next bake took 4,900 houses away.
- Keep `profile.ts` and `bends.ts` strictly lazy-loaded (`loadProfile` / `loadBends`, `#605`) — never add static imports into `src/generated/lines/index.ts`.
- Node v26 SSR (`tools/station-packs/bake.mjs`) evaluates shared world modules directly: lazily initialize module-level caches that depend on circular imports (e.g. `bankGround()` in `src/world/water/kitWater.ts`, `#636`) so `packs:bake` never crashes with a TDZ `ReferenceError`.

## Rules for data

- **A river needs its own bed.** A 75 m grid cannot hold one. Give a centre line, a width and a water level from the ground model, and cut the ground down to it.
- **Join two data sets by footprint, not by distance.** A distance rule drew houses twice at the seam.
- **Simplify last, and keep the corners.** A small outline that lost its corners stands as a wall (#573). `simplifyRing` keeps them.
- **Count things on the ground, not rows in the map.** One track that the map cuts into three ways is one track. Counted as three, it became a yard and took the grass of the open line.

## Still open

1. Sargans to Salzburg has no road bridges over the line. `legcrossings.py` needs fine ground tiles for it; the builder is ready.
2. `legcrossings.py` leaves out a street under the line with less than 1.6 m of height.
3. The land beside a line loads at the start: about 12 KB gzip for each 80 km. Give each new line `scape.lazy`.
4. Switzerland and Austria have an `EdgeStyle`. Each other country needs one from a cab video. It is only asked for when the station has a `trackside` block, so the stations in the USA bake without one and have no walls and fences from this rule.
5. No script compares the side offset of a street with the map, or the seam at 2 km between 3D and painted streets.
6. The clearances for road and rail bridges in Europe are not set: 6.1 m is the value of the USA.
