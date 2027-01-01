# Menihek to Schefferville — Polar wave 1, segment 4

Part of [#611](https://github.com/orriduck/chill-window/issues/611). **Implementation-only draft. Both stops remain closed.** No version bump or opening is included. The previous wave owns the connection into Menihek; no surveyed Sept-Îles–Menihek shortcut is asserted here.

## 1. Place

| Input | Exact value and status |
| --- | --- |
| Menihek handoff | **54.4585735, −66.5985922**, boarding siding way **868490028**, shared with segment 3; provisional. |
| Schefferville boarding stop | **54.8152016, −66.8352623**, named stop **7172889783**, `railway:position=mi:357.6`, at platform **409613004**. This is the railway stop, rather than the rounded town coordinate in #611. |
| Stop levels | **495 / 521 m**, design anchors from the dispatch, not a rail survey. |
| Station frame | Bearing **323.8°**, right-hand platform. Passenger hall **1524136341**, 850 Chemin de la Gare, remains at its mapped position about 167 m ahead and 43 m right. |
| Service / layout | Tshiuetin Menihek Subdivision passenger-service terminus; mapped freight tracks continue north. `through-reverse` models the return without inventing buffers on the continuing main. Its return needs the calibration below. |
| Time zones | Menihek `America/Goose_Bay`; Schefferville `America/Toronto`. |

## 2. Inputs

| Input | State | Basis |
| --- | --- | --- |
| Route | Have, mapped | Connected OSM railway graph, siding to main to stop node; **46,861.597 m** in EPSG:32619, `legM=46862`. No straight chord replaces a gap. |
| Rail profile | Have, estimated | **4,688** samples including the endpoint; AWS Terrarium zoom 14, median/mean filtering and **18‰** grade envelope. End platforms held level for 320 m. Heights **462.00–525.43 m**. DEM-to-fitted-rail difference p95 **9.98 m**, maximum **18.53 m**. |
| Fine rail/ground survey | Missing | No lidar or surveyed water levels. Do not call the DEM a rail survey. |
| Structures | Have, mapped | Two bridge spans at **15,954–16,066 m** and **16,339–16,408 m**. No mapped tunnel on this trace. |
| Open-line cover / buildings / streets | Have, mapped | Lazy scape, towns, roads and crossings from the same merged PBF. Sparse map coverage is retained rather than filled with invented streets. |
| Station disk | Have, mapped/estimated | OSM kit, **121 × 121** ground grid at **150 m**, no filtered single-cell voids. Whole-disk vertical relief remains coarse. |
| Yard tracks | Have, mapped | Standard track tool; 10.5 km rail extraction, no handwritten rails/ballast. |
| Hero | Have, mixed | Blender 5.3, mapped newer hall and older office **409613011**, licensed station photograph. Facade heights and the newer hall are estimates. |
| Coastal bathymetry | Not needed | Inland lake approach. |

Sources: Geofabrik Québec **2026-12-26T21:21:21Z** and Newfoundland/Labrador **2026-12-31T21:24:20Z**, merged and time-filtered to avoid duplicate object revisions; © OpenStreetMap contributors, ODbL 1.0. See [REFERENCES.md](../../../REFERENCES.md).

## 3. Pictures

[William Davies, Schefferville Railway Station](https://commons.wikimedia.org/wiki/File:Schefferville_Railway_Station._-_49894669637.jpg), **2011-07-15, CC0 1.0**, visually inspected 2027-01-01: blue lower metal siding, cream upper storey, shallow gable, concrete platform and yard. It does not prove the newer hall's facade or readable sign text. [The operator's accessibility report](https://www.tshiuetin.net/wp-content/uploads/2025/05/tshiuetin-rail-transportation-multi-year-accessibility-plan-progress-report-3-2025-05-15.pdf) independently confirms the passenger station and central-door drop-off.

## 4. Views for the sequential verifier

Run the scene-toolkit references, guide, roads, buildings and scan steps after the provisional section is enabled in the verifier's isolated checkout. `scene where` currently rejects this closed leg, as does `runLeg`; no temporary opening is committed here. Check at **0, 5, 10, 16.02, 16.37, 30, 40, 44.5 and 46.862 km**, both directions. At the two bridges compare the mapped water/abutments with the DEM; at arrival compare the right-hand platform, old office and separate newer hall with the photo/map.

## 5. Strip list

| Metres | Place / check |
| --- | --- |
| 0–5,000 | Shared boarding siding, merge onto the mapped main; confirm the segment 3 join and lake margins. |
| 5,000–15,900 | Lake-and-spruce corridor; coarse relief may miss a narrow embankment. |
| 15,954–16,408 | Two mapped bridge openings; verify water remains below the decks. |
| 16,408–40,000 | Mapped subarctic main, lakes and sparse structures. |
| 40,000–46,862 | Schefferville approach, mine/freight junction, passenger stop and Chemin de la Gare buildings. |

## 6. Detail and assets

The station hero is a **Leg** asset: **49,372 bytes** meshopt, **7,802 bytes** gzip, **3,286 triangles**, **12 draws**, **27 sockets**, no embedded images. The platform extends the mapped 142 m boarding area to 233 m for the game's consist; this is an explicit adaptation. The two buildings keep their mapped positions. Signs use the Canadian preset with **estimated** wording/layout, not photo-verified text. No new road-marking logic, sound, lighting or shared texture is introduced.

## 7. Suspicious places and CPU handoff

These are unresolved, not waivers or acceptance:

- Required station-pack clearance fails on **water / second track +750…762 m**, **water / main track +756…766 m**, and **trackside ground / second track +34 m** from the station. The measured vertical intrusion reaches **5.6 m**. Resolve the station return/source-frame geometry before opening.
- `realTrack.test.ts` adds Schefferville return failures: outbound p90 **11.74 m**, maximum **13.86 m** against limits **5 / 12 m**; crossover yaw about **1.83e−6 rad** against **1e−12**. The trace/pursuit metadata also reports high local errors near its held stub; it is not an accuracy pass.
- At base **445990b8**, the same test already fails its distance case at Denver, Fort Morgan, Hastings, Jackman, Lincoln, McCook and Waterville. The base yaw case passes. Preserve that distinction from this draft's new failures.
- `runLeg.mjs menihek-schefferville --base origin/main` and `scene where` were attempted but reject the closed section. There is **no valid Finder comparison table**, visual gate, FPS result or landscape score yet.

## 8. Reproduction

1. Crop Québec and Newfoundland/Labrador PBFs to `-67.09,54.30,-66.25,54.97` with `osmium extract -s complete_ways`; merge, then `osmium time-filter`. Export `w/railway=rail` as linestring GeoJSON sequence with `-a id,type`.
2. Run `uv run tools/station-refs/schefferville.py RAIL.jsonl PROFILE.json.gz`, `node tools/station-refs/lib/railProfile.mjs menihek-schefferville PROFILE.json.gz`, and `uv run tools/station-refs/rideways.py menihek-schefferville PROFILE.json.gz`.
3. Run station `osm --rederive`, `streets`, `rails`, `track --terminus schefferville`, `corridor`, `kit`, each with `--only schefferville`; use `--keep-extracts`. Track settling uses CPU/Vite SSR, not a browser.
4. Run `node tools/station-refs/rebakeLeg.mjs menihek-schefferville --profile PROFILE.json.gz --extract MERGED.osm.pbf --steps crossings,roads,towns,scape`. Keep the generated index scoped to this leg.
5. Build `node tools/asset-studio/build-station-hero.mjs --only schefferville`. Use the exported `buildPacks({ only: ['schefferville'], ... })` and `bakeStationGlb` API for a single-station bake; the global `bake.mjs` CLI has no `--only` option. Required clearance remains enabled for a pass.
6. Rebuild the itinerary data with the repository world-map tools at integration. This draft inserts the mapped leg from `rideWays.json`, preserves existing paths, and gives the two unimplemented closed connectors only endpoint chords.

## 9. Budget

A **diagnostic-only** pack with clearance disabled for size measurement is **350,179 bytes raw / 133,808 bytes gzip**; it is not a valid passing pack. The full 10.5 km rail extraction adds **six source-side buried-track faults** at along/left metres `(-3958,767)`, `(-3989,772)`, `(-4829,821)`, `(-4861,824)`, `(-4892,828)`, `(-4922,835)`; these remain unresolved. Hero static clearance/contact, socket, material and size checks pass independently. No diagnostic pack, log or verification media is committed.

## 10. Packages and remaining work

A/data and B–E implementation inputs are present. Typecheck, docs check and **19 focused tests** pass (`core`, `track`, `stations`, `land`, one worker). The package stays **draft / closed** until the new CPU clearance/return faults are fixed, then the sequential WebGPU verifier completes full-leg strict Finder/base comparison, 20 km × 5 km refinement, tri-light, moving INTERIOR/WINDOW and both-direction station/journey checks. Do not merge or bump the version from this implementation branch.
