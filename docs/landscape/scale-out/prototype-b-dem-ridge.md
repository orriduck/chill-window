# Scale-out prototype B: DEM ridgeline horizon on Zürich HB → Sargans

Goal: one rule for far scenery from open data, tried on one leg. Plan: [scale-out skill](../../../.agents/skills/scale-out/SKILL.md), section 3.
Flag: `?far=dem`. Without it the app does not change.

## What was built

- `tools/far-view/bake-ridgelines.mjs`: every 2 km along the leg (40 samples over 77 km), the highest real ridge on
  each bearing between 5 and 60 km, with Earth curvature and refraction. DEM: AWS Terrain Tiles z10 (about 100 m
  cells). The eye sits at the route height (station heights blended), because the straight in-game leg crosses
  ridges that the real line goes around. Bake time 15 s; output `public/far/zurich-hb--sargans.json`, 770 KB.
- Screen-space error rule: the bake picks the fewest evenly spaced columns whose linear error stays under 0.25 px
  (1080 rows over 44°, 0.0102°). Errors: 360 columns 0.41°, 720 0.19°, 1440 0.12°, 2880 0.086°. Only the full
  3600 columns (0.1° each) pass, so the DEM resolution, not the rule, limits the detail.
- `DemRidgeRing` (`src/world/regions/horizons/DemRidgeRing.ts`): one closed ring at 4.7 km, 7,200 triangles, one draw
  call. Each frame blends the two nearest samples by route distance and turns the ring so real north lines up with
  the track heading. It is hazed by the real ridge distance. On the leg it replaces the regional and procedural
  rings; city skyline arcs and the station city ring stay.

## Not built in this prototype

- Ground material and vegetation density from land cover (ESA WorldCover 10 m).
- Town impostors from OSM building density.
- Aerial perspective beyond the existing haze (its retry condition in `TECH-STACK.md` is not met).

## Results (2026-12-17, v2.4.48 base, headless WebGPU)

Shots 260 m from the train, 9° down, 44° field of view, at 2, 10 and 30 km past Zürich HB. In each grid the top row is
before and the bottom row is after; the left half looks left of the train, the right half looks right.

| 2 km | 10 km | 30 km |
| --- | --- | --- |
| ![2 km](evidence/prototype-b/far-2km.webp) | ![10 km](evidence/prototype-b/far-10km.webp) | ![30 km](evidence/prototype-b/far-30km.webp) |

- Where the regional or procedural ring stood, the after shots show the real ridge shape: the hills south of Zürich
  at 2 km, the Alps far south at 30 km. Where the Zürich skyline arc stands, nothing changes.
- The change is small at delivery size: the existing fog hazes 20–60 km ridges to a few grey levels.
- From the window seat, near forest hides the horizon at 10 and 30 km in both builds. On this leg the far view
  matters from the exterior camera more than from the seat.
- Route stability with `?far=dem` (6 segments; "dense city" starts 400 m past Zürich HB, on this leg): 45 fps held, p95 and p99 33.4 ms, max 33.5 ms,
  0 hitches ([`route-far-dem.json`](evidence/prototype-b/route-far-dem.json)).

## What Chen needs to decide

1. Is the shape gain worth 770 KB per 77 km leg? The whole loop (44,771 km) at this sampling would be about 450 MB.
   A coarser bake (every 5 km, int8 distance) or tiles fetched per leg cut that by about 4×.
2. Should the haze be tuned for far ridges? Without that, the real ridges stay faint.
3. Should land cover and town impostors come next, or the near forest gaps that hide the horizon from the seat?
