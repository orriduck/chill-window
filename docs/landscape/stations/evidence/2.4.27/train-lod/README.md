# Train LOD fix (v2.4.27): evidence

Each image shows v2.4.26 on the left and v2.4.27 on the right. Both builds ran in headless Chrome with WebGPU on an Apple GPU. The player's train views are taken 6 km past Zurich HB. The passing train views are taken at Zurich HB, with the lead car spawned at 30, 100, 200 or 400 m from a trackside camera.

## Cars drawn as box proxies in v2.4.26 (`lod-counts-before.json`)

| View | Player coaches as boxes (of 14) | Car 07 box group | Passing cars as boxes (of 9) |
|---|---|---|---|
| exterior front/back/whole, orbit (day and night) | 13 | yes | n/a |
| exterior mid | 6 | yes | n/a |
| exterior along the train | 11 | yes | n/a |
| passing train, lead car 30 / 100 / 200 / 400 m | n/a | n/a | 5 / 8 / 9 / 9 |

In v2.4.27 no box proxies exist in the code, so every count is 0.

## Zurich approach and departure (45 fps cap, dwell 30 s, passing train on)

| Phase | v2.4.26 worst120 tris | v2.4.27 worst120 tris | Change | fps (both) | p95 / max ms, v2.4.26 → v2.4.27 |
|---|---|---|---|---|---|
| approach | 909,016 | 1,101,713 | +21% | 45 | 33.4 / 300 → 33.4 / 33.5 |
| dwell | 717,190 | 717,190 | 0% | 45 | 33.4 / 33.5 → same |
| depart | 1,109,201 | 1,280,541 | +15% | 45 | 33.4 / 33.5 → same |

v2.4.26 already fails the 850k worst120 limit in approach and depart.

## Shot pack, uncapped (two runs each, mean triangles, avg frame ms)

| Shot | v2.4.26 tris | v2.4.27 tris | v2.4.26 draws | v2.4.27 draws | v2.4.26 avg ms | v2.4.27 avg ms |
|---|---|---|---|---|---|---|
| platform | 819k | 1,953k | 157 | 166 | 2.48 / 2.51 | 2.48 / 2.45 |
| exterior (155 m) | 584k | 1,295k | 115 | 132 | 2.19 / 2.24 | 2.22 / 2.31 |
| aerial (700 m) | 609k | 2,029k | 126 | 151 | 2.27 / 2.11 | 2.24 / 2.28 |
