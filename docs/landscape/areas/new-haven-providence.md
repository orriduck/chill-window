# New Haven Union to Providence

[New Haven Union](../stations/new-haven-union.md) is 120,774 m from Penn.
[Providence](../stations/providence.md) is 182,019 m from New Haven.
The shuttle from [Penn](new-york-penn.md) stops at New Haven in both directions and continues to [Boston South](providence-boston.md).
New London, Westerly and Kingston are on the trace. The timetable passes them without a stop.

## A. Inputs and distance

- [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Geofabrik extracts dated 2026-12-23.
  Connecticut MD5 `c6d611b0d1fea2dbfb7505d241967c77`, Rhode Island `39fa81018838fd0f1e83f9b3ae4a54e3`.
  Clip complete ways to WGS84 bounds −73.05, 41.21, −71.25, 41.98 and merge.
  The Providence station area also uses Massachusetts `8a9d78ddb3a10b65de9b8e21dfbf1727`.
- Trace connected railway ways with [the line settings](../../../tools/station-refs/lines/new-haven-providence.json)
  and `openline.py` in UTM 18N. The path measures 182,018.98 m. Round once to the nearest metre.
  Both traces meet at [node 7103297842](https://www.openstreetmap.org/node/7103297842) on way 222719321.
  This control on track 8 lies 37.3 m from the station model origin on track 3. Only the station kit
  and its local running lines define the platform geometry. Both passes use the same stop and tangent.
  Combined with Penn to New Haven it measures 302,793 m.
- The 120 m grid puts the stops 120,752 m and 182,056 m apart in the game. The first leg
  fits its 22 m difference into the grade handoff to New Haven. The second spreads its
  37 m over survey km 12–144. Keep all bridge, street and tunnel records in survey metres.


## B. Ground and railway

The station frame is 41.8292462, −71.4132725, bearing 44°. The reference node is 2.8 m from
[covered Amtrak track 94667142](https://www.openstreetmap.org/way/94667142).
This way supplies the platform tangent. Actual train assignments are unknown.
A straight section from −188 to +28 m accommodates the consist. Its 48 m transition departs from
the curved map line by up to 11.3 m at the checked points on the closed east approach.
The station trace guides local curves. Beyond that range the game uses its own plan with scenery
indexed by surveyed metres. Rail heights are smoothed estimates from AWS Terrain Tiles.
The 150 m station grid cannot resolve the western cut. The last exposed pieces of the switch fan
end at the bank, retaining the full source ways. The east running pair is counted once.

## C. Roads and water

The [22 USGS 3DEP tiles](../../../tools/station-refs/3dep/new-haven-providence.txt) provide
1 m bare earth, NAD83 UTM 18N and 19N, NAVD88 metres, CT Statewide C16 and RI Statewide D22.
Sample 12,320 approach points for 192 crossings, switching zones at 72° W. The 129 overpasses
and 58 underpasses use fitted decks and clearances. Two paths at 14,626 and 65,981 m, a street
at 65,410 m, Black Point Road and State Pier Road lack a clear fit. They remain unresolved.
The mapped Orms Street bridge uses a design rise of 6.8 m. Deck heights are estimates.

Keep the river polygons and subdivide the faces under the approach into 6 m cells.
Near the Woonasquatucket the 1 m raster reads 0.5–0.8 m beside the bridge and 3.0–3.4 m
on the approach. Use −2.5 m relative to the track for this short reach. The raster alone
does not establish the tidal level. The bank and island boundaries survive subdivision.

## D. Station and town

The [station model](../../../tools/asset-studio/blender/stations/providence.py) uses mapped footprints.
The dome, paired columns, stone facing and clock tower follow [Amtrak's station history](https://www.greatamericanstations.com/stations/providence-ri-pvd/).
Heights and details are estimates. The two occupied platform decks lie under the concourse.
The station kit adds the surrounding blocks, sidewalks, roads and yard.

The [island between tracks 3 and 5](https://commons.wikimedia.org/wiki/File:Providence_station_-_island_platform_for_tracks_3_%26_5.jpg)
shows round concrete piers under a continuous soffit and two suspended rows of lights.
Keep the existing beam grid and a clear walk on each side. The 0.94 m pier diameter
and hanger spacing are fits to the game islands. The photograph does not locate the
wall relative to the game's track centre, so that wall remains unresolved. Checked 2026-12-24.

## E. Open line and edges

The open line has 2,249 terrain and cover sections at 80 m intervals, 32,099 mapped houses within
580 m and 7,892 road rows within 260 m. River widths come from sections through map polygons,
including 477.5 m at the Connecticut and 405.8 m at the Thames. These two use the polygons
in place of centre-line strips. At New London the river opens into the Sound. The mapped
coastline and islands bound the tidal mouth. At 81,792 m the water lies on the right and the
built-up bank on the left. The 3DEP samples 30, 60 and 100 m either side of the Connecticut
crossing read −1.15 to −1.16 m. At the Thames they read −0.80 to −0.81 m, falling to −1.16 m
in the mouth. Both reaches use the low estimate of −1.16 m, or −4.26 m relative to the
3.10 m start of the profile. These estimates combine grids of differing accuracy and do
not resolve tides or measure the rail itself. At the Mystic the estimated rail is below
this water level, so this reach has no water plane pending better rail evidence.
Forest and settlement coverage
uses mapped classes. The station kits take over near the stops. Individual distant trees and
the bridge superstructures have no survey of their own.

Follow [the area build steps](TOOLS.md). Use `track --only providence --no-settle` and
`rails --only providence --line-m 2000` before building the kit.
For both legs export highway ways plus railway level-crossing nodes for the road pass.
Generate the profile and run `railProfile.mjs` before the terrain. Extract `w/natural=coastline`
from the same OSM clip using `osmium tags-filter`, then `osmium export --geometry-types=linestring -f geojsonseq`.
Run `python tools/station-refs/estuary.py new-haven-providence profile.json.gz cover.geojsonl coast.geojsonl > banks.geojsonl`
with Shapely, NumPy and pyproj. Use `banks.geojsonl` as the cover input for `legscape.py`.
Generate the towns, crossings and roads in that order, then rebuild the line
index, asset hashes and packs. Recheck the station frame, the two river approaches and both
terminal reversals when changing the trace.

## Bridge approaches and side streets (2026-12-27)

Checked the frozen OSM road ways against [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) and the line's USGS 3DEP 1 m ground profiles (NAVD88). The line settings use survey metres and heights relative to the rail. The ground samples constrain the banks. Road and deck transitions, including the extra clearance over the game's Clifton Street tunnel cover, are interpolated model heights.

- Refresh only crossing windows 34668–34672, 131662–131666, 155634–155637 and 159912–159916. Keep the mapped approaches at Horse Pond Road, Sherman Avenue, RI 403 and Crompton. Carry the nearby side streets to the same landing elevations. Use the skew of the US 1 and Liberty Street crossings at Westerly to keep supports out of the roadway.
- At the [Thames bridge](https://www.openstreetmap.org/#map=18/41.36401/-72.08169) start the final I-95 span at the existing (83991, −67.5) bend. Both pieces keep that node. This separates the pier pair from the access track below while preserving both paths. Run `python3 tools/station-refs/usBridgeJoints.py` after restoring the frozen road rows. Check the two adjacent 3 km tiles together.
