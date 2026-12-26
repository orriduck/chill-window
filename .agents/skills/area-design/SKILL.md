---
name: area-design
description: The one method for building scenery - a station area and the line to the next stop. Five rounds - collect the data, build it, refine it, find suspicious places, check them against a second source and fix them. Load it before you build or improve a station, its surroundings or the open line, before you choose the next scenery task, and when you write an area card.
---

# Area design

One area is one station and the line to the next stop. This skill is the only method and the only place for the order of work. The other skills say **how** to build one part.

**The test:** a new worker gets this skill, one area card and one brief, and delivers without a question.

```mermaid
flowchart LR
  R1[1 Collect] --> R2[2 Build] --> R3[3 Refine] --> R4[4 Find suspicious places] --> R5[5 Cross-check and fix]
  R5 -- a place is left --> R4
  R5 -- an input was wrong --> R1
  R5 -- list closed --> Open[Open the station]
  I([Inspector of the open line]) -. baseline .-> R2
  I -. after each pass .-> R3
  I -. ranked list .-> R4
  I -. nothing new .-> Open
```

| You need | Read |
| --- | --- |
| The input and the state of an area | Its card in [`docs/landscape/areas/`](../../../docs/landscape/areas), made from [`TEMPLATE.md`](../../../docs/landscape/areas/TEMPLATE.md). Filled example: [Zürich HB](../../../docs/landscape/areas/zurich-hb.md) |
| Swarm-ready `20 km × 5 km` corridor refinement pass (6 lenses) | [`corridor-segment-refine`](../corridor-segment-refine/SKILL.md), planner [`planSegments.mjs`](../../../tools/station-refs/planSegments.mjs), card [`docs/landscape/segments/TEMPLATE.md`](../../../docs/landscape/segments/TEMPLATE.md) |
| Rounds 1 and 2: scripts, their order, traps of the data | [`TOOLS.md`](../../../docs/landscape/areas/TOOLS.md) |
| The inspector, and rounds 3 to 5: which check, when, and how to run it | [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md) |
| Pins, sources and faults of a known station | [`NOTES.md`](../../../docs/landscape/stations/NOTES.md) |
| Work that is ready to start | Briefs: [California Zephyr westward kickoff](../../../docs/landscape/areas/brief-california-zephyr.md), [lake-side seat](../../../docs/landscape/areas/brief-lake-seat.md), [Innsbruck, Salzburg and Sargans stations](../../../docs/landscape/areas/brief-alpine-stations.md), [Boston to Portland, the rest](../../../docs/landscape/areas/brief-boston-portland.md) |

**Who owns what.** Each fact about a part is in one skill.

| Part | Skill |
| --- | --- |
| Where the line runs, stops, reversals, signals, bridges and tunnels of the line | [`railway-craft`](../railway-craft/SKILL.md) |
| Every rail, sleeper, switch, yard and bed | [`track-tool`](../track-tool/SKILL.md) |
| City to 10 km: streets, road levels, houses, ground, station packs | [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md) |
| Station building, platforms, signs | [`station-craft`](../station-craft/SKILL.md) |
| Open line: land, forest, grass, horizon, regions; all water and shores | [`en-route-scenery`](../en-route-scenery/SKILL.md) |
| Look of a region | [`LANDSCAPE_PLAN.md`](../../../docs/LANDSCAPE_PLAN.md) |
| Trains, outside and inside | [`rolling-stock-craft`](../rolling-stock-craft/SKILL.md) |
| Score of a finished area or of a train | [`landscape-acceptance`](../landscape-acceptance/SKILL.md), [`train-acceptance`](../train-acceptance/SKILL.md) |

## The inspector runs in every round

`node tools/station-refs/suspects.mjs --line <first station of the leg>` builds an open leg with the code of the game, measures it and lists the faults, the worst first. No browser, no build, 5 to 20 s for a leg, about 50 s for all. It decides what you fix next, and if a PR is ready. Commands, kinds and the comparison: [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md), "The inspector of the open line".

| When | Do | Go on when |
| --- | --- | --- |
| **Before the first change** | Run it on fresh `main` with `--json`, and keep the file. This is the baseline | You have the counts of each leg you will touch |
| **Round 2, after each package** | Run it again and compare | Nothing new. No `thing-in-train` and no `land-over-rail` on the leg |
| **Round 3, before and after each pass** | Take the next fault from the top of the list. Compare after the fix | The kind you worked on went down, no other kind went up |
| **Rounds 4 and 5** | The list is the first half of round 4. Run it again after each fix and after the last bake | The worst 20 of the leg and the worst 3 of each kind have a verdict |
| **Before the PR is ready** | Rebase, run it on `main` and on your last commit, compare | No new row, or a verdict for each. The table of counts is in the PR text |

- **Which legs?** Data of one line: that leg. A kit, a ground file or a rail height of a station: the legs on both sides. Shared code for land, streets, bridges, rivers or houses: `--line all`.
- **Fix from the top, by cause.** Look at the worst five of a kind first: one rule is often behind hundreds of rows. A bridge wall in the train came from one builder at seven places (#599).
- **Counts alone hide a fault.** One gone and one new give the same number. Compare the rows.
- **A new leg has no baseline,** so each of its rows is new. The tool reads only open legs: add the station to `openStations.ts` on your branch first.
- **What it does not measure:** trees, landmark models, masts, signals, signs, rails and ballast, all that a station kit draws, colours and paint. It does not know the real place either: it compares the game with its own land and map data. A bridge that the data does not have, or a street at a wrong but smooth height, gives no row. Rounds 4 and 5 say who looks at these.

## Fixed decisions of the owner

- The line follows the real track. Never move a building to make room for the line: a building on the path is a track fault.
- No leg opens on a made-up line or height.
- Never lower the detail of anything near the camera. Save cost far away or out of view.
- A steady 45 fps on a named machine decides. Draw calls and triangles only help to find a cause.
- The first 150 m beside the train need cover: grass, fields, trees, fences. True ground alone looks empty (#511).
- One season model: date, latitude and height set leaves, grass and snow. No rule for one place.
- The train goes through an open stop without a turn, a jump or a rebuild (#566).
- Look at Google Earth, satellite pictures, videos and photos. Never copy them. Write each data source and its licence in `REFERENCES.md`.
- Limits are in [`AGENTS.md`](../../../AGENTS.md) and [`ASSET_LOADING.md`](../../../docs/ASSET_LOADING.md): shared files, files of one leg, one station pack.

## Round 1: collect the data

**Input:** the station id, the next stop, the card if there is one.

**Steps**

1. **Fix the line.** Trace it. Print it as lat/lon at 0, 5 and 10 km on both sides and compare it with the map. Compare the traced length with the real rail distance. A small error number is no proof: the tracer can follow the wrong branch well.
2. **Get the height** of the rail and of the ground beside it, in one height datum, from a survey or a fine ground model. Where LiDAR exists, take class 2 ground and class 17 decks; where it does not, use the DEM and photo trend marked **estimated** (do not hand-enter control heights). A map tag says that a road crosses. It often does not say if the road is above or below, and never how high. Compare rail and ground along the whole leg: the line to Portland was level for 311 km, and no test saw it. `npm run check:heights` does this for every open leg in 3 s. For a new or moved line, run it once with `-- --fetch`.
3. **Get the map data:** tracks, streets (with `lanes`, `oneway`, `surface`, and crossing tags when present), houses (with `building:material`, `building:colour`, `roof:shape` when present), water with coastline, bridge outlines (with `bridge:structure`/`material`), land cover.
4. **Find pictures:** a cab video of the same line, photos of the building, an aerial view. Write down where the video and the game part. Beyond that point the video proves nothing. Bind each key frame to its km, side, and valid span so the **window-visible corridor** can be aligned: near (`0–150 m`), mid (`150–600 m`, 3D roads), and far (`600 m–2 km` / `2–10.5 km` SDF).
5. **Make the strip list.** One row per 100 m to 3 km, then one per 500 m, for each side: ground against the rail, what stands within 50 m, and each street, ramp, railway and river that meets the line, with its level. A long bridge also needs its deck width, its piers, what runs under it and a photo from below. From New York to Vancouver, start with the leg table of [issue #574](https://github.com/orriduck/chill-window/issues/574): bridges, tunnels, roads above or below, water and side, with the kilometre and the OpenStreetMap object.
6. **Fill the card.** Mark each input: have, missing or not needed. Mark each value: measured, mapped or estimated.

**"The map does not have it" is a claim that needs proof.** #571 said that a wharf had no outline. It had one (#573). Ask the map for everything at the place, not for the tag you expect ([`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md), "What does the map hold here"), and write the query in the card.

**Tools:** `npm run refs:stations -- <step>`, `openline.py`, `legscape.py`, `legtowns.py`, `legcrossings.py`, `legroads.py`, `lines.mjs`. Order and inputs: [`TOOLS.md`](../../../docs/landscape/areas/TOOLS.md).

**Output:** the card with its strip list, and the data files. This is package A below.

**Stop when** line, rail height and ground agree in one datum, `npm run check:heights` says `ok` for the leg, and no input is without a mark. Do not wait for a perfect source: an estimate that is marked is enough to go on.

## Round 2: build it

**Input:** the card, and the baseline of the inspector. Take pictures of its worst places (`--each 1 --sheet`) and of your views as "before".

**Steps.** Do the packages in this order. Each one is one PR that can go live alone. Place first, look later: put each thing at its real place, level and count, with the shared parts. Tune nothing yet.

| Package | Needs | Output | Done when |
| --- | --- | --- | --- |
| **A. Data** | Open data | Round 1 | Round 1 may stop |
| **B. Ground and tracks** | A | Yard, beds, ballast, grass, water | No track ends in the open, no bed floats, the line has the tracks of the map: two where it has two, and each junction and flyover |
| **C. Roads and edges** | A, B | Bridges, cuttings, walls, fences | Each crossing of the strip list stands at its level: deck, opening or level crossing. The inspector has no new `street-*`, `bridge-*` or `land-*` row. The eye finds no wrong side, missing deck or double copy: the tool cannot see these. Meet the build-time baseline below (outer-curb signals, crossings, `BRIDGE=128`); leave deep polish, photo calibration and edge cases for round 3 |
| **D. Station building** | A, photos | Hall, front, platforms | Each front faces the right street |
| **E. Line to the next stop** | A, C | Open line, towns, horizon | The inspector has a verdict for the worst 20 rows of the leg. The end of the city data cannot be seen, the next stop is reached at its real height, and the 2 km seam between 3D streets and painted streets shows no break |

- If D is good enough today, do B, C and E first. The rider sees the throat longer than the front.
- **Take the real thing before you tune a copy.** Real tracks, land, houses and streets each took one script.
- **All layers read the same land.** Ground, forest, grass, houses, fences, water, fog and skyline use one source. The layer that does not is the visible edge.
- **Use a rule, not a list of places. Use a ratio, not a size.** "Falls more than 0.36 of its length" removes a house on a cliff. "Falls more than 5 m" also removed a real village.
- **One model for each place and each thing.** When the new model stands, take the old one out in the same PR. The Columbus Avenue bridge showed twice (#568).

**Tools:** the skill of each part, then `npm run packs:bake` and `npm run build`.

**Output:** one PR for each package, with a bake that passes.

### Build-Time Refinement Baseline v2 (shift-left, PRs #615–#640)

Every new station or open-line PR lands this structural, material, and asset-hygiene baseline during Round 2 so known regressions ship fixed on the first PR instead of deferring to post-pass refinement. The full `20 km × 5 km` refinement workflow ([`corridor-segment-refine`](../corridor-segment-refine/SKILL.md)) stays unchanged in scope, rigor, and steps.

- **Road & bridge elevation math (`#634`, `#638`, `#640`):** Real OSM widths (`roads.widths: "mapped"`), `BRIDGE=128` flags baked on the first pass (`tools/station-refs/legroads.py`, `tools/station-refs/portland/towns.mjs`), connected bridges/underpasses/MUTCD grade crossings; dynamic `overbridgeRampM()` + smoothstep + concrete retaining walls (never fixed `BLEND_M = 8` waterfall drops); unified lateral weight & cross-slope clamp on divided highway ramps (`cls <= 1 || (cls === 5 && oneway)`) so crests never twist into pyramids; multi-width midpoint ridge clearance (`src/world/stations/legRoads.ts`); honest `tools/station-refs/lib/openLine.mjs` recognition of `road.bridge` + `EDGE_CONCRETE_CODE`.
- **OSM-driven highway furniture & intersection signals (`#585`, `#640`):** Drive Jersey barriers, W-beam guardrails, streetlights, and delineators from real OSM fields (`cls`, `oneway`, `bridge`, `halfM`) + MUTCD/AASHTO norms (`src/world/stations/highwayFurniture.ts`) — zero guessed green exit/destination boards; suppress ramp guardrails overlapping `overCrossingSegs` on merge lanes; keep outer-curb signal poles clear of asphalt and crosswalks.
- **Hero GLB material keys & signage (`#606`, `#639`):** Verify every Blender material name in new station hero GLBs against `src/stations/StationBuilder.ts` (`bindHeroStationGlb`) so zero meshes fall back to untextured plastic (preventing the 12-station Play-Doh bug); ship photo-backed nameplates, track/platform labels, and wayfinding per [`station-signage`](../station-signage/SKILL.md).
- **Terrain, water, portal & SSR/KTX2 integrity (`#622`, `#627`, `#631`, `#636`, `#640`):** Scrub AWS Terrarium / 3DEP void & row-ringing spikes in `scape.ts` before opening (`-181 m` Niantic abyss); verify tunnel portals are watertight extruded arch headwalls with interlocking voussoirs (no floating domino blocks); maintain the `9.5 m` rail-clearance guard in `src/world/water/ShoreDressing.ts`; avoid circular top-level module-load values that crash Node v26 SSR `tools/station-packs/bake.mjs` (`src/world/water/kitWater.ts`); preserve KTX2 queue idle-mode draining (`src/core/ktx2Loader.ts`).
- **Textures, lazy line data & shader/stack budgets (`#605`, `#613`–`#617`, `#626`):** Real-scan CC0 KTX2 PBR maps + 3-tap hex-lattice anti-tiling (`src/world/surfaceShading.ts`; zero WebP in `public/textures/`) and sin-free IGN in `ditherMask`/`lodCut`; strictly lazy `loadProfile`/`loadBends` imports; honest boot vs lazy classification (`scripts/ci/check-asset-classes.mjs`: Shared boot `<= 12 MB` target / `<= 20 MB` CI cap, Initial JS `<= 550 KB` gz); keep `StationKitRoad <= 15/16` fragment texture slots and `Fn().toVar()` iOS JSC stack depth `<= 35` (`src/__tests__/core/iosStackSafety.test.ts`).
- **Leg landmarks & curl-back guards:** Build dedicated Blender Meshopt hero GLBs for major leg landmarks with the leg (`tools/asset-studio/build-leg-landmarks.mjs`), keep zero `thing-in-train` / `land-over-rail` suspects (`node tools/station-refs/suspects.mjs --line <first station>`), and keep `KitPlacer.farBlocked()` guarding 10 km kits against curling-line overlap.
- **Station pack bearing & side sanity check (`travelBearingDeg`):** Verify every station kit's `frame.travelBearingDeg` matches the actual traced departure and arrival heading (`tools/station-refs/rideWays.json` / satellite map, `< 45°` tolerance), and confirm `public/stations/<id>.json`, `docs/landscape/stations/osm/<id>.json`, and `docs/landscape/stations/arch/<id>.arch.json` agree on `travelBearingDeg` and `platformSideInGame`. Whenever a station's track axis sits within `±15°` of perpendicular to the straight-line chord (`routeBearingDeg`, e.g. Chicago Union Station N–S `177.7°/357.7°` vs `82.6°` chord), chord dot-product alone flips the entire 10 km city 180° — never trust it without checking real satellite/track geometry. Always verify station-building side (`left`/`right`) and river/lake side from real coordinates, not text summaries.
- **Urban tunnel & waterfront tree guards (`isCityCover` / `insideStationKitWater`):** Any surveyed tunnel (`TUNNELS` in `profile.ts`) under flat city streets, air-rights buildings, or rivers longer than `FREE_COVER_MAX_M = 800 m` (or inside a station kit's flat urban core) MUST be guarded by `isCityCover(s)` (`WorldSpline.ts`), `rockBoreFactor(s)` (`UnifiedWorldSurface.ts`), and concrete box cover (`WorldStreamer.ts`) on **both** arrival and departure sides (preventing 50 m snow-capped rock cliffs in downtown Chicago and Midtown Manhattan/Queens East River Tunnels). Ensure every tree placement path in `ForestLodSystem.ts` (general forest, mapped OSM `kitTrees`, and `fieldRowTrees`) skips `insideStationKitWater(wx, wz)` so urban riverfronts never grow underwater trees.
- **Departure 2-min + Arrival 2-min video/frame-sequence & suspect audit gate (mandatory for implementation, refinement, and verification):** Every leg/corridor initial implementation, refinement, and verification pass must record or step-capture video or dense frame sequences covering **the first 2 minutes after departure (`0..+2.5 km`, exact launch ~1.62 km)** AND **the last 2 minutes approaching arrival (`-2.5..0 km`, exact braking ~1.68 km)** (both seated `WINDOW` view and elevated overview), cross-check and inventory every `suspects.mjs` entry inside those two windows, compare against real satellite/photos/cab video, and fix all P0/P1 visible defects before merging.
- **Screenshot, 4-quadrant full-frame & tri-light QA discipline:** Save ALL Before/After screenshots under `/tmp/<task>/` (never `brain/` or git), always wait for `kit.reveal >= 0.99`, inspect close-up crops on junctions/ramps/portals/facades, and verify 0 console/page errors across `13:00` midday, `18:36` golden hour, `21:18` dusk/night, and seated `WINDOW` view (`#607`) before opening PR. **Never mark a shot `PASS` from the center subject alone:** perform a **full-frame 4-quadrant + edge scan** on every screenshot for dead-end/cut-off streets stopping in grass or at embankments/rivers, floating slabs/wings/piers, buildings kissing water or clipping tracks/roads, and stretched/diagonal UV stripes; also run `suspects.mjs` within `±1 km` of every major landmark bridge/crossing. Any visible broken street, floating edge, or clipping defect in frame is an immediate blocker (never waived as non-blocking).

**Stop when** the "Done when" of the package holds, the build-time baseline above is met, and the inspector shows nothing new. Leave deep visual polish, photo fidelity, micro-transitions, and edge cases for round 3 and `corridor-segment-refine`.

## Round 3: refine it

**Input:** a package that stands, its photos, and a fresh list of the inspector.

**Steps**

1. **Start with the list, then look at what it cannot see.** Geometry faults of the open line come from the inspector: take sheets of its worst places, do not search for them by riding. Use the ride sweep for the city end of the leg (every 50 m to 11 km), for tunnel mouths and covers (every 5 m), and for one place each 5 km of the open line. Open each sheet. Take stills from one real ride video at the same places, muted and paused. At a viaduct look from the street too.
2. **List all faults** before you fix one: the rows of the inspector, then what you saw: place, side, share of the picture x seconds in view.
3. **Sort by cause**, not by place. Something in the train or over a rail comes first. Then the cause with the largest share. When two tie: height and openness, ground and tracks, edges near the line, buildings, furniture.
4. **Fix the cause.** Do other stations have it? If yes, change the shared step and look at two other places. If no, change the data of this area. Never add code for one station, and never hide a fault by deleting a real thing.
5. **Prove.** Take the same places again on the built site: same date, hour and weather. Keep the change only if the picture is closer to the real one.

Round 3 refines five corridor details once the geometry holds (first used from Providence to Boston, now on all open lines; rules and pass bars in [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md)):

- **Bridge materials** — structure/material class (concrete box, painted/weathering steel girder, masonry arch, cable-stayed/truss) and matching parapets, soffit shading, and pier wear.
- **Road markings** — country and lane rules from `lanes`/`oneway`/`surface`, stop lines and arrows only inside `0–600 m`, cleared inside junction polygons, with light wear.
- **Intersection signals** — pole vs mast-arm/gantry chosen by road width and country rule, placed behind the stop line facing oncoming traffic, with simple shader-driven red/amber/green phase cycling (no extra runtime `PointLight`).
- **Interchange levels** — clearances, approach grades, continuous deck/wall joins, and merged same-height ramps (LiDAR-checked where present; DEM trend marked **estimated** otherwise).
- **Building facades** — regional wall/window/storefront templates, bay/cornice/sill relief, glass/interior parallax variation, and photo-calibrated palettes inside the window corridor.

**Asset classes and departure buffer.** Classify every new material or texture as **Shared** (generic rules, noise LUTs, base prop models; `public/models`, `public/textures`) or **Leg** (station/route-specific KTX2 facade atlases, landmark bridges, refined attributes; station pack or leg folder registered in `legDownload.ts` and `check-asset-classes.mjs`), within [`ASSET_LOADING.md`](../../../docs/ASSET_LOADING.md). Keep dwell and slow-throat departure speed generous enough to absorb leg preload and GPU compile time without breaking seamless stops.

For many similar things (stops, houses, bridges), build three samples, put each beside its photo, correct the shared part, then build the rest. The 30 stops to Portland were made so (#513).

**Tools:** `suspects.mjs --line`, `ride-sweep.mjs`, `probe-track-joins.mjs`, `probe-station-hero.mjs` ([`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md)).

**Output:** the table of counts before and after, pictures before and after, the top gap that is left, and the number of passes, all in chat and in the PR text.

**Stop when** the inspector shows nothing new and the sweep shows no fault that a rider sees from the seat, or after three passes in one package, or after two passes with no closer view. Report the gap that is left. A package that stops on the number of passes stays open.

## Round 4: find suspicious places

Your eye finds what it expects. This round uses rules and numbers that do not know what you built. It changes nothing: it only makes a list.

**Input:** a fresh bake and build. Do it after round 3, and again after each bake that changes data or shared code.

**First the two lists.** They need no browser.

| Where | How |
| --- | --- |
| Open line | The inspector: `node tools/station-refs/suspects.mjs --line <first station>`. Something in the train, land over the rail, a cliff, a bridge drawn as a bank, a street that hangs, is buried, has a gap or stops at the line, a house in the air, in the land or in a street |
| Station | `node tools/station-refs/suspects.mjs <id>`: seconds. A street or house in the water, a bridge to nowhere, a street through a house, a very large building. It reads 3 km without `--reach` |

**Then what the lists do not measure.**

| Look for | How |
| --- | --- |
| Broken, buried or hanging tracks; kit geometry in the box of the train | The bake stops on a new one. `node tools/station-packs/trackCheck.mjs` prints the old ones too, in about 50 s |
| Trees in the air or on the track | `npm run audit:loop -- --leg <first station>`, in parts side by side |
| Landmark models, masts, signals, signs | By eye, from the front and the side window at each one. A model has no clearance check outside the bake: look along the rail |
| A wrong height | `npm run check:heights`: rail and ground of the leg must rise alike. Read what `legcrossings.py` prints: a level crossing far from 0 m |
| A bridge, tunnel or road that the data does not have, or that is on the wrong side or level | Go through the strip list or the table of #574. The inspector already covers the ones that the data has |
| Data that got lost or doubled | Compare the counts of houses, streets and tracks and the pack sizes before and after the bake. A change that you cannot explain is a suspect |
| A line that is too long | Traced length against the real rail distance: over 1.4 times is another line, some km more is a loop |
| The end of a data set | The same view 500 m before, at, 500 m and 2 km after each end, in one row |
| An open or flat horizon | The count of low directions ([`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md), check 1) |
| A thin wall alone, a sharp corner, a very small or flat house | Often our own simplification: a bus shelter had lost its corners and stood as a wall (#573) |
| A step in a street or a low bridge where the heights come from LiDAR | `node tools/station-refs/corridorCheck.mjs --levels <id>`: under 1 s. Today Boston South only |
| Paint, crossings and signals | By eye: stripes inside the lanes, no paint in a junction, poles beside the road and not in it |
| A turn, a jump or a rebuild at a stop | Ride through each inner stop, both ways. `seamlessRide.test.ts` checks the cars; only the ride shows the scenery |
| A wrong label | Open the Itinerary and select each open leg: a leg on real rails is solid, "Real map data". Boston to Portland was dotted although its line was real (#572) |
| New textures and models without a class | Shared or Leg, and `npm run check:budgets` |

**One cruise audit.** Clipping, missing facades, crushed shadows and Long Animation Frames over 50 ms belong to one headless ride along the track, at noon **and** at low sun. A place that is good at noon only stays on the list. One command for all of it is planned: until then run the parts on the same build. Always include the **Departure 2-min + Arrival 2-min video/frame-sequence & suspect audit gate** (seated `WINDOW` + elevated overview, cross-inventorying every `suspects.mjs` entry inside both windows; all P0/P1 visible defects fixed before merge). Parts, limits and traps: [`landscape-acceptance`](../landscape-acceptance/SKILL.md), section 4c.

| Look for | How, today |
| --- | --- |
| Clipping | The bake and the inspector (`thing-in-train`). By eye only for models, masts and signals: front and side pictures of `scripts/ride-sweep.mjs` |
| A missing or flat facade beside the line | Side pictures of the sweep; the texture share of `npm run score:landscape` |
| Crushed shadows, light leaks | The same sweep again with `--hour 17.8` and the same date |
| A long frame while the train moves | `npm run verify:route-stability` |

**Output:** the table "Suspicious places" of the card: the worst 20 rows of the leg, the worst 3 of each kind (`--each 3 --limit 60`), and what the eye found. Number, km, side, lat/lon, what the rule or the eye saw. No verdict yet. The other rows stay in the JSON file: do not copy thousands of rows.

**Stop when** each row of the tables above ran once on this build, and the sweep ran in both lights. Do not fix one while you search: a fix moves the others.

## Round 5: cross-check and fix

**Input:** the list of round 4.

**Steps,** for each place:

1. **Stand at it.** `--open N` puts you there in the game, `--sheet` shows game and satellite side by side. Go from the top of the list down.
2. **Name the thing.** Find the object in the source by its lat/lon. On the legs before Boston the lat/lon of a row can be 100 m off: use the km and the side. A shape in the game is not a fact: the "wall" in Salzburg was a bus shelter.
3. **Ask a second source** that does not come from the first one. Two layers of OpenStreetMap are one source. So are our kit and the map it was made from.

   | In doubt | Second source |
   | --- | --- |
   | Is it there? How wide, what shape? | Satellite or aerial picture (`suspects.mjs --sheet`), and what the map holds at this point |
   | Above or below? How high? | Lidar or fine ground model; cab video; street photo. A picture from above does not show a level |
   | Does it hang, stand or arch? | A photo from the side. A map outline does not say that a bridge hangs on cables (#573) |
   | Where does the line run? | Operator or timetable distance; cab video; the federal rail map in the USA |
   | A number (length, span, height) | A published value or a measurement on a survey. A gap over 5 % stays open, as Tunnel 41 in #574 |

4. **Give a verdict:** right as drawn, wrong map data, our step is wrong, or not decided. "Right as drawn" is a good result: a garage over a street is real.
5. **Fix the root.** The shared step first, then the data, never the single place in code. Look at the worst five rows of the kind before you choose the fix. Then clear the old rows in `clearanceKnown.json` and `trackKnown.json`. These lists get shorter, never longer.
6. **Prove.** Compare the inspector before and after: all legs when shared code changed. Run the station list again on this station and on one other. Take the picture again after the **last** bake: a tool run can undo older work.
7. **Two or more places with one root are a pattern.** Propose one change for all of them.

**Output:** a verdict, a second source and a result in each row of the card. A place that is not decided goes in the PR under "Caveats".

**Stop when** no row of the card is without a verdict, the comparison with the baseline gives no new row, and no `thing-in-train` or `land-over-rail` is left on the leg. If a verdict says that an input was wrong, go back to round 1 for that input only. Stop after three passes too, and report what is left.

## Proof

- **Proven** is a picture or a number from a real run. An old fault needs a picture of the old build. A test with fakes or code reading is **inferred**: say so.
- Which checks a PR needs, and which are red on `main` today: [`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md), "Which checks".
- The PR text has: the counts of the inspector for each leg you touched (before, after, new, gone) with a verdict for each new row, top gap before, top gap after, passes used, places found and their verdicts, and measured, mapped and estimated values apart. Report pictures and scores in chat; commit none.
- At the end of a package, run the full scorer once ([`landscape-acceptance`](../landscape-acceptance/SKILL.md)).

## Open a station

- A finished station opens with one id in `src/world/openStations.ts`, next to an open one. A section needs two stations or more. `?stations=all` opens every station: use it to look at a closed one.
- Before you open it: rounds 1 to 5 are closed for the station **and** its leg, the inspector has no `thing-in-train` and no `land-over-rail` on the legs of both sides, the leg is solid on the Itinerary and has a row with `ok` in `npm run check:heights`, and the ride goes through both of its stops.
- The map draws a leg as real when `MEASURED_LINES` holds a line file with both stations. `node tools/world-map/build.mjs DIR` draws the lines again. Look at the result.

## What may run in parallel

| Together | One at a time |
| --- | --- |
| A and D of one area | B and C: both change `StationKitGeometry.ts`, `bakeGlb.mjs` and the pack size |
| Data and models of two areas | C and E: both change `WorldStreamer.ts` and `RailwayContinuity.ts` |
| Tests, type check and build, if the computer is free | Frame rate runs and merges. The inspector takes 60 % of the processor: give it `--jobs 3` beside other work |

- A shared code change lands first and alone. Look at two other areas before the merge. After that, an area worker changes only data, card and models.
- `boston-district.glb` is baked from shared kit code and from the rail height. After a change of either, run `node tools/station-refs/boston-entry/bake.mjs` and look at Boston South.
- Generated files (`src/generated/*`, packs) are never merged by hand: rebase and bake again.
- One worker: the PR raises the version in its last commit (`npm run version:bump`). More workers: leave the version alone; `npm run merge:pr` sets it at the merge.

## Learn

A fact about one station goes in `NOTES.md` or its card. A trap of a script goes in `TOOLS.md`, a fault that can come back in `CHECKS.md`, a rule for one part in the skill of that part. If two areas hit the same gap, make it a shared step. Add no diary to any skill, and replace text rather than add it. Tests follow the test rule in [`AGENTS.md`](../../../AGENTS.md#tests).
