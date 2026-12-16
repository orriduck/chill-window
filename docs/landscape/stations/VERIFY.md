# Station surroundings — verification plan

Written before any station art. Every station art PR brings the evidence below for each station it
touches. References: [`README.md`](README.md) (pipeline), [`INDEX.md`](INDEX.md) (all stations),
one card per station (`<id>.md`). Collection reaches 10 km; rendering follows view distance. Model: [`../jiangnan/VERIFY.md`](../jiangnan/VERIFY.md).

Detail follows view distance. The plan has two separate tracks, **visual** and **performance**. Each
track has its own scripts and pass rules, per station and per ring. A PR passes only when both tracks
pass for every station it touches.

## 1. Terms

| Term | Meaning |
| --- | --- |
| Station zone | Route distance `s` from 10 km before to 10 km after a station stop (`getStationStopS`) |
| Ring A | 0–0.5 km from the station point: per-building detail (footprint, height, roof shape, colour). Data: `buildings[]` in `osm/<id>.json` |
| Ring B | 0.5–2 km: per-building massing (footprint, height). Data: `osm/<id>.massing.json.gz` |
| Ring C | 2–5 km: 250 m massing tiles, far landmarks and the skyline seen from the track. Data: `rings.farTiles`, `rings.farLandmarks`, `rings.skyline` |
| Ring D | 5–10 km: landmarks, buildings of 40 m and taller (height tagged), water, main roads and rail (0–10 km), land use, skyline and terrain silhouette. Data: `rings.D`, `rings.skyline.outer`, `rings.skyline.terrain`. Collected at 10 km; rendered mostly as the horizon band |
| Horizon band | Far content the track never sees directly; it goes into the region horizon band, not geometry |
| Track-local frame | `[along, left]` metres, origin at the OSM station point, `along` = direction of travel (`frame` in `osm/<id>.json`) |
| Base | The `origin/main` commit the station work starts from. Its numbers are the "before" side |
| Noise floor | Largest 320 px mean diff between two runs of the same commit (phase 0 measured 2–4) |
| Pilot | `zurich-hb`, `wien-hbf`, `shanghai-hongqiao`, `suzhou-north`, `new-york-penn`, `sapporo-station` |

## 2. Scripts

| Script | State | What it does |
| --- | --- | --- |
| `npm run refs:stations -- osm\|visual\|cards` | exists (this PR) | OSM rings, visibility, cost estimate, reference links, cards |
| `npm run verify:stations -- --station <id> [--rings A,B,C] [--out-dir <dir>]` | exists | Fixed station shot pack (section 3) with WebGPU timing; `--rings` turns rings off for P1 |
| `npm run verify:stations -- --station <id> --layout` | exists | Headless export of the scene's building placements in the track-local frame, then the layout and skyline compare against `osm/<id>.json` (V1, V3) |
| `npm run verify:stations -- --station <id> --approach` | exists | Real-time approach, dwell and departure run (P2, P3); built on `scripts/soak-borders.mjs` |
| `npm run review:regions -- --station <id>` | **first art PR** (flag) | Blind AI pre-check with the station question (V4) |
| `npm test` (`renderStability.test.ts` + `stationRings.test.ts`) | exists | Ring switch and pop rules (V5) |
| `npm run verify:horizon [-- --stations <ids>] [--strip]` | exists | Far horizon at 8 bearings, parked and moving, at five stations; fails when a shot has no full 360° ring. `--strip` adds a 360° strip and the painted city ring image |
| `npm run score:landscape -- --station <id>` | exists | Acceptance scorecard (0–4 per dimension, verdict, top causes) on top of the runs above; rules in [`.agents/skills/landscape-acceptance/SKILL.md`](../../../.agents/skills/landscape-acceptance/SKILL.md) |

The `verify:stations` shot code reuses `scripts/verify-regions.mjs` and `src/world/regions/RegionShots.ts`
(the `hub-approach` and `hub-platform` shots already pin to a station by route distance).

## 3. Shot pack (per station)

| Shot | Camera | Rings in view |
| --- | --- | --- |
| `platform` | Platform side, at the station building, looking along the train | A |
| `arrive` | Window seat on the platform side, 600 m before the stop | A, B |
| `depart` | Opposite window, 600 m after the stop | A, B, C |
| `exterior` | Drone, 150 m off the track on the station-building side, 40 m up | A, B |
| `skyline` | Window seat at the stop, facing the bearing where the far skyline rises highest (from `rings.skyline`) | B, C |
| `top-2km`, `top-5km` | Orthographic top-down, north up, same frame as the card map | A, B / B, C |
| `earth-view` | Optional (`--earth-view`): the viewpoint of a Google Earth 3D view, for a side-by-side look (Earth is not copied) | A, B, streets, water |
| `aerial` | Drone, 700 m from the stop on the station-building side, 38° down: streets, paving and blocks below the haze | A, B, streets |
| `horizon` | Window seat at the stop, four headings 90° apart, long lens (30° field of view) | C, D, horizon band |

Fixed seed 20261213, time 14:30 local, clear weather. Material shots (`platform` wet and dusk) follow
section 6.

## 4. Visual track

| # | Check | How | Pass rule (ring A) | Pass rule (ring B) | Pass rule (ring C) |
| --- | --- | --- | --- | --- | --- |
| V1 | **Layout** | `top-2km` / `top-5km` overlaid on the OSM footprints; matched by nearest centroid in the track-local frame | Station building: footprint IoU ≥ 0.85, height ± 2 m, same roof class. Other buildings: median IoU ≥ 0.7, centroid error p90 ≤ 6 m, height error ≤ 3 m or 15 % | Centroid error p90 ≤ 12 m, height error ≤ 25 %, total footprint area 0.85–1.15 × OSM (small buildings may merge) | Per visible 250 m tile: footprint area ± 30 %, mean height ± 30 %, p90 height ± 35 %. Tiles not seen from the track: horizon band only. **Ring D**: every seen tall building and landmark at its bearing ± 1° and height ± 20 % (3D or band); main water bodies and ridgelines in the band at their bearings ± 2° |
| V2 | **Look** | `platform`, `arrive`, `depart`, `exterior` side by side with the card's photos, street images and 3D views (contact sheet) | Every "What the scene must show" line of the card is visible and right (form, roof, canopy type, first-row heights per side, colours). Near surfaces pass section 6 | Road pattern, block grain and height rhythm match the references | Far landmarks in the card appear at the right bearing (± 2°) |
| V3 | **Skyline** | Scene skyline from the stop (same sweep as `rings.mjs`) vs `rings.skyline.near` / `.far` / `.outer` / `.terrain` | – | RMS of the near profile ≤ 0.6° | RMS of the far profile ≤ 0.4° over bins where OSM has buildings; top 5 peaks within ± 2° bearing. **Ring D**: outer and terrain profiles (band plus any 3D) RMS ≤ 0.3°, terrain silhouette peaks ± 2° |
| V4 | **AI pre-check** | Blind pack of `platform`, `arrive`, `depart`, `exterior`, `skyline`; question: "Which city or station is this?" | Hubs: the city or station is named in ≥ 4 of 5 shots. Regional stations: the country or region in ≥ 3 of 5. No answer names a city of a neighbouring pilot | | |
| V5 | **No pop or swap** | `stationRings.test.ts` (headless) and a 240-frame capture across the 0.5 km and 2 km borders at cruise | A building keeps footprint (≤ 0.5 m) and height (≤ 0.3 m) when it switches between A and B; switch has ≥ 50 m hysteresis | Same between B and the C tile block (block height = tile p90 ± 1 m) | Frame-to-frame diff at each border ≤ 2 × noise floor; no frame where a building is missing in both rings |

Evidence per PR: one contact sheet per station (before | after | reference) as WebP ≤ 250 KB under
`docs/landscape/stations/evidence/<version>/`, the V1/V3 numbers per ring in `report.md`, AI answers
in a PR comment.

## 5. Performance track

| # | Check | How | Pass rule |
| --- | --- | --- | --- |
| P1 | **Cost per ring** | `verify:stations --station <id>` four times: all rings, then A, B, C off one at a time; 120-frame sample per shot | Per ring: triangles, draw calls and GPU frame time (timestamp query; frame time when not available) inside the station budget table (P4). Ring C off must not change `platform` |
| P2 | **Approach and dwell** | `verify:stations --approach`: from 5 km before the stop (at 60 km/h, the station zone), 3-minute dwell, depart to 5 km after; `--approach-m 10000` covers the slow-down from line speed | 120-frame mean triangles ≤ 850 k; max draw calls ≤ 220; steady 45 fps (avg 22.2 ± 0.5 ms); p95 ≤ 34 ms; no frame > 50 ms; not worse than base by > 2 ms p95 |
| P3 | **Streaming** | Same run with request and heap logs (`soak-borders.mjs` machinery) | Ring A assets requested ≥ 3 km before the stop, B ≥ 6 km, C ≥ 10 km, D with the horizon band (≥ 30 km); released ≤ 10 km after (D with its band); 0 requests for a station's rings outside its zone at boot; heap and GPU geometry/texture counts back to base after the zone (`geoΔ = 0`, `texΔ = 0`) |
| P4 | **Budget table** | Generated per station from `rings.cost` (estimate) and then from P1 (measured); stored in the station's evidence | Later PRs stay inside the measured row. Default caps before measurement: ring A ≤ 150 k triangles and ≤ 14 draw calls, ring B ≤ 250 k and ≤ 20, ring C ≤ 40 k and ≤ 8, ring D ≤ 5 k and ≤ 1 (plus the existing horizon band draw), total ≤ the 610 k headroom minus base terrain and trees |

### Cost model

The estimate in each card (`rings.cost`) uses: ring A unique extruded footprints with roofs
(2n wall + (n − 2) cap triangles, + n + 2 for pitched roofs, merged per material, about 12 draw calls);
ring B extruded footprints simplified to 2 m, flat roofs, merged per 1 km chunk (1 draw call each;
the alternative is one instanced box per building: 10 triangles, 1 draw call); ring C up to 4 boxes per
250 m tile, only for tiles seen from the track, merged into 8 sectors; ring D one box per seen building of 40 m and taller, 1 draw call, the rest in the horizon band. Budget: 850 k mean triangles,
220 draw calls, train and interior about 240 k, so 610 k triangles of headroom before terrain and trees.

## 6. Ground-scene realism (near the train and water)

Chen's rule applies to ring A surfaces, platforms, canopies and every water surface in any ring:
judge at delivery size; find the one thing that most hurts the read; keep a nearby untouched surface
as the comparison; change one variable at a time with a fixed camera; record what is seen, the likely
cause and the next test. Items: platform paving dry and wet, canopy glass and steel, station-front
square, facade materials of the first row, river or lake water seen from the window, bridge piers.

## 7. Before numbers on the 6 pilot stations

Taken once at base by the first art PR, before any art change, and kept in
`docs/landscape/stations/evidence/base/`.

| Pilot | Visual before (V1–V4) | Performance before (P1–P3) |
| --- | --- | --- |
| `zurich-hb` | Layout and skyline scores of the current procedural scene against OSM; AI pre-check answers | Shot pack timing, approach run, request and heap log |
| `wien-hbf` | same | same |
| `shanghai-hongqiao` | same (Jiangnan pilot evidence may be reused if the base matches) | same |
| `suzhou-north` | same | same |
| `new-york-penn` | same | same |
| `sapporo-station` | same | same |

Commands: `npm run verify:stations -- --station <id> --layout`, `--out-dir .verify/stations/base/<id>`,
`--approach`, and `npm run review:regions -- --station <id>` for each pilot. Until `verify:stations`
exists, `npm run verify:regions -- --region alps --region jiangnan --region hokkaido --region us-northeast`
gives `hub-platform` and `hub-approach` timing for the region hubs (Zürich HB, Shanghai Hongqiao,
Sapporo, New York Penn).

The OSM side of the before table is already in each card (ring sizes, height tagging, seen-from-track
share, cost estimate) and in [`INDEX.md`](INDEX.md).

## 8. Budgets and gates that always apply

- `npm run verify:release` (typecheck, build, test, budgets, release guard, docs check, wrangler dry run).
- `<= 10 MB` GLBs, `<= 4 MB` textures, `<= 550 KB` initial JS gzip; station kits load with `import()`.
- Steady 45 fps cap, `<= 220` draw calls, zero console errors (`npm run verify:visual`).
- `floatingTreeCount === 0 && outOfTerrainBoundsTrees === 0`; no building within 6 m of a track.
