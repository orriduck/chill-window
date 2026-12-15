# Zürich HB window realism and ring B LOD, v2.4.15: evidence sheet

Before: `../../2.4.14/zurich-hb/` (merged roads PR) and `../../base/zurich-hb/` (no kit). After: this folder.
Lap 2, seed 20261213, 14:30 local, clear. `earth-view` uses the Google Earth view
`@47.37781632,8.54000332,428.66a,712.11d,35y,67.44h,59.99t` (looked at only, nothing copied).

## Shots (triangles / draw calls, 120-frame mean)

| Shot | v2.4.14 | v2.4.15 |
| --- | --- | --- |
| platform | 834k / 148 | 788k / 156 |
| arrive | 676k / 180 | 696k / 189 |
| depart | 559k / 126 | 585k / 134 |
| exterior | 514k / 104 | 550k / 112 |
| skyline | 617k / 143 | 626k / 150 |
| top-2km | 589k / 112 | 480k / 113 |
| aerial | 577k / 116 | 573k / 124 |
| earth-view (new) | — | 589k / 125 |
| horizon-0 / 90 / 180 / 270 | 594k / 517k / 561k / 512k | 572k / 566k / 566k / 570k |

All at 45 fps, p95 33.4 ms. One `horizon-180` run had a single 83 ms frame; two reruns were clean (33.4 ms max).

## Approach, dwell, departure (5 km in, 180 s dwell, 5 km out)

| Phase | Base: worst / mean | v2.4.14: worst / mean | v2.4.15: worst / mean | v2.4.15: fps, slow, draws max |
| --- | --- | --- | --- | --- |
| approach | 1,207k / 734k | 1,380k / 779k | 1,270k / 744k | 45, 0, 206 |
| dwell | 628k | 676k | 688k | 45, 0, 192 |
| departure | 1,192k / 709k | 1,349k / 737k | 1,314k / 720k | 45, 0, 193 |

Without street and park trees (same build otherwise): 1,246k / 719k and 1,289k / 694k.
Kit: A 36.6k (with 2,853 street trees), B near 153.2k in 16 chunks, B far 57.3k in 4 chunks, C 4.2k, D 1.0k,
streets, paving, ballast, tracks and water 39.5k. Build 796 ms, longest slice 8.5 ms. Kit 1.18 MB, 0.42 MB gzip.

## Layout (V1)

Unchanged: ring A IoU 1, ring B centroid p90 0.7 m, ring C 0, ring D 0°. Station building IoU 0.42 (terminus art next).

## What changed

1. Floating slab (depart): an OSM canopy drawn without posts. Canopies now stand on posts.
2. Ground beside the line: no grass, snow fence or rock in the city; land level with the local track height up to
   the rail bed; ballast beside and between tracks; OSM railway tracks as a track field; paving to ±104 m;
   OSM rivers and lakes; street trees; forest only in OSM parks and woods.
3. Facades: 16 window styles (bay, storey, window size, ground-floor shopfronts), a wider plaster palette, pitched
   roofs on about 6 in 10 low untagged buildings, red tile and grey slate mixed.
4. Ring B far LOD: merged block hulls beyond about 1.5 km, screen-dither crossfade at 1.3–1.7 km.
5. Trees thin out in built-up 250 m tiles 2–5 km from the stop.
