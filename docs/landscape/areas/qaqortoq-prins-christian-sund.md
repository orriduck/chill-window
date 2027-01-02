# Qaqortoq to Prins Christian Sund · South Greenland Fjord Cliff Corridor

Part of [Polar Corridor #611](https://github.com/orriduck/chill-window/issues/611) (Item 207 — South Greenland fjord cliff tunnels, glacial viaducts, and granite headland terraces). Both stations remain **closed and provisional** in this CPU-only `[impl-only]` Draft PR. All 11 files are purely additive to keep zero overlap with PR #969 (`qikiqtarjuaq-sisimiut`), PR #978 (`sisimiut-kangerlussuaq`), PR #979 (`skjoldungen-tasiilaq`), PR #980 (`kangerlussuaq-maniitsoq`), PR #981 (`prins-christian-sund-skjoldungen`), and Wave A PRs.

## 1. Sources

- **Coastline, fjords, glaciers, streets, buildings, landmarks:** [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright) via Geofabrik Greenland (`greenland-latest.osm.pbf`, snapshot `2027-01-01T21:22:00Z`).
- **Elevation / DEM (estimated, no rail-top survey):** [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen Terrarium PNG; zoom 14/12 for the Qaqortoq station anchor and terrain grid, zoom 11 for the 193.317 km South Greenland coastal corridor — `z11` switches from coarse GMTED2010 to high-resolution ArcticDEM/GIMP!).
- **Climate normals:** Danish Meteorological Institute (DMI) Climatological Standard Normals 1991–2020 for **Qaqortoq (WMO 04272)**.
- **Elevated station kit (read-only):** `public/models/world/greenland_station_kit.glb` (PR #954 / #967, SHA-256 prefix `03528f00`; untouched).

## 2. Locked shared anchors

Coordinates mark the front of the stopped train on Track 1 (`PolarStation` hall center sits `94 m` behind it). Elevations are datum-adjusted MSL rail heads; `pad` sits `10.0 m` below rail head to match `public/models/world/greenland_station_kit.glb`.

| Endpoint | Locked WGS84 (lat, lon) | Hall center | Pad (MSL) | Rail (MSL) | Forward / return | IANA (std) | Enamel tint | Status |
| --- | --- | --- | ---: | ---: | --- | --- | --- | --- |
| `qaqortoq` | **`60.7260431, -46.0398853`** | `60.7264000, -46.0414500` | **`27.1`** | **`37.1`** | **`115.0° / 295.0°`** | `America/Nuuk` (UTC−2) | `#245EAA` Qaqortoq cobalt | **Locked here** (share with `paamiut -> qaqortoq`) |
| `prins-christian-sund` | **`60.0570577, -43.1634052`** | `60.0576000, -43.1647000` | **`66.8`** (legacy `107.7`) | **`76.8`** (legacy `117.7`) | **`130.0° / 310.0°`** | `America/Nuuk` (UTC−2) | `#E89D1C` beacon ochre | **Aligned** with refined PR #981 (`+44.51 m` z14) |

### Elevation & EGM96 geoid datum note

- **Qaqortoq (Terrarium z14/z12):** Raw z14 reads `61.45 m` at the train front, `61.85 m` at the hall center, `53.03 m` at the forecourt exit, and `52.70 m` at the `way/1203464259` vertex 3 join. Positive flat ocean pixels inside polygonized OSM sea (`n = 157`, excluding bathymetry `< 0 m`) have median **`+34.77 m`** (matching the WGS84/EGM96 geoid undulation at `60.72°N, 46.04°W`). Subtracting `+34.77 m` cross-checks cleanly against known South Greenland landmarks:
  - Fjord sea surface: **`0.0 m` MSL**
  - `KongeBro` ferry pier: **`+2.5 m` MSL**
  - `Torvevej` harbor square: **`+6.0 m` MSL**
  - Lake `Tasersuaq` surface: **`+9.0 m` MSL**
  - `Qaqortoq Heliport (BGJH)`: **`+20.6 m` MSL**
  - `Mittarfik Qaqortoq (BGQO)` runway (z12): **`+132.6 m` MSL**
  - Locked station pad: **`27.1 m` MSL** (`[21.88 .. 33.23 m]` across the `240 × 32 m` footprint; span **`11.35 m`**), rail **`37.1 m` MSL** — matching Issue #611's `~30 m` estimate within `3 m`.
- **Corridor datum calibration (Reverse Refinement #3 — aligned with PR #981):** Across `-46.04°..-43.16°`, `z11` ocean peaks ramp smoothly from **`+36.85 m`** (`z11 762,586` at Qaqortoq) to **`+44.51 m`** (`z14 6227,4752` at PCS, matching PR #981 and DMI WMO 04390 `75 m` MSL to `0.14 m`). The east endpoint now connects directly to PR #981's verified **`padElevMslM = 66.8 m` / `railElevMslM = 76.8 m`** (legacy `107.7/117.7` fields retained for symmetry).
  - **PR #986 note (do not mistake Lake `Tasersuaq` for sea level):** `z14 (6095,4691 / 6096,4691)` and `z12 (1524,1172)` peak at **`+43.71 m`** (`13,160–23,536 px`), which is Lake `Tasersuaq` (`+9.0 m` MSL), **not** ocean! Use **`+34.77 m`** (`z14` sea surface) / **`+36.85 m`** (`z11` ocean peak) for `qaqortoq` (`27.1 m` pad / `37.1 m` rail MSL).
- **Provisional `qaqortoq.terrain.json`:** Keeps `baseM = 37.1 m` MSL (`center = -10.0 m`) and clamps all `2,866` seabed bathymetry cliffs (previously down to `-209.0 m`) cleanly to `-2.0 m` MSL.

## 3. Qaqortoq dry-land & obstacle clearances

Verified against polygonized OSM `natural=coastline` water polygons (`tools/station-refs/lib/coastline.mjs`, `10` sea polygons incl. `18`-island hole ring) and `325` inland water polygons (`Tasersuaq`, `Nipinngaap tasia`, ponds) across the full `PolarStation` (`240 × 32 m`) and right-side `PolarForecourt` (`32 × 17.36 m`) footprint:

| Check / Feature | OSM reference | Result / clearance |
| --- | --- | ---: |
| Polygonized sea / fjord water | `sea/1..10` | **0% wet** (`871.1 m` min setback) |
| Nearest inland lake (`Tasersuaq`) | `way/18942405` (`a18942405`) | **0% wet** (`82.0 m` min setback) |
| Nearest town building | `way/299739370` (`a599478740`) | `51.2 m` |
| Access road min building clearance | `way/299739371` | `29.6 m` (`0%` wet) |
| Gertrud Rask Church | `way/299654522` | `826.6 m` |
| Frelserens Kirke | `way/394118211` | `871.9 m` |
| Julianehab Range rear light | `node/9214227667` | `906.3 m` |
| `Torvevej` town square | `way/510809304` | `948.6 m` |
| `KongeBro` ferry terminal | `node/3822342850` | `987.6 m` |
| Nearest fuel storage tank | `way/394119183` | `988.3 m` |
| `Qaqortoq Heliport (BGJH)` | `way/257567744` | `1,321.8 m` |
| `Mittarfik Qaqortoq (BGQO)` | `way/1478868579` | `5,143.1 m` |

The right-side (south) view overlooks Qaqortoq's colorful town cascading down to the harbor and fjord; the left-side (north) view frames granite ridges and Lake `Tasersuaq`. Approaching from `paamiut`, the track crosses Lake `Tasersuaq`'s east arm on an elevated viaduct ~`28 m` above the water onto the terrace; departing east at `115.0°`, it climbs into the South Greenland granite cliffs above the town edge.

## 4. Station kit reuse, road connection & colorful Greenland houses

- **Read-only GLB reuse:** `src/world/greenland/qaqortoqPrinsChristianSund.ts` binds `public/models/world/greenland_station_kit.glb` (`PolarStation`, `PolarSpan`, `PolarForecourt`) unmodified (`SHA-256` prefix `03528f00`). Clone only `CoastalEnamel` to `#245EAA` (Qaqortoq cobalt, per `docs/landscape/greenland-elevated-station.md`).
- **Road connection (no isolated parking lot island):** The illustrative `docs/landscape/greenland-station-access.geojson` point (`60.7189, -46.0353` → `Torvevej way/510809304`) falls inside dense downtown harbor blocks next to `KongeBro` and the Julianehab Range lights. Shifting the elevated station north to the dry granite terrace overlooking town lets the unrotated right-side `PolarForecourt` (`+X`) face south-southwest directly onto **`virtual/qaqortoq-station-access`** — a **`38.3 m`**, **`0.87%` grade**, `6 m`-wide asphalt connector linking cleanly into **`way/1203464259` vertex 3** (`60.7257070, -46.0409505`), which connects immediately to `Poul Ibsensvej` (`way/299738388`) and Qaqortoq's **202/231 connected main town street network** including `Torvevej` (`way/510809304`).
- **Colorful Greenland town houses:** All **`988`** unique mapped OSM buildings within `9 km` (`a: 201`, `b: 753`, `c: 17`, `d: 17`; `0` carry `building:colour` in OSM) in `docs/landscape/stations/osm/qaqortoq.json` and `.massing.json.gz` receive deterministic Nordic clapboard hues: fjord red `#B9382D`, ochre `#E89D1C`, cobalt `#245EAA`, fjord blue/teal `#287F99`, moss `#50816B`, and weathered white `#F2EFE9`.

## 5. Real high-Arctic climate

`GREENLAND_ARCTIC_CLIMATE` (`greenland-arctic` profile, `region: 'north-atlantic'`):

- **Zero broadleaf trees & zero lush lawns:** `treeDensity: 0`, `woodlandAffinity: 0`, `riverForestAffinity: 0`, `broadleafTreesAllowed: false`, `lushLawnAllowed: false`, `green: []`, `trees: []` (OSM also maps `0` trees/woods/forests in the Qaqortoq extract).
- **DMI 1991–2020 normals (WMO 04272):** annual mean `0.8°C`, Jan mean `−6.0°C`, Jul mean `7.5°C`, annual precipitation `~900 mm` — snow-blanketed Precambrian granite scree, glacial fjords, sparse Arctic sedge/lichen.
- **Rendering parameters:** `snowTendency: 0.80`, `frozenWater: 0.62`, `auroraFactor: 0.90`, `rockDensityScale: 1.40`, muted lichen/till/granite ground palette (`#6B6E59`, `#4E4A45`, `#5E6670`, `#5C624F`).

## 6. South Greenland corridor line & engineering breakdown

Generated from Geofabrik South Greenland coastline/glacier extracts (`2,043` coastline ways, `741` glaciers, `24` mapped settlements from Narsaq/Qaqortoq to Aappilattoq and Prins Christian Sund) and AWS Terrarium `z11` DEM (`tools/station-refs/lines/qaqortoq-prins-christian-sund.json`):

| Metric | Before (PR #984 initial) | After (Refined MSL aligned w/ PR #981) |
| --- | ---: | ---: |
| Geodesic / Corridor length (`legM`) | `174.64 km` / `193.317 km` | `174.64 km` / **`193.317 km`** |
| Departure / arrival bearing | `115.0°` → `130.0°` | **`115.0°` → `130.0°`** |
| Rail elevation range (MSL) | `37.1 .. 256.9 m` (end `117.7`) | **`18.3 .. 76.8 m`** (end **`76.8`**, exact PR #981!) |
| Peak grade | `17.00‰` | **`12.56‰`** (`<= 18.0‰` limit) |
| Max grade jump / `500 m` (`|d2|` equiv) | `10.96‰` (`21.9 cm/100m²`) | **`3.16‰` (`6.3 cm/100m²`)** |
| Fjord water share | `14.9%` | **`16.5%`** (`minSeaClr = 18.26 m`) |
| Tunnel–viaduct overlaps | `0` | **`0`** |
| Tunnel portals `< 8 m` rock cover | `0 / 27` | **`0 / 27`** (start min `+17.9 m`, end min `+15.9 m`) |
| Buried `> 14 m` outside tunnel | `8` (`max 330.1 m`) | **`0`** |
| Airborne `> 18 m` outside viaduct | `7` (`max 172.9 m`) | **`0`** |
| Sea/low shore outside structures | `2` | **`0`** |
| `qaqortoq.terrain.json` cliffs `< -2 m` | `2,866` (`min -209.0 m`) | **`0`** (`min -2.0 m` MSL) |
| Mapped glaciers within `15 km` | `292 / 741` | **`292 / 741`** |
| Total contiguous segments (`gorgeCarve: false`) | `75` | **`75`** |
| Viaducts (fjord crossings & glacial valleys) | `28` · `90.00 km` (`46.56%`) | **`27` · `50.00 km` (`25.86%`)** |
| Granite headland tunnels | `27` · `82.50 km` (`42.68%`) | **`27` · `126.50 km` (`65.44%`)** |
| Open coastal rail terraces | `20` · `20.82 km` (`10.77%`) | **`21` · `16.82 km` (`8.70%`)** |

Named fjord & headland landmarks along the inner coastal alignment: Qaqortoq terrace → Upernaviarsuk / Eqalugaarsuit granite ridge → Tasiluk inner sound → Alluitsoq / Lichtenau headland → Ammassivik curve → Søndre Sermilik mouth viaduct → Unartoq sound → Nuugaarsuk / Tasiusaq shoulder → Tasermiut fjord lower crossing → Aappilattoq south granite wall → Ikerasassuaq (Prins Christian Sund) fjord narrows → locked PR #981 terrace.

## 7. Provisional artifacts & file list

- `src/world/greenland/qaqortoqPrinsChristianSund.ts` — typed shared anchors, clearances, kit binding, access road, Nordic clapboard palette, high-Arctic climate contract, and corridor metadata.
- `docs/landscape/stations/osm/qaqortoq.json` & `.massing.json.gz` — real OSM (`2027-01-01T21:22:00Z`) extract (`988` clapboard buildings, `213` roads, `159` footways, `335` water polygons incl. `10` sea polygons, `26` landmarks, `0` trees, `0` lawns).
- `docs/landscape/stations/streets/qaqortoq.json` — real Qaqortoq streets + `virtual/qaqortoq-station-access` joined to `way/1203464259` `v3`.
- `docs/landscape/stations/provisional/qaqortoq.json` & `.terrain.json` — provisional `StationKitData` and void-free `121 × 121` (`cellM = 150 m`) `Int16` base64 `StationKitTerrain`.
- `tools/station-refs/lines/qaqortoq-prins-christian-sund.json` — `500 m`-sampled `z11` coastal fjord profile and `75` contiguous engineering segments.
- Tests: `src/__tests__/track/qaqortoqPrinsChristianSund.test.ts`, `src/__tests__/roads/qaqortoqAccess.test.ts`, `src/__tests__/stations/qaqortoqKit.test.ts`.

## 8. CPU blockers & verifier handoff

- **Blocked on integration PRs:** Wiring `qaqortoq` and `prins-christian-sund` into `src/world/GlobalRailNetwork.ts`, `src/world/stations/townLooks.ts` (`greenland_clapboard`), `src/generated/lines/`, `src/generated/legLines.ts`, `src/generated/mapNames.ts`, and `docs/landscape/stations/manifest.json` awaits PR #969 (`qikiqtarjuaq-sisimiut`) and PR #981 (`prins-christian-sund-skjoldungen`) so station indices, `SCENERY_LOOP_M`, and downstream platform-side parity update once.
- **Pending verifier round (requires GPU / merged network):**
  1. Reconcile PR #981's z14 fjord datum (`+3.82 m`) against South Greenland's EGM96/z11 ocean mode (`+36.8..+44.6 m`) if revising Prins Christian Sund's MSL pad height.
  2. Promote provisional kit/terrain JSONs into `public/stations/` and run scoped pack bake.
  3. Mount `greenland_station_kit.glb` with `#245EAA` `CoastalEnamel` tint and `virtual/qaqortoq-station-access` asphalt connector in runtime.
  4. Add station portrait (`src/ui/art/stations/qaqortoq.webp`) with verified Wikimedia Commons attribution.
  5. Update `docs/landscape/greenland-station-access.geojson` if desired once the station terrace is ratified.
  6. Run `node tools/station-refs/runLeg.mjs qaqortoq-prins-christian-sund --base origin/main` once both endpoints are open, followed by the 4-quadrant WebGPU visual gate and `npm run verify:release`.
