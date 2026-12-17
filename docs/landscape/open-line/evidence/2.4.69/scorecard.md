# Open-line scorecard v2.4.69

Seat view (Zürich HB +45 km) and the seat and left-window shots of alps, france, danube. Real WebGPU renders; classes from the object-ID mask of the same pose; photos and boxes in `docs/landscape/open-line/refs.json`.

| Class | Median level | Lowest | Baseline median |
| --- | --- | --- | --- |
| near-ground | 0 | 0 | 0 |
| trees | 1 | 1 | 1 |

| Shot | Class | Share | Level | Detail (edge ratio) | Variation (luma std ratio) | Colour distance (mean RGB) | Periodicity | Render mean RGB | Photo mean RGB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day-seat | near-ground | 19.7 % | 0 | 0.177 | 0.364 | 0.065 | 0.063 | 75,81,56 | 103,95,74 |
| seat-day-seat | trees | 24.3 % | 1 | 0.457 | 0.504 | 0.029 | 0.023 | 88,81,65 | 76,76,70 |
| alps-seat | near-ground | 23.5 % | 0 | 0.155 | 0.556 | 0.175 | 0.023 | 66,75,53 | 151,143,94 |
| alps-seat | trees | 20.2 % | 1 | 0.424 | 0.732 | 0.034 | 0.031 | 76,89,75 | 75,94,95 |
| alps-window | near-ground | 13.3 % | 0 | 0.21 | 0.711 | 0.064 | 0.075 | 99,103,85 | 151,143,94 |
| alps-window | trees | 29.1 % | 1 | 0.448 | 1.117 | 0.095 | 0.033 | 119,122,96 | 75,94,95 |
| france-seat | near-ground | 28.2 % | 3 | 0.97 | 1.175 | 0.106 | 0.014 | 80,77,58 | 107,135,88 |
| france-seat | trees | 18.1 % | 2 | 0.762 | 0.697 | 0.048 | 0.04 | 89,85,69 | 120,152,159 |
| france-window | near-ground | 12.3 % | 2 | 0.741 | 1.304 | 0.044 | 0.053 | 109,105,86 | 107,135,88 |
| france-window | trees | 26 % | 2 | 0.667 | 1.086 | 0.124 | 0.021 | 126,98,77 | 120,152,159 |
| danube-seat | near-ground | 24.6 % | 0 | 0.315 | 0.562 | 0.047 | 0.021 | 87,84,65 | 103,95,74 |
| danube-seat | trees | 11.7 % | 1 | 0.499 | 0.781 | 0.058 | 0.11 | 102,88,76 | 76,76,70 |
| danube-window | near-ground | 17.6 % | 1 | 0.529 | 1.28 | 0.016 | 0.086 | 103,99,82 | 103,95,74 |
| danube-window | trees | 30.2 % | 1 | 0.567 | 0.77 | 0.159 | 0.026 | 154,110,80 | 76,76,70 |

Levels: detail ≥ 0.35 / 0.6 / 0.8 / 0.95, variation ≥ 0.35 / 0.55 / 0.75 / 0.9, colour distance ≤ 0.24 / 0.17 / 0.11 / 0.06 for levels 1–4; periodicity ≥ 0.5 caps at 2.

![shots](./shots.webp)

## Blind judges (three, one pass)

One shuffled pack of 7 v2.4.66 renders, 7 v2.4.69 renders and 6 matched photos (`judges/key.json`).
Medians: photos ground 4, trees 4; v2.4.66 renders ground 1, trees 1; v2.4.69 renders ground 1, trees 1.
No shot dropped on either class. The judges see the change as too small to move a level.

![before (left) and after (right)](./before-after.webp)
