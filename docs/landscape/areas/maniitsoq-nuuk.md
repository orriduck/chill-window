# Maniitsoq to Nuuk · West Greenland Fjord Viaducts & Tunnels

[Polar Corridor #611](https://github.com/orriduck/chill-window/issues/611), item 207. CPU-only implementation draft, 2027-01-01. Both stations remain closed and provisional. This Draft PR is strictly additive and disjoint from PR #969 (`qikiqtarjuaq-sisimiut`), PR #978 (`sisimiut-kangerlussuaq`), PR #979 (`skjoldungen-tasiilaq`), and PR #980 (`kangerlussuaq-maniitsoq`) so it lands cleanly without touching `GlobalRailNetwork.ts`, `manifest.json`, `StationKitGeometry.ts`, `overrides.json`, `openStations.ts`, `docs/landscape/greenland-station-access.geojson`, existing Nuuk OSM cards (`docs/landscape/stations/osm/nuuk-greenland.json`), or any existing GLB/texture.

## 1. Shared station anchors

Coordinates mark the front of the stopped train on Track 1 (`PolarStation` hall centre sits 94 m behind it). Headings are true degrees in increasing network distance (reciprocal on return). Elevations are approximate MSL datum rail heads; `pad` sits 10.00 m below rail head to match `public/models/world/greenland_station_kit.glb`.

| ID | WGS84 (lat, lon) | Rail (m) | Pad (m) | Forward / return | IANA (std) | Enamel tint | Source |
| --- | --- | ---: | ---: | --- | --- | --- | --- |
| `maniitsoq` | `65.4193080, -52.9012970` | `+85.00` | `+75.00` | `180° / 000°` | `America/Nuuk` (UTC−2) | `#245EAA` cobalt | Locked by PR #980 |
| `nuuk-greenland` | `64.1800000, -51.7200000` | `+24.00` | `+14.00` | `180° / 000°` | `America/Nuuk` (UTC−2) | `#B9382D` fjord red | Existing `main` anchor preserved |

### Elevation datum note

AWS Terrain Tiles (Terrarium z12) over West Greenland blend coastal bathymetry and ArcticDEM/DSM geoid offsets:

- **Maniitsoq harbour baseline** (per PR #980): **−11.45 m** (z12) / **−11.55 m** (z14).
- **Nuuk published land-reference calibration (z12)**: Mittarfik Nuuk (`BGGH`) Runway 04/22 (published `86 m` MSL) reads mean `96.4 m` (`+10.4 m`); `Ukkusissat` (`772 m`) reads `779.2 m` (`+7.2 m`); `Quassussuaq` (`443 m`) reads `459.5 m` (`+16.5 m`); `Isikkivik` (`688 m`) reads `702.0 m` (`+14.0 m`). Mean land-reference offset = **`+12.0 m`**.
- The corridor profile linearly blends the Terrarium z12 datum offset from **−11.45 m** (Maniitsoq) to **+12.00 m** (Nuuk).
- At the locked `main` `nuuk-greenland` anchor (`64.18, -51.72`), raw Terrarium z12 reads **`42.6 m`** (`baseM = 24.0 m` preserved verbatim to match `GlobalRailNetwork.ts` `elevM: 24`, `padElevationM = 14.0 m`). Immediately east of the anchor lies an industrial flat (`32–38 m` raw z14 / `~20–26 m` MSL), while a narrow N–S Precambrian gneiss knob rises immediately west (`~72–75 m` raw z14) between the station forecourt and `400-rtalik` (`46.9 m` raw z14). That local terrain cut / retaining wall must be checked in integration and WebGPU captures.

## 2. Nuuk footprint & clearance survey

Surveyed against [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright) via Geofabrik Greenland (`2027-01-01T21:22:00Z`) and AWS Terrain Tiles (Terrarium z12/z14). Checked full `PolarStation` deck envelope (`±18 m` transverse, `−210 m` to `+18 m` along Track 1) plus **west** `PolarForecourt` (`−116 m` to `−72 m` along, `−38 m` to `−18 m` left):

| Feature | OSM reference | Result |
| --- | --- | ---: |
| Mittarfik Nuuk Runway 04/22 (`BGGH`) | `way/1123194200` | `1,600.9 m` clear |
| Nearest mapped lake (`Qallussuaq`) | `way/42406405` | `307.0 m` clear |
| Sea coastline | `way/1034048006` | `127.4 m` clear (vertex dist) |
| North approach throat (`−260 m .. −210 m`) | — | `0` building overlaps |
| West `PolarForecourt` (`32 × 17.36 m`) | — | `0` building overlaps |
| Access road to `400-rtalik` (`76.5 m`) | `way/425154246` | `0` building crossings |
| Under-deck footprints at locked `main` anchor | `way/504333172`, `way/2077788132` | `2` low-rise industrial/yes buildings |

Orienting Nuuk true `180°/000°` reduces under-deck building overlaps from `11` (at the old `215.9°` route bearing) and `6` (at `000°`) down to `2` small low-rise footprints (`629 m²` industrial + `82 m²` `building=yes`) while keeping the entire north approach throat clear. Flagged for verifier/integrator decision on whether to retain `(64.18, -51.72)` verbatim or adjust Nuuk's pad during Wave C integration.

## 3. Station kit reuse & town road connection

- **Elevated station**: read-only reuse of `public/models/world/greenland_station_kit.glb` (SHA-256 `03528f00`, unmodified). Instantiate `PolarStation` at `−94 m` along Track 1, twin-pier `PolarSpan` at `24 m` pitch each side, and clone only `CoastalEnamel` to `#B9382D` (Nuuk Fjord Red, the kit default).
- **Forecourt road connection** (no isolated parking lot island): place `PolarForecourt` on the **west** (`−left` when heading `180°` south, `forecourtYawRad: Math.PI`) so its driveway opens directly toward **`400-rtalik` (`way/425154246`, secondary arterial, 60 km/h)**. A **`76.5 m`**, `6 m` wide asphalt access road runs straight west from the forecourt exit (`64.1808454, -51.7207846`) with **zero building crossings** to a T-junction on `400-rtalik`'s mapped centerline at **`64.1807870, -51.7223582`** (`0.014 m` centerline accuracy). `400-rtalik` connects directly into `Sipisaq Kangilleq` (`way/257828736`) and Nuuk's central arterial grid (`Industrivej` / `H.J. Rinksvej` / `Imaneq`).
- **Cross-reference with `docs/landscape/greenland-station-access.geojson` stop 25**: the illustrative proposal anchored at `64.1750, -51.7389` pointed to `Imaneq` (`way/85628068`), **`1,071.0 m` SW** of the existing `main` `nuuk-greenland` anchor (`64.18, -51.72`). Stop 25 is left untouched here so PR diffs stay strictly additive.

## 4. High-Arctic climate & Greenland house colours

- **Climate contract** (`GREENLAND_HIGH_ARCTIC_CLIMATE`): `region: 'north-atlantic'`, `biome: 'high-arctic-tundra-scree'`, `snowLineOffsetM: -300`, `treeDensityScale: 0`, `rockDensityScale: 1.4`, `broadleafTreesAllowed: false`, `lushLawnAllowed: false`. Ground palette uses muted Arctic sedge/lichen (`#6F725D`), dark glacial till (`#524E49`), Precambrian gneiss/granite scree (`#636A73`), and low dwarf-heath (`#626854`).
- **Zero trees and zero lush lawns**: `trees: []` and `green: []` in `docs/landscape/stations/provisional/nuuk-greenland.json` (OSM maps `2` isolated trees and `50` park/cemetery/grass polygons around Nuuk, excluded here per the high-Arctic checklist).
- **Colorful Greenland town houses**: `0` of `2,451` Nuuk Ring A + Ring B OSM footprints carry `building:colour`. Applied deterministic Nordic clapboard hues by stable SHA-256 hash:

| Hue | Hex | Ring A (`≤ 500 m`) | Ring A + B (`≤ 3 km`) |
| --- | --- | ---: | ---: |
| Fjord red | `#B9382D` | 45 | 500 |
| Sisimiut ochre | `#E89D1C` | 57 | 462 |
| Qaqortoq cobalt | `#245EAA` | 51 | 487 |
| Glacier teal | `#287F99` | 61 | 482 |
| Clapboard white | `#EDEAE2` | 42 | 520 |
| **Total** | — | **256** | **2,451** |

## 5. Corridor alignment & profile (`maniitsoq-nuuk-greenland`)

Follows the **Maniitsoq** south departure → **Hamborgerland** archipelago viaducts → **Kangerluarsuk** granite narrows → **Finnefjeld / Tasiusaq** inner skerries → **Fiskefjord (Qeqertarsuatsiaat Kangerluat)** ridge flank → **Niaqunngunaq** granite headland tunnel → **Akia (Nordlandet)** coastal ridge → outer **Godthåbsfjorden (Nuup Kangerlua)** crossing → north approach onto the **Nuuk** peninsula (`180.00°` true). Full sampled profile and 55 continuous segments live in `tools/station-refs/lines/maniitsoq-nuuk-greenland.json`.

| Metric | Value |
| --- | ---: |
| Rail length | `164,536 m` (`164.536 km`, ~2.6% under Issue #611's `~169 km` estimate) |
| Geodesic anchor separation | `148,715 m` (`148.715 km`) |
| Sinuosity | `1.106` |
| Departure / arrival bearings | `180.00°` / `180.00°` |
| Rail elevation range | `+24.00 m` .. `+284.12 m MSL` |
| Peak grade | `15.50 ‰` (`1.550%`, under `18 ‰` limit) |
| Rail / viaduct / tunnel share | `24.0%` (`39,536 m`) / `54.7%` (`90,000 m`) / `21.3%` (`35,000 m`) |
| Segments | `55` continuous (`gorgeCarve: false` on every viaduct) |
| Peak DEM clearance / cover (500 m z12) | `+166.2 m` / `−359.7 m` |

## 6. Scoped artifacts & sizes

Provisional `StationKitData` and `StationKitTerrain` files are staged under `docs/landscape/stations/provisional/` rather than `public/stations/` so `scripts/ci/check-packs.mjs` stays green until `maniitsoq` and `nuuk-greenland` wire into `GlobalRailNetwork.ts`. Existing `docs/landscape/stations/osm/nuuk-greenland.json` and `nuuk-greenland.massing.json.gz` on `main` are untouched.

| File | Raw bytes | Notes |
| --- | ---: | --- |
| `docs/landscape/stations/provisional/nuuk-greenland.json` | `392,605` | `ringA=256`, `ringB=2,195`, `water=149`, `roads=961`, `trees=0`, `green=0` |
| `docs/landscape/stations/provisional/nuuk-greenland.terrain.json` | `39,297` | `121×121` @ `150 m`, AWS Terrarium z12, `baseM=24.0`, `rawBaseM=42.6`, `voidsFixed=0` |
| `docs/landscape/stations/streets/nuuk-greenland.json` | `146,650` | `961` mapped ways + west forecourt `400-rtalik` T-junction (`0.014 m`) |
| `tools/station-refs/lines/maniitsoq-nuuk-greenland.json` | `35,168` | `331` z12 DEM/rail samples @ `500 m` + `55` segments |

## 7. Sources & licences

- **Streets, buildings, water, coastlines, airport**: © OpenStreetMap contributors, ODbL 1.0, via Geofabrik Greenland snapshot `2027-01-01T21:22:00Z`.
- **Elevation**: AWS Open Data Terrain Tiles (Terrarium zoom 10/12/14), `https://registry.opendata.aws/terrain-tiles/`.
- **Airport & peak references**: Mittarfik Nuuk (`BGGH`), 86 m (282 ft) MSL, Runway 04/22; OSM peaks `Ukkusissat` (`772 m`), `Quassussuaq` (`443 m`), `Isikkivik` (`688 m`).
- **Station kit**: read-only reuse of `public/models/world/greenland_station_kit.glb` (PR #954 / #967, SHA-256 `03528f00`).

## 8. CPU blockers & verifier handoff

1. **Blocked on PR #969 / #978 / #980 integration**: `GlobalRailNetwork.ts`, `manifest.json`, `overrides.json`, `legLines.ts`, `mapNames.ts`, `stationKits.ts`, `StationKitGeometry.ts`, `openStations.ts`, and `docs/landscape/greenland-station-access.geojson` are intentionally untouched. Once upstream Greenland PRs land, wire `maniitsoq-nuuk-greenland` between `MANIITSOQ_LOCKED_ANCHOR` and `NUUK_LOCKED_ANCHOR`, promote `docs/landscape/stations/provisional/nuuk-greenland.{json,terrain.json}` into `public/stations/`, reconcile stop 25 (`Imaneq` vs `400-rtalik`), wire the Nuuk coastline sea mask, and run the scoped pack bake.
2. **Closed-leg strict comparison unavailable**: `runLeg.mjs maniitsoq-nuuk-greenland --base origin/main` cannot run until both stations are wired into `GlobalRailNetwork.ts` and `openStations.ts`.
3. **Under-deck footprints & west granite knob**: review the 2 low-rise industrial/yes footprints (`way/504333172`, `way/2077788132`) underneath the elevated deck at `(64.18, -51.72)` and the raw z14 relief (`~72 m` knob to `~47 m` at `400-rtalik` vs `14 m` pad) during integration.
4. **Sequential GPU/visual checks pending**: WebGPU tri-light captures (`13:00` / `18:36` / `21:18`), moving `INTERIOR` / `WINDOW`, West Greenland fjord viaducts & granite tunnel portals, colourful Nordic clapboard Nuuk town houses, west forecourt-to-`400-rtalik` T-junction, and high-Arctic snow/scree ground cover without lawns or broadleaf trees remain for the verifier round.
