# Wuhu window grass recovery

On main `32cdd2ad`, holding the standby terrain refresh past the 90-frame origin deadline hid the entire active grass layer on frames 195 and 196. The first correction preserved it, but made entering new tiles slower. Reusing the same position node per vendor graph within each field buffer removed those spikes in the short replay.

## Timing

[Paired frame intervals and render durations](evidence/wuhu-grass.csv) in milliseconds. Each column pair covers frames 24–193, including the interval from frame 23 to 24. No screenshots or readbacks occurred in this window. Rates use the reciprocal mean interval between completed JavaScript render submissions. They do not measure display presentation. The short window can slightly exceed the nominal 45 Hz pacing cap.

| Run order | Variant | Submits/s | >50 ms | p99 ms | Peak ms | Median render on 12 tile changes, ms |
|---|---|---:|---:|---:|---:|---:|
| First 1 | old-main | 44.95 | 5 | 55.1 | 55.2 | 8.25 |
| First 2 | old-standalone | 41.03 | 11 | 83.2 | 88.8 | 45.20 |
| Reverse 1 | standalone | 41.57 | 10 | 76.9 | 87.2 | 40.15 |
| Reverse 2 | main | 44.85 | 1 | 49.8 | 51.9 | 8.20 |
| Reverse 3 | forced, no growth wrapper | 44.23 | 2 | 51.8 | 64.6 | 8.00 |
| Local correction | shared, this change | 45.03 | 4 | 52.9 | 53.6 | 7.95 |

The original growth wrapper repeated ten long intervals at the same positions across both orders. Eight of those ten were on 16 m camera tile changes. No growth had started yet. A nine-tile vendor sample had one position graph and one program key. Wrapping each tile produced nine keys. Sharing per source graph restored one key, kept the two buffers independent and produced identical vertex WGSL (SHA-256 `f162d67a0e42d6aa3972a8e75492e5c0fb34baff354f8715b9f56192aa4a0842`). Timestamp samples include other scene work and do not directly count driver compilations.

The corrected run had zero long intervals on tile changes. Its four long intervals fell on 34, 55, 100 and 190. Three crossed 50 ms on at least one baseline run. At 100 the baselines were 48.9 and 35.7 ms, against 53.6 ms corrected, including 8.3 ms inside render. The updated result is within observed baseline variability for this window. It is one corrected run. Asynchronous scene submissions varied, and the physical buffer index differed. Both buffers used the same world center.

## Reproduction and visual limits

- Same 2.4.226 deployment artifact, real GrassWorks, desktop Chrome 159.0.8154.113 on Apple Metal 3 WebGPU, 1280 × 800, DPR 1, MSAA 4, FXAA and post-processing enabled. Only the grass module changed between variants. Muted lounge window seat 2, reversed consist, yaw −40°, FOV 54°, clear 14:30, terrain seed 20261213. Start at route distance 12648365 m, prior origin at 12648075.360742148 m. Replay the same recorded camera, distance and simulation steps. The gate started at 105, refresh was requested at 127, and the final timed frame was the 89th pending tick.
- The visual evidence comes from the earlier main and standalone runs. Release the held refresh after 202. With the grass layer toggled off, 195/196 showed zero changed pixels on main and 9,048/6,818 on standalone at channel differences above 2/255. Isolating individual blades produced no measurable contribution from 10371 on 210–212 and a small one on 221–222. All three tracked roots were behind the cabin panel at 223. Zero difference alone cannot distinguish occlusion from subpixel coverage.
- The final change only reuses the node graph. There was no new pixel capture, late-window timing, rear-seat run or production check. Old spikes at 201, 231 and 246 also coincided with tile changes. The correction was timed only through 193. Growth still binds two additional textures and has four additional static vertex sample sites during recovery.
