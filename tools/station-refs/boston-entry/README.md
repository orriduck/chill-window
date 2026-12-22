# Boston South departure geometry

This local prototype starts at Boston South when there is no saved journey.
An explicit Atlas boarding still uses the global timetable, including its through
version of Boston. The two models must never share the same train path.

## Sources and coordinates

The [station survey](../../../docs/landscape/stations/studies/boston-terminal.md)
defines the MassGIS terrain, local axes, orthophotos and lidar references.
The origin of the model is the track 4 midpoint, not the approximate Atlas dot.
[MassDOT existing operations](https://www.mass.gov/doc/appendix-e-rail-operations-analysis-technical-report/download#page=14)
supports the terminal arrangement and the Tower 1 diverging speed restriction.
[Amtrak](https://www.amtrak.com/skip-the-bus-to-boston-travel-to-boston-by-train)
identifies the three Boston-area NEC stops and the separate North Station service to Maine.

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.
The 2026-12-22 extraction uses the two station bounding boxes in the survey, the
API 0.6 box `-71.081,42.342,-71.055,42.3482` and
[NEC relation 14746320](https://api.openstreetmap.org/api/0.6/relation/14746320/full.json).
The signed way sequences in [the station plan](../../../docs/landscape/stations/arch/boston-south.fold.json)
and [the extension](../../../src/world/boston/nec.json) use negative IDs for reverse traversal.
The extension rows in `legs` record distance from the buffer, signed way, version,
first traversed node, tunnel tag, bridge tag and posted speed tag.
Follow consecutive shared nodes from 989097026 via the electrified crossover
85317973, track 5 and crossover 760661337 to NHB track 3. The connected path
continues toward Readville and Route 128. This is a possible track sequence.
Actual interlocking authority, grades beyond the station fit and platform
assignments remain unverified.

The source section in `track4.json` records [along, left, height, left-axis along,
left-axis left, left-axis vertical] every 2 metres from buffer node 8767217418.
The game stop is 34 m inside the buffer. The city and model use one fixed
survey origin at world X/Z (0,0), with the original game rail datum.
The first 466 m of `points` use the same rail section rounded for runtime.
Beyond that, project the way nodes into the survey frame and accumulate metric
chord length. Each row stores [distance, along, left, optional height, optional
vertical component of the left axis]. At the fit boundary keep the model tangent
and retain node 989097026 as a source control. The inherited prototype recesses
the platform C mesh to accommodate the game car envelope. The source polygons
are unchanged. Door release remains inhibited. The urban covers use the game's
clearance envelope on the mapped intervals. Their sections and the constant
rail height beyond the station are provisional.

## Frontage Road over the NEC

Sources checked on 2026-12-22. Positions use the track 4 frame above. All
distances in this section start at release (34 m from the stop block).
[OpenStreetMap way 48941502 v16](https://www.openstreetmap.org/way/48941502/history/16)
and ways 296741074 v6 and 48941547 v16 locate Frontage Road and its approaches.
The [USDOT bridge inventory](https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_National_Bridge_Inventory/FeatureServer/0)
has separate records for the 375.7 m main structure B1668182PDOTNBI
and the adjoining relief span B166818QVDOTNBI. Use the main structure's
10.4 m deck and 9.1 m clear roadway at the rail crossing. The 18.3 m tag
on the whole way would be much too wide here. The R clearance of 6.27 m
is an inventory minimum across the structure. It does not establish the
rail elevation at this particular track. The 2025 MassGIS aerial tiles
at level 18, rows 96970–96973 and columns 79325–79329, distinguish this
crossing from I-93 and the I-90 underpasses.

The rows of [frontage.json](frontage.json) are along, left, road height
relative to the station rail datum and cross slope toward positive left.
For the [2021 USGS point cloud](https://s3-us-west-2.amazonaws.com/usgs-lidar-public/MA_CentralEastern_1_2021/ept.json)
use EPT levels 8–11 intersecting EPSG:3857 offsets [−790,−120] × [−980,−220]
from the origin and heights [0,58]. Follow the station survey's conversion,
including the NAVD88 subtraction of 3.9088104 m. Keep bridge class 17 only.
Within 2 m along each section, take the median height within 2 m of the
interpolated way. Select points within 7 m laterally and 0.50 m vertically
of that band. Centre the section between the 0.7 and 99.3 percentiles of
the lateral offsets. At the south join interpolate the offset from 0 to
1.45 m over along −686.1 to −630. At the north join use −0.90 to 0 m over
−320 to −284.1. Fit height against lateral distance within 3.7 m of that
centre and 0.44 m of the median. The main crossing is near along −530 m.

The local Blender model uses an indicative box girder section, 1.93 m
total depth, with raised edges. Neither the girder dimensions nor exact
pier locations can be recovered from the overhead deck points. Piers are
omitted. The strips joining the flat district at each end are approximate.
Only the local district bake omits those three road rows. It retains the
other South Bay ways. Do not promote this model to the through-route pack.

## Southwest Corridor follow-up

For the approach to Ruggles use [DCR's park description](https://www.mass.gov/locations/southwest-corridor-park)
and the OSM box `-71.0901,42.3362,-71.0830,42.3416`. At 3.13–3.60 km,
park way 88779191 v34 is on the left, about 69 m or more from the centreline.
Wall 117737228 is over 200 m away. Neither supplies a right-hand railway
retaining wall. At 3,516.5 m the ISEC footbridge (667495959 v8) crosses
the route, followed by the Ruggles busway (1487859666 v5) at 3,534.5 m.
Using the same EPT levels, heights and datum with offsets [−3720,−3220] ×
[−2030,−1550], median class 17 returns within ±1.5 m along and ±2 m across
the track are +4.49 and +4.12 m respectively. Bare earth in the track band
falls from −2.70 m near 3,240 m to −3.18 m at 3,580 m. It cannot establish
top of rail. With the current provisional +0.1134 m rail profile, both
crossings would violate overhead clearance. Recover the actual railway
profile before placing either span, and cross-check the mapped approach
against the two measured decks.

### Open cut beside Snell Library

The [ISEC description](https://cee.northeastern.edu/news/new-pedestrian-bridge-connects-isec-to-main-campus/)
locates the footbridge across the tracks. It does not provide a soffit
profile. Even the *tops* of the two measured decks leave only 4.38 and
4.01 m above the provisional track. Compare 3.89 m for the highest coach,
5.56 m for the locomotive pantograph, 5.65 m for contact wire and at least
6.20 m for messenger wire. Ballast is 0.15–0.42 m below track level.
Neither span is modeled. Never continue a fitted open-air rail into a
bridge shadow without an independent vertical control.

[snell.json](snell.json) follows the 2021 EPT selection immediately above
using original echoes and flight IDs 100 and 101. Fields in metres are
distance from release, chord centre Z and X, unit right vector Z and X,
near and far wall offsets, top, rail estimate, then pavement heights at
right offsets 14, 17 and 19. The last five heights are relative to the
station datum. Project onto consecutive NEC chords in the track 4 frame.
For the wall, take the 20th and 80th lateral percentiles of echoes within
±2.5 m along, offsets 10–14 and heights −0.5 to 2.5. The median in a 0.7 m
band around the centre at heights 2.5–3.5 gives the coping level. The two
narrow faces with returns at intervening heights support an opaque screen.
Its finish, colour and buried foot are illustrative. The service road
[301735934 v8](https://www.openstreetmap.org/way/301735934/history/8) runs
behind it. Model only the sampled strip, using median heights in ±0.45 m
bands and rejecting points outside −2.2 to −1 m, including the elevated
returns near 3,415 m. No inferred lane paint, entrances or park boundary.

For each flight separately use ±7 m longitudinal windows on the exposed
cut, offsets −2.6 to 1.25 and heights −3.6 to −2.1. Scan lateral bins
(radius 0.125 m, step 0.025 m) for paired ridges at offsets −2.1 to −1.2
and −0.56 to +0.41. Rank by the 85th percentile of height minus 0.000012
times median intensity. Retain pairs 1.40–1.61 m apart whose mean peak
height (85th percentile within 0.115 m) exceeds the median between rails
by over 0.065 m. Average the accepted heights. Both flights support 18 of
22 sections. Four have only one accepted pair. Interpolate across the
missing 3,495 m bin only within this strip. Stop at 3,500 m. These are
rail-like ridges, not engineering survey control. Use their relative
height to seat the wall on the provisional game profile. Preserve the
surveyed plan and the existing railway. The ridge midpoint is 0.52–1.01 m
left of the mapped centreline. Accepted pairs rise 0.08–0.11 m above
intervening returns and differ by at most 0.01 m in mean elevation between
flights. This measures repeatability, not absolute accuracy. Echoes span
classes 1, 2 and 3. No bridge class is used to fit the ridges. The open
profile drops from −2.73 to −2.98 m relative to the station, with a measured
wall height of 5.52–5.91 m above the estimated rails. The service strip
remains behind that wall. Depth hits on the common mesh alone cannot
establish visibility of the pavement.

### Campus service lane, 3,290.7–3,390 m

Use [campus-edge.json](campus-edge.json) only on the local NEC approach.
The same [service road](https://www.openstreetmap.org/way/301735934/history/8)
curves from a right offset of about 22 m past the return of the
[concrete switchback](https://www.openstreetmap.org/way/666138918/history/5),
[stairs](https://www.openstreetmap.org/way/220526904/history/6) and
[connecting path](https://www.openstreetmap.org/way/220526901/history/5).
The 2.5 m mapped path runs are registered against the two observed sloping
surfaces. The road's five-metre strip represents the visible formation,
not a measured kerb-to-kerb width. The model stops on the land side of
[the earlier crossing](https://www.openstreetmap.org/way/89534010/history/5).
It supplies no deck, piers, stair count or inferred track grade.

Rows give release distance, centre Z and X, right vector Z and X, wall
offset, coping level, open rail reference, two walking surface levels,
lane offset and lane height. All elevations use the same vertical datum
as Snell. Use the original EPT echoes within ±0.72 m along each row.
Sample the median at offsets 13.2 ±0.68 and 15.8 ±0.72 m, heights −2 to
3.45 m on the switchback. The runs meet near +0.83 m at 3,326 m, separating
to +2.87 and −1.22 m at 3,356 m. Sample the lane within ±0.7 m of the
projected way, keeping heights −2.2 to −1 m. Outside the ramp use this
lower band for the apron. The last row uses the first Snell section.
Linearize the inner edge through offsets 11.17, 11.38, 11.54, 11.70 and
11.76 m at 3,290, 3,326, 3,358, 3,374 and 3,390 m. The crest outside
the landing follows the approximately +2.82 m cap or the higher walking
surface plus a representative 1.04 m upstand. Ignore higher scattered
returns. This is solid massing, not a survey of the railings. The side
wall thickness, colour and the short staircase envelope are approximate.

For vertical registration only, use the paired-ridge filter above at
5 m intervals. The 3,300 and 3,335 m windows have no passing pair,
so interpolate between adjacent valid offsets. Most early windows have
a single flight. The fit is less certain there. Keep all grade and
clearance decisions independent of the model's vertical translation.

### Why the two later spans stay open

[Massachusetts DPU 15-88, public notice](https://www.cityofboston.gov/cityclerk/docs/SKMBT_42015092022400-164984.pdf#page=1)
records a request for 19 ft 6 in on tracks 1–3 and 17 ft 6 in on tracks
4–5. These are requested clearances, not as-built rail or soffit heights.
In the ISEC window above, 231 class 17 echoes have a median of +4.49 m.
The other 36 are low returns at −3.20 to −2.99 m. There is no intermediate
soffit cluster and no resolved rail pair. The busway window contains 218
deck echoes and nothing else. The USDOT inventory query over
`-71.093,42.331,-71.077,42.344` returns B160884V8MBTNBI for **Ruggles
Street**, not the busway. Do not transfer its 4.82 m figure to the busway.
Query checked 2026-12-22.

## Local use

Run `node tools/station-refs/boston-entry/terminal.mjs` to rebuild the terminal
through the repository's Blender and Meshopt pipeline. Run
`node tools/station-refs/boston-entry/bake.mjs` for the matching district.
Both write only the local alternative models in `src/world/boston`. Existing
station packs are still needed for terrain, vegetation and other station data.
Use `node_modules/.bin/vite --host 127.0.0.1` with the prepared packs and a fresh
browser profile. Choose Start ride. Do not clear an existing user's storage.

Route 128 is a held boundary. The global leg to Portland heads the other way.
A future continuation needs a service decision and a verified connection.
The branch never splices a local distance into the Portland leg.
