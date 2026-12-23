# Boston South departure geometry

Every Boston South departure starts on track 4 for Back Bay and Route 128.
The continuous global service ends at Providence. Select a station in the
Atlas to board a separate service, including Portland, Maine.

The original station numbers and distance offsets are stable. For a save
without the `south-nec-v1` tag, take its distance modulo the loop length.
Only the open interval (35,632,101 m, 35,880,925 m) is retired. This includes
the former Boston stop at 35,704,490 m. Both endpoints remain valid stations.
The first scene for a retired save is stationary on track 4. Continue writes
the route tag, visited stations and music choice. A cancelled preview writes
nothing. A tagged local save resumes at its own position even if the distance
overlaps that interval. The Atlas omits both retired polylines.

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
The local district originally omitted just the three Frontage Road rows.

## South Bay, Broadway ramp and I-93 northbound

Sources checked 2026-12-22. The [MassDOT Big Dig history](https://www.mass.gov/info-details/the-big-dig-project-background)
describes the interchange as a whole. The train crosses individual structures.
Of 13 mapped overhead axes from release +623 to +819 m, this model covers
Frontage, the Broadway ramp at +655.5 m and I-93 NB at +679.6 m. The station
bus/parking ramps are separate. The buried I-90 ways 296973324 and 8640073
at +526 and +586.5 m supply no overhead geometry. Neither those crossings
nor the later cut near Back Bay establish a visible tunnel portal here.
The Albany crossing and lower ramps still lack a reliable local rail-to-soffit
section. Do not lift them to fit this model.

* [MassGIS MassDOT Roads](https://www.mass.gov/info-details/massgis-data-massdot-roads),
  [inventory features](https://services1.arcgis.com/hGdibHYSPO59RG1h/arcgis/rest/services/MassDOTRoads_gdb/FeatureServer/0)
  in WGS84 bounds (−71.0615,42.3445) to (−71.0580,42.3478). RD_SEG_ID
  63124 is two-lane Frontage, 452466 is one-lane R12100 and 55774 is
  three-lane I-93 NB. At along −555 m the last two axes are at left
  90.92 and 110.66 m. The fitted sections have centres 90.32 and 110.37 m.
* © OpenStreetMap contributors, ODbL. Follow way 1119590978 to 8644525 v11,
  48941527 v8, [923721505 v4](https://www.openstreetmap.org/way/923721505/history/4)
  and 1484425981 v1. The other carriageway follows
  [8641144 v20](https://www.openstreetmap.org/way/8641144/history/20) and
  48941560 v17. Both crossings are northbound, one-way, layer 2. Use the
  USDOT inventory above for separate deck and roadway widths. B166828M5DOTNBI
  (Ramp LL) measures 9.8/8.5 m, B166618QXDOTNBI (NB) 16.5/15.2 m. Across
  constant-along sections the latter deck spans about 16.8 m. The 30.5 m
  OSM tag would cover adjacent space.
* [MassGIS 2025 ortho](https://tiles1.arcgis.com/tiles/hGdibHYSPO59RG1h/arcgis/rest/services/Massachusetts_Aerial_Imagery_2025/MapServer),
  zoom 20, rows 387884–387892, columns 317310–317315. At −540 m the bright
  traces are near offsets −3.1, +0.65, +4.4 and +8.05 m from the NB way.
  Use the resolved −590 to −490 m interval only, about 3.7 m spacing and
  5 m paint per 12 m cycle for the two broken lines. Paint width and colour
  are illustrative. The ramp carries only the resolved edge line.

[south-bay.json](south-bay.json) uses the Frontage frame and NAVD88 reduction
above. Each row gives along, left, road surface height and cross slope, plus
half width for the merge. Extend the same USGS EPT selection by offsets
[−990,−355] × [−1740,−900] m. Sample class 17 within ±2 m along and ±1.8 m
of each fitted centre, then fit a line to returns within 0.40 m of the
median, trimming 1.5 m at each deck edge. At −760 to −670 m exclude heights
over 13 m in the station frame to separate a higher flyover. Interpolate
the two hidden NB rows −720 and −700 from −740 and −680. At −480 to −340 use
the combined edges and ±1.8 m along with a 0.5 m height band. The class 17
returns end around −400, so the fit continues on the exposed road surface.
Per-row 90th percentile absolute fit residuals there are 0.086–0.115 m.
Only the outer edges are surveyed at the merge. The shared 37/63 split is
a mesh seam. Model the Broadway transition through the lower 3.25 m band
at −728.3 m, well below the crossing flyover.

Rebuild with the three commands under Local use. The district drops the six
replaced ribbons and shortens two approaches. The −800, −1410 and −312.4 m
joins follow decoded skewed asphalt edges with a 35 mm recessed overlap.
The parapets, 1.93 m box depth, end returns and short kit tapers are visual
approximations. The structure has no conjectural piers. Road elevations do
not determine the rail grade beyond the fitted track 4 segment. Test the
decoded joints, face orientation, overhead gaps and rear lounge sightlines
with `node_modules/.bin/vitest run src/__tests__/{bostonCover,bostonSnell}.test.ts --maxWorkers=1`.
Use +640, +667 and +693 m after release for a same-seat check. These
geometry tests cannot resolve dynamic foliage, rain or lighting.

## Eastbound connector edge

Checked 2026-12-22 local time. The [MassDOT Tunnel Inspection Handbook, printed
1-15](https://www.mass.gov/files/documents/2018/06/28/tunnel-inspection-handbook.pdf#page=19)
assigns T01–05 to the eastbound connector, T06–10 to the westbound
connector and T11 onward to separate I-93 structures. The
[CTPS interchange schematic, sheet 2](https://www.ctps.org/pub/Express_Highway_Count_Locations/30_I93_Central_Artery.pdf#page=2)
distinguishes the O’Neill south portal from the I-90 ramps. These references
establish topology only. There is no surveyed tie here between project
stationing and a particular wall or soffit.

* © OpenStreetMap contributors, ODbL. [I-90 east, relation 296172 v141](https://www.openstreetmap.org/relation/296172/history/141)
  follows 8644064 v16 into 8640073 v22 at node 61443484. In local (x,z)
  metres this is (146.049, −536.038). At x = 146 the MassDOT Roads axes
  above put RD_SEG_ID 452696 east at z = −535.19 and 452493 west at −499.90.
  [West, relation 302177 v123](https://www.openstreetmap.org/relation/302177/history/123)
  exits 296973324 v12 onto 8649485 v19 at node 621021581 (168.25, −507.57).
* From 61443484 add s × (0.970416, −0.241440) toward the preceding open-road
  node and t × (0.241440, 0.970416) away from the railway. Use the 2021
  USGS EPT above, levels 0–13, tiles intersecting EPSG:3857 offsets
  [−637,−336] × [−776,−498] m and heights [−15,58] m. Subtract 3.9088104 m
  from NAVD88 as before. At 0 < s < 4 and |t| < 4 the 685 returns below
  −5.5 m have median −6.17 m, including 533 class 2 single returns.
  Behind the edge, |s + 3.5| < 1.1 and |t| < 4, returns below +3 m have
  median +2.13 m. The 886 overhead class 17 returns above +8 m at
  |s + 8| < 1.5 and |t| < 6 have median +11.77 m. This is the deck surface.
* At |s + 1.55| < 0.63 and −9.5 < t < 6.75 the 440 returns in the
  +2.35 to +2.70 m band have p05/median/p95 of 2.39/2.47/2.51 m. Most
  are classified 4 or 5, including 312 single returns. Check the continuous
  height break in 0.5 m sections against the 2025 MassGIS ortho above
  (zoom 20, rows 387887–889, columns 317309–312). At t = −7, −6, −5 the
  bright strip near s = −1.5 drops into shadow by s = 0. The linear edge
  and two high returns support the outline. Classification alone cannot
  identify its material. At |s + 0.9 − 0.029t| < 1.3 and |t| < 5 there
  are no direct returns between −4 and +1 m. The lower edge, opening
  profile and internal roof require an as-built section or oblique survey.

Model only the exposed 16.45 m rim, with its front at s ≈ −0.90 + 0.029t.
The bevel, concrete tint, shallow backing and embedded toe are visual fits.
The toe at −0.47 m overlaps the local game ground at −0.287 m. Leave
a narrow ground strip (~0.16 m) before the retained ramp. In 4 m bins
from x = 146 to 338
within 3 m along z of way 8644064, available class 2 medians range from
−6.21 to −3.01 m. Overhead decks leave gaps. Omit this one false
surface ribbon and its paint while retaining its junction width for the
neighbouring crossing. No road grade is interpolated under a bridge.

At +168.51 s, the ray to the −6.18 m pavement passes t = −9 m at
−3.45 m, below nearby class 2 ground at −1.58 m. A flat game ground
triangle also blocks this ray. Removing that triangle would expose an
unsupported view. Later under the decks the field evidence is sparse.
For an offline replay use Local use below, then the two test files in
the preceding section. Check the rear lounge at 724.73, 729.20, 733.67
and 751.55 m after release. The visible target is the top edge and its
upper face. Neither an open bore nor the lower pavement is claimed.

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

## 40 Terrace Street

The local departure passes this house on the right, 4,565–4,582 m from release.
[Boston Planning](https://www.bostonplans.org/3d-data-maps/3d-smart-model/3d-data-download)
publishes the [F-6 OBJ collection](https://maps.bostonplans.org/3d/Bos3d_BldgModels_20251204_OBJ/BOS_F_6_BldgModels_OBJ.zip)
under PDDL. Use only the Current building BOS-2RT2X-7LQCD-ZWCLD, Cybercity 3D,
MassGIS stereo survey of April 24, 2021. The authoring input contains the
eight-corner roof plan and four stepped parapet outlines, without OBJ textures.
The brick base and vertical wood tones follow the [architect's design description](https://zephyr-a.com/work/40-42-terrace-street/).
Their colours, transition height and board spacing are illustrative. Openings
and entrances remain unverified and are omitted.

[Page 4 of the coordinate guide](https://maps.bostonplans.org/3d/3D_Data_Documentation.pdf#page=4)
and the OBJ header specify the offset and units. Restore 731100 and 2902900
US survey feet before transforming EPSG:2249 into the station frame. Do not
rotate again. Rows in [terrace.json](terrace.json) give the NAVD88 roof level
in metres less 3.9088104, then the along/left polygon in metres. Rebuild with
`python3 tools/station-refs/boston-entry/terrace.py F6.zip` (pyproj) followed by
`node tools/station-refs/boston-entry/terminal.mjs`. Only the second command is
needed with the checked-in outlines.

Use the [USGS point cloud](https://s3-us-west-2.amazonaws.com/usgs-lidar-public/MA_CentralEastern_1_2021/ept.json)
at EPT levels 8–11. In the station frame, select flight 101, class 6, above
+19 m, chainage 4563–4584 m, right offsets 34–50 m. Of 1,724 roof returns,
1,681 land inside the plan. The furthest outside is 0.24 m from the edge.
The 1,366 points over a metre inside have median +20.40 m versus the
model's +19.90 m roof and +20.98 to +21.82 m parapets. Retain the surveyed
shape. The catalogue's latitude/longitude differs from its projected centre
by 0.97 m and is not an extra shift.

At 4573 ±6 m, use the exposed ridge filter above on offsets −1.15 to −0.38 m
and +0.35 to +1.20 m with 0.115 m half-width. Peaks at −0.60 and +0.85 m
are −1.480 and −1.369 m, above the −1.599 m central median. Use their mean
−1.425 m to translate only this house onto the game's +0.1134 m section.
This is a single-flight estimate, with no grade or bridge clearance inference.
Class 2 returns beside the walls are around +6.75 m. Extend the solid
foundation below the coarser game terrain rather than using the catalogue
ground field or raising the street.

© OpenStreetMap contributors, ODbL 1.0, checked 2026-12-22. The plan leaves
6.18 m to the [street centreline](https://www.openstreetmap.org/way/8652386/history/6),
1.21 m to the [footway centreline](https://www.openstreetmap.org/way/1352446657/history/1)
and 17.39 m to the nearer [Orange Line track](https://www.openstreetmap.org/way/682368505/history/8).
These are plan distances. No pavement width or connection is inferred.
The focused geometry check is `node_modules/.bin/vitest run src/__tests__/bostonSnell.test.ts`.

## Track 3 crossing

Way 947132374 joins track 4 (947132373) at node 408467486. The two final
branch spans previously used zero height while track 4 was banked. The Blender
builder preserves both plan edges and projects them and the bed onto the
interpolated `track4.json` cross sections, blending from the preceding span.
The groove follows the modeled inner wheel flange in `build_train.py`: offsets
42–80 mm inward from half gauge, depth 34 mm, plus one 9 mm quantization
allowance. The branch web remains continuous. These dimensions are a game
vehicle clearance fit, not a field survey or operational authorization.
No changes to track 4, buffer locations, or the 466 m transition are implied.

Use `node scripts/ci/check-station-heroes.mjs` for the banked 1.62 m half-width,
0.05–5.80 m triangle clearance sweep. Set `CW_TRACE_CLEARANCE=1` for triangle
indices and coordinates on failure. `node_modules/.bin/vitest run
src/__tests__/bostonTerminal.test.ts` checks both running heads and flange
paths every centimetre across the junction and the two rails at every stop.

## Local use

Run `node tools/station-refs/boston-entry/terminal.mjs` to rebuild the terminal
through the repository's Blender and Meshopt pipeline. Run
`node tools/station-refs/boston-entry/bake.mjs` for the matching district.
Run `npm run packs:bake` to assemble the content-addressed station folder.
It contains one copy each of `boston-terminal.glb`, `boston-corridor.glb`
and `boston-district.glb`, plus kit and terrain data. The corridor meshes
join the terminal root before binding hero materials, lights and culling.
The terminal and corridor are split after quantization so the mesh transforms,
vertex colors, signage UVs and station sockets share the authored frame.
The station limit is 400 KiB raw, 160 KiB gzip and 12 draws. Five additional
approach draws and both binaries count toward the pack and render budgets.
Use `node_modules/.bin/vite --host 127.0.0.1` with the prepared packs and a fresh
browser profile. Choose Start ride. With an existing ride, choose Boston South
on the entry timetable or the in-ride map, then Board train. No storage reset is needed.

For a CPU-only regression, run `node scripts/probe-boston-boarding.mjs` with
the same packs and local Chrome. It serves a temporary Vite entry on loopback,
uses a throwaway profile, and skips GPU initialization and rendering. The
probe clicks the React controls and checks the parsed station meshes, sockets,
car poses, signage inputs, Atlas position and saved journey. It injects one
expected HTTP 503 for the terminal and delays one decoded GLB across cancellation
and re-selection. Both cases must keep the old save until boarding. This checks
scene state, not rendered pixels or performance.

For the boundary, timetable and storage checks run
`node_modules/.bin/vitest run src/__tests__/{bostonDeparture,atlasBoarding,worldMapData,journeyPersistence,stationPackLoader}.test.ts`
in Bash or Zsh. The previous station pack remains a reproducible source for
the district and loader tests. The terminal and district GLBs under
`src/world/boston` are the only playable Boston pair.

## Terrace and Lamartine vertex colors

Only `NEC_Terrace_40` and `NEC_Lamartine_edge` use `finish_corridor_mesh`.
Set the mesh render color layer to `Col` so the unnamed Blender vertex color
node exports the painted corners in `COLOR_0`. Selecting the editing layer
alone leaves white in that slot and the paint in the discarded `COLOR_1`.

The sandstone and concrete hero materials each apply vertex color in
`StationBuilder` and again in Three's `NodeMaterial`. Read Blender's linear
`.color` and store the square root of each RGB component on float corners.
Keep alpha unchanged. If either factor changes, revisit this encoding and
the bound-material face checks in `src/__tests__/bostonSnell.test.ts`.

## Lamartine park edge

The local departure runs in a cut next to the Pierre Lallement Bike Path.
The visible near edge is its retaining face. The street and the top of the
path lie behind that face from the rear-facing lounge seat. The mesh covers
only 5680–5745 m from release. It does not add a street-level crossing, a
fence, a new route or a bridge.

Rebuild from [the measured sections](lamartine.json) with
`node tools/station-refs/boston-entry/terminal.mjs`, then run
`node_modules/.bin/vitest run src/__tests__/bostonSnell.test.ts`.
Only the local Boston terminal GLB receives the mesh.

### Survey controls

Sources checked 2026-12-22.

- [Boston Planning F-7 Groundplan DXF](https://maps.bostonplans.org/3d/Bos3d_Groundplan_DXF/BOS_F_7_Groundplan_DXF.zip)
  (PDDL, ZIP SHA-256 `43d767cbd4a6c4ae26a6282ae328e9e5fb4edd50dcba2afb28554b18e0a47213`).
  [Documentation pp. 4 and 19](https://maps.bostonplans.org/3d/3D_Data_Documentation.pdf#page=19)
  dates planimetry to 2011. Apply the Terrace Street horizontal transform.
  Intersect the DXF Sidewalk polylines with the NEC normals at 5 m spacing.
  The nearer pair, 2.71–2.72 m apart, follows the path. The next pair
  borders the road about 30 m from the train. Use the rail layer as a
  horizontal search guide only.
- [MassGIS 2025 aerial imagery](https://www.mass.gov/info-details/massgis-data-2025-aerial-imagery),
  Massachusetts_Aerial_Imagery_2025 MapServer, zoom 20 around
  42.3210° N, 71.1017° W. The path centre falls in a lighter strip than
  the verges at all 14 sections. Compare mean RGB over ±2 m along the path
  and ±0.25 m across it, against the two verges 0.6 m beyond the DXF edges.
  Shadows limit individual edge precision. The [DCR existing conditions
  inventory](https://www.mass.gov/doc/southwest-corridor-park-action-plan-2024-existing-condition/download)
  describes shared use. No proposed design geometry is used.
- © OpenStreetMap contributors, ODbL 1.0. [Path 968253494 v14](https://www.openstreetmap.org/way/968253494/history/14)
  is within 0.90 m of the section midpoints. [Lamartine Street 8644446 v20](https://www.openstreetmap.org/way/8644446/history/20)
  and [sidewalk 1302315253 v3](https://www.openstreetmap.org/way/1302315253/history/3)
  identify the farther corridor. [Orange Line 682368508 v9](https://www.openstreetmap.org/way/682368508/history/9)
  and [832333339 v6](https://www.openstreetmap.org/way/832333339/history/6)
  are plan checks. The closest measured wall section is 1.84 m from the
  mapped adjacent track axis before the illustrative coping. This is not
  an engineering clearance for an Orange Line train.
- [USGS Massachusetts Central Eastern 2021 EPT](https://s3-us-west-2.amazonaws.com/usgs-lidar-public/MA_CentralEastern_1_2021/ept.json)
  levels 8–11. Transform XY from EPSG:3857 via WGS84 into the station frame,
  then project to the nearest NEC chord. Heights are NAVD88 metres minus
  3.9088104. Keep the face echoes, including unclassified points.

Each row stores release distance, chord Z and X, unit right vector Z and X,
wall offset, crest, local rail estimate, shoulder, inner path offset and
height, outer path offset and height, and outer verge height. All lengths
are metres. Take the median face offset at 11.4–13.2 m laterally and
3.5–7.1 m vertically in ±3 m sections. The crest uses the 70th percentile
0.28 ±0.21 m behind that face in the 6.6–8.5 m band. Use class 2 medians
within ±0.28 m at the shoulder (0.8 m behind the face), 0.23 m inside
each path edge and 0.5 m beyond the outer edge. Interpolate the missing
5685 m shoulder only. Class 2 supplies the surface height, not the paving
material or the rail height.

For flight 101, scan ±0.12 m around each DXF rail-axis offset ±0.75 m in
0.02 m steps. Use ±5 m longitudinal windows and the Snell ridge score with
0.115 m bin radius and 1–2.1 m vertical limits. Require the same 1.40–1.61 m
paired separation and 0.065 m minimum prominence over the centre band.
Eight sections qualify. Linearly interpolate only the six intermediate
rows (5685–5695, 5705, 5725 and 5740). Translate each section by
0.1134 m minus this estimate to follow the existing game track. These are
relative heights on an open cut, not a surveyed longitudinal track grade.

The coping, weathering and joint spacing are illustrative. The wall foot
is buried at −1.4 m. The two unpaved model margins meet the coarser terrain
over 3 m and 8 m, without extending the asphalt. These blends mark the
limits of the sample, not real ends of the wall or access ramps.
