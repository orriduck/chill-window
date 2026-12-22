# Sargans · Bahnhofstrasse from the lounge window

At the first side street the old walk ends early on the grey apron. Continue the asphalt and its light edge for the final 0.70 m covered by the traces. The green strip ends where it did previously. The remaining apron at the corner stays visible. The survey does not resolve how the paving continues across the drive or towards the entrance.

## What changed

The PR includes the complete 9.78 m walk because the base tree at `b8d9a09d` has no surveyed walk. The paired captures isolate the last 0.70 m using the previous 9.08 m local candidate A (`e0533b5aa70d`, top) and the proposed B (`e620c6ad029c`, bottom). Both use the existing unmodified desktop build at `a9478a8d` and its normal station-pack loader. Only the Sargans pack was exchanged on loopback. These are local checks of the pavement and curb, with no claim about the full station score or live site.

| Forward at 90,972.1 m | Looking back at 91,002.9 m |
|---|---|
| [![Forward, old and new](forward-context.webp)](forward-context.webp) | [![Rear, old and new](reverse-context.webp)](reverse-context.webp) |
| [All 23 frames per arm](forward-every.webp) | [All 22 frames per arm](reverse-every.webp) |

The sequences show tracked 180 × 66 pixel crops from the rendered train window. Read each set of four rows left to right, A above B. A foreground post covers the target on the last forward frame in both runs. The unused cells are blank. On inspection all 44 visible frames per arm retain a stable edge, with no visible flicker, jump or exposed hole. Both road chunks retained their IDs throughout each clip. The [samples](samples.json) include the target centre and mean grey value in a 36 × 4 px area across the extension. In B the largest visible step between consecutive means was 2.79 levels forward and 0.24 looking back, on a scale of 0 to 255. The obscured frame is marked and excluded from that comparison.

## Reproduction

To reconstruct the earlier survey in a separate checkout, set the end of `rangeM` to −164.96 and omit `greenEndM` before baking. Keep the checked-in survey for B.

Use ordinary window mode, lounge seats 0 and 2, zero look offsets, 54° vertical field of view, consist forward, Sargans stop at 91,152 m. Both views travel towards the stop. Clear at 14.5 local solar time, wetness 0.1, terrain seed 20261213, passing train disabled. Isolated Chrome 159.0.8154.113 on WebGPU, 1280 × 800 at DPR 1.5, FXAA and bloom on, MSAA off. The ride under the normal frame cap starts 21 m before each centre. Take frame deltas from the engine within ±15 m, then capture the same view within ±4 m separately to keep image copies out of the timing sample.

| View | Pack | Frames | Mean FPS | p95 / p99 ms | >50 / >100 ms |
|---|---|---:|---:|---:|---:|
| Seat 0 · 90,972 m | A | 90 | 45.005 | 33.4 / 33.4 | 0 / 0 |
| Seat 0 · 90,972 m | B | 90 | 45.002 | 33.4 / 33.5 | 0 / 0 |
| Seat 2 · 91,002.8 m | A | 90 | 45.002 | 33.4 / 33.4 | 0 / 0 |
| Seat 2 · 91,002.8 m | B | 90 | 45.000 | 33.4 / 33.4 | 0 / 0 |

Each short timing sample differs by at most 0.1 ms in total frame time between builds. No added long frames were observed. One A then B comparison on this machine cannot establish performance elsewhere. Neither run logged page, console or HTTP errors.

## Survey and geometry

[Input and attribution](../../footways/sargans.json) · © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), Swiss extract 2026-12-16. [Footway 1063907253](https://www.openstreetmap.org/way/1063907253) supplies the independent axis and asphalt tag. [Street 33101811](https://www.openstreetmap.org/way/33101811) and [building 694006680](https://www.openstreetmap.org/way/694006680) identify the frontage. Source for the hand traces is the Federal Office of Topography swisstopo, [SWISSIMAGE](https://www.swisstopo.admin.ch/en/orthoimage-swissimage-10), tile 2752_1212, predominant flight year 2025, retrieved 2026-12-21. Allow decimetre uncertainty. The 13 cm light edge, 2 cm rise over the lane and 40 cm clipped green profile are design choices. The third trace stays inside the green strip. It cannot establish actual hedge dimensions.

The decoded B [48 sections in metres](sections.json) follow the apron crossfall. The walk has 1.866–2.266 m of asphalt and at least 0.783 m from the mapped axis to either side. The strip clears the lane by 3.63–13.84 cm, with a rise of 18.65–19.54 mm. No overlap of the horizontal faces with the road was found. All eight slabs cleared the station exclusions. At the corner the closest horizontal distance from curb to junction decreases from 76.55 cm to 14.50 cm. The original graded surface runs beneath this interval. This distance does not measure a hole in the image.

Against the unmodified local pack `e420d1a5da2c`, all 5,580 existing near road triangles survive. A and B have 5,690 and 5,699 such triangles. All 62 green triangles match between A and B. B adds 96 bytes to A and preserves the five non-scene payloads. The runtime gains no extra mesh or update loop.

Run `npx vitest run src/__tests__/surveyedFootway.test.ts` for the profile, end cap, survey and rejection cases. A normal pack bake should produce Sargans scene SHA-256 `0c5df9ced070f2f1673bdca6fd4d8043774922483ec19258327cba3be1842745`.
