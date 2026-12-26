# Asset classes and loading

`npm run check:budgets` measures both classes and fails above a cap (`scripts/ci/check-asset-classes.mjs`).

| Class | What | When it downloads | Cap |
| --- | --- | --- | --- |
| Shared (boot) | Default Giruno train, shared cabin furniture/props, trees, universal world/station models (`wave: 1 \| 2`), and boot KTX2 PBR, ground, and foliage textures | At the first load, behind the progress bar | 20 MB |
| On-demand train fleet | Non-Giruno national rolling-stock exteriors & train-specific interiors (`wave: 'train'`) | Only when that train type is selected or spawns | 12 MB |
| On-demand regional & horizons | Region-scoped models (`wave: 'region'`, `public/models/regions/`) and horizon/skyline KTX2 panoramas (`public/textures/horizons/`, `public/textures/regions/`) | Near their region via `RegionAssetStreamer` / `WorldStreamer` | 4 MB |
| Leg | Used by one leg or its stations: landmark models, station packs, station pictures, line data | One leg ahead of the train | 40 MB for each leg |

The first script keeps its own limit (550 KB gzip), and the frame rate rules do not change. One station
pack has at most 8 MB raw and 3 MB gzip (`check:packs`). Regions and station models keep their smaller limits
(`check:regions`, `check:station-heroes`).

## What is counted

Bytes as the live site sends them. Cloudflare compresses JSON and JS; the check uses gzip for these. It sends GLB, WebP,
KTX2, PNG and `.bin` files as they are, so these count at file size.

- A leg counts both of its stations, so a station between two legs counts in each.
- The three legs from Boston to Brunswick share one folder (`src/world/boston/portland`). Each counts all of it.
- Horizon bands and region-scoped models count in the On-demand regional & horizons class, never at the first load.
- Non-Giruno national rolling-stock models (`wave: 'train'`) count in the On-demand train fleet class and download only when selected or spawned.
- Fonts, the About page and code outside the first script are in no class. The check prints the files it can measure.

## How a leg downloads

`src/world/legDownload.ts` handles the leg that starts at the next stop. It starts when the train leaves the stop before,
so the slow exit, the run and the dwell all give it time. At the start of a ride it starts at the platform.
A ride that continues between two stops also downloads the leg it is on.

1. The files go to the browser cache. The existing loaders take them from there near the place.
2. While the train stands, `StationMotion.waitsForLeg()` stops the countdown at 5 s and holds "Depart".
   The button fills like the bar of the start screen and shows the share of files that are here.
3. A failed file, or 45 s at the platform, lets the train go. A leg that failed on the way gets one more try at the
   platform. A station whose pack is still missing when the train comes near gets the simple platform and house.
4. Behind the train the loaders release the station packs (32 km), the houses of the line and the coast stations.

## Traps

- Add a new kind of leg file to `legFiles()` in `legDownload.ts` and to `check-asset-classes.mjs`. Else the train leaves
  without it, or the cap does not see it.
- Keep `legDownload.ts` out of the first script: only `WorldStreamer` imports it.
- Line data is code (`import()`). The browser keeps a loaded code file in memory until the page closes; only the decoded
  houses and streets are released.
- `keepRideCode` downloads the code of the ride in the background, because a deploy removes the old files. The houses,
  streets and station plans of the lines are not in it (`LINE_DATA` in `vite.config.ts`): only the current leg and the
  leg ahead load. A leg farther on can be gone after a deploy. The train then runs without its houses,
  and `LegTowns` tries again every 15 s.
- The cross-sections, crossings and rivers of all lines (`loadScapes`, about 310 KB) still load before the first
  terrain. The terrain reads them for every line (a river has a bed), and land that is built does not change later.
  A leg counts its own part. Without its rivers a line runs through dry land.
- Water and shores add no files. The code draws banks and stones, the plants use the shared birch map, and the water of
  a station is in its pack. A station without its pack has no city water; lakes, coasts and rivers of the line stay.
- The terminal of Boston South carries the rails, so it has no simple form.
- To see the wait, slow the network in the browser tools and clear the `chill-window-packs-v1` cache.

## Later: PWA

Not built yet. The plan: cache the shared assets at install, and leg assets when they are first fetched.
