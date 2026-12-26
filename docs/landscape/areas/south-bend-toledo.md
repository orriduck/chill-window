# South Bend to Toledo (Staged — Pending Leg 8 Merge)

South Bend lies 241,145 m west of Toledo along the Amtrak Lake Shore Limited / Norfolk Southern Chicago Line (`EPSG:32616`).
This branch (`feat/leg-toledo-southbend`) stages all isolated station hero, landmark GLB, and compiled corridor data assets **without** modifying any shared registries or manifests (`src/generated/lines/index.ts`, `src/world/openStations.ts`, `src/stations/stationSignage.ts`, `tools/station-refs/openLegGround.json`, `tools/station-refs/rideWays.json`, `tools/asset-studio/build-leg-landmarks.mjs`, etc.) so it merges cleanly after Leg 8 (`feat/leg-cleveland-toledo`).

## Staged Assets

### South Bend Station Hero GLB (Photo-Verified)
- `tools/asset-studio/blender/stations/south_bend.py`
- `docs/landscape/stations/arch/south-bend.arch.json`
- `public/stations/south-bend.hero.glb` — **38.2 KB meshopt / 8.5 KB gzip**, 2,176 tris, 12 draw calls, 23 sockets, 0 embedded images.
  - Passes `npm run check:station-heroes` (0 intruding triangles, furniture flush, plinth plunges `<= -1.0 m`).
  - Photo-verified against Wikimedia Commons:
    - `File:South_Bend_(13551299765).jpg`
    - `File:South_Bend_Station_(23822027504)_(1).jpg`
    - `File:South_Bend_Amtrak_station.jpg`
  - Features the 1970 CSS&SB cobalt-blue painted concrete-block depot (`#1c4f94`), continuous warm buff/tan belt-course stripe (`#ccb284`), wide overhanging flat porch canopy with tan columns, white roll-up baggage door, teal/aqua bucket benches, freestanding twin-post brushed-aluminum Amtrak `South Bend, IN` platform signs, canopy fascia signs, and open-front steel-blue secondary trackside shelters.

### Dedicated Leg Landmark GLBs (Blender 5.3 + Meshopt)
- `tools/asset-studio/blender/landmarks/south_bend_toledo_landmarks.py`
- `src/generated/lines/south-bend-toledo/landmarks.ts`
  1. `st-joseph-river-bridge-south-bend.glb` — **26.6 KB raw / 3.5 KB gz**, 2,316 tris, 3 draws (`pastM 3932`, 149 m multi-span steel deck-truss & plate-girder bridge over St. Joseph River).
  2. `elkhart-river-bridge-elkhart.glb` — **21.6 KB raw / 2.7 KB gz**, 1,708 tris, 3 draws (`pastM 13042`, 93 m steel deck-truss bridge near Mishawaka/Elkhart).
  3. `tiffin-river-bridge-stryker.glb` — **16.3 KB raw / 2.7 KB gz**, 1,140 tris, 3 draws (`pastM 165404`, 61 m steel deck-truss bridge over Tiffin River near Stryker/Bryan, OH).

### Compiled Corridor Data (`tools/station-refs/lines/south-bend-toledo.json`)
- OSM source: cached `us_ohio.osm.pbf` + freshly downloaded `us_indiana.osm.pbf` (`~/.cache/chill-window/station-refs/extracts/`), merged via `osmium` (`-86.42, 41.32, -83.42, 41.82`).
- `src/generated/lines/south-bend-toledo/profile.ts` — 9.5 KB, 2,412 heights, 241.1 km (`openline.py`, max grade 10 ‰, stop 219.3 m, ground vs rail p95 0.3 m, 42 mapped bridges).
- `src/generated/lines/south-bend-toledo/scape.ts` — 242 KB raw / 69.3 KB gz, 2,380 cross-sections (`legscape.py`).
- `src/generated/lines/south-bend-toledo/roads.ts` — 174 KB raw / 112 KB gz, 9,190 road rows, 1,282 km, 316 level crossings (`legroads.py`).
- `src/generated/lines/south-bend-toledo/crossings.ts` — staging placeholder (re-run `legcrossings.py` once USGS 3DEP 1 m LiDAR tile URLs are fetched; `tnmaccess` timed out during prep).

## Remaining Steps After Leg 8 Merges
1. Rebase `feat/leg-toledo-southbend` onto `main` (picks up `toledo.json` and Leg 8 registry updates).
2. Add `'south-bend': '3dep'` to `tools/station-refs/lib/terrainGrid.mjs` and bake `public/stations/south-bend.json` + `south-bend.terrain.json` (75 m grid).
3. Fetch USGS 3DEP 1 m GeoTIFF tile list into `tools/station-refs/3dep/south-bend-toledo.txt`, run `legcrossings.py` -> re-run `legroads.py` -> run `legtowns.py` (`towns.ts` + `rivers.ts`).
4. Wire `south-bend-toledo` into `src/generated/lines/index.ts`, `openStations.ts`, `stationSignage.ts`, `StationDwellCraft.ts`, `build-leg-landmarks.mjs`, `openLegGround.json`, `rideWays.json`, and run `npm run build`, `check:budgets`, `check:release`, `docs:check`, `test:areas`, and dual-light WebGPU ride-sweep + route-stability verification.
