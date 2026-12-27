# Brief: California Zephyr Westward Kickoff (Chicago Union Station → San Francisco Bay)

> Method & Pass-1 gate: [`.agents/skills/area-design/SKILL.md`](../../../.agents/skills/area-design/SKILL.md#pass-1-single-shot-flow--4-quadrant-full-frame-visual-gate-v3).
> Segment refinement workflow: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).

This brief prepares the westward push along the **Amtrak California Zephyr** from **Chicago Union Station** (`chicago-union`, open) to **San Francisco Bay** (`san-francisco-bay`) so every new leg lands near-finished on its very first PR using the **Build-Time Refinement Baseline v2** (PRs #615–#640).

## 1. Current Repo State & Direction Convention

- **Direction convention (`src/world/GlobalRailNetwork.ts`):** The planetary loop indexes the California Zephyr **eastbound** from station `131` (`san-francisco-bay`) to station `150` (`chicago-union`). Each westward build wave therefore opens the next preceding station ID (`149 galesburg`, then `148 osceola`, `147 omaha`, …) and names its line config in loop travel order (`<west>-<east>.json`, e.g. `galesburg-chicago-union.json`), matching the convention already used by `chicago-south-bend.json` and `OPEN_SECTIONS` in `src/world/openStations.ts`.
- **What exists on `main` today:**
  - `chicago-union` (#150) is already **open** with `public/stations/chicago-union.hero.glb`, kit, pack, and the eastbound `chicago-south-bend` leg (`docs/landscape/areas/chicago-south-bend.md`).
  - Wave 1 (`galesburg` #149, `osceola` #148, `omaha` #147, `lincoln-ne` #146) is **open on `main`** (`OPEN_SECTIONS` in `src/world/openStations.ts`, with `lincoln-ne-omaha` in the PR #677 US residential pilot).
  - The remaining 15 western stops (`hastings-ne` #145 through `san-francisco-bay` #131) already have base OSM extractions on disk (`docs/landscape/stations/osm/<id>.json` and `<id>.massing.json.gz`), plus reference cards where generated, but do not have `arch/<id>.arch.json`, `hero.glb`, station kits (`STATION_KIT_IDS`), or `tools/station-refs/lines/<west>-<east>.json` configs yet.

## 2. Westward Leg Sequence (Repo-Verified Data)

All station IDs, elevations (`elevM`), regions, tiers, and route-table leg distances (`realDistanceKm`, marked **estimated** until traced with `openline.py` against real BNSF/UP tracks) come directly from `src/world/GlobalRailNetwork.ts` (**19 legs, 3,665.0 km** total):

| Wave | Leg Config (`<west>-<east>`) | West Stop (to open) | East Stop | Elev (W → E) | Route-Table km *(est.)* | Region | West Tier |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| **W1 · Midwest Plains (IL / IA / NE) — open on `main`** | `galesburg-chicago-union` | `galesburg` (#149, open) | `chicago-union` (#150) | `235 → 181 m` | `280.0` | `great-plains` → `great-lakes` | `regional` |
| W1 *(open)* | `osceola-galesburg` | `osceola` (#148, open) | `galesburg` (#149) | `345 → 235 m` | `321.0` | `great-plains` | `regional` |
| W1 *(open)* | `omaha-osceola` | `omaha` (#147, open) | `osceola` (#148) | `314 → 345 m` | `204.0` | `great-plains` | `regional` |
| W1 *(open, #677 pilot)* | `lincoln-ne-omaha` | `lincoln-ne` (#146, open) | `omaha` (#147) | `358 → 314 m` | `91.0` | `great-plains` | `regional` |
| **W2 · High Plains → Front Range (NE / CO)** | `hastings-ne-lincoln-ne` | `hastings-ne` (#145) | `lincoln-ne` (#146) | `587 → 358 m` | `161.0` | `great-plains` | `regional` |
| W2 | `mccook-hastings-ne` | `mccook` (#144) | `hastings-ne` (#145) | `764 → 587 m` | `217.0` | `great-plains` | `regional` |
| W2 | `fort-morgan-mccook` | `fort-morgan` (#143) | `mccook` (#144) | `1318 → 764 m` | `302.0` | `great-plains` | `regional` |
| W2 | `denver-union-fort-morgan` | `denver-union` (#142) | `fort-morgan` (#143) | `1580 → 1318 m` | `130.0` | `great-basin-rockies` → `great-plains` | `hub` |
| **W3 · Rockies & Great Basin (CO / UT / NV)** | `glenwood-springs-denver-union` | `glenwood-springs` (#141) | `denver-union` (#142) | `1756 → 1580 m` | `224.0` | `great-basin-rockies` | `regional` |
| W3 | `grand-junction-glenwood-springs` | `grand-junction` (#140) | `glenwood-springs` (#141) | `1397 → 1756 m` | `140.0` | `great-basin-rockies` | `regional` |
| W3 | `helper-grand-junction` | `helper` (#139) | `grand-junction` (#140) | `1773 → 1397 m` | `241.0` | `great-basin-rockies` | `halt` |
| W3 | `salt-lake-city-helper` | `salt-lake-city` (#138) | `helper` (#139) | `1288 → 1773 m` | `174.0` | `great-basin-rockies` | `hub` |
| W3 | `wendover-salt-lake-city` | `wendover` (#137) | `salt-lake-city` (#138) | `1291 → 1288 m` | `208.0` | `great-basin-rockies` | `halt` |
| W3 | `elko-wendover` | `elko` (#136) | `wendover` (#137) | `1544 → 1291 m` | `168.0` | `great-basin-rockies` | `regional` |
| W3 | `winnemucca-elko` | `winnemucca` (#135) | `elko` (#136) | `1310 → 1544 m` | `194.0` | `great-basin-rockies` | `regional` |
| **W4 · Sierra Nevada & Bay (NV / CA)** | `reno-winnemucca` | `reno` (#134) | `winnemucca` (#135) | `1373 → 1310 m` | `276.0` | `california-sierra` → `great-basin-rockies` | `regional` |
| W4 | `truckee-sierra-reno` | `truckee-sierra` (#133) | `reno` (#134) | `1773 → 1373 m` | `45.0` | `california-sierra` | `halt` |
| W4 | `roseville-truckee-sierra` | `roseville` (#132) | `truckee-sierra` (#133) | `50 → 1773 m` | `134.0` | `california-sierra` | `regional` |
| W4 | `san-francisco-bay-roseville` | `san-francisco-bay` (#131) | `roseville` (#132) | `6 → 50 m` | `155.0` | `california-sierra` | `hub` |

> **Next leg to build (W2 starts here):** `hastings-ne-lincoln-ne` (opening `hastings-ne` #145 west of open `lincoln-ne` #146; W1 `galesburg`–`lincoln-ne` is already open on `main`). Check `setsOutTailFirst` in `src/world/openStations.ts` when extending the US section westward so car order and platform side remain continuous through `lincoln-ne`.

## 3. First-PR Readiness Checklist (Ship Near-Finished on Pass 1)

Every California Zephyr leg PR must check all seven boxes before opening:

1. **Real trace, datum, bearing & terrain integrity:** Trace real BNSF/UP track with `openline.py` (verify endpoints vs map and rail length ratio `<= 1.4`); **verify every station kit's `frame.travelBearingDeg` matches the actual leg departure heading** (never straight-line chord dot-product alone, preventing 180°-reversed packs like `chicago-union`); match `chicago-union`'s handoff height seamlessly (`npm run check:heights -- --fetch` = `ok`); scrub any AWS Terrarium / 3DEP void or row-ringing spikes in `scape.ts` (`voidCells === 0` in `verifySegment.mjs`, `#631`).
2. **Roads, `BRIDGE=128` & OSM highway furniture on Pass 1:** Configure `roads.widths: "mapped"`, `crossings.gradeSeparatedRoadsOnly: true`, and `towns.buildingTags: true` in `tools/station-refs/lines/<west>-<east>.json` before the first bake (`legcrossings.py` → `legroads.py` → `legtowns.py` → `lines.mjs`). Verify `BRIDGE=128` bits are emitted (`verifySegment.mjs`), overbridge ramps use dynamic `overbridgeRampM()` + retaining walls with lateral twist clamped on divided ramps (`#638`, `#640`), multi-width midpoint ridge clearance holds, and `highwayFurniture.ts` places only real-OSM-driven barriers/guardrails/poles with `overCrossingSegs` merge-lane suppression.
3. **Hero station GLB material keys & signage:** For every Tier 1/2 station (`galesburg`, `omaha`, `denver-union`, `salt-lake-city`, `reno`, `san-francisco-bay`, etc.), audit every Blender material name in the hero GLB against `bindHeroStationGlb` in `src/stations/StationBuilder.ts` (zero untextured Play-Doh fallback, `#639`), pass `npm run check:station-heroes`, and back signage with real Wikimedia/Panoramax photos (`station-signage`).
4. **Landmarks, portals & water clearance:** Author major bridges/viaducts (e.g. Mississippi River at Burlington, Missouri River at Omaha, Moffat Tunnel / Glenwood Canyon viaducts, Donner Pass tunnels, Carquinez / Bay bridges) as dedicated Leg-class Meshopt GLBs (`build-leg-landmarks.mjs`); verify tunnel portals sit watertight (`#640`), and keep `ShoreDressing.ts` `9.5 m` clear of rails (`#627`).
5. **Budgets, lazy loading & SSR/KTX2/JSC guards:** Keep `profile.ts`, `bends.ts`, `scape.ts`, `roads.ts`, `towns.ts`, `crossings.ts`, `rivers.ts`, and `landmarks.ts` strictly lazy-loaded (`#605`); stay within `Initial JS <= 550 KB gz`, `Shared boot <= 12 MB` target (`<= 20 MB` CI cap), `Leg <= 120 MB`, `Pack <= 8 MB raw / <= 3 MB gz` (`npm run check:budgets`); keep `StationKitRoad <= 15/16` texture slots, iOS JSC stack `<= 35`, lazy SSR module caches (`kitWater.ts`, `#636`), and KTX2 idle-mode drain (`#622`).
6. **Inspector & area checks:** Run `node tools/station-refs/suspects.mjs --line <west>` (`0` `thing-in-train`, `0` `land-over-rail`, verdict on worst 20 rows), `node tools/station-refs/verifySegment.mjs --segment <west>-<east>-s01`, `npm run test:areas`, `npm run docs:check`, and `npm run check:skills`.
7. **Departure 2-min + Arrival 2-min video gate & tri-light `WINDOW` QA (implementation, refinement, verification):** Record or step-capture video or dense frame sequences covering **the first 2 minutes after departure** AND **the last 2 minutes approaching arrival** (both seated `WINDOW` view and elevated overview), **cross-check and inventory every `suspects.mjs` entry falling inside those two windows**, and fix all P0/P1 visible defects before merging. Save all Before/After screenshots/videos under `/tmp/<task>/` (never `brain/` or git), always wait for `kit.reveal >= 0.99`, include close-up crops on junctions, ramps/merge lanes, portals, and hero facades, and verify `0` console/page errors across `13:00` midday, `18:36` golden hour, `21:18` dusk/night, and seated `WINDOW` view before opening the PR.
