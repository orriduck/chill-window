# Wave 5L Evidence — PR #935 (`brunswick-waterville-me` km 71.96)

## Root Cause
On `brunswick-waterville-me`, Station Hill Road (`cls=6`, `halfM=2.75`, dead-end stopping at `lat=14.5 m` right of rail) drops from the natural hillside (`r=29.0 m`, `+3.49 m`) into the railway bed edge (`r=14.5 m`, `-0.58 m`). That 14 m transition spiked to **38.4 %**, exceeding the `0.08 + 4/25 = 24 %` continuous-hillside check in `smoothLockedVerticalProfile` (`src/world/stations/StationKitGeometry.ts:2768`). As a result, `smoothLockedVerticalProfile` lifted `r=17.8 m` to **+5.24 m** over ground and plunged to the dead end at **57.8 %** (`P0`, `street-too-steep`).

Adding a 3-point `roadGrades` bench `[4, 12, 71945.0, 14.5, -0.3, 71954.5, 29.0, 2.7, 71969.0, 43.0, 5.1]` in `src/generated/lines/brunswick-waterville-me/crossings.ts` stays completely outside `BED_RIGHT_M` (`12.7 m`), restores `hillside = true`, and drops the steepest built `LegRoads` triangle from **57.8 %** to **17.6 %**.

## `runLeg.mjs brunswick-waterville-me --base origin/main`

| Level | At `origin/main` | Now | Added | Worsened | Gone |
| --- | ---: | ---: | ---: | ---: | ---: |
| P0 | 1 | 0 | 0 | 0 | 1 |
| P1 | 38 | 38 | 0 | 0 | 0 |
| P2 | 141 | 141 | 0 | 0 | 0 |

- Gone: `P0` `street-too-steep` `km 71.959, right=17 m` (`a street of class 6 climbs 58 %`, `size=3.32 m`, `deg=10.0`).
- Added: `[]`, Worsened: `[]`, Fresh: `[]`.
- Adjacent `P1 [needs-review]` `street-ends-at-line` at `km 71.959, right=15 m` left untouched: open USGS/NAIP imagery (and eye-only aerial inspection, not published here) confirm Station Hill Road genuinely terminates on the east side before the tracks with no crossing.

## Served HTML/JS SHA-256

- **BEFORE** (`bf92b383`):
  - `index.html`: `46b95efd97976d9a5ec046a9f4c4c96948e3db6c0c9f3adb90aa241bb9fb267c`
  - `/assets/index-BXfhUj4v.js`: `03b9882bfb4bf737d0d11ace4e92e918a0c57c5194980371166e1307241e1dd6`
- **AFTER** (`cfc0db83`):
  - `index.html`: `9410a702ce2a03e8c13d032d4dd8d10839f6b9e8881757ca48f5890d9c05ee34`
  - `/assets/index-DcCpw6CK.js`: `ca321bf9fcd5fc89802e24abc3664bc5bc5e651caccb48b699db46ed85fa42dd`

## 15 s Moving FPS (`km 71.90`, `seat` and `chase`, Apple Silicon Mac)

| Build | View | FPS | Worst s | p95 ms | p99 ms | Max ms | Hitches | Draws | M tris |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| BEFORE | seat | 45.02 | 44.52 | 33.4 | 33.4 | 33.5 | 0 | 252 | 2.2 |
| BEFORE | chase | 45.03 | 44.52 | 33.4 | 33.4 | 33.5 | 0 | 141 | 2.1 |
| AFTER | seat | 45.02 | 44.52 | 33.4 | 33.4 | 33.5 | 0 | 252 | 2.2 |
| AFTER | chase | 45.02 | 44.52 | 33.4 | 33.4 | 33.5 | 0 | 141 | 2.1 |

## Checks & Tests

- `npx vitest run src/__tests__/roads/brunswickWatervilleRoads.test.ts --maxWorkers=1`: 5/5 passed
- `npm run typecheck`: passed
- `npm run docs:check`: passed
- `npm run check:budgets`: passed
- `npm run check:release`: passed

## Independent Blind Review (`realistic/scripts/review.py`)

- Anonymous packet: `A.png` (`closeup_13`), `B.png` (`right_13`), `C.png` (`birdseye_13`) from AFTER build.
- Verdict: **`artificial CGI` (99 % confidence)** across `A.png`, `B.png`, `C.png`, and the set overall.
- Key ranked tells:
  1. Hollow, single-sided, open-ended retaining-wall road deck sitting ~2.0 m above unshadowed grass with no end-cap, back wall, underside, or stairs joining the house walkway (pre-existing shared-code behavior in `legRoads.ts`, outside this data-only PR).
  2. Thick, segmented black overhead cables without detailed insulators/sky wrap.
  3. Inconsistent shadow depth and missing contact AO under the deck, grass tufts, and boulder.
  4. Blurry tiled ground texture, sparse identical grass tufts, angular flat-card foliage, and unreflective river shoreline.
  5. Faceted polygonal road bends, flat-shaded house/track assets, and clinical digital optics.
- Attribution: Imagery in `guide-*.jpg` uses USGS / NAIP ImageryOnly (US Public Domain) and © OpenStreetMap contributors (ODbL 1.0). Zero `LOOK-ONLY` tiles published.
