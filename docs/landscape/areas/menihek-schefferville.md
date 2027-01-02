# Menihek to Schefferville — Polar wave 1, segment 4

Part of [#611](https://github.com/orriduck/chill-window/issues/611). Schefferville is the northern turnback of the open passenger section.

## 1. Place

| Input | Exact value and status |
| --- | --- |
| Menihek handoff | **54.4585219, −66.5987006**, **328.6°** on through way **189707451**, shared with the [arrival from Emeril Junction](emeril-junction-menihek.md). |
| Schefferville boarding stop | **54.8152016, −66.8352623**, named stop **7172889783**, `railway:position=mi:357.6`, at platform **409613004**. This is the railway stop, rather than the rounded town coordinate in #611. |
| Stop levels | **489.0 / 521 m**, estimated. The dam crest stays above the 484.5 m reservoir. The station pack places tailwater at 466 m. |
| Station frame | Bearing **323.8°**, right-hand platform. Passenger hall **1524136341**, 850 Chemin de la Gare, remains at its mapped position about 167 m ahead and 43 m right. |
| Service / layout | Tshiuetin Menihek Subdivision passenger-service terminus; mapped freight tracks continue north. `through-reverse` models the return without inventing buffers on the continuing main. Its return needs the calibration below. |
| Time zones | Menihek `America/Goose_Bay`; Schefferville `America/Toronto`. |

## 2. Inputs

| Input | State | Basis |
| --- | --- | --- |
| Route | Have, mapped | Connected OSM railway graph, through main to passenger stop; **46,863.479 m** in EPSG:32619, `legM=46863`. No straight chord replaces a gap. |
| Rail profile | Have, estimated | **4,688** samples including the endpoint; AWS Terrarium zoom 14, median/mean filtering and **18‰** grade envelope. End platforms held level for 320 m. DEM-to-fitted-rail difference p95 **16.79 m**, maximum **18.92 m**. |
| Fine rail/ground survey | Missing | No lidar or surveyed water levels. Do not call the DEM a rail survey. |
| Structures | Have, mapped | Two bridge spans at **15,956–16,068 m** and **16,341–16,410 m**. No mapped tunnel on this trace. |
| Open-line cover / buildings / streets | Have, mapped | Lazy scape, towns, roads and crossings from the same merged PBF. Sparse map coverage is retained rather than filled with invented streets. |
| Station disk | Have, mapped/estimated | OSM kit, **121 × 121** ground grid at **150 m**, no filtered single-cell voids. Whole-disk vertical relief remains coarse. |
| Yard tracks | Have, mapped | Standard track tool; 10.5 km rail extraction, no handwritten rails/ballast. |
| Hero | Have, mixed | Blender 5.3, mapped newer hall and older office **409613011**, licensed station photograph. Facade heights and the newer hall are estimates. |
| Coastal bathymetry | Not needed | Inland lake approach. |

Sources: Geofabrik Québec **2026-12-26T21:21:21Z** and Newfoundland/Labrador **2026-12-31T21:24:20Z**, merged and time-filtered to avoid duplicate object revisions; © OpenStreetMap contributors, ODbL 1.0. See [REFERENCES.md](../../../REFERENCES.md).

## 3. Pictures

[William Davies, Schefferville Railway Station](https://commons.wikimedia.org/wiki/File:Schefferville_Railway_Station._-_49894669637.jpg), **2011-07-15, CC0 1.0**, visually inspected 2027-01-01: blue lower metal siding, cream upper storey, shallow gable, concrete platform and yard. It does not prove the newer hall's facade or readable sign text. [The operator's accessibility report](https://www.tshiuetin.net/wp-content/uploads/2025/05/tshiuetin-rail-transportation-multi-year-accessibility-plan-progress-report-3-2025-05-15.pdf) independently confirms the passenger station and central-door drop-off.

## 4. Station approach

The in-game portrait uses the credited CC0 station photograph above. The gravel drop-off loop and spruce and pine fringe are illustrative. Their layout leaves the passenger platform, rail fan and mapped Chemin de la Gare open.

## 5. Strip list

| Metres | Place / check |
| --- | --- |
| 0–5,000 | Mapped reservoir reaches the track corridor to 3,260 m. Hold the 489 m crest through the 3,300 m knot before descending. |
| 5,000–15,900 | Lake-and-spruce corridor; coarse relief may miss a narrow embankment. |
| 15,956–16,410 | Two river bridges. The second crosses a mapped water polygon with no stream centreline. |
| 16,410–40,000 | Mapped subarctic main, lakes and sparse structures. |
| 40,000–46,863 | Schefferville approach, mine/freight junction, passenger stop and Chemin de la Gare buildings. |

## 6. Detail and assets

The station hero is a **Leg** asset: **49,372 bytes** meshopt, **7,802 bytes** gzip, **3,286 triangles**, **12 draws**, **27 sockets**, no embedded images. The platform extends the mapped 142 m boarding area to 233 m for the game's consist; this is an explicit adaptation. The two buildings keep their mapped positions. Signs use the Canadian preset with **estimated** wording/layout, not photo-verified text. No new road-marking logic, sound, lighting or shared texture is introduced.

## 7. Joining the surveys

The incoming profile holds the stop elevation through the first 4 m before the departure survey takes over. Its fallback fades over 8 km, clear of the Schefferville return. At Schefferville the passenger return shares the surveyed arrival height for 10 km, then blends out over 4 km. The straight crossover has a common tangent and the outbound curvature fit follows the bend south of the yard. The 56 km transition beyond the terminal is provisional until the next surveyed line opens.

## 8. Reproduction

1. Crop Québec and Newfoundland/Labrador PBFs to `-67.09,54.30,-66.25,54.97` with `osmium extract -s complete_ways`; merge, then `osmium time-filter`. Export `w/railway=rail` as linestring GeoJSON sequence with `-a id,type`.
2. Run `uv run tools/station-refs/schefferville.py RAIL.jsonl PROFILE.json.gz`, `node tools/station-refs/lib/railProfile.mjs menihek-schefferville PROFILE.json.gz`, and `uv run tools/station-refs/rideways.py menihek-schefferville PROFILE.json.gz`.
3. Run station `osm --rederive`, `streets`, `rails`, `track --terminus schefferville`, `corridor`, `kit`, each with `--only schefferville`; use `--keep-extracts`. Track settling uses CPU/Vite SSR, not a browser.
   Run `node tools/station-refs/scheffervilleGrove.mjs` after generating the kit.
4. Run `node tools/station-refs/rebakeLeg.mjs menihek-schefferville --profile PROFILE.json.gz --extract MERGED.osm.pbf --steps crossings,roads,towns,scape`. Keep the generated index scoped to this leg.
5. Build `node tools/asset-studio/build-station-hero.mjs --only schefferville`. Use the exported `buildPacks({ only: ['schefferville'], ... })` and `bakeStationGlb` API for a single-station bake; the global `bake.mjs` CLI has no `--only` option. Required clearance remains enabled for a pass.
6. Run `node tools/world-map/insert-leg.mjs menihek-schefferville` to insert the itinerary from `rideWays.json`.
