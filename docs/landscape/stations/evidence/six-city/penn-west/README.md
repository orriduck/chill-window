# Penn Station from the west

On 2026-12-22 the [previous enclosure](../followup/README.md) gained 170 m of cover between Dyer and Ninth. The player now passes a service gallery under Manhattan West before the view opens into the existing train hall. The model keeps the rails at their original height. The cover runs from −600 to +121 m in the fixed station frame. Its western edge marks the limit of this build.

## Window scorecard

The [base](https://github.com/orriduck/chill-window/commit/c3eee065410b9f76dfbceca9ebd5aafb93e32377) is on the left in each film and above in the stills. Each row compares two five-second intervals on the same M1 Max. I inspected the captured images and sampled both moving sequences. The steelwork stays in view until it passes the window. No obvious flash, tree penetrating the ceiling or disappearance followed by reappearance was visible. Passing masts briefly occlude the view.

| Lounge segment | Locomotive start | FPS before → after | Maximum interval, ms | What changed |
| --- | ---: | ---: | ---: | --- |
| [Dyer ride](dyer.mp4) · [still](dyer.webp) | −632 m | 45 → 45.05 | 33.4 → 33.4 | The open plaza gives way to a dark service walk, conduit, steel supports and suspended fittings. |
| [Ninth ride](ny.mp4) · [still](ny.webp) | −475 m | 45 → 45 | 33.5 → 33.4 | The gallery opens into the wider throat below the existing deck. |

[Engine timing and clip measurements](measurements.json) show p95 of 33.4 ms throughout, zero intervals above 50 ms, no page or console errors, no backward steps and one fully revealed Ring A state per pass. Ring A grew from 29,235 to 42,083 triangles, including one live mesh. Penn alone changed among 38 pack hashes, from `98a3c59ba3b6` to `deb0e596b14a`. The sum of level-6 gzip sizes grew from 432,071 to 447,613 bytes. After the split moved from the packer to the source kit generator, the final build retained the tested scene, trimmed kit and terrain hashes.

The mean luma of the central 600 × 300 window crop at (300, 190) was **111 → 87 → 70 → 61 → 59** over the five successive seconds entering the new cover. At Ninth the means were **59 → 69 → 78 → 69 → 74**. These are FFmpeg signalstats YAVG values averaged over captured frames per second. The largest change between adjacent frame means was 11.02 at Dyer and 4.49 at Ninth, compared with 11.22 and 7.79 before. Subjects move across the crop. This measures image brightness, not illuminance.

The two videos have separate capture clocks. Timing runs were separate from canvas recording. Only these windows were replayed, on desktop with other applications running and without the optional private GrassWorks vendor module. Both captures preceded the independent grass update on main. The clips do not measure cold loading, phone performance, GPU headroom or the full ride. The [automated tests-only scorecard](score/scorecard.md) lacks the horizon sweep, layout, judges and route-wide timing. It marks full landscape acceptance as blocked on completeness and performance because those runs were outside this two-window check.

## Which railway passes here?

The [game sequence](../../../../../../src/world/GlobalRailNetwork.ts) is Poughkeepsie → New York Moynihan / Penn → New Haven Union. The route table rounds Penn to 40.75, −73.99. The [district card](../../../osm/new-york-penn.json) uses 40.750238, −73.992811 and a 118.4° bearing. Coordinates below are metres along that axis and to the passenger's left. The original card omits the buried leads. A separate [OSM map query](https://api.openstreetmap.org/api/0.6/map.json?bbox=-74.005,40.747,-73.987,40.758) supplied the rail topology. [Way versions, shared nodes and projected coordinates](connections.json) record one possible walk through the graph. Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Checked 2026-12-22.

* **West.** The [NYSDOT Empire Corridor study, Appendix E, p. 14](https://www.dot.ny.gov/display/projects/empire-corridor/repository/Appendix%2520E-Existing%2520Transportation%2520Conditions%2520Supporting%2520Documentation.pdf#page=18) describes the single-track Empire Connection under West Side Yard. The [Hudson Line tunnel tag starts](https://www.openstreetmap.org/node/593915277) at 40.756767, −74.000096 after an open segment. The [curve](https://www.openstreetmap.org/way/46109424) reaches (−718.2, −8.7). The [next buried lead](https://www.openstreetmap.org/way/572230545) reaches [switch 593993400](https://www.openstreetmap.org/node/593993400) at (−472.8, −14.0). The [North River tubes](https://www.openstreetmap.org/way/316621098) serve New Jersey. Dyer is already inside the covered corridor. Neither the tag change nor the model edge is a surveyed portal.
* **Station.** The [FRA study, §2.1.4 and Figure 3](https://railroads.dot.gov/sites/fra.dot.gov/files/2026-07/2026.07.13_Penn%20Station%20SOS_Phase%20I%20Report_FINAL.pdf#page=21) gives Empire access to tracks 1–8 and JO access from tracks 5–17 to East River Lines 1–2. NYSDOT reports 5–9 as through connections. Their common range is 5–8, alongside underground platforms [3](https://www.openstreetmap.org/way/571475061) and [4](https://www.openstreetmap.org/way/571475059). One mapped path uses [6D](https://www.openstreetmap.org/way/46493329) and [track 7](https://www.openstreetmap.org/way/756094497) beside platform 4. At the stop axis, track 7 lies about 35 m right of centre while the game origin lies near [platform 6](https://www.openstreetmap.org/way/571475057). A shared node proves map connectivity only. The through service, dispatch assignment and switch movements remain unverified.
* **East.** The example continues via [JO's eastern approach](https://www.openstreetmap.org/way/901213208) to [East River Line 2](https://www.openstreetmap.org/way/46493330). The [MTA assessment, §12.4.5](https://www.mta.info/document/90271#page=18) places the onward route via Harold, the Hell Gate Line and Shell Interlocking at New Rochelle. The game does not select a particular tube.

## Layers and limits

[Turner](https://www.turnerconstruction.com/projects/brookfield-financial-properties-manhattan-west-platform) identifies 16 spans between Ninth and Dyer, bounded by West 31st and West 33rd. [Entuitive](https://www.entuitive.com/projects/manhattan-west-platform) describes the precast box girders. The map supplies the two Manhattan West tower footprints, five other buildings, 63 tree locations and the endpoints of [Ninth Avenue](https://www.openstreetmap.org/way/350726030). Those features sit on an upper surface. The corresponding three merged far hulls are removed. No photographs, third-party meshes or map tiles ship with this work.

The 13 m plaza height, compressed street tie-ins, girder spacing, flared enclosure, low-detail crowns and gallery details are design estimates. The 150 m DEM cannot resolve the rail profile. No terrain or rail datum moved. The train follows different curves on successive laps, reaching +24.26 and −44.19 m left at a route offset of −600 m. A fixed wide shell clears both. The 24 bays on the left follow the actual spline from −594 to −306 m and reveal the existing platform end. Fittings use reflected colour. No light pool, track, catenary, stop, save, route or weather changes were made. Full west and east tunnels, surveyed heights, surrounding street grades, underground lighting and the full 21-track station remain open.

## Reproduce

Use the [probe](../../../../../../scripts/probe-district-window.mjs) on both builds, including the added dyer preset on the base. Chrome WebGPU, 1200 × 750, DPR 1, muted entry, second circuit, forward lounge seat 0, yaw 25°, pitch 12°, shades and lamps off, seed 20261213, clear dry June 21 at solar 14.5. The ordinary controller drives after a 400 ms lead-in.

```sh
npm run refs:stations -- kit --only new-york-penn
npm run packs:bake
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4583 --strictPort
# In another terminal
DISTRICT_PORT=4583 /usr/bin/lockf -k -t 90 /tmp/chill-window-gpu.lock node scripts/probe-district-window.mjs .verify/penn dyer ny
npx vitest run src/__tests__/pennWest.test.ts src/__tests__/stationDistricts.test.ts
```
