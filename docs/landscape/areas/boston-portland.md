# Area card: Boston South to Portland

Audit of the 32 station sites on the line by Worcester, on 2026-12-23, v2.4.262. The method is in the [`area-design`](../../../.agents/skills/area-design/SKILL.md) skill. The line speeds are in [`speed.ts`](../../../src/world/boston/portland/speed.ts).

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

**F. There is no single season.** Snow, air temperature, trees and ground colour each follow their own rule. All must follow date, latitude and height.

| What | What it follows now | Result on 23 December |
| --- | --- | --- |
| Snow on the ground | Date and climate normals ([`seasonalSnow.ts`](../../../src/atmosphere/seasonalSnow.ts)) | None at Boston and Ayer (snow line 125 m), full from Lawrence to Portland (snow line 477 m below sea level), at almost the same height |
| Air temperature | A fixed value for the region and the hour. The date is not used ([`GlobalClimateClock.ts`](../../../src/atmosphere/GlobalClimateClock.ts)) | 9 °C over full snow, 13 °C near Worcester |
| Trees | Date and latitude ([`treeJsSeason.ts`](../../../src/world/treejs/treeJsSeason.ts)), then a shift for each tree inside the tree library | Bare trees beside trees with green, yellow and red leaves. The shift is the likely cause, not yet proven |
| Ground and grass colour | A fixed autumn value for the region ([`BiomeRegistry.ts`](../../../src/world/BiomeRegistry.ts)) | Autumn ground all year |

**G. The climate is read from another line.** `sampleGlobalLocation` takes the place on the world loop at the same distance, not the place on this line. Worcester gets the climate of Providence. North of Lowell the climate changes from Boston to Portland in about 4 km ([`GlobalRailNetwork.ts`](../../../src/world/GlobalRailNetwork.ts)). This is why the snow starts within one ride.

**B, more detail.** The white field up to the window at 99 km/h is the site of Wells, 470 m before the stop. A station area removes the grass within 44 m of the track ([`GroundCoverRing.ts`](../../../src/world/GroundCoverRing.ts)) and the fence ([`RailwayContinuity.ts`](../../../src/world/trackside/RailwayContinuity.ts)). The site here is 860 m long and the platform of Wells is 61 m, so most of it stays empty. There is no ditch in any view. The track and road builders are shared with the work at Zürich: they are listed here and not changed.

## 5. Fixed

The table above is the state before the fixes.

- **A, D and E (v2.4.265).** 30 stations are built from shared parts ([`stationParts.ts`](../../../src/world/boston/portland/stationParts.ts)) and one layout each ([`stationPlans/`](../../../src/world/boston/portland/stationPlans)). [`bake.mjs`](../../../tools/station-refs/portland/bake.mjs) writes a layout from OpenStreetMap and the hand-made entry in [`specs.json`](../../../tools/station-refs/portland/specs.json). Bradford and Haverhill are marked as estimated. The train stops 60 m earlier at Portland, beside the platform. A test keeps all parts out of the space of the trains.
- The map shows one track at the Downeaster stops and the game has two. There the platform and the depot stand up to 8 m further out than on the map.
- **B (v2.4.267).** The pictures of the audit were made without the private grass library. With it the stops have grass, but it grew over streets, paths, car parks and side tracks. Around the 30 stops both kinds of grass now keep off the real outlines of platforms, buildings, roads, paths and tracks. The ground beside the bed is lower: both tracks show their full ballast shoulder and gravel path, and a ditch 0.75 m deep follows. Correction: the second track had ballast before, but the ground covered its shoulder. The line fence runs past Boston Landing, Newtonville, West Newton and Auburndale, where the photos show one. [`strips.mjs`](../../../tools/station-refs/portland/strips.mjs) measures the finished stations, so that no ditch or fence meets a platform or a road. A test repeats the measurement. Other lines keep their old rules.
- **Points from the review of v2.4.265.** Back Bay stands in a covered cut: the map covers the line from 172 m before the stop to 804 m after it. The stop has walls, columns, ceiling lights and a dark platform, and the shared cover closes the rest. The map shows an island platform between the two Worcester tracks. The game has no room for it, so the platform stands beside track 2. Road bridges have beams and closed abutments (the loose roof at Wellesley Farms was such a bridge). Trees keep off the Worcester hall and platform. Shops and works take their use, floors and material from the map or vary by place, and a side without a street has few openings, a loading door and pipes. Floors without a map value are estimates.
- C and the single faults (Ayer, the lighthouse at Wells) are open. F and G are open and need a shared fix. The photos at Exeter, Southborough and Lawrence show trees close to the track; the game keeps them 44 m away at a stop.

## 6. Still missing

- Photos of Bradford and Haverhill.
- Rail height and ground: the line is level at the height of South Station. Cuttings at Newtonville, West Newton, Auburndale and Wellesley need a survey (package A of the method).
