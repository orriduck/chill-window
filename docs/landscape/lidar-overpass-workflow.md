# LiDAR Overpass & Underpass Audit Workflow

Reusable workflow for replacing bare-earth DEM bridge-height clamps (`DECK_MIN_M = 6.75 m`, `UNDER_CLEAR_M = 5.0 m`) with real LiDAR elevations across any corridor.

## Why bare-earth DEMs get overpasses wrong

`tools/station-refs/portland/crossings.py` and `tools/station-refs/legcrossings.py` sample bare-earth DEMs (`3DEP`, `Terrarium`, etc.). Bare-earth terrain drops bridge decks entirely, so:

- Multi-level stacked viaducts (e.g. I-93 in Somerville/Charlestown, I-295 in Portland) get flattened to **`+6.8 m`**.
- High highway crossings and ramps sit **`2–14 m` too low**.
- Deep underpasses stay clamped to **`-5.0 m`**.

Only `boston-south` runs `tools/station-refs/roadlevels.py` directly on ASPRS class 17 point clouds. For every other corridor, use `tools/station-refs/lidarBridgeAudit.py` + a reproducible per-corridor patcher.

## 1. Streamed in-memory audit (`lidarBridgeAudit.py`)

`tools/station-refs/lidarBridgeAudit.py` streams USGS 3DEP EPT tiles **directly in memory** via `io.BytesIO` with LRU tile eviction (no gigabyte disk dumps) and compares real elevations against current in-game `CrossingData` heights.

### Provider fallback order

1. **ASPRS `c17` (bridge deck)** — preferred whenever at least 15 `c17` points fall inside the crossing's rotated deck rectangle. (Used across `MA_CentralEastern_1_2021`.)
2. **Deck-masked `c1` (unclassified)** — fallback when `c17` is absent (e.g. `NH_Coastal_1_2019`, `ME_SouthCoastal_1_2020`). Points are masked strictly inside the crossing's rotated road-deck rectangle (`along <= ±8 m`, `across <= half_m - 0.5 m`) so roadside tree canopies cannot inflate deck elevations. For overpasses, ground clutter `<= rail_m + 3.0 m` is dropped.
3. **NRCan HRDEM 1 m COG (`lidarHrdemAudit.py`)** — used for Canadian corridors (Pilot 2: `saint-georges-qc-quebec-city`). Streams `DSM` and `DTM` Cloud Optimized GeoTIFFs directly in memory via GDAL `/vsicurl/` (`hrdem-mosaic-1m` / `9_3-mosaic-1m`), masks `DSM − DTM` strictly inside each crossing's rotated road/bridge deck rectangle (avoiding tree canopy inflation), and emits the exact same JSON + Markdown report contract (`method: "dsm_dtm"`).

### Usage

USGS 3DEP EPT (`boston-portland` and US corridors):

```bash
uv run tools/station-refs/lidarBridgeAudit.py \
  --manifest /tmp/cw-lidar/sites.json \
  --workers 10 \
  --json /tmp/cw-lidar/audit-before.json \
  --md /tmp/cw-lidar/audit-before.md
```

NRCan HRDEM 1 m COG (`saint-georges-qc-quebec-city` and Canadian corridors):

```bash
uv run tools/station-refs/lidarHrdemAudit.py \
  --manifest /tmp/cw-lidar-p2-verify/sites.json \
  --json /tmp/cw-lidar-p2-verify/audit-before.json \
  --md /tmp/cw-lidar-p2-verify/audit-before.md
```

Single-site ad-hoc check:

```bash
uv run tools/station-refs/lidarBridgeAudit.py \
  --site "Malden Center" --km 16.17 \
  --lat 42.427317 --lon -71.073972 \
  --kind under --game-height -5.00 \
  --dataset MA_CentralEastern_1_2021
```

## 2. Shared JSON report contract

Every provider writes `{ "title": "...", "results": [ ... ] }` where each entry contains:

| Field | Description |
| --- | --- |
| `site` | Human-readable crossing identifier |
| `km` | Route distance (km) |
| `lidar_dataset` | Source dataset id (e.g. `MA_CentralEastern_1_2021`, `NH_Coastal_1_2019`, `ME_SouthCoastal_1_2020`, `hrdem-mosaic-1m`) |
| `method` | `c17`, `c1_masked`, `dsm_dtm`, or `none` |
| `n_points` | Number of deck return points used |
| `iqr_m` | Interquartile range (`p75 - p25`, metres) — flatness confidence metric |
| `clusters_m` | Vertical deck clusters (2.2 m gap threshold) to separate stacked multi-level viaducts |
| `real_height_m` | Real height relative to `rail_m` (for `over`, positive) or clearance below deck relative to `ground_p10` (for `under`, negative) |
| `game_height_m` | Current in-game crossing midpoint height (m) |
| `delta_m` | `game_height_m - real_height_m` |
| `status` | `ok` (`|delta| <= 0.5 m`), `warn` (`0.5 < |delta| <= 1.5 m`), `error` (`|delta| > 1.5 m`), or `no_lidar` |

## 3. Safe patching gates

When applying audited heights back to a corridor's `Crossings.ts` (e.g. `tools/station-refs/portland/applyLidarHeights.mjs`):

1. Only patch crossings with `|delta_m| > 0.75 m`.
2. Require high confidence:
   - `c17`: `n_points >= 30`, `iqr_m <= 1.5 m`.
   - `c1_masked`: `n_points >= 25`, `iqr_m <= 1.2 m` (strict flatness gate rejects tree canopies).
   - `dsm_dtm`: `n_points >= 15`, `iqr_m <= 1.5 m` (strict road/bridge deck rectangle mask rejects tree canopies).
3. Shape the height delta smoothly along the crossing polyline (preserving endpoint ground tie-ins for bridges that drop back to grade, and keeping continuous deck offsets for flat viaducts/ramps).
4. Re-encode cleanly with `int8` step validation (`|dh| <= 12.7 m` per step).

## 4. Verification gates

1. `npm run typecheck`
2. `npm run docs:check`
3. Locked build & budget check (`lockf -t 600 /tmp/chill-window-bake.lock npx vite build && npm run check:budgets`) — keep Shared boot flat (`11.46 / 20.00 MB`).
4. Relevant unit tests with `--maxWorkers=1`.
5. `node tools/station-refs/runLeg.mjs <leg> --jobs 1 --base origin/main` — **`P0` stays `0`, zero worsened P0s**.
6. Re-run `lidarBridgeAudit.py` with updated `game_height_m` values to confirm `delta_m` drops into `ok` across patched crossings.
7. Matched `1280×800` WebGPU before/after screenshots behind `/tmp/chill-window-gpu.lock`.
8. Clean any temporary cache files and remove temporary `node_modules` symlinks before pushing.
