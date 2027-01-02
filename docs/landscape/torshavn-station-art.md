# Faroe Islands — Tórshavn Turf-Roof Timber Station Hero (`torshavn_station_hero.glb`)

Item 216B · Bespoke Blender 5.3 station hero for **Tórshavn, Faroe Islands**, inspired by historic **Tinganes** tarred-timber & living turf-roof vernacular fused with modern Faroese civic transit architecture. Aligned to `TORSHAVN_ANCHOR` (`62.011256, -6.758143`, `travelBearingDeg = 165.0°`, `platformSide = 'left'`).

## 1. Asset & Budget Summary

- **Path:** `public/models/world/torshavn_station_hero.glb`
- **Manifest key:** `torshavn-station-hero` (`wave: 'region'`, `region: 'north-atlantic'`, `category: 'world'`, strictly outside the boot asset set)
- **SHA-256 prefix (`src/generated/assetHashes.ts`):** `efd2edaa`
- **Size:** **332,144 B** (`324.4 KB` raw / **`194.0 KB` gzip**) — inside the `120–250 KB` gzip target
- **Geometry & draw budget:** **13,091 tris** (`<= 14,000`) · **10 draw calls** (`<= 10`) · **14 sockets**
- **Compression & textures:** `EXT_meshopt_compression` + `KHR_mesh_quantization` (16-bit positions, 8-bit normals/colors, 12-bit UVs) + `EXT_texture_webp` (**13 embedded WebP images**, `102.7 KB` total):
  - 4 seamless PBR texture trios (**albedo + packed metallicRoughness `[G=roughness, B=metallic]` + tangent-space normal**):
    - `wood_timber_tarred` (`256×256`, `tarred_timber_*`) — dark coal-tarred vertical board-and-batten Nordic timber, rafters, wooden gutters & shared deduped oak bench grain (`furniture_timber`)
    - `roof_turf` (`384×384`, `living_turf_*`) — weathered Faroese living sod (*torvtak*) with damp moss/peat pockets, grass-blade relief & dry straw thatch breakup seated behind timber *torvhald* retaining boards
    - `stone_basalt` (`384×384`, `basalt_stone_*`) — heavy coursed dark volcanic basalt / fieldstone plinth & retaining walls with per-block tonal breakup and mossy base AO
    - `paving_basalt` (`256×256`, `basalt_paving_*`) — cut Nordic basalt platform flagstones with damp North Atlantic sheen
  - 1 crisp `1024×512` embedded WebP signage, departures, timetable & clock atlas (`sign_board`, `flipY = false`):
    - Minimal clean **`TÓRSHAVN`** enamel fascia & hanging boards (`FØROYAR · SPOR 1 · YVIRI VIÐ STROND`, official `11:8` Merkið emblem)
    - Live departures display board (`FRÁFERÐIR · DEPARTURES`: `14:15 HÖFN (IS)`, `15:02 LERWICK (UK)`, `16:40 REYKJAVÍK (IS)`, `17:25 THURSO (UK)`)
    - Framed North Atlantic corridor timetable poster (`Reykjavík — Höfn — Tórshavn — Lerwick — Thurso`)
    - Minimalist Nordic station clock dial and `TÓRSHAVN JARNΒREYTSTØÐ` (`62°00'N 06°45'W`) arrival plaque

## 2. Coordinate Frame, Datum & Footprint Bounds

Canonical Chill Window track-local frame: `+X = flatLeft` (Platform 1 & station hall side), `+Y = up`, `+Z = forward` (`165.0°` SSE toward Tvøroyri / Lerwick), rail head `Y = 0.00 m`.

| Element | Bounds / Datum (metres) | Notes |
| --- | --- | --- |
| Railhead datum | `Y = 0.00 m` (`+16.00 m` MSL) | Origin sits on Track 1 centerline (`X = 0`) |
| Ground / Forecourt apron (`Yviri við Strond`) | `Y = -0.58 m` (`+15.42 m` MSL) | Matches `TORSHAVN_ANCHOR.padElevMslM` (`rail - 0.58 m`) |
| Basalt foundation plinth & retaining skirt | `Y_min = -2.00 m` | Heavy dark volcanic basalt skirt across platform, halls, ramp & forecourt so zero floating on sloped coastal terrain |
| Overall GLB footprint | `X ∈ [+1.72, +21.80]`, `Y ∈ [-2.00, +8.94]`, `Z ∈ [-88.00, +88.00]` | `20.08 m` lateral × `176.00 m` longitudinal |
| Platform 1 deck (`+X` left side) | `X ∈ [+1.72, +7.60]`, `Z ∈ [-88.0, +88.0]`, `Y_top = +0.96 m` | Flush `PLATFORM_TOP_Y = 0.96 m` boarding coping (`X ∈ [1.72, 2.08]`), safety-yellow tactile strip (`X ∈ [2.16, 2.56]`), basalt dry-stone rear wall, end ramps (`Z ∈ [-88,-82]` and `[+82,+88]`) |
| Accessible forecourt ramp | `X ∈ [+7.60, +9.75]`, `Z ∈ [+16.8, +35.3]` | `18.5 m` (~1:12) step-free ramp from `+0.96 m` platform to `-0.58 m` forecourt with dual dark-iron handrails, `+0.10 m` curb upstands & yellow tactile pads |
| Main Tinganes Station Hall | `X ∈ [+7.20, +16.30]`, `Z ∈ [-10.5, +9.5]`, `eave +4.65 m`, `ridge +8.15 m` | Dark tarred 3D vertical board-and-batten timber, crisp painted white corner/window trim, thick sculpted living turf roof (`+8.62 m` crest) with natural edge tufts over warm exposed timber rafters & carved wooden gutters |
| North Gable Wing & Chimney | `X ∈ [+7.60, +15.10]`, `Z ∈ [-17.5, -10.5]`, `eave +4.15 m`, `ridge +7.05 m` | Stepped Tinganes silhouette, crisp white 6-pane casements, dark basalt chimney (`top +8.94 m`) |
| Enclosed Heated Glazed Waiting Hall | `X ∈ [+6.05, +14.60]`, `Z ∈ [-6.5, +15.6]` | Full-height white-mullioned glazing & double glass doors, warm glowing oak ceiling & wall coves, interior oak benches, baseboard convector heater strips, live departures board, framed timetable & segregated recycling bins |
| East Forecourt Entrance Porch | `X ∈ [+16.20, +18.30]`, `Z ∈ [-3.4, +3.4]` | Cross-gable turf porch, twin glazed doors, warm wall lanterns, 9 basalt steps down to `-0.58 m` forecourt plaza |
| Covered Timber Walkway Canopy | `X ∈ [+2.15, +6.08]`, `Z ∈ [-35.2, +28.0]`, `Y ∈ [+3.44, +3.88]` | Cantilevered over waiting hall doors (`Z ∈ [-9.6, +16.0]` column-free), warm timber soffit, angled knee braces, rear wooden gutter, warm linear under-canopy strips |
| Track 1 & Track 2 Clearances | Track 1 `X ∈ [-1.62, +1.62]`, Track 2 `X ∈ [-5.82, -2.58]` | `0` intruding triangles across `Y ∈ [0.05, 5.80]`, `Z ∈ [-100, +100]` |
| Platform & Hall Furniture | `minY = +0.960 m` | 12 Nordic oak slatted benches + 4 segregated trash/recycling bin units (strictly within `[-20 mm, +5 mm]` of `0.96 m`) |

## 3. Wire-Ready Runtime Mounting & Sockets

When wiring into the North Atlantic runtime streamer (next integration PR):
- **Recommended longitudinal anchor:** mount the hero root at **`stopS - 94.0 m`** (centering the `176 m` platform `Z ∈ [-88, +88]` directly along the 8-car `~188 m` stopped consist so the 1st-class window seat frames the glowing heated waiting hall, `TÓRSHAVN` enamel fascia, and living turf gables!).
- **Ground-to-rail vertical datum:** align GLB origin `Y = 0.00 m` directly to Track 1 railhead elevation (`+16.00 m` MSL); the `-2.00 m` basalt retaining skirt automatically seats cleanly into the sloped Yviri við Strond terrain (`+15.42 m` pad / `+10.8 m` coastal drop).

| Socket Name | Local `(X, Y, Z)` (m) | Role |
| --- | --- | --- |
| `socket_sign_0` | `(5.96, 4.32, 1.50)` | Primary `TÓRSHAVN` enamel fascia sign (clear above canopy beams) |
| `socket_sign_1` | `(3.85, 3.11, -24.00)` | North canopy double-sided hanging `TÓRSHAVN` board (mid-bay) |
| `socket_sign_2` | `(3.85, 3.11, 20.80)` | South canopy double-sided hanging `TÓRSHAVN` board (mid-bay) |
| `socket_clock_0` | `(3.95, 3.16, -11.20)` | Minimalist Nordic double-sided station clock (mid-bay) |
| `socket_canopy_light_0` | `(3.90, 3.45, -18.00)` | Permanent 2-light station pool slot 0 (north canopy) |
| `socket_canopy_light_1` | `(3.90, 3.45, 4.50)` | Permanent 2-light station pool slot 1 (heated hall / south canopy) |
| `socket_traveler_0..3` | `(3.75, 0.96, -14.0 / -2.4 / 8.2 / 22.0)` | 4-traveler platform spawn pool |
| `socket_exclude_main_0..3` | `(1.5..-20.0)` to `(22.0..+38.5)` at `Y = -0.58` | Tight OSM building exclusion box around station & forecourt |

## 4. Rebuild & Preview Command

```sh
node tools/asset-studio/build-torshavn-station.mjs [--preview /tmp/torshavn-preview]
```
