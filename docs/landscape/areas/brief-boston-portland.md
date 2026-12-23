# Brief: Boston to Portland, the rest

**State:** on hold, ready to start. Written on 2026-12-23. Method: [`area-design`](../../../.agents/skills/area-design/SKILL.md). The [area card](boston-portland.md) holds the history. Its section 6 is the list of open points: read it first, because it is newer than this brief. This brief gives the order, the proof and the end.

## Goal

The owner rides from Boston South to Portland and wants no picture that is wrong for the date or for the place. The stations, towns, streets, the change of ends, and the smooth track at 160 to 200 km/h are done. Five faults are left. Two of them are in shared code, so each line gains.

## Work, in this order

| PR | Fault today | Way | Look here |
| --- | --- | --- | --- |
| 1 | **Far hills are green in winter.** They are in every winter picture | Give the season to the far hills in [`HorizonBandSystem.ts`](../../../src/world/regions/horizons/HorizonBandSystem.ts) and to the wood floor in [`WorldStreamer.ts`](../../../src/world/WorldStreamer.ts). One new value "bare wood" from [`season.ts`](../../../src/atmosphere/season.ts). Snow is there already; the leaves are not | Wells (north, `d` -116,367), 23 December, 13:00, both windows |
| 1 | **Lakes are frozen or open by region, not by date** | Multiply the value of the region (`frozenWater`) by a share of ice from `season.ts`: mean temperature of the 20 days before | A lake in July and in February |
| 2 | **Streets stop at the bed** where they cross the line | Export the streets again with `bridge`, `layer` and `railway=level_crossing`. Then one deck builder in [`legRoads.ts`](../../../src/world/stations/legRoads.ts): a bridge, or a level crossing | The street list tells: print each street that meets the line, then look at three. On the Zürich line: 20 km and 78 km |
| 3 | **A house on a steep slope is not drawn** | A stepped foundation. The rule of today is in [`LegTowns.ts`](../../../src/world/stations/LegTowns.ts): a house sinks up to 40 % of its height, shows at most 3 m of foundation, and gets floors below | Haverhill (north, `d` -34,623) |
| 3 | **At most 420 houses for each km** (`MAX_PER_KM` in [`towns.mjs`](../../../tools/station-refs/portland/towns.mjs)); the map has up to 1,342 | Measure first: frame rate at Newtonville, size of the two data files. Raise it in steps. Keep 420 if the frame rate falls | Newtonville (west, `d` 13,071), right window |

**PR 2 serves Zürich too.** 25 streets over the line between 17 and 79 km have no deck there: the street stops on both sides. Build the deck once for both lines. The decks near a stop come from `buildLineBridges` in [`StationKitGeometry.ts`](../../../src/world/stations/StationKitGeometry.ts): take its shape and materials. Also open there: a street tunnel without a mouth near 3,300 m.

## Limits

The train runs at up to 200 km/h on the open line and at 160 km/h past platforms (#525). That is 56 m in one second: judge what a rider sees at this speed, and measure the frame rate at it. Do not change the speed or the track plan.

The clearance box of the train: 1.62 m to each side, 0.12 to 5.6 m over the rail, on both tracks. The bake does not see `legRoads`, so PR 2 needs its own test for it. Steady 45 fps; Newtonville is the heaviest place (215 draw calls, 44.9 fps). First script at most 550 KB gzip. No rule for one place. Sound off.

## Necessary tests

| Test | PR |
| --- | --- |
| Three dates, 1 July, 15 October and 23 December: Wells, Zürich 20 km, Innsbruck 10 km | 1 |
| `season.test.ts`, `seasonalSnow.test.ts`, `stationPanoramaSnow.test.ts`; a new test: the ice changes by at most 30 % in 4 km, as the snow does | 1 |
| Pictures at each crossing type, front and both windows; clearance test for each deck | 2 |
| Two other places: Zürich line at 20 and 78 km | 2, 3 |
| Frame rate at Newtonville, Lawrence (north, -24,155) and Lowell (north, -241), moving train | 2, 3 |
| Land without holes near Worcester, both legs | Only if you touch terrain code |

Not necessary: photos of all 30 stops, night, the scorer.

## How to stand at a place on this ride

The ride is not on the world loop, so `ride-sweep.mjs` does not reach it. Write a saved ride before the page loads (`localStorage`, key `chill-window:journey-progress:v2`):

```js
{ routeDistanceM: 35704490 - d, visitedStationIds: ['boston-south'], backgroundTrack: null,
  boston: { route: 'worcester-barber-ptc-v1', stage: 'west', d, direction: 1, carry: 0, next: 164,
            phase: 'cruising', speedMs: 5, dwell: 0, hold: false } }
```

`d` is metres from Boston South. On the way to Worcester `stage` is `west` and `d` lies between 850 and 72,144. After it `stage` is `north`, `direction` is -1, and `d` falls to -166,703 at Portland. Tried on 2026-12-23 at `d` = 69,644, 71,444 and 66,144 (north). A wrong value starts the ride at Boston without a message, so read the distance on the screen first.

## Done means

The three dates look right at three places on two lines. No street ends in front of the bed. Each number of section 6 of the card is closed or has a reason. The card is up to date.

## Known traps

- Do not colour the hills by month. Date, latitude and height give the season, also in the south.
- #522 looked only near Worcester and left holes 100 km away. After a change of terrain look at three far places.
- Without the private grass library the ground looks empty and the draw calls are too low.
- The map has one track at many stops and the game has two. A deck must span both.
- The tilt of the cars and the cant of the track in curves are not part of this brief.
- A change of the track plan ([`railPlan.ts`](../../../src/world/railPlan.ts)) moves houses and streets: run `towns.mjs` and `strips.mjs` again.

## Open questions for the owner

1. Level crossings: barriers that move, or barriers that stay closed while the train is near?
2. Rail height: the line is level at the height of South Station. A survey would be a new package A. Is it wanted?
