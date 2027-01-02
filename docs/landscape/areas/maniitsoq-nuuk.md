# Maniitsoq to Nuuk · West Greenland Fjord Viaducts & Tunnels

[Polar Corridor #611](https://github.com/orriduck/chill-window/issues/611), item 207. CPU-only implementation draft, 2027-01-01. Both stations remain closed and provisional. This Draft PR is strictly additive and disjoint from PR #969 (`qikiqtarjuaq-sisimiut`), PR #978 (`sisimiut-kangerlussuaq`), PR #979 (`skjoldungen-tasiilaq`), and PR #980 (`kangerlussuaq-maniitsoq`) so it lands cleanly without touching `GlobalRailNetwork.ts`, `manifest.json`, `StationKitGeometry.ts`, `overrides.json`, `openStations.ts`, `docs/landscape/greenland-station-access.geojson`, existing Nuuk OSM cards (`docs/landscape/stations/osm/nuuk-greenland.json`), or any existing GLB/texture.

## 1. Shared station anchors

Coordinates mark the front of the stopped train on Track 1 (`PolarStation` hall centre sits 94 m behind it). Headings are true degrees in increasing network distance (reciprocal on return). Elevations are approximate MSL datum rail heads; `pad` sits 10.00 m below rail head to match `public/models/world/greenland_station_kit.glb`.

| ID | WGS84 (lat, lon) | Rail (m) | Pad (m) | Forward / return | IANA (std) | Enamel tint | Source |
| --- | --- | ---: | ---: | --- | --- | --- | --- |
| `maniitsoq` | `65.4193080, -52.9012970` | `+85.00` | `+75.00` | `180° / 000°` | `America/Nuuk` (UTC−2) | `#245EAA` cobalt | Locked by PR #980 |
| `nuuk-greenland` | `64.1800000, -51.7200000` | `+24.00` | `+14.00` | `180° / 000°` | `America/Nuuk` (UTC−2) | `#B9382D` fjord red | Existing `main` anchor preserved |

### Elevation datum note (Reverse Refinement #6 — ArcticDEM/MSL reconciled)

AWS Terrain Tiles (Terrarium z11/z12/z14) over West Greenland blend negative offshore bathymetry and ArcticDEM ellipsoidal sea level:

- **Maniitsoq datum warning for PR #980:** PR #980's **`−11.45 m`** harbour baseline (`BGMQ` = `-10.14 m`, harbor S = `-12.31 m`, fjord W = `-10.95 m`) is **open-sea bathymetry**, not ArcticDEM sea level! The `lat 65.2–65.6°N` `z11` ocean band peaks at **`+26.39 m`** (giving downtown `Narsannguaq` `30.39 − 26.39 = +4.0 m MSL` and the anchor `68.38 − 26.39 = +42.0 m` `z14` / `+48.5 m` `z12` / `+56.7 m` `z11` MSL — well below legacy `pad 75.0 / rail 85.0 m`, preserved here until PR #980 refines next).
- **Nuuk datum (aligned with PR #985):** `z11 (729,543)` and `z12 (1459,1087)` ocean peaks both read **`+25.69 m`** (`std 0.44 m`, `1,639 px`; `BGGH` airport `108.45 − 86 = +22.45 m`). Subtracting `+25.69 m` places `(64.18, -51.72)` at `18.0 m` (`z14`) / `21.7 m` (`z12`) / `19.2 m` (`z11`) MSL — matching preserved `main` `railElevM = +24.0 m` MSL (`pad = 14.0 m`).
- **West gneiss knob transect (`64.180845, -51.720785` → `400-rtalik` `64.180787, -51.722358`, `76.5 m`):** Raw `z14` drops `72.0 → 67.1 → 62.6 → 54.9 → 46.5 m` (`46.3 → 20.8 m MSL`, **`25.5 m` drop = `33.3%` ungraded!**). Requires a rock-cut retaining wall / graded ramp meeting `400-rtalik` (`20.8 m` MSL) cleanly during integration/pack bake, alongside reviewing the 2 low-rise industrial footprints (`way/504333172`, `way/2077788132`) under the elevated deck.
- **Provisional `nuuk-greenland.terrain.json`:** Keeps `baseM = 24.0 m` (`center = 0.0 m`) and clamps all **`3,359`** seabed bathymetry cliffs (previously down to `-84.9 m`) cleanly to `-2.0 m` MSL.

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

| Metric | Before (PR #982 initial) | After (Refined `z11` ArcticDEM→MSL) |
| --- | ---: | ---: |
| Rail length / Geodesic | `164,536 m` / `148,715 m` | **`164,536 m`** / `148,715 m` |
| Departure / arrival bearings | `180.00°` / `180.00°` | **`180.00°` / `180.00°`** |
| Rail elevation range (MSL) | `+24.00 .. +284.12 m` | **`+24.00 .. +85.00 m`** (level pads at both ends) |
| Peak grade | `15.50‰` (instant cliff pads) | **`14.90‰`** (`<= 18.0‰` limit) |
| Max grade jump / `500 m` (`|d2|` equiv) | `27.16‰` (`54.3 cm/100m²`) | **`3.46‰` (`6.9 cm/100m²`)** |
| Tunnel–viaduct overlaps | `0` | **`0`** |
| Tunnel portals `< 8 m` cover | `0 / 18` | **`0 / 17`** (start min `+14.2 m`, end min `+14.2 m`) |
| Buried `> 14 m` outside tunnel | `5` (`max 24.5 m`) | **`0`** |
| Airborne `> 18 m` outside viaduct | `2` (`max 84.0 m`) | **`0`** |
| Sea/low shore outside structures | `1` | **`0`** |
| Ground bathymetry pits `< 0 m` | `48` (`min -57.9 m`) | **`0`** (`minSeaClr = 22.37 m`, water `32.3%`) |
| `nuuk-greenland.terrain.json` cliffs `< -2 m` | `3,359` (`min -84.9 m`) | **`0`** (`min -2.0 m` MSL) |
| Segments (`gorgeCarve: false`) | `55` | **`65`** (`17` tun `42.50 km` / `23` via `66.50 km` / `25` rail `55.54 km`) |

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
