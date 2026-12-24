---
name: station-craft
description: Author, upgrade, and verify sculpted Chill Window station buildings, train sheds, platforms, canopies, wayfinding signage, clocks, circulation kiosks, and forecourts — covering Tier 1 bespoke Blender 5.3 landmark hubs and Tier 2 parametric station_tier2.py regional stops. Load before editing tools/asset-studio/blender/station*.py, docs/landscape/stations/arch/*.arch.json, StationBuilder.ts hero binding, or check-station-heroes.mjs.
---

# Station Craft (Headhouses, Platforms, Sheds & Wayfinding)

> The order of work, the proof and the checks are in [`area-design`](../area-design/SKILL.md). This skill only says how this part is built.

This skill governs the **station architecture and platform foreground** from the train window and station eye level: Tier 1 sculpted landmark hubs, Tier 2 parametric regional stations, `PLATFORM_TOP_Y = 0.96 m` alignment, country-authentic signage/clocks, `socket_*` pooling, static CI gates, and post-replacement legacy-asset hygiene.

> **Scope boundary:** Do not use this skill to change 0–10 km urban streets/buildings/DEM (use [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md)), alter `realTrack` curves or yard turnouts (use [`railway-craft`](../railway-craft/SKILL.md)), or modify rolling-stock interiors (use [`rolling-stock-craft`](../rolling-stock-craft/SKILL.md)).

---

## 1. Three-Tier Architecture & File Map

| Tier | Scope | Authoring Pipeline | Delivery & Budget |
| --- | --- | --- | --- |
| **Tier 1 — Sculpted Landmark Hubs** | Major architectural hubs (`zurich-hb`, `wien-hbf`, `budapest-keleti`, `istanbul-marmaray`, `ankara-yht`, `tbilisi-central`, `baku-central`, `basel-sbb`, `york`) | Dedicated Blender 5.3 script `tools/asset-studio/blender/stations/<id_snake>.py` + `station_common.py` driven by `docs/landscape/stations/arch/<id>.arch.json`. | Streamed `files.hero` (`hero-station.glb`) in Pack v2. **`<= 400 KB` raw, `<= 160 KB` gzip, `<= 12` draw calls, `0` embedded images.** |
| **Tier 2 — Parametric Regional Stations** | Regional through/terminus/deck stops (`linz-hbf`, `innsbruck-hbf`, `salzburg-hbf`, `sargans`, `gyor`, `szeged`, `belgrade-centar`, `nis`, `sofia-central`, `plovdiv`, `edirne`, `izmit`, `eskisehir`, `yozgat`, `sivas`, `erzincan`, `erzurum`, `kars`, `akhalkalaki`, …) | Reusable `tools/asset-studio/blender/station_tier2.py` (`build_tier2_station_from_arch`) + `arch/<id>.arch.json` + ~20-line driver `stations/<id_snake>.py` (optional `extra_builder` hook). | Streamed `files.hero` in Pack v2 (~`25–80 KB` gzip, `<= 11` draw calls, auto-discovered via `hasHeroStation(id)` in `stationKits.ts`). |
| **Tier 3 — Halts & Shelters** | Rural/alpine halts without bespoke architecture | Shared Wave 2 GLBs + `StationBuilder.ts` regional platform surface & enamel signage. | `0 KB` extra pack size. |

### Order for one building

1. Write `arch/<id>.arch.json`: hall size, bays and heights, roof type, platforms, exclude boxes, and the photo of a real platform sign. OSM level counts of halls are often wrong: check them against photos. European city platforms are asphalt, concrete or granite, not timber.
2. Put the footprint and the aerial photo in the station frame before you model. The front of Zürich once faced the wrong street.
3. Tier 2: add a driver of about 20 lines that calls `build_tier2_station_from_arch(arch_path, out_path)`. Tier 1: write a script of its own.
4. Build, check and look: section 4.

### Key Files

- Architecture specs: `docs/landscape/stations/arch/<id>.arch.json`
- Blender 5.3 foundry: `tools/asset-studio/blender/station_common.py`, `station_tier2.py`, `stations/<id_snake>.py`
- Hero builder & packager: `tools/asset-studio/build-station-hero.mjs`, `tools/station-packs/bake.mjs` (`files.hero`)
- Runtime binding & signage: `src/stations/StationBuilder.ts` (`bindHeroStationGlb`, country boards), `src/world/stations/StationSurroundings.ts` (`HERO_DETAIL_CULL_M = 450`), `src/world/stations/stationKits.ts` (`hasHeroStation`)
- Static CI gate & visual probe: `scripts/ci/check-station-heroes.mjs`, `scripts/probe-station-hero.mjs`

---

## 2. Geometry, Material & Socket Contracts

1. **Canonical Track-Local Frame:** `+X = flatLeft`, `+Y = up`, `+Z = forward` (direction of travel), origin at `stopS` on Track 1 railhead (`y = 0`).
2. **Exact Platform & Kinematic Clearances (`check-station-heroes.mjs`):**
   - `PLATFORM_TOP_Y = 0.96 m` flush with carriage doors.
   - Track 1 swept envelope: `x ∈ [-1.62, +1.62]`, `y ∈ [0.05, 5.80]`, `z ∈ [-300, terminusEndZ - 0.5]`.
   - Track 2 swept envelope: `x ∈ [track2X - 1.62, track2X + 1.62]` where `track2X = -8.76` when `platformSideInGame === -1` (even stations), else `-4.20`.
   - Platform furniture (`/bench|shelter|kiosk|totem|furniture/i`) min-Y must sit within **`[-20 mm, +5 mm]`** of `0.96 m`.
   - Headhouse/plinth masonry (`/headhouse|plinth|stone/i`) must plunge **`<= -1.0 m`** below railhead (`-3.6 m` on sloping roadside verges like `ankara-yht`).
3. **Quantization & Vertex Colors (Blender 5.3):**
   - Always optimize with **`quantizePosition: 16`** (`build-station-hero.mjs`): 14-bit quantization on a 216 m platform quantizes Y to 13.2 mm steps and fails the `+5 mm` contact gate.
   - Wire `ShaderNodeVertexColor` into Principled BSDF Base Color so Blender 5.3's `export_vertex_color='MATERIAL'` writes `COLOR_0`, and supply **sRGB `[0..1]` RGBA directly** (never pre-linearized) to avoid double-gamma darkening.
   - Blender can write the painted colours to `COLOR_1` and an all-white `COLOR_0`. The hero build keeps the painted set; check the colours after each rebuild.
   - `positionLocal` is not metres in a hero GLB. Use `metricLocal` / `metricWallUv` from `src/stations/metricUv.ts`, and check a material at 2 m from the wall.
   - Key `bmesh` merge maps directly by `BMVert` (`vmap[v]`) because fresh vertices have `v.index == -1`.
4. **Openings and roofs:** put glass and doors in front of the backing wall, or the opening reads as solid stone. Put the sky side of a hall roof in `roof_slate` and its room side in `glass_ribbed` or `steel_painted`. Keep `kiosk` out of mesh names that are not furniture: the gate checks their floor contact.
5. **Shared PBR Only (`0` Embedded Textures):** Use canonical material names bound by `StationBuilder.ts` (`heroSandstoneMat`, `concrete_arch`, `brushed_steel`, `platform_asphalt`, `glass_clear`, etc.). Never embed PNG/WebP images in `.hero.glb` or add new texture files to `public/textures/`. Account for warm material tint multipliers (e.g. `heroSandstoneMat` `#f2e6cf` -> use bright ivory `#fffaf0` vertex colors, or neutral `concrete_arch` for pale limestone).
6. **Required `socket_*` Empties & Pools:**
   - `socket_sign_0+`, `socket_clock_0+`, `socket_canopy_light_0..1` (**strict `<= 2` cap** matching the permanent 2-`PointLight` station pool — zero runtime light add/remove!), `socket_traveler_0..3` (4-traveler pool).
   - Multi-box OSM exclusion: emit grouped `socket_exclude_<group>_0..3` (driven by `arch.excludeBoxes[]`) rather than one giant rectangle that wipes adjacent OSM landmarks or coastal water.

---

## 3. Country-Authentic Signage & Platform Ergonomics

Every country/operator MUST be verified against a real Wikimedia Commons / Panoramax platform-sign photograph pinned in `arch/<id>.arch.json` -> `signageAndFurniture.signPhotoRef`. Never copy another country's border/color/typography.

| Country | Operator | Board Rule in `StationBuilder.ts` |
| --- | --- | --- |
| Switzerland | **SBB CFF FFS** | Pure borderless cobalt `#193670`, zero red bar, bold left-aligned white Helvetica. |
| Austria | **ÖBB** | Deep ultramarine `#0d3b75` with crisp thin inset white perimeter frame, centered white sans-serif. |
| Hungary | **MÁV-START** | Signal blue RAL 5005 `#0a3678`, white inner border, traffic-yellow `#f2c41a` lower stripe (hoisted above `stationStyle`). |
| Serbia | **Srbija Voz** | Official IŽS / Srbija Voz bilingual Cyrillic + Latin board (e.g. `BEOGRAD CENTAR · PROKOP`, `НИШ`). |
| Bulgaria | **BDŽ / NKJI** | Bilingual Cyrillic + Latin BDŽ platform board (`SOFIA CENTRAL · BDŽ`, `PLOVDIV · BDŽ`). |
| Türkiye | **TCDD / Marmaray** | Off-white enamel field, TCDD crimson top band, Marmaray azure bottom band (Istanbul) or `TCDD · TÜRKİYE`, Turkish locale uppercase. |
| Georgia | **Georgian Railway (GR)** | Crimson top accent band, white inset border, Georgian + Latin typography (`თბილისი ცენტრალი / საქართველოს რკინიგზა`). |
| Azerbaijan / Kazakhstan | **ADY / KTZ** | Built. The photo is in `signPhotoRef` of each station. |
| United Kingdom | **National Rail / LNER** | Built for `york`. |

### Reusable `station_tier2.py` Modes & Placement Rules

- **Canopies:** `'oebb-wave-arch'`, `'butterfly'` (clamp hanging rods to valley spine `eave + 0.25 * rise`), `'cantilever-glass'`, plus `'historic-pavilion'`, `'deck-concourse'` (`soffitY >= 7.40 m`, platform-aligned piers, split `canopyRuns`), and `terminus` buffer stops + `crossConcourse`.
- **Negative-X headhouses:** Set `entranceSide: "neg"` / `side: "neg"` so entrance portal, terrace steps, and forecourt face `-X` city plaza (`nis`, `sofia-central`); use `extra_builder` hook for `-X` `historic-pavilion` forecourts (`erzurum`) or bespoke wings (`akhalkalaki`).
- **Curved platforms:** stations in `CURVED_PLATFORM_STATION_CONFIGS` bend along the line (`basel-sbb`, `york`, `belgrade-centar`); the hall stays rigid. Use it when the platform misses the track by more than some centimetres.
- **Even-station Track 2 S-curve (`platformSide = -1`):** Track 2 S-curves from `-8.76 m` back to `-4.20 m` for `z > +55 m` (`evaluateTrack2LateralOffset`); terminate player islands in `[-7.08, -1.68]` by `along <= +48..+50 m` and check `kit.rails` lateral X across `[-180, +160]` before choosing platform widths (`erzincan` needs `leftMax >= 4.70 m` so Mondaine clock clears Track 1's `±1.62 m`).
- **Reversed-consist window framing:** On odd-reversal stops (`revCount % 2 === 1`, e.g. `tbilisi-central`), the 1st class window seat docks near `along ≈ -75 m` instead of `-94 m`. Extend canopy coverage and place `windowSignAlongZs` / `socket_traveler_*` in `[-282, -246]` m so the window seat frames authentic signage.
- **Disjoint mid-bay signage & clocks:** Keep `windowSignAlongZs` and `crossSignAlongZs` on strictly disjoint canopy mid-bays (`canopyAlongMin + 6 + (k + 0.5) * pitch`) so orthogonal signs never intersect and canopy posts never bisect signage. On `add_mondaine_clock(..., facing='z')`, pass `rod_top_y=y` (never `None`) to emit both `+Z` and `-Z` dials. On tapered roofs (`wien-hbf`), clamp suspension rods to local `y_soffit(x, z)`.

---

## 4. Exact Commands & Mandatory Post-Replacement Legacy-Asset Audit

```sh
# Build, validate, bake Pack v2, and capture 8-shot muted visual acceptance sheet
node tools/asset-studio/build-station-hero.mjs --only <id>
npm run check:station-heroes
npm run packs:bake
npm run check:packs
npx vitest run src/__tests__/stationPackLoader.test.ts src/__tests__/stationRings.test.ts

# Muted 8-shot day/dusk/night contact sheet (GPU-locked)
npm run build
node scripts/probe-station-hero.mjs --station <id>
```

### Mandatory Post-Replacement Legacy-Asset Audit (Run on Every Hero PR!)

Whenever a station upgrades from procedural/OSM box to `hero-station.glb`, verify all 5 items before opening the PR:
1. **`files.hero` auto-discovery:** Confirm `public/packs/index.json` lists `files.hero` for `<id>` and `hasHeroStation('<id>')` returns `true` (zero manual edits to `HERO_STATION_IDS` unless boot-fallback is required).
2. **Zero duplicate OSM house/canopy geometry:** Confirm `bakeGlb.mjs` omits `kit.station` and overlapping `kit.canopies`, and `buildRingA` skips `kind=10` `kit.a` rows matching `kit.station.pts`.
3. **Tight `excludeBoxes[]` hygiene:** Confirm adjacent non-station OSM landmarks (e.g. Linz Terminal Tower, Sivas `kit.a[3]`) and coastal water (`izmit` Gulf) remain intact outside `excludeBoxes[]`.
4. **Procedural suppression in `StationBuilder.ts`:** Confirm redundant procedural station house, shed, timber platform deck, canopies, and buffers are skipped when `hasHeroStation(id)` is true, while parked trains (`ParkedTrainBuilder.ts`) and yard ladders remain intact.
5. **No stale test assumptions or orphaned files:** Confirm `stationPackLoader.test.ts` negative non-hero assertions target a genuinely unheroed station, and no unused temporary `.blend`/`.glb` files were committed.

---

## 5. Cross-Composition & Handoff Matrix

| Neighbour Skill | Interface Contract | Who Owns What |
| --- | --- | --- |
| [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md) | `socket_exclude_*`, `kit.rails` lateral positions, `public/packs/index.json` (`<= 1.50 MiB` gz total pack) | `station-craft` authors `hero-station.glb` + `arch/<id>.arch.json`; `station-surroundings-10km` honors `excludeBoxes[]` and keeps total pack size under budget. |
| [`railway-craft`](../railway-craft/SKILL.md) | `Track 1/2` kinematic envelopes, `terminusEndZM`, `platformSideInGame`, `evaluateTrack2LateralOffset` | `railway-craft` sets `reversal` mode, `STOP_ALONG_M`, and track clearances; `station-craft` fits platforms, buffers, and canopies strictly outside those envelopes. |
| [`rolling-stock-craft`](../rolling-stock-craft/SKILL.md) | `PLATFORM_TOP_Y = 0.96 m`, `CARRIAGE_FLOOR_Y = 1.08 m`, window height (`y ≈ 2.24 m`) | Carriage door step meets `0.96 m` platform top flush; window-facing signs align to the eye line of a seat without V-pier or column cropping. |
| [`landscape-acceptance`](../landscape-acceptance/SKILL.md) | `probe-station-hero.mjs` 8-shot contact sheet (local, never committed) | Acceptance review inspects window-platform, platform-eye, facade-3q, shed-aerial, approach-throat, and dusk/night lighting pools. |

---

## 6. Open Gaps

- **York:** the real track inside `[-290, +55] m` is still forced straight (`PLATFORM_SPAN_M`), although the hall can bend.
- **Before a roof goes over a street:** the street and the rail must have separate levels. At Penn the roof stops at Ninth for this reason ([Penn west](../../../docs/landscape/stations/studies/penn-west.md), [approaches](../../../docs/landscape/stations/studies/platform-approaches.md)).
- **A baked hall without a hero GLB** can replace a roadside house: remove the house and its avenue together, but keep the yard exclusion ([Jinghu](../../../docs/landscape/stations/studies/jinghu.md)).
- Pins and limits of single stations: [`NOTES.md`](../../../docs/landscape/stations/NOTES.md).
