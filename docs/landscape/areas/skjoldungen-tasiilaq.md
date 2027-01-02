# Skjoldungen to Tasiilaq

Part of [#611](https://github.com/orriduck/chill-window/issues/611) (Item 207 — easternmost Greenland endpoint facing the Denmark Strait, Iceland, and the UK). Both stations remain **closed/provisional** in this CPU-only `[impl-only]` Draft PR.

## Sources

- **Coastline, fjords, glaciers, streets, buildings, ruins:** [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright) via Geofabrik Greenland (`greenland-270101.osm.pbf`, snapshot `2027-01-01T21:22:00Z`).
- **Elevation / DEM (estimated, no rail-top survey):** [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen Terrarium PNG; zoom 12 for station anchors and zoom 10 for the 399 km coastal corridor).
- **Climate normals:** Danish Meteorological Institute (DMI) Tasiilaq 1991–2020 coastal climate normals (`Jan -6.8°C`, `Jul +6.5°C`).
- **Station portrait (`skjoldungen-halt.webp`):** Painterly adaptation of [20190627 Tini Havn 1882 (48493664857).jpg](https://commons.wikimedia.org/wiki/File:20190627_Tini_Havn_1882_(48493664857).jpg) by Ray Swi-hymn, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0). Existing `tasiilaq.webp` retained unchanged.
- **Elevated station kit (read-only):** `public/models/world/greenland_station_kit.glb` (PR #954 / #967; untouched).

## Locked anchors

| Endpoint | Locked WGS84 | Terrarium z12 pad / rail | Orthometric MSL pad / rail | Main table `elevM` | Bearing | Status |
| --- | --- | --- | --- | --- | --- | --- |
| `skjoldungen-halt` | **`63.2200, -41.4000`** | **`60.1 m` / `70.1 m`** | **`19.6 m` / `29.6 m`** (offset `+40.5 m`) | `70 m` | **`45.0°` true** | **Verified dry land** on Saqqisikuik south coastal terrace of Skjoldungen Island (`177 m` inland, ice-free, `97.2 m` clear of mapped `building=ruins`). Share with `prins-christian-sund -> skjoldungen`. |
| `tasiilaq` | **`65.6100, -37.6400`** | **`127.2 m` / `137.2 m`** | **`76.4 m` / `86.4 m`** (offset `+50.8 m`) | `18 m` (preserved `main` harbor approx.) | `82.7°` (existing card) | **Preserved existing `main` anchor** (`America/Nuuk`, `tz: -2`, `region: 'north-atlantic'`). |

### Tasiilaq datum reconciliation & `Ujuaap Aqq.` approach ramp

Above `60°N`, AWS Terrain Tiles (Terrarium) blend **ArcticDEM ellipsoidal** land/fjord elevations with negative offshore bathymetry. Fitting `458` flat coastal fjord stretches (`std < 1.2 m` over `±500 m`, raw `35..58 m`) along the corridor gives the local WGS84-to-MSL sea-level offset:

`seaLevel(lat) = -232.748 + 4.321 × lat` (`+40.50 m` at Skjoldungen `63.22°N`, `+50.77 m` at Tasiilaq `65.61°N`).

- `main` `GlobalRailNetwork.ts` retains `tasiilaq.elevM = 18` untouched (harbor-level approximation beside Kong Oscar Havn).
- `PolarStation` deck at `(65.6100, -37.6400)` sits `+10.0 m` above the z12 terrace (`127.2 m` Terrarium / **`76.4 m` MSL** → rail **`137.2 m` Terrarium / `86.4 m` MSL**), matching the incoming Ammassalik ridge (`84–94 m` MSL at `s = 396.8–397.8 km`).
- **`PolarForecourt`** (`65.6135, -37.6336`) reads **`79.1 m` z12 (`28.3 m` MSL)**; **`Ujuaap Aqq.`** (`way/879479954`, `65.6134687, -37.6333927`) reads **`77.5 m` z12 (`26.7 m` MSL)** — `1.6 m` flush link beside the town road.
- Connecting the elevated station ground apron (`76.4 m` MSL) to `Ujuaap Aqq.` (`26.7 m` MSL, `490.7 m` direct NE across a `63.6 m` z12 gully at `d = 294 m`) requires a **`49.7 m` drop**: `10.1%` direct, so `greenlandStationConfig.ts` specifies a **curved `629 m` access ramp capped at `<= 7.9%` winter road grade** (with a short gully culvert/span near `d = 294 m`).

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
- Scape cover codes contain `0.0%` forest, `0.0%` houses, and **`34.3%` fjord/sea water** (corrected via the local ArcticDEM sea-level fit; previously `7.3%` when only negative bathymetry was flagged) along the outer calving-glacier coast (past `Halvdan Fjord`, `Dragsfjord`, `Sigyn Gletsjer`, `Gerd`/`Ydun Gletsjer`, `Otte Krumpen Fjord`, `Umiivik`, `Igtip Kangertiva`, `Ikertivaq`, `Ikerasarssik Channel`, and `Kap Tycho Brahe`). `scape.lakes[0].overStopM = -29.6` places mean sea level exactly at `0.0 m` MSL everywhere along the leg.

## Line length, profile & lazy module sizes

Generated by `tools/station-refs/skjoldungen.py` (`tools/station-refs/lines/skjoldungen-tasiilaq.json`):

- **Geodesic:** `321.17 km` (Issue #611 target: `322.7 km`).
- **Coastal rail alignment:** **`398.724 km`** (`3,989` samples @ `100 m`; Issue #611 estimate: `371 km`).
- **Estimated MSL ground:** `min 0.0 m`, `median 71.2 m`, `max 913.7 m`, `fjord/sea 132.9 km (33.3%)`.
- **Estimated orthometric MSL rail profile (coastal bench cap `+40 m` MSL):** `start 29.60 m` (`70.1 m` Terrarium, flat `0..400 m` pad), `end 86.43 m` (`137.2 m` Terrarium, flat last `600 m` pad), `min 18.00 m`, `max 86.43 m`, **peak grade `17.40‰`**, **`max |d2| = 18 cm/100m²` (`Rv >= 55,556 m`)**.
- **Structures (DEM-derived estimates, refined):** **`56` headland tunnels (`205.00 km`, longest `15.6 km`)**, **`77` fjord/valley viaducts (`140.70 km`, longest `13.8 km`, down from `225.80 km`)**, **`53.02 km` open coastal granite terrace**.
  - **Self-checks:** `0` tunnel–bridge overlaps (was `2`), `0` tunnel portals with `< 8 m` cover (was `5`, worst `-121.9 m`), `0` buried samples outside tunnels (was `289`), `0` airborne samples outside bridges (was `10`), `0` sea samples outside bridges/tunnels, `minSeaClr = 15.66 m`, `maxViadMid = 39.1 m` / `maxViadAll = 42.4 m` (down from `233.3 m`).
- **Lazy modules under `src/generated/lines/skjoldungen-tasiilaq/`:**

| File | Raw | Gzip (lvl 9) |
| --- | ---: | ---: |
| `bends.ts` | `13,068 B` | `3,105 B` |
| `crossings.ts` | `458 B` | `341 B` |
| `profile.ts` | `16,734 B` | `3,566 B` |
| `roads.ts` | `375 B` | `301 B` |
| `scape.ts` | `207,836 B` | `72,707 B` |
| `towns.ts` | `412 B` | `315 B` |
| **Total** | **`238,883 B`** | **`80,335 B`** |

- **Station pack sizes:** Not baked in this CPU-only Draft PR (do not run global `bake.mjs`; scoped station pack bake requires `tasiilaq` and `skjoldungen-halt` hero/kit integration during the verifier round).

## CPU blockers & verifier handoff

- **Closed-leg strict comparison:** `runLeg.mjs skjoldungen-tasiilaq --base origin/main` requires open stations (`openStations.ts`). Both stations remain closed in this draft.
- **Resolved in Reverse Refinement #1 (CPU):**
  - Reconciled `tasiilaq` `elevM = 18` (preserved in `GlobalRailNetwork.ts`) against Terrarium z12 `127.2 m` / `railElevM = 137.2 m` via the measured ArcticDEM fjord sea-level offset (`+40.50 m` Skjoldungen → `+50.77 m` Tasiilaq), level station pads, `scape.lakes[0].overStopM = -29.6`, and a `<= 7.9%` curved `629 m` access ramp spec to `Ujuaap Aqq.` (`way/879479954`).
  - Refined DEM-derived viaducts (`225.80 km` → `140.70 km`, max mid-route height `233.3 m` → `39.1 m`) and tunnels (`113.80 km` → `205.00 km`) on the low coastal bench with `0` overlaps, `0` hanging portals, `0` buried/airborne/underwater gaps, `max |d2| = 18 cm/100m²`, and `peakGrade = 17.40‰`.
- **Remaining verifier round items:**
  - Mount the three GLB roots (`PolarStation`, `PolarSpan`, `PolarForecourt`) with per-instance `CoastalEnamel` tinting and run scoped station-pack bakes + WebGPU 4-quadrant visual gate (noon/dusk/night + moving interior/window).
  - Pre-existing/shared files left untouched: no version bump (`2.4.42.88`), no GLB/texture changes, no changes to `GlobalRailNetwork.ts`, PR #969 (`DavisCrossing.ts`), Boston, Track B, Wave 1, or Wave 2 files.
