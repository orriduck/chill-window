# Sisimiut to Kangerlussuaq · Arctic Circle Road Corridor

[Polar Corridor #611](https://github.com/orriduck/chill-window/issues/611), item 207. CPU-only implementation draft, 2027-01-01. Both stations remain closed and provisional. This PR is intentionally disjoint from PR #969 (`qikiqtarjuaq-sisimiut`) so it lands cleanly without touching `GlobalRailNetwork.ts`, `manifest.json`, `StationKitGeometry.ts`, `overrides.json`, or any existing GLB/texture.

## 1. Shared station anchors

Coordinates mark the front of the stopped train on Track 1 (`PolarStation` hall centre sits 94 m behind it). Headings are true degrees in increasing network distance (reciprocal on return). Elevations are approximate MSL datum rail heads; `pad` sits 10.00 m below rail head to match `public/models/world/greenland_station_kit.glb`.

| ID | WGS84 (lat, lon) | Rail (m) | Pad (m) | Forward / return | IANA (std) | Enamel tint | Source |
| --- | --- | ---: | ---: | --- | --- | --- | --- |
| `sisimiut` | `66.9366488, -53.6769466` | `+26.00` | `+16.00` | `080° / 260°` | `America/Nuuk` (UTC−2) | `#E89D1C` ochre | Locked by PR #969 |
| `kangerlussuaq` | `67.0093174, -50.6859802` | `+50.00` | `+40.00` | `180° / 000°` | `America/Nuuk` (UTC−2) | `#287F99` glacier blue | Locked here (share with `kangerlussuaq -> maniitsoq`) |

### Elevation datum note

AWS Terrain Tiles (Terrarium) over West Greenland carry a positive ellipsoidal/geoid offset relative to fjord sea level:

- Fjord water baseline (`66.960, -50.930`): **+27.88 m** (z14) / **+28.84 m** (z12).
- Published BGSF Runway 09 threshold (33 m MSL) reads `60.80 m` in z14 (`−27.88 m = 32.9 m MSL`).
- Published BGSF Runway 27 threshold (50 m MSL) reads `81.85 m` in z14 (`−27.88 m = 54.0 m MSL`).
- Subtracting the local fjord baseline puts Kangerlussuaq station ground at: front `~37.9 m`, hall `~32.6 m`, west forecourt `~37.5 m`, `Marius Olsen-ip Aqq.` join `~41.5 m`, and Watson River channel `~15.4 m MSL`.

## 2. Kangerlussuaq dry-land & clearance survey

Surveyed against [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright) via Geofabrik Greenland (`2027-01-01T21:22:00Z`) and AWS Terrain Tiles (Terrarium z12/z14). Tested full platform footprint (`±20 m` transverse, `−210 m` to `+18 m` along Track 1) plus west-side `PolarForecourt` (`−132 m` to `−108 m` along, `−40 m` to `−15 m` left):

| Feature | OSM reference | Clearance (m) |
| --- | --- | ---: |
| Mittarfik Kangerlussuaq Runway 09/27 | `way/213122804` | `625.0` |
| Aerodrome boundary | `way/181241264` | `281.0` |
| Watson River centerline (`Orkendalen`) | `way/1421093524` | `217.8` |
| Watson River water multipolygon (with holes) | `relation/2418264` | `35.5` |
| Nearest mapped town building | `way/182390886` / `way/182390888` | `28.4` |
| Access road to nearest building | `way/203826834` | `18.8` |

## 3. Station kit reuse & town road connection

- **Elevated station**: read-only reuse of `public/models/world/greenland_station_kit.glb` (SHA-256 `03528f00ad7646cdae5c5ff0d56e89db032990106440126a2f54f0fcd14fd4f6`, unmodified). Instantiate `PolarStation` at `−94 m` along Track 1, twin-pier `PolarSpan` at 24 m pitch each side, and clone only `CoastalEnamel` to `#287F99`.
- **Forecourt road connection** (no isolated parking lot island): rotate `PolarForecourt` 180° around track midpoint (`x = −2.1 m`) so its 6 m driveway opens west directly toward town. A **133.1 m**, 6 m wide gravel access road climbs gently from the apron (`+40.06 m`) at **1.09% grade** straight through a building-free corridor to a T-junction on the mapped centerline of **`Marius Olsen-ip Aqq.` (`way/355250455`)** at `67.0103755, -50.6898667` (within 0.14 m of the real OSM segment).

```json
{
  "type": "Feature",
  "properties": {
    "name": "Kangerlussuaq Forecourt → Marius Olsen-ip Aqq. (in game)",
    "kind": "station_access_road",
    "station": "kangerlussuaq",
    "stationNumber": 23,
    "status": "provisional",
    "alignment": "in-game",
    "corridorAnchor": [-50.6859802, 67.0093174],
    "connection": "Marius Olsen-ip Aqq.",
    "targetKind": "town_street",
    "osmWay": "https://www.openstreetmap.org/way/355250455"
  },
  "geometry": {
    "type": "LineString",
    "coordinates": [
      [-50.6868059, 67.0103755],
      [-50.6878500, 67.0103755],
      [-50.6889000, 67.0103755],
      [-50.6898667, 67.0103755]
    ]
  }
}
```

## 4. High-Arctic climate & town house palette

- **Climate (`GREENLAND_HIGH_ARCTIC_CLIMATE`)**: `north-atlantic` / `high-arctic-tundra-scree`, `snowLineOffsetM: -300`, `treeDensityScale: 0`, `rockDensityScale: 1.4`, `broadleafTreesAllowed: false`, `lushLawnAllowed: false`. Ground palette uses muted dry sedge (`#6F725D`), permafrost gravel (`#524E49`), granite scree (`#636A73`), and low heath (`#626854`). Zero trees (`trees: []`) and zero lush lawns (`green: []`) ship in the Kangerlussuaq kit.
- **Colorful Greenland town houses**: 0 of 586 Kangerlussuaq OSM footprints carry `building:colour`. Applied deterministic Nordic clapboard hues by stable OSM way hash across the 270 buildings within 10 km:

| Hue | Hex | Count |
| --- | --- | ---: |
| Fjord red | `#B9382D` | 75 |
| Sisimiut ochre | `#E89D1C` | 53 |
| Qaqortoq cobalt | `#245EAA` | 48 |
| Glacier teal | `#287F99` | 43 |
| Clapboard white | `#EDEAE2` | 51 |

## 5. Corridor alignment & profile (`sisimiut-kangerlussuaq`)

Follows the mapped **Arctic Circle Trail / ATV valley** (Aqqusinersuaq shelf → Kangerluarsuk Tulleq → Eqalugaarniarfik pass → Maligiaq → Katiffik → Amitsorsuaq trough → West Kellyville → north of BGSF Runway 09/27 → Watson River west bench). Full sampled profile and 37 continuous segments live in `tools/station-refs/lines/sisimiut-kangerlussuaq.json`.

| Metric | Value |
| --- | ---: |
| Rail length | `145,418 m` (`145.418 km`) |
| Geodesic anchor separation | `130,332 m` (`130.332 km`) |
| Sinuosity | `1.116` |
| Departure / arrival bearings | `80.00°` / `179.45°` |
| Rail elevation range | `+26.00 m` .. `+388.49 m MSL` |
| Peak grade | `16.50 ‰` (`1.650%`, under `18‰` limit) |
| Viaduct / tunnel / rail share | `48.8%` / `43.3%` / `7.9%` (37 segments) |

## 6. Scoped artifacts & sizes

Because `scripts/ci/check-packs.mjs` requires every JSON in `public/stations/` to have a baked pack and `tools/station-packs/bakeGlb.mjs` requires the station to exist in `GlobalRailNetwork.ts` (owned by PR #969), the schema-exact `StationKitData` and `StationKitTerrain` files are staged under `docs/landscape/stations/provisional/` rather than `public/stations/` so CI on `main` stays completely green.

| File | Raw bytes | Gzip bytes | Notes |
| --- | ---: | ---: | --- |
| `docs/landscape/stations/provisional/kangerlussuaq.json` | `152,576` | `~56,000` | `ringA=52`, `ringB=218`, `water=242`, `roads=116`, `trees=0`, `green=0` |
| `docs/landscape/stations/provisional/kangerlussuaq.terrain.json` | `39,301` | `~27,100` | `121×121` @ `150 m`, AWS Terrarium z12, `voidsFixed=0` |
| `docs/landscape/stations/osm/kangerlussuaq.json` | `99,357` | — | Full 2 km OSM survey card + clearances |
| `docs/landscape/stations/osm/kangerlussuaq.massing.json.gz` | — | `~7,200` | 218 Ring B massing footprints |
| `docs/landscape/stations/streets/kangerlussuaq.json` | `41,814` | — | 189 mapped streets + forecourt T-junction |
| `tools/station-refs/lines/sisimiut-kangerlussuaq.json` | `31,051` | `~6,567` | 291 DEM/rail samples @ 500 m + 37 segments |

## 7. Sources & licences

- **Streets, buildings, water, airport, trail**: © OpenStreetMap contributors, ODbL 1.0, via Geofabrik Greenland snapshot `2027-01-01T21:22:00Z`.
- **Elevation**: AWS Open Data Terrain Tiles (Terrarium zoom 12/14), `https://registry.opendata.aws/terrain-tiles/`.
- **Station kit**: read-only reuse of `public/models/world/greenland_station_kit.glb` (PR #954 / #967).

## 8. CPU blockers & verifier handoff

1. **Blocked on PR #969 integration**: `GlobalRailNetwork.ts`, `manifest.json`, `overrides.json`, `legLines.ts`, `mapNames.ts`, `stationKits.ts`, `StationKitGeometry.ts`, `GlobalClimateClock.ts`, `ForestLodSystem.ts`, and `WorldStreamer.ts` are intentionally untouched to keep zero conflict with PR #969. Once PR #969 lands, insert `kangerlussuaq` using `KANGERLUSSUAQ_LOCKED_ANCHOR`, move `docs/landscape/stations/provisional/kangerlussuaq.{json,terrain.json}` to `public/stations/`, update `docs/landscape/greenland-station-access.geojson` stop 23, and run the scoped pack bake.
2. **Closed-leg strict comparison unavailable**: `runLeg.mjs sisimiut-kangerlussuaq --base origin/main` cannot run until both stations are wired into `GlobalRailNetwork.ts` and `openStations.ts`.
3. **Sequential GPU/visual checks pending**: WebGPU captures (tri-light `13:00` / `18:36` / `21:18`, moving `INTERIOR` / `WINDOW`, Watson River bank, BGSF Runway clearance, west forecourt-to-`Marius Olsen-ip Aqq.` join, and snow/scree ground cover without lawns or broadleaf trees), plus refining the high-relief central pass viaduct/tunnel portal clearances (`maxViaduct +335.8 m`, `maxTunnel -430.8 m` on 500 m coarse DEM smoothing), remain for the integration/verifier round.
4. **Handoff to `kangerlussuaq -> maniitsoq`**: share `KANGERLUSSUAQ_LOCKED_ANCHOR` (`67.0093174, -50.6859802`, rail `+50.00 m`, pad `+40.00 m`, outbound true `180°`, `America/Nuuk`).
