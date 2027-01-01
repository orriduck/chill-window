# baie-comeau-port-cartier

Pass-1 is strict. Checks, suspect windows and current P0/P1 blockers cover the **whole leg**; the comparison table uses the requested range.

| Level | At origin/main | Now | Added | Worsened | Gone |
| --- | ---: | ---: | ---: | ---: | ---: |
| P0 | 0 | 0 | 0 | 0 | 0 |
| P1 | 0 | 0 | 0 | 0 | 0 |
| P2 | 8 | 8 | 0 | 0 | 0 |

- **P0**: It stops the ride or fills the picture: something in the train or over a rail, a hole in the land, or a broken thing as large as a fist at arm's length. Never merge.
- **P1**: A rider sees that it is wrong, from the seat or from the camera outside, without a search. Fix it before the line opens.
- **P2**: Small, far away, or behind a hill. A later pass may fix it.

A **needs-review** row keeps its measured level: a possible false positive is not a P2 waiver. Current P0/P1 and any worsening block this run, even with --base.

## Checks of the whole line

- All pass.
- Warning: [Station bearings] port-cartier: track axis (118.5°) is within 6.4° of perpendicular to route chord (34.9°) — chord dot-product flips risk 180° reversal; verify against traced rail & satellite
- Warning: [Terrain voids/grade] 24 steep height jump(s) (> 120 m, max 216.5 m) in scape.ts

## Full-leg suspect windows

| Window | Range (km) | Total | High-severity |
| --- | --- | ---: | ---: |
| Departure (0–5 km) | 0–5 | 0 | 0 |
| Arrival (140.9–145.9 km) | 140.9–145.9 | 0 | 0 |

## Kinds (P0 / P1 / P2)

| Kind | At origin/main | Now |
| --- | ---: | ---: |
| highway-uneven | 0 / 0 / 6 | 0 / 0 / 6 |
| streets-collide | 0 / 0 / 1 | 0 / 0 / 1 |
| street-too-steep | 0 / 0 / 1 | 0 / 0 / 1 |

## Worsened places

None.

## Current places to fix or review (whole leg)

None.
