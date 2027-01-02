# Skjoldungen to Tasiilaq

Part of [#611](https://github.com/orriduck/chill-window/issues/611) (Item 207 — easternmost Greenland endpoint facing the Denmark Strait, Iceland, and the UK). Both stations remain **closed/provisional** in this CPU-only `[impl-only]` Draft PR.

## Sources

- **Coastline, fjords, glaciers, streets, buildings, ruins:** [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright) via Geofabrik Greenland (`greenland-270101.osm.pbf`, snapshot `2027-01-01T21:22:00Z`).
- **Elevation / DEM (estimated, no rail-top survey):** [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen Terrarium PNG; zoom 12 for station anchors and zoom 10 for the 399 km coastal corridor).
- **Climate normals:** Danish Meteorological Institute (DMI) Tasiilaq 1991–2020 coastal climate normals (`Jan -6.8°C`, `Jul +6.5°C`).
- **Station portrait (`skjoldungen-halt.webp`):** Painterly adaptation of [20190627 Tini Havn 1882 (48493664857).jpg](https://commons.wikimedia.org/wiki/File:20190627_Tini_Havn_1882_(48493664857).jpg) by Ray Swi-hymn, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0). Existing `tasiilaq.webp` retained unchanged.
- **Elevated station kit (read-only):** `public/models/world/greenland_station_kit.glb` (PR #954 / #967; untouched).

## Locked anchors

| Endpoint | Locked WGS84 | Pad elevation | Rail datum | Bearing | Status |
| --- | --- | --- | --- | --- | --- |
| `skjoldungen-halt` | **`63.2200, -41.4000`** | **`60.1 m` (est. DEM)** | **`70.1 m` (est. DEM)** | **`45.0°` true** | **Verified dry land** on Saqqisikuik south coastal terrace of Skjoldungen Island (`177 m` inland, ice-free, `97.2 m` clear of mapped `building=ruins`). Share with `prins-christian-sund -> skjoldungen`. |
| `tasiilaq` | **`65.6100, -37.6400`** | **`127.2 m` (est. DEM)** | `18 m` (preserved `main` table elev) | `82.7°` (existing card) | **Preserved existing `main` anchor** (`America/Nuuk`, `tz: -2`, `region: 'north-atlantic'`). |

### Why Skjoldungen shifted from Issue #611

Testing both the OSM `natural=coastline` polygonizer (`tools/station-refs/lib/coastline.mjs`, 92 ways → 11 water polygons) and raw OSM segment left/right orientation (land left, water right) proves:

- Issue #611 raw point `(63.2333, -41.4833)`: **WATER**, `567.0 m` offshore in the Skjoldungen fjord (`DEM 30.9 m`).
- Amber geojson start `(63.2359, -41.4711)`: dry land, `105.7 m` inland, `DEM 78.5 m`, `240 m` span `40.9 m`.
- **Locked Saqqisikuik terrace `(63.2200, -41.4000)`**: **dry land**, `177 m` inland, glacier-free, `DEM 60.1 m`, `240 m` span **`15.9 m`** (`[56.0..72.0 m]`), `216 m` platform span `4.4 m` at bearing `45.0°`, `PolarForecourt` mean `61.4 m` (span `0.9 m`), `97.2 m` clear of the nearest mapped ruin.

## Road connections & station kit reuse

- **Read-only GLB reuse:** `src/world/polar/greenlandStationConfig.ts` binds `public/models/world/greenland_station_kit.glb` (`PolarStation`, `PolarSpan`, `PolarForecourt`) with zero modifications to any GLB or texture:
  - `skjoldungen-halt`: `CoastalEnamel` fjord red `#B9382D` (high-visibility unmanned coastal halt). No mapped roads exist in the Geofabrik extract around Skjoldungen (`0` highways within `±15 km`).
  - `tasiilaq`: `CoastalEnamel` fjord blue `#287F99` (per `docs/landscape/greenland-elevated-station.md`). Connects the elevated station parking forecourt to mapped paved secondary town street **[Ujuaap Aqq.](https://www.openstreetmap.org/way/879479954)** at `(65.6134687, -37.6333927)` (`490.9 m` NE of the preserved `(65.61, -37.64)` route anchor, beside Kong Oscar Havn).
- **Colorful Greenland houses:** `TOWN_LOOKS.greenland_clapboard` in `src/world/stations/townLooks.ts` uses painted Nordic clapboard hues matching the Greenland station kit: fjord red `#B9382D`, ochre `#E89D1C`, cobalt `#245EAA`, fjord blue/teal `#287F99`, moss `#50816B`, and white `#F2EFE9`. Tasiilaq maps `1,050` buildings (`201` road ways, `0` with `building:colour` tags) inside the `±10 km` extract.
- Note: `docs/landscape/greenland-station-access.geojson` is intentionally left untouched so existing `greenlandStation.test.ts` assertions on the provisional amber landing record stay green until the network-wide station-access pass updates it.

## High-Arctic climate & vegetation

Both `skjoldungen-halt` and `tasiilaq` use the new `greenland-arctic` profile in `src/world/GlobalRailNetwork.ts` while retaining **`region: 'north-atlantic'`**:

- `treeDensity: 0`, `landformAffinity.woodland: 0`, `landformAffinity.riverForest: 0` (zero trees, zero temperate broadleaf species such as `silver-birch` or `autumn-maple`).
- `janMeanC: -6.8°C` (Tasiilaq) / `-5.8°C` (Skjoldungen), `julMeanC: 6.5°C` / `5.5°C`, `normalsElevM: 20 m`.
- `snowTendency: 0.86`, `frozenWater: 0.72`, `auroraFactor: 0.92`, `weatherWeights: { clear: 0.28, mist: 0.28, rain: 0.10, snow: 0.34 }`.
- Scape cover codes contain `0.0%` forest, `0.0%` houses, and `7.3%` fjord/sea water (`<= 1.0 m` DEM) along the outer calving-glacier coast (past `Halvdan Fjord`, `Dragsfjord`, `Sigyn Gletsjer`, `Gerd`/`Ydun Gletsjer`, `Otte Krumpen Fjord`, `Umiivik`, `Igtip Kangertiva`, `Ikertivaq`, `Ikerasarssik Channel`, and `Kap Tycho Brahe`).

## Line length, profile & lazy module sizes

Generated by `tools/station-refs/skjoldungen.py` (`tools/station-refs/lines/skjoldungen-tasiilaq.json`):

- **Geodesic:** `321.17 km` (Issue #611 target: `322.7 km`).
- **Coastal rail alignment:** **`398.724 km`** (`3,989` samples @ `100 m`; Issue #611 estimate: `371 km`).
- **Estimated DEM ground:** `min 0.0 m`, `median 116.0 m`, `max 957.6 m`.
- **Estimated rail profile:** `start 70.1 m`, `end 124.5 m`, `min 56.9 m`, `max 375.9 m` (below `520 m` cap), **peak grade `18.00‰`**.
- **Structures (DEM-derived estimates):** `42` headland tunnels (`113.80 km`), `51` fjord/valley viaducts (`225.80 km`), `59.12 km` open coastal granite terrace.
- **Lazy modules under `src/generated/lines/skjoldungen-tasiilaq/`:**

| File | Raw | Gzip (lvl 9) |
| --- | ---: | ---: |
| `bends.ts` | `13,014 B` | `3,061 B` |
| `crossings.ts` | `404 B` | `306 B` |
| `profile.ts` | `15,695 B` | `3,160 B` |
| `roads.ts` | `321 B` | `268 B` |
| `scape.ts` | `207,782 B` | `82,220 B` |
| `towns.ts` | `358 B` | `282 B` |
| **Total** | **`237,574 B`** | **`89,297 B`** |

- **Station pack sizes:** Not baked in this CPU-only Draft PR (do not run global `bake.mjs`; scoped station pack bake requires `tasiilaq` and `skjoldungen-halt` hero/kit integration during the verifier round).

## CPU blockers & verifier handoff

- **Closed-leg strict comparison:** `runLeg.mjs skjoldungen-tasiilaq --base origin/main` requires open stations (`openStations.ts`). Both stations remain closed in this draft.
- **Existing `tasiilaq` datum gap:** `main` lists `tasiilaq.elevM = 18` while the AWS Terrarium z12 DEM at `(65.61, -37.64)` reads `127.2 m` (and `79.1 m` at the `Ujuaap Aqq.` forecourt `(65.6135, -37.6336)`). Reconcile the elevated viaduct height into Tasiilaq and confirm the `490.9 m` forecourt-to-`Ujuaap Aqq.` connector ramp during the visual/station-pack round.
- **High viaduct / tunnel ratio:** `225.80 km` of DEM-estimated viaducts reflects the `22 m` bank-clearance threshold across rugged coastal fjords; refine individual fjord spans and calving-ice-tongue viewpoints during round 3.
- **Runtime placement of `greenland_station_kit.glb`:** `greenlandStationConfig.ts` prepares the metadata; mounting the three GLB roots (`PolarStation`, `PolarSpan`, `PolarForecourt`) with per-instance `CoastalEnamel` tinting and running scoped station-pack bakes + WebGPU 4-quadrant visual gate (noon/dusk/night + moving interior/window) remain for the verifier round.
- **Pre-existing/shared files left untouched:** No version bump (`2.4.42.88`), no GLB/texture changes, no changes to PR #969 (`DavisCrossing.ts`), Boston, Track B, Wave 1, or Wave 2 files.
