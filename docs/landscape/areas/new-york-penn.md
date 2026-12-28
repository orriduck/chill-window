# Penn to New Haven Union

## Place and service

[New York Moynihan / Penn](../stations/new-york-penn.md) is a through stop on the open section.
[New Haven Union](../stations/new-haven-union.md) is 120,774 m from Penn.
Intermediate towns are scenery on this timetable.
From Poughkeepsie the train continues through Penn and New Haven to [Providence](new-haven-providence.md).

## A. Inputs

- [OpenStreetMap](https://www.openstreetmap.org/copyright) via Geofabrik, ODbL 1.0.
  The New York and Connecticut extracts dated 2026-12-23 have MD5 sums
  `3dc2e10f71c0ac430f49f8e2024089ca` and `c6d611b0d1fea2dbfb7505d241967c77`.
  Clip complete ways to WGS84 bounds −74.083, 40.676, −72.81, 41.405 and merge.
  [Line settings](../../../tools/station-refs/lines/penn-new-haven.json) use UTM 18N.
- Ground at Penn comes from the [10 km USGS grid](../../../tools/station-refs/3dep/README.md).
  New Haven has a 150 m terrain grid. Broad relief uses AWS Terrain Tiles.
  At 232 possible road crossings the [USGS 1 m 3DEP sources](../../../tools/station-refs/3dep/penn-new-haven.txt)
  supply 14,968 bare-earth samples in NAD83 UTM 18N, NAVD88 metres. These are approach heights.
  Bridge decks, railhead and foundations are model estimates. Terrain grids cannot locate a pier.
- Compare the [Penn railway references](../stations/studies/penn-west.md), the
  [Amtrak account of Union Station](https://www.greatamericanstations.com/stations/new-haven-ct-nhv/)
  and [CTDOT project 0301-0522](https://portal.ct.gov/-/media/dot/capital-plan/capital-plan---project-information-sheets-ffy-2026-2030.pdf#page=57).
  The station photo constrains materials and proportions. The project study discusses future canopy options.

## B. Ground and tracks

The mapped route via New Rochelle measures 120,774 m. Distances below follow that trace.
The stop uses the traced distance rounded to the nearest metre. The game retains its open-line horizontal alignment. Open-line heights use a
smoothed terrain estimate sampled every 100 m and blend into the New Haven approach between
110 and 118.4 km. Do not treat these as a surveyed rail grade under the river.
The first 371 m of mapped underground track belong to the station pack.
The generic bore takes over before the first long tube way and ends at +4,007 m in Queens.
The handoff near JO is a modelling seam inside continuous cover. It is not an outdoor portal.

New Haven's track frame uses [way 40896388](https://www.openstreetmap.org/way/40896388),
35.1 m from the station reference node, bearing 35.2°. The west approach goes via West Haven.
Use `track --no-settle` with this mapped frame and `rails --line-m 2000` for the station yard.
No dispatch assignment is known. The in-game platform sides remain right at Penn and left at New Haven.

## C. Roads and edges

On the Astoria viaduct the two Grand Central Parkway carriageways at km 9.6305 and
9.645 share one opening. The `sharedOpenings` rows give the two outer abutments
followed by the encoded underpass centres, in metres from Penn. The compiler checks
each centre against the crossing data before writing the shared span. The skew
clearance check still applies across the full width of the railway.

At 23rd Avenue the three mapped crossings at km 10.160, 10.1705 and 10.1925
share the opening from km 10.145 to 10.202. The outer bounds and approach
grades are estimates from mapped streets and Esri imagery. On both Penn
approaches, selected road benches reach the first terrain column outside
the ballast. The inner terrain columns and running rail heights stay fixed.
The 3DEP samples describe nearby bare earth. Road and deck heights relative
to the game rail profile remain estimates.

At Hell Gate the northern water edge met a high bank in one terrain sample.
The valley blends the bank into the bridge approach without changing the water
outline or the rail profile. The Esri imagery and mapped streets constrain the
plan. Nearby 3DEP bare-earth spot checks on 2026-12-27 supplied a height check
at Shore Boulevard. The slope, pier locations and road transitions are estimates.

Penn's original roads stay at their original heights. At New Haven the bridge ways
[Chapel Street](https://www.openstreetmap.org/way/94003135) and
[Olive Street](https://www.openstreetmap.org/way/216999486) use a design rise of 6.8 m
to clear the 5.6 m envelope including the deck underside.
On the open line 128 overpasses and 85 underpasses have fitted approaches.
Fifteen shallow passages and four footbridges without a clear stair landing remain unresolved.
Do not paint a road across the running rails simply because the map contains a bridge.
Three-lane motorway carriageways use an estimated 3.5 m per lane and 0.25 m shoulders.

## D. Station buildings

Penn's west wall returns and steelwork follow the existing bays from −430 to −306 m.
The roof and side walls extend from +121 to +371 m, narrowing at +320 m.
The [approach study](../stations/studies/penn-west.md#approach-enclosures) describes the
lined cuts west of the station and the limits of the model.
At New Haven the [Blender model](../../../tools/asset-studio/blender/stations/new_haven_union.py)
fits the mapped quadrilateral. It has a stone base, five arched window bays, brick office wings,
an attic band and the street marquee. The two inner platforms fit the playable tracks.
The outer islands are inset from mapped edges. Canopy pitch and building heights are estimates.

The [Union Avenue north corner](https://commons.wikimedia.org/wiki/File:New_Haven_Union_Station_from_Union_Avenue,_December_2016.JPG)
and [south corner](https://commons.wikimedia.org/wiki/File:New_Haven_Union_Station,_September_2018.JPG)
show seven full-height bays across each end, five along each wing, and two projecting
limestone bands. The [track elevation](https://commons.wikimedia.org/wiki/File:New_Haven_Union_Station_rear_panorama.jpg)
shows the narrow side lights and grouped attic windows above the five arches.
The [platform view](https://commons.wikimedia.org/wiki/File:New_Haven_Union_Station_from_platform.jpg)
and [canopy detail](https://commons.wikimedia.org/wiki/File:Tracks_and_Platforms_at_New_Haven_Union_Station.jpg)
guide the roof equipment and pale fascias. Checked 2026-12-24. Sash depths and equipment
positions are estimates. The barrel lights cover stair enclosures, so do not extend them
along the full canopy without locating the stairs.

The Connecticut extract above retains entrance nodes [2441601835](https://www.openstreetmap.org/node/2441601835),
[2441601855](https://www.openstreetmap.org/node/2441601855) and [2441601872](https://www.openstreetmap.org/node/2441601872)
on [way 42735092](https://www.openstreetmap.org/way/42735092). Fit the street arches between the two
main entrance centres. The [marquee photograph](https://commons.wikimedia.org/wiki/File:New_Haven_Union_Station_building_front_view.jpg)
shows double doors, transoms, brackets and ties. The walk follows the straight section of
[way 165741400](https://www.openstreetmap.org/way/165741400), with kerb cuts at the two crossings
(−16.6 and +16.3 m along). The north entrance connects to [way 236094844](https://www.openstreetmap.org/way/236094844),
a tunnel on layer −1. Leave the ground clear there until the passage is modelled.
Deck heights are relative to this baked street, whose surface at both crossings is −0.217 m.
The game apron is at −0.40 m. These are model measurements, not a surveyed street grade.

## E. Line to the next stop

| Distance from Penn | Window reference | Evidence and limits |
| --- | --- | --- |
| 0–4.01 km | Station steelwork to covered railway | Underground extent from railway tags. Exact tube and interior architecture unresolved. |
| 4.01–14.5 km | Queens grid, Hell Gate and Bronx Kill | Mapped approaches and cover. The Hell Gate arch needs a dedicated model. |
| 14.5–53 km | Bronx, New Rochelle, Greenwich | Mapped blocks, parks, highway decks and waterways. |
| 53–95 km | Stamford, Norwalk and Bridgeport | Mapped roads and towns. The shallow road crossings near Bridgeport need a rail survey. |
| 95–120.774 km | Housatonic, Milford, West Haven and Union Station | River widths from map polygons where available. Last approach is owned by the station kit. |

The East River and Housatonic polygons cross the track at 11,563 and 101,798 m from Penn.
The Earth relief grid alone includes bathymetry. Keep dry cells above the mapped bank using
the smoothed rail heights. Sample the 1 m USGS tiles at 30, 60 and 100 m on both sides of
each crossing. Their flat values of −1.62 and −1.35 m are estimates for the water surface,
not tide observations. Subtract the first profile estimate of 4.70 m for the game's stop-relative
levels. The 1,461 sections at 80 m intervals resolve the two channels. The track bed through
the water still reads as a grassy causeway. The shore data do not supply a bridge model.

To rebuild use the [area tools](TOOLS.md) in order. Feed `openline.py` railway lines and
`railProfile.mjs` the compressed trace. Run
`python tools/station-refs/estuary.py penn-new-haven profile.json.gz cover.geojsonl > banks.geojsonl`
with Shapely, NumPy and pyproj. Give `legscape.py` the same profile and `banks.geojsonl`.
The compiled profile supplies the height reference for the cross-sections.
For `legtowns.py`, `legcrossings.py` and `legroads.py` extract complete building and highway ways
within 740 m of the trace and use mapped river centrelines. Run crossings before roads.
The USGS sampler needs rasterio, numpy and pyproj. Set `CHILL_REFS_CACHE_DIR` for a private cache.
Run `node tools/station-refs/lib/lines.mjs`, then
`node tools/asset-studio/build-station-hero.mjs --only new-haven-union` and bake both packs.

## Checks and limits

Check the ordinary lounge window at departure, +3.85, +9.8, +58.6 and +118.7 km,
then arrival at New Haven and departure for Providence. Use the original camera orientation in both directions.
The [shuttle tests](../../../src/__tests__/core/shuttle.test.ts) check the stop sequence and
[coverage tests](../../../src/__tests__/track/pennNewHaven.test.ts) check the boundaries.
A moving sample cannot establish visual fidelity over the entire leg.
