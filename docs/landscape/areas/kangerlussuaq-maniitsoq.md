# Kangerlussuaq to Maniitsoq · West Greenland Granite Fjords & Tunnels

[Polar Corridor #611](https://github.com/orriduck/chill-window/issues/611), item 207. CPU-only implementation draft, 2027-01-01. Both stations remain closed and provisional. This Draft PR is intentionally disjoint from PR #969 (`qikiqtarjuaq-sisimiut`), PR #978 (`sisimiut-kangerlussuaq`), and PR #979 (`skjoldungen-tasiilaq`) so it lands cleanly without touching `GlobalRailNetwork.ts`, `manifest.json`, `StationKitGeometry.ts`, `overrides.json`, `openStations.ts`, or any existing GLB/texture.

## 1. Shared station anchors

Coordinates mark the front of the stopped train on Track 1 (`PolarStation` hall centre sits 94 m behind it). Headings are true degrees in increasing network distance (reciprocal on return). Elevations are approximate MSL datum rail heads; `pad` sits 10.00 m below rail head to match `public/models/world/greenland_station_kit.glb`.

| ID | WGS84 (lat, lon) | Rail (m) | Pad (m) | Forward / return | IANA (std) | Enamel tint | Source |
| --- | --- | ---: | ---: | --- | --- | --- | --- |
| `kangerlussuaq` | `67.0093174, -50.6859802` | `+50.00` | `+40.00` | `180° / 000°` | `America/Nuuk` (UTC−2) | `#287F99` glacier blue | Locked by PR #978 |
| `maniitsoq` | `65.4193080, -52.9012970` | `+85.00` | `+75.00` | `180° / 000°` | `America/Nuuk` (UTC−2) | `#245EAA` cobalt | Locked here (share with `maniitsoq -> nuuk-greenland`) |

### Elevation datum note & Reverse Refinement #7 reconciliation

AWS Terrain Tiles (Terrarium) over West Greenland blend ellipsoidal/ArcticDEM heights inland with open-sea bathymetry offshore. Following PR #982 (`maniitsoq -> nuuk-greenland`):

- **Maniitsoq ocean datum (PR #982 verified)**: the legacy **−11.45 m** `z12` / **−11.55 m** `z14` harbour value (`BGMQ = −10.14 m`, harbor `S = −12.31 m`) reflects **open-sea bathymetry**, NOT ArcticDEM sea level. The `lat 65.2–65.6°N` `z11` ocean band peaks at **+26.39 m**, giving `Narsannguaq` `+4.0 m MSL` and placing the raw Maniitsoq shelf (`68.38 m z14`) at an estimated **+42.0 m z14 / +48.5 m z12 / +56.7 m z11 MSL** pad. The legacy `75.0 / 85.0 m` anchor lock is preserved in `MANIITSOQ_LOCKED_ANCHOR` until integration revises PR #980 and PR #982 together.
- **Kangerlussuaq datum (for PR #978 next)**: **`BGSF` runway midpoint** (official **50.0 m MSL**) reads `z14 = 78.01 m` / `z12 = 78.32 m` / `z11 = 78.36 m`, implying an ArcticDEM-to-MSL geoid offset of **+28.01 m (z14)** / **+28.32 m (z12)**. That matches the PR #978 fjord baseline `(66.960, -50.930)` (`z14 = 27.88 m`, **0.13 m match**; `z12 = 28.83 m`, **0.51 m match**; `z11 = 29.64 m` vs PR #978 `+28.84 m`). Anchor `(67.0093, -50.6860)` reads raw `z14 = 65.76 / z12 = 64.02 / z11 = 60.83 m`. Fjord tile peaks: `11-734-505` = `+32.38 m`, `12-1468-1011` = `+31.43 m`, `14-5874-4044` = `+34.49 m`.
- **Maniitsoq terrain grid (`maniitsoq.terrain.json`)**: clamped all **6,078** seabed bathymetry cliffs (`< −2.0 m MSL`, previous min `−188.7 m`) to `−2.0 m MSL` (`baseM = 85.0 m`, `center = 0.0 m`, `max = 555.3 m`).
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

Follows the **Søndre Strømfjord** south flank → low saddle north of **Sukkertoppen Iskappe** → west valley flanking **Vimmelskattet** → **Kangaamiut** granite ridge east of **Kangaamiut Sermiat** → **Timerliit / Utoqqaat** outer fjord shelf → **Evighedsfjord / archipelago** crossing → north approach onto **Maniitsoq** island. Full sampled profile and 47 continuous segments live in `tools/station-refs/lines/kangerlussuaq-maniitsoq.json`, refined against 40 cached AWS Terrarium `z11` tiles with the ArcticDEM-to-MSL curve (`+28.84 m` Kangerlussuaq → `+26.39 m` Maniitsoq) and 30-pass vertical curvature smoothing.

| Metric | Before (`d8dc7375`) | After (Reverse Refinement #7) |
| --- | ---: | ---: |
| Rail length / geodesic / sinuosity | `228,819 m` / `202,775 m` / `1.128` | `228,819 m` / `202,775 m` / `1.128` |
| Departure / arrival bearings | `180.00°` / `180.00°` | `180.00°` / `180.00°` |
| Rail elevation range (MSL) | `+40.00` .. `+520.00 m` | `+28.00` .. `+120.00 m` (level `0.00‰` station pads) |
| Ground range (MSL) / bathymetry pits `< 0 m` | `−51.5` .. `+799.5 m` (`59` pits) | `0.0` .. `+1,113.3 m` (`0` pits) |
| Peak grade | `16.00 ‰` | **`11.88 ‰`** (`−11.42` .. `+11.88 ‰`) |
| Max grade jump `\|dg\|` (`‰ / 500 m`) | **`32.00 ‰`** (`28 > 5‰`, `14 > 10‰`) | **`2.38 ‰`** (equiv `4.8 cm/100 m²`, **`0 > 5‰`**) |
| Segments (`rail` / `viaduct` / `tunnel`) | `49` (`24` / `13` / `12`) | `47` (`16` / `17` / `14`, all `gorgeCarve: false`) |
| Rail / viaduct / tunnel length & share | `12.4%` / `50.0%` / `37.6%` | `12.82 km (5.6%)` / `74.00 km (32.3%)` / `142.00 km (62.1%)` |
| Tunnel–viaduct overlaps | `0` | **`0`** |
| Shallow tunnel portals (`< 8 m` cover) | `0 / 12` | **`0 / 14`** (start `10.0/36.9`, end `15.1/46.8 m` min/med) |
| Buried `> 14 m` outside tunnel | **`9`** (max `30.2 m`) | **`0`** |
| Airborne `> 18 m` outside viaduct | **`9`** (max `76.3 m`) | **`0`** |
| Sea/shore `<= 2 m` on open rail | `0` | **`0`** (`minSeaClr = 28.04 m`, water share `9.2%`) |
| Max viaduct clearance / max tunnel cover | `+253.9 m` / `−498.7 m` | `+96.0 m` / `−993.3 m` |
| `maniitsoq.terrain.json` seabed cliffs `< −2 m` | **`6,078`** (min `−188.7 m`) | **`0`** (clamped to `−2.0 m MSL`) |

Note on the three station-approach segment fixes: `s = 500 m` (Watson River floodplain, `+29.6 m` above ground) reclassified to `viaduct`, `s = 227,500 m` (coastal valley, `+54.3 m`) reclassified to `viaduct`, and `s = 228,000–228,500 m` (132 m granite knob north of Maniitsoq, `−47.1 m` cover) reclassified to `tunnel` — ending `109 m` north of the `PolarStation` footprint (`228,609–228,819 m`).

## 6. Scoped artifacts & sizes

Because `scripts/ci/check-packs.mjs` requires every JSON in `public/stations/` to have a baked pack and `tools/station-packs/bakeGlb.mjs` requires the station to exist in `GlobalRailNetwork.ts` (owned by PR #969), the schema-exact `StationKitData` and `StationKitTerrain` files are staged under `docs/landscape/stations/provisional/` rather than `public/stations/` so CI on `main` stays green.

| File | Raw bytes | Notes |
| --- | ---: | --- |
| `docs/landscape/stations/provisional/maniitsoq.json` | `163,367` | `ringA=76`, `ringB=641`, `water=114`, `roads=124`, `trees=0`, `green=0` |
| `docs/landscape/stations/provisional/maniitsoq.terrain.json` | `39,396` | `121×121` @ `150 m`, AWS Terrarium z12, `baseM=85.0`, seabed `< −2.0 m` clamped (`6,078 → 0`), `voidsFixed=0` |
| `docs/landscape/stations/osm/maniitsoq.json` | `198,952` | Full 2 km OSM survey card + clearances + colour distribution |
| `docs/landscape/stations/osm/maniitsoq.massing.json.gz` | `6,383` | 641 Ring B massing footprints (gzipped) |
| `docs/landscape/stations/streets/maniitsoq.json` | `36,599` | 206 mapped streets + east forecourt `Savinnut` T-junction |
| `tools/station-refs/lines/kangerlussuaq-maniitsoq.json` | `46,695` | 458 DEM/rail samples @ 500 m + 47 segments |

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
