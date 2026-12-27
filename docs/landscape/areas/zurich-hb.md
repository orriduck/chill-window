# Area card: Zürich HB, and the line to Sargans

The filled example. State on 2026-12-23, after the ride of the owner to 190 km/h. The method is in the [`area-design`](../../../.agents/skills/area-design/SKILL.md) skill.

## 1. Place

| Field | Value |
| --- | --- |
| Station | `zurich-hb`, Switzerland, hub, terminus |
| Stop and range | Route 0 m. Kit to 10.5 km, open line to Sargans at 90,072 m (90,129 m on the real line) |
| Travel bearing, open side | 111.8°. The lake is on the left; the default seat looks to the right |
| Line out | Surface line through Wiedikon and Enge, then the left shore of the lake. **Not** the tunnel to Thalwil |
| Reference card | [`stations/zurich-hb.md`](../stations/zurich-hb.md) |

## 2. Inputs

| Input | State | File or source | Height datum, licence, trap |
| --- | --- | --- | --- |
| Traced line | have | [`osm/zurich-hb.line.json`](../stations/osm/zurich-hb.line.json) | ODbL. On the left track of the real pair, at most 0.9 m off. Before: 5.3 m |
| Rail height | have, to the stop at Sargans | `data/rail-network/swiss/zurich-wiedikon-sargans-profile.json.gz` on branch `data/global-rail-network` (Git LFS; never commit it to `main`) | swissTLM3D, LN02, © swisstopo. The first metre is the buffer stop, 47 m from the fold of the game line |
| Ground, whole disk | have | `public/stations/zurich-hb.terrain.json`, 75 m | swissALTI3D, LN02, © swisstopo |
| Ground beside the line | have, 0.9 to 20.6 km | `trackside` block of the same file, every 10 m, out to 42 m | From the 2 m tiles. A second railway in a cut leaves pits |
| Tracks | have, to 13.3 km (`rails -- --line-m 13300`) | Kit field `railM` | ODbL |
| Buildings, roads, water | have | `public/stations/zurich-hb.json` | ODbL. Many crossings have no level tag |
| Mountains beyond 10 km | have | `skyline.mountains`, from `farskyline.py` | Low directions: 41 before, 17 after. The 17 lie between 272° and 312°, down the Limmat valley |
| Land beside the open line | have, 8 to 88 km | `src/generated/lines/zurich-sargans/scape.ts` | Height tiles are metres off on lakes: levels come from the map |
| Houses beside the open line | have, 8.4 to 84 km | `src/generated/lines/zurich-sargans/towns.ts` | ODbL, with the roof and storey tags. Most heights are estimates. The look `zurichsee` has roof shapes from 481 tagged roofs and **estimated** colours |
| Streets beside the open line | have, 2 to 89 km | `src/generated/lines/zurich-sargans/roads.ts`, from `legroads.py` | ODbL, Geofabrik extract of Switzerland (554 MB). 1.5 km to each side up to 10 km, then 0.7 km. Width **mapped** from `width` or `lanes`, else **estimated** by class. Farm tracks within 160 m |
| Streets, paths and streams across the open line | have, 8.3 to 79.7 km | `src/generated/lines/zurich-sargans/crossings.ts`, from `legcrossings.py` | What crosses: ODbL. Height: 2 m tiles of swissALTI3D, LN02. The 16 level crossings lie within 0.3 m of the surveyed rail |
| Station building | have | `public/stations/zurich-hb.hero.glb` | |

## 3. Videos

Watch only. Copy nothing.

| Link | Shows | Valid |
| --- | --- | --- |
| [IC3 to Chur](https://www.youtube.com/watch?v=KImLOHR2NyQ) | Cab view, leaves from Track 10 | 0 to about 2.5 km. Then it takes the tunnel |
| [S25 to Ziegelbrücke](https://www.youtube.com/watch?v=r7sL9khwHiE) | Cab view | 0 to about 2 km. Then it takes the Zimmerberg base tunnel |
| [S8 to Pfäffikon SZ](https://www.youtube.com/watch?v=4AWYyeRmQN8) | Cab view, left shore of the lake | It starts at Winterthur and leaves Zürich HB from the underground platforms (25:00). Our line from about 26:00: Wiedikon 28:00, Enge 30:00, Wollishofen 31:40 |

## 4. Views

First the ride sweep: 0 to 10.7 km (190 km/h is at 9,643 m). Then the seat: 0, 300, 850 m, 1.8, 2.6, 5.3, 7.6, 11, 20, 50 and 81 km. From above: 11, 11.6, 13, 17, 25, 88 and 89 km. Night: 2.25, 7 and 13 km.

## 5. Strip list (short form)

| From, to (m) | Left | Right | Level | Source |
| --- | --- | --- | --- | --- |
| 0, 400 | Hall, platforms | Hall, platforms | Level | OSM, photos |
| 400, 1,200 | Yard, parked trains | Yard | Level | OSM, video |
| 1,300, 2,900 | Wall, planted slope | Stone wall, street above | Rail about 7 m deep, streets over it | Survey, video |
| 2,900, 5,000 | Two covered stretches | Same | Rail in concrete boxes | Survey |
| 5,000, 10,500 | Lake, low noise walls | Houses, walls | Shore up to 21 m under the rail; 13 openings under the line | Survey, video |
| 10,500, 45,000 | Lake, towns | Towns, hills | On the shore | legScape, legTowns |
| 45,000, 58,000 | Linth plain | Plain, hills | Flat | legScape |
| 58,000, 75,500 | Walensee, Churfirsten behind it | Steep hills | On the shore | legScape |
| 75,500 to the stop at Sargans | Seez valley | Seez valley | Climbs 56 m to 94.6 m at Sargans. Motorway over the line at 78.5 km, one opening under it 2.5 km before the stop | Survey, legScape |

## 6. Known traps

- The front once faced the wrong street. Put the footprint and the aerial photo in the station frame first.
- The arrival and departure lines run side by side for 1.4 km. Give both one height.
- The line out bends round the station head at the fold. A builder that only knows the straight station axis puts streets on it: ask `onDeparture()`.
- The way out dips under the main line at 1,226 to 1,340 m. In reality the way in dips too; in the game it stays level. So the ground over the bore is lower than the survey (`trackside.roof`), and one track falls steeply beside the way in at -1,275 m.
- **The plan must lie on the surveyed track.** Heights, land, houses, streets and crossings are in metres along and beside that track. Past Thalwil the plan now follows the line to Sargans, at most 0.6 m off from 5.8 km on (before: line 660 to Zug, 229 m off at 13.85 km). From 2 to 5.6 km it is still 3 to 7 m beside the survey, on another track of the yard. A new retrace: [`railway-craft`](../../../.agents/skills/railway-craft/SKILL.md), section 5.
- The covers are at 2,688 to 3,544 m, 3,841 to 4,753 m and 12,364 to 12,484 m. The last one carries the two tracks to Zug, about 7.5 m over our rail. They cross at a flat angle, so the roof is longer than the surveyed 48 m (`profile.skewCovers`), and a retaining wall holds them before it (`wall` in `kitTrackGraph.ts`). Both are **estimated**. The headwall stands up to 5 m before the end.
- The kit stops in a circle of 2 km, not after 2 km of line: the cover at 3,850 m is still inside it.
- `track()` of the placer does not count the covered stretches. Ask `lineSideM()` or `surveyed().cover`, or a street on the roof is cut away.
- Tracks run through buildings at 600 to 1,440 m. The map has them so: depots F and G, the washing plant, the shops under the viaduct and the Kohlendreieck house. Leave them.
- The bend of the game is not the bend of the map. At 20 to 22 km the Au peninsula falls on the lake, so its village is not drawn.
- Seen from 200 m above at 12 km, the water of the kit and the water of the lake meet in a straight line.
- The general water plane lies at height 0. Hide it where the rail runs near that level.

## 7. Budget left

- Pack: 1,556 of 3,072 KB gzip on 2026-12-24 (`npm run check:packs`).
- Draw calls from the moving seat, guide 220: 236 at 5.3 km, 254 at 7.6 km, 233 at 11 km, 235 at 20 km, 214 at 50 km.
- Frame rate on a MacBook Pro M4 Max, 1440 x 900 at 2x: 44.3 fps at the stop (one long frame at departure), 45.0 at 1.2, 2.7, 5.3, 7.6, 9 and 20 km.

## 8. Work packages

| Package | State | Next step |
| --- | --- | --- |
| A Data | done | |
| B Ground and tracks | done | Left: concrete walls beside the ramp at 1,000 to 1,230 m, where we have grass banks; the island platform at Wollishofen, 5.4 to 5.7 km. Heights of the two railway bridges at 1,390 m are estimated |
| C Roads and edges | **open** | Crossings done to Sargans: 151 between 0.6 and 80.7 km (38 decks with the footbridge Negrellisteg, 16 level crossings, 88 streets and paths and 9 streams under the line), and 49 stair houses of foot subways. Open: a stair house is left out where a mapped house, track or street stands in its place; no pavement or kerb stone beside a street; bridge drains and bearings |
| D Station building | done | |
| E Hand-over | **not done** | The ride sweep to 10.7 km must pass first ([`CHECKS.md`](CHECKS.md), check 0). Gardens stop at 10.5 km |

## 9. Record

- PRs #493 to #499, 25 rounds. The station hall came before that, in #490.
- **Measured:** line, rail height to Sargans, ground beside the line, lake levels, house positions and ground sizes.
- Houses within 220 m of the line are Blender models or stand on their real outline with modelled windows. Which model stands at a place, its colours, balconies, hedges, fences and cars are **estimated**: the map gives the outline, some roof shapes and some heights.
- **Estimated:** most house heights, wall heights, colours. The survey and the game leg differ by 52 m, taken up between 76 and 80.6 km.
- **Estimated at the crossings:** the shape of decks, piers, stairs, tunnel mouths, stair houses and barriers. The deck of the Negrellisteg is 8.6 m over the rail, clear of our wires; its piers stand in gaps between the mapped tracks. Decks lie up to 1.3 m higher than the survey, because our wires hang higher than the Swiss ones.
- **Motorway A3 to Sargans:** even grades, tunnel mouths, medians, guard rails and exit signs from the map; heights of decks **estimated**. From 65.25 to 65.66 km the game hill is thicker than the real one, and the A3 stays in its tunnel (`roads.boredM`).
- **Top gap left:** the tracks of the lines that join.
