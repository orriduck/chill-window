# port-cartier-sept-iles

Pass-1 is strict. Checks, suspect windows and current P0/P1 blockers cover the **whole leg**; the comparison table uses the requested range.

| Level | At ca4a21162738c76740579660832e567374ec07db | Now | Added | Worsened | Gone |
| --- | ---: | ---: | ---: | ---: | ---: |
| P0 | 1 | 0 | 0 | 0 | 1 |
| P1 | 2 | 0 | 0 | 0 | 2 |
| P2 | 158 | 120 | 5 | 58 | 43 |

- **P0**: It stops the ride or fills the picture: something in the train or over a rail, a hole in the land, or a broken thing as large as a fist at arm's length. Never merge.
- **P1**: A rider sees that it is wrong, from the seat or from the camera outside, without a search. Fix it before the line opens.
- **P2**: Small, far away, or behind a hill. A later pass may fix it.

A **needs-review** row keeps its measured level: a possible false positive is not a P2 waiver. Current P0/P1 and any worsening block this run, even with --base.

## Checks of the whole line

- All pass.
- Warning: [Station bearings] port-cartier: track axis (118.5°) is within 6.4° of perpendicular to route chord (34.9°) — chord dot-product flips risk 180° reversal; verify against traced rail & satellite
- Warning: [Terrain voids/grade] 13 steep height jump(s) (> 120 m, max 154.5 m) in scape.ts
- Warning: [Windowed suspects] Highway cls1 over (13.13 ± 0.5 km, 1x): 2 suspect(s) [highway-uneven:2]

## Full-leg suspect windows

| Window | Range (km) | Total | High-severity |
| --- | --- | ---: | ---: |
| Departure (0–5 km) | 0–5 | 0 | 0 |
| Arrival (34.7–39.7 km) | 34.67–39.67 | 0 | 0 |
| Highway cls1 over (13.13 ± 0.5 km, 1x) | 12.63–13.63 | 2 | 0 |

## Kinds (P0 / P1 / P2)

| Kind | At ca4a21162738c76740579660832e567374ec07db | Now |
| --- | ---: | ---: |
| highway-uneven | 0 / 0 / 6 | 0 / 0 / 5 |
| streets-collide | 0 / 0 / 5 | 0 / 0 / 2 |
| ground-wrong | 0 / 0 / 89 | 0 / 0 / 70 |
| ground-blank | 0 / 0 / 38 | 0 / 0 / 37 |
| ground-grass-on-road | 0 / 0 / 17 | 0 / 0 / 6 |
| street-in-air | 1 / 0 / 0 | 0 / 0 / 0 |
| street-gap | 0 / 2 / 1 | 0 / 0 / 0 |
| street-too-steep | 0 / 0 / 1 | 0 / 0 / 0 |
| street-under-land | 0 / 0 / 1 | 0 / 0 / 0 |

## Worsened places

- **P2 → P2**, size 9.31347531632167 → 10.175131517675226: highway-uneven, km 13.19, 37 m left (size)
- **P2 → P2**, size 6.66398337689037 → 6.663983376890428: highway-uneven, km 7.62, 78 m right (size)
- **P2 → P2**, size 7.924882362865277 → 7.924882362865304: highway-uneven, km 7.91, 225 m right (size)
- **P2 → P2**, size 0.442835889790274 → 0.445416244860283: streets-collide, km 23.05, 439 m left (size)
- **P2 → P2**, size 0.37330962744255203 → 0.37366765136194147: streets-collide, km 23.15, 361 m left (size)
- **P2 → P2**, size 144 → 153: ground-blank, km 13.01, 251 m left (size)
- **P2 → P2**, size 61 → 63: ground-blank, km 12.97, 60 m left (size)
- **P2 → P2**, size 90 → 97: ground-blank, km 12.97, 209 m left (size)
- **P2 → P2**, size 3186 → 3200: ground-wrong, km 19.50, 1 m left (size)
- **P2 → P2**, size 3071 → 3074: ground-wrong, km 22.41, 3 m right (size)
- **P2 → P2**, size 90 → 92: ground-wrong, km 39.61, 60 m left (size)
- **P2 → P2**, size 81 → 83: ground-grass-on-road, km 20.26, 21 m left (size)
- **P2 → P2**, size 2549 → 2552: ground-wrong, km 12.97, 4 m right (size)
- **P2 → P2**, size 34272 → 34360: ground-wrong, km 13.25, 161 m right (size)
- **P2 → P2**, size 126 → 133: ground-blank, km 13.04, 252 m left (size)
- **P2 → P2**, size 500 → 506: ground-wrong, km 39.86, 71 m left (size)
- **P2 → P2**, size 198 → 200: ground-grass-on-road, km 20.81, 235 m left (size)
- **P2 → P2**, size 3434 → 3443: ground-wrong, km 21.92, 5 m right (size)
- **P2 → P2**, size 1037 → 1042: ground-wrong, km 21.53, 5 m right (size)
- **P2 → P2**, size 965 → 986: ground-wrong, km 39.81, 50 m left (size)
- **P2 → P2**, size 945 → 952: ground-wrong, km 13.19, 3 m right (size)
- **P2 → P2**, size 1278 → 1323: ground-wrong, km 19.96, 35 m right (size)
- **P2 → P2**, size 68 → 70: ground-wrong, km 21.78, 1 m right (size)
- **P2 → P2**, size 785 → 801: ground-wrong, km 13.18, 10 m left (size)
- **P2 → P2**, size 90 → 97: ground-wrong, km 20.41, 1 m right (size)
- **P2 → P2**, size 119 → 122: ground-blank, km 13.20, 3 m left (size)
- **P2 → P2**, size 335 → 344: ground-blank, km 13.07, 252 m left (size)
- **P2 → P2**, size 68 → 72: ground-wrong, km 21.67, 4 m right (size)
- **P2 → P2**, size 113 → 117: ground-grass-on-road, km 39.82, 289 m right (size)
- **P2 → P2**, size 648 → 680: ground-blank, km 20.42, 146 m right (size)
- **P2 → P2**, size 167 → 171: ground-blank, km 20.95, 238 m left (size)
- **P2 → P2**, size 28616 → 28670: ground-wrong, km 12.95, 74 m left (size)
- **P2 → P2**, size 92 → 135: ground-wrong, km 39.91, 127 m right (size)
- **P2 → P2**, size 286 → 306: ground-blank, km 19.98, 275 m left (size)
- **P2 → P2**, size 97 → 101: ground-blank, km 12.99, 8 m right (size)
- **P2 → P2**, size 218 → 263: ground-wrong, km 20.86, 99 m right (size)
- **P2 → P2**, size 1175 → 1197: ground-wrong, km 20.61, 275 m right (size)
- **P2 → P2**, size 3398 → 3539: ground-wrong, km 19.74, 233 m left (size)
- **P2 → P2**, size 223 → 241: ground-wrong, km 20.87, 109 m right (size)
- **P2 → P2**, size 234 → 295: ground-wrong, km 21.01, 142 m left (size)
- **P2 → P2**, size 63 → 70: ground-wrong, km 20.20, 3 m right (size)
- **P2 → P2**, size 743 → 761: ground-wrong, km 23.32, 4 m right (size)
- **P2 → P2**, size 63 → 90: ground-blank, km 20.93, 201 m left (size)
- **P2 → P2**, size 205 → 308: ground-wrong, km 20.99, 138 m left (size)
- **P2 → P2**, size 68 → 126: ground-blank, km 12.96, 143 m left (size)
- **P2 → P2**, size 140 → 194: ground-blank, km 20.00, 284 m left (size)
- **P2 → P2**, size 108 → 2403: ground-wrong, km 22.55, 51 m left (size)
- **P2 → P2**, size 131 → 173: ground-blank, km 13.05, 3 m left (size)
- **P2 → P2**, size 70 → 122: ground-wrong, km 20.78, 81 m right (size)
- **P2 → P2**, size 155 → 281: ground-blank, km 19.73, 262 m left (size)
- **P2 → P2**, size 68 → 686: ground-wrong, km 39.43, 276 m right (size)
- **P2 → P2**, size 88 → 576: ground-wrong, km 39.40, 19 m left (size)
- **P2 → P2**, size 227 → 992: ground-wrong, km 39.40, 40 m left (size)
- **P2 → P2**, size 232 → 252: ground-wrong, km 20.74, 217 m right (size)
- **P2 → P2**, size 209 → 1094: ground-wrong, km 20.64, 272 m right (size)
- **P2 → P2**, size 2621 → 4343: ground-wrong, km 13.17, 270 m left (size)
- **P2 → P2**, size 68 → 97: ground-blank, km 13.03, 243 m left (size)
- **P2 → P2**, size 5834 → 7319: ground-wrong, km 39.69, 62 m right (size)

## Current places to fix or review (whole leg)

None.
