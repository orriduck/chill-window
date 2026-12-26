# Chicago Union Station to South Bend (Staged — Pending Leg 9 Merge)

Chicago Union Station lies 135,005 m west of South Bend along the Amtrak Lake Shore Limited / Norfolk Southern Chicago Line (`EPSG:32616`).
This branch (`feat/leg-southbend-chicago`) stages all isolated station hero, landmark GLB, and compiled corridor data assets **without** modifying any shared registries or manifests (`src/generated/lines/index.ts`, `src/world/openStations.ts`, `src/stations/stationSignage.ts`, `tools/station-refs/openLegGround.json`, `tools/station-refs/rideWays.json`, `tools/asset-studio/build-leg-landmarks.mjs`, etc.) so it merges cleanly after Leg 8 & Leg 9.

## Staged Assets

### Chicago Union Station Hero GLB (Photo-Verified)
- `tools/asset-studio/blender/stations/chicago_union.py`
- `docs/landscape/stations/arch/chicago-union.arch.json`
- `public/stations/chicago-union.hero.glb` — **80.9 KB meshopt / 11.1 KB gzip**, 6,804 tris, 11 draw calls, 23 sockets, 0 embedded images.
  - Passes `npm run check:station-heroes` (0 intruding triangles, flush furniture, plinth plunges `<= -1.0 m`).
  - Photo-verified against Wikimedia Commons:
    - `File:Chicago_(ILL)_Union_Station_1925,_South_Canal_St._(4788473859).jpg`
    - `File:Chicago_-_Union_Station_(6250580549).jpg`
    - `File:20160904_04_Metra_@_Union_Station_(38370868876).jpg`
  - Features the 1925 Graham, Anderson, Probst & White monumental Beaux-Arts Indiana Bedford limestone headhouse (`#c9beaa`), 16-column colonnade with classical entablature & cornice, stepped 4-story attic office wing, raised barrel-vaulted Great Hall clerestory skylight monitor, dark-steel Amtrak concourse canopy, twin-globe lamp posts, glazed wind shelters, slatted benches, and backlit double-sided `Chicago · Union Station` hanging nameplates.

### Dedicated Leg Landmark GLBs (Blender 5.3 + Meshopt)
- `tools/asset-studio/blender/landmarks/chicago_south_bend_landmarks.py`
- `src/generated/lines/chicago-south-bend/landmarks.ts`
  1. `south-branch-chicago-river-bridge.glb` — **15.5 KB raw / 3.2 KB gz**, 996 tris, 3 draws (`pastM 2529`, 81 m vertical-lift steel truss approach bridge over South Branch Chicago River).
  2. `englewood-corridor-viaduct.glb` — **14.0 KB raw / 2.1 KB gz**, 996 tris, 3 draws (`pastM 10950`, 196 m multi-span steel plate-girder viaduct at Englewood / South Side Chicago).
  3. `calumet-river-lift-bridge.glb` — **15.5 KB raw / 3.1 KB gz**, 996 tris, 3 draws (`pastM 20968`, 102 m Calumet River vertical-lift rail bridge with twin steel counterweight towers).

### Compiled Corridor Data (`tools/station-refs/lines/chicago-south-bend.json`)
- OSM source: cached `us_indiana.osm.pbf` + freshly downloaded `us_illinois.osm.pbf` (`~/.cache/chill-window/station-refs/extracts/`), merged via `osmium` (`-87.74, 41.52, -86.20, 41.94`).
- `src/generated/lines/chicago-south-bend/profile.ts` — 6.4 KB, 1,351 heights, 135,005 m (`openline.py`, max grade 10 ‰, stop 179.4 m, p95 ground err 0.6 m, tunnel `0.2–0.7 km`, Chicago 179 m -> Valparaiso Moraine 255 m -> South Bend 219 m, exact elevation handoff with Leg 9).
- `src/generated/lines/chicago-south-bend/scape.ts` — 134 KB raw / 46.3 KB gz, 1,319 cross-sections (`legscape.py`).
- `src/generated/lines/chicago-south-bend/roads.ts` — 146 KB raw / 93 KB gz, 8,555 road rows, 978 km, 7 bridges left to the kits, 122 level crossings (`legroads.py`).
- `src/generated/lines/chicago-south-bend/crossings.ts` — staging placeholder (re-run `legcrossings.py` once USGS 3DEP 1 m LiDAR tile URLs are fetched).

## Remaining Steps After Leg 9 Merges
1. Rebase `feat/leg-southbend-chicago` onto `main` (picks up `south-bend.json` and Leg 8/9 registry updates).
2. Add `'chicago-union': '3dep'` to `tools/station-refs/lib/terrainGrid.mjs` and bake `public/stations/chicago-union.json` + `chicago-union.terrain.json` (75 m grid).
3. Fetch USGS 3DEP 1 m GeoTIFF tile list into `tools/station-refs/3dep/chicago-south-bend.txt`, run `legcrossings.py` -> re-run `legroads.py` -> run `legtowns.py` (`towns.ts` + `rivers.ts`).
4. Wire `chicago-south-bend` into `src/generated/lines/index.ts`, `openStations.ts`, `stationSignage.ts`, `StationDwellCraft.ts`, `build-leg-landmarks.mjs`, `openLegGround.json`, `rideWays.json`, and run `npm run build`, `check:budgets`, `check:release`, `docs:check`, `test:areas`, and dual-light WebGPU ride-sweep + route-stability verification.
