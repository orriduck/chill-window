# Open-line scorecard v2.4.72

Seat view (Zürich HB +45 km) and the seat and left-window shots of alps, france, danube. Real WebGPU renders; classes from the object-ID mask of the same pose; photos and boxes in `docs/landscape/open-line/refs.json`.

| Class | Median level | Lowest | Baseline median |
| --- | --- | --- | --- |
| near-ground | 0 | 0 | 1 |
| trees | 1 | 1 | 1 |

| Shot | Class | Share | Level | Detail (edge ratio) | Variation (luma std ratio) | Colour distance (mean RGB) | Periodicity | Render mean RGB | Photo mean RGB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day-seat | near-ground | 19.7 % | 0 | 0.235 | 0.381 | 0.081 | 0.038 | 67,72,51 | 103,95,74 |
| seat-day-seat | trees | 24.2 % | 1 | 0.453 | 0.514 | 0.027 | 0.019 | 87,81,65 | 76,76,70 |
| alps-seat | near-ground | 21.8 % | 0 | 0.217 | 0.516 | 0.207 | – | 58,65,47 | 151,143,94 |
| alps-seat | trees | 19.8 % | 1 | 0.43 | 0.775 | 0.034 | 0.017 | 75,88,75 | 75,94,95 |
| alps-window | near-ground | 9.3 % | 0 | 0.292 | 0.704 | 0.112 | 0.078 | 83,88,71 | 151,143,94 |
| alps-window | trees | 28.7 % | 1 | 0.447 | 1.116 | 0.093 | 0.026 | 119,121,95 | 75,94,95 |
| france-seat | near-ground | 28.2 % | 3 | 0.994 | 1.217 | 0.081 | 0.023 | 72,71,53 | 107,135,88 |
| france-seat | trees | 18.1 % | 2 | 0.76 | 0.713 | 0.044 | 0.039 | 88,84,68 | 120,152,159 |
| france-window | near-ground | 12 % | 2 | 0.747 | 0.979 | 0.102 | 0.075 | 92,89,71 | 107,135,88 |
| france-window | trees | 26.9 % | 2 | 0.631 | 1.12 | 0.133 | 0.022 | 127,101,80 | 120,152,159 |
| danube-seat | near-ground | 24.9 % | 0 | 0.313 | 0.635 | 0.064 | 0.026 | 82,80,61 | 103,95,74 |
| danube-seat | trees | 11.3 % | 1 | 0.522 | 0.764 | 0.056 | 0.191 | 103,87,75 | 76,76,70 |
| danube-window | near-ground | 17.6 % | 1 | 0.46 | 1.06 | 0.048 | 0.094 | 86,82,67 | 103,95,74 |
| danube-window | trees | 30.6 % | 1 | 0.55 | 0.784 | 0.157 | 0.033 | 154,109,79 | 76,76,70 |

Levels: detail ≥ 0.35 / 0.6 / 0.8 / 0.95, variation ≥ 0.35 / 0.55 / 0.75 / 0.9, colour distance ≤ 0.24 / 0.17 / 0.11 / 0.06 for levels 1–4; periodicity ≥ 0.5 caps at 2.

![before / after (top: main, bottom: this change)](./before-after.webp)
