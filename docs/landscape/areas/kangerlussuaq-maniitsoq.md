# Kangerlussuaq to Maniitsoq · West Greenland Granite Fjords & Tunnels

[Polar Corridor #611](https://github.com/orriduck/chill-window/issues/611), item 207. CPU-only implementation draft, 2027-01-01. Both stations remain closed and provisional. This Draft PR is intentionally disjoint from PR #969 (`qikiqtarjuaq-sisimiut`), PR #978 (`sisimiut-kangerlussuaq`), and PR #979 (`skjoldungen-tasiilaq`) so it lands cleanly without touching `GlobalRailNetwork.ts`, `manifest.json`, `StationKitGeometry.ts`, `overrides.json`, `openStations.ts`, or any existing GLB/texture.

## 1. Shared station anchors

Coordinates mark the front of the stopped train on Track 1 (`PolarStation` hall centre sits 94 m behind it). Headings are true degrees in increasing network distance (reciprocal on return). Elevations are approximate MSL datum rail heads; `pad` sits 10.00 m below rail head to match `public/models/world/greenland_station_kit.glb`.

| ID | WGS84 (lat, lon) | Rail (m) | Pad (m) | Forward / return | IANA (std) | Enamel tint | Source |
| --- | --- | ---: | ---: | --- | --- | --- | --- |
| `kangerlussuaq` | `67.0093174, -50.6859802` | `+50.00` | `+40.00` | `180° / 000°` | `America/Nuuk` (UTC−2) | `#287F99` glacier blue | Locked by PR #978 |
| `maniitsoq` | `65.4193080, -52.9012970` | `+85.00` | `+75.00` | `180° / 000°` | `America/Nuuk` (UTC−2) | `#245EAA` cobalt | Locked here (share with `maniitsoq -> nuuk-greenland`) |

### Elevation datum note

AWS Terrain Tiles (Terrarium) over West Greenland blend inland/ellipsoidal heights with coastal bathymetry:

- **Kangerlussuaq fjord baseline** (`66.960, -50.930`, per PR #978): **+28.84 m** (z12) / **+27.88 m** (z14).
- **Maniitsoq harbour baseline** (`HarbourPier` `65.4125, -52.8946`, `FerryTerm` `65.4121, -52.8948`, `SeaRightEast` `65.4167, -52.8800`): **−11.45 m** (z12) / **−11.55 m** (z14). Note that Mittarfik Maniitsoq (`BGMQ`) published elevation is 28 m (91 ft) MSL, while its narrow coastal spit reads `−8.8` to `−11.9 m` in Terrarium due to coastal DEM smoothing.
- Subtracting the local harbour baseline puts the surveyed Maniitsoq north-ridge shelf at: front `~79.9 m` (z14) / `~86.3 m` (z12), hall `~84.9 m` (z14) / `~93.1 m` (z12), anchor z12 `baseM = 85.0 m`, east forecourt exit `~75.4 m` (z14), and `Savinnut` street join `~74.8 m` MSL (raw z14 `63.28 m`).
- Issue #611 lists `~28 m` for Maniitsoq (reflecting the airport spit). No `228 m × 40 m` dry-land, building-free, water-free, road-free shelf exists near sea level on Maniitsoq island without clearing dense town houses; the `Savinnut` ridge shelf is the lowest/closest clean town-edge anchor with a near-level street join.

## 2. Maniitsoq dry-land & clearance survey

Surveyed against [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright) via Geofabrik Greenland (`2027-01-01T21:22:00Z`) and AWS Terrain Tiles (Terrarium z12/z14). Tested full platform footprint (`±18 m` transverse, `−210 m` to `+18 m` along Track 1) plus east-side `PolarForecourt` (`−116 m` to `−72 m` along, `+18 m` to `+38 m` left):

| Feature | OSM reference | Clearance (m) |
| --- | --- | ---: |
| Mittarfik Maniitsoq Runway 16/34 (`BGMQ`) | `way/181322235` | `1,734.6` |
| Maniitsoq Helipad (east peninsula) | `node/1997055968` | `517.9` |
| Sea coastline (Maniitsoq island) | `relation/10786927` | `428.7` |
| Nearest mapped lake | `way/193196911` | `78.8` |
| Nearest mapped town building | `way/512875277` | `63.9` |
| Nearest mapped road from platform | `way/193198613` (`Savinnut`) | `22.9` |

## 3. Station kit reuse & town road connection

- **Elevated station**: read-only reuse of `public/models/world/greenland_station_kit.glb` (SHA-256 `03528f00`, unmodified). Instantiate `PolarStation` at `−94 m` along Track 1, twin-pier `PolarSpan` at 24 m pitch each side, and clone only `CoastalEnamel` to `#245EAA` (Maniitsoq Cobalt).
- **Forecourt road connection** (no isolated parking lot island): place `PolarForecourt` on the **east** (`+left` when heading `180°` south, `forecourtYawRad: 0`) so its 6 m driveway opens straight toward town. A **20.1 m**, 6 m wide gravel access road descends gently from the apron (`+75.06 m`) at **1.29% grade** to a T-junction on the mapped centerline of **`Savinnut` (`way/193198613`)** at `65.4201534, -52.9000852` (`+74.80 m` MSL). `Savinnut` joins **`Niels Lynge-p Aqqutaa` (`way/181324107`, secondary arterial)** directly at `65.4180837, -52.8981151`.
- **Comparison with `docs/landscape/greenland-station-access.geojson` stop 24**: the illustrative proposal anchored at `65.4167, -52.9000` pointed to `Narsannguaq` (`way/512613728`, a short service lane enclosed inside the dense central housing block). No building-free `228 m × 40 m` station footprint fits within 300 m of `Narsannguaq`; shifting ~290 m north to the dry ridge west of `Savinnut` preserves real street connectivity with zero demolished buildings. Update stop 24 in `greenland-station-access.geojson` during integration:

```json
{
  "type": "Feature",
  "properties": {
    "name": "Maniitsoq Forecourt → Savinnut (in game)",
    "kind": "station_access_road",
    "station": "maniitsoq",
    "stationNumber": 24,
    "status": "provisional",
    "alignment": "in-game",
    "corridorAnchor": [-52.901297, 65.419308],
    "connection": "Savinnut",
    "targetKind": "town_street",
    "osmWay": "https://www.openstreetmap.org/way/193198613"
  },
  "geometry": {
    "type": "LineString",
    "coordinates": [
      [-52.9005187, 65.4201534],
      [-52.9003739, 65.4201534],
      [-52.9002291, 65.4201534],
      [-52.9000852, 65.4201534]
    ]
  }
}
```

## 4. High-Arctic climate & town house palette

- **Climate (`GREENLAND_HIGH_ARCTIC_CLIMATE`)**: `north-atlantic` / `high-arctic-tundra-scree`, `snowLineOffsetM: -300`, `treeDensityScale: 0`, `rockDensityScale: 1.4`, `broadleafTreesAllowed: false`, `lushLawnAllowed: false`. Ground palette uses muted dry sedge (`#6F725D`), permafrost gravel (`#524E49`), West Greenland granite scree (`#636A73`), and low dwarf heath (`#626854`). Zero trees (`trees: []`), zero lush lawns (`green: []`), and 0 vegetation features exist in the Maniitsoq OSM extract.
- **Colorful Greenland town houses**: only 1 of 725 Maniitsoq OSM building footprints carries `building:colour` (`white`). Applied deterministic Nordic clapboard hues by stable SHA-256 hash across the 717 Ring A + Ring B buildings within 10.5 km:

| Hue | Hex | Count |
| --- | --- | ---: |
| Fjord red | `#B9382D` | 139 |
| Sisimiut ochre | `#E89D1C` | 163 |
| Qaqortoq cobalt | `#245EAA` | 131 |
| Glacier teal | `#287F99` | 137 |
| Clapboard white | `#EDEAE2` | 147 |

## 5. Corridor alignment & profile (`kangerlussuaq-maniitsoq`)

Follows the **Søndre Strømfjord** south flank → low saddle north of **Sukkertoppen Iskappe** → west valley flanking **Vimmelskattet** → **Kangaamiut** granite ridge east of **Kangaamiut Sermiat** → **Timerliit / Utoqqaat** outer fjord shelf → **Evighedsfjord / archipelago** crossing → north approach onto **Maniitsoq** island. Full sampled profile and 49 continuous segments live in `tools/station-refs/lines/kangerlussuaq-maniitsoq.json`.

| Metric | Value |
| --- | ---: |
| Rail length | `228,819 m` (`228.819 km`, ~1.8% under Issue #611's `233 km` estimate) |
| Geodesic anchor separation | `202,775 m` (`202.775 km`) |
| Sinuosity | `1.128` |
| Departure / arrival bearings | `180.00°` / `180.00°` |
| Rail elevation range | `+40.00 m` .. `+520.00 m MSL` (under `580 m` target) |
| Peak grade | `16.00 ‰` (`1.600%`, under `18 ‰` limit) |
| Rail / viaduct / tunnel share | `12.4%` / `50.0%` / `37.6%` (49 segments, `gorgeCarve: false`) |
| Peak DEM clearance / cover (500 m coarse z10) | `+253.9 m` / `−498.7 m` |

## 6. Scoped artifacts & sizes

Because `scripts/ci/check-packs.mjs` requires every JSON in `public/stations/` to have a baked pack and `tools/station-packs/bakeGlb.mjs` requires the station to exist in `GlobalRailNetwork.ts` (owned by PR #969), the schema-exact `StationKitData` and `StationKitTerrain` files are staged under `docs/landscape/stations/provisional/` rather than `public/stations/` so CI on `main` stays green.

| File | Raw bytes | Notes |
| --- | ---: | --- |
| `docs/landscape/stations/provisional/maniitsoq.json` | `163,367` | `ringA=76`, `ringB=641`, `water=114`, `roads=124`, `trees=0`, `green=0` |
| `docs/landscape/stations/provisional/maniitsoq.terrain.json` | `39,298` | `121×121` @ `150 m`, AWS Terrarium z12, `baseM=85.0`, `voidsFixed=0` |
| `docs/landscape/stations/osm/maniitsoq.json` | `198,952` | Full 2 km OSM survey card + clearances + colour distribution |
| `docs/landscape/stations/osm/maniitsoq.massing.json.gz` | `6,383` | 641 Ring B massing footprints (gzipped) |
| `docs/landscape/stations/streets/maniitsoq.json` | `36,599` | 206 mapped streets + east forecourt `Savinnut` T-junction |
| `tools/station-refs/lines/kangerlussuaq-maniitsoq.json` | `46,613` | 459 DEM/rail samples @ 500 m + 49 segments |

## 7. Sources & licences

- **Streets, buildings, water, coastlines, helipad, airport**: © OpenStreetMap contributors, ODbL 1.0, via Geofabrik Greenland snapshot `2027-01-01T21:22:00Z`.
- **Elevation**: AWS Open Data Terrain Tiles (Terrarium zoom 10/12/14), `https://registry.opendata.aws/terrain-tiles/`.
- **Airport elevation reference**: Mittarfik Maniitsoq (`BGMQ`), 28 m (91 ft) MSL, Runway 16/34 (`799 × 30 m`).
- **Station kit**: read-only reuse of `public/models/world/greenland_station_kit.glb` (PR #954 / #967).

## 8. CPU blockers & verifier handoff

1. **Blocked on PR #969 / PR #978 integration**: `GlobalRailNetwork.ts`, `manifest.json`, `overrides.json`, `legLines.ts`, `mapNames.ts`, `stationKits.ts`, `StationKitGeometry.ts`, `openStations.ts`, and `docs/landscape/greenland-station-access.geojson` are intentionally untouched. Once PR #969 and PR #978 land, insert `maniitsoq` using `MANIITSOQ_LOCKED_ANCHOR`, move `docs/landscape/stations/provisional/maniitsoq.{json,terrain.json}` to `public/stations/`, update stop 24 in `greenland-station-access.geojson`, wire the island coastline sea mask (`relation/10786927`), and run the scoped pack bake.
2. **Closed-leg strict comparison unavailable**: `runLeg.mjs kangerlussuaq-maniitsoq --base origin/main` cannot run until both stations are wired into `GlobalRailNetwork.ts` and `openStations.ts`.
3. **Sequential GPU/visual checks pending**: WebGPU tri-light captures (`13:00` / `18:36` / `21:18`), moving `INTERIOR` / `WINDOW`, granite fjord viaducts & tunnel portals (refine peak `+253.9 m` / `−498.7 m` clearances on higher-resolution z12/z14 DEM during integration), colourful Nordic clapboard town houses, east forecourt-to-`Savinnut` T-junction, and high-Arctic snow/scree ground cover without lawns or broadleaf trees remain for the verifier round.
4. **Handoff to `maniitsoq -> nuuk-greenland`**: share `MANIITSOQ_LOCKED_ANCHOR` (`65.4193080, -52.9012970`, rail `+85.00 m`, pad `+75.00 m`, outbound true `180°`, `America/Nuuk`).
