# Zürich HB surroundings, v2.4.14: evidence sheet

Before: `../../base/zurich-hb/` (v2.4.13, no kit). After: this folder. Lap 2, seed 20261213, 14:30 local, clear.
Command: `npm run verify:stations -- --station zurich-hb [--layout | --approach] --out-dir <dir>`.

## Shots (triangles / draw calls, 120-frame mean)

| Shot | Before | After | fps after |
| --- | --- | --- | --- |
| platform | 779k / 155 | 834k / 148 | 45.3 |
| arrive | 724k / 206 | 676k / 180 | 45.3 |
| depart | 558k / 146 | 559k / 126 | 45.3 |
| exterior | 481k / 111 | 514k / 104 | 45.3 |
| skyline | 570k / 150 | 617k / 143 | 45.3 |
| top-2km | 588k / 119 | 589k / 112 | 45.3 |
| aerial (new) | — | 577k / 116 | 45.2 |
| horizon-0 / 90 / 180 / 270 | 593k / 490k / 548k / 483k | 594k / 517k / 561k / 512k | 45.2–45.4 |

Every shot: p95 frame 33.4 ms (the 45 fps cap), under 850k triangles off the platform and 1.1M on it, at most 180 draws.

## Approach, dwell, departure (5 km in, 180 s dwell, 5 km out)

| Phase | Before: 120-frame worst / mean | After: 120-frame worst / mean | After: fps, slow frames, draws max |
| --- | --- | --- | --- |
| approach | 1,207k / 734k | 1,380k / 779k | 45, 0, 203 |
| dwell | 628k | 676k | 45, 0, 182 |
| departure | 1,192k / 709k | 1,349k / 737k | 45, 0, 189 |

The worst windows are at −3.2 km and +3.9 km in both runs (moving frames only; a still frame at −3.2 km renders 869k).
The kit adds its full 174k there: ring A 11.5k, ring B 129.6k, streets and paving 27.9k, rings C and D 5.2k.
First roads build (all streets, 12 m steps, 40 m paving, 3 m ring B) was 225k and 1,430k / 1,399k.
Build: 470 ms in total, longest slice 4.1 ms in the browser (budget 3 ms per frame plus one step).
Kit: 845 KB, 0.31 MB gzip, fetched once at 30 km (`/stations/zurich-hb.json?h=`), not in the boot requests.

## Layout (V1)

Ring A: 547 of 561 drawn, median IoU 1, centroid error 0. Ring B: 12,239 of 12,312, centroid p90 0.7 m, area ratio 0.97.
Ring C: footprint error 0. Ring D: bearing error 0°. Station building: IoU 0.42 (fails 0.85; terminus station art is next).

## What changed between the shots

- Streets: every drivable street within 2 km (5,754 ways, was 987), dark asphalt, above every terrain LOD.
  The old road quads faced down and were culled; now every street and paving triangle faces up (unit test).
- Ground: terrain flat at the stop height to 2.1 km (blend to 2.8 km); paved grid to 2 km (80 m cells, 40 m at the track and yard).
- Ring B: footprints simplified at 4 m (area kept 0.97).
