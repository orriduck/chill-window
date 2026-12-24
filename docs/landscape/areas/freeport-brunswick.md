# Freeport to Brunswick, Maine

Reviewed 2026-12-24. The playable route ends at Brunswick. Use the [Portland approach](portland-freeport.md) for the change of direction at Portland Transportation Center.

## A. Track and stopping points

Follow the connected Portland Subdivision, Brunswick Branch from Freeport stop node 2446574840 to Brunswick stop node 2702928772. The markers are 13,862.29 m apart. The stopping references lie 20 m and 12 m east of the respective markers, giving 13,854.29 m of travel. The train stays on the station track through the points west of Union Street. Track 1051912444 passes on its left. The last 307 m of mapped track provide a view through Maine Street. The service reverses on the same track before those points and adds no crossover.

[Downeaster station guide](https://amtrakdowneaster.com/stations/brunswick/) and [Amtrak BRK](https://www.amtrak.com/stations/brk.html) locate the passenger entrance at the head of Station Avenue. The station building, the entrance and the stopping reference are distinct points. The atlas line connects the two rail markers. Only the operating route uses the stopping offsets.

## B. Terrain and structures

The [USGS 3DEP](https://www.usgs.gov/3d-elevation-program) Maine South Coastal 2020 A20 public-domain 1 m bare-earth tiles include 19_x41y486 and 19_x41y487. Horizontal datum NAD83 / UTM zone 19N, vertical datum NAVD88. The 13 samples across each 500 m strip repeat every 25 m. The last 80 m on either side blend into regional terrain. No new voids required infill on this leg. The shared Portland profile retains its 274 coarser samples. Smoothed, grade-limited ground gives an estimated rail level of 19.8 m at Brunswick. The platform zone is level. No surveyed rail-head heights were available.

There are 11 road and pedestrian crossings between the stopping references. The east sidewalk of Union Street (way 1421647268) shares node 13064520343 with the rails and lacks a crossing tag. Include it in the crossing surfaces and clearance tests. No additional bridge-tagged railway spans or qualifying open-water polygons intersect the close corridor in this extract. Small drains and culverts have no assumed spans.

## C. Station

The [station development](https://commons.wikimedia.org/wiki/File:Brunswick_Maine_Street_Station_development,_January_2013.jpg), [platform](https://commons.wikimedia.org/wiki/File:Brunswick_station_platform,_January_2013.jpg) and [train at the platform in 2025](https://commons.wikimedia.org/wiki/File:27.05.25_Brunswick,_ME_740_and_104_(54585443221).jpg) informed the original illustration and mesh. Use the two-storey outline 262112678, grey siding, pale trim, pitched roof and light flat canopy occupying the mapped shelter interval. The depot height, roof sections, lamp spacing, finish and shelter dimensions are visual estimates. The high platform is immediately to the right of the running track. The mapped parallel track lies on the other side. Do not insert a second track between train and platform.

Platform 542756584 projects to −132.84 through +2.52 m along the track. Only part of the train can board alongside it. The playable ten-unit body spans approximately −148.64 through +40.69 m with the reference at +12 m. The two nearest pedestrian crossings are at −155.81 and +141.60 m. Allowing one metre from each centre for the path gives about 6.17 and 99.91 m to their edges. Union and Maine street centrelines are at −163.19 and +154.52 m. The 301 m survey train cannot fit between the pedestrian crossings at any stop offset. Keep that limitation explicit. Do not lengthen the platform or move a crossing.

## D. Town and open line

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, [Maine extract](https://download.geofabrik.de/north-america/us/maine.html), data dated 2026-12-23. Use the station plan for the platform district, mapped roadside buildings and streets outside the station strips, and the established Maritime forest and distant terrain. The region supplies tree species and distant cover. Individual trees and untagged building heights are estimates. No reference photos are distributed.

## E. Rebuild and check

Follow the [Portland extraction order](portland-freeport.md) through coast_features.py. Bake r2-brunswick with the local station tool, regenerate strips and the coast towns, then regenerate the measured-line index and atlas from the same controls. Check the branch with portlandMotion, downeaster, portlandStations, portlandTowns and shuttle tests. Set AUDIT_ALL=1 to include every station mesh. Board Brunswick from the regular atlas at both widths and resume a departing save. Use a tagged ride from Freeport for the final approach, dwell and automatic return. A raw global-distance jump misses the branch.
