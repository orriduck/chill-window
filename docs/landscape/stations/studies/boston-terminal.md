# Boston South Station

## Registration and sources checked 2026-12-22

Use the same centre and tangent as [the district compiler](../../../../tools/station-refs/lib/districts.mjs)
and [MassGIS terrain](../../../../tools/station-refs/massgis/README.md). The midpoint of
[track 4](https://www.openstreetmap.org/way/27112672) is 42.3502374973, −71.0559364384.
The route table point in Chinatown is unsuitable for positioning buildings. In the
[architecture input](../arch/boston-south.arch.json), the axes are metres along bearing
20.321733° and left, exported to GLB Z and X respectively. Transform longitude and latitude
differences in radians with R = 6,371,008.8 m and cos(origin latitude) for longitude, then rotate.
The 209 pinned MassGIS bare-earth tiles, shoreline, stop height and runtime terrace are unchanged.

* [MassDOT aerial, fig. 1](https://www.mass.gov/doc/attachment-b-figure-list-0/download#page=9)
  identifies the bus terminal, connector and Postal Annex in the older layout.
  [Operations report, p. 5](https://www.mass.gov/doc/appendix-e-rail-operations-analysis-technical-report/download#page=5)
  discusses alternatives. Use [existing conditions, fig. 4](https://www.mass.gov/doc/appendix-e-rail-operations-analysis-technical-report/download#page=14)
  for the thirteen dead ends and seven platforms. Exclude expansion alternatives.
* [MassGIS 2025 aerial](https://www.mass.gov/info-details/massgis-data-2025-aerial-imagery),
  [tile service](https://tiles1.arcgis.com/tiles/hGdibHYSPO59RG1h/arcgis/rest/services/Massachusetts_Aerial_Imagery_2025/MapServer),
  level 18 rows 96966–96971, columns 79329–79331, informs the north cover, tower
  and south crossing. References stay outside the product.
* © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.
  The [December 16 card](../osm/boston-south.json) supplies the kit. The architecture input
  records way versions and entrance and buffer node IDs from December 22 API 0.6 map
  boxes `-71.059,42.3473,-71.054,42.353` and `-71.062,42.346,-71.0575,42.3495`.
  Clip way 241933476 at left +10 and −36 m. Main doors are node 3279673822.
  Nodes 3285728375, 3285728376 and 2129829188 locate the Atlantic, Summer and bus entries.
  Use the explicit 2 m width on 740022043 and 857610835–6. The paving border is a detail,
  and 830619454–5 only indicate paving seams. No general sidewalk width is inferred.
* [USGS 2021 central/eastern Massachusetts lidar](https://www.fisheries.noaa.gov/inport/item/69417),
  [EPT](https://s3-us-west-2.amazonaws.com/usgs-lidar-public/MA_CentralEastern_1_2021/ept.json).
  Select octree nodes at levels 8–11 intersecting the EPSG:3857 station point plus
  [−520,390] × [−450,400] m and height [0,58] m. Transform XY back to WGS84 and into
  the stop frame. Subtract 3.9088104 m from NAVD88 elevations. Take the median of
  all returns within 1.8 m of each projected ramp node, adding quarter points on
  segments longer than 28 m. Round to centimetres. For the Postal Annex use 2 m
  radii around (−250,−80), (−100,−110), (20,−85) and (50,−120) to distinguish
  the low wing, raised section, loading roof and main block. Break lines are approximate.
  The northern construction site in 2021 cannot establish the finished roof height.

## What the model represents

[Amtrak's history](https://www.greatamericanstations.com/stations/boston-south-station-ma-bos/)
informs the granite frontage, clock, columns and doors. The [architect](https://pcparch.com/work/boston-south-station),
[structural engineer](https://www.mcsal.com/south-station-tower/) and
[developer](https://www.hines.com/properties/south-station-tower-boston) constrain the 210 m tower,
10 ft column width, 60 ft spans, 7 ft arch depth and elevated park. The bay rhythm, roof and
transfer sections, exact pier positions, platform furniture and ramp widths are design approximations.
The added northern cover continues the adjoining deck levels. The lower cover and parking are
separate slabs, with slots for the two rising approaches. The model omits indoor circulation.

The two buried I-93 ways 8640589 and 8647591 remain subsurface. Ways 8646086, 48941489
and 48941600 are freeway links to the terminal. Ways 289651310 and 48941970 are the
connector arms. Bus approaches 8650486 and 48941969 meet the lower floor. At their two
roof-obscured ends repeat the adjoining open sample. The diagonal bridge 48941971 leads
to parking via 296728602. The return uses 296728599 and 296727381. On the four outer
joins only, taper the difference between the measured level and the existing flat road
surface over the approach. The adjacent network beyond these joins retains its original
grade approximation. Suppress only the matched kit ribbons, including rooftop aisles.
The roof has no painted stalls or aisles.

## Operational boundary

Untagged global saves and natural arrivals still continue overland to Portland, Maine. The existing spline crosses buffer node
8767217418 at +115.96 m and intersects the real station building at roughly +215 to +238 m.
To reproduce the global conflict, call `StationMotion.resumeAtDistance(getStationStopS(getStationIndexById('boston-south')))`,
step at 1/45 s from `departedFromStation` and project `WorldSpline.sampleLocal(motion.s)`
onto the initial tangent and flat left. For the reversed lounge use the carriage anchor
at motion.s − 15 × 18.85 m. The crossing occurs before any tunnel or reversal.
A full headhouse or central stops would put masonry or
hardware in the running envelope. Keep both street wings, the three playable platforms,
mapped F/G and the four outer stops on tracks 10–13. Their approach tapers meet the
outside of the game ladder. The discrepancy in the centre remains visible.

Fresh starts and explicit Atlas boarding use the [separate track 4
terminal](../../../../tools/station-refs/boston-entry/README.md) via Back Bay.
In the common kit frame the two stop positions differ by 81.96 m. Compare
`sampleLocal(SOUTH_S - d).worldPos` on a Boston spline with the global point
relative to the global stop projected onto its flat left and tangent. At
`d = 820` and `2000` m the horizontal discrepancies are about 307 and 974 m.
The MassGIS disk gives −0.13 m relative bare ground at +115.96 m on the
centreline. This is no evidence for a separated track level.

An inbound service would need a surveyed tie-in on the Providence side and
a versioned run direction and stop state before reversing over the measured
approach. The [Downeaster](https://amtrakdowneaster.com/stations/boston/)
leaves from North Station. A faithful Portland continuation would require a
passenger transfer, separate station geometry, track and timetable.
This through-compatible asset keeps the route, stop, terrain and journey data intact.

## Rebuild this station

The kit compiler can run independently of terrain generation. From the repository
root, use the checked-in OSM card and massing, then the Blender station source.

```sh
node --input-type=module -e "import {writeKit} from './tools/station-refs/lib/kit.mjs'; writeKit('boston-south', 'docs/landscape/stations/osm', 'public/stations')"
node tools/asset-studio/build-station-hero.mjs --only boston-south
npm run assets:hashes
```

The standard pack builder reads the kit and hero together. To check the supplied
assets without rebuilding them, run the station-specific geometry and streaming tests.

```sh
node_modules/.bin/vitest run src/__tests__/bostonTerminal.test.ts src/__tests__/stationDistricts.test.ts --maxWorkers=1 -t 'Boston|boston-south'
```
