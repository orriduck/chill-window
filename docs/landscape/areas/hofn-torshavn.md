# Höfn to Tórshavn · Iceland–Faroe Subsea Crossing (NA-3)

Item 214 **NA-3** CPU-only, strictly additive Draft PR (`feat/na-hofn-torshavn`). Zero edits to `GlobalRailNetwork.ts`, `WorldStreamer.ts`, `ConcentricTerrainSystem.ts`, Water, `package.json`, existing GLBs, Boston, or sibling NA-1/NA-2 files. Both stations remain **closed and provisional**.

## 1. Sources

- **Coastline, harbors, buildings, streets, inland water, helipads:** [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright) via Geofabrik `iceland-latest.osm.pbf` and `faroe-islands-latest.osm.pbf` (both snapshot `2027-01-01T21:22:00Z`).
- **Elevation / DEM & bathymetry (estimated, no rail-top survey):** [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen Terrarium PNG `z10` orthometric MSL + bathymetry), cross-checked against [Open-Meteo Elevation API](https://open-meteo.com/en/docs/elevation-api) (Copernicus GLO-90/30 DEM) to quantify ArcticDEM `z12` ellipsoidal offsets above `60°N`.

## 2. Locked shared anchors

Both raw table/OSM coordinates fell **in harbor water** when tested with the repository coastline polygonizer (`tools/station-refs/lib/coastline.mjs`). The locked dry-land anchors below pass full **`210 m × 36 m`** footprint dry-land and building-clearance checks.

| ID | Locked WGS84 (lat, lon) | Previous anchor (water) | Rail / Pad MSL | Raw `z10` MSL | `z12 − MSL` offset | Forward / return | Platform side | Forecourt side | IANA (std) |
| --- | --- | --- | ---: | ---: | ---: | --- | --- | --- | --- |
| `hofn` | **`64.248027, -15.205868`** | `64.25, -15.21` (Hornafjörður harbor) | **`+8.00 m` / `+7.42 m`** | `+1.0 m` | `+63.88 m` | **`120.0°` / `300.0°`** | `right` | `left` | `Atlantic/Reykjavik` (UTC+0) |
| `torshavn` | **`62.011256, -6.758143`** | `62.008459, -6.767485` (`node/596797404`, Eystaravág harbor) | **`+16.00 m` / `+15.42 m`** | `+10.8 m` | `+49.66 m` | **`165.0°` / `345.0°`** | `left` | `right` | `Atlantic/Faroe` (UTC+0) |

### Elevation datum cross-check (ArcticDEM `z12` vs Copernicus MSL)

Above `60°N`, AWS Terrarium `z11/z12/z14` tiles carry ArcticDEM WGS84 ellipsoidal elevations (`+63.88 m` at Höfn, `+49.66 m` at Tórshavn) and localized stereo blunders over open fjord water (e.g., `(62.00, -6.70)` in Nólsoyarfjørður reads `+98.61 m` at `z12` vs `-29.21 m` at `z10` / `0.0 m` MSL). Terrain grids (`*.terrain.json`) and corridor scape samples therefore use **Terrarium `z10` orthometric MSL + bathymetry**, void-filtered (`0` voids fixed at both stations):

- **Höfn (`64.248027, -15.205868`, Ósland south terrace):** Open-Meteo Copernicus MSL across `[-105, +105] m` = `[1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0]` m (**`0.0 m` relief**); `z10` = `[1.0..−1.6] m` (`2.6 m` span at shoreline tip).
- **Tórshavn (`62.011256, -6.758143`, Yviri við Strond terrace above Skansin):** Open-Meteo Copernicus MSL across `[-105, +105] m` = `[18, 18, 10, 10, 10, 9, 9]` m; `z10` = `[15.0, 13.5, 12.1, 10.8, 9.6, 8.6, 7.7]` m (monotonic coastal shelf).

## 3. Clearances & real street connections (no isolated parking island)

Clearances measured against the full `210 m × 28 m` dual-track platform box:

| Feature | Höfn (`hofn`) | Tórshavn (`torshavn`) |
| --- | --- | --- |
| Coastline | `53.6 m` (`way/1226171274`) | `32.8 m` (`way/1576213423`) |
| Nearest building | `67.8 m` (`way/193118264`) | `31.6 m` (`way/802291709`) |
| Inland water | `439.4 m` (`relation/5490070`) | `537.5 m` (`relation/8452394`) |
| Nearest public road (box edge) | `6.7 m` (`way/511244571`, `Óslandsvegur`) | `3.8 m` (`way/144188853`, `Yviri við Strond`) |
| Nearest helipad | `1,247.8 m` (`way/193119088`) | `1,050.2 m` (`way/494477618`, Boðanes Heliport) |
| **Forecourt access connector** | `virtual/hofn-station-access` → **`Óslandsvegur` (`way/511244571`, tertiary)** at `(64.2482072, -15.2067998)`, `56.1 m` direct / **`116.7 m` curved ramp (`5.50%` max grade)** from `+7.42 m` pad to `+1.00 m` road | `virtual/torshavn-station-access` → **`Yviri við Strond` (`way/144188853`, secondary)** at `(62.0116462, -6.7590928)`, **`56.8 m` direct (`1.42%` flush grade)** from `+15.42 m` pad to `+14.61 m` road |
| **Onward town street chain** | `Óslandsvegur` → `Hafnarbraut` → `Víkurbraut` | `Yviri við Strond` → `Eystari Ringvegur` → `Tinghúsvegur` / `Havnargøta` |

## 4. Early-dive ocean crossing pacing & IS↔FO border seam

Planned via **`planGenericOceanCrossing`** and **`planOceanCrossingDive`** from `src/world/oceanCrossingPacing.ts`:

- **Geodesic chord:** `491.489 km` (`dep 116.61°`, `arr 124.14°` from original table points).
- **Marine-aligned route length:** **`519.900 km`** (`5,200` samples @ `100 m`; curves east of Eysturoy into open Nólsoyarfjørður so both coastal approaches run continuously over water without clipping cliffs).
- **Deepest `z10` bathymetry:** `-996.5 m` across the Iceland–Faroe Ridge.
- **Vertical profile (`profile.ts`):** Exact zero-drift integer `D2_CM` double integration (`start 0 cm = +8.00 m MSL`, `mid −8,857 cm = −80.57 m MSL`, `end +800 cm = +16.00 m MSL`). Peak grade **`14.00‰` (1.40%)**.

| Section | Chainage (m) | Length (km) | Notes |
| --- | --- | ---: | --- |
| Höfn flat pad & coastal apron | `0 – 2,000` | `2.00` | Flat `+8.00 m` MSL pad (`0–500 m`), ramps to `+24.0 m` viaduct deck |
| West approach bridge (Iceland) | `2,000 – 10,002` | `8.00` | Scenic basalt coast & glacial sandur marine viaduct |
| West artificial island & vault | `10,002 – 11,952` | `1.95` | Parabolic dive (`14.00‰` max) from `+16.63 m` to `−8.57 m` mouth; portal at `11,262 m` |
| Subsea tube (mouth-to-mouth) | `11,952 – 507,948` | `496.00` | `41,331` west + `41,331` east 6 m rings; level **`−80.57 m` MSL** high-speed cruise |
| **IS ↔ FO border seam** | **`259,950`** | `0.024` | **`63.060539, −10.671017`** (pinned inside tube); `neutralSection: true`, `45 km/h` coast, `uiPopup: false` |
| East artificial island & vault | `507,948 – 509,898` | `1.95` | Symmetric climb (`14.00‰` max) to `+16.63 m`; portal at `508,638 m` |
| East approach viaduct (Nólsoyarfjørður) | `509,898 – 517,900` | `8.00` | Open water (`−30` to `−52 m` bathymetry) framed by stepped green basalt sea cliffs |
| Tórshavn flat pad | `517,900 – 519,900` | `2.00` | Settles to `+16.00 m` MSL above Skansin |

`planGenericOceanCrossing(519_900, 2_000, 10_000)` places `tunnelRangeInLeg: [10_000, 509_900]` and coastal `viaductRangeInLeg: [2_000, 2_820]`, consistent with the detailed Davis-parity island/portal plan above.

## 5. Climate, biomes & Faroese house palette

- **Southeast Iceland (`hofn`):** Black volcanic basalt shoreline, sandur outwash flats, Vatnajökull outlet glacier hints on flanks, sparse subarctic groundcover (`treeDensity: 0.02`, zero temperate broadleaf trees), high aurora visibility (`0.92`).
- **Faroe Islands (`torshavn`):** Dramatic stepped green basalt sea cliffs, maritime mist (`0.48`), frequent Atlantic rain (`0.28`), **treeless wind-swept moorland** (`treeDensity: 0`, `broadleafTreesAllowed: false`).
- **Traditional Faroese architecture (`FAROESE_HOUSE_LOOK`):** Dark tarred timber (`#232629`), turf/moss green roofs (`#3B5E3C`, `#486942`), dark slate/corrugated roofs (`#26292E`), and bright painted clapboard facades: oxide red (`#B9382D`), Atlantic blue (`#245EAA`), coastal ochre (`#D99B26`), and lime white (`#F2EFE9`).

## 6. Downstream handoff to Draft PR #983 (`lerwick`)

- **Next corridor leg:** `torshavn` (`62.011256, -6.758143`, `165.0°`, rail `+16.00 m`, `Atlantic/Faroe`) continues south-southeast across the Faroe Islands (via future intermediate stop `tvoroyri`) into the Wyville–Thomson Ridge subsea tunnel to **`lerwick`** (`Draft PR #983`, `feat/uk-first-landing-lerwick-thurso`):
  - **WGS84:** `60.162000, -1.174000`
  - **Bearing:** `200.0°` true (return `020.0°`)
  - **Rail elevation:** `+39.42 m` (pad `+38.84 m`)
  - **Zone:** `Europe/London` (UTC+0), `FO ↔ UK` customs checkpoint.

## 7. Generated files & sizes

| File | Raw | Gzip (lvl 9) |
| --- | ---: | ---: |
| `src/generated/lines/hofn-torshavn/bends.ts` | `10,919 B` | `552 B` |
| `src/generated/lines/hofn-torshavn/crossings.ts` | `496 B` | `370 B` |
| `src/generated/lines/hofn-torshavn/profile.ts` | `17,229 B` | `986 B` |
| `src/generated/lines/hofn-torshavn/roads.ts` | `413 B` | `327 B` |
| `src/generated/lines/hofn-torshavn/scape.ts` | `55,950 B` | `5,874 B` |
| `src/generated/lines/hofn-torshavn/towns.ts` | `450 B` | `345 B` |
| **Total lazy line modules** | **`85,457 B`** | **`8,454 B`** |

Provisional station packs under `docs/landscape/stations/`: `provisional/hofn.json` (`1,020` buildings, `18` water polys, `66` landcover polys), `provisional/hofn.terrain.json` (`121×121 @ 150 m`, `0` voids fixed, `−101.9..+803.0 m` rel.), `streets/hofn.json` (`231` ways), `provisional/torshavn.json` (`6,000` buildings, `255` water polys, `58` landcover polys), `provisional/torshavn.terrain.json` (`121×121 @ 150 m`, `0` voids fixed, `−73.1..+661.5 m` rel.), `streets/torshavn.json` (`1,326` ways).

## 8. Integration & verifier handoff

- Pending integration PR (after NA-1/NA-2/NA-3 merge): wire `hofn` and `torshavn` into `GlobalRailNetwork.ts`, `borderCrossing.ts` (`is-fo-iceland-faroe-ridge`), `src/world/openStations.ts`, and `src/world/stations/townLooks.ts` (`faroe_basalt_turf`), bake scoped station packs (`<= 8 MB` raw / `<= 3 MB` gzip), run `runLeg.mjs hofn-torshavn --base origin/main`, and run the 4-quadrant WebGPU visual gate (bird's-eye, tight `Óslandsvegur` / `Yviri við Strond` road-level forecourt close-ups, tri-light, and moving `INTERIOR`/`WINDOW` across Iceland basalt coast, subsea tube border seam, and stepped green basalt cliffs of Nólsoyarfjørður).
