# Tools for one area

Order of use is top to bottom. "Fixed" lists what you must change in the code before the script works for another area. All of it comes from reading the code on 2026-12-23, except where a run is named.

| Script or rule | Input | Output | Still fixed to one place |
| --- | --- | --- | --- |
| `npm run refs:stations -- osm\|streets\|corridor\|kit --only <id>` | OSM extract | `osm/<id>*.json`, `public/stations/<id>.json` | Nothing. A new `kit` run writes the file again: it drops `gardenCover` and the far mountains, so set them again |
| `npm run refs:stations -- track --only <id>` | OSM rail | `osm/<id>.line.json` | `LINE_VIA` in `tools/station-refs/lib/track.mjs` pins the branch at a junction |
| `npm run refs:stations -- rails --only <id>` | OSM rail | Surveyed yard tracks, kit fields `railUse` and `railM` | Nothing. Needs `line.json`. Run `kit` after it |
| `tools/station-refs/lib/railProfile.mjs PROFILE.json.gz` | Surveyed rail with heights (Git LFS, branch `data/global-rail-network`) | `src/generated/railProfile.ts` | **Zürich.** The output names and the single output file. `PROFILES` in `src/world/railProfile.ts` holds one hand-made entry (`sharedM`, `partM`, `releaseM`, `leadM`, `lowM`). It covers a departure line only |
| `tools/station-refs/swissalti3d/bake.py` | 2 m tiles, list with hashes | `public/stations/<id>.terrain.json`, 75 m grid | **Zürich.** `ID`, the tile list `zurich-hb.tiles`, Swiss tiles and coordinates. Sisters for other countries: `3dep`, `massgis`, `ign-mnt`, `gedtm30` |
| `tools/station-refs/swissalti3d/trackside.py PROFILE.json.gz` | 2 m tiles, surveyed rail | `trackside` block in the terrain file: ground beside the line | **Zürich.** `ID`, `LEAD_M`, `START_M`, `END_M`, and `PITS_FROM_M` for one tunnel mouth |
| `tools/station-packs/yardGrass.mjs` (part of the pack bake) | Kit with `railM` | Grass cells between tracks | Nothing |
| Edge rule, `src/world/stations/railEdges.ts` (part of the pack bake) | `trackside` block, houses, tracks | Walls, fences, hedges, rim trees | The rule is general. The sizes are Swiss (`SWISS_EDGES`), and the open side is the left side. Another country needs its own `EdgeStyle` and a way to pick it |
| Road decks, `carryDecksOverCuttings` (part of the pack bake) | `trackside` block, road graph | Level bridges, ramps at 8 % | Nothing. Runs only with a `trackside` block |
| `tools/station-refs/farskyline.py ID LAT LON` | AWS height tiles, zoom 10 | `skyline.mountains` in the kit | Nothing. Done for Zürich. Sargans has the older form, inside `skyline.terrain`. Innsbruck: a trial run works, not kept |
| `tools/station-refs/legscape.py PROFILE COVER OUT.ts` | Surveyed rail, OSM land areas, AWS height tiles, zoom 12 | `src/generated/legScape.ts`, 26 KB for 80 km | **Zürich to Sargans.** `FIRST_M`, `LAST_M`, `E0` to `N1`, the lakes and their levels, `PLAIN_*`, the Swiss coordinates, the output name. In `src/world/legScape.ts`: the list of lines, `baseS` and the `lakes` ranges |
| `tools/station-refs/legtowns.py PROFILE BUILDINGS OUT.ts` | Surveyed rail, OSM buildings, both kits | `src/generated/legTowns.ts`, 227 KB gzip for 41,458 houses | **Zürich to Sargans.** `FIRST_M`, `LAST_M`, `KITS`, Swiss coordinates (from `legscape.py`), the output name. `LegTowns.ts` loads one data file |
| `gardenCover` in `public/stations/<id>.json` | Your eye | Open ground of a small town is garden, not paving | Set by hand. Sargans has 0.3 |
| `maxSlope` in `makePlacer` (`StationSurroundings.ts`) | Ground of the kit | No house of a kit on a cliff | Switched on only where `legScape` covers the stop. Today that is Sargans alone |
| `node tools/station-packs/bake.mjs` | Kits, terrain files, lines | `public/packs/stations/<id>/` | Nothing. It bakes every station and keeps the ones that did not change. The output is not committed; the build runs it |
| `node scripts/probe-track-joins.mjs --shots FILE` | Dev server | One sheet of views | Nothing. See [`CHECKS.md`](CHECKS.md) |

## What the first new area must free

One shared PR, before any area data:

1. A line key for the three generated files, so that a second line does not overwrite the first.
2. One coordinate helper for the Python scripts in place of the Swiss formulas.
3. Line settings (range, lakes, kits, pits) in one small file per line, not in the scripts.
4. `EdgeStyle` by country.
5. `maxSlope` for every kit, after a look at two hillside cities.

Zürich must bake the same bytes before and after that PR.
