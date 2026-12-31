# Penn west approach sources and design decisions

## Which railway passes here?

The [game sequence](../../../../src/world/GlobalRailNetwork.ts) is Poughkeepsie → New York Moynihan / Penn → New Haven Union. The route table rounds Penn to 40.75, −73.99. The [district card](../osm/new-york-penn.json) uses 40.750238, −73.992811 and a 118.4° bearing. Coordinates below are metres along that axis and to the passenger's left. The original card omits the buried leads. A separate [OSM map query](https://api.openstreetmap.org/api/0.6/map.json?bbox=-74.005,40.747,-73.987,40.758) supplied the rail topology. [Way versions, shared nodes and projected coordinates](new-york-penn-connections.json) record one possible walk through the graph. Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Checked 2026-12-22.

* **West.** The [NYSDOT Empire Corridor study, Appendix E, p. 14](https://www.dot.ny.gov/display/projects/empire-corridor/repository/Appendix%2520E-Existing%2520Transportation%2520Conditions%2520Supporting%2520Documentation.pdf#page=18) describes the single-track Empire Connection under West Side Yard. The [Hudson Line tunnel tag starts](https://www.openstreetmap.org/node/593915277) at 40.756767, −74.000096 after an open segment. The [curve](https://www.openstreetmap.org/way/46109424) reaches (−718.2, −8.7). The [next buried lead](https://www.openstreetmap.org/way/572230545) reaches [switch 593993400](https://www.openstreetmap.org/node/593993400) at (−472.8, −14.0). The [North River tubes](https://www.openstreetmap.org/way/316621098) serve New Jersey. Dyer is already inside the covered corridor. Neither the tag change nor the model edge is a surveyed portal.
* **Station.** The [FRA study, §2.1.4 and Figure 3](https://railroads.dot.gov/sites/fra.dot.gov/files/2026-07/2026.07.13_Penn%20Station%20SOS_Phase%20I%20Report_FINAL.pdf#page=21) gives Empire access to tracks 1–8 and JO access from tracks 5–17 to East River Lines 1–2. NYSDOT reports 5–9 as through connections. Their common range is 5–8, alongside underground platforms [3](https://www.openstreetmap.org/way/571475061) and [4](https://www.openstreetmap.org/way/571475059). One mapped path uses [6D](https://www.openstreetmap.org/way/46493329) and [track 7](https://www.openstreetmap.org/way/756094497) beside platform 4. At the stop axis, track 7 lies about 35 m right of centre while the game origin lies near [platform 6](https://www.openstreetmap.org/way/571475057). A shared node proves map connectivity only. The through service, dispatch assignment and switch movements remain unverified.
* **East.** The example continues via [JO's eastern approach](https://www.openstreetmap.org/way/901213208) to [East River Line 2](https://www.openstreetmap.org/way/46493330). The [MTA assessment, §12.4.5](https://www.mta.info/document/90271#page=18) places the onward route via Harold, the Hell Gate Line and Shell Interlocking at New Rochelle. The game does not select a particular tube.

## Layers and limits

[Turner](https://www.turnerconstruction.com/projects/brookfield-financial-properties-manhattan-west-platform) identifies 16 spans between Ninth and Dyer, bounded by West 31st and West 33rd. [Entuitive](https://www.entuitive.com/projects/manhattan-west-platform) describes the precast box girders. The map supplies the two Manhattan West tower footprints, five other buildings, 63 tree locations and the endpoints of [Ninth Avenue](https://www.openstreetmap.org/way/350726030). Those features sit on an upper surface. The corresponding three merged far hulls are removed. No photographs, third-party meshes or map tiles ship with this work.

The 13 m plaza height, street grades, girder spacing, flared enclosure, low-detail crowns and gallery details are design estimates. The 150 m DEM cannot resolve the rail profile. No terrain or rail datum moved. The train follows different curves on successive laps, reaching +24.26 and −44.19 m left at a route offset of −600 m. A fixed wide shell clears both. The 24 bays on the left follow the actual spline from −594 to −306 m and reveal the existing platform end. Fittings use reflected colour. No light pool, track, catenary, stop, save, route or weather changes were made. Full west and east tunnels, surveyed heights, surrounding street grades, underground lighting and the full 21-track station remain open.

## Ninth Avenue approaches

The street mesh rises with the Ninth Avenue deck on both sides of the railway. The
level frontage reaches 46 m on either side of the station axis. From there a
240 m transition, with 20 m vertical curves at both ends, carries the street back
to the existing ground. The same surface supports the intersecting streets,
pavement and street furniture. The source road centrelines, 13 m plaza, lower
railway and terrain samples stay in place. This profile is a modelling estimate.

The finished plaza uses the station street material for stone joints, grain and
weathering. The lawn in the OSM green layer is a cutout through that paving.
The sloping ground outside the block keeps its grass cover, with narrow walks
following the mapped widths of Ninth Avenue and the streets beside the west
bank. They stop short of the intersections and driveway. Tree beds follow all
63 mapped centres. Their granite rims, soil, low shrubs and kerb details are
design estimates.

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
