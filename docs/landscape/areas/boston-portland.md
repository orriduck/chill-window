# Area card: Boston South to Portland

The method is in the [`area-design`](../../../.agents/skills/area-design/SKILL.md) skill. The line speeds are in [`speed.ts`](../../../src/world/boston/portland/speed.ts).

## 0. The line of today (2026-12-24)

| Part | Way | Metres |
| --- | --- | --- |
| Boston South – Allston | Main line to Worcester, beside the Pike | 5,615 to the stop behind the switch |
| **Change of ends** at Allston | The train stands 45 s, as at Portland | |
| Allston – Somerville | [Grand Junction](https://en.wikipedia.org/wiki/Grand_Junction_Railroad): under the Boston University Bridge, over the Charles, through Cambridge on the level | 4,900 |
| Somerville – Lowell Junction | Western Route by Malden, Wakefield and Reading | about 30,100 |
| Lowell Junction – Portland | The line of the Downeaster, as before | about 153,100 |

- **Length:** 193,927 m to the coach stop, 311 km before. The older line went by Worcester, Ayer and Lowell. No way between the two stations has no change of ends: South Station and North Station have no rail link. The Grand Junction is the real link for empty trains.
- **Way:** [`line.py`](../../../tools/station-refs/portland/line.py) finds it on the map and writes `plan.json`.
- **Rail height:** [`ground.py`](../../../tools/station-refs/portland/ground.py) reads USGS 3DEP every 25 m. The rail lies 2 m to 57 m above the sea and has at most 2 % grade. It is **estimated**: the ground of the track, abutment to abutment on bridges, level at stops. The ground beside the line is measured to 3.8 km on both sides.
- **Bridges, level crossings, water:** [`features.py`](../../../tools/station-refs/portland/features.py) gives 60 bridges, 101 crossings and 206 pieces of water. Place, length and direction are mapped; the shape of a bridge is estimated.
- **Check:** `npm run check:heights`. Middle error 1.0 m, worst 5.5 m, over 95 places. The old level line fails it.
- **Not real yet:** the first 5.4 km are level. Tracks and roads there have their surveyed heights against this level rail. Eight new stops (Malden Center to North Wilmington) have map outlines and no photo check. The train does not call at them.
- **Saved rides** from Lowell Junction on keep their place. A ride that was on the part by Worcester starts again at Boston South.

Sections 1 to 5 are the audit of 2026-12-23 (v2.4.262) on the older line. The rows from Boston Landing to Lowell are not on the ride any more.

## 1. How it was judged

- Five views for each site: the window height on both sides at the platform, one view from outside, and both sides 1 km before. All on 2026-07-01, 13:00, clear, in the production build.
- **Near** and **far** use the tests of the owner: near is the building, side, size, platform, ground, material and the strip beside the track. Far is the land behind the station.
- **Proven:** all faults below were seen in these views. Distances were measured in the models against the line.
- The photos are only for comparison. Nothing is copied from them.

## 2. Result

| Station | Real | Near | Far | Why |
| --- | --- | --- | --- | --- |
| Boston South | [photo](https://commons.wikimedia.org/wiki/File:South_Station_-_Boston_%2854960819568%29.jpg) | yes | yes | Pilot of #482, not changed here. Faults: smooth bare bed 1 km out, blank strip between the bed and the streets |
| Back Bay | [photo](https://commons.wikimedia.org/wiki/File:Back_Bay_station_from_Dartmouth_Street,_September_2025.jpg) | no | no | Real: covered platforms under a hall. Game: open slabs and a pit in a brown meadow; the hall is missing. City blocks stand on hills |
| Lansdowne | [photo](https://commons.wikimedia.org/wiki/File:Fenway_Center_deck_and_Lansdowne_station_footbridge,_July_2021.jpg) | no | no | Real: two high platforms, footbridge, glass canopies, Fenway blocks. Game: one bare slab in a forest |
| Boston Landing | [photo](https://commons.wikimedia.org/wiki/File:Boston_Landing_station_from_Everett_Street,_August_2018.jpg) | no | no | Real: high island, canopy, bridge, glass offices, Mass Pike on one side. Game: slab in a meadow, forest behind |
| Newtonville | [photo](https://commons.wikimedia.org/wiki/File:Inbound_train_arriving_at_Newtonville_November_2023_2.jpg) | no | no | Real: low platform in a cutting beside the Mass Pike. Game: platform too high, level ground, no motorway wall |
| West Newton | [photo](https://commons.wikimedia.org/wiki/File:Eastbound_Train_West_Newton.jpg) | no | no | As Newtonville |
| Auburndale | [photo](https://commons.wikimedia.org/wiki/File:Outbound_Worcester_Line_train_1561_at_Auburndale_June_2025.jpg) | no | no | As Newtonville. Houses are blank blocks |
| Wellesley Farms | [photo](https://commons.wikimedia.org/wiki/File:Outbound_train_at_Wellesley_Farms_2.jpg) | no | no | Real: stone shelter with a hipped roof, road bridge. Game: no platform beside the seat, no shelter |
| Wellesley Hills | [photo](https://commons.wikimedia.org/wiki/File:Wellesley_Hills_station,_March_2013.JPG) | no | no | Real: stone depot with a tiled hipped roof. Game: blank concrete box at the right place |
| Wellesley Square | [photo](https://commons.wikimedia.org/wiki/File:Wellesley_Square_mini-high_platforms_August_2025.jpg) | no | no | Real: cutting, long canopy, trees. Game: blank wall 7.8 m from the track |
| Natick Center | [photo](https://commons.wikimedia.org/wiki/File:Natick_Center_August_2025_2.jpg) | no | no | Real: two high platforms, long canopies, ramps. Game: slab, blank wall fills the right window |
| West Natick | [photo](https://commons.wikimedia.org/wiki/File:Outbound_train_leaving_West_Natick_station,_May_2017.JPG) | no | no | Real: gabled canopy on posts. Game: slab only |
| Framingham | [photo](https://commons.wikimedia.org/wiki/File:Framingham_Station_overview.jpg) | no | no | Real: long canopy, lift towers and footbridge. Game: slab; a block 2.8 m from the track |
| Ashland | [photo](https://commons.wikimedia.org/wiki/File:Ashland_MBTA_station,_March_2022.JPG) | no | no | Real: two brown towers and a truss footbridge. Game: slab and car park plate |
| Southborough | [photo](https://commons.wikimedia.org/wiki/File:MBTA_Worcester_Line_train_5530_at_Southborough_August_2026_1.jpg) | no | no | Real: gabled shelters. Game: slab; a block 3.5 m from the track |
| Westborough | [photo](https://commons.wikimedia.org/wiki/File:Outbound_train_leaving_Westborough_station,_August_2026.jpg) | no | no | As Ashland |
| Grafton | [photo](https://commons.wikimedia.org/wiki/File:Grafton_MBTA_station,_Outbound,_North_Grafton_MA.jpg) | no | no | As Ashland, with a blue canopy |
| Worcester Union | [photo](https://commons.wikimedia.org/wiki/File:Worcester_Union_Station_in_the_morning_July_2025.jpg) | yes | no | Towers, hall, canopy and yellow edge are there. Faults: trees stand on the platform and against the hall; forest starts behind the first block |
| Ayer | [photo](https://commons.wikimedia.org/wiki/File:MBTA_Fitchburg_Line_train_413_departing_Ayer_July_2026_1.jpg) | no | no | The line of the game turns on the wye and never touches the platforms. Blank wall 5.8 m from the track |
| Lowell | [photo](https://commons.wikimedia.org/wiki/File:MBTA_train_at_Lowell_station_%281%29,_June_2026.JPG) | no | no | Real: terminal with a car park bridge over the tracks. Game: footpath outlines lie on the ground as thick white bands |
| Ballardvale | [photo](https://commons.wikimedia.org/wiki/File:MBTA_Haverhill_Line_train_5252_arriving_at_Ballardvale_station_September_2026.jpg) | no | no | Real: wood shelter, low platform. Game: blank wall fills the left window |
| Andover | [photo](https://commons.wikimedia.org/wiki/File:Inbound_train_at_Andover_station,_May_2017.JPG) | no | no | Real: brick depot of 1907 and an octagonal shelter. Game: blank wall 10 m from the track |
| Lawrence | [photo](https://commons.wikimedia.org/wiki/File:Lawrence_McGovern_Transportation_Center_from_South_Union_Street_July_2025.jpg) | no | no | Real: glass offices, white canopy, high platform. Game: blank walls on both sides |
| Bradford | **missing** | no | no | No photo found. Game: slab and blank blocks |
| Haverhill | **missing** | no | no | No photo found. Game: blank wall fills the left window. Bare ground also 1 km before: this is Bradford |
| Exeter | [photo](https://commons.wikimedia.org/wiki/File:Exeter_station_facing_north,_June_2014.jpg) | no | no | Real: red posts under a hipped canopy. Game: footpaths and blank blocks |
| Durham-UNH | [photo](https://commons.wikimedia.org/wiki/File:Downeaster_arriving_at_Durham_station,_May_2017.JPG) | no | no | Real: brick depot with a long slate roof. Game: no depot beside the platform, white path bands |
| Dover | [photo](https://commons.wikimedia.org/wiki/File:Dover_station_building,_June_2014.jpg) | no | no | Real: green wood depot with gables. Game: two blank walls 6 m from the track |
| Wells | [photo](https://commons.wikimedia.org/wiki/File:Wells_Regional_Transportation_Center_%28front%29_2011.jpg) | no | no | Real: yellow brick, green roof, cupola. Game: blank box on the platform. A lighthouse stands 5 km inland |
| Saco | [photo](https://commons.wikimedia.org/wiki/File:Saco_Transportation_Center_2026.jpg) | no | no | Real: brick with a tower. Game: blank wall 3.6 m from the track fills the right window |
| Old Orchard Beach | [photo](https://commons.wikimedia.org/wiki/File:Old_Orchard_Beach_station_%282026%29.jpg) | no | no | Real: wood canopy, fence, car park, beach town. Game: blank wall, forest |
| Portland Transportation Center | [photo](https://commons.wikimedia.org/wiki/File:Portland_Transportation_Center_2026.jpg) | no | no | Real: brick with gables and two cupolas. Game: blank box; the platform starts after the locomotive, so the coaches stand in a meadow |

## 3. Faults by cause

| Cause | Where | Share of the picture |
| --- | --- | --- |
| **A. Models have no building parts.** Each building is its map outline pulled up, in one concrete material: no windows, no pitched roof, no canopy posts, no platform edge. No tool in the repository can bake them again | 30 of 31 models. Worcester has its own model | Largest: up to 60 % of the window |
| **B. The strip beside the track is smooth and bare.** The site is pressed flat to 148 m on both sides and gets no grass, no ballast for the second track and no fence | 29 sites with `groundFit` | 30 to 50 % of the window |
| **C. The town ends at 170 m.** Behind it stands the general forest of the region | All sites after Back Bay | Horizon band |
| **D. Wrong height.** The platform top is 0.83 m over the rail at each site. The photos show low platforms (about 0.2 m) at most MBTA stops and high ones at Boston Landing, Lansdowne, Natick Center, Lawrence and the Downeaster stops | 30 sites | Small |
| **E. Blocks too near the track.** Portland 2.2 m, Framingham 2.8 m, Southborough 3.5 m, Saco 3.6 m, Old Orchard Beach 4.0 m, Wells 4.6 m | 6 sites | Large while it passes |

## 4. Faults in shared code

Seen in the test rides of 2026-12-23 (13:00, clear). The pictures are proven. The causes come from reading the code and from sampling the climate along the line. Other lines use the same code, so these need one shared fix.

F and G, the season and the climate of another line, are fixed: see section 5.

**B, more detail.** The white field up to the window at 99 km/h is the site of Wells, 470 m before the stop. A station area removes the grass within 44 m of the track ([`GroundCoverRing.ts`](../../../src/world/GroundCoverRing.ts)) and the fence ([`RailwayContinuity.ts`](../../../src/world/trackside/RailwayContinuity.ts)). The site here is 860 m long and the platform of Wells is 61 m, so most of it stays empty. There is no ditch in any view. The track and road builders are shared with the work at Zürich: they are listed here and not changed.

## 5. Fixed

The table above is the state before the fixes.

- **A, D and E (v2.4.265).** 30 stations are built from shared parts ([`stationParts.ts`](../../../src/world/boston/portland/stationParts.ts)) and one layout each ([`stationPlans/`](../../../src/world/boston/portland/stationPlans)). [`bake.mjs`](../../../tools/station-refs/portland/bake.mjs) writes a layout from OpenStreetMap and the hand-made entry in [`specs.json`](../../../tools/station-refs/portland/specs.json). Bradford and Haverhill are marked as estimated. The train stops 60 m earlier at Portland, beside the platform. A test keeps all parts out of the space of the trains.
- The map shows one track at the Downeaster stops and the game has two. There the platform and the depot stand up to 8 m further out than on the map.
- **F and G (v2.4.268).** One season ([`season.ts`](../../../src/atmosphere/season.ts)) now gives the snow, the air temperature, the leaves, the grass and the forest floor from date, latitude and height. All lines use it. This line gives its real place: the map position, the ground height (USGS 3DEP) and the plane through the NOAA normals 1991–2020 of [Boston Logan](https://www.ncei.noaa.gov/data/normals-monthly/1991-2020/access/USW00014739.csv), [Worcester](https://www.ncei.noaa.gov/data/normals-monthly/1991-2020/access/USW00094746.csv) and [Portland](https://www.ncei.noaa.gov/data/normals-monthly/1991-2020/access/USW00014764.csv).
  - Snow on 23 December: none at Boston, 10 % at West Natick (46 m), 48 % at Grafton (112 m), full at Wells. It changes by 15 % at most in 4 km. On the world loop, temperatures change over a whole leg and no longer within 4 km.
  - Coloured leaves in December: proven in a real run. Trees and leaves differ in their timing, and the late ones already stood in the first days of spring, when the library still shows red. With only the season value moved from 0.92 to 0.87 all colour went. The timing spread is now 0.04 instead of 0.05, so that every tree is bare in winter.
  - Grass is green in early summer, dry in August and brown from late October. It stays green where January is mild, as at Zürich.
- **B (v2.4.267).** The pictures of the audit were made without the private grass library. With it the stops have grass, but it grew over streets, paths, car parks and side tracks. Around the 30 stops both kinds of grass now keep off the real outlines of platforms, buildings, roads, paths and tracks. The ground beside the bed is lower: both tracks show their full ballast shoulder and gravel path, and a ditch 0.75 m deep follows. Correction: the second track had ballast before, but the ground covered its shoulder. The line fence runs past Boston Landing, Newtonville, West Newton and Auburndale, where the photos show one. [`strips.mjs`](../../../tools/station-refs/portland/strips.mjs) measures the finished stations, so that no ditch or fence meets a platform or a road. A test repeats the measurement. Other lines keep their old rules.
- **Points from the review of v2.4.265.** Back Bay stands in a covered cut: the map covers the line from 172 m before the stop to 804 m after it. The stop has walls, columns, ceiling lights and a dark platform, and the shared cover closes the rest. The map shows an island platform between the two Worcester tracks. The game has no room for it, so the platform stands beside track 2. Road bridges have beams and closed abutments (the loose roof at Wellesley Farms was such a bridge). Trees keep off the Worcester hall and platform. Shops and works take their use, floors and material from the map or vary by place, and a side without a street has few openings, a loading door and pipes. Floors without a map value are estimates.
- **C (v2.4.270).** The real houses up to 750 m from the line stand on both legs, 55,000 in all ([`towns.mjs`](../../../tools/station-refs/portland/towns.mjs), OpenStreetMap by the state files of Geofabrik). They are boxes with the real place, size and direction, drawn by the shared [`LegTowns.ts`](../../../src/world/stations/LegTowns.ts). A stop keeps its own houses, and the towns start where these end. Trees are thinner between the houses.
  - Measured: place, outline size and direction. Estimated: colours, roof shapes and most heights.
  - Left out: sheds and garages, houses under 45 m² (under 90 m² beyond 300 m), and in cities all but the 420 nearest and largest houses of each km. A house on a very steep slope is not drawn.
  - **Streets (v2.4.272).** The streets between the houses, 2,400 km from motorway to residential, lie on the drawn land in the asphalt and paint of the station kits ([`legRoads.ts`](../../../src/world/stations/legRoads.ts)). Another line needs only its own data file. Widths come from the road class. Streets end before the bed, so a street that crosses the line has no bridge or level crossing yet. Driveways, car parks and footpaths are left out.
  - The map has few houses between Durham and Saco outside the towns, so the woods there have few too.
- **Change of ends at Worcester (v2.4.276).** Both legs are in one world within 12 km of the switch, and nothing is built while the train stands. Each leg has a fixed piece of land and track past the switch (`ForkArm` in [`WorldStreamer.ts`](../../../src/world/WorldStreamer.ts)). [`UnifiedWorldSurface.ts`](../../../src/world/UnifiedWorldSurface.ts) joins the land of both, and the nearest leg owns each tree, house and street. The train stops 665 m past the switch, because its last car must clear it. Union Station is 273 m on the other side, so the train passes its platform and does not stop there.
- **Track plan and line speed (v2.4.279).** The map points had drawing errors of up to 2 m, which made kinks. [`railPlan.ts`](../../../src/world/railPlan.ts) lays one smooth line through them: straights, arcs and even transitions. It stays within 2 m of each map point and within 0.7 m at a platform. Rails, ground, stations, houses and streets all follow this line; run [`towns.mjs`](../../../tools/station-refs/portland/towns.mjs) and [`strips.mjs`](../../../tools/station-refs/portland/strips.mjs) again after a change.
  - The line speed is a choice for the ride, not the real limit: 200 km/h on the open line, 160 km/h on the freight line and past platforms. Each curve sets its own limit from its radius ([`curveSpeed.ts`](../../../src/world/curveSpeed.ts), sources in [`REFERENCES.md`](../../../REFERENCES.md)).
  - The ride takes 1 h 58 min instead of 3 h 46 min. Distances along the line did not change, so old saves keep their place.
- The single faults (Ayer, the lighthouse at Wells) are open. The photos at Exeter, Southborough and Lawrence show trees close to the track; the game keeps them 44 m away at a stop.

## 6. Still missing

- **Far hills in winter.** They stay green and show in every winter picture. Cause: the hill colour in [`HorizonBandSystem.ts`](../../../src/world/regions/horizons/HorizonBandSystem.ts) (`forestBase` of the ring, and the land of the city ring) and three floor colours in `WorldStreamer.ts` (`borealMoss`, `riverLoam`, `marshMoss`) do not read the season. Way: one more value "bare wood" in `SEASON_UNIFORMS`, used by all of them.
- **Frozen lakes** ignore the date. `uFrozenLake` in `WorldStreamer.ts` takes the value of the region alone. Way: multiply it by a share of ice from `season.ts`, from the mean temperature of the 20 days before.
- **Steep slopes have no houses.** `LegTowns.ts` drops a house when the land under it falls by more than 0.45 m per metre. Way: a stepped foundation for these houses. The land of the game is not the real land, so some slopes are too steep in the game only.
- **At most 420 houses for each km** (`MAX_PER_KM` in `towns.mjs`). The map has up to 1,342. Before a higher cap, measure the frame rate at Newtonville and the size of the two files.
- **Streets and bridges:** the 208 crossings to Portland and 55 beyond it are built since #595. What is left is in the list of the inspector: `node tools/station-refs/suspects.mjs --line boston-south`.
- The cars do not tilt and the track has no cant in curves.
- **One frame of 50 ms now and then.** Seen in 6 of 8 runs near Worcester (at km 70.9, 71.1 and 71.3; one of the six was 83 ms) and at km 41 and 48. The traced frames had only 6 to 10 ms of work on the processor. Four later runs of 24 s, at km 47.6 and 70.6 and at two places on the world loop, had none. So it does not belong to one place. The cause is not found; other programs also loaded the machine.
- Photos of Bradford and Haverhill.
- The rise of the rail in the first 5.4 km, at most a few metres.

## Portland platform access and distance, 2026-12-24

The walk from the depot to the train was absent. [OSM way 660608296](https://www.openstreetmap.org/way/660608296) is a covered footway with layer −1. The station compiler dropped it with the underground paths. [NNEPRA's location plan and platform photos, pages 35–39](https://www.nnepra.com/wp-content/uploads/2025/06/RFQ25-PTC-Platform-Rehab-12.pdf#page=35), show an above-ground passage with an open apron leading to the platform. The path shares node 6184979930 with platform 262115373. The parallel uncovered path 1448461660 stays separate.

Only the identified way gets a roof. The compiler uses the seven mapped points and joins the bays at each bend. The existing station parts represent the cover with pale panels and posts. Width 3.2 m and underside height 3.35 m are estimates. The last 16 m of the map line stay open to account for the apron and the platform's offset around the game's second track. The plan does not resolve the enclosed walls, ramp gradient or exact support positions. All pre-existing footprints remain in place.

The station sequence counts the full run: twice the stop at Allston minus the coach stop, 60 m short of the Portland map point, from the [rail geometry](../../../src/world/boston/portland/geometry.ts). The line file has this length.

## Open-line road approaches and river banks, 2026-12-27

At Dover and Saco the flat station ground extended onto the banks, then
fell to the 3DEP surface in the last 1.5 m of each bridge. Keep that
opening for the railway. Start returning the surrounding land to the
survey 30 m before the abutment. On the Portland side of Saco the lower
street still needs the existing approach profile for 28 m on each side
of the line. The outer bank takes over progressively out to 48 m.

The north survey uses paired columns with a cap at the road bridges
listed in `tools/station-refs/portland/crossings.py`. The pairs give
the span an open underside while retaining the original deck and pier
stations. They are an engineering approximation. Overhead imagery and
OSM establish the spans and roads, but do not measure the piers.

## The first ten minutes out of Boston, 2026-12-31

The audit is issue [#881](https://github.com/orriduck/chill-window/issues/881). PR #885 fixes its faults at their source:

- **Land of the west cut.** `westLand.py` measures it (3DEP, 1 m), relative to the real rail. `westLand.mjs` puts the walls, the mouth of the cover, the ramps, the lane paint and the slab that joins BU Bridge to Commonwealth Avenue on it. Run it after `boston-entry/west.mjs`.
- **Charles River.** `charles.py` writes the mapped river west of sheet north-163 (`charlesRiver.json`). The land falls at 0.4 through the water line.
- **Streets.** `towns.ts` clips a street only where it lies on a ramp or on the floor of the cut. The plan of Lansdowne lies on the measured land.
- **Joins.** Where a mapped street meets a deck of the plan, `JOINS` in `westLand.mjs` lays one slab over both ends (BU Bridge, Massachusetts Avenue, Charlesgate, Bowker Overpass, the ramps to the Pike). The deck clips the mapped street.
- **Tunnel mouths.** `boreOf` in `roadLevels.ts` gives each mouth of South Bay a bore with walls, a roof and a floor. A pier stands under its own deck; a straddle beam ends at most 2.5 m outside the deck.
- **Pike tunnel.** The road runs from the east mouths (1,871 m and 1,876 m) to the west mouth (2,846 m): two carriageways with lanes, walls, a roof and lamps, in the tile `r2-pike-2050`. The mouths and the line come from the map; the clear height of 4.4 to 5.6 m, the tiles and the lamps are estimates.
- **Street level at Back Bay.** The survey ends at 2,040 m and fades before it. The tops of its walls give the street from Clarendon Street (9.4 m over the rail) to Dartmouth Street (5.6 m). A lid lies over the railway between Clarendon Street and the station.
- **The city over the cover.** From 2,045 m to 2,849 m streets and houses stand over the rails (`OVER_COVER`, `HOUSES_OVER` in `towns.mjs`). `LegTowns.ts` puts such a house on the land over the tunnel. This holds only where the line is covered.
- **Essex Street and Mountfort Street.** One junction (`JUNCTIONS` in `westLand.mjs`): the two-way bridge and Mountfort Street, Essex Street straight on, the right-turn lane and its island, two crossings. Lanes, directions and crossings are from OSM. The widths of the footways and the curve from the bridge are estimates.
- **Back Bay.** The hall is `HALL` in `stationPlan.ts`. The land over it starts in one row of the terrain, not on a slope through the hall.
- **Banks of South Bay.** The land stands level with the top of its retaining wall, a wall goes on under a bridge up to the tunnel mouth, and the nose of a bank has an end wall (`groundCut.ts`).
- **Lansdowne.** A house keeps 1.5 m from the parapet of a deck (`westLand.mjs`). A low yard building has a flat roof (`city` in `specs.json`).
- **Cambridge.** A building pit of the survey at km 8.7 is filled (`PITS` in `ground.py`). Parks are lawns with single trees.
- **Car parks.** A garage of 600 m² or more is a car park: flat roof, concrete, floors.
- **Check.** `checkWest.mjs` stops a wall in a road, a ramp without a street, a street in the cut and a street that ends before the map does. The last one needs the map cache (`.cache/portland-towns/west-0.roads.json`). `runLeg.mjs boston-portland` runs it (`planCheck`).

Still open: the Hynes Convention Center is not a building in the map extract. Some streets more than 120 m from the line end early (Charlesgate, Jersey Street, Munson Street). Streets step in width where the map changes the class of a way (km 8.5). The district has few kinds of façade.

## Levels and ground of the first ten minutes, 2027-01-01

PR #916 measures which way is on top at each crossing and what each piece of ground is (`npm run scene -- layers`), and repairs the causes. Boston South km 0–5.4 and the north leg km 5.8–12.4, 300 m on both sides:

| | Right | Wrong | Not sure |
| --- | ---: | ---: | ---: |
| Crossings before | 328 | 264 | 17 |
| Crossings now | 511 | 57 | 17 |

Ground of a wrong type: 6.1 % before and 3.0 % now at Boston South, 13.3 % and 5.6 % on the north leg.

The data runs in this order. Each step reads the files of the steps before it. `DIR` is a folder of `layers` from before the step's own data:

```mermaid
flowchart LR
  G[ground.py] --> H[railHeights.mjs] --> D[roadDecks.mjs] --> R[sideRails.mjs] --> S[sideDecks.mjs] --> W[sideWater.mjs] --> L[cityLots.mjs] --> T[towns.mjs]
```

- **Rail at the Grand Junction.** The old profile was a mean over 225 m, so the line passed 0.4 m over Soldiers Field Road instead of 4.4 m. `railHeights.mjs` writes the measured climb.
- **Bridges.** `roadDecks.mjs` measures each road bridge and the bank that it goes on to. The cloud takes some wide bridges for land (McGrath Highway): such land counts as a deck when it stands 2 m over its sides. `sideDecks.mjs` adds the bridges of the map that the town data does not have.
- **Two decks of one road.** The cloud sees only the upper deck of I-93. `coverDeck` in `deckHeights.mjs` puts the lower one 7.5 m below it (an estimate), until the cloud sees it again.
- **Railways.** `sideRails.mjs` adds 55 km of main line, yard and metro beside the line, and cuts the land where a bridge bank covers a track.
- **Ground.** `cityLots.mjs` adds paths, yards, car parks and lawns; `sideWater.mjs` the river and docks out to 900 m; `cityHouses.py` the real outlines of 288 large buildings. A building beside the track ends 4.6 m from it. One that stands over the track, such as MIT building 46, leaves 7.2 m for the train.
- **Two height datums.** The kits of the west cut stand on the rail of the game at 9.54 m, the land of the north arm on the survey. They differ by 1.46 m at the switch.

Still wrong, 57 crossings:

- The South Bay interchange and the bus ramps at km 0.3–0.8 (11): ramps stand at the wrong height.
- Bridges over the Turnpike at km 1.8, 3.4, 4.6, 4.9 and 6.2 (7) stand about 2.3 m too high.
- The Charlesgate ramps at km 3.1–3.4 (5): the street below is not drawn.
- Boston University Bridge and Memorial Drive at km 5.1–6.3 (6): the paths on the bank, and the overpass at Reid Rotary.
- Green Line and the Community Path at km 9.5–10.1 (4): one of the two bridges is missing.
- McGrath Highway at km 9.6–9.7 (8): the second carriageway lies on the ground.
- I-93 and the Leverett Circle Connector at km 10.9–11.5 (11): service roads, steps and paths below the decks are missing, or stand at the wrong height. At five of them (km 11.13, 11.36 and 11.37) the deck of the game matches the point cloud: there the check misreads the stack.
- Rutherford Avenue at km 11.3–11.45 (5): its cutting, 270 m away, is missing.

The Muddy River is also missing between the lanes of Charlesgate at km 3.3.
