# Causes ranked by frame share × gap (v2.4.57)

Rule: start each round with the change that covers the largest share of the frame. Rank = route share × points lost (gap to 3).
Shares come from an object-ID render of the seat view (`npm run score:frame-share`, classes in `src/core/frameClasses.ts`).
Seat view: zurich-hb +45 km (train seat-day pose). Route: the left-window shot of 10 regions (alps, danube, france, britain, jiangnan, hexi-desert, kazakh-steppe, great-plains, california-sierra, subarctic-wild).
Causes come from the newest committed scorecard of the train and of each station (train v2.4.57, zurich-hb v2.4.52, basel-sbb v2.4.48); judged dimensions without a measured cause get one cause per class the judges name.
Left out as stale (more than 20 versions old): shanghai-hongqiao v2.4.15.

## Ranked causes

| # | Rank | Route share | Seat share | Gap | Classes | Scorecard | Dimension | Cause |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0.533 | 53.3 % | 52.5 % | 1 | glass | train v2.4.57 | fidelity/detail/richness/material | judges name glass in 20 note clauses, e.g. "seat-dusk: the glass shows almost no cabin reflection" |
| 2 | 0.439 | 43.9 % | 45.5 % | 1 | far-terrain, near-ground, track, trees, buildings, roads, water, station | zurich-hb v2.4.52 | fidelity | colour palette distance to matched photos 0.47 (≤ 0.30 to pass) |
| 3 | 0.307 | 30.7 % | 31.6 % | 1 | cabin-shell | train v2.4.57 | fidelity/detail/richness/material | judges name cabin-shell in 9 note clauses, e.g. "table: wall are flat untextured grey" |
| 4 | 0.106 | 10.6 % | 10.6 % | 1 | seats | train v2.4.57 | fidelity/detail/richness/material | judges name seats in 6 note clauses, e.g. "aisle: A: seat shells are plain white plastic blocks without the wood laminate" |
| 5 | 0.086 | 8.6 % | 8.5 % | 1 | table-props | train v2.4.57 | fidelity/detail/richness/material | judges name table-props in 15 note clauses, e.g. "seat-dusk: the kettle is a blobby dark shape" |
| 6 | 0.035 | 3.5 % | 3.7 % | 1 | window-frame | train v2.4.57 | fidelity/detail/richness/material | judges name window-frame in 12 note clauses, e.g. "seat-dusk: Dusk seat view: window surround" |
| 7 | 0 | 0 % | 0 % | 3 | roads | basel-sbb v2.4.48 | roads | traffic signals missing at signalised junctions (scene 0 signals): 0 % present of 58 in OSM |
| 8 | 0 | 0 % | 0 % | 2 | roads | basel-sbb v2.4.48 | roads | road widths within 500 m 53.12 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median |
| 9 | 0 | 0 % | 0 % | 2 | roads | basel-sbb v2.4.48 | roads | junctions not one surface within 500 m: 49.49 % of 99 simple junctions (notched corners, missing junction fill 47.47 %; markings running through 16.16 %) |
| 10 | 0 | 0 % | 0 % | 2 | roads | zurich-hb v2.4.52 | roads | junctions not one surface within 500 m: 39.81 % of 103 simple junctions (notched corners, missing junction fill 32.04 %; markings running through 17.48 %) |
| 11 | 0 | 0 % | 0 % | 2 | roads | zurich-hb v2.4.52 | roads | patchy road pieces within 2000 m: 190 gaps where OSM is continuous (4 on bridges; 0.74 per km, 380 dangling ends) |
| 12 | 0 | 0 % | 0 % | 1 | train-exterior | train v2.4.57 | fidelity/detail/richness/material | judges name train-exterior in 87 note clauses, e.g. "bogie: A: windows are blurry grey smudges with no reflection" |
| 13 | 0 | 0 % | 0 % | 1 | station | basel-sbb v2.4.48 | fidelity | station building footprint IoU 0.24 against OSM (pass ≥ 0.85) |
| 14 | 0 | 0 % | 0 % | 1 | roads | basel-sbb v2.4.48 | roads | painted crossings within 500 m: 64 % present of 97 in OSM |
| 15 | 0 | 0 % | 0 % | 1 | buildings | basel-sbb v2.4.48 | richness | only 4 colour bins hold ≥ 1 % of the buildings in view |
| 16 | 0 | 0 % | 0 % | 1 | roads | zurich-hb v2.4.52 | roads | painted crossings within 500 m: 72 % present of 74 in OSM |
| 17 | 0 | 0 % | 0 % | 1 | roads | zurich-hb v2.4.52 | roads | road widths within 500 m 25.78 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median |
| 18 | 0 | 0 % | 0 % | 1 | roads | zurich-hb v2.4.52 | roads | road widths within 2000 m 25.25 % off the OSM width (tagged, lanes × 3.25 m or class) per way, median |
| 19 | 0 | 0 % | 0 % | 1 | roads | zurich-hb v2.4.52 | roads | road centrelines within 2000 m sit 4.86 m (p90) off OSM (limit 4 m) |
| 20 | 0 | 0 % | 0 % | 1 | roads | basel-sbb v2.4.48 | roads | road centrelines within 500 m sit 4.62 m (p90) off OSM (limit 4 m) |

7 more causes rank lower (route share × gap ≤ 0).

No scorecard names a cause for near-ground (28.9 % of the route frame), trees (14.5 % of the route frame) (only whole-frame colour causes touch them): score the open line before ranking them.

## Frame share per class

| Class | Route mean | Seat view | alps | danube | france | britain | jiangnan | hexi-desert | kazakh-steppe | great-plains | california-sierra | subarctic-wild |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| glass | 53.3 % | 52.5 % | 53.8 % | 53.2 % | 53 % | 53.2 % | 53.6 % | 53.5 % | 52.9 % | 53.5 % | 53 % | 53.5 % |
| cabin-shell | 30.7 % | 31.6 % | 30.3 % | 31.1 % | 30.8 % | 31 % | 30.2 % | 30.4 % | 30.9 % | 30.4 % | 31.5 % | 30.7 % |
| near-ground | 28.9 % | 18.9 % | 25.7 % | 22 % | 28.9 % | 46.4 % | 21.9 % | 31.4 % | 32.8 % | 36.1 % | 20.2 % | 23.9 % |
| trees | 14.5 % | 26.2 % | 20.6 % | 17 % | 17.3 % | 0 % | 10.4 % | 15.5 % | 6.9 % | 10.2 % | 25.7 % | 21.6 % |
| seats | 10.6 % | 10.6 % | 10.6 % | 10.5 % | 10.7 % | 10.6 % | 10.6 % | 10.6 % | 10.7 % | 10.6 % | 10.5 % | 10.6 % |
| table-props | 8.6 % | 8.5 % | 8.6 % | 8.3 % | 8.7 % | 8.4 % | 8.8 % | 8.7 % | 8.7 % | 8.6 % | 8.3 % | 8.5 % |
| window-frame | 3.5 % | 3.7 % | 3.4 % | 3.6 % | 3.5 % | 3.5 % | 3.4 % | 3.4 % | 3.5 % | 3.4 % | 3.7 % | 3.5 % |
| sky | 2.7 % | 0.2 % | 0.5 % | 7.1 % | 0 % | 0 % | 11.1 % | 0 % | 6.4 % | 0.6 % | 0 % | 0.9 % |
| far-terrain | 0.3 % | 0.4 % | 0 % | 0.2 % | 0 % | 0 % | 3.2 % | 0 % | 0 % | 0 % | 0 % | 0 % |
| track | 0.2 % | 0 % | 0.4 % | 0.2 % | 0.1 % | 0 % | 0.4 % | 0 % | 0 % | 0 % | 0 % | 0.4 % |
| buildings | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % |
| roads | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % |
| water | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % |
| station | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % |
| train-exterior | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % | 0 % |

`glass` is the part of the frame seen through glass (it overlaps the outdoor classes); the other classes sum to 100 %.

![masks](./route-masks.webp)
