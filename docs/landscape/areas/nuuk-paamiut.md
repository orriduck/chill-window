# Nuuk to Paamiut · SW Greenland Coast

[Polar Corridor #611](https://github.com/orriduck/chill-window/issues/611) Option B, Wave A #2. CPU implementation draft, 2027-01-02. Both stations stay **closed/provisional**. `nuuk-greenland` keeps its existing anchor and `SCENERY_LOOP_M` byte-identically; `paamiut` is inserted ahead of `tasiilaq` so `paamiut -> qaqortoq` can share this locked east anchor directly.

## Sources

- **OSM coastline, streets, buildings, harbour, airport**: © OpenStreetMap contributors (ODbL 1.0) via Geofabrik Greenland (`greenland-latest.osm.pbf`, dated `2027-01-01T21:22:00Z`).
- **Elevation**: Copernicus GLO-90 MSL (via Open-Meteo Elevation API) for mean-sea-level station datums; **AWS Terrain Tiles Terrarium `z11`** (`45` tiles, ArcticDEM-to-MSL calibrated) for the full `311.216 km` coastal spline (`profile` + `segments` added in Reverse Refinement #5).
  - **`paamiut`:** `z11` ocean mode `+31.62 m` (PR #986, local `z11 (741,571)` `+29.53 m`, `z12` `+27.53 m`); `z11` train front `63.62 m - 31.62 m = 32.00 m MSL` (exact match to Copernicus `22.0 m` pad / `32.0 m` rail; inland `+44.38 m` peak on `14-5931-4570` is not ocean). `public/stations/paamiut.terrain.json` re-datumed from raw `baseM = 62.9 m` to **`baseM = 32.0 m` MSL** (`center = 0.0 m`), clamping all **`8,814`** seabed bathymetry cliffs (`< -2 m`) cleanly to `-2.0 m` MSL.
  - **`nuuk-greenland` (for PR #982 alignment):** `z11 (729,543)` and `z12 (1459,1087)` ocean peaks both read **`+25.69 m`** (`lat 64.0–64.5°N` band median `+25.01 m`, `BGGH` airport `108.45 m - 86 m = +22.45 m`). Subtracting `+25.69 m` puts `nuuk-greenland` anchor `(64.18, -51.72)` at `18.0 m` (`z14`) / `21.7 m` (`z12`) / `19.2 m` (`z11`) MSL — consistent with preserved `main` `railElevM = +24.0 m` MSL.
- **Elevated station kit (read-only)**: `public/models/world/greenland_station_kit.glb` (PR #954/#967, SHA-256 prefix `03528f00`, unmodified).
- **Proposed access reference**: [docs/landscape/greenland-station-access.geojson](../greenland-station-access.geojson).

## Shared Anchors

| Station ID | Role | WGS84 Hall / Anchor (lat, lon) | Train Front (+94 m) | True Bearing | Rail Datum (MSL) | Graded Pad (MSL) | Platform Side | IANA / Std Offset |
| --- | --- | --- | --- | ---: | ---: | ---: | --- | --- |
| `nuuk-greenland` | West (preserved) | `64.1800000, -51.7200000` | — | existing | `+24.0 m` | — | left (`+1`) | `America/Nuuk` (UTC−2) |
| `paamiut` | East (locked) | `61.9941610, -49.6513960` | `61.9934685, -49.6503634` | `145.0°` | `+32.0 m` | `+22.0 m` | right (`-1`) | `America/Nuuk` (UTC−2) |

Downstream invariants preserved:
- `SCENERY_LOOP_M`: **`44,770,521 m`** (unchanged)
- `nuuk-greenland -> paamiut` `sceneryStartS`: **`39,859,424 m`** (unchanged)
- `tasiilaq` `sceneryStartS`: **`40,649,905 m`** (pinned so downstream seeds stay unchanged)
- Platform parity: `nuuk-greenland` = `+1`, `paamiut` = `-1`, `tasiilaq` through `basel-sbb` unchanged (`TASIILAQ_PARITY_SHIFT`).

### Paamiut Site Clearance Survey

Hall-centred dry bedrock terrace east of Paamiut town, parallel to the SW town-facing slope and clear of all mapped buildings, water, harbour, cemetery, and `Mittarfik Paamiut` (`BGPT`) runway `17/35`:

| Nearest mapped feature | OSM way | Clearance |
| --- | --- | ---: |
| Coastline | `way/24631667` | `716.5 m` (at base terrace; dry bedrock) |
| Inland water | `way/195787076` | `831.2 m` |
| Harbour / pier | `way/189061205` | `1,038.1 m` |
| Airport (`Mittarfik Paamiut`, BGPT) | `way/182081203` | `2,131.2 m` |
| Runway `17/35` | `way/116424321` | `2,205.0 m` |
| Nearest building | `way/195795260` | `82.1 m` (`0` hits in full station + forecourt envelope) |
| Nearest town street (`Qipoqqaq Aqq.`) | `way/182082469` | `58.9 m` |
| Cemetery | `way/182081578` | `620.3 m` |

Terrain elevations (Copernicus GLO-90 MSL) along the `216 m` platform and forecourt: rear (`-94 m`) `25.0 m`, hall (`0 m`) `26.0 m`, front (`+94 m`) `30.0 m`, forecourt exit `23.0 m`, `Qipoqqaq Aqq.` join `20.0–23.0 m`. Rail head sits at `+32.0 m` MSL (`+10.0 m` above the `+22.0 m` MSL graded pad, matching `greenland_station_kit.glb`'s nominal `Y = -10 m` ground offset).

## Elevated Station Reuse & Town Road Connection

- `src/world/greenland/GreenlandStationMount.ts` mounts `public/models/world/greenland_station_kit.glb` read-only with **only** `CoastalEnamel` cloned to **Paamiut · moss `#50816B`**, `PolarForecourt` rotated `180°` onto the town-facing SW side (`forecourtSide: -1`), and `4` modular `24 m` twin-pier `PolarSpan` viaduct units per side (`Z = ±120, ±144, ±168, ±192 m`).
- Note: the original `#954` sketch in `docs/landscape/greenland-station-access.geojson` points at `Orthorssuup Aqq.` (`61.9944, -49.6678`) in the dense historic town grid (89 building collisions inside a `260 m × 60 m` pad). The locked in-game station shifts east to the open shelf beside `Qipoqqaq Aqq.` (`OSM way/182082469`, which leads straight into `Augo Lyngip Aqqutaa` → `Kirkegårdsvej Aqq.` → `Orthorssuup Aqq.`).
- `buildPaamiutAccessRoadLocal()` emits a paved 2-lane connector in `StationKitGeometry.ts` running directly from the rotated `PolarForecourt` driveway exit `[-26.32, -35.9]` (`61.994162°N, -49.652241°E`) to the mapped bend of `Qipoqqaq Aqq.` `[34.87, -63.61]` (`61.993576°N, -49.652011°E`), ~`70 m` across open level rock — no isolated parking lot island.

## High-Arctic Climate & Colorful Town Architecture

- **Climate (`BiomeRegistry.ts`, `ForestLodSystem.ts`, `GroundCoverRing.ts`, `BladeGrassField.ts`)**: for all stations with `country === 'Greenland'`, `snowCover >= 0.88`, `frozenLake >= 0.72`, `autumnWeight = 0.02`, `treeDensity = 0`, `treeSpecies = [['tundra-pine', 1]]` (no `silver-birch` or `autumn-maple`), mapped/kit/field-row broadleaf tree planting skipped, and lush green grass/lawn tufts suppressed. `StationKitGeometry.ts` also skips green pitch/playground turf accents for Greenland stops.
- **Colorful Greenland town houses (`townLooks.ts`, `StationKitGeometry.ts`)**: `TOWN_LOOKS.greenland` and `GREENLAND_CLAPBOARD_HEX` provide authentic Nordic clapboard hues — fjord red (`#B9382D`), ochre (`#E89D1C`), cobalt (`#245EAA`), sea teal (`#287F99`), off-white (`#E5E2DA`), moss (`#50816B`), oxide red (`#9C3B2E`), warm yellow (`#D99E2B`) — under dark gabled slate/metal roofs (`#2F343A`, `#3B4148`, `#454C54`, `#5C342E`, `#262B30`).

## Corridor Length & Artifacts

- **Route**: `nuuk-greenland -> paamiut` fictional SW Greenland coastal fjord & pack-ice corridor (`tools/station-refs/lines/nuuk-greenland-paamiut.json`, `tools/station-refs/rideWays.json`, `src/generated/legLines.ts`, `src/generated/mapNames.ts`).
- **Length**: `306,681 m` runtime `wilderness-overland` formula (`264.38 km` straight Haversine × `1.16` sinuosity); `308,097 m` polyline across the 20 coastal fjord waypoints; **`311,216 m` Catmull-Rom `500 m`-sampled `z11` alignment** (`624` samples, `nuuk` → Ameralik Fjord → Buksefjorden → Grædefjord → Qeqertarsuatsiaat → Bjørnesund → Frederikshåb Isblink → Avigait → Kuannersooq Fjord → `paamiut`).
- **Refined `z11` coastal-bench profile & structures (Reverse Refinement #5):**
  - Rail MSL: `start 24.00 m` (Nuuk) → `end 32.00 m` (Paamiut), range `18.02 .. 58.00 m` MSL, level station pads at both ends.
  - Peak grade: **`10.84‰`** (`<= 18.0‰` limit); max grade jump / `500 m`: **`3.94‰`** (equiv `|d2| = 7.9 cm/100m²`).
  - Segments (`102` contiguous, `gorgeCarve: false`): **`32` tunnels (`200.00 km`, `64.26%`)**, **`32` viaducts (`66.00 km`, `21.21%`)**, **`38` open coastal terraces (`45.22 km`, `14.53%`)**, fjord water `17.0%` (`minSeaClr = 16.65 m`).
  - Self-checks: **`0`** tunnel–viaduct overlaps, **`0/32`** tunnel portals `< 8 m` cover (start min `+15.4 m`, end min `+15.2 m`), **`0`** buried `> 14 m` outside tunnels, **`0`** airborne `> 18 m` outside viaducts, **`0`** sea/shore outside structures, **`0`** bathymetry pits `< 0 m`.
- **Station reference artifacts**:
  - `docs/landscape/stations/osm/paamiut.json`: `87 KB` (`89` Ring A, `429` Ring B, `518` total buildings, `14.3 km` roads)
  - `docs/landscape/stations/streets/paamiut.json`: `13 KB` (`75` ways, `74` junctions, `4` joins, `47` ends)
  - `docs/landscape/stations/maps/paamiut.png`: `9 KB`
  - `public/stations/paamiut.json`: `71,161 B` (`75` roads, `89` Ring A, `429` Ring B)
  - `public/stations/paamiut.terrain.json`: `121 × 121`, `cellM = 150`, re-datumed to **`baseM = 32.0 m` MSL** (`center = 0.0 m`, `min = -2.0 m` MSL, `max = 647.4 m` MSL, **`0`** bathymetry cliffs `< -2 m`, down from `8,814`)
- **Single-station baked pack (temp bake verification, not committed)**:
  - Hash `4e30eaaba4b2`
  - `kit.json`: `36,410 B` raw (`13,117 B` gz)
  - `manifest.json`: `429 B` raw (`220 B` gz)
  - `scene.glb`: `132,804 B` raw (`76,803 B` gz)
  - `terrain.bin`: `29,282 B` raw (`21,718 B` gz)
  - **Total**: **`198,925 B` (`194.3 KB`) raw, `111,858 B` (`109.2 KB`) gz** (well within `<= 8 MB` raw / `<= 3 MB` gzip CI budgets).

## CPU Blockers & Verifier Handoff

- **No GPU / WebGPU / Playwright captures run** (CPU-only `[impl-only]` Draft PR).
- **Stations remain closed**: `nuuk-greenland` and `paamiut` are omitted from `OPEN_SECTIONS`; no version bump performed.
- **Verifier handoff before opening**:
  1. Wire `mountGreenlandStation()` into `StationBuilder.ts` (avoided here to prevent conflicts with open PR #969).
  2. Survey and build the full coastal `profile.ts`/`bends.ts`/`scape.ts` fjord bridge/pack-ice alignment (noting `nuukLeg2` viaduct assertion in `globalNetworkAndClimate.test.ts` once `nuuk-greenland` gains a departure profile).
  3. Capture sequential WebGPU tri-light views of Paamiut station (`PolarStation` moss enamel, `PolarForecourt` → `Qipoqqaq Aqq.` grade join, colorful clapboard houses, treeless snow/granite tundra with zero green lawn artifacts) and run `verify:release`.
  4. `paamiut -> qaqortoq` worker should reuse `paamiut` anchor `61.9941610, -49.6513960`, true heading `145.0°`, rail datum `+32.0 m` MSL, pad `+22.0 m` MSL.
  5. Note: `tools/station-packs/bake.mjs` does not currently parse `--only` on the CLI, so verifying the bake into a temp dir also baked the other 71 packs (all succeeded, exit 0; temp directory removed before finishing).
