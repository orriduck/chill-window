# Open-line scorecard v2.4.80

Seat view (Zürich HB +45 km) and the seat and left-window shots of alps, france, danube. Real WebGPU renders; classes from the object-ID mask of the same pose; photos and boxes in `docs/landscape/open-line/refs.json`.

| Class | Median level | Lowest | Baseline median |
| --- | --- | --- | --- |
| near-ground | 1 | 0 | – |
| trees | 2 | 2 | – |

| Shot | Class | Share | Level | Detail (edge ratio) | Variation (luma std ratio) | Colour distance (mean RGB) | Periodicity | Render mean RGB | Photo mean RGB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day-seat | near-ground | 19.2 % | 0 | 0.236 | 0.472 | 0.086 | 0.064 | 63,69,48 | 103,95,74 |
| seat-day-seat | trees | 24.9 % | 2 | 0.674 | 0.746 | 0.046 | 0.016 | 37,58,34 | 76,76,70 |
| alps-seat | near-ground | 22.3 % | 0 | 0.256 | 0.544 | 0.218 | 0.035 | 56,63,42 | 151,143,94 |
| alps-seat | trees | 21.1 % | 2 | 0.648 | 0.791 | 0.144 | 0.02 | 34,51,40 | 75,94,95 |
| alps-window | near-ground | 8.1 % | 1 | 0.422 | 0.86 | 0.183 | 0.037 | 62,70,56 | 151,143,94 |
| alps-window | trees | 31.7 % | 2 | 0.618 | 1.116 | 0.149 | 0.013 | 33,50,38 | 75,94,95 |
| france-seat | near-ground | 26.1 % | 3 | 0.934 | 1.036 | 0.076 | 0.027 | 72,70,50 | 107,135,88 |
| france-seat | trees | 20.3 % | 3 | 0.847 | 0.762 | 0.08 | 0.017 | 46,60,39 | 120,152,159 |
| france-window | near-ground | 11.8 % | 3 | 0.892 | 1.124 | 0.105 | 0.058 | 91,89,70 | 107,135,88 |
| france-window | trees | 26.9 % | 3 | 0.881 | 1.343 | 0.026 | 0.023 | 57,74,55 | 120,152,159 |
| danube-seat | near-ground | 23.9 % | 1 | 0.515 | 0.713 | 0.071 | 0.037 | 79,81,58 | 103,95,74 |
| danube-seat | trees | 13.3 % | 3 | 0.807 | 1.059 | 0.038 | 0.055 | 63,82,60 | 76,76,70 |
| danube-window | near-ground | 15.3 % | 1 | 0.483 | 1.384 | 0.132 | 0.054 | 59,61,51 | 103,95,74 |
| danube-window | trees | 32 % | 2 | 0.648 | 0.974 | 0.119 | 0.013 | 37,57,37 | 76,76,70 |

Levels: detail ≥ 0.35 / 0.6 / 0.8 / 0.95, variation ≥ 0.35 / 0.55 / 0.75 / 0.9, colour distance ≤ 0.24 / 0.17 / 0.11 / 0.06 for levels 1–4; periodicity ≥ 0.5 caps at 2.

![shots](./shots.webp)
