# Jiangnan (pilot region)

Stations 61–66: Wuhu, Hangzhou East, Shanghai Hongqiao, Suzhou North, Changzhou North, Nanjing South.
Busiest hub for the shot pack and the soak: Shanghai Hongqiao. Plan: [`../LANDSCAPE_PLAN.md`](../LANDSCAPE_PLAN.md).

Status: phase 0. The region still uses the current (generic) look. The shots below are the "before"
baseline that phase 1 must beat.

## Must read as

1. White plastered walls with dark grey tile roofs and curved ridge ends, in small clusters.
2. Water next to the houses: canals, ponds and stone bridges, not open forest.
3. Flat, small paddies and fields in a fine grid, with no hills near the track.
4. High-speed line on long concrete box-girder viaducts with HSR masts.
5. Tower clusters on the horizon near the hubs (Shanghai, Hangzhou, Nanjing), not alpine ridges.

## Reference links (links only; no copied photos)

| Subject | Source | Licence |
| --- | --- | --- |
| Region overview | [Commons: Jiangnan](https://commons.wikimedia.org/wiki/Category:Jiangnan) | Per file (mostly CC BY-SA) |
| Water towns | [Commons: Tongli](https://commons.wikimedia.org/wiki/Category:Tongli), [Commons: Xitang](https://commons.wikimedia.org/wiki/Category:Xitang) | Per file |
| Canals | [Commons: Grand Canal (China)](https://commons.wikimedia.org/wiki/Category:Grand_Canal_(China)) | Per file |
| Lakes | [Commons: Lake Tai](https://commons.wikimedia.org/wiki/Category:Lake_Tai) | Per file |
| Paddies | [Commons: Paddy fields in China](https://commons.wikimedia.org/wiki/Category:Paddy_fields_in_China) | Per file |
| Gardens and wall/roof detail | [Commons: Classical Gardens of Suzhou](https://commons.wikimedia.org/wiki/Category:Classical_Gardens_of_Suzhou) | Per file |
| HSR viaduct | [Commons: Danyang–Kunshan Grand Bridge](https://commons.wikimedia.org/wiki/Category:Danyang–Kunshan_Grand_Bridge), [Commons: Beijing–Shanghai HSR](https://commons.wikimedia.org/wiki/Category:Beijing-Shanghai_High-Speed_Railway), [Commons: Shanghai–Hangzhou HSR](https://commons.wikimedia.org/wiki/Category:Shanghai-Hangzhou_High-Speed_Railway) | Per file |
| Hubs | [Shanghai Hongqiao](https://commons.wikimedia.org/wiki/Category:Shanghai_Hongqiao_Railway_Station), [Hangzhou East](https://commons.wikimedia.org/wiki/Category:Hangzhou_East_Railway_Station), [Nanjing South](https://commons.wikimedia.org/wiki/Category:Nanjing_South_Railway_Station), [Suzhou North](https://commons.wikimedia.org/wiki/Category:Suzhou_North_Railway_Station) | Per file |
| Skyline shapes | [Commons: Lujiazui](https://commons.wikimedia.org/wiki/Category:Lujiazui) (reference); building footprints and heights from [OpenStreetMap](https://www.openstreetmap.org/copyright) | Commons per file; OSM [ODbL](https://opendatacommons.org/licenses/odbl/) |

Rules (plan section 6, decision 5): street and map imagery is reference only; never copy Google Street
View or Google Maps imagery into a texture ([terms](https://www.google.com/help/terms_maps/)). A
texture may use an openly licensed photo only within its licence (attribution and share-alike for
CC BY-SA). List every source used in an asset here and in [`REFERENCES.md`](../../REFERENCES.md).

## Shots

`npm run verify:regions -- --region jiangnan` renders these 12 shots (seed 20261213, clear, 14:30 or
18:36 local, lounge car). Baselines: [`tests/baselines/regions/jiangnan/`](../../tests/baselines/regions/jiangnan/).

| Shot | Where |
| --- | --- |
| `window-left` / `window-right` | Wuhu → Hangzhou East, middle of the leg; seat 0 (left window) and seat 1 turned to the right window (yaw 270°) |
| `window-dusk` | Hangzhou East → Shanghai Hongqiao, middle of the leg, 18:36 |
| `exterior-bridge` | Longest cable-stayed crossing in the region (exterior chase) |
| `hub-approach` | 1.5 km before Shanghai Hongqiao |
| `hub-platform` | Shanghai Hongqiao platform |
| `border-in` | 75 % into the Central China → Jiangnan blend band |
| `border-out` | 25 % into the Jiangnan → North China Plain blend band |
| `platform-wet` | Shanghai Hongqiao platform, rain, wetness 0.95 |
| `bridge-low-sun` | Same bridge as `exterior-bridge`, 17:48 |
| `window-glass` | Seat 0 turned 30° back and 20° down across the glass and table, same point as `window-left` |
| `cabin-night` | Seat 0, same point as `window-left`, 22:30 |

## Before baseline (phase 0, v2.3.3)

- Look: the generic Nordic forest (spruce, birch, autumn maples, dry grass) on every shot; cable-stayed
  bridges; the platform has the Shanghai Hongqiao sign but generic station architecture.
- Headless audit: 0 floating trees, 0 out of bounds; nearest tree 14.4 m from the track; bridge decks
  25–26.6 m above the terrain; no tunnels.
- Full-loop audit (`npm run audit:loop`, 23,210 samples): 0 failures; nearest tree 14.3 m, lowest deck
  clearance 17.9 m and least tunnel cover 20.4 m on the whole loop.
- Shot pack: 126–165 draw calls, a steady 45 fps (avg 22.2 ms, max 33.5 ms) on all 12 shots; two runs differ by a
  mean of 2–4 on the 320 px diff.
- AI pre-check (20 shuffled views of Jiangnan, Alps, Central China, North China Plain): Jiangnan 0/5,
  overall 15 %, 0 alps confusions. Only the snowy Alps views read as a region (3/5). This fails the
  80 % bar, as expected for the generic look.
- Border soak (`npm run soak:borders`, both 25 km bands plus a 3-minute Shanghai Hongqiao hold): no
  heap or GPU geometry/texture growth, hub hold clean; but 20 frames of about 50 ms (two dropped frames
  each) while cruising the two bands (18 inbound, 2 outbound). These hitches exist today, before any
  region art; phase 1 must not add more, and the soak names their route distances to trace them.
