# Emeril Junction → Menihek

Implementation-only Polar Wave 1 segment 3, part of [#611](https://github.com/orriduck/chill-window/issues/611). Menihek remains **closed**. Emeril is an upstream dependency, not a placeholder station added by this package. The line settings and generated parts are ready for sequential integration; the measured-line registry intentionally does not activate this leg yet.

## Mapped anchors

| End | Latitude | Longitude | Elevation | Basis |
| --- | ---: | ---: | ---: | --- |
| Emeril Junction, provisional | 53.0498673 | −66.2026769 | 546.5 m estimated | Switch [3728572187](https://www.openstreetmap.org/node/3728572187), shared by ways 181949554, 369021447 and 400997431; shared datum agreed with segment 2. |
| Menihek | 54.4585219 | −66.5987006 | 489.0 m estimated | Projection onto [main track 189707451](https://www.openstreetmap.org/way/189707451), beside the north end of [platform 868490025](https://www.openstreetmap.org/way/868490025). Bearing 328.6°. |

The #611 coordinates and heights were provisional. The actual Menihek platform lies about 2 km south of the generating station. [Stop position 8095309375](https://www.openstreetmap.org/node/8095309375) is on the adjacent siding; the game anchor uses the through main track, approximately 9 m to its west. The eight-car island platform is a boarding adaptation, not an as-built platform claim.

## Line and landscape

The connected OSM graph measures **166,197.479 m** in WGS84 / UTM 19N (EPSG 32619); the stored leg length is 166,197 m. No control-point shortcut or fabricated missing railway joins the endpoints. There are 8,308 curvature samples at 20 m, 1,662 height samples at 100 m, and 1,658 land cross-sections at 100 m. Generated parts are lazy integration inputs, not initial script imports.

Rail heights use AWS Terrarium z14, a median/mean filter and an 18‰ grade limit. The first and last 400 m meet the endpoint datums. These are **estimated grades**, not surveyed rail elevations. Station relief uses the existing 150 m grid. Do not claim lidar or engineering clearance certification.

Two explicitly mapped rail bridges occupy 27,096–27,142 m and 113,509–113,562 m. The first is at the Miron River. The latter needs an independent opening/stream check: a bridge interval alone does not make a visible deck in the runtime. The mapped Trans-Labrador Highway crossing is near km 1.928; the northern access crossing is near km 97.517. River widths are estimates; their centre lines are mapped. Houses and water come from OSM, with complete water relations retained. No invented permafrost viaducts, tunnels, settlements or road markings were added.

The northward 10 km station trace includes the dam approach, [rail/dyke way 1481173741](https://www.openstreetmap.org/way/1481173741), and the railway beside the spillway/powerhouse. [NL Hydro's 2024 aerial and railway photographs](https://nlhydro.com/good-to-know/menihek-hydroelectric-generating-station-marks-70-years/) show the spillway, generating building, earth dyke and new siding. They were inspected as look-only references. They do not support replacing the earth dyke with a continuous trestle.

**Height uncertainty:** northern reservoir Terrarium samples around 54.46–54.479°N read 472 m, while a southern representative point in the same mapped Menihek Lakes relation reads 485 m. The provisional flat reservoir treatment uses 472 m; Marble Lake is excluded from that treatment because its DEM sample reads 461 m. An independent hydrographic/DEM datum check is required before opening. Small unnamed lakes and unmapped vegetation also need the full corridor refinement pass.

## Station model

The Blender hero has a low island platform, two compact three-sided wind shelters, benches and estimated nameplates. No station hall or canopy is mapped. Shelter dimensions, platform height, boarding adaptation and sign layout are explicitly estimated. The official aerial is not a verified platform-sign photograph. Materials use existing runtime keys, with Meshopt compression, no embedded images, two light sockets and all four traveler sockets on the player island. No rails or sleepers are authored in Blender.

## Reproduction and sequential handoff

1. Use [Geofabrik Newfoundland and Labrador](https://download.geofabrik.de/north-america/canada/newfoundland-and-labrador.html), snapshot 2026-12-31T21:24:20Z, © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). Keep the full regional extract in the standard shared cache. Make a smart crop around `-66.72,52.95,-66.07,54.55`; keep multipolygon members. Export `w/railway=rail` as GeoJSON sequence.
2. Run `uv run tools/station-refs/menihek.py TRACKS.geojsonl PROFILE.json.gz`, then `node tools/station-refs/lib/railProfile.mjs emeril-junction-menihek PROFILE.json.gz`. Rebuild `rideWays.json` with `rideways.py`.
3. Run station `osm`, `track`, `streets`, `corridor` and `kit`, always `--only menihek` and `--keep-extracts` where supported. Generate the manifest through the existing Vite SSR helper if native Node cannot resolve extensionless TypeScript imports. The `derive.mjs` boarding tangent and `track.mjs` coarse-node turn allowance are station-specific data conventions.
4. Run `rebakeLeg.mjs emeril-junction-menihek --profile PROFILE.json.gz --extract REGION.osm.pbf --steps crossings,roads,towns,scape`. The explicit anchors let roads bake before the upstream card exists; a merged card takes precedence. Keep this leg out of `src/generated/lines/index.ts` until Emeril is registered. The sparse crossing format preserves half-metre precision across wilderness gaps; roads reuse the existing full-coordinate format.
5. Build `node tools/asset-studio/build-station-hero.mjs --only menihek`. Bake only this station with `node tools/station-refs/buildMenihekPack.mjs`; its default output is `.cache/menihek/pack`. It runs the real scene bake, train clearance and side-track audit. No global pack bake is needed.
6. Integrate Oreway, Emeril, Menihek and Schefferville in order. Snap the west endpoint to the exact merged Emeril anchor, reconcile the height datum, rerun the line generator, and then run `node tools/station-refs/lib/lines.mjs` and the world-map build. Refresh only affected station packs after the route changes.
7. The sequential verifier owns scene-toolkit references/guides, full-leg strict `runLeg.mjs --base origin/main`, the 20 km × 5 km refinement pass, both approaches and saved rides, dam/dyke contact and water levels, tri-light rider views, landscape score and moving 45 FPS verification. **No WebGPU, visual gate or landscape acceptance is claimed by this CPU-only draft.** Keep the station closed until that work is complete.
