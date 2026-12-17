# Open-line scorecard v2.4.66

Seat view (Zürich HB +45 km) and the seat and left-window shots of alps, france, danube. Real WebGPU renders; classes from the object-ID mask of the same pose; photos and boxes in `docs/landscape/open-line/refs.json`.

| Class | Median level | Lowest | Baseline median |
| --- | --- | --- | --- |
| near-ground | 0 | 0 | – |
| trees | 1 | 1 | – |

| Shot | Class | Share | Level | Detail (edge ratio) | Variation (luma std ratio) | Colour distance (mean RGB) | Periodicity | Render mean RGB | Photo mean RGB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day-seat | near-ground | 19.6 % | 0 | 0.131 | 0.313 | 0.107 | 0.031 | 57,62,51 | 103,95,74 |
| seat-day-seat | trees | 24.6 % | 1 | 0.465 | 0.528 | 0.024 | 0.019 | 86,81,67 | 76,76,70 |
| alps-seat | near-ground | 23.6 % | 0 | 0.117 | 0.5 | 0.229 | 0.016 | 49,56,48 | 151,143,94 |
| alps-seat | trees | 20.2 % | 1 | 0.413 | 0.74 | 0.033 | 0.02 | 75,88,76 | 75,94,95 |
| alps-window | near-ground | 12.8 % | 0 | 0.248 | 0.705 | 0.077 | 0.037 | 95,96,84 | 151,143,94 |
| alps-window | trees | 29.4 % | 1 | 0.433 | 1.149 | 0.092 | 0.032 | 117,121,96 | 75,94,95 |
| france-seat | near-ground | 27.3 % | 3 | 0.892 | 1.017 | 0.065 | 0.05 | 67,64,53 | 107,135,88 |
| france-seat | trees | 18.8 % | 2 | 0.728 | 0.672 | 0.044 | 0.042 | 88,83,69 | 120,152,159 |
| france-window | near-ground | 12.3 % | 2 | 0.753 | 1.277 | 0.056 | 0.087 | 104,98,85 | 107,135,88 |
| france-window | trees | 26.3 % | 2 | 0.67 | 1.095 | 0.127 | 0.018 | 126,99,78 | 120,152,159 |
| danube-seat | near-ground | 24.2 % | 0 | 0.308 | 0.65 | 0.078 | 0.034 | 76,74,62 | 103,95,74 |
| danube-seat | trees | 12.5 % | 1 | 0.509 | 0.716 | 0.044 | 0.06 | 100,84,72 | 76,76,70 |
| danube-window | near-ground | 19 % | 1 | 0.48 | 1.193 | 0.02 | 0.079 | 98,94,83 | 103,95,74 |
| danube-window | trees | 31.9 % | 1 | 0.574 | 0.769 | 0.167 | 0.044 | 156,112,82 | 76,76,70 |

Levels: detail ≥ 0.35 / 0.6 / 0.8 / 0.95, variation ≥ 0.35 / 0.55 / 0.75 / 0.9, colour distance ≤ 0.24 / 0.17 / 0.11 / 0.06 for levels 1–4; periodicity ≥ 0.5 caps at 2.

![shots](./shots.webp)
