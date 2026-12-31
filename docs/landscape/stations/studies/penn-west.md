# Penn west approach sources and design decisions

## Which railway passes here?

The [game sequence](../../../../src/world/GlobalRailNetwork.ts) is Poughkeepsie → New York Moynihan / Penn → New Haven Union. The route table rounds Penn to 40.75, −73.99. The [district card](../osm/new-york-penn.json) uses 40.750238, −73.992811 and a 118.4° bearing. Coordinates below are metres along that axis and to the passenger's left. The original card omits the buried leads. A separate [OSM map query](https://api.openstreetmap.org/api/0.6/map.json?bbox=-74.005,40.747,-73.987,40.758) supplied the rail topology. [Way versions, shared nodes and projected coordinates](new-york-penn-connections.json) record one possible walk through the graph. Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Checked 2026-12-22.

* **West.** The [NYSDOT Empire Corridor study, Appendix E, p. 14](https://www.dot.ny.gov/display/projects/empire-corridor/repository/Appendix%2520E-Existing%2520Transportation%2520Conditions%2520Supporting%2520Documentation.pdf#page=18) describes the single-track Empire Connection under West Side Yard. The [Hudson Line tunnel tag starts](https://www.openstreetmap.org/node/593915277) at 40.756767, −74.000096 after an open segment. The [curve](https://www.openstreetmap.org/way/46109424) reaches (−718.2, −8.7). The [next buried lead](https://www.openstreetmap.org/way/572230545) reaches [switch 593993400](https://www.openstreetmap.org/node/593993400) at (−472.8, −14.0). The [North River tubes](https://www.openstreetmap.org/way/316621098) serve New Jersey. Dyer is already inside the covered corridor. Neither the tag change nor the model edge is a surveyed portal.
* **Station.** The [FRA study, §2.1.4 and Figure 3](https://railroads.dot.gov/sites/fra.dot.gov/files/2026-07/2026.07.13_Penn%20Station%20SOS_Phase%20I%20Report_FINAL.pdf#page=21) gives Empire access to tracks 1–8 and JO access from tracks 5–17 to East River Lines 1–2. NYSDOT reports 5–9 as through connections. Their common range is 5–8, alongside underground platforms [3](https://www.openstreetmap.org/way/571475061) and [4](https://www.openstreetmap.org/way/571475059). One mapped path uses [6D](https://www.openstreetmap.org/way/46493329) and [track 7](https://www.openstreetmap.org/way/756094497) beside platform 4. At the stop axis, track 7 lies about 35 m right of centre while the game origin lies near [platform 6](https://www.openstreetmap.org/way/571475057). A shared node proves map connectivity only. The through service, dispatch assignment and switch movements remain unverified.
* **East.** The example continues via [JO's eastern approach](https://www.openstreetmap.org/way/901213208) to [East River Line 2](https://www.openstreetmap.org/way/46493330). The [MTA assessment, §12.4.5](https://www.mta.info/document/90271#page=18) places the onward route via Harold, the Hell Gate Line and Shell Interlocking at New Rochelle. The game does not select a particular tube.

## Layers and limits

[Turner](https://www.turnerconstruction.com/projects/brookfield-financial-properties-manhattan-west-platform) identifies 16 spans between Ninth and Dyer, bounded by West 31st and West 33rd. [Entuitive](https://www.entuitive.com/projects/manhattan-west-platform) describes the precast box girders. The map supplies the two Manhattan West tower footprints, five other buildings, 63 tree locations and the endpoints of [Ninth Avenue](https://www.openstreetmap.org/way/350726030). Those features sit on an upper surface. The corresponding three merged far hulls are removed. No photographs, third-party meshes or map tiles ship with this work.

The 13 m plaza anchor, girder spacing, flared enclosure, low-detail crowns and gallery details are design estimates. The original station DEM cannot resolve the rail profile. No terrain or rail datum moved. The train follows different curves on successive laps, reaching +24.26 and −44.19 m left at a route offset of −600 m. A fixed wide shell clears both. The 24 bays on the left follow the actual spline from −594 to −306 m and reveal the existing platform end. Fittings use reflected colour. No light pool, track, catenary, stop, save, route or weather changes were made. Full west and east tunnels, underground lighting and the full 21-track station remain open.

## Ninth Avenue and Farley above the tracks

Checked 2026-12-30. The control rectangle runs from Dyer to Eighth Avenue between
West 31st and West 33rd, including the Manhattan West plaza and Moynihan Train
Hall. Its approximate WGS84 corners in the district frame are (40.752225,
−73.999481), (40.753465, −73.998596), (40.751555, −73.993933) and (40.750315,
−73.994819).

* [Copernicus Sentinel-2B, 6 October 2025](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_18TWL_20251006_0_L2A)
  supplies the 10 m true-colour satellite overview. [NYC OTI 2024 orthophotos](https://tiles.arcgis.com/tiles/yG5s3afENB5iO9fj/arcgis/rest/services/NYC_Orthos_2024/MapServer)
  and [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer)
  supply the street and roof detail at zoom 19. The services can share the same
  acquisition. Use the city image for the two corner crossings at 33rd, the one
  mid-block crossing and the curved planting bed at (40.752258, −73.997557).
* The [NYC building footprint for BIN 1084820](https://data.cityofnewyork.us/resource/5zhs-2jue.json?bin=1084820)
  records ground at 33 ft and a [roof height](https://github.com/CityOfNewYork/nyc-geo-metadata/blob/main/Metadata/Metadata_BuildingFootprints.md)
  of 102.5 ft above ground. The Farley envelope at (40.751531, −73.995892)
  follows [OSM way 264667030, version 17](https://www.openstreetmap.org/way/264667030/history/17).
  This closed 58-reference ring names the six-storey James A. Farley Building
  at 421 Eighth Avenue. Its `nycdoitt:bin` matches the single city polygon.
  In the district frame their intersection divided by their union is 98.23%.
  Both include the west plant court, the transverse skylight and the main hall
  within one envelope. All three sit on the same continuous model roof.
  The [hall designers](https://www.som.com/projects/moynihan-train-hall/)
  and [roof engineers](https://www.sbp.de/en/news/opening-of-the-moynihan-train-hall/)
  document the four vaulted skylights. The annex, columns, roof plant and
  glazing are simplified. Internal pedestrian paths stay inside the building.
* [New York City 2017 LiDAR bare-earth DEM tile 025](https://gisdata.ny.gov/elevation/DEM/NYC_TopoBathymetric2017/be_NYC_025.tif)
  from the [NYS index](https://elevation.its.ny.gov/arcgis/rest/services/Dem_Indexes/MapServer/0)
  uses EPSG:2263, NAVD88 Geoid 12B and US survey feet. Each street control
  uses the median of nine 1 ft cells at offsets −0.55, 0 and +0.55 m on each
  station axis. Convert to metres by multiplying by 1200/3937. These are
  road samples from before the plaza opened. Interpolation under buildings
  and in the rail cut does not describe a completed roof or plaza.

| Ninth Avenue control | Latitude | Longitude | DEM m |
|---|---:|---:|---:|
| W 31st | 40.751503 | −73.997720 | 12.24 |
| Station axis | 40.752076 | −73.997299 | 13.31 |
| W 33rd | 40.752736 | −73.996815 | 14.09 |

The model preserves the 1.85 m rise, using the central 13 m plaza as a local
anchor with a 14 cm curb. The resulting offset of −0.45 m from NAVD88 is a
design tie to the game railway. Cross-street samples guide the Farley walks.
The outer 240 m transitions blend into the existing terrain. Kerb widths,
the curved bench, shrubs and soil beds at the 63 mapped trunks are estimates.
The plaza edge has a guard over the exposed cut and a continuous walk at Ninth.
No satellite pixels, map tiles, DEM files or review images ship in the pack.

## Approach enclosures

Checked 2026-12-27. The [Amtrak track plan](https://media.amtrak.com/wp-content/uploads/2017/05/NYP_Track-Map_FINAL-1.pdf)
places JO east of the platforms. The game keeps this lead underground to the existing
bore. The return at +320 m follows the change in the model roof width. Column flanges,
service benches, fixtures and cable elevations are estimates. Compare the
[Queens portals](https://commons.wikimedia.org/wiki/File:Aerial_Photo_of_East_River_Tunnel_Portals.jpg)
and [Sunnyside](https://commons.wikimedia.org/wiki/File:Sunnyside_Yard_East_jeh.JPG)
for the transition to open yard tracks. The station enclosure does not extend to Queens.

On the west, the [61st Street cutting](https://commons.wikimedia.org/wiki/File:Empire_Connection_fr_61_St_jeh.jpg)
and [Freedom Tunnel](https://commons.wikimedia.org/wiki/File:Freedom_tunnel.jpg)
show the transition from a retained cut to overhead cover. The profile supplies
the gaps between covers. Concrete returns, service walks and the six-metre overlap
at each bore follow the running curve. The lining keeps the sky open. Its dimensions
fit the two playable tracks. The rigid waterfront and variable curve still diverge
outside the lining, so the exterior shoreline needs a separate registration check.
The right gallery under Manhattan West ends at the Ninth Avenue return.

Further out, the [Riverside Drive viaduct](https://commons.wikimedia.org/wiki/File:RSD_Viaduct_GT_jeh.JPG)
and the [Hell Gate approach](https://commons.wikimedia.org/wiki/File:Hell_Gate_Bridge_seen_from_Queens.jpg)
are controls for the open line. Neither structure supplies dimensions for Penn.
[Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer)
was used for plan context only. No imagery or external meshes are distributed.
