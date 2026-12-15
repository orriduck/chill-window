# Landscape Plan — Per-Region Art Along the Global Loop

Status: phase 0 (foundation) built (v2.3.0–v2.3.3); phase 1 (Jiangnan pilot) next. Decisions in section 6. Source: the art row "跨洲核心城市与区域地貌精细化" in
[issue #204](https://github.com/orriduck/chill-window/issues/204).

**Goal.** A rider looks out of the window and can tell the country or region from the scenery alone:
the shape of the land, the trees and their colours, the houses, the bridges and the city skyline.
Examples from #204: Jiangnan and the North China Plain, Hokkaido snow towns, the Pacific Northwest
rainforest, and the US East Coast cities.

**Approach in one paragraph.** Add one new data layer, the *region*. Every station belongs to one
region. A region chooses the land shapes, the ground and plant colours, the tree species, the
building kit, the bridge kit, the far skyline and the weather bias. Regions blend into each other
over a wide band, so there is no visible seam. The work starts with one pilot region end to end
(recommended: **Jiangnan**), with the verification tools built *before* the art, so every later
region reuses the same checks.

---

## 1. Current state

### 1.1 How the world is chosen today

All landscape choices come from one table of **25 corridor profiles** in
[`src/world/GlobalRailNetwork.ts`](../src/world/GlobalRailNetwork.ts) (`CORRIDOR_PROFILES`). Each of the
190 station rows names one profile (`COMPACT_STATIONS[].profile`). A profile sets:

| Field | What it drives | Where it is used |
| --- | --- | --- |
| `landformAffinity` (6 weights) | Mix of `woodland`, `mountain`, `marsh`, `riverForest`, `steppe`, `coast` | `TerrainPatchField.sampleLandformWeights()` → `UnifiedWorldSurface.evaluateMacroWorldHeight()` |
| `treeSpecies`, `treeDensity` | Which of the 6 tree GLBs grow, and how many | `ForestLodSystem` |
| `climate` | Snow, wetness, autumn tint, frozen water, aurora, weather odds | `GlobalClimateClock`, terrain/foliage uniforms |
| `stationStyle` (8 values) | Station building, canopy, platforms | `StationBuilder`, `StationYardArchitect` |
| `bridgeVariant` (3 values) | `stone-viaduct`, `steel-truss`, `cable-stayed` | `WorldStreamer`, `WorldStructures` |
| `houseColorHex`, `baseTrackElevationM`, `hillAmplitudeM`, `sinuosity` | House tint, terrain height, curve count | several |

How the pieces are picked along the track:

- **Blend between stations.** Each leg holds the previous station's values for 480 m
  (`STATION_CORRIDOR_HOLD_M`), then blends to the next station's values over 3.6 km
  (`CORRIDOR_TRANSITION_M`). Seeded noise then makes patches on both sides of the track.
- **Settlements.** `sampleSettlementDensity()` sets a zone (`station-core`, `approach`, `outskirts`,
  `wilderness`) from the distance to the nearest station and its tier (`hub`, `regional`, `halt`).
  The two wilderness corridors are forced to density 0.
- **Settlement buildings.** `buildSettlementApproachCluster()` in
  [`WorldStructures.ts`](../src/world/WorldStructures.ts) places `city-block-a/b/c.glb` near hubs,
  `chalet-a/b.glb` near towns and halts, and box-built sheds for `arctic-hub`. The station style only
  swaps one facade material among 4 buckets.
- **Hub skyline.** `StationBuilder` adds a near "skyline flank" of the same city blocks beside the
  6-track yard. There is no far skyline.
- **Landmarks.** Lighthouse and boathouse on coastal legs, observatory, farmhouse (`chalet-b`).
- **Weather.** Fixed per profile (`weatherWeights`). The sun follows the real date and place, but snow
  and autumn tint do not follow the real season.

### 1.2 What is still a generic European look

| Element | Today, everywhere on the loop |
| --- | --- |
| Village and town houses | Alpine chalets (`chalet-a/b`), also in China, Japan and the USA |
| City approach and hub flank | Three contemporary mid-rise blocks (`city-block-a/b/c`), 4 facade tints |
| Trees | 6 European/boreal species: spruce, Scots pine, maple, birch, tundra pine, willow. No bamboo, camphor, poplar, Douglas fir, cedar or palm |
| Ground | Nordic forest duff, alpine granite, snow, heather/grass tufts, reeds |
| Land shapes | 6 generic landforms. No paddy terraces, loess, karst, mesas, prairie grid or volcano cones |
| Bridges | Stone viaduct, steel truss, cable-stayed, chosen per profile. China HSR rides on stone viaducts or steel trusses, not on concrete box-girder viaducts |
| Trackside | European lattice catenary gantries, Nordic level crossing with snow stakes and a Nordic car |
| Coast landmarks | Red-and-white Nordic lighthouse and timber boathouse |
| Far horizon | Ring 2 terrain only. No city towers, no named peaks |

Two structural problems sit under the art problem:

1. **Profiles do not match cultural regions.** Shanghai Hongqiao and Hangzhou East are in the
   "Qinling Foothills & Yangtze Delta" profile. Suzhou North to Beijing South is one profile, so
   Jiangnan canals and the North China Plain share everything.
2. **Every choice is a smooth number blend.** That works for colours and heights. It does not work for
   "which house kit" or "which tree species", which need a seeded discrete choice.

The 8 station styles are the one place where the look already changes by country. The plan keeps them
and extends the same idea to the land around the stations.

---

## 2. Region model

### 2.1 Region versus corridor profile

Keep the corridor profile for railway facts (operator, trunk name, sinuosity, tunnels, elevation).
Add a **region** for the look. Each station row gets an explicit `region` field. A default comes from
the profile, so the first change is pure data with no visual change.

```mermaid
flowchart LR
  S[route distance s] --> L[leg + local s]
  L --> RW[sampleRegionWeights s, lateral]
  RW --> C[Continuous blend<br/>palette, landform bias,<br/>fog, weather odds]
  RW --> D[Seeded discrete pick<br/>tree species, house kit,<br/>ground cover kind]
  L --> B[Per-structure pick<br/>bridge kit, tunnel portal,<br/>catenary style]
  C --> T[Terrain + foliage uniforms]
  D --> P[Placement: ForestLod, GroundCover,<br/>settlement clusters]
  B --> W[WorldStructures]
  RW --> K[Far skyline cards at hubs]
```

### 2.2 What a region sets

| Group | Fields (proposed `RegionSpec`) | Notes |
| --- | --- | --- |
| Land shapes | `landformBias` (adds to the 6 weights), optional new landform ids | New landforms only where the shape is the identity: `paddy` (flat flooded field grid), `loess` (terraced yellow hills), `mesa`, `prairie` |
| Ground | `groundPalette` (grass, soil, rock, field tints), `fieldPattern` (none, paddy grid, strip fields, prairie section grid) | Done in the terrain TSL shader with uniforms and a procedural mask, not new textures |
| Vegetation | `treeMix` (species + weight), `treeTint`, `groundCoverMix`, `hedgerows`/`windbreakRows` | New species added to the 2-mesh tree baker |
| Buildings | `buildingKit` per zone: `village`, `town`, `city`, `hubFlank` | Kit = list of GLB keys + roof/wall palette |
| Bridges | `bridgeKit` (`stone-viaduct`, `steel-truss`, `cable-stayed`, new `box-girder`, `canal-arch`) | One kit per leg, picked at the leg's destination region |
| Trackside | `catenaryStyle`, `fenceStyle`, `crossingKit` | China HSR has no level crossings; Japan has narrow lanes and utility poles |
| Skyline | `skylineCards` for hubs: 1–3 silhouette cards placed at 2–5 km | Cheap far-field identity (Shanghai, NYC, Seattle + Mt Rainier) |
| Weather | `weatherBias`, optional `seasonCurve` | Real season is a separate #204 PM row; see open questions |

### 2.3 How regions blend at borders

- **Region weight along s.** Each station has one region. Between two stations of different regions
  the weight moves from 0 to 1 over a long band: 25 km or 40 % of the leg, whichever is shorter,
  centred on the leg middle. The band is much wider than the current 3.6 km, because a change of
  country should feel gradual from the window.
- **Continuous values** (colours, landform bias, fog, weather odds) are a plain weighted mix.
- **Discrete choices** (which tree species, which house) use a seeded per-placement random number `u`.
  The placement takes region B when `u < weightB`. The same seed always gives the same pick, so the
  rendering-stability tests stay valid. At the border, kits mix like real towns do.
- **Hard borders** only inside the 11 subsea tunnels (decision 4). Example: Sakhalin to Hokkaido
  changes inside the Soya Strait tunnel.
- **Palette uniforms (phase 0).** `REGION_PALETTE_UNIFORMS` holds one linear-space tint per channel
  (grass, soil, rock, foliage), set each frame from the region weights at the train. The tint is the
  region palette divided by `BASE_GROUND_PALETTE`, so the current look gives exactly `1.0` and no
  visual change. A per-vertex region weight can replace the per-train value when art regions need it.
- **Stations never blend.** A station and its 4.5 km hub radius take 100 % of their own region.

### 2.4 Candidate regions

All 190 stations get a region in phase 0, so the system covers the whole loop. In phase 0 every region
still renders the current look. Only regions marked **Wave** get new art, in that order.

| # | Region id | Stations | Hubs | Ride (approx.) | Identity from the window | Wave |
| --- | --- | --- | --- | --- | --- | --- |
| R01 | `alps` | 1–4, 190 | Zürich HB, Basel SBB | 750 km | Current look: spruce, chalets, stone viaducts | baseline |
| R02 | `danube` | 5–8 | Wien, Budapest | 540 km | River plain, vineyards, baroque towns | 5 |
| R03 | `balkans` | 9–15 | İstanbul | 1,310 km | Red-tile villages, poplars, minarets near İstanbul | 5 |
| R04 | `anatolia` | 16–22 | Ankara YHT | 1,310 km | Bare high plateau, ochre soil, flat-roof towns | 5 |
| R05 | `caucasus` | 23–28 | Tbilisi, Baku | 980 km | Deep green ridges, stone churches, Baku oil coast | 5 |
| R06 | `kazakh-steppe` | 29–40 | Almaty-2 | 3,480 km | Endless steppe, grain silos, Tian Shan wall at Almaty | 4 |
| R07 | `hexi-desert` | 41–51 | Ürümqi, Xining, Lanzhou W | 2,640 km | Gobi, snow peaks, poplar windbreaks, wind farms | 4 |
| R08 | `central-china` | 52–60 | Xi'an N, Wuhan, Hefei S | 1,710 km | Loess terraces, Qinling tunnels, Yangtze crossings | 2 |
| R09 | **`jiangnan`** | **61–66** | **Hangzhou E, Shanghai Hongqiao, Nanjing S** | **820 km** | **White walls and dark tiles, canals, paddies, box-girder HSR viaducts, towers** | **1 (pilot)** |
| R10 | `north-china-plain` | 67–75 | Jinan W, Beijing S | 1,410 km | Flat farmland, poplar rows, brick villages, tower clusters | 2 |
| R11 | `manchuria` | 76–84 | Shenyang N, Changchun W, Harbin W | 1,960 km | Birch, black soil, snow plains, Russian-influenced Harbin | 4 |
| R12 | `russian-far-east` | 85–89 | Khabarovsk-1 | 1,020 km | Taiga, Soviet blocks, Sakhalin coast | 4 |
| R13 | `hokkaido` | 90–93 | Sapporo | 830 km | Deep snow, metal-roof houses, snow fences, volcanoes | 2 |
| R14 | `subarctic-wild` | 94–116 | — | 8,790 km | Tundra, volcano cones, no towns | 4 |
| R15 | `canadian-rockies` | 117–119 | — | 1,000 km | Lodgepole pine, high peaks, Fraser canyon | 3 |
| R16 | `pacific-northwest` | 120–125 | Vancouver, Seattle, Portland | 680 km | Douglas fir and cedar rainforest, moss, Mt Rainier, wood-frame towns | 3 |
| R17 | `california-sierra` | 126–134 | SFO | 870 km | Oak hills, golden grass, Sierra granite | 4 |
| R18 | `great-basin-rockies` | 135–142 | Salt Lake City, Denver | 1,620 km | Sagebrush, mesas, red rock | 4 |
| R19 | `great-plains` | 143–149 | — | 1,430 km | Prairie section grid, grain elevators | 4 |
| R20 | `great-lakes` | 150–158 | Chicago | 1,630 km | Rust-belt brick, lake shore, maples | 3 |
| R21 | `us-northeast` | 159–163 | NYC, Boston | 590 km | Brick row houses, clapboard towns, NYC and Boston skylines | 3 |
| R22 | `maritimes` | 164–172 | — | 2,210 km | Clapboard fishing villages, spruce coast | 4 |
| R23 | `north-atlantic` | 173–177 | — | 4,380 km | Treeless islands, turf roofs, Nordic lighthouses | 4 |
| R24 | `britain` | 178–184 | Edinburgh, London | 1,360 km | Stone terraces, hedgerow fields, moorland | 5 |
| R25 | `france` | 185–189 | Paris Gare de Lyon | 790 km | Haussmann blocks, poplar-lined fields, vineyards | 5 |

Ride times assume 180 km/h. Station numbers match `GLOBAL_STATIONS[].stationNumber`.

---

## 3. Asset pipeline

### 3.1 Principles

1. **Kits, not one-offs.** Each region gets a small kit of parts. Kits share meshes where the shape is
   the same and change only palette uniforms. Example: one "slab residential tower" mesh serves
   Jiangnan, North China, Manchuria and the Russian Far East with different tints.
2. **Same tools as today.** Blender 5.3 Python generators in `tools/asset-studio/blender/`
   (new `build_region_assets.py` sharing `foundry_common.py`), the 2-mesh tree baker
   (`bake-trees.mjs`), `optimize-assets.mjs` (dedup, prune, meshopt, cwebp), `withAssetVersion()` hashes.
3. **One atlas material for all region buildings.** All region building GLBs bind to one shared
   facade atlas material (walls, roofs, windows as UV islands) plus per-instance tint. Two regions on
   screen at a border then cost the same draw calls as one region.
4. **Sockets for ground contact.** Every building and bridge GLB exports `socket_ground_*` Empties
   (corners of the footprint) and bridges export `socket_pier_foot_*`. The runtime places them on the
   terrain from these sockets, and the static gate checks them (same idea as `check-interiors.mjs`).
5. **Colour in shaders, not in textures.** Ground palettes, field patterns and roof colours are TSL
   uniforms and procedural masks. New textures only where no shader trick works (bamboo leaf card,
   tile roof normal).

### 3.2 Budget today

| Budget | Limit | Used (v2.2.1) | Headroom |
| --- | --- | --- | --- |
| GLB total | 10.00 MB | 6.64 MB (59 GLBs) | 3.36 MB |
| Texture total | 4.00 MB | 2.43 MB (60 maps) | 1.57 MB |
| Initial JS gzip | 550 KB | ~544 KB (last figure in `ROADMAP.md`) | ~6 KB |
| Draw calls | 220 | avg ~165–195, max ~217 (`ROADMAP.md` phases 4–10) | ~3–50 |
| Frame time | 22.2 ms (45 fps cap) | ~2.6–2.9 ms uncapped on the dev Mac (v2.3.0) | ~19 ms |

Textures, initial JS and draw calls are the tight ones. Region specs are small data and can ship in
the initial chunk, but region-only code (skyline cards, new landform shaders' setup, review tooling)
must stay out of it or load with a dynamic `import()`.

### 3.3 Per-region asset list and budget share

Planned split of the headroom, with **+0 steady draw calls** per region (kits replace the generic
kit; they do not add to it):

| Pool | GLB | Texture |
| --- | --- | --- |
| Shared kits (slab tower, box-girder viaduct, HSR mast, building atlas, skyline card atlas) | 1.00 MB | 0.50 MB |
| Each of 24 art regions | 90 KB | 40 KB |
| Total if every region gets art | 3.16 MB of 3.36 MB | 1.46 MB of 1.57 MB |

This fits, but with almost nothing left for later work. Decision 2 keeps these per-region shares and
loads them lazily, so the shares are what each region may add on top of the boot set.

**Layout and loading (built in phase 0).**

```
public/models/regions/<region-id>/<kit>-<name>.glb      kit = building, bridge, tree, skyline, prop, mast
public/models/regions/shared/...                        shared kit, loaded with any art region
public/textures/regions/<region-id>/*.webp
public/textures/regions/shared/*.webp
```

- `RegionAssetStreamer` reads the file list from the asset hash manifest, so a new file needs no code
  change. It loads a region's files when one of its stations is within 40 km ahead or 15 km behind the
  train, and releases them after that. Shared files are reference-counted.
- `check:regions` (inside `check:budgets`) fails on: an unknown folder; a region over 90 KB GLB or 40 KB
  textures, or the shared kit over 1 MB / 0.5 MB, without a waiver in
  `scripts/ci/region-budget-waivers.json` (each waiver needs a reason); any source file that names a
  region URL (so nothing loads at boot); and the GLB rules of section 4.1 check 2.
- The global `<= 10 MB` GLB and `<= 4 MB` texture totals still count region files.

| Region | New GLBs (examples) | New textures | Shared from other kits |
| --- | --- | --- | --- |
| Jiangnan (pilot) | 2 white-wall dark-tile houses, 1 three-storey shop house, 1 slab tower, 1 HSR box-girder span + T-pier, 1 canal stone arch bridge, HSR catenary mast, 2 trees (camphor, bamboo clump), 1 skyline card set (Shanghai, Hangzhou) | bamboo leaf card, dark tile roof normal | willow (existing), slab tower (reused by R10–R12) |
| North China Plain | brick courtyard house, poplar tree, tower cluster | poplar leaf card | slab tower, box-girder viaduct, HSR mast |
| Hokkaido | 2 metal-roof houses, snow fence, utility pole line, Japanese mast, volcano skyline card | none (palette only) | spruce, birch, snow (existing) |
| Pacific Northwest | Douglas fir, western red cedar, sword fern clump, 2 wood-frame houses, Rainier skyline card | moss bark, fern card | steel truss (existing) |
| US Northeast | brick row house strip, clapboard house, steel-truss variant, NYC + Boston skyline cards | brick facade island in atlas | maple (existing) |

### 3.4 Draw-call rules

- A region kit must not raise the steady draw-call count. New houses go into the existing settlement
  merge (`mergeStaticMeshesByMaterial`) with the shared atlas material.
- New tree species join the existing instanced tiers. Each species adds instanced meshes per LOD tier,
  so a region may have at most **3 active species** and a border at most **5**.
- Skyline cards: one instanced draw call for all cards on screen.
- Target: max draw calls at the busiest hub of each region ≤ 210 (10 below the limit as safety).

---

## 4. Verification

This is the core of the plan. Build it in phase 0, before any region art, and run it on the current
look first to get a "before" baseline.

### 4.1 Layers of checks

```mermaid
flowchart TB
  A[1. Region contract tests<br/>Vitest, CI] --> B[2. Static asset gates<br/>check:budgets + check:regions, CI]
  B --> C[3. Headless world audits<br/>Vitest, CI]
  C --> D[4. Per-region WebGPU shot pack<br/>verify:regions, local]
  D --> E[5. Blind 'which region is this' review<br/>Chen, per art PR]
  D --> F[6. Border soak + hub perf<br/>soak:borders, local before release]
```

| # | Check | Runs where | Fails the build when |
| --- | --- | --- | --- |
| 1 | Region contract tests | CI + `verify:release` | A station has no region; a region spec misses a field or names an unknown GLB/species; region weights do not sum to 1; weights jump (not continuous) at a border; the same seed gives a different discrete pick |
| 1b | Palette distinctness | CI | Two neighbouring art regions have ground/foliage palettes closer than ΔE 12 (CIELAB), or an art region is closer than ΔE 12 to the `alps` baseline. A cheap, automatic proxy for "looks different" |
| 2 | Static asset gates | CI | Per-region GLB > 90 KB or texture > 40 KB, or shared kit pool over its share, without an explicit waiver; total budgets; missing `socket_ground_*` / `socket_pier_foot_*`; footprint corners not level within 5 cm; triangle count per kit item over its tier cap; missing LOD1 on buildings > 2k triangles |
| 3 | Headless world audits | CI | See 4.2 |
| 4 | WebGPU shot pack | local, part of `verify:release` without `--ci` | Any shot: draw calls > 220, avg rendered frame > 24 ms or p95 > 34 ms (45 fps cap), any frame > 50 ms, console/page error, floating tree, image diff above threshold without an approved baseline update |
| 5 | Blind review | per art PR | Pilot target: Chen names the right region for ≥ 80 % of shots, and never mistakes an art region for `alps` |
| 6 | Border soak + hub perf | local, before a release that touches a region | Heap or GPU resource count grows over the run; p95 rendered frame > 34 ms; any frame > 50 ms; any audit failure |

### 4.2 Headless world audits (CI, no GPU)

These extend the existing Vitest suites (`renderStability.test.ts`,
`unifiedTerrainAndConsist.test.ts`) and run in Node with the fixed test seed.

For each art region, sample a fixed transect: the hub approach (±5 km around each hub), two mid-leg
windows of 4 km, every bridge and tunnel in the region, and the two region borders (±12 km).

| Audit | Rule |
| --- | --- |
| Floating trees | `floatingTreeCount === 0 && outOfTerrainBoundsTrees === 0` (existing invariant, now per region) |
| Building ground contact | Every `socket_ground_*` sits between 0.5 m below and 0.05 m above the rendered terrain height (`sampleRenderedTerrainHeight`) |
| Corridor clearance | No tree, house or skyline card inside the corridor exclusion; no building within 6 m of a track centre |
| Tunnels | Along each bore, rendered terrain is ≥ 2 m above the tunnel crown; portal faces meet the terrain within 0.5 m |
| Bridges and piers | Terrain stays ≥ 1.5 m below the deck along the span; each `socket_pier_foot_*` meets ground or water within 0.3 m; no terrain vertex inside a pier box |
| Water | Paddy and canal water stays below the ballast; no tree trunk base in water deeper than 0.2 m (willow excepted) |
| LOD stability | The existing "no jump, no pop" tests, parametrised to run once per art region |
| Same seed, same world | Re-stream 2 km away and back in each region; identical placements and kit picks |
| Disposal | After leaving a region, geometry and texture deltas return to 0 (`geoΔ = 0`, `texΔ = 0`) |

CI time: the transect list keeps this under about 60 s. A full-loop transect (every 2 km over
44,771 km) runs as `npm run audit:loop` locally and in a weekly scheduled CI job, not on every PR.

### 4.3 Per-region shot pack (local, WebGPU)

New script `scripts/verify-regions.mjs`, built on `scripts/lib/browser.mjs` like
`verify-player-baseline.mjs`. It uses the existing test handle on `window.__CHILL_WINDOW_ENGINE__`:
`setTerrainSeedForTest`, `setClimateForTest`, `setRouteDistanceForTest`, `jumpToStationDwell`,
`setCameraMode`, `setSeatIndex`, `setWindowLookForTest`, `captureFrame`.

Every shot is fixed: seed, route distance, local time, weather, camera mode, seat and yaw.
`src/world/regions/RegionShots.ts` builds the 12 shots for any region from the network data (only
points fully inside the region for the in-region shots); a region spec can pin a shot with
`verificationShots`. The capture pins the train at the shot's route distance for 30 frames before
`captureFrame`, so the frame does not depend on timing.

| Shot | Camera | Purpose |
| --- | --- | --- |
| `window-left`, `window-right` | Lounge car seat 0, and seat 1 turned to the right window, cruise, mid-leg, 14:30 | The main "which region" view |
| `window-dusk` | Seat 0 on another leg, 18:36 | Lighting and window glow in the new palette |
| `exterior-bridge` | Exterior chase on the region's signature bridge | Bridge kit, piers, water |
| `hub-approach` | Window, 1.5 km before the busiest hub | Buildings, skyline cards, frame time |
| `hub-platform` | Platform view at the busiest hub | Station style + surrounding kit |
| `border-in`, `border-out` | Window, 75 % into the inbound band and 25 % into the outbound band | Blend quality |
| `platform-wet` | Busiest hub platform, rain, wetness 0.95 | Dry edge under the canopy, damp edge, standing water |
| `bridge-low-sun` | Same bridge chase at 17:48 | Lake and far-water reflections, train dark side |
| `window-glass` | Seat 0 turned 30° back and 20° down across the glass and table, 14:30 | Glass reflections, contact shadows of the mug and journal on the table |
| `cabin-night` | Seat 0 at 22:30 | Night glass reflection, dark-side detail under the cabin lights |

The last four are the material shots. They follow Chen's ground-scene realism review rule for water,
trains and interiors (wet surfaces, glass, contact shadows, dark-side detail), so every later art PR
compares the same frames against the same baselines.

Each shot saves a PNG and a JSON (draw calls, triangles, avg/p95 frame ms, ground-contact audit,
GPU resource counts, region weights) under `.verify/regions/<region>/`.

**Reference images.** Each region keeps `docs/landscape/<region>.md` with:
links to real-world reference photos (Wikimedia Commons or similar; links only, no copied photos),
3–5 written "must read as" points (for Jiangnan: white walls with dark tile roofs, water next to
houses, flat paddies, HSR on long viaducts, towers on the horizon near hubs), and the approved shots.
Approved shots are stored in `tests/baselines/regions/<region>/` as compressed WebP to stay small.

**Image diff.** The script compares each new shot to its approved baseline in the browser (canvas,
no new npm dependency), on a down-scaled 320 px image to ignore foliage noise. Above the threshold
the run fails until the baseline is updated on purpose with `--update-baseline`, and the PR shows
the old and new shots side by side. Thresholds: mean absolute difference > 6 or > 10 % of pixels
changed by more than 16 (two runs of the same build differ by a mean of 2–4 and up to 5 % of pixels). A missing baseline for an audited region also fails (and
`regionShots.test.ts` checks in CI that every baseline file exists).

### 4.4 Blind "which region is this" review

`npm run review:regions` captures the shot pack with `--review` (audited regions plus `alps` and the
neighbours of each), then builds `.verify/review/pack/`: the window, bridge and hub-approach shots
(not the platform shot, whose sign names the station, and not the border shots), shuffled under
neutral names, with a multiple-choice list. The answer key stays in `.verify/review/key/`.
`-- --serve` opens `review.html` on a local server; Chen submits and the page writes
`review-result.json`, which is scored at once. The PR for a region attaches the score and the
confusion pairs.

Pass for the pilot: ≥ 80 % correct on its shots, and 0 confusions with `alps`. Later regions also
need ≥ 80 % against both neighbours.

**AI pre-check first (decision 3).** The same pack carries `ai-precheck.md` (prompt, allowed answers)
and `answers-template.json`. A vision-capable agent answers from the images only and writes
`ai-answers.json`; `npm run review:regions -- --score <file>` scores it with the same scorer
(`scripts/lib/reviewScore.mjs`). Chen's blind review runs only after the AI pre-check passes, and it
is the only review that approves a region. No API SDK or key is needed in the repo.

### 4.5 Border soak and busiest-hub performance

`npm run soak:borders -- --region jiangnan` (local, WebGPU):

1. Jump to 1 km before each border band of the region and run at cruise through the whole band
   (about 8 min of real time per 25 km band; `--cross-seconds` runs a shorter centred window).
2. Every second (45 rendered frames), record the route distance, GPU geometry/texture counts and the
   engine profiler's frame times; every 15 s, force a GC and record the JS heap; log every browser
   stall over 50 ms with its route distance; run `auditGroundContact()` at the end of each segment.
   Samples use only light calls (`getPerfProfile`, `getMotionDiagnostics`): `getVisualDiagnostics`
   runs a full ground-contact audit and itself causes 50 ms stalls when called every second.
3. Fail on: steady growth in post-GC heap or GPU counts (linear fit after a 10 s warm-up), p95
   rendered frame > 34 ms, any stall > 50 ms, any audit failure.
4. Then hold 3 minutes at the region's busiest hub (the HUD hold button), half in `platform` and half
   in `window` view, with tighter growth limits. For the pilot this is Shanghai Hongqiao.

### 4.6 How it plugs into the release guard

| Command | Adds | CI |
| --- | --- | --- |
| `npm test` | Region contract, palette distinctness, headless world audits | yes (already in CI) |
| `npm run check:budgets` | Per-region asset rows | yes (already in CI) |
| `npm run check:regions` (new, wired into `check:budgets` like `check-interiors.mjs`) | Socket and footprint gates for region GLBs | yes |
| `npm run docs:check` | Region count and region-to-station table in README/AGENTS markers | yes |
| `npm run verify:regions` (new) | Shot pack + image diff for all art regions | no (WebGPU); added to the non-`--ci` part of `verify:release` |
| `npm run soak:borders` (new) | Border soak + hub perf | no; run before a release that changes a region |
| `npm run audit:loop` (new) | Full-loop headless transect | weekly scheduled CI job |
| `npm run review:regions` (new) | Blind review page | no; Chen, per art PR |

---

## 5. Phased order

### 5.1 Pilot region: Jiangnan (stations 61–66)

Recommended because:

- **Biggest proof.** It is the furthest from the current European look (white walls, dark tiles,
  canals, paddies, concrete HSR viaducts). If the blind review can tell Jiangnan from the Alps, the
  system works.
- **Stress test included.** It has three hubs in 460 km (Hangzhou East, Shanghai Hongqiao,
  Nanjing South). The hub perf check meets the hardest case first.
- **Simple land, rich kit.** The land is flat (delta plain), so terrain risk is low and the work
  focuses on the kit: houses, bridge, trees, ground pattern, skyline.
- **High reuse.** The slab tower, box-girder viaduct and HSR mast carry over to North China,
  Central China and Manchuria (27 more stations).
- **Named first in #204.** It answers the issue directly.

Alternative if Chen wants a smaller first step: **Hokkaido (stations 90–93)**. It reuses snow,
spruce and birch, so it is cheaper, but it is also closer to the current Nordic look and proves less.

### 5.2 Phases

| Phase | Scope | Main outputs | Size |
| --- | --- | --- | --- |
| 0. Foundation | Region data + blending, all 25 regions mapped with the current look; verification tools; "before" baselines | `src/world/regions/` (`RegionSpec`, `REGION_REGISTRY`, `sampleRegionWeights`), station `region` field, TSL palette uniforms, contract + audit tests, `verify-regions.mjs`, `review:regions`, `soak:borders`, `check-regions.mjs` | M, 2–3 PRs, no visual change |
| 1. Pilot: Jiangnan | Full kit end to end, through every check in section 4 | ~8 GLBs, 2 textures, `paddy` landform, field-pattern shader, skyline cards, box-girder bridge | L, 3–4 PRs |
| 2. China and Japan | North China Plain, Central China, Hokkaido | Reuses pilot kit; poplar, brick courtyard house, loess landform, Japanese house kit | M per region |
| 3. North America showcase | Pacific Northwest, US Northeast, Great Lakes, Canadian Rockies | Rainforest trees and moss, brick and clapboard kits, NYC/Boston/Seattle cards | L |
| 4. Long wild and steppe legs | Kazakh steppe, Hexi desert, Manchuria, Russian Far East, subarctic, California, Great Basin, Plains, Maritimes, North Atlantic | Mostly palette + landform + 1–2 species each; few buildings | L overall, S–M each |
| 5. Europe split | Danube, Balkans, Anatolia, Caucasus, Britain, France; Alps stays the baseline | Red-tile, stone terrace, Haussmann kits, hedgerow fields | L |

Order rule after phase 2: pick the next region by (stations × distinctness gain) ÷ asset cost, and
always run the blind review against its neighbours before moving on.

### 5.3 Planned files (phase 0 and 1)

```
docs/
  LANDSCAPE_PLAN.md                 this plan
  landscape/jiangnan.md             reference links, "must read as" points, approved shots
src/world/regions/
  RegionSpec.ts                     types
  RegionRegistry.ts                 25 region specs, station -> region map
  RegionSampler.ts                  sampleRegionWeights(), seeded discrete pick
  RegionShots.ts                    fixed 8-shot plan per region
  RegionTransects.ts, RegionWorldAudit.ts   headless audit transects and checks
  RegionAssetStreamer.ts            per-region lazy asset loading
src/__tests__/
  regionContract.test.ts
  regionWorldAudit.test.ts
  regionAssetGate.test.ts, regionShots.test.ts
scripts/
  verify-regions.mjs
  review-regions.mjs
  soak-borders.mjs
  audit-loop.mjs
  lib/reviewScore.mjs, lib/imageDiff.mjs, lib/ssr.mjs
  ci/check-regions.mjs
tools/asset-studio/blender/
  build_region_assets.py
tests/baselines/regions/<region>/*.webp
```

---

## 6. Decisions (Chen, 2026-12-14)

These replace the open questions of the first draft.

1. **Pilot region: Jiangnan** (stations 61–66).
2. **Size budget: per-region lazy loading.** Each region loads its own assets when the train gets near
   and releases them after it leaves. The initial boot (`<= 550 KB` JS gzip, the boot GLB set) and the
   global totals (`<= 10 MB` GLB, `<= 4 MB` textures) stay within today's budgets. Each region also has
   its own budget (section 3.3), and `check:regions` fails the build when a region goes over it.
3. **Review: an AI image pre-check first, then Chen as the only blind reviewer.** The pre-check is a
   cheap early signal on the same shuffled page; it never replaces Chen's answers.
4. **Borders: a gradual 25 km blend** (or 40 % of the leg, whichever is shorter), **sharp at subsea
   tunnels.** A subsea border switches at the middle of the bore. Wilderness corridors blend like any
   other leg.
5. **Skylines: a mixture of real landmark shapes and generic region-flavoured ones.** Real shapes come
   from OpenStreetMap data (building footprints and heights, ODbL, with attribution) and from
   street-level or map imagery used as reference only. Photos from Google Street View or similar must
   not be copied into textures. Openly licensed sources (for example Mapillary CC-BY-SA or Wikimedia
   Commons) may be used only within their licence. Every source is listed in `REFERENCES.md` and in
   `docs/landscape/<region>.md`.
6. **Real seasons wait until after the pilot.** Regions keep the fixed per-profile climate until then.
