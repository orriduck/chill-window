# Prins Christian Sund to Skjoldungen · SE Greenland Calving-Glacier Corridor

Part of [Polar Corridor #611](https://github.com/orriduck/chill-window/issues/611) (Item 207 — SE Greenland calving-glacier coast, fjord viaducts, and granite headland tunnels). Both stations remain **closed and provisional** in this CPU-only `[impl-only]` Draft PR. All files are purely additive to keep zero overlap with PR #969 (`qikiqtarjuaq-sisimiut`), PR #978 (`sisimiut-kangerlussuaq`), PR #979 (`skjoldungen-tasiilaq`), and Wave A PRs.

## 1. Sources

- **Coastline, fjords, glaciers, streets, buildings, landmarks:** [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright) via Geofabrik Greenland (`greenland-latest.osm.pbf`, snapshot `2027-01-01T21:22:00Z`).
- **Elevation / DEM (estimated, no rail-top survey):** [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen Terrarium PNG; zoom 14/12 for the Prins Christian Sund station anchor and terrain grid, zoom 9 for the 396.857 km SE Greenland coastal corridor).
- **Climate normals:** Danish Meteorological Institute (DMI) Climatological Standard Normals 1991–2020 (DMI Report 21-12) for **Ikerasassuaq / Prins Christian Sund (WMO 04390)**.
- **Elevated station kit (read-only):** `public/models/world/greenland_station_kit.glb` (PR #954 / #967, SHA-256 prefix `03528f00`; untouched).

## 2. Locked shared anchors

Coordinates mark the front of the stopped train on Track 1 (`PolarStation` hall center sits `94 m` behind it). Elevations are datum-adjusted MSL rail heads; `pad` sits `10.0 m` below rail head to match `public/models/world/greenland_station_kit.glb`.

| Endpoint | Locked WGS84 (lat, lon) | Hall center | Pad (m) | Rail (m) | Forward / return | IANA (std) | Enamel tint | Status |
| --- | --- | --- | ---: | ---: | --- | --- | --- | --- |
| `prins-christian-sund` | **`60.0570577, -43.1634052`** | `60.0576000, -43.1647000` | **`107.7`** | **`117.7`** | **`130.0° / 310.0°`** | `America/Nuuk` (UTC−2) | `#E89D1C` beacon ochre | **Locked here** (share with `qaqortoq -> prins-christian-sund`) |
| `skjoldungen-halt` | **`63.2200000, -41.4000000`** | — | **`60.1`** | **`70.1`** | **`45.0° / 225.0°`** | `America/Nuuk` (UTC−2) | `#B9382D` fjord red | **Shared** from Greenland Draft PR #979 |

### Elevation datum note (Prins Christian Sund)

- Raw AWS Terrarium z14 reads `111.56 m` at the train front, `111.46 m` at the hall center, `114.54 m` at the forecourt exit, and `113.21 m` at the `way/1302562015` track join.
- Offshore fjord water baseline (`>100 m` north of headland inside polygonized OSM sea, `n = 358` samples) has median **`+3.82 m`**.
- Subtracting `+3.82 m` places the dry-land granite terrace pad at **`107.7 m` MSL** (`[103.3..111.9 m]` across the full `240 × 32 m` footprint; total flatness span **`8.55 m`**) and rail head at **`117.7 m` MSL**.
- **Reconciliation vs Issue #611 (`~42 m`):** DMI station history for WMO 04390 records historical elevations of `75–88 m` MSL and a later site move up to `140 m` MSL on the granite headland above Ikerasassuaq. The locked terrace (`107.7 m` pad / `117.7 m` rail) sits cleanly on the real flat upper bench between those heights.

## 3. Prins Christian Sund dry-land & obstacle clearances

Verified against polygonized OSM `natural=coastline` water polygons (`tools/station-refs/lib/coastline.mjs`, 5 sea polygons / 19 island holes around `60.056, -43.166`) across the full `PolarStation` (`240 × 32 m`) and right-side `PolarForecourt` (`32 × 17.36 m`) footprint:

| Check / Feature | OSM reference | Result / clearance |
| --- | --- | ---: |
| Polygonized sea / fjord water | `w702164175` (et al.) | **0% wet** (`64.8 m` min setback) |
| Nearest weather-station building | `way/1387548721` (`a2775097442`) | `112.5 m` |
| Nearest boardwalk footway | `way/1302562011` | `148.9 m` |
| Radio mast | `node/12653682688` | `192.5 m` |
| Nearest satellite dish | `node/12660384813` | `231.7 m` |
| Fuel storage tank | `way/1302682027` (`a2605364054`) | `250.2 m` |
| Prins Christians Sund Lighthouse | `node/9214166908` | `293.6 m` |
| Ikerasassuaq Heliport | `way/1302562009` (`a2605124018`) | `375.9 m` |
| Access road min building clearance | all 16 buildings | `35.0 m` (`0%` wet) |

## 4. Station kit reuse, road connection & colorful Greenland houses

- **Read-only GLB reuse:** `src/world/greenland/prinsChristianSundSkjoldungen.ts` binds `public/models/world/greenland_station_kit.glb` (`PolarStation`, `PolarSpan`, `PolarForecourt`) unmodified (`SHA-256` prefix `03528f00`). Clone only `CoastalEnamel` to `#E89D1C` (beacon ochre, matching the iconic coastal weather-station houses).
- **Road connection (no isolated parking lot island):** Unrotated right-side `PolarForecourt` (`+X`) faces southwest directly toward Prins Christian Sund Vejrstation. A **`142.1 m`**, `6.0 m`-wide gravel access road (`virtual/prins-christian-sund-station-access`) runs from the forecourt exit **`(60.0572013, -43.1647524)`** (raw z14 `114.54 m`) at **`0.94%` grade** directly into the mapped east endpoint of local service track **[`way/1302562015`](https://www.openstreetmap.org/way/1302562015)** at **`(60.0561667, -43.1662468)`** (raw z14 `113.21 m`) — the exact same OSM vertex already recorded in `docs/landscape/greenland-station-access.geojson`.
  - Note: `docs/landscape/greenland-station-access.geojson` is left untouched so existing `greenlandStation.test.ts` assertions remain green and zero shared files conflict with PR #978 / #979.
- **Colorful Greenland houses:** All `16` mapped OSM buildings (`0` carry `building:colour` in OSM) in `docs/landscape/stations/osm/prins-christian-sund.json` and `.massing.json.gz` receive deterministic Nordic clapboard hues: fjord red `#B9382D`, ochre `#E89D1C`, cobalt `#245EAA`, fjord blue/teal `#287F99`, moss `#50816B`, and weathered white `#F2EFE9`.

## 5. Real high-Arctic climate

`GREENLAND_ARCTIC_CLIMATE` (`greenland-arctic` profile, `region: 'north-atlantic'`):

- **Zero broadleaf trees & zero lush lawns:** `treeDensity: 0`, `woodlandAffinity: 0`, `riverForestAffinity: 0`, `broadleafTreesAllowed: false`, `lushLawnAllowed: false`, `green: []`, `trees: []`.
- **DMI 1991–2020 normals (WMO 04390):** annual mean `1.3°C`, Jan mean `−3.8°C`, Jul mean `7.1°C`, annual precipitation `~2,250 mm` (one of the wettest stations in the Arctic — heavy winter snow, low summer cloud, exposed granite scree).
- **Rendering parameters:** `snowTendency: 0.84`, `frozenWater: 0.68`, `auroraFactor: 0.92`, `rockDensityScale: 1.45`, muted lichen/till/granite ground palette (`#6B6E59`, `#4E4A45`, `#5E6670`, `#5C624F`).

## 6. SE Greenland corridor line & engineering breakdown

Generated from real Geofabrik SE Greenland coastline/glacier extracts (`1,184` coastline ways, `446` glaciers, only `2` mapped hamlets across the entire corridor: `Prins Christian Sund Vejrstation` and `Saqqisikuik`) and AWS Terrarium z9 DEM (`tools/station-refs/lines/prins-christian-sund-skjoldungen.json`):

| Metric | Value |
| --- | ---: |
| Geodesic distance | `363.79 km` (`14.1°` initial bearing) |
| Corridor length (`legM`) | **`396.857 km`** (`396,857 m`; Issue #611 est. `~422 km`) |
| Sinuosity | `1.091` |
| Rail elevation range | `28.0 .. 260.0 m` MSL |
| Peak grade | `17.50‰` (`<= 18.0‰` limit) |
| Fjord water share | `19.0%` |
| Mapped glaciers within `15 km` | **`235 / 446`** |
| Total contiguous segments (`gorgeCarve: false`) | `89` |
| Viaducts (fjord crossings & glacial valleys) | `27` spans · `205.00 km` (`51.66%`) |
| Granite headland tunnels | `18` bores · `129.00 km` (`32.51%`) |
| Open coastal rail terraces | `44` stretches · `62.86 km` (`15.84%`) |

Named fjord & headland landmarks along the inner coastal alignment: Prins Christians Sund lighthouse headland → Lindenow Fjord → Danell Fjord → Anorituup Kangerlua → Timmiarmiut fjord → Umiivik / Bernstorff south fjord → Saqqisikuik south coastal terrace (`skjoldungen-halt`).

## 7. Provisional artifacts & file list

- `src/world/greenland/prinsChristianSundSkjoldungen.ts` — typed shared anchors, clearances, kit binding, access road, Nordic clapboard palette, high-Arctic climate contract, and corridor metadata.
- `docs/landscape/stations/osm/prins-christian-sund.json` & `.massing.json.gz` — real OSM (`2027-01-01T21:22:00Z`) extract (`16` clapboard buildings, `2` tracks, `7` boardwalks, `3` water polygons incl. `2` sea polygons, `7` landmarks, `0` trees, `0` lawns).
- `docs/landscape/stations/streets/prins-christian-sund.json` — real local tracks + `virtual/prins-christian-sund-station-access` joined to `way/1302562015`.
- `docs/landscape/stations/provisional/prins-christian-sund.json` & `.terrain.json` — provisional `StationKitData` and void-free `121 × 121` (`cellM = 150 m`) `Int16` base64 `StationKitTerrain`.
- `tools/station-refs/lines/prins-christian-sund-skjoldungen.json` — 500 m-sampled DEM coastal profile and `89` contiguous engineering segments.
- Tests: `src/__tests__/track/prinsChristianSundSkjoldungen.test.ts`, `src/__tests__/roads/prinsChristianSundAccess.test.ts`, `src/__tests__/stations/prinsChristianSundKit.test.ts`.

## 8. CPU blockers & verifier handoff

- **Blocked on integration PRs:** Wiring `prins-christian-sund` and `skjoldungen-halt` into `src/world/GlobalRailNetwork.ts`, `src/world/stations/townLooks.ts` (`greenland_clapboard`), `src/generated/lines/`, `src/generated/legLines.ts`, `src/generated/mapNames.ts`, and `docs/landscape/stations/manifest.json` awaits PR #969 (`qikiqtarjuaq-sisimiut`) and PR #979 (`skjoldungen-tasiilaq`) so station indices, `SCENERY_LOOP_M`, and downstream platform-side parity update once.
- **Pending verifier round (requires GPU / merged network):**
  1. Promote provisional kit/terrain JSONs into `public/stations/` and run scoped pack bake.
  2. Mount `greenland_station_kit.glb` with `#E89D1C` `CoastalEnamel` tint and `virtual/prins-christian-sund-station-access` gravel connector in runtime.
  3. Add station portrait (`src/ui/art/stations/prins-christian-sund.webp`) with verified Wikimedia Commons attribution.
  4. Refine Terrarium z9 fjord bridge/tunnel portals against higher-resolution DEM along Lindenow, Danell, Timmiarmiut, and Bernstorff fjords.
  5. Run `node tools/station-refs/runLeg.mjs prins-christian-sund-skjoldungen --base origin/main` once both endpoints are open, followed by the 4-quadrant WebGPU visual gate and `npm run verify:release`.
