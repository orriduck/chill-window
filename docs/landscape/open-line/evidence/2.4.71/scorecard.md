# Open-line scorecard v2.4.71

Seat view (Zürich HB +45 km) and the seat and left-window shots of alps, france, danube. Real WebGPU renders; classes from the object-ID mask of the same pose; photos and boxes in `docs/landscape/open-line/refs.json`.

| Class | Median level | Lowest | Baseline median |
| --- | --- | --- | --- |
| near-ground | 1 | 0 | 0 |
| trees | 1 | 1 | 1 |

| Shot | Class | Share | Level | Detail (edge ratio) | Variation (luma std ratio) | Colour distance (mean RGB) | Periodicity | Render mean RGB | Photo mean RGB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day-seat | near-ground | 19.8 % | 0 | 0.162 | 0.363 | 0.067 | 0.067 | 75,81,57 | 103,95,74 |
| seat-day-seat | trees | 24.2 % | 1 | 0.467 | 0.502 | 0.031 | 0.028 | 89,82,65 | 76,76,70 |
| alps-seat | near-ground | 23.6 % | 0 | 0.164 | 0.56 | 0.175 | 0.026 | 66,75,53 | 151,143,94 |
| alps-seat | trees | 20.3 % | 1 | 0.429 | 0.73 | 0.034 | 0.039 | 77,89,75 | 75,94,95 |
| alps-window | near-ground | 9.2 % | 0 | 0.281 | 0.795 | 0.068 | 0.093 | 96,100,82 | 151,143,94 |
| alps-window | trees | 28.9 % | 1 | 0.451 | 1.122 | 0.095 | 0.03 | 119,122,96 | 75,94,95 |
| france-seat | near-ground | 28.6 % | 3 | 1.09 | 1.253 | 0.105 | 0.035 | 80,77,57 | 107,135,88 |
| france-seat | trees | 17.9 % | 2 | 0.787 | 0.707 | 0.051 | 0.04 | 89,86,70 | 120,152,159 |
| france-window | near-ground | 12.5 % | 4 | 0.976 | 1.282 | 0.047 | 0.04 | 108,103,85 | 107,135,88 |
| france-window | trees | 26.7 % | 2 | 0.647 | 1.125 | 0.136 | 0.022 | 128,101,81 | 120,152,159 |
| danube-seat | near-ground | 24.7 % | 1 | 0.354 | 0.564 | 0.047 | 0.025 | 88,84,64 | 103,95,74 |
| danube-seat | trees | 11.7 % | 1 | 0.507 | 0.782 | 0.058 | 0.093 | 102,88,76 | 76,76,70 |
| danube-window | near-ground | 18 % | 2 | 0.623 | 1.219 | 0.016 | 0.084 | 103,99,82 | 103,95,74 |
| danube-window | trees | 30.3 % | 1 | 0.552 | 0.797 | 0.162 | 0.019 | 155,111,80 | 76,76,70 |

Levels: detail ≥ 0.35 / 0.6 / 0.8 / 0.95, variation ≥ 0.35 / 0.55 / 0.75 / 0.9, colour distance ≤ 0.24 / 0.17 / 0.11 / 0.06 for levels 1–4; periodicity ≥ 0.5 caps at 2.

![shots](./shots.webp)

## Blind judges (three, one pass)

One shuffled pack of 7 v2.4.71 renders and 8 matched photos (`judges/key.json`).
Medians: photos ground 4, trees 4; v2.4.71 renders ground 2, trees 2 (v2.4.69 pass: renders ground 1, trees 1).
No measured dimension dropped on any shot; detail rose on france-window, danube-seat and danube-window near ground.
The pack did not hold the v2.4.69 renders side by side, so the 1 → 2 move is across two passes.
Judges still name flat ground between tufts, card-like tufts and autumn leaf cards as the main gaps.

![before (top) and after (bottom)](./before-after.webp)
