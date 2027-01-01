# Brief: Boston to Portland, the rest

**State:** on hold, ready to start. Written on 2026-12-23. Method: [`area-design`](../../../.agents/skills/area-design/SKILL.md). The [area card](boston-portland.md) holds the history. Its section 6 is the list of open points: read it first, because it is newer than this brief. This brief gives the order, the proof and the end.

## Goal

The owner rides from Boston South to Portland and wants no picture that is wrong for the date or for the place. The stations, towns, streets, the change of ends, and the smooth track at 160 to 200 km/h are done. Five faults are left. Two of them are in shared code, so each line gains.

## Work, in this order

| PR | Fault today | Way | Look here |
| --- | --- | --- | --- |
| 1 | **Far hills are green in winter.** They are in every winter picture | Give the season to the far hills in [`HorizonBandSystem.ts`](../../../src/world/regions/horizons/HorizonBandSystem.ts) and to the wood floor in [`WorldStreamer.ts`](../../../src/world/WorldStreamer.ts). One new value "bare wood" from [`season.ts`](../../../src/atmosphere/season.ts). Snow is there already; the leaves are not | Wells (north, `d` -132,361), 23 December, 13:00, both windows |
| 1 | **Lakes are frozen or open by region, not by date** | Multiply the value of the region (`frozenWater`) by a share of ice from `season.ts`: mean temperature of the 20 days before | A lake in July and in February |
| 2 | **Streets and bridges with faults.** The crossings stand since #595, but walls, gaps and steps are left | From the top of the inspector's list: `node tools/station-refs/suspects.mjs --line boston-south`, by cause and not by place ([`CHECKS.md`](CHECKS.md)) | The places of the list, with `--sheet` |
| 3 | **A house on a steep slope is not drawn** | A stepped foundation. The rule of today is in [`LegTowns.ts`](../../../src/world/stations/LegTowns.ts): a house sinks up to 40 % of its height, shows at most 3 m of foundation, and gets floors below | Haverhill (km 61.9) |
| 3 | **At most 420 houses for each km** (`MAX_PER_KM` in [`towns.mjs`](../../../tools/station-refs/portland/towns.mjs)); the map has up to 1,342 | Measure first: frame rate at Wakefield, size of the two data files. Raise it in steps. Keep 420 if the frame rate falls | Wakefield (km 24.8), right window |

## Limits

The train runs at up to 200 km/h on the open line and at 160 km/h past platforms (#525). That is 56 m in one second: judge what a rider sees at this speed, and measure the frame rate at it. Do not change the speed or the track plan.

The clearance box of the train: 1.62 m to each side, 0.12 to 5.6 m over the rail, on both tracks. The bake does not see `legRoads`; the inspector does (`thing-in-train`). Steady 45 fps. First script at most 550 KB gzip. No rule for one place. Sound off.

## Necessary tests

| Test | PR |
| --- | --- |
| Three dates, 1 July, 15 October and 23 December: Wells, Zürich 20 km, Innsbruck 10 km | 1 |
| `season.test.ts`, `seasonalSnow.test.ts`; a new test: the ice changes by at most 30 % in 4 km, as the snow does | 1 |
| Inspector on all legs, before and after: nothing in the train, no new row. A picture of each crossing type, front and both windows | 2 |
| Two other places: Zürich line at 20 and 78 km | 2, 3 |
| Frame rate at Wakefield (km 24.8) and Lawrence (km 51.4), moving train | 2, 3 |
| Land without holes near Allston, both legs | Only if you touch terrain code |

Not necessary: photos of all stops, night, the scorer.

## How to stand at a place on this ride

The ride is not on the world loop. `npm run scene -- all boston-south --at 48.66` goes there ([`scene-toolkit`](../../../.agents/skills/scene-toolkit/SKILL.md)), and so does the inspector, with the built site and without sound:

```sh
npm run build
node tools/station-refs/suspects.mjs --line boston-south --at 48.66,0 --open 1          # km from Boston South, metres left of the line
node tools/station-refs/suspects.mjs --line boston-south --at 48.66,0 --sheet /tmp/line  # from above, from the train, satellite
```

Places for heights and bridges, in km: Charles bridge 6.3 · Cambridge 7.9 · Reading 28.0 · Merrimack bridge at Haverhill 61.5 · Wells 143.2 · Fore River bridge at Portland 191.9.

## Done means

The three dates look right at three places on two lines. No street ends in front of the bed. Each number of section 6 of the card is closed or has a reason. The card is up to date.

## Known traps

- Do not colour the hills by month. Date, latitude and height give the season, also in the south.
- #522 looked only near the switch and left holes 100 km away. After a change of terrain look at three far places.
- Without the private grass library the ground looks empty and the draw calls are too low.
- The map has one track at many stops and the game has two. A deck must span both.
- The tilt of the cars and the cant of the track in curves are not part of this brief.
- A change of the track plan ([`railPlan.ts`](../../../src/world/railPlan.ts)) moves houses and streets: run `towns.mjs` and `strips.mjs` again.

## Open questions for the owner

1. Level crossings: barriers that move, or barriers that stay closed while the train is near?
2. Rail height: closed on 2026-12-24. The line has its real way, height and ground (section 0 of the card).
