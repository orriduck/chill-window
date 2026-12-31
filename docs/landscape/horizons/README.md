# Far horizon bands — asset contract

Issue [#224](https://github.com/orriduck/chill-window/issues/224). Content beyond about 2 km is a
panorama texture on one ring or arc, not 3D geometry. Near and mid content (stations, viaducts, towns,
trees, the generic Hongqiao towers) stays 3D.

| Kind | Where it shows | Shape |
| --- | --- | --- |
| Regional band (`horizon-*`) | Every view while the train is in its region; weight follows the region blend at borders | Ring around the camera, radius 4.7 km; the image repeats mirrored, so the ring has no seam |
| City skyline (`skyline-*`) | Fades in from 30 km route distance to its hub, full weight inside 15 km | Arc at 4.45 km, centred on the bearing from the camera to the city; with `heightM` it keeps true height from the real distance and the image aspect for its width, otherwise its width follows the real distance (clamped) |
| Procedural far hills (`horizon-procedural`) | Everywhere no textured regional ring shows, and fading out while a city ring shows | Ring at 4.8 km drawn in the shader: two ridge lines from noise on the circle of bearings (no seam), relief from the corridor hill amplitude, region foliage tint. No texture |
| City ring (`city-ring`) | Full weight within 3 km route distance of a station kit stop, none beyond 7 km; the weight eases in time (0.5 per second), never at the ring edges | Closed 360° ring at 4.6 km painted at runtime from the kit (`StationPanorama.ts`): ring B blocks beyond 1.1 km, ring C tiles split into buildings, ring D towers, and the OSM terrain silhouette (`skyline.terrain`) behind them, seen from the stop. Drawn behind the skyline arcs |

Every band stands on the lower of the mean terrain height on a 3 km circle and 2 m below the camera, so hills
higher than the eye never lift a band into the sky. `npm run verify:horizon` shoots 8 bearings at five stations
(parked and moving) and fails when a shot has no full ring; `--strip` writes a 360° strip and the city ring image.
`horizonBands.test.ts` fails when any station or mid-leg lacks a full ring, when a kit's city ring has a column
with no silhouette, or when a city skyline has no station kit (pending: `shanghai-hongqiao`).

## Files

`public/textures/horizons/<id>_albedo.webp` and, for skylines, `<id>_emissive.webp`. The id must be in
`HORIZON_BAND_IDS` (`src/world/regions/HorizonCatalog.ts`); `npm run check:regions` enforces this.

| File | Format | Content |
| --- | --- | --- |
| `_albedo.webp` | 2048x512 RGBA WebP, ≤ 256 KB | Matte silhouette, neutral overcast light: no sun direction, no shadows, no sky gradient, no haze, no specular. Sky fully transparent |
| `_emissive.webp` | 2048x512 RGB WebP on black, ≤ 128 KB | Window lights, clock faces, red aviation lights only; pixel-aligned with the albedo |

All bands together stay under 1.5 MB. The textures load with their region through `RegionAssetStreamer`
(versioned `?h=<sha256>` URLs), never at boot.

## Adding or replacing a band

1. Copy the WebP files into `public/textures/horizons/` under the names above.
2. Run `npm run assets:horizons`. It fills the colour under fully transparent texels from the nearest
   edge, so filtering does not pull the cut-out's black sky into the silhouette (dark fringe). It does
   not touch visible texels, alpha or emissive maps. The shipped albedo hashes therefore differ from the
   pack manifest.
3. Add or edit the entry in `HORIZON_BANDS`:
   - `groundV`: image row (0 top, 1 bottom) that sits on the terrain horizon. Rows below hide behind the
     ground; the band fades out over the first 28 m above it.
   - `hazeCap`: haze on the silhouette in clear air. Rain and mist push it to 0.97.
   - Regional: `tileDeg`, the degrees one image width covers (sets the vertical scale too).
   - Skyline: `hubStationId`, the city position from a view point (`viewAlongM` from the hub, then
     `anchorForwardM` ahead and `anchorLateralM` right of that point's heading), `widthM` (ground width
     the image spans) and the arc clamp `minArcDeg` / `maxArcDeg`.
4. Check the hub views at day, dusk, night, rain and mist, and run `npm run verify:regions` for the region.

## Shading

`HorizonBandSystem` draws each band with scene fog off and does its own:

- Light: albedo × a matte irradiance from the live sun colour and intensity plus the sky and ground fill
  (`Atmosphere.horizonBandNodes.light`).
- Haze, regional rings: `1 − exp(−d · fogDensity · 2.2)`, capped at `hazeCap` (clear) up to 0.97 (rain,
  mist), toward the scene fog colour at the band.
- Haze, skylines: by the real camera-to-city distance D, not the 4.45 km the arc is drawn at:
  `1 − (1 − cap)^(D / 3 km)` with `cap` = `hazeCap` (clear) up to 0.97 (rain, mist), at most 0.92 in clear
  air. The city comes out of the haze as the train closes in.
- Curvature and refraction, skylines: the arc sinks by `(1 − 0.13) · D² / 2R` (standard refraction
  k = 0.13), 15 m at 15 km and 61 m at 30 km (at most 3 px), so a far city rises from the horizon. The
  regional rings (fixed 4.7 km, under 0.5 px) and the 3D terrain (locally flat) take none.
- Ground line: the haze rises to the scene fog factor and alpha fades to 0 there, so the band meets the
  terrain and far water haze without a seam.
- Night: emissive × `smoothstep(0.12, 0.7, nightFactor)`, dimmed by the haze.

## Pilot pack

`pilot-pack/manifest.json` records the source of the first five bands (Chen, image model plus alpha
cut-out, 2026-12-15). Jiangnan plain, Shanghai and Zürich ship. The alpine ridge band does not: the 3D
alpine terrain and forest hide it in every normal view (evidence). New
York waits.

Rule: ship a band only where a normal render shows it. Never draw a band in front of 3D content to make it
show.


## Elevated city views

The generated city panorama retains the terrain canvas before painting buildings. At the source station eye height its original city layer remains available. As vertical parallax grows from 1 to 3 degrees at the nearest measured ridge distance, the shader cross-fades to the terrain-only layer; the existing 3D station/city geometry supplies buildings. The terrain uses measured per-column distance and source-eye height for vertical reprojection. Both canvases share the panorama lifetime through a weak cache, and their GPU textures are released together.

The Zurich photographic skyline is a separate layer. Its authoring matte removes the photographed sky and hill background, retains the existing church/spire contours, shares alpha with the night image and bleeds surface RGB into transparent texels for filtering. The recipe is `tools/asset-studio/clean-zurich-skyline.py`; its original source pair is preserved in Git at `87408ad1:public/textures/horizons/`. No new source imagery was fetched.
