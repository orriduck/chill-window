# Tools for one area

Order of use is top to bottom. The last column lists what you must still change in the code for another area.

| Script or rule | Input | Output | Still fixed to one place |
| --- | --- | --- | --- |
| `npm run refs:stations -- osm\|streets\|corridor\|kit --only <id>` | OSM extract | `osm/<id>*.json`, `public/stations/<id>.json` | Nothing. A new `kit` run writes the file again: it drops `gardenCover` and the far mountains, so set them again |
| `npm run refs:stations -- track --only <id>` | OSM rail | `osm/<id>.line.json` | `LINE_VIA` in `tools/station-refs/lib/track.mjs` pins the branch at a junction |
| `npm run refs:stations -- rails --only <id>` | OSM rail | Surveyed yard tracks, kit fields `railUse` and `railM` | Nothing. Needs `line.json`. Run `kit` after it |
| `node tools/station-refs/lib/railProfile.mjs LINE PROFILE.json.gz` | Surveyed rail with heights (Git LFS, branch `data/global-rail-network`) | `src/generated/lines/<LINE>/profile.ts` | It works only behind a reversing station (see below) |
| `uv run tools/station-refs/swissalti3d/bake.py ID` | 2 m tiles, list with hashes `<ID>.tiles` | `public/stations/<ID>.terrain.json`, 75 m grid | Swiss tiles. Sisters for other countries: `3dep`, `massgis`, `ign-mnt`, `gedtm30` |
| `uv run tools/station-refs/trackside.py LINE PROFILE.json.gz` | Fine ground tiles, surveyed rail | `trackside` block in the terrain file: ground beside the line | One source today, `swissalti3d/tiles.py`. A new source needs its own folder with a `tiles.py`. It works only behind a reversing station (see below) |
| `tools/station-packs/yardGrass.mjs` (part of the pack bake) | Kit with `railM` | Grass cells between tracks | Nothing |
| Edge rule, `src/world/stations/railEdges.ts` (part of the pack bake) | `trackside` block, houses, tracks | Walls, fences, hedges, rim trees | `EdgeStyle` by country. Today only Switzerland has one; the bake stops with an error for any other country. The open side comes from the line settings |
| Road decks, `carryDecksOverCuttings` (part of the pack bake) | `trackside` block, road graph | Level bridges, ramps at 8 % | Nothing. Runs only with a `trackside` block |
| `tools/station-refs/farskyline.py ID LAT LON` | AWS height tiles, zoom 10 | `skyline.mountains` in the kit | Nothing. Done for Zürich. Sargans has the older form, inside `skyline.terrain`. Innsbruck: a trial run works, not kept |
| `python tools/station-refs/legscape.py LINE PROFILE COVER` | Surveyed rail, OSM land areas, AWS height tiles, zoom 12 | `src/generated/lines/<LINE>/scape.ts`, 26 KB for 80 km | Nothing |
| `python tools/station-refs/legtowns.py LINE PROFILE BUILDINGS` | Surveyed rail, OSM buildings, the kits at both ends | `src/generated/lines/<LINE>/towns.ts`, 227 KB gzip for 41,458 houses | Nothing |
| `node tools/station-refs/lib/lines.mjs` | Line settings, the three files above | `src/generated/lines/index.ts`. The game reads this index | Nothing. Run it after each change |
| `gardenCover` in `public/stations/<id>.json` | Your eye | Open ground of a small town is garden, not paving | Set by hand. Sargans has 0.3 |
| `maxSlope` in `makePlacer` (`StationSurroundings.ts`) | Ground of the kit | No house of a kit on a cliff | On for each station with a ground grid coarser than 75 m. A 75 m survey shows real slopes, so its houses stay |
| `node tools/station-packs/bake.mjs` | Kits, terrain files, lines | `public/packs/stations/<id>/` | Nothing. It bakes every station and keeps the ones that did not change. The output is not committed; the build runs it |
| `node scripts/probe-track-joins.mjs --shots FILE` | Dev server | One sheet of views | Nothing. See [`CHECKS.md`](CHECKS.md) |

`LINE` is the name of a file in [`tools/station-refs/lines/`](../../../tools/station-refs/lines/zurich-sargans.json).

## Start a new line

1. Copy `zurich-sargans.json` to `<from>-<to>.json`. Set the stations, the map grid (`epsg`), the height datum and the ranges.
2. Leave out `trackside`, `lakes`, `plain` or `pitsFromM` when you do not need them. `leadM` is 0 at a through station.
3. Run the tools in the order of the table, then `lines.mjs`.
4. All heights of one line must use one datum. `farskyline.py` and `legscape.py` read tiles that are only good to some metres.

For a grid outside Switzerland, Python needs `pyproj`: `uv run --with numpy --with pillow --with pyproj python tools/station-refs/legscape.py ...`. The conversion for Tirol (EPSG:31254) was tried on one point only.

## Still open

1. **Rail height and `trackside` work only on the line out of a reversing station**, like Zürich. At a through station, like Innsbruck, the game does not read them: `WorldSpline.ts` (`foldProfile`) and `stationKits.ts` (`foldOf`) start at the fold. `legscape.py` and `legtowns.py` do work there. A viaduct or a cutting at a through station needs this code change first, as a shared PR.
2. The land beside a line loads at the start: 12 KB gzip for each 80 km. The first script has about 33 KB left under its limit. Load it later before a third line.
3. Only Switzerland has an `EdgeStyle`.
