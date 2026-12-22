# Three station approaches from the lounge

Compared with [#462 at b8d9a09d](https://github.com/orriduck/chill-window/commit/b8d9a09d331eb913352af77f400b9b3f8dd3f393) on 2026-12-22. The left half of each ride and top half of each still show the previous build. The right and bottom show this change. Zürich, Boston and Beijing retain their [previous evidence](../README.md). Only the following three of 38 baked packs changed content.

## Window scorecard

| Segment | Offset m / seat / yaw° / pitch° | FPS before → after | Max frame ms | What to look for |
| --- | --- | --- | --- | --- |
| Hongqiao [ride](shanghai.mp4) · [still](shanghai.webp) | −258 / 0 / 24 / 12 | 45 → 45.05 | 33.4 → 33.4 | Tracks, forked supports and roof edge replace the open lawn. The view through to the hotel is reduced. |
| Hongqiao [distance transition](edge.mp4) · [still](edge.webp) | −1450 / 0 / 8 / 16 | 45.05 → 45.05 | 33.4 → 33.4 | Follow the low roof line beyond the foreground trees and the hazy buildings beside it. |
| Gare de Lyon [ride](paris.mp4) · [still](paris.webp) | −191 / 1 / 280 / 8 | 45 → 45 | 33.5 → 33.4 | The hall windows are visible below the canopy before a train passes. The clock face stays hidden. |
| Penn approach [ride](ny.mp4) · [still](ny.webp) | −475 / 0 / 25 / 12 | 45.05 → 44.8 | 33.5 → 33.4 | Open approach, tapered retaining walls, then beams and a closed side wall. |
| Penn platforms [ride](station.mp4) · [still](station.webp) | −138 / 0 / 25 / 12 | 45 → 45 | 33.4 → 33.5 | Yellow edges, dark steel columns and suspended strip fittings under the deck. |

[Frame intervals, controls, hashes and sightlines](measurements.json) cover five pairs of 5 s runs. Each had p95 33.4 ms, zero intervals over 50 ms, no console or page errors and no backward movement. The near ring stayed ready at full reveal with a single triangle count in each pass. Visual inspection of the sampled sequences found no obvious flash or disappearance and return. Window mullions, foreground trees and passing trains temporarily mask the view.

Same M1 Max, Chrome WebGPU, loopback Vite, 1200 × 750, DPR 1, forward lounge, curtains and lamps off, terrain seed 20261213, clear dry June 21 at solar 14.5. After muted entry the [#461 controls](https://github.com/orriduck/chill-window/pull/461) and test hooks set a second-circuit locomotive offset. The normal controller then drove the train. Each run had a 400 ms lead-in. Engine timing uses the existing frame stability summary, separate from 30 fps canvas captures without the DOM overlay. The two videos have independent clocks. These short capped runs measure neither GPU margin nor mobile, cold-start or full landscape acceptance.

The Hongqiao distance clip enters the [1300–1700 m Ring B transition](../../../../../../src/world/stations/StationKitMaterials.ts). A vertex on the visible B mesh within 0.41 m of the chosen building corner moves from 1721.23 to 1647.54 m from the camera. Both B variants were active. The corner and the new shelter edge projected inside the frame at both ends. All new station details share their parent's A mesh, with no independent distance switch. Projection establishes framing only. Haze and trees limit identification of individual details. This checks entry into the blend, leaving its inner end untested.

## What was mapped and what was inferred

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The [station cards](../../../osm/) date from December 14 (Paris) and 16 (Shanghai and New York), 2026. Coordinates below are metres along the station axis and to its left. Photos were used for observation only. The [roadmap](https://github.com/orriduck/chill-window/issues/204), [Blender RealScene](https://github.com/2606360985/repinsky-gamedev-skills/tree/main/blender-realscene) and [thu-living-map](https://github.com/FallmanGone/thu-living-map) informed the separation of map alignment, metric detailing and sightline checks. The [Terrarium](https://registry.opendata.aws/terrain-tiles/) terrain and station terrace remain the height reference, including the ramp ends. The 150 m grid cannot resolve an underground railway or surveyed curb levels.

### Shanghai Hongqiao

The south step of [roof 558909171](https://www.openstreetmap.org/way/558909171) moves from −242.55 to −217.4 m. Seven modelled islands sit between western tracks. The kit keeps 21 whole rail ways including their leads. The south return of [the terminal](https://www.openstreetmap.org/way/70364443) and the elevated departure road sit behind the shelter. Three connecting viaduct rows become one raised crossing and are removed from the flat road layer. The truss, forks and daylight strips follow [the platform view](https://commons.wikimedia.org/wiki/File:Platforms_of_Shanghai-Hongqiao_Station.JPG) and [a second view](https://commons.wikimedia.org/wiki/File:2010-07-22_Shanghai_Hongqiao_Railway_Station_platform.jpg). The [north exterior](https://commons.wikimedia.org/wiki/File:Shanghai_Hongqiao_Railway_Station_north_side.JPG) informed the glass and projecting eaves on the opposite side. Heights, pier placement and bay spacing are estimates. The crossing underside clears 11.5 m over the playable yard. The full eastern shed and forecourt remain incomplete. Neither the road nor the retained hotel gets an unobstructed close-up in this window.

### Paris Gare de Lyon

The [platform rail](https://www.openstreetmap.org/way/116046787) spans about ±77 m around its midpoint. The [67 m tower](https://www.openstreetmap.org/way/115948339) remains at (−142.15, −65.56), beyond the rail end. The through route continues past the real terminal. The [hall edge](https://www.openstreetmap.org/way/1161318094) from (−128, −71.6) to (73.2, −67.07) anchors the glazing. The 26 bays and upper [wing](https://www.openstreetmap.org/way/115948491) are approximations informed by [Hall 1](https://commons.wikimedia.org/wiki/File:Hall_1_Paris-Gare-de-Lyon.1.jpg).

At both ends of the clip, rays toward the near dial at about 48.35 m hit the opaque cabin trim `wall_right_cove_led_warm` at 1.00 and 0.93 m. The final dial centre is also above the image (normalized y 1.37). These two samples establish a specific obstruction in this seat. They say nothing about every seat or every point on the platform. The clock was left in place.

### New York Penn

From Poughkeepsie the [Empire Connection curves under West Side Yard](https://www.dot.ny.gov/display/projects/empire-corridor/repository/Appendix%2520E-Existing%2520Transportation%2520Conditions%2520Supporting%2520Documentation.pdf#page=18) into the west throat. The [FRA track diagram](https://railroads.dot.gov/sites/fra.dot.gov/files/2026-07/2026.07.13_Penn%20Station%20SOS_Phase%20I%20Report_FINAL.pdf#page=21) distinguishes that lead from the New Jersey tubes and shows the eastward tunnel connections. Real [platforms lie beneath the concourses](https://esd.ny.gov/sites/default/files/ESC-01-Project-Description.pdf#page=8). The game's continuous Poughkeepsie → Penn → New Haven ride simplifies the track connections and stays at surface grade.

Along the existing 118.4° station frame the approximate Ninth, Eighth and Seventh Avenue crossings are −430, −153 and +121 m. The 551 m enclosure runs from Ninth to Seventh. It has an 8.1 m entry soffit above the six playable tracks. The street house, avenue and outdoor clock tower are suppressed here. The platform detailing draws on [an older platform photo](https://commons.wikimedia.org/wiki/File:Acela_at_Penn_Station_2001.jpg) and [aerial context](https://commons.wikimedia.org/wiki/File:NYC_Penn_Station_aerial_vc.jpg). Dimensions, steelwork and non-emissive light fittings are designed for the existing clearance.

Ninth is a modelling boundary. The real [Manhattan West deck](https://www.turnerconstruction.com/projects/brookfield-financial-properties-manhattan-west-platform) extends west toward Dyer. A longer prototype brought surface trees and shop fronts under the ceiling. A faithful tunnel mouth, continuous covered approaches, lower track grade, independent street surface and underground lighting remain separate work. No movement, save data, route or stop coordinates changed.

## Reproduce

Rebuild the inputs when editing the source, then launch the local server.

```sh
blender -b -t 2 --factory-startup --python-exit-code 1 -P tools/asset-studio/blender/district_bays.py
npm run refs:stations -- kit --only shanghai-hongqiao
npm run packs:bake
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4512 --strictPort
```

From another terminal run the [probe](../../../../../../scripts/probe-district-window.mjs). Append one or more of `shanghai paris ny station edge` to limit the run. Use `DISTRICT_PORT=4513` and a separate output directory with a baseline server built from b8d9a09d for comparison.

```sh
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock node scripts/probe-district-window.mjs .verify/district-window
```

The 20 targeted tests in stationDistricts, stationPackLoader and yardTrackGraph passed. They include map-way preservation, crossing clearance and building intrusion checks. Candidate gzip bytes were 179532 (Shanghai), 480390 (Paris) and 432071 (Penn).
