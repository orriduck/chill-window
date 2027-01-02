# Iceland Bespoke Blender 5.3 Station Heroes — Reykjavík & Höfn

Item 216A · Sculpted Blender 5.3 -> Meshopt/Quantized/WebP PBR GLB architectural assets for Chill Window 2.0's two Icelandic stops (`reykjavik` and `hofn`). Neither asset modifies `GlobalRailNetwork.ts`, Boston, Greenland, Davis/Hudson, or `package.json`.

Iceland has no real passenger railway, so both stations establish a unified **modern Icelandic Nordic heated architectural language** inspired by contemporary Icelandic basalt, timber, and standing-seam civic halls (BSÍ / Harpa basalt geometry / Reykjavík corrugated-iron vernacular):

- Broad folded/asymmetric **matte charcoal standing-seam metal roofs** with sculpted 3D standing-seam ribs engineered to shed North Atlantic gales and driving rain.
- Heavy **dark volcanic coursed basalt stone plinths & buttress walls** grounded continuously to `Y = -2.40 m` (`<= -2.0 m` footing skirt, zero floating on any coastal embankment).
- **Warm oiled Nordic cedar/larch soffits & acoustic slatted ceilings** visible from both platform and exterior.
- **Full enclosed, triple-glazed heated waiting halls** with real dark-steel mullions, sliding glass doors, glowing 2700K amber interiors, oiled timber benches, linear LED lighting, overhead radiant heater bars, live amber departure boards, and timetable kiosks.
- Authentic **Icelandic corrugated-iron accent panels** (Faxaflói North Atlantic Blue `#245EAA` at Reykjavík; Hornafjörður Harbour Red `#B9382D` at Höfn), yellow tactile strips, accessible ramps with handrails, recycling/sorting bins, glazed wind-break screens, sleek dark-steel pole & bollard lamps, windward snow drifts, and crisp minimal enamel **`REYKJAVÍK`** / **`HÖFN`** signage.

---

## 1. Asset Inventory & Budget Summary

| Station | GLB Path | Manifest Key (`Assets.ts`) | Wave / Region | Raw / Gzip Size | Triangles | Draw Calls | Embedded WebP PBR Images | Sockets |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Reykjavík** | `public/models/world/reykjavik_station_hero.glb` | `reykjavik-station-hero` | `region` / `north-atlantic` | `361.3 KB` / `210.0 KB` gzip | `11,932` (`<= 16k`) | `11` (`<= 12`) | `22` (7 PBR albedo/MR/normal sets + `1024×512` sign atlas) | `11` |
| **Höfn** | `public/models/world/hofn_station_halt.glb` | `hofn-station-halt` | `region` / `north-atlantic` | `220.0 KB` / `152.5 KB` gzip | `4,597` (`<= 8k`) | `11` (`<= 12`) | `22` (7 PBR albedo/MR/normal sets + `1024×512` sign atlas) | `10` |

Both GLBs ship with `EXT_meshopt_compression` (required), `EXT_texture_webp` (required), and `KHR_mesh_quantization` (16-bit positions, 8-bit normals, 12-bit UVs, 8-bit vertex colors), strictly outside `BOOT_MODEL_KEYS`.

---

## 2. `reykjavik_station_hero.glb` — Reykjavík Regional Coastal Terminal

Aligned to `REYKJAVIK_LOCKED_ANCHOR` (`src/world/iceland/reykjavikHofn.ts`: `64.1365, -21.914`, `travelBearingDeg = 100.0°`, `platformSide = 'left'` / `+X`, station index `195` odd).

### Coordinate Frame, Footprint & Ground-to-Rail Datum (metres)

Canonical Chill Window track-local frame: `+X = flatLeft`, `+Y = up`, `+Z = forward` (`100.0° E`), Track 1 railhead at `X = 0.00 m, Y = 0.00 m`.

| Element | Bounds / Datum | Notes |
| --- | --- | --- |
| Railhead datum | `Y = 0.00 m` (`22.0 m` MSL) | Origin `(0, 0, 0)` on Track 1 centerline |
| Ground / pad datum | `Y = -1.30 m` (`20.7 m` MSL) | Klambratún / Miklabraut forecourt pad |
| Basalt footing skirt plunge | `Y = -2.40 m` | Strictly `<= -2.0 m` everywhere under hall, platform, steps & ramp |
| Platform 1 (`+X` left) | `X ∈ [+1.68, +7.60]`, `Z ∈ [-100.0, +100.0]`, `Y = 0.96 m` | `200 m` length covers full 188 m 8-car consist when mounted at `stopS - 94 m`; `0.36 m` coping, white line, `0.40 m` yellow tactile strip |
| Folded standing-seam roof | `X ∈ [+2.08, +20.45]`, `Z ∈ [-28.0, +28.0]`, ridge `Y = 9.75 m` (atrium) / `7.88 m` (wings) | 3-bay volcanic-origami folded profile; platform cantilever eave at `X = +2.08 m, Y = 4.92 m` (`0.46 m` clear of Track 1) |
| Heated triple-glazed hall | `X ∈ [+7.95, +18.55]`, `Z ∈ [-19.5, +19.5]`, `Y ∈ [0.96, 9.65]` | Real dark-steel mullions, 3 recessed sliding-door vestibules, warm amber interior, 8 cedar benches, service desk, radiant heaters, live `REYKJAVÍK` departure board & timetable kiosks |
| Forecourt terrace, steps & ramp | `X ∈ [+18.80, +27.10]`, `Z ∈ [-22.5, +26.8]` | 11 basalt grand steps (`Z ∈ [-6.2, +6.2]`) + 1:12 accessible ramp (`X ∈ [22.4, 24.6]`, `Z ∈ [6.8, 24.0]`) descending to ground landing `Y = -1.15 m` |
| Swept track clearance | Track 1 `X ∈ [-1.62, +1.62]`, Track 2 `X ∈ [-5.82, -2.58]` | `0` intruding triangles for `Y ∈ [0.05, 5.80]`, `Z ∈ [-110, +110]` |
| Platform furniture | `ReykjavikPlatformFurniture` `minY = 0.960 m` | Flush within `[-20 mm, +5 mm]` of `PLATFORM_TOP_Y = 0.96 m` |

### Sockets (`reykjavik_station_hero.glb`)

| Socket | Local `(X, Y, Z)` m | Purpose |
| --- | --- | --- |
| `socket_sign_0` | `(1.96, 5.32, 0.00)` | Primary platform cantilever `REYKJAVÍK` fascia sign |
| `socket_sign_1` | `(4.20, 3.68, 12.00)` | Mid-bay double-sided suspended `REYKJAVÍK` platform sign |
| `socket_clock_0` | `(4.20, 3.95, 4.00)` | Mid-bay minimal Nordic double-sided station clock |
| `socket_canopy_light_0` | `(4.80, 4.95, -10.00)` | Permanent 2-`PointLight` canopy pool slot 0 |
| `socket_canopy_light_1` | `(4.80, 4.95, 10.00)` | Permanent 2-`PointLight` canopy pool slot 1 |
| `socket_traveler_0..3` | `(4.35, 0.96, -18 / -6 / +6 / +18)` | 4-traveler platform boarding pool |
| `socket_forecourt_entry` | `(27.10, -1.30, 0.00)` | City forecourt stair landing -> street connector anchor (Klambratún / Miklabraut `way/517407227`) |
| `socket_ramp_landing` | `(24.00, -1.15, 25.40)` | Accessible 1:12 ramp bottom landing -> footpath / drop-off connector |

---

## 3. `hofn_station_halt.glb` — Höfn Coastal Glacier-Coast Halt

Aligned to `HOFN_LOCKED_ANCHOR` (`src/world/iceland/reykjavikHofn.ts`: `64.2665, -15.2006`, `travelBearingDeg = 165.0°`, `platformSide = 'right'` / `-X`, station index `196` even).

### Coordinate Frame, Footprint & Ground-to-Rail Datum (metres)

Canonical Chill Window track-local frame: `+X = flatLeft`, `+Y = up`, `+Z = forward` (`165.0° SSE`), Track 1 railhead at `X = 0.00 m, Y = 0.00 m`.

| Element | Bounds / Datum | Notes |
| --- | --- | --- |
| Railhead datum | `Y = 0.00 m` (`8.0 m` MSL) | Storm-surge-safe coastal embankment |
| Local embankment datum | `Y = -1.10 m` (surrounding plain `3.2 m` MSL) | Plinth skirt covers embankment shoulder down to `Y = -2.40 m` |
| Basalt footing skirt plunge | `Y = -2.40 m` | Strictly `<= -2.0 m` everywhere under platform, pavilion & ramp |
| Platform 1 (`-X` right island) | `X ∈ [-7.08, -1.68]`, `Z ∈ [-60.0, +60.0]`, `Y = 0.96 m` | `5.40 m` width × `120 m` length strictly clears both Track 1 (`0 m`) and even-station Track 2 (`-8.76 m`) |
| Asymmetric standing-seam roof | `X ∈ [-7.05, -1.84]`, `Z ∈ [-13.2, +13.2]`, ridge `Y = 6.28 m` at `X = -4.25 m` | Steep windward glacier-facing slope (`Y = 3.22 m` eave at `X = -6.84 m`, outer roof skin stays `>= -7.05 m`), oiled cedar acoustic soffit underneath |
| Enclosed heated waiting cube | `X ∈ [-6.48, -3.48]`, `Z ∈ [-5.0, +8.0]`, `Y ∈ [0.96, 3.92]` | Triple glazing, sliding door (`Z = 1.3 m`), warm amber LED ceiling & radiant heater, cedar benches, `HÖFN` departure board, rear clerestory slits |
| Nordic cedar alcove & service bay | `X ∈ [-6.50, -3.48]`, `Z ∈ [-11.4, -5.2]` | Recessed cedar wind alcove with sheltered bench, timetable board, radiant bar & Hornafjörður Harbour Red corrugated-iron cladding |
| Recessed accessible ramp | `X ∈ [-6.96, -4.68]`, `Z ∈ [+14.5, +25.5]` | 1:12 ramp recessed cleanly inside outer platform width descending from `Y = 0.96 m` to `Y = 0.02 m` landing (`Z ∈ [25.5, 27.5]`) with dual handrails & yellow tactile pads |
| Swept track clearance | Track 1 `X ∈ [-1.62, +1.62]`, Track 2 `X ∈ [-10.38, -7.14]` | `0` intruding triangles for `Y ∈ [0.05, 5.80]`, `Z ∈ [-65, +65]` |
| Platform furniture | `HofnPlatformFurniture` `minY = 0.960 m` | Flush within `[-20 mm, +5 mm]` of `PLATFORM_TOP_Y = 0.96 m` |

### Sockets (`hofn_station_halt.glb`)

| Socket | Local `(X, Y, Z)` m | Purpose |
| --- | --- | --- |
| `socket_sign_0` | `(-1.94, 4.74, 1.20)` | Primary platform eave `HÖFN` fascia enamel sign |
| `socket_sign_1` | `(-3.55, 3.48, -8.20)` | Double-sided suspended `HÖFN` alcove canopy sign |
| `socket_clock_0` | `(-3.55, 3.62, 9.80)` | Double-sided minimal Nordic station clock |
| `socket_canopy_light_0` | `(-2.90, 4.75, -5.50)` | Permanent 2-`PointLight` canopy pool slot 0 |
| `socket_canopy_light_1` | `(-2.90, 4.75, 6.50)` | Permanent 2-`PointLight` canopy pool slot 1 |
| `socket_traveler_0..3` | `(-2.75, 0.96, -10.0 / -3.0 / +4.5 / +11.5)` | 4-traveler platform boarding pool |
| `socket_ramp_landing` | `(-5.82, 0.02, 26.50)` | Accessible ramp bottom landing -> footpath/crossing connector to `Hafnarvegur` (`way/723269525`) |

---

## 4. Integration Mounting Guide (Next Integration PR)

1. **Longitudinal Placement (`stopS + hallOffsetAlongM`):** Mount both heroes at **`originS = stopS - 94.0 m`** (matching `STATION_CENTRE = -94 m` and 1st-class window seat docking):
   - **Reykjavík** spans `stopS - 194 m` to `stopS + 6 m`, covering the full 188 m 8-car consist with the heated glass atrium (`Z ∈ [-19.5, +19.5]`) centered squarely outside the player's window seat.
   - **Höfn** spans `stopS - 154 m` to `stopS - 34 m`, strictly inside the even-station wide-island throat (`[-295, +55] m` where Track 2 holds `-8.76 m`) while framing the heated glass waiting cube right outside the window seat.
2. **Basis Orientation:** Build the transform directly from `WorldSpline.sampleLocal(originS)` using `makeBasis(leftFlat, UP, fwdFlat).setPosition(smp.pos)` — zero 180° flip needed because both GLBs are authored natively in Chill Window's canonical `(+X left, +Y up, +Z forward)` frame.
3. **Street Forecourt Connections:**
   - **Reykjavík:** Join `socket_forecourt_entry` (`+27.1 m` left, `-1.30 m` Y) and `socket_ramp_landing` (`+24.0 m` left, `+25.4 m` Z) via the Klambratún forecourt path/plaza, and align the `-X` pedestrian access tie-in to `Miklabraut` (`way/517407227`, `REYKJAVIK_ROAD_CONNECTION`).
   - **Höfn:** Join `socket_ramp_landing` (`-5.82 m` left, `+26.5 m` Z, `Y = 0.02 m`) across the controlled pedestrian barrow crossing to `Hafnarvegur` (`way/723269525`, `HOFN_ROAD_CONNECTION`).
4. **Procedural Suppression:** When mounting either hero GLB on `reykjavik` or `hofn`, suppress the legacy procedural flat canopies/timber platform deck and rely on the hero's `socket_canopy_light_0..1` and `socket_traveler_0..3` pools.

---

## 5. Rebuild & Verification

```sh
# Rebuild both GLBs + update src/generated/assetHashes.ts (optional --preview <dir> renders 8 Cycles JPEGs)
node tools/asset-studio/build-iceland-stations.mjs [--only reykjavik|hofn] [--preview /tmp/iceland-previews]

# Verify GLB headers, Meshopt/WebP PBR maps, sockets, plinth plunge, furniture contact & Track 1/2 clearances
npx vitest run src/__tests__/stations/icelandStationsHero.test.ts
```
