# Providence to Boston South Station

The Northeast train calls at Penn, New Haven, Providence and Boston South. It reverses at South on track 4. Pawtucket, Attleboro, Mansfield, Canton Junction, Route 128 and Back Bay are on the approach. This timetable passes them without a passenger stop. The Portland branch has a different route identity even where the two distances coincide.

## A. Trace and distances

The [settings](../../../tools/station-refs/lines/providence-boston.json) give signed way IDs, the stop and the common survey node. Use the 2026-12-23 Geofabrik Rhode Island and Massachusetts extracts and hashes in the [preceding section](new-haven-providence.md). © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

Extract complete ways in WGS84 bounds −71.491, 41.81, −71.038, 42.37. Merge the extracts, filter railway=rail and export OSM XML with its nodes. Run `tools/station-refs/boston-entry/providence.py rails.osm profile.json.gz` in the station tools environment. It checks the NHB main-line tags and continuity of all 78 ways. The first 569 nodes run 49,422.414 m in UTM 19N from [332063962](https://www.openstreetmap.org/node/332063962) to [374765328](https://www.openstreetmap.org/node/374765328). The heading samples smooth OSM chords over 40 m. The station kit controls the Providence throat.

At the common node take the [existing track 4 survey](../../../tools/station-refs/boston-entry/README.md) in reverse. Its distance decreases from 20,553.974 to 34 m before the buffer. Keep the switch correction at 467 m and transform each chord into the current local frame. The combined survey measures 69,942.388 m. The 120 m route grid assigns 69,989 m. Spread the difference over km 11–47, before the shared node. No other leg changes length.

## B. Ground and rail

The three Northeast profiles store integer second differences. The Boston approach also stores each survey column this way at its original precision. Keep the full way metadata in `nec.json` and compile the covered intervals and node controls from it. Two cumulative sums recover every centimetre sample before the rail and tidal land are interpolated. Use the standard profile, legscape, legtowns, legcrossings and legroads compilers with the profile above. The 10 m source samples and AWS Terrain Tiles give relative relief. The smoothed profile is an estimate. The existing terminal supplies local rail height and cant through its 432 m throat. Keep station offsets relative to the stop. Use the [11 USGS 3DEP tiles](../../../tools/station-refs/3dep/providence-boston.txt) for crossing ground, 1 m resolution, NAVD88, RI Statewide D22 and MA CentralEastern 2021 B21, public domain. These samples do not measure soffits.

## C. Bridge and tunnel controls

The rail profile records 23 bridge spans and 14 tagged covered intervals. A short span under a street may be tagged as a tunnel. The two intervals below the 45 m cover threshold do not get a bore. The street model includes 65 overhead roads or paths, 12 underpasses and seven river crossings. There is no substantiated level crossing. An unnamed path near km 51.26 lacks sufficient clearance evidence. Keep it out.

The Blackstone (km 8.002–8.119) and East Branch (km 45.234–45.460, Canton Viaduct) need both surveyed ends outside the signed byte range. Retain the full bridge opening. Four Ten Mile River crossings and one Neponset crossing fit the short records. The Blackstone and Neponset wetted widths are 63.8 and 20 m from OSM polygons. Other channel widths, individual supports and deck forms are generic estimates. The viaduct uses the shared railway bridge model. Its masonry arches are not surveyed here.

### Street approaches and ramps

The December 23, 2026 [OSM extracts](https://www.openstreetmap.org/copyright) carry a continuous [Exit 43 ramp](https://www.openstreetmap.org/#map=19/41.89211/-71.37892). Check both ends against [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/97417/79095). The survey uses metres from Providence. Game distances differ on the approach to Boston.

The aerial check on December 30, 2026 used zoom 18 (about 0.44 m per pixel, acquisition dates unknown). Louise Street, Community Way, Hooper Road, Durham Road, Leominster Road and Lancaster Road end beside the railway. Keep their mapped ends. The 6–8 m widths in `pavementWidths` estimate asphalt between the verges. They carry no survey precision. At George Street the bridge approach follows the two existing road arms to dry ground. The Branch Avenue bank and [Southwest Corridor](https://www.mass.gov/doc/southwest-corridor-park-action-plan-meeting-presentation-2024-2-28/download) shoulders interpolate between the game decks and surrounding terrain. Their heights are design estimates relative to rail. Keep the measured deck points and track profile intact.

To reproduce the road changes on the December 23 extracts, use the following `legroads.py` windows in order. The motorway and one-way filters preserve separately fitted streets in the same strip.

```text
16970:16971,29108:29170,33695:33696,53276:53277,53427:53428,53542:53543,53705:53706
motorway:5419:5863,49068:49459
oneway5:5419:5863,8203:8272
```

## D. South Bay and Back Bay

Distances here run **out of South Station**. From 0.3 to 2.0 km the kit draws the roads, the ground, the walls and the covers at [surveyed levels](../../../tools/station-refs/boston-entry/README.md#south-bay-and-the-pike-cut-surveyed-levels). The order from the station is:

- **0.35–0.8 km, South Bay interchange.** The two I-90 bores pass below the rail near 526 and 586.5 m. Do not infer a railway tunnel from their portals. The ramps between them lie in open cuts. Frontage Road, the Broadway ramp and I-93 north cross above the train near 623–680 m, at different heights.
- **0.8–1.4 km, the Pike cut.** The Pike and the tracks lie side by side below the city. Harrison Avenue, Washington Street, Shawmut Avenue and Tremont Street cross on level bridges.
- **1.4–2.0 km, the covered approach.** The Providence line runs under a cover from Tremont to Arlington Street that is open to the Pike through a row of columns. A short open cut follows, then the Back Bay cover. The Portland line stays in the open cut until Back Bay.

The covers use the city roof, not a mountain bore: that would add ground up to 22 m above the track. The heights over the rail are estimates, because the rail of the game is itself fitted.

Visual checks on 2026-12-24 used muted public preview frames. [Northeast Regional rear view](https://www.youtube.com/watch?v=CjZLIVPampg&t=90s) at 1:30–4:20 shows Tower 1, the curve under separate decks and daylight at Cove. [Acela 2193](https://www.youtube.com/watch?v=4vfdyPaNp2Y&t=180s) at 3:00–5:15 shows the side walls, overhead concrete and exposed cut from track 8. Neither determines a track 4 elevation. [I-90 east](https://www.youtube.com/watch?v=ozT4nV00Km8&t=165s) at 2:45–4:20 and [Mass Pike east](https://www.youtube.com/watch?v=pWlOBjCT_Wc&t=980s) at 16:20–17:50 show the approach, short decks and descending connector. [I-93 north](https://www.youtube.com/watch?v=Cw9uennBI1g&t=1160s) at 19:20–20:40 shows the parallel ramp and the highway entering the tunnel. The videos check sequence and visibility. The road identities and heights come from the mapped ways, MassDOT and USGS. [Train 525](https://www.youtube.com/watch?v=PVNw1CEIBYg&t=200s) at 3:20–4:54 shows the columns between Tremont and Arlington Streets and the low wall after Berkeley Street. [The highway side](https://www.youtube.com/watch?v=1YDEKS1vTN0&t=240s) at 4:00–7:20 shows the parapet, the Pike, its retaining wall and the street bridges. No image or audio is packaged.

## E. Approach and distance views

The terrain strip has 207 cross-sections between km 1.6 and 67.6. The town and street layers use 23,506 building footprints and 5,074 road rows, with station kits taking the ends. Away from the mapped strip, existing regional landforms and vegetation supply the horizon. Do not use this data to assign yard switches.

### What the other window sees west of South Station

The public Northeast shuttle reverses for Providence. The Framingham alignment through Lansdowne and Boston Landing is the separate west departure. Distances below follow that alignment from South. The two services share the terminal throat. Scenery tiles have no timetable entries.

- **0–740 m.** The terminal carries two fitted crossings and 22 mapped branches. Where the two rail beds diverge, the west-side branches belong only to the west scene. Track 4 and the moving train's adjoining track retain their own steel.
- **0.74–2.84 km.** Up to Back Bay the kit of Boston South draws the roads and walls for both lines. Do not add scenery tiles here. Keep daylight between the South Bay decks, the street bridges and the Back Bay covers. Keep the existing covered station.
- **2.84–5.10 km.** On the highway side look for separate carriageways, parapets and short painted steel crossings. On the Ipswich side look for the stone retaining edge, fencing, back walls and Lansdowne access. Remove the flat duplicate highway from the two local station plans and town strip, retaining Soldiers Field Road.
- **5.10–5.85 km.** Each carriageway rises separately before crossing the line near 5,595 and 5,629 m. The [MassDOT existing section](https://www.mass.gov/doc/allston-multimodal-project-board-presentation-052019/download#page=17), [existing conditions](https://www.mass.gov/files/documents/2018/07/12/I90_Allston_ENF.pdf#page=6) and [preservation project](https://www.mass.gov/allston-preservation-project) constrain the order of the river, road and rail. The 8.7 m rise, 26 m bent spacing, lane widths and street bridge dimensions are model estimates. Keep columns clear of the mapped railways. Use the existing structure, before the proposed realignment.
- **5.85–8.33 km.** The Beacon Park ballast apron carries four storage tracks at 6.1 km. The two highway carriageways turn away from the tracks. Keep the platform and Everett Street in the Landing model. The MassGIS terrain disk continues beyond the cut on both sides, with a transition back to regional terrain at 8.6–9.9 km.

Muted YouTube previews checked on 2026-12-24 give the order of visible features. [Westbound highway side](https://www.youtube.com/watch?v=1YDEKS1vTN0&t=940s) shows the throat at 3:20–5:30, the screen by Lansdowne at 12:15–13:50, the viaduct and yard at 15:30–17:15 and the Landing at 18:00–19:55. [Train 525, opposite side](https://www.youtube.com/watch?v=PVNw1CEIBYg&t=630s) shows the parallel tracks at 1:30–4:20, masonry and fencing at 10:00–11:45 and industrial walls, bridges and platform at 13:28–17:30. [Inbound 522](https://www.youtube.com/watch?v=d4AUMqSbigA&t=4797s) checks the reverse order from 1:19:57. These are sampled visual controls. No video, stills or audio are assets.

Use the Massachusetts extract above. Run `python3 tools/station-refs/boston-entry/throat.py rails.osm` before `terminal-tracks.mjs` and `terminal.mjs`. Then run `node_modules/.bin/vite-node tools/station-refs/boston-entry/west.mjs massachusetts.osm.pbf` with osmium, uv and Blender available. The generator uses the existing station frame, creates 10 fixed scenery plans and a Blender GLB for the Allston girders and supports, and indexes them separately from the stops. The west geometry test decodes these assets and checks the rail openings in the same frame.

### 100 Guest Street, west of the Landing platform

The [aerial and highway views](../../../REFERENCES.md#100-guest-street-boston-landing) show a service base, a recessed lobby and four glazed bands. OSM gives seven levels, the architect describes five storeys. Do not turn that discrepancy into seven equal rows of punched windows. Keep the rail-side passage open and put projecting sunshades on the street side. The 147.5 m baseline comes from the north edge of way 659429605 in the station plan. The +5.18 m terrace, +25 m roof, mechanical screen and bay spacing are photo estimates. The roof plant is representative. There is no measured elevation survey of this building.

A plan with a matching `.frontage.glb` keeps the original building outlines for ground cover, vehicle and path exclusions. Mark only the replaced buildings in `specs.json` with their way IDs. Retain the procedural fallback if the asset fails. After a plan refresh check the anchor vertices against the same OSM way before rebuilding.

```sh
mkdir -p .cache
blender --background --factory-startup --python-exit-code 1 --python tools/asset-studio/blender/stations/_boston_landing.py -- .cache/landing.glb
node --input-type=module -e "import { optimizeHeroGlb } from './tools/asset-studio/build-station-hero.mjs'; await optimizeHeroGlb('.cache/landing.glb','src/world/boston/portland/stationModels/r2-boston-landing.frontage.glb',{flatFaces:true})"
```

### Everett Street at Boston Landing

At 7.40 km the road crosses the tracks, **both** Pike carriageways and Lincoln Street. A rail-only opening sealed the three road passages. Use the [mapped deck and photographs](../../../REFERENCES.md#everett-street-over-the-boston-landing-cut). From south to north the 130 m OSM way crosses the two motorway axes at 82.8 and 100.2 m, then Lincoln Street at 122.3 m. Interior normals to the road intersect the deck at −6.56 to −6.25 m and +7.30 to +7.66 m. Use representative offsets −6.45 and +7.50 m around the existing 8 m carriageway. Keep the top at the approach's estimated +6.69 m above rail. The 1.02 m structure, rail and screen sizes and the support at 112 m are estimates. Other supports and stair connections remain unresolved.

For another multi-road crossing, measure the outline and locate **every** lower route before adding a span in `tools/station-refs/portland/specs.json`. A bridge tag alone supplies neither a support location nor a clear opening. Probe along each lower street in both directions, then up to the underside and down to the road.

## Street grades and bearings, 2026-12-27

Use the road centrelines in the December 23 extracts and the USGS
3DEP relief beside the railway. On Railroad Street in Pawtucket,
carry the road up to the landings at Cross Street and Sacred Heart
Avenue. On Forbes Boulevard keep the street below both motorway decks.
The grade controls in `tools/station-refs/lines/providence-boston.json`
use survey metres, signed right offsets and heights relative to the rail.
They interpolate between tie-ins. They are not surveyed pavement heights.

The column ranges use the same survey distance. They replace solid
supports with pairs of capped columns at the existing bearings. Aerial
imagery shows the decks and surrounding streets. The column details
are estimates. The crossing compiler emits both lists alongside the
original crossing rows. No street ends or rail alignments move.

At survey metre 66,581.5 in Boston, the mapped 2.5 m walkway meets
its steps at [42.3386027, −71.0865778](https://www.openstreetmap.org/?mlat=42.3386027&mlon=-71.0865778#map=20/42.3386027/-71.0865778).
The stair descends parallel to the line at a right offset of 13.5 m.
The generic 16 m landing put its two supports in the private service
street. The crossing compiler checks the mapped node against the
nearby tracks and the selected stair end before using it.
