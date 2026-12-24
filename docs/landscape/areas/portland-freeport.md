# Portland Transportation Center to Freeport

Reviewed 2026-12-24. This is the Downeaster movement north from the existing Portland platform. Passenger distances count the movement back to the main line.

## A. Line and operations

The [NNEPRA operating diagram, page 7](https://www.nnepra.com/wp-content/uploads/2024/04/Portland-Train-Station-Slides-Final.pdf#page=7) and [service plan environmental assessment, page 51](https://www.nnepra.com/wp-content/uploads/2021/11/NNEPRA-Downeaster-SDP-EA-Final_signed-compressed.pdf#page=51) show why a through move needs two changes of direction. From Portland, travel 1,161 m south through existing switch 1870652839. Clear the switch before changing cabs. The return runs the same path in reverse. The game allows 45 s at the change and puts the reference coach 55 m past the switch. Both are operating estimates. The train stays on the shared track throughout. No new crossover or passenger stop.

The rail trace follows connected main-line ways from the switch. It carries the mapped speed changes and five tagged rail spans. From the change to the stop at Freeport is 31,126 m. The full leg is 32,287 m. The remaining mapped rails in front of a stopped train provide sight distance.

## B. Ground

[USGS 3DEP](https://www.usgs.gov/3d-elevation-program) public-domain bare earth, Maine South Coastal 2020 A20, 1 m, NAD83 / UTM 19N, NAVD88. Sample every 25 m at 13 offsets to 250 m either side. The 274 void samples use seamless 1/3 arc-second ground. The grade is estimated from smoothed ground, interpolated across tagged bridge spans and limited to 2%. The Freeport stop plane is about 39.4 m. Blend into the inherited Portland reference at the junction and regional terrain between 170 and 250 m. No surveyed rail-head heights or water-gauge readings are implied.

## C. Stop and platform

[Downeaster](https://amtrakdowneaster.com/stations/freeport/), [town](https://www.freeportmaine.com/283/Downeaster-Train-Service), [station history](https://www.greatamericanstations.com/stations/freeport-me-fre/) and [platform photograph](https://commons.wikimedia.org/wiki/File:Freeport_station_2026.jpg). Depot Street has an open gabled shelter on light posts beside the shops. The original station illustration and model use these shapes and colours. No third-party picture is included.

[Platform 665883474](https://www.openstreetmap.org/way/665883474) projects to −81.1 through +42.6 m relative to stop 2446574840. The fitted high deck is 124 m long. Parking the reference coach at +20 m leaves the surveyed 16-car envelope at approximately −253.7 through +48.7 m. The nearest crossing centres are West Street at −281.6 m and Bow Street at +180.0 m. Both stay clear, even with half a road width allowed. The platform serves only part of the train. Do not stretch it to the train length.

### Freeport shelter and forecourt

The December 23 Maine extract places the [shelter](https://www.openstreetmap.org/way/665883476)
between −15 and +6 m and about 3–10.6 m left of the line. [Two](https://www.openstreetmap.org/way/665883478)
[fence runs](https://www.openstreetmap.org/way/665883480) stop at −25 and +6 m. The
[footpath](https://www.openstreetmap.org/way/665883482) starts at the street side of the shelter,
then runs through [crossing 6233306599](https://www.openstreetmap.org/node/6233306599) on the car park lane.
The [street view](https://commons.wikimedia.org/wiki/File:Freeport_station_2026.jpg) shows steps
opposite that crossing and a ramp rising along the platform. A continuous back fence cut off both.

Leave a 4.9 m opening for the stairs and the level turn. Take the street posts down to the
apron and keep grass outside the walk. The seven treads, rail heights, ramp run and post
positions are photo estimates fitted to the existing deck. The crossing follows the path
through the mapped node. The track, stop marker and platform length stay fixed.

## D. Scenery

© OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright), [Geofabrik Maine](https://download.geofabrik.de/north-america/us/maine.html), 2026-12-23. Start in the Portland street grid, cross the Presumpscot, then pass through the wooded Falmouth and Cumberland corridor, Royal River and the shopping district at Freeport. The corridor bake keeps 2,428 mapped buildings and 1,086 street sections. The station plan owns its local roads, parking, paths, platform and buildings. Of 40 mapped crossings, 39 have an adjoining road or path. Node 101563015 lacks a matching road in this extract. The eleven water sections use clipped polygons and ground estimates. Road widths, span sections, railings, facade heights and colours are approximations. Far vegetation and skyline use the existing maritime region.

## E. Regeneration and checks

Run from the repository root with the Maine extract in `.cache/geofabrik/maine.osm.pbf`. Use `python3 tools/station-refs/portland/downeaster.py`, then `uv run tools/station-refs/portland/coast_ground.py` and `uv run tools/station-refs/portland/coast_features.py`. Use `node tools/station-refs/portland/bake.mjs --local --only r2-freeport`, `node tools/station-refs/portland/strips.mjs` and `node tools/station-refs/portland/towns.mjs --coast --fetch`. The runtime shares the Boston route station-plan loader. Check the coast separately from the Portland spur where their chainages overlap.

Run `AUDIT_ALL=1 npx vitest run src/__tests__/{core/portlandMotion,stations/portlandStations,roads/portlandTowns,core/shuttle,ui/worldMapData,core/atlasBoarding}.test.ts`. In a production build select Freeport from the list and the map, check both viewport widths, let the dwell expire, resume the save and verify onward travel to Brunswick followed by a second call at Freeport on return. Inspect the switch, open country, final approach and dwell in the normal lounge window. Keep measurements and screenshots outside the repository.
