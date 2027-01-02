---
name: station-craft
description: Author, upgrade, and verify sculpted Chill Window station buildings, train sheds, platforms, canopies, wayfinding signage, clocks, circulation kiosks, and forecourts — covering Tier 1 bespoke Blender 5.3 landmark hubs and Tier 2 parametric station_tier2.py regional stops. Load before editing tools/asset-studio/blender/station*.py, docs/landscape/stations/arch/*.arch.json, StationBuilder.ts hero binding, or check-station-heroes.mjs.
---

# Station Craft (Headhouses, Platforms, Sheds & Wayfinding)

> Order of work, proof, checks and who owns which part: [`area-design`](../area-design/SKILL.md). This skill only says how this part is built.

This skill governs the **station architecture and platform foreground** from the train window and station eye level: Tier 1 sculpted landmark hubs, Tier 2 parametric regional stations, `PLATFORM_TOP_Y = 0.96 m` alignment, country-authentic signage/clocks, `socket_*` pooling, static CI gates, and post-replacement legacy-asset hygiene.

---

## 1. Three-Tier Architecture & File Map

| Tier | Scope | Authoring Pipeline | Delivery & Budget |
| --- | --- | --- | --- |
| **Tier 1 — Sculpted Landmark Hubs** | Major architectural hubs, for example `zurich-hb`, `wien-hbf`, `boston-south`: the script builds a hall of its own | Dedicated Blender 5.3 script `tools/asset-studio/blender/stations/<id_snake>.py` + `station_common.py` driven by `docs/landscape/stations/arch/<id>.arch.json`. | Streamed `files.hero` (`hero-station.glb`) in Pack v2. **`<= 400 KB` raw, `<= 160 KB` gzip, `<= 12` draw calls, `0` embedded images.** |
| **Tier 2 — Parametric Regional Stations** | Regional through/terminus/deck stops (for example `linz-hbf`, `sargans`, `gyor`) | Reusable `tools/asset-studio/blender/station_tier2.py` (`build_tier2_station_from_arch`) + `arch/<id>.arch.json` + ~20-line driver `stations/<id_snake>.py` (optional `extra_builder` hook). | Streamed `files.hero` in Pack v2 (~`25–80 KB` gzip, `<= 11` draw calls, auto-discovered via `hasHeroStation(id)` in `stationKits.ts`). |
| **Tier 3 — Halts & Shelters** | Rural/alpine halts without bespoke architecture | Shared Wave 2 GLBs + `StationBuilder.ts` regional platform surface & enamel signage. | `0 KB` extra pack size. |

### Landmarks: a large building beside the station or the line

| Where | Source and build | Delivery |
| --- | --- | --- |
| Beside a station (Providence Place, the Boston Postal Annex) | `tools/asset-studio/blender/landmarks/*.py`, `node tools/asset-studio/build-station-landmarks.mjs --only <id>` writes `public/stations/<id>.landmarks.glb` | `landmarks.glb` in the station pack. `socket_exclude_*` boxes remove the map houses under it |
| Beside the open line (Walkway over the Hudson, Utica Union Station) | `node tools/asset-studio/build-leg-landmarks.mjs --leg <line>` writes `src/generated/lines/<line>/landmarks/` | With the leg. Place, side, turn and `anchor` (`water`, `ground` or `rail`) are in `landmarks.ts` of the line; `excludeAlongHalfM` and `excludeSideHalfM` remove the houses under it |

- **No tool measures a landmark.** The inspector and the station list do not see it. Look along the rail from the front, at both ends, and from the street: clear of the train, on its ground, and no map house left inside.
- A model over a bridge of the line does not open the bank under it: the inspector still says `bridge-as-bank`. The crossing data must cut the ground.
- Take the old box or the old model out in the same PR.

### Order for one building

1. Write `arch/<id>.arch.json`: hall size, bays and heights, roof type, platforms, exclude boxes, and the photo of a real platform sign. OSM level counts of halls are often wrong: check them against photos. European city platforms are asphalt, concrete or granite, not timber. Verify `travelBearingDeg` and `platformSideInGame` match `public/stations/<id>.json` and the real traced departure bearing (`< 45°`) — if a station track axis is within `±15°` of perpendicular to the straight-line route chord (e.g. Chicago Union N–S vs eastbound chord), verify orientation from satellite/OSM coordinates before authoring the hero GLB so headhouse and island platform never mirror onto the wrong side.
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
5. **Shared PBR & Verified Material Keys (`0` Embedded Textures, PR #639):** Every Blender material name MUST match `bindHeroStationGlb` in `src/stations/StationBuilder.ts` (`sandstone_warm`, `stone_ashlar`, `paving_granite`, `limestone_warm`, `concrete_arch`, `asphalt_platform`, `roof_slate`, `roof_zinc`, `iron_dark`, `steel_brushed`, `steel_painted`, `glass_ribbed`, `glass_canopy`, `window_glow`, `lamp_glow`, `safety_tactile`, `swiss_red`, `clock_face`, `sign_board`, `departure_board`, or suffix rules `*_brick`, `*_limestone|trim_stone|stone|concrete`, `*_glass|glazing|glass_block`). An unmapped Blender name silently keeps raw untextured plastic ("Play-Doh" regression caught across 12 US stations in `#639`) — audit every mesh's `material.name` at build time before opening the PR. Never embed PNG/WebP images in `.hero.glb` or add new texture files to `public/textures/`. Account for warm material tint multipliers (e.g. `heroSandstoneMat` `#f2e6cf` -> use bright ivory `#fffaf0` vertex colors, or neutral `concrete_arch` for pale limestone).
6. **Required `socket_*` Empties & Pools:**
   - `socket_sign_0+`, `socket_clock_0+`, `socket_canopy_light_0..1` (**strict `<= 2` cap** matching the permanent 2-`PointLight` station pool — zero runtime light add/remove!), `socket_traveler_0..3` (4-traveler pool).
   - Multi-box OSM exclusion: emit grouped `socket_exclude_<group>_0..3` (driven by `arch.excludeBoxes[]`) rather than one giant rectangle that wipes adjacent OSM landmarks or coastal water.

---

## 3. Country-Authentic Signage & Platform Ergonomics

> Full photo-backed audit, operator presets, high-DPI rendering, and verification workflow: [`station-signage`](../station-signage/SKILL.md).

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
| USA | **Amtrak** | Dark charcoal board. |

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
npx vitest run src/__tests__/core/stationPackLoader.test.ts src/__tests__/stations/

# A new kit, ground file or rail height also changes the open legs on both sides: compare them before and after
node tools/station-refs/suspects.mjs --line <first station of the leg>   # docs/landscape/areas/CHECKS.md

# Muted tri-light visual verification (GPU-locked): verify at 13:00 midday, 18:36 golden hour, AND 21:18 dusk/night
# after kit.reveal >= 0.99; save all Before/After close-up facade crops under /tmp/<task>/ (never brain/ or git).
npm run build
node scripts/probe-station-hero.mjs --station <id>   # fails below the frame rate of its rule; more than 220 draw calls is only a note
```

### Mandatory Post-Replacement Legacy-Asset Audit (Run on Every Hero PR!)

Whenever a station upgrades from procedural/OSM box to `hero-station.glb`, verify all 5 items before opening the PR:
1. **`files.hero` auto-discovery:** Confirm `public/packs/index.json` lists `files.hero` for `<id>` and `hasHeroStation('<id>')` returns `true` (zero manual edits to `HERO_STATION_IDS` unless boot-fallback is required).
2. **Zero duplicate OSM house/canopy geometry:** Confirm `bakeGlb.mjs` omits `kit.station` and overlapping `kit.canopies`, and `buildRingA` skips `kind=10` `kit.a` rows matching `kit.station.pts`.
3. **Tight `excludeBoxes[]` hygiene:** Confirm adjacent non-station OSM landmarks (e.g. Linz Terminal Tower, Sivas `kit.a[3]`) and coastal water (`izmit` Gulf) remain intact outside `excludeBoxes[]`.
4. **Procedural suppression in `StationBuilder.ts`:** Confirm redundant procedural station house, shed, timber platform deck, canopies, and buffers are skipped when `hasHeroStation(id)` is true, while parked trains (`ParkedTrainBuilder.ts`) and yard ladders remain intact.
5. **No stale test assumptions or orphaned files:** Confirm `stationPackLoader.test.ts` negative non-hero assertions target a genuinely unheroed station, and no unused temporary `.blend`/`.glb` files were committed.

---

## 5. Open Gaps

- **York:** the real track inside `[-290, +55] m` is still forced straight (`PLATFORM_SPAN_M`), although the hall can bend.
- **Before a roof goes over a street:** the street and the rail must have separate levels. At Penn the roof stops at Ninth for this reason ([Penn west](../../../docs/landscape/stations/studies/penn-west.md), [approaches](../../../docs/landscape/stations/studies/platform-approaches.md)).
- **A baked hall without a hero GLB** can replace a roadside house: remove the house and its avenue together, but keep the yard exclusion ([Jinghu](../../../docs/landscape/stations/studies/jinghu.md)).
- Pins and limits of single stations: [`NOTES.md`](../../../docs/landscape/stations/NOTES.md).
