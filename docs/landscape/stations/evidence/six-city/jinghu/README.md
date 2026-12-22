# Hongqiao and Suzhou North from the train

On 2026-12-22 I compared the moving lounge window on [705f3316](https://github.com/orriduck/chill-window/commit/705f3316) with this change on [0854d75e](https://github.com/orriduck/chill-window/commit/0854d75e), after the independent Penn change. The older [city](../README.md) and [platform](../followup/README.md) work included Hongqiao. Suzhou North had a reference card and a playable stop but no entry in the 38-pack index. The new build changes Hongqiao, adds Suzhou North and leaves the other 37 pack hashes unchanged.

## Moving window comparison

Each movie shows the old build on the left and the new one on the right. Each still shows the old view above the new one. [Raw timings, camera positions, pack hashes and projections](measurements.json) include the separate canvas capture passes.

| Window | Offset m / seat / yaw° / pitch° | FPS before → after | What changed |
| --- | --- | --- | --- |
| Hongqiao [hall](hall.mp4) · [still](hall.webp) | −60 / 0 / 15 / 7 | 45.05 → 45.05 | The old hut gives way to an escalator landing, glazed lift and repeated square piers. A playable canopy post briefly hides the flights. |
| Hongqiao [approach](edge.mp4) · [still](edge.webp) | −1450 / 0 / 8 / 16 | 45.10 → 45.05 | The distant terminal remains low behind the trees. The B corner moves from 1721 to 1648 m. |
| Suzhou [right](screen.mp4) · [still](screen.webp) | −62 / 1 / 282 / 7 | 45.05 → 45.05 | Horizontal louvres and V supports replace cottages and timber shelters. The sign and waiting passengers pass in front. |
| Suzhou [left](wing.mp4) · [still](wing.webp) | −75 / 0 / 18 / 9 | 45.10 → 45.05 | The open field becomes a covered island with an inset stair enclosure. The near track gap remains visible. |
| Suzhou [approach](south.mp4) · [still](south.webp) | −1790 / 0 / 8 / 16 | 45.05 → 45.05 | The fence and willow belt remain. Distant relief is flatter. The B corner moves from 1609 to 1532 m. |

This is a desktop sample on one M1 Max. Chrome WebGPU ran at 1200 × 750, DPR 1, with a forward lounge, lamps and curtains off, terrain seed 20261213, dry clear June 21 at solar time 14.5. Muted entry, debug seat and look controls and a jump to a second-circuit offset precede normal train motion. No preview kits or external camera. Each five-second timing interval starts after a 400 ms lead-in, separate from the 30 fps canvas comparison. The game HUD is outside the canvas. The same-moment frames can differ slightly in position.

In the five new runs the 95th percentile was 33.4 ms and the longest frame was 33.5 ms. The clips showed no obvious flashing or disappearance followed by reappearance on inspection. No sampled reversal, pack state change or console or page error occurred. A simulator was running on this machine, so differences near the cap cannot establish spare GPU capacity.

The actual Ring B vertex near the Hongqiao reference corner crosses the outer edge of the 1300–1700 m blend. At Suzhou the sampled interval is **inside** the blend. The roof projects against the right trim and is partly outside the frame. Active B meshes and projections establish distance, not visibility through trees or carriage trim. The new details are in their parent A mesh and have no independent distance switch. This does not cover a complete distance sweep, cold streaming, night, mobile or production.

## What the sources establish

The [National Railway Administration](https://www.nra.gov.cn/ztzl/hy/gsgt/zgtl/gtcz/201602/t20160216_146050.shtml) describes the Hongqiao interchange. A [published service account](https://yptimes.shyp.gov.cn/html/2026-10/15/content_9405_19939362.htm) places Suzhou North after Hongqiao on G4462. [Suzhou's project update](https://www.suzhou.gov.cn/szsrmzf/szyw/202606/454d22b9e37147ec9602bfe8e80b43c0.shtml) distinguishes the existing Jinghu station from the expanding hub. This models the earlier operating station visible in platform photographs. The future expansion is outside this pass.

[Hongqiao](../../../osm/shanghai-hongqiao.json) and [Suzhou North](../../../osm/suzhou-north.json) cards dated 2026-12-16 are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The station frames remain at 31.195978 N, 121.316200 E, bearing 357.4°, and 31.423720 N, 120.638926 E, bearing 302°. [Terrarium](https://registry.opendata.aws/terrain-tiles/) supplies Suzhou's 121 × 121 elevation grid at 150 m spacing. Heights of members, finishes, bay pitches, stair dimensions and the allocation of the playable platform are estimates. Photos informed the shape only. The [Blender RealScene](https://github.com/2606360985/repinsky-gamedev-skills/tree/main/blender-realscene) and [thu-living-map](https://github.com/FallmanGone/thu-living-map) workflows informed the offline construction and map alignment.

### Hongqiao

[Platform columns and ceiling](https://commons.wikimedia.org/wiki/File:2010-07-22_Shanghai_Hongqiao_Railway_Station_platform.jpg), [vertical circulation](https://commons.wikimedia.org/wiki/File:Platform_of_Shanghai-Hongqiao_Station_4.jpg) and [north glazing](https://commons.wikimedia.org/wiki/File:Shanghai_Hongqiao_Railway_Station_north_side.JPG) guided the connection from the earlier south canopy to the elevated hall. The slab runs between the −77.5 and +86.8 m returns on [way 70364443](https://www.openstreetmap.org/way/70364443). The tiled landing, paired flights, lift and seven western island extensions sit under the deck. The playable shed and platform furniture remain. The eastern side has overhead massing only. The 21 mapped rail ways, viaduct and running spline are unchanged.

### Suzhou North

[Screen and V supports](https://commons.wikimedia.org/wiki/File:Platform_of_Suzhou_North_Station_6.jpg), [roof](https://commons.wikimedia.org/wiki/File:Platform_of_Suzhou_North_Station_4.JPG), [stair enclosure](https://commons.wikimedia.org/wiki/File:Platform_of_Suzhou_North_Station_5.jpg) and [entrance](https://commons.wikimedia.org/wiki/File:Suzhou_North_Station_20150822.JPG) informed the 401 m ribbed roof and the flared glass returns of [way 476958172](https://www.openstreetmap.org/way/476958172). The screen hides the outer entrance glazing from the seat. The opposite island follows [476958170](https://www.openstreetmap.org/way/476958170), including its skew. The stairs stop at the terrain. There is no underground passenger route. The other mapped island overlaps the playable yard, so the existing boarding platform stays.

Only two complete mapped rail ways, [387798331](https://www.openstreetmap.org/way/387798331) and [508376810](https://www.openstreetmap.org/way/508376810), feed the local graph. No construction track or fabricated join. At the stop the nearer line at about 7.35 m lies inside the 7.60 m ballast exclusion and is absent from the window. The other runs behind the island. The two lap probes reported zero cuts and ballast overlaps, three runs with two dead ends on the first lap and two runs on the next. This is partial rail coverage. No stop, track alignment or clearance was adjusted.

Only two A and two B buildings survive the source filters. The first trial erased the approach trees and fence for 2 km. The final city exclusion covers the 850 m first row and feathers trees over the next 300 m. A 10 m raster keeps trees off mapped roads and water before the bake removes those source shapes. The surrounding willows are regional scenery. Terrain flattening and the sparse distant skyline remain visible differences from the base.

## Replacement and deletion audit

The district path is card → `districts.mjs` → public kit and terrain → `bake.mjs` and `districtPlatforms.mjs` → `jinghuHall.mjs` → indexed `scene.glb` → `StationPackLoader` and `StationSurroundings`. These two halls are baked into Ring A. They do not replace whole yards via `files.hero`. `StationBuilder` still owns the boarding platform and furniture. The independent house exclusion in `stationExclusion` stays conservative.

| Former asset or placement | Replacement | Removal decision and evidence |
| --- | --- | --- |
| Both roadside house instances, approach avenues and streetlamps | Baked hall, landing or screened platform | Removed both placement paths via `usesStreetStation`. No duplicate station or canopy rows in either kit. |
| Suzhou's two rows of timber canopy bays | Ribbed hall and suspended board mounts | Removed the bay instances. `canopy-eastasian.glb` still serves Hongqiao and other stations. |
| Hongqiao generated `d51e7824a7bf/scene.glb` | `59f1aad036c3/scene.glb` | Old directory absent in public and dist. Pack outputs are generated and untracked. Suzhou adds `301b71f9b09e/scene.glb` with no predecessor. |
| `station-eastasian-modern.glb`, `station-house.glb`, other shared station models | No global replacement | Keep all 15. The style table also serves JP concourses, other Chinese stops and alpine or fallback scenes. The asset registry still loads these URLs. |
| 33 station-specific `*.hero.glb` files | Byte-identical hero payloads in current packs | Keep all 33. Dynamic manifest lookup loads them. No old Shanghai or Suzhou hero was present. |
| Station textures, art and photo evidence | No exclusive predecessor | None of the 48 GLBs has glTF image or texture entries. Runtime material binding uses shared textures. UI station artwork, indexed reference photos and credits have separate consumers. Keep them. |

No tracked model or texture qualified for deletion. No binaries were moved to an archive. Two generated asset hashes were added. The [read-only audit](audit.mjs) compares all 214 source hashes, pack manifests, indexed payloads, hero copies and the source and built file sets and bytes. CI passes `dist/` to Wrangler via `deploy-dist`. This checks the build output, not a deployed CDN or an old browser cache.

## Reproduction and scope

Run from the repository root with Node 24. The Blender step regenerates the committed members. The station command uses the existing card and massing data.

```sh
blender -b -t 2 --factory-startup --python-exit-code 1 -P tools/asset-studio/blender/district_bays.py
npm run refs:stations -- kit --only suzhou-north
npm run assets:hashes
npm run typecheck
npm run build
npm run check:packs
node docs/landscape/stations/evidence/six-city/jinghu/audit.mjs
npx vitest run src/__tests__/{stationDistricts,stationPackLoader,yardTrackGraph,demVoidFilter,landCover}.test.ts
npx vitest run src/__tests__/unifiedTerrainAndConsist.test.ts -t 'mid-route China'
# Start Vite on loopback port 4614 separately. Only the old build needs SUZHOU_BASE=1.
DISTRICT_PORT=4614 lockf -k -t 90 /tmp/chill-window-gpu.lock node scripts/probe-district-window.mjs .verify/jinghu hall screen wing south edge
```

The [Hongqiao](shanghai-score/scorecard.md) and [Suzhou](suzhou-score/scorecard.md) scorecards used `npm run score:landscape -- --station <id> --parts tests`. Both report **not accepted**. The scoped checks omit the horizon sweep, route timing, layout, road comparison and visual judges. The short clips cannot establish full landscape acceptance. No deployment or online sign-off.
