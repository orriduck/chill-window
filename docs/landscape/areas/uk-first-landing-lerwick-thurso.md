# UK First Landing — Lerwick Border Customs & Thurso Ground Station

[Polar Corridor #611](https://github.com/orriduck/chill-window/issues/611), item 208. CPU-only implementation draft, 2027-01-02. Both stations remain **closed and provisional**. This package is intentionally additive and disjoint from `GlobalRailNetwork.ts`, `borderCrossing.ts`, `manifest.json`, `openStations.ts`, `StationKitGeometry.ts`, `overrides.json`, `assetHashes.ts`, all merged GLB/texture assets (PR #953, #954, #967), open PR #969, and the Greenland Wave PRs (#978, #979, #980).

## 1. Locked station anchors

Surveyed against live [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright) Overpass API extracts (`2027-01-02T01:52:58Z`–`01:53:49Z`) and AWS Terrain Tiles (Terrarium z12/z14). Headings are true degrees in increasing network distance (north → south from Faroe Islands into mainland Scotland; reciprocal on return).

| ID | Form | WGS84 (lat, lon) | Rail (m) | Pad (m) | Forward / return | IANA (std) | Profile / region |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
| `lerwick` | Dual-track UK customs & immigration checkpoint | `60.1620000, -1.1740000` | `+39.42` | `+38.84` | `200.00° / 020.00°` | `Europe/London` (UTC+0) | `scotland-uk` / `britain` |
| `thurso` | Real ground-level Far North Line terminus (`THS`) | `58.5901577, -3.5276192` | `+24.98` | `+24.40` | `195.88° / 015.88°` | `Europe/London` (UTC+0) | `scotland-uk` / `britain` |

### Elevation datum note (AWS Terrarium)

- **Lerwick** (`60.162, -1.174`): raw Terrarium z12 `+38.45 m` (z14 `+38.32 m`), Lerwick harbour sea baseline `−0.97 m` → `+39.42 m` relative rail head. Platform relief across the full 204 m dual-track deck (`along ∈ [−102, +102] m`): `35.69–38.32 m` z14 (`2.63 m` total relief) / `35.87–39.56 m` z12 (`3.69 m`).
- **Thurso** (`58.5901577, -3.5276192`): raw Terrarium z12 `+23.47 m` (z14 `+23.68 m`), Thurso Bay sea baseline `−1.51 m` → `+24.98 m` relative rail head. Ground-level flush with surrounding streets: Lovers Lane `22.28 m` z14, B874 Princes St / Ormlie Rd `22.37 m` z14, station building `way/439067727` `24.16 m` z14, south branch switch `node/25254571` `27.65 m` z14.

## 2. Lerwick — UK Border Force / Customs checkpoint (`FO ↔ UK`)

First UK landing station after the **25 km Wyville–Thomson Ridge subsea tunnel** from `Tvøroyri` (Faroe Islands). Because Shetland has no real railway, the dual-track checkpoint is sited on a flat, windswept moorland shelf west of Holmsgarth harbour above Lerwick town.

### Clearances around full `210 m × 28 m` dual-track footprint

| Feature | OSM reference | Clearance (m) |
| --- | --- | ---: |
| Nearest mapped building | `way/153703450` | `56.7` |
| Nearest mapped road (`Ladies Drive`, tertiary) | `way/1124870808` | `48.2` |
| Nearest inland water (loch / pond) | `way/822833351` | `55.1` |
| Sea coastline | `way/10219195` | `637.8` |
| Gilbert Bain Hospital Helipad | `way/333575809` | `1,408.6` |
| Holmsgarth Ferry Terminal | `node/1838595161` | `963.0` |
| Lerwick Town Hall | `way/71005667` | `1,753.0` |

### Read-only polar crossing asset reuse (zero GLB/texture edits)

| Manifest key | Path | SHA-256 prefix | Role at Lerwick |
| --- | --- | --- | --- |
| `polar-checkpoint` | `/models/world/polar-checkpoint.glb` | `c853a734` | Dual-track 204 × 8.4 m border platforms, twin 64 m halls, passport counters, 5 gates/side, customs gantry (`6.237 m` clearance) |
| `polar-perimeter` | `/models/world/polar-perimeter.glb` | `8530ce9b` | 2.92 m security wire-mesh fence panels (`X = ±5.4 m`) sealing north & south approaches |
| `polar-lining` | `/models/world/polar-lining.glb` | `e6cde734` | 6 m segmental subsea tunnel ring (cool glaze) |
| `polar-lining-b` | `/models/world/polar-lining-b.glb` | `d4c29ae5` | 6 m segmental subsea tunnel ring (warm glaze) |
| `polar-border` *(ref only)* | `/models/world/polar-border.glb` | `14d0660a` | **Do not mount verbatim**: carries Canada/Greenland aurora ceramics; build localized `FO/DK ↔ UK` variant during integration |

> **Localization requirement before opening**: `polar-checkpoint.glb` currently bakes `CanadaFlag`, `GreenlandFlag`, `BorderNames`, and `CustomsGantry` meshes from the Davis Strait study. Do not overwrite the shared GLB; swap or overlay those four parts with `UK Border Force / HM Revenue & Customs` signage in `en / fo / da` and UK/Faroe flags during the asset-localization pass.

### Border changeover metadata (`LERWICK_BORDER_CROSSING`)

- **Jurisdictions**: Faroe Islands (Kingdom of Denmark / Nordic Passport Union) ↔ Scotland, UK (United Kingdom / Common Travel Area).
- **Zero UI popups** (`uiPopup: false`): communicated solely via physical hall signage, neutral-section coasting, and trackside signal aspects.
- **Neutral section**: `45 km/h` target coasting speed, `1,800 m` approach lead, `±120 m` neutral half-span (`25 kV 50 Hz AC` Nordic catenary → `25 kV 50 Hz AC` UK Network Rail OLE).
- **Signals**: Nordic `FO/DK` aspect family → UK Network Rail 4-aspect signalling, **left-hand running**.

### Dry-land town access road (no isolated parking island)

- East forecourt exit (`+20 m` along, `+18 m` left): `60.1617756, -1.1738184` (`+38.68 m` z14).
- Virtual asphalt connector **`virtual/lerwick-customs-access`** (`67.7 m` long, `6.0 m` wide, **`3.28%` grade**, `12.2 m` min building clearance from `way/382154211`).
- Joins **`Norgaet` (`way/29318994`, `node/322560456`, residential)** at `60.1614936, -1.1727335` (`+40.90 m` z14).
- Continuous arterial chain: `Norgaet` (`way/29318994`) → **`Ladies Drive`** (`way/1124870808`, tertiary, `node/196079034`) → **`A970`** (`way/35967858` / `way/158867042`, primary, `node/196078987`) → Holmsgarth Ferry Terminal & Lerwick Town Centre.

### Shetland coastal moorland climate (`SHETLAND_MOORLAND_CLIMATE`)

Overrides the default `scotland-uk` woodland density (`0.86`). Shetland is a treeless, windswept heather, peat, and granite-cliff archipelago: `treeDensityScale: 0`, `denseForestAllowed: false`, `broadleafForestAllowed: false`, `rockDensityScale: 1.25`, `exposedGraniteCliffs: true`. Ground palette: heather `#6E5F52`, peat `#473D35`, coastal grass `#6C7554`, granite `#64686C`. While 159 small town-garden tree nodes and 7 tiny shelterbelts exist in the 2.5 km west Lerwick OSM extract, they are suppressed in `provisional/lerwick.json` (`trees: []`, `green: []`) to keep the authentic treeless moorland silhouette.

## 3. Thurso — first ground-level real UK railway station (`THS`)

First ground-level real UK railway station landing on the Scottish mainland after the **10 km Pentland Firth subsea tunnel** from `Kirkwall` (Orkney — domestic UK leg, `isInternationalBorder: false`, no customs or neutral section). Real northern terminus of the **Far North Line (Thurso Branch, `ref: TSO`)**.

### Surveyed real OSM railway references

| Element | OSM reference | Coordinates / size | Notes |
| --- | --- | --- | --- |
| Stop position (Track 1) | `node/8404450508` | `58.5901577, -3.5276192` | Locked station datum |
| Station node | `node/25254573` | `58.5897358, -3.5278692` | CRS `THS`, NLC `867700`, TIPLOC `THURSO`, `name:gd: Inbhir Theòrsa`, ScotRail, Wikidata `Q2551015` |
| Station building | `way/439067727` | `along ∈ [-24.4, +21.4] m`, `left ∈ [-11.4, +6.3] m` | 2-level gabled stone (`building=train_station`) |
| Platform 1 | `way/289096371` | `along ∈ [+21.4, +191.8] m`, `left ∈ [-7.3, -1.6] m` | `170.4 m` real platform; lit, sheltered, benches, tactile paving |
| Buffer stop | `node/6002516397` | `58.5902167, -3.5275877` | North end of Far North Line |
| Ticket office | `node/4987967431` | `58.5903408, -3.5276651` | ScotRail level 0 |
| Far North Line south | `way/473374246`, `way/636677662`, `way/897295894`, `way/1453702686` | `195.88°` true axis | `gauge: 1435`, `electrified: no`, opened `1874-07-28` |

Clearances from stop position: **Thurso Bay coastline `762.4 m`**, **River Thurso `216.8 m`**.

### Ground-level Scottish stone profile (distinct from Greenland viaducts)

- `stationForm: 'ground-level-terminus'`, `usesElevatedGreenlandViaduct: false`, `groundOffsetBelowRailM: 0.58` (flush with street level — NOT the 10 m elevated `greenland_station_kit.glb`).
- Caithness flagstone & dressed Scottish sandstone walls, grey Scottish slate gabled roof, `0.915 m` UK platform height.
- Low dry-stone walls, coastal hedgerows, Caithness grass/meadow (`natural:grass` 78, `meadow` 14, `scrub` 17, `wood` 18, `forest` 10 in 2 km OSM), `treeDensityScale: 0.25`, `denseForestAllowed: false`.

### Real OSM street approach (and `A9` vs `A99` fact check)

1. Station Square forecourt drive: **`way/439067728`** (asphalt service road directly outside station building) and **`way/439067726`**.
2. Local street: **`Lovers Lane` (`way/36868123`, tertiary)**.
3. Secondary cross-town road: **`B874 Princes Street` (`way/41067503`)** east & **`B874 Ormlie Road` (`way/1499673811`)** west.
4. Trunk connection: **`A9 Olrig Street` (`way/143061712`, `node/453617194`, `58.595008, -3.521094`)**.

> **Road-numbering correction**: Issue notes informally mentioned an "A99 street approach". In real Caithness, the **`A9`** terminates at Thurso/Scrabster; the **`A99`** serves Wick and John o' Groats ~33 km east. All datasets and tests bind to the verified OSM chain (`way/439067728` → `Lovers Lane` → `B874 Princes Street` → `A9 Olrig Street`).

## 4. Integration & sequential-verifier handoff

1. **Integration step (single coordinated PR after #969 / Greenland Wave merge)**:
   - Insert `lerwick` and `thurso` (plus `tvoroyri` and `kirkwall` once surveyed) into `src/world/GlobalRailNetwork.ts` and `src/world/borderCrossing.ts` (`fo-uk-wyville-thomson` with `style: 'subsea-tunnel'`, `neutralSection: true`).
   - Run `npm run refs:stations -- kit --only lerwick,thurso` and bake individual station packs, verifying `<= 8 MB` raw / `<= 3 MB` gzip.
   - Author localized `FO/DK ↔ UK` signage/flag variant overlays for `polar-checkpoint.glb` and a `FO ↔ UK` `polar-border` mosaic ring without modifying the shared Davis Strait GLBs.
   - Author a bespoke ground-level Caithness/Scottish stone hero station for `thurso` (replacing placeholder kit geometry) respecting `way/439067727` and `170.4 m` Platform 1 (`way/289096371`).
2. **Sequential WebGPU verification (not run in this CPU-only draft)**:
   - Run `runLeg.mjs` on `tvoroyri-lerwick`, `lerwick-kirkwall`, `kirkwall-thurso`, and `thurso-inverness` with `--base origin/main`.
   - Capture 4-quadrant full-frame views (bird's-eye, road-level `Norgaet → customs forecourt` & `Station Square → Lovers Lane / B874`, tri-light, and moving `INTERIOR`/`WINDOW`) proving treeless Lerwick moorland, no isolated parking lot, clean `FO ↔ UK` neutral-section transition with zero UI popups, and ground-level Thurso stone terminus grounding.
   - Confirm `npm run verify:release` and steady 60 FPS cruise before opening either station.

## 5. Provisional data files

- `src/world/uk/ukFirstLanding.ts`
- `docs/landscape/stations/osm/lerwick.json`, `lerwick.massing.json.gz`, `streets/lerwick.json`, `provisional/lerwick.json`, `provisional/lerwick.terrain.json`
- `docs/landscape/stations/osm/thurso.json`, `thurso.massing.json.gz`, `streets/thurso.json`, `provisional/thurso.json`, `provisional/thurso.terrain.json`
- `src/__tests__/stations/lerwickCustoms.test.ts`, `src/__tests__/roads/lerwickAccess.test.ts`, `src/__tests__/stations/thursoGroundStation.test.ts`
