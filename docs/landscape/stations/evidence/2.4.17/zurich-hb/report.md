# Zürich HB street trees, 60 km/h station zone, closed horizon ring, v2.4.17: evidence sheet

Before: `../../2.4.15/zurich-hb/` (scorer baseline) and origin/main 2.4.16. After: this folder.

## Street trees

`street-trees-before-after.webp`: the green octahedra are now a round-crown linden with a trunk (near GLB, mid
crossed cards with trunks, far impostors), placed through `ForestLodSystem` from the kit's street-tree points.
Shots: arrive 677k / 186 draws, depart 571k / 135, aerial 563k / 121; all at 45 fps.

## Station speed zone

`approach-speed.webp`: speed against distance. The train brakes smoothly from line speed 10 km out, holds 60 km/h
from 5 km to normal braking, and mirrors that on departure. `stationSpeedZone.test.ts` checks the curve.

| Approach/departure run, 120-frame worst | approach | departure |
| --- | --- | --- |
| base (no kit) | 1,207k | 1,192k |
| PR 235 (2.4.15) | 1,270k | 1,314k |
| this PR, 10 km run | 1,263k | 1,303k |
| this PR, scorer run (5 km) | 1,222k | 1,375k |

The worst windows line up with the passing train (`PassingTrainSystem`, every 35–50 s): each pass adds about
450k triangles for 14 s at line speed and 22 s at 60 km/h. The slower zone makes each pass stay longer on screen.

## Horizon ring

- `horizon-360-strip.webp`: the scorer's 12-heading sweep, 25 m above the stop; top row render, bottom row
  band-only mask. Labels are frame-centre compass headings.
- `horizon-seams.webp`: the seam directions: the two edges of the Zürich skyline arc (178°, 195°), the lake
  direction (164°) and the one overshoot bin (298°, a near tower in the panorama).
- `city-ring-texture.webp`: the 4096 × 128 city ring painted from the station card (ring C/D buildings, towers,
  landmarks, OSM terrain silhouette). It wraps with no seam.
- `horizon-before-after.webp`: `verify:horizon` frames, main against this PR. On main 64 of 80 frames failed the
  full-ring check (no band at stations outside jiangnan); this PR passes all 80.

Sweep: band 98.9 % of bearings, open-sky gap 0.56 % (one 2° bin at 230° where OSM has a 7.5° spike), floating 0,
overshoot 1.1 %, holes 0, band profile 0.45° RMS from OSM (2.4.15: 10.8°).

## Scorecard (`score/`)

| Dimension | 2.4.15 | 2.4.17 |
| --- | --- | --- |
| fidelity | 1 | 1 |
| detail | 1 | 1 |
| richness | 1 | 1 |
| material | 1 | 1 |
| completeness | 0 | 2 |
| stability | 3 | 3 |
| performance | 2 | 2 |

No dimension drops. Completeness: measured 4, judges 1.92 (2.4.15: 1.42). All three judges named the jagged grey
alpine mountain behind the city (generic `alpine` relief from `UnifiedWorldSurface.ts`, already in 2.4.15) and the
untextured facades. Both are the next PR's targets.
