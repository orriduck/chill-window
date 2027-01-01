# Handover: levels and ground on the first ten minutes out of Boston

Goal: on the two lines out of Boston South, each road, rail, ramp and path has the real height order, and each piece of land has the real type. PR #916 did the systemic part. 68 wrong crossings are left.

Stretch: `boston-south-allston` km 0.3–5.1 (the west line) and `boston-south-portland-me` km 6.1–12.1 (the north line).

## The branch

`chen-road-levels-2`, no PR. It starts at the head of PR #916 (2.4.34.68). **It holds no fix for the 68 places.** It adds probe scripts in `tools/station-refs/portland/probes/` (the first line of each says how to call it):

| Script | What it tells |
|---|---|
| `countPlaces.mjs DIR [n]` | the three counts of `DIR/west` and `DIR/north`; with `n` the wrong places |
| `wrongPlaces.mjs DIR leg from to` | at each wrong crossing: what the game draws round it, and the point cloud |
| `roadsAt.mjs DIR leg from to [r]` | the same place in the road data, decks and crossings of the game, and in the map |
| `mapAt.mjs leg km a l r` | map ways near a cell (a = metres along, l = metres to the side) |
| `sideDecksAt.mjs leg km a l` | rows of our bridge data near a cell |
| `newSurfaces.py`, `crossProfile.py` | surfaces that only the new run has; a cross section of several runs |
| `doubleDecks.mjs DIR leg` | road decks just under another deck |
| `riderSheet.mjs OUT W DIR` | one sheet of rider views, before and after |

They are work tools, not reviewed. Throw them away if you do not need them.

## Counts

Before #916: 328 right, 264 wrong, 17 not sure. After: **502 right, 68 wrong, 17 not sure** (west 288 / 28 / 6, north 214 / 40 / 11), measured on the head of #916. An earlier run gave 511 / 57 / 17. Later we took out footways that hung beside the baked Turnpike bridges, because a rider saw two decks there. The check now counts them as missing (group A).

## How to check

```sh
export NODE_OPTIONS=--use-system-ca UV_OFFLINE=1
npx vite build            # 6 s, for code and road data. Station packs changed: npm run build, about 14 min
npm run scene -- layers boston-south-allston --from 0.3 --to 5.1 --out OUT/west
npm run scene -- layers boston-south-portland-me --from 6.1 --to 12.1 --out OUT/north
npm run scene -- layers <leg> --from KM --to KM --out OUT/west --again      # judge again, without new pictures
node tools/station-refs/portland/probes/countPlaces.mjs OUT 99
node tools/station-refs/runLeg.mjs boston-portland --base origin/main --levels OUT/west,OUT/north
npm run scene -- scan <leg> --from KM --to KM --views left,right,chase,high    # what a rider sees
npm run test:areas        # 7 tests are red on main too: horizonBands, usAssetsBatch2 (2), legHeights, measuredLines, providenceBoston, realTrack
```

Rules: `docs/landscape/areas/CHECKS.md` ("Levels and ground first", "Rider views before and after"); how the check reads a place: the `scene-toolkit` skill.

## Where the data comes from

- **Heights:** USGS 3DEP point cloud `MA_CentralEastern_1_2021`, public domain. `CLOUDS` in `tools/scene/ground.mjs` names it, `tools/scene/lidar.py` reads it and keeps the squares in the cache. New Hampshire and Maine are not in `CLOUDS` yet.
- **Map:** OpenStreetMap (ODbL), the Geofabrik extract `massachusetts-latest.osm.pbf`, saved as `.cache/geofabrik/massachusetts.osm.pbf` (not in git; download it again in a new worktree). Cut it to the box of `cityGround.py` (42.334, -71.136 to 42.4036, -71.052). The `osmium tags-filter` line for each file is in the header of the script that reads it. Then `osmium export -a type,id`.
- **Green or paved:** the near infrared of NAIP, public domain.
- Google and Esri pictures: look only. Never measure, save or publish them.

The inputs are not in git (260 MB). Make them again: the five `osm/*.geojsonl` files with the `osmium` lines named above, and the two `--drawn` folders with a `layers` run on a build that leaves out the data of that script (see the second trap).

Order of the data scripts in `tools/station-refs/portland/`: `ground.py`, `railHeights.mjs`, `roadDecks.mjs`, `sideRails.mjs`, `sideDecks.mjs`, `sideWater.mjs`, `cityLots.mjs`, `cityHouses.py`, `cityLots.py`, `towns.mjs`.

## The wrong places

km / metres to the side (minus is left), what crosses (top / below), real gap → gap in the game. "Flat" = the game draws both at one height. Causes marked "likely" come from reading the data, not from a test.

**A. The baked Turnpike models (20 places).** They are too high (8.2–9 m over the rail, real 6–7 m) and their edge is 4–8 m from the real pavement at Commonwealth Ave (model `r2-pike-4820`). Needs new models, not data.
Too high: 3.40/-9 ramp / Turnpike 5.9→8.3 · 3.41/-9 Charlesgate / Turnpike 6.1→8.3 · 4.62/2 Saint Mary's St / railway 6.3→8.4 · 4.87/-20 and 6.21/-276 footway / Turnpike 5.9→8.3 · 6.20/-270 Carlton St / Turnpike 5.7→8.3 · likely also 1.82/30 Columbus Ave / railway 6.3→8.6
No footway at the real place, because the model stands beside it: 3.42/-9 · 4.85/-20 · 4.94/-22 · 4.97/-7 · 4.99/6 · 5.04/-29 · 6.05/-86 · 6.09/-106 · 6.12/-121 · 6.17/-207 · 6.20/-298 · 6.12/-191, and the ramp at 6.12/-181. The north line sees the same bridge as the west line.

**B. McGrath Highway is flat** (real 3.3–7.6 → about 0). Its bridge of 588 m is in the road data, deck 4.9–5.3 m, but the game does not draw it at the crossings. One fix for eight places.
9.56/244 · 9.56/242 · 9.58/219 · 9.59/210 · 9.64/157 · 9.69/56 (twice) · 9.71/49

**C. Alford St over Rutherford Ave is flat** (real about 6.5 → 0). The land of the game has no cutting for the lower road. One fix for five places.
11.30/-271 · 11.31/-269 · 11.44/-291 · 11.45/-293 · 11.45/-294

**D. Charlesgate and Beacon St: the lower street is not drawn or is flat**
3.41/-266 · 3.41/-257 · 3.42/-273 · 3.41/19 Charlesgate / Ipswich St 6.7→0.4
The Muddy River is also missing here (km 3.3).

**E. South Bay ramps, one knot at km 0.7.** Cause not found; ramps take a wrong height where several decks lie over each other (likely).
0.31/-123 service / ramp 8.1→15.5 · 0.31/-123 connector / service 6.7→15.7 · 0.42/-284 cycleway / ramp 3.5→5.2 · 0.63/245 footway / Dorchester Branch, broken, 8.3 · 0.71/129 4.6→6.9 · 0.72/58 10.9→6.5 · 0.73/245 ramp / West Broadway 7.9→12.7 · 0.73/-85 5.7→14.2 · 0.73/251 8.0→12.4 · 0.73/257 8.1→15.7 · 0.74/11 ramp / railway 8.0→16.8

**F. Single places, cause not found**
3.12/-154 footway / Commonwealth Ave, flat, 5.7→-0.2 · 5.10/-179 and 6.20/16 BU Bridge / river path 7.1→11.1 (one place, seen from both lines) · 5.81/232 Turnpike / railway, not drawn · 6.24/265 Memorial Drive / Reid Rotary, flat, 6.5→0 · 6.23/274 and 6.30/192 Memorial Drive / footway 5.6→3.4 and 5.4→7.6 · 9.49/136 Green Line D / footway 5.3→9.4 · 10.08/-41 Green Line E / cycleway, broken, 8.9 · 10.89/56 and 10.91/58 Leverett Connector / track and service road, flat, 14→-0.2 · 11.20/28 and 11.20/21 footway / 4th Iron and Orange Line, flat, 7.0 and 5.9→0 · 11.22/-13 Leverett / footway 7.7→14.7 · 11.49/6 footway / Test Track 16.9→7.3

**G. The check misreads these** (stacked decks of I 93 and the Leverett Connector). Do not fix them; look at a picture first.
11.13/-3 7.8→21.1 · 11.36/-12 · 11.36/-17 · 11.37/-11 13.4→19.7 · 11.38/-12 13.6→19.6

Start with B and C: two causes, 13 places.

## Small things left that the check does not count

- km 0.6: a new side track ends about 4 m beside the line, without a switch.
- km 6.1: the higher bank of the railway covers a few metres of the service drive beside the bridge.

## Traps

1. The tools look at the built `dist`, not at the source. Build first, or you judge the old game.
2. `--drawn DIR` must come from a build **without** the data that the script writes. Otherwise the script sees its own work, takes it as drawn already and leaves it out. Make one folder for `sideRails.mjs` and one for `roadDecks.mjs` and `sideDecks.mjs`.
3. The west and the north line have different zero heights, 1.46 m apart. Check which one a number uses.
4. From km 2.9 to 5.4 of the west line the Turnpike bridges are baked models. Data in this box must not draw a second deck; tracks go up onto the model.
5. Up to km 2.15 the Boston South kit draws its own ground. A change there needs the pack bake.
6. Both lines pass the same place near km 5–6. A road can be drawn twice, once from each.
7. A rule for pavements on a bank also removed whole drives when it ran for all ground types. Limit such a rule to one type, and look at the rider views.
8. Do not run tests beside a `layers` run: they fail with 5 s timeouts.
9. After each merge of main: take its version files, then `npm run version:bump` and `npm run docs:sync`, and build again before `check:release`.
10. `git diff origin/main` before a merge shows the newer work of main as removed. Merge first.
