# Sisimiut to Kangerlussuaq · Arctic Circle Road Corridor

[Polar Corridor #611](https://github.com/orriduck/chill-window/issues/611), item 207. CPU-only implementation draft, 2027-01-01. Both stations remain closed and provisional. This PR is intentionally disjoint from PR #969 (`qikiqtarjuaq-sisimiut`) so it lands cleanly without touching `GlobalRailNetwork.ts`, `manifest.json`, `StationKitGeometry.ts`, `overrides.json`, or any existing GLB/texture.

## 1. Shared station anchors

Coordinates mark the front of the stopped train on Track 1 (`PolarStation` hall centre sits 94 m behind it). Headings are true degrees in increasing network distance (reciprocal on return). Elevations are approximate MSL datum rail heads; `pad` sits 10.00 m below rail head to match `public/models/world/greenland_station_kit.glb`.

| ID | WGS84 (lat, lon) | Rail (m) | Pad (m) | Forward / return | IANA (std) | Enamel tint | Source |
| --- | --- | ---: | ---: | --- | --- | --- | --- |
| `sisimiut` | `66.9366488, -53.6769466` | `+26.00` | `+16.00` | `080° / 260°` | `America/Nuuk` (UTC−2) | `#E89D1C` ochre | Locked by PR #969 |
| `kangerlussuaq` | `67.0093174, -50.6859802` | `+50.00` | `+40.00` | `180° / 000°` | `America/Nuuk` (UTC−2) | `#287F99` glacier blue | Locked here (share with `kangerlussuaq -> maniitsoq`) |

### Elevation datum note & Reverse Refinement #8/8 continuity

AWS Terrain Tiles (Terrarium) over West Greenland carry a positive ArcticDEM/ellipsoidal offset relative to fjord sea level:

| Station | Raw Anchor (`z14 / z12 / z11`) | Reference / Ocean Mode | Implied Offset | Locked Anchor (`pad / rail MSL`) | Source |
| --- | ---: | --- | ---: | ---: | --- |
| `sisimiut` | `22.20 / 22.07 / 22.17 m` | `11-718-505` / `11-719-505` ocean mode `+26.20 m`; `BGSS` mid (`10.0 m MSL`) `32.80 / 32.92 / 33.48 m` | `+26.20 m z11` (`BGSS` `+22.80..+23.48 m`) | `+16.00 / +26.00 m` (`080°/260°`) | Locked by PR #969 |
| `kangerlussuaq` | `65.76 / 64.02 / 60.83 m` | Fjord `(66.960, -50.930)` `27.88 / 28.83 / 29.64 m`; `BGSF` mid (`50.0 m MSL`) `78.29 / 78.36 / 78.26 m` | `+27.88 z14 / +28.84 z12` (`BGSF` `+28.29/+28.36 m`) | `+40.00 / +50.00 m` (`180°/000°`) | Aligned with PR #980 (`0.13–0.51 m` match) |

- Published `BGSF` Runway 09 threshold (`33 m MSL`) reads `60.80 m` in z14 (`−27.88 m = 32.9 m MSL`); Runway 27 midpoint (`50.0 m MSL`) reads `78.29 z14 / 78.36 z12 / 78.26 z11` (matching PR #980's `+28.01 z14 / +28.32 z12 / +28.84 z11`).
- Subtracting the local fjord baseline puts Kangerlussuaq station ground at: front `~37.9 m`, hall `~32.6 m`, west forecourt `~37.5 m`, `Marius Olsen-ip Aqq.` join `~41.5 m`, and Watson River channel `~15.4 m MSL`.
- At Sisimiut, `sisimiut_harbor_W` (`66.9390, -53.7000`) reads `−8.30 m` in z11 (open-sea bathymetry smoothing, like Maniitsoq `−11.45 m`), and the smoothed coastal anchor sits at `22.20 − 26.20 = −4.0 m` on open z11 vs PR #969's locked dry-land shelf pad `+16.00 m MSL` — pinned at `+16.00 m` in the profile so `s = 0` matches `greenland_station_kit.glb` cleanly.
- **`kangerlussuaq.terrain.json`**: clamped all **7** seabed/riverbed bathymetry cells (`< −2.0 m MSL`, previous min `−14.9 m`, `18` cells `< 0 m`) to `−2.0 m MSL` (`baseM = 35.3 m`, `center = 35.3 m`, `max = 694.7 m`).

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

Follows the mapped **Arctic Circle Trail / ATV valley** (Aqqusinersuaq shelf → Kangerluarsuk Tulleq → Eqalugaarniarfik pass → Maligiaq → Katiffik → Amitsorsuaq trough → West Kellyville → north of BGSF Runway 09/27 → Watson River west bench). Full sampled profile and 63 continuous segments live in `tools/station-refs/lines/sisimiut-kangerlussuaq.json`, refined against 24 AWS Terrarium `z11` tiles with the ArcticDEM-to-MSL curve (`+26.20 m` Sisimiut → `+28.84 m` Kangerlussuaq), 35-pass vertical smoothing, and `|dg| <= 4.50‰ / 500 m` curvature projection.

| Metric | Before (`74856b07`) | After (Reverse Refinement #8/8) |
| --- | ---: | ---: |
| Rail length / geodesic / sinuosity | `145,418 m` / `130,332 m` / `1.116` | `145,418 m` / `130,332 m` / `1.116` |
| Departure / arrival bearings | `80.00°` / `179.45°` | `80.00°` / `179.45°` |
| Rail elevation range (MSL) | `+26.00` .. `+388.49 m` | `+26.00` .. `+355.58 m` (level `0.00‰` station pads) |
| Ground range (MSL) / bathymetry pits `< 0 m` | `−6.5` .. `+759.6 m` (`1` pit) | `5.3` .. `+755.5 m` (`0` pits) |
| Peak grade | `16.50 ‰` | `16.50 ‰` (`−16.18` .. `+16.50 ‰`) |
| Max grade jump `\|dg\|` (`‰ / 500 m`) | **`33.00 ‰`** (`50 > 5‰`, `38 > 10‰`) | **`4.50 ‰`** (equiv `9.0 cm/100 m²`, **`0 > 5‰`**) |
| Segments (`rail` / `viaduct` / `tunnel`) | `37` (`5` / `16` / `16`) | `63` (`18` / `22` / `23`, all `gorgeCarve: false`) |
| Rail / viaduct / tunnel length & share | `7.9%` / `48.8%` / `43.3%` | `11.42 km (7.9%)` / `55.50 km (38.2%)` / `78.50 km (54.0%)` |
| Tunnel–viaduct overlaps | `0` | **`0`** |
| Shallow/hanging tunnel portals (`< 8 m` cover) | **`3 / 16`** (min `−0.27 m`) | **`0 / 23`** (start `8.7/36.8`, end `8.7/41.0 m` min/med) |
| Buried `> 14 m` outside tunnel | **`9`** (max `125.8 m`) | **`0`** |
| Airborne `> 18 m` outside viaduct | **`1`** (`32.5 m`) | **`0`** |
| Sea/shore `<= 2 m` on open rail | **`1`** (`−6.5 m`) | **`0`** |
| Max viaduct clearance / max tunnel cover | `+335.8 m` / `−430.8 m` | `+323.9 m` / `−436.7 m` |
| `kangerlussuaq.terrain.json` seabed cliffs `< −2 m` | **`7`** (min `−14.9 m`) | **`0`** (clamped to `−2.0 m MSL`) |

## 6. Scoped artifacts & sizes

Because `scripts/ci/check-packs.mjs` requires every JSON in `public/stations/` to have a baked pack and `tools/station-packs/bakeGlb.mjs` requires the station to exist in `GlobalRailNetwork.ts` (owned by PR #969), the schema-exact `StationKitData` and `StationKitTerrain` files are staged under `docs/landscape/stations/provisional/` rather than `public/stations/` so CI on `main` stays completely green.

| File | Raw bytes | Gzip bytes | Notes |
| --- | ---: | ---: | --- |
| `docs/landscape/stations/provisional/kangerlussuaq.json` | `152,576` | `~56,000` | `ringA=52`, `ringB=218`, `water=242`, `roads=116`, `trees=0`, `green=0` |
| `docs/landscape/stations/provisional/kangerlussuaq.terrain.json` | `39,350` | `~27,100` | `121×121` @ `150 m`, AWS Terrarium z12, seabed `< −2.0 m` clamped (`7 → 0`), `voidsFixed=0` |
| `docs/landscape/stations/osm/kangerlussuaq.json` | `99,357` | — | Full 2 km OSM survey card + clearances |
| `docs/landscape/stations/osm/kangerlussuaq.massing.json.gz` | — | `~7,200` | 218 Ring B massing footprints |
| `docs/landscape/stations/streets/kangerlussuaq.json` | `41,814` | — | 189 mapped streets + forecourt T-junction |
| `tools/station-refs/lines/sisimiut-kangerlussuaq.json` | `34,527` | `~7,100` | 291 DEM/rail samples @ 500 m + 63 segments |

## 7. Sources & licences

- **Streets, buildings, water, airport, trail**: © OpenStreetMap contributors, ODbL 1.0, via Geofabrik Greenland snapshot `2027-01-01T21:22:00Z`.
- **Elevation**: AWS Open Data Terrain Tiles (Terrarium zoom 12/14), `https://registry.opendata.aws/terrain-tiles/`.
- **Station kit**: read-only reuse of `public/models/world/greenland_station_kit.glb` (PR #954 / #967).

## 8. CPU blockers & verifier handoff

1. **Blocked on PR #969 integration**: `GlobalRailNetwork.ts`, `manifest.json`, `overrides.json`, `legLines.ts`, `mapNames.ts`, `stationKits.ts`, `StationKitGeometry.ts`, `GlobalClimateClock.ts`, `ForestLodSystem.ts`, and `WorldStreamer.ts` are intentionally untouched to keep zero conflict with PR #969. Once PR #969 lands, insert `kangerlussuaq` using `KANGERLUSSUAQ_LOCKED_ANCHOR`, move `docs/landscape/stations/provisional/kangerlussuaq.{json,terrain.json}` to `public/stations/`, update `docs/landscape/greenland-station-access.geojson` stop 23, and run the scoped pack bake.
2. **Closed-leg strict comparison unavailable**: `runLeg.mjs sisimiut-kangerlussuaq --base origin/main` cannot run until both stations are wired into `GlobalRailNetwork.ts` and `openStations.ts`.
3. **Sequential GPU/visual checks pending**: WebGPU captures (tri-light `13:00` / `18:36` / `21:18`, moving `INTERIOR` / `WINDOW`, Watson River bank, BGSF Runway clearance, west forecourt-to-`Marius Olsen-ip Aqq.` join, and snow/scree ground cover without lawns or broadleaf trees), plus refining the high-relief central pass viaduct/tunnel portal clearances (`maxViaduct +335.8 m`, `maxTunnel -430.8 m` on 500 m coarse DEM smoothing), remain for the integration/verifier round.
4. **Handoff to `kangerlussuaq -> maniitsoq`**: share `KANGERLUSSUAQ_LOCKED_ANCHOR` (`67.0093174, -50.6859802`, rail `+50.00 m`, pad `+40.00 m`, outbound true `180°`, `America/Nuuk`).
