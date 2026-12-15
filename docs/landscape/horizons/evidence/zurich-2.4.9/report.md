# Zürich skyline and the alpine ridge band — v2.4.9 evidence

Base: v2.4.8 (main, 6192670). Head: `horizon-zurich-skyline`. Same commands on both builds.

## Decision

- **Ship** `skyline-zurich` (166 KB albedo + 26 KB emissive). It shows in the right window as the train
  leaves Zürich HB.
- **Drop** `horizon-alpine-ridges` (218 KB). The 3D alpine terrain and forest hide it in every normal
  view. It showed only as a faint ridge behind the Zürich towers in one departure view.

## Where the bands show

![Bands forced in front of everything (top) and the normal render (bottom)](forced-vs-normal.webp)

The top row draws the bands with no depth test, which shows where they sit. The bottom row is the normal
render, where the 3D hills and trees in front of 4.5 km cover them.

| View | Diff base → head | Visible |
| --- | --- | --- |
| alps shot pack, 12 shots (ridge band + skyline) | 0.02–1.43 | No (noise is about 1.4) |
| Cold start: boot, window, platform | 0.25–0.75 | No: station buildings |
| Cold start: exterior | 2.21 | One faint tower |
| Departure s = 0, right window | 9.29 | Yes: Grossmünster, Fraumünster, St. Peter |
| s = 0.5–1.5 km, both windows | 1.3–13.4 | No: the diffs are train position, not bands |

![Departure, right window: v2.4.8 and v2.4.9](departure-before-after.webp)

## Looks at departure

![Day, dusk, night, rain, mist](departure-looks.webp)

Day: towers in the haze. Dusk: warm silhouettes. Night: faint window lights. Rain and mist: mostly gone,
as the haze model wants.

## Gates

`npm run verify:release` passes every gate, the WebGPU checks included.
