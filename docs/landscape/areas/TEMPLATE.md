# Area card: <station name>

Copy this file to `<station-id>.md`. The method is in the [`area-design`](../../../.agents/skills/area-design/SKILL.md) skill. The card holds only what changes from area to area. Mark each input **have**, **missing** or **not needed**, and each value **measured**, **mapped** or **estimated**. Never fill a gap with a guess. Write "not in the map" only with the query that shows it ([`CHECKS.md`](CHECKS.md), "What does the map hold here").

## 1. Place

| Field | Value |
| --- | --- |
| Station ID, country, tier | |
| Stop on the route (`getStationStopS`) and range of the area | |
| Travel bearing, open side of the train | |
| Line in, line out (railway names and end points at 10 km as lat/lon) | |
| Stops before and after, distance | |
| Reference card, station notes | `docs/landscape/stations/<id>.md`, row in [`NOTES.md`](../stations/NOTES.md) |

## 2. Inputs

| Input | State | File or source | Height datum, licence, trap |
| --- | --- | --- | --- |
| Traced line | | `docs/landscape/stations/osm/<id>.line.json` | |
| Rail height, surveyed or estimated | | | |
| Ground, whole disk | | `public/stations/<id>.terrain.json` | |
| Ground beside the line, 2 m or finer | | | |
| Tracks of the yard and beside the line | | kit field `railM` | |
| Buildings, roads, water | | `public/stations/<id>.json` | |
| Coastline; outlines of wide bridges and wharves | | `coast.mjs`; `refs:stations -- decks` | |
| Mountains beyond 9 km | | `farskyline.py` | |
| Land beside the open line | | `legscape.py` | |
| Houses beside the open line | | `legtowns.py` | |
| Streets beside the open line | | `legroads.py` | |
| Streets, paths and streams across the open line | | `legcrossings.py` | |
| Station building | | `public/stations/<id>.hero.glb`, `docs/landscape/stations/arch/<id>.arch.json` | |

## 3. Videos and pictures

| Link | Shows | Valid from, to (metres from the stop) |
| --- | --- | --- |

## 4. Views

Five or more fixed cameras, each with a real picture. Give the JSON for `--shots` ([`CHECKS.md`](CHECKS.md)).

## 5. Strip list

| From, to (m) | Left | Right | Crosses, level | Source |
| --- | --- | --- | --- | --- |

## 6. Detail of the window corridor (round 3)

Rules: [`CHECKS.md`](CHECKS.md), section 12. Mark each value **measured**, **mapped**, or **estimated**, and tag new textures/models as **Shared** or **Leg** ([`ASSET_LOADING.md`](../../ASSET_LOADING.md)).

| Item | Rule / class | Source | Asset class | Verified |
| --- | --- | --- | --- | --- |
| Bridge materials & `BRIDGE=128` | | | | |
| Road markings, ramps & OSM `highwayFurniture` | | | | |
| Intersection signals (outer-curb, simple cycle) | | | | |
| Interchange levels, twist clamp & clearances | | | | |
| Building facades & hero GLB material keys (`StationBuilder.ts`) | | | | |
| Terrain voids, watertight portals & `ShoreDressing` (`9.5 m`) | | | | |
| Dwell / throat exit buffer & tri-light QA (`/tmp/<task>/`, `kit.reveal >= 0.99`) | | | | |

## 7. Suspicious places

Rounds 4 and 5. Verdict: right as drawn, wrong map data, our step is wrong, or not decided.

**Inspector of the open line**, one row for each leg and each PR: version or commit, rows in all, `thing-in-train` and `land-over-rail`, new and gone.

| Leg | Commit | All | In train, over rail | New | Gone |
| --- | --- | ---: | ---: | ---: | ---: |

**Places:** the worst 20 rows of the leg, the worst 3 of each kind, and what the eye found. For the open line write the km from the first stop and the side.

| No. | Place (km and side, or m; lat/lon) | What the rule or the eye saw | Object in the source | Second source | Verdict | Fix, or why not |
| --- | --- | --- | --- | --- | --- | --- |

## 8. Known traps

## 9. Budget left

Pack size, leg size, Shared boot (`<= 12 MB` target / `<= 20 MB` CI cap), Initial JS (`<= 550 KB` gz, lazy `profile.ts`/`bends.ts`), `StationKitRoad <= 15/16` texture slots, iOS JSC stack `<= 35`, and frame rate with the machine named ([`ASSET_LOADING.md`](../../ASSET_LOADING.md)).

## 10. Work packages

Packages B–E must meet the [Pass-1 Single-Shot Flow + 4-Quadrant Full-Frame Visual Gate (v3)](../../../.agents/skills/area-design/SKILL.md#pass-1-single-shot-flow--4-quadrant-full-frame-visual-gate-v3); the full `20 km × 5 km` refinement pass (`corridor-segment-refine`) stays unchanged.

| Package | State | Next step |
| --- | --- | --- |
| A Data | | |
| B Ground and tracks | | |
| C Roads and edges | | |
| D Station building | | |
| E Line to the next stop | | |

## 11. Record

PRs, passes, top gap left, measured values, estimated values. No diary: a fault that can come back becomes a check.
