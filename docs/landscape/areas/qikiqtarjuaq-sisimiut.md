# Qikiqtarjuaq to Sisimiut · Davis Strait

[Polar Corridor #611](https://github.com/orriduck/chill-window/issues/611), item 206. CPU implementation draft, 2027-01-01. Both stops stay closed. Sept-Îles and Nuuk are temporary neighbours until the adjoining waves reach these stops. Reuse the IDs and coordinates below when inserting Pangnirtung and Kangerlussuaq.

## Shared station points

The coordinate marks the front of the stopped train on track 1. The hall centre is 94 m behind it. Headings are true degrees in increasing network distance. The reciprocal applies on return. Heights are rail heads in metres above the scene’s still-water zero. Both kits use the north-atlantic region.

| ID | WGS84 latitude, longitude | Rail | Forward / return | IANA and standard offset | Approximate terrain at front / hall |
| --- | --- | ---: | --- | --- | ---: |
| qikiqtarjuaq | 67.5651800, −64.0173261 | +12.00 | 000° / 180° | America/Iqaluit UTC−5 | +11.82 / +15.16 |
| sisimiut | 66.9366488, −53.6769466 | +26.00 | 080° / 260° | America/Nuuk UTC−2 | +22.20 / +15.92 |

Use the local tangents in [overrides.json](../../../tools/station-refs/overrides.json). Manifest bearings describe intercity chords. The [design trace](../../../tools/station-refs/lines/qikiqtarjuaq-sisimiut.json) sums to 464,647 m along WGS84 geodesics. The runtime uses 464,692 m on the existing 120 m alignment grid. The location sampler absorbs 45 m east of the bore. The physical spline eases the heading changes over long arcs. Neither trace represents existing railway infrastructure.

### Shore survey

Checked 2027-01-01 against [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright) via Geofabrik [Nunavut](https://download.geofabrik.de/north-america/canada/nunavut.html) and [Greenland](https://download.geofabrik.de/north-america/greenland.html), both dated 2026-12-31 21:24:20 UTC. [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) Terrarium z14 samples give the approximate relief above. Kit terrain uses z12. These estimates do not establish flood levels or survey accuracy.

The rounded Canadian point fell in water. Move the stop north of town and leave on the channel side of the ridge. The initial Greenland proposal placed part of the hall over the harbour edge. Move south and grade a +16 m forecourt. In a local azimuthal equidistant projection, polygonize the coastline within 3 km of each stop and test the full platform rectangles, 20 m either side, from −210 to +68 m west and −210 to +18 m east. Include the east driveway out to 40 m left from −80 to −55 m. Both footprints lie inside the town land polygons. Maritime spans may extend beyond them.

| Nearest mapped object | Qikiqtarjuaq way / clearance (m) | Sisimiut way / clearance (m) |
| --- | ---: | ---: |
| Coast | 1451221279 / 162.8 | 839366158 / 4.9 |
| Inland water | 1464288691 / 111.2 | 839366163 / 189.9 |
| Harbour | 512888627 / 1,033.9 | 192356365 / 249.8 |
| Airport | 512888631 / 1,339.1 | 1526387503 / 1,913.7 |
| Runway | 325456699 / 1,355.7 | 211044244 / 2,296.6 |
| Building | 512948347 / 60.9 | 181707508 / 17.1 |
| Street | 512896918 / 21.5 | 181707517 / 37.3 |

The east coast margin is small. Verify the graded edge against the rendered shoreline before opening. The following site-specific alternative keeps the [#954 access convention](../greenland-station-access.geojson) and its original corridor anchor. The 165.6 m proposal starts at the forecourt drive (+38, +24 in kit X,Z) and bends around a building on the direct path. Its mapped clearance to buildings and water exceeds 4 m. Road grade, right of way and construction remain pending.

```json
{
  "type": "Feature",
  "properties": {
    "name": "Sisimiut → Tiinasip Aqquserna (proposed)",
    "kind": "station_access_road", "station": "sisimiut", "stationNumber": 22,
    "status": "proposed", "alignment": "illustrative", "corridorAnchor": [-53.6736, 66.9394],
    "connection": "Tiinasip Aqquserna", "targetKind": "town_street",
    "osmWay": "https://www.openstreetmap.org/way/85811454"
  },
  "geometry": {
    "type": "LineString",
    "coordinates": [[-53.6786738, 66.9368754], [-53.6756890, 66.9369447], [-53.6751301, 66.9371677]]
  }
}
```

## Placement and profile

Chainages below are runtime metres from Qikiqtarjuaq. The [polar kit](../polar-crossing-kit.md) and [Greenland kit](../greenland-elevated-station.md) provide all eight GLBs from `public/models/world/` through the versioned asset registry. They total 5,139,412 raw bytes, shared independently of the station packs. The track tool supplies both lines. The polar origin sits 2.1 m right of track 1. Greenland uses track 1 as origin, local +X left, +Z forward.

| Chainage | Placement and rail profile |
| --- | --- |
| −196 to +8 | `polar-checkpoint` at −94, both platforms at the +12 rail datum, followed by five 12 m `polar-perimeter` panels to +68. Reserve the kit’s 8 m overhead envelope. |
| 68–264,040 and 287,932–464,202 | Distribute `polar-viaduct` at about 160 m pitch. Climb from +12 at 320 to +26 at 2,120. Ease to +16.63 over 1,500 m at either island. Pier heads follow the girder and collars stay at sea level. |
| 264,040–265,990 and 285,982–287,932 | Two opposing `polar-island` modules. Stretch longitudinally by 2.5, retain 24 m lateral shift and 25.2 m descent. Maximum grade 1.4%. Portal roofs enclose 265,300–286,672 including the island vaults. |
| 265,990–285,982 | Curved submerged tube, 19,992 m between −8.57 mouths, minimum −80.57 at the seam. Each side has 1,664 six-metre rings of `polar-lining` or `polar-lining-b`. At 180 km/h the tube alone takes 399.84 seconds before slowdown. |
| 275,974–275,998 | A single `polar-border` replaces four rings. The maple leaf gives way to the polar sun at the silver joint. The existing border controller uses a 1,800 m approach, 45 km/h target and ±120 m power gap in both directions. No new UI. |
| 464,202–464,994 | `greenland_station_kit.glb` at +26. Centre `PolarStation` and `PolarForecourt` at 464,598. Clone only CoastalEnamel in Sisimiut ochre #E89D1C. Twelve 24 m twin-pier `PolarSpan` units each side meet the marine deck and onward bank. |

The design crossing is **275,986 m**, at 67.3586666667° N, 57.8725277778° W. It bisects the tube. See [Canadian Enclosure 5, point 37](https://www.treaty-accord.gc.ca/text-texte.aspx?id=104991), the [Danish coordinate list](https://um.dk/-/media/websites/umdk/danish-site/udenrigspolitik/folkeretten-og-menneskerettigheder/danmarks-traktater/bilag2.ashx#page=4) and [2022 boundary background](https://www.canada.ca/en/global-affairs/news/2022/06/boundary-dispute.html). The coordinate is a design reference only.

The bridge–island–tunnel sequence borrows from Hong Kong–Zhuhai–Macao and Shenzhen–Zhongshan. A one-metre concrete collar closes the change of vault profile at each mouth. The water mask spans the full island vault and the final 130 m of open ramp. The deep-water section is fictional. It suspends a tube above a simplified −120 m scene bed. The ~640 m saddle in the brief precludes treating this profile as an immersed tube resting directly on the natural seabed. No structural design or tidal simulation is implied. At an assumed +9 m high water, a 3.25 m rail-to-soffit offset gives 13.75 m clearance on the +26 deck and 4.38 m at island tips. The low Canadian approach relies on the graded bank. Inspect the ice collars and trench water mask at sea level.

## CPU packs and verifier handoff

Use the station pack library with `only: ['qikiqtarjuaq', 'sisimiut']` and `bakeStationGlb`. Keep the two-pack index separate from any full build. The committed inputs are the two OSM and street extracts, reference maps, kits and terrain grids. The generated binary packs are local build outputs.

| ID | Kit bytes | Terrain bytes | Scene raw / gzip bytes | Pack raw / gzip bytes |
| --- | ---: | ---: | ---: | ---: |
| qikiqtarjuaq | 22,441 | 29,282 | 76,456 / 42,507 | 128,179 / 69,599 |
| sisimiut | 88,852 | 29,282 | 342,192 / 214,939 | 460,326 / 268,568 |

Node decoded all eight GLBs and sampled both platforms, both portal transitions and the centre. The centre window contained 87 rings per side and one seam. Leaving the leg released the instances. The scoped asset check covers these two packs only. The approach banks, simplified seabed and longitudinal island scaling need visual review. A missing regional GLB can leave a gap in the bespoke structures.

1. Both `scene where` and `node tools/station-refs/runLeg.mjs qikiqtarjuaq-sisimiut --base origin/main` stop at `No open leg starts at qikiqtarjuaq`. The base lacks this leg. There are no strict P0/P1 totals or comparison rows. Supply a provisional-leg harness or use an authorized integration branch. Run strict checks over the whole crossing and resolve every current P0/P1 and any worsened row.
2. In sequence, verify both directions at the listed chainages on WebGPU. Check the shore and tight forecourt view, double-track clearances, signage, raised bank, pier feet, roof transitions, water intrusion and the seam from moving INTERIOR and WINDOW. Inspect 13:00, 18:36 and 21:18 light, then run the full-frame review and landscape scorecard.
3. Check cold entry and re-entry, missing asset fallback, both neighbouring handoffs, save/resume, console errors and 45 FPS pacing on a named machine. The closed-leg preview does not establish full visual, performance or release acceptance. Keep both stops closed pending verification.
