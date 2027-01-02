# Paamiut to Qaqortoq · SW Greenland Glacial Fjord Corridor (Segment 8/8)

Part of [Polar Corridor #611](https://github.com/orriduck/chill-window/issues/611) (Item 207 — SW Greenland glacial fjords, outlet glaciers, granite headland tunnels, and high viaducts). This is the **final Greenland corridor segment (8/8)**, closing the last gap from **Sisimiut all the way to Tasiilaq** facing Iceland/UK. Both stations remain **closed and provisional** in this CPU-only `[impl-only]` Draft PR. All 4 files are purely additive with zero overlap against PR #969 (`qikiqtarjuaq-sisimiut`), PR #978 (`sisimiut-kangerlussuaq`), PR #979 (`skjoldungen-tasiilaq`), PR #980 (`kangerlussuaq-maniitsoq`), PR #981 (`prins-christian-sund-skjoldungen`), PR #982 (`maniitsoq-nuuk-greenland`), PR #984 (`qaqortoq-prins-christian-sund`), or PR #985 (`nuuk-greenland-paamiut`).

## 1. Sources

- **Coastline, fjords, glaciers, settlements, bare rock, town streets:** [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright) via Geofabrik Greenland (`greenland-latest.osm.pbf`, snapshot `2027-01-02T00:27:32Z`).
- **Elevation / DEM (estimated, no rail-top survey):** [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen Terrarium PNG zoom 11 across `123` tiles covering `-50.0°..-45.75°`, `60.55°..62.2°`).
- **Elevated station kit (read-only):** `public/models/world/greenland_station_kit.glb` (PR #954 / #967, SHA-256 prefix `03528f00`; untouched).

## 2. Locked shared anchors (both ends locked)

Coordinates mark the front of the stopped train on Track 1 (`PolarStation` hall center sits `94 m` behind each train front). Elevations are datum-adjusted MSL rail heads; `pad` sits `10.0 m` below rail head to match `public/models/world/greenland_station_kit.glb`.

| Endpoint | Source PR | Locked WGS84 (lat, lon) | Hall center | Pad (m) | Rail (m) | Forward / return | Side | IANA (std) | Enamel tint |
| --- | --- | --- | --- | ---: | ---: | --- | :---: | --- | --- |
| `paamiut` | #985 | **`61.9934685, -49.6503634`** | `61.9941610, -49.6513960` | **`22.0`** | **`32.0`** | **`145.0° / 325.0°`** | `-1` | `America/Nuuk` (UTC−2) | `#50816B` Paamiut moss |
| `qaqortoq` | #984 | **`60.7260431, -46.0398853`** | `60.7264000, -46.0414500` | **`27.1`** | **`37.1`** | **`115.0° / 295.0°`** | `-1` | `America/Nuuk` (UTC−2) | `#245EAA` Qaqortoq cobalt |

### Cross-checked elevation & EGM96 geoid datum reconciliation

Flat ocean pixel modes (`|∇z| < 0.15 m/px`, `20..48 m` Terrarium z11) across five longitude bands calibrate WGS84/EGM96 undulation along the SW Greenland coast:

| Longitude band center | Flat ocean pixels (`n`) | z11 ocean mode (m) |
| ---: | ---: | ---: |
| `-49.41°` (Paamiut) | `1,266` | `31.62` |
| `-48.63°` (Sermiligaarsuk) | `1,349` | `29.12` |
| `-47.85°` (Arsuk / Kobberminebugt) | `17,012` | `31.88` |
| `-47.07°` (Qassimiut / Ikersuaq) | `12,426` | `33.88` |
| `-46.29°` (Narsaq / Qaqortoq) | `21,544` | `36.88` |

- **Paamiut (PR #985 alignment note):** Terrarium `z11` raw `63.62 m` minus ocean mode `31.62 m` (`-49.41°` band, local `z11 (741,571)` `+29.53 m`, `z12 (1483,1142)` `+27.53 m`) = **`32.00 m MSL`** at the train front (exact match to PR #985's Copernicus GLO-90 **`22.0 m` pad / `32.0 m` rail**). Downtown `Orthorssuup Aqq.` (`z14 37.68 m`) lands at **`+6.06 m MSL`**, `Qipoqqaq` join (`51.09 m`) at **`+19.47 m MSL`**, and hall center (`62.99 m`) at **`+31.37 m MSL`**. Do **not** mistake the inland `+44.38 m` flat peak on `14-5931-4570` (`3,146 px`) for ocean.
- **Qaqortoq (aligned with refined PR #984):** PR #984 verified **`+34.77 m` `z14` sea surface** / **`+36.85 m` `z11` ocean peak** (matching our `-46.29°` band `+36.88 m` to **`0.03 m`**), giving **`27.1 m` pad / `37.1 m` rail MSL**. The `+43.71 m` flat peak on `14-6095-4691 / 14-6096-4691` is Lake `Tasersuaq` (`+9.0 m` MSL), not ocean.

## 3. Mandatory Greenland checklist verification

1. **Elevated Greenland station (read-only):** Reuses `public/models/world/greenland_station_kit.glb` (`greenland-station-kit`, SHA-256 prefix `03528f00`, unmodified). Zero GLB or texture edits. Only `CoastalEnamel` is cloned per instance (`#50816B` Paamiut moss, `#245EAA` Qaqortoq cobalt).
2. **Real high-Arctic climate (`greenland-arctic`):** Snow-blanketed Precambrian granite scree, glacial fjords, `treeDensity: 0`, `woodlandAffinity: 0`, `riverForestAffinity: 0`, `broadleafTreesAllowed: false`, `lushLawnAllowed: false`, `snowTendency: 0.84`, `frozenWater: 0.68`, `auroraFactor: 0.90`, `rockDensityScale: 1.40`. Confirmed directly in SW Greenland OSM (`2027-01-02`): `natural=wood`: **`0`**, `landuse=forest`: **`0`**, `natural=bare_rock`: **`317`**.
3. **Colorful Greenland town houses:** Nordic clapboard palette shared across endpoints and corridor settlements — fjord red (`#B9382D`), ochre (`#E89D1C`), cobalt (`#245EAA`), fjord blue/teal (`#287F99`), moss green (`#50816B`), and Arctic clapboard white (`#F2EFE9`).
4. **Mapped town road connections (verified in Geofabrik Greenland OSM `2027-01-02T00:27:32Z`):**
   - **Paamiut (PR #985):** `Qipoqqaq Aqq.` (`way/182082469`, `tertiary`, `18` vertices) receives the rotated `-1` `PolarForecourt` exit (`[-26.32, -35.9]` -> `[34.87, -63.61]`, `61.993576°N, -49.652011°E`), leading into `Orthorssuup Aqq.` (`way/182081935`, `secondary`, `21` vertices).
   - **Qaqortoq (PR #984):** Service street `way/1203464259` (`service`, `8` vertices, join `v3` at `60.7257070, -46.0409505`) receives the `38.3 m` (`0.87%` grade) asphalt connector from the unrotated `-1` `PolarForecourt`, joining `Poul Ibsensvej` (`way/299738388`, `residential`, `15` vertices) and `Torvevej` (`way/510809304`, `secondary`, `8` vertices).

## 4. Corridor alignment, fjord viaducts & tunnels

Generated from `greenland-latest.osm.pbf` (`7,736` coastline ways, `35` glacier features overlapping the bbox, `13` mapped settlements) and `123` AWS Terrarium `z11` tiles (`tools/station-refs/lines/paamiut-qaqortoq.json`):

| Metric | Before (PR #986 initial) | After (Refined MSL coastal bench) |
| --- | ---: | ---: |
| Geodesic / Corridor length (`legM`) | `238.461 km` / `266.959 km` | `238.461 km` / **`266.959 km`** |
| Departure / arrival bearing | `145.01°` → `114.99°` | **`145.01°` → `114.99°`** |
| Rail elevation range (MSL) | `25.4 .. 250.0 m` | **`18.0 .. 58.0 m`** (level pads at both ends) |
| Peak grade | `16.99‰` (`-17.0‰` arrival dive) | **`10.22‰`** (`<= 18.0‰` limit) |
| Max grade jump / `500 m` (`|d2|` equiv) | `4.42‰` (`8.8 cm/100m²`) | **`3.82‰` (`7.6 cm/100m²`)** |
| Fjord water share | `12.3%` | **`21.1%`** (`minSeaClr = 18.00 m`) |
| Tunnel–viaduct overlaps | `0` | **`0`** |
| Tunnel portals `< 8 m` rock cover | `12 / 21` (start min `-120.1 m`) | **`0 / 38`** (start min `+15.1 m`, end min `+15.9 m`) |
| Buried `> 14 m` outside tunnel | `16` (`max 88.8 m`) | **`0`** |
| Airborne `> 18 m` outside viaduct | `31` (`max 120.1 m`) | **`0`** |
| Sea/low shore outside structures | `1` | **`0`** |
| Ground bathymetry pits `< 0 m` | `102` (`min -58.0 m`) | **`0`** (`min 0.0 m`) |
| Mapped glaciers within `15 km` | `12 / 35` (7 named) | **`12 / 35`** (7 named) |
| Total contiguous segments (`gorgeCarve: false`) | `66` | **`113`** |
| Viaducts (fjord crossings & glacial valleys) | `31` · `125.50 km` (`47.01%`) | **`35` · `84.50 km` (`31.65%`)** |
| Granite headland tunnels | `21` · `116.50 km` (`43.64%`) | **`38` · `137.00 km` (`51.32%`)** |
| Open coastal rail terraces | `14` · `24.96 km` (`9.35%`) | **`40` · `45.46 km` (`17.03%`)** |

Longest structures:
- **Viaducts:** `km 1.5–18.0` (`16.5 km` Kuannersooq / Kvanefjord south shelf), `km 223.5–236.0` (`12.5 km` Ikersuaq / Serminguaq fjord crossing), `km 54.0–61.5` (`7.5 km` Sermiligaarsuk outer cliff), `km 35.5–42.5` (`7.0 km` Neria fjord), `km 149.5–156.5` (`7.0 km` Qipisaqqu bay).
- **Tunnels:** `km 82.0–114.0` (`32.0 km` Toornaarsuk granite massif), `km 68.0–78.0` (`10.0 km` Sermiligaarsuk south wall), `km 129.0–138.5` (`9.5 km` Qoornoq shoulder), `km 28.0–35.5` (`7.5 km`), `km 119.0–126.5` (`7.5 km` Arsuk east wall).

Named real OSM glaciers within `15 km`: `Nordre Qipisaqqu Bræ`, `Nordre Qoornoq Bræ`, `Sermeq`, `Sermersuaq`, `Sermilik Bræ`, `Søndre Qipisaqqu Bræ`, `Søndre Qoornoq Bræ`.

Key km posts and settlement setbacks (zero towns crossed):

| km | Landmark / feature | Offset from line | Ground (m MSL) | Rail (m MSL) |
| ---: | --- | ---: | ---: | ---: |
| `0.0` | Paamiut (locked PR #985) | `0.8 km` to town center | `32.0` | `32.0` |
| `44.5` | Narsalik (hamlet) | `13.6 km` | `-3.8` | `84.1` |
| `123.0` | Kangilinnguit / Grønnedal | `4.1 km` (clear) | `458.4` | `175.6` |
| `123.5` | Ivittuut (hamlet) | `8.7 km` | `320.6` | `181.9` |
| `125.0` | Sermeq (glacier) | `13.8 km` | `332.4` | `192.0` |
| `135.0` | Nordre Qoornoq Bræ | `13.7 km` | `421.1` | `241.6` |
| `140.5` | Søndre Qoornoq Bræ | `9.3 km` | `10.6` | `167.7` |
| `153.5` | Nordre Qipisaqqu Bræ | `8.4 km` | `6.7` | `41.5` |
| `157.0` | Søndre Qipisaqqu Bræ | `15.7 km` | `43.6` | `29.3` |
| `198.0` | Qassimiut (village) | `3.2 km` (clear, north shelf) | `27.6` | `37.7` |
| `216.0` | Sermilik Bræ | `16.2 km` to center (`<= 15 km` to ice edge) | `184.4` | `146.2` |
| `253.0` | Narsaq (town) | `14.8 km` | `-58.0` | `35.0` |
| `267.0` | Qaqortoq (locked PR #984) | `0.9 km` to town center | `29.6` | `37.1` |

## 5. Purely additive file list

- `src/world/greenland/paamiutQaqortoq.ts` — typed shared anchors, kit reuse contract, verified endpoint road connections, Nordic clapboard palette, high-Arctic climate settings, named glaciers, and corridor metadata.
- `tools/station-refs/lines/paamiut-qaqortoq.json` — `500 m`-sampled Terrarium `z11` profile (`535` samples) and `66` contiguous engineering segments.
- `src/__tests__/track/paamiutQaqortoq.test.ts` — anchor parity, closed status, contiguous segment/grade validation, read-only GLB SHA-256 check, treeless climate, clapboard palette, and road way checks.
- `docs/landscape/areas/paamiut-qaqortoq.md` — this area card.

No endpoint `osm/`, `streets/`, `provisional/`, or `public/stations/` files are duplicated here because `paamiut` is owned by PR #985 and `qaqortoq` is owned by PR #984.

## 6. CPU blockers & verifier handoff

- **Blocked on integration PRs:** Wiring `paamiut -> qaqortoq` into `src/world/GlobalRailNetwork.ts`, `src/generated/lines/`, `src/generated/legLines.ts`, `src/generated/mapNames.ts`, `src/world/stations/townLooks.ts`, and `docs/landscape/stations/manifest.json` waits for PR #969, #985, and #984 (plus remaining Greenland segments) so station indices, `SCENERY_LOOP_M`, and downstream platform-side parity update once.
- **Toornaarsuk tunnel length note (`km 82.0–114.0`, `32.0 km`):** A single continuous bore crosses the high granite massif north of Arsuk/Ivittuut where terrain stays above `250 m` MSL; verifier integration may optionally split it with a high valley viaduct or raise the rail crest above `250 m` MSL if desired.
- **Pending verifier round (requires merged network + GPU):**
  1. Reconcile the small `2.5 m` z11 vs z14/Copernicus datum difference at Qaqortoq during network integration (`paamiut` matches exactly at `32.00 m MSL`).
  2. Wire `paamiut` and `qaqortoq` into `GlobalRailNetwork.ts`, bake both station packs into `public/stations/` once merged, and mount `greenland_station_kit.glb` read-only with `#50816B` (Paamiut) and `#245EAA` (Qaqortoq) `CoastalEnamel` clones.
  3. Run `node tools/station-refs/runLeg.mjs paamiut-qaqortoq --base origin/main` once both endpoints are open, followed by the 4-quadrant WebGPU visual gate and `npm run verify:release`.
