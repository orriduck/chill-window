# Kazakh steppe audit, v2.4.98

Place: open steppe 60 km before Kyzylorda (route s = 6,472,794 m), December snow cover, clear weather.
Views (debug camera, `docs/DEBUG.md`): window seat (lounge, looking at the opposite track), near chase, ground
level beside the track, beside the train looking along the opposite track, and a high wide view. Times: 13:00,
16:20 (dusk) and 21:00 (night). Tool: `node scripts/probe-debug-views.mjs --s 6472794 --moving 4`.
Evidence: [`docs/evidence/kazakh-far-field-2.4.98/`](../../evidence/kazakh-far-field-2.4.98/).

Frame share per view (13:00, object-ID render, [`frame-shares.json`](../../evidence/kazakh-far-field-2.4.98/frame-shares.json)):

| View | near-ground | track | far-terrain | trees | sky | cabin |
| --- | --- | --- | --- | --- | --- | --- |
| window | 0.14 | 0.13 | 0.00 | 0.05 | 0.12 | 0.55 |
| chase | 0.39 | 0.07 | 0.07 | 0.12 | 0.29 | 0 |
| ground | 0.48 | 0.02 | 0.01 | 0.09 | 0.41 | 0 |
| opposite | 0.29 | 0.28 | 0.01 | 0.07 | 0.35 | 0 |
| high | 0 | 0.01 | 0.70 | 0.04 | 0.25 | 0 |

## Findings, ranked by frame share × gap

| # | Finding | Share | Gap | Status |
| --- | --- | --- | --- | --- |
| 1 | **Near grass is a dense tan carpet on white snow.** The Grassworks field kept full cover under snow, so a 96 m square of dry grass sat on snow-white terrain with a hard edge. | near-ground 0.14–0.48 | high | Fixed: under snow only dry tufts show, in drift-thin patches (`grassThroughSnow`). |
| 2 | **Opposite-track sleepers vanish past 60–90 m.** The 3D sleepers dither out at 60–90 m onto the bed pattern. The pattern then averaged to the plain top fill (43 %), so from window height the far track faded to ballast colour, and at 60–150 m it drew moiré arcs. Real sleepers stand proud of the ballast and hide the ballast behind them at grazing views. | track 0.13–0.28 | high | Fixed: the bed pattern adds the ballast each sleeper hides (`sleeperVisibleFill`, 5 cm relief) and filters the thin gaps before they alias. |
| 3 | **Far hills: sawtooth silhouettes.** The steppe far term used crease ridges (`1 − |sin|`) with a ~430 m octave. Ring 2 (52 m grid) drew them as a row of spikes at 3–5 km, cut by the ring-2 square edge. | far-terrain 0.70 (high), 0.07 (chase) | high | Fixed in the Kazakh steppe only: rounded ridges without the fine octave (`softRidge`). Other regions are unchanged (`jiangnanIsolation` test). |
| 4 | **Far hills ring has no snow.** The procedural far-hills ring at 7.8 km stayed green-brown in winter while all terrain in front of it was white. | sky band ~0.02 | high | Fixed: the ring takes the live snow cover. |
| 5 | Far ground past ~3 km is a flat, featureless white haze in the high view. | far-terrain 0.70 (high only) | medium | Not fixed (only the debug high view shows it; the window view shows 0 %). |
| 6 | Far tree impostors turn blue-grey at 0.6–1.2 km in the high view. | trees 0.04 | medium | Not fixed. |
| 7 | A far ground layer with strong moiré rings shows where `setLandscapeIsolationForTest('horizon')` hides the terrain. In normal views the terrain covers it. | 0 | low | Not fixed; check what owns it. |

Dusk and night views show no extra problem beyond rows 1–4.

## Opposite-track sleepers: what was checked

- Instance limits: 3,200 concrete sleepers in use of 3,400 per mesh; `frustumCulled = false`. No cut.
- Floating origin: instance matrices subtract the origin at rebuild and the props group shifts with it. No offset.
- Chunk window: 3D sleepers cover −360 m … +600 m around the train; the bed pattern covers the rest.
- The loss was optical: past the dither band only the 43 % mean stripe fill was left. Moving frames (4 × 1 s at
  170 km/h) in the evidence grid show the far track as a continuous sleeper band after the fix.
