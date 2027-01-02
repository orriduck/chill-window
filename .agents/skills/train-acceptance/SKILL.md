---
name: train-acceptance
description: Accept or reject the player's train (exterior and carriage interior) and say how far it is from good. Load before you start, review or merge any rolling-stock, cabin, material or train-lighting change, and whenever someone asks "is the train good enough".
---

# Train acceptance

> Report the result in chat and commit no output.

The train profile of [landscape-acceptance](../landscape-acceptance/SKILL.md): the same scale (0–4, 3 = pass,
4 = a real photo), the same combine rule (lowest of measured, judges' median and every cap), the same blind judges and
the same verdict and merge rules. Only the shots, the references and the caps differ. Read that skill first; this one
lists the differences. The tool is `npm run score:landscape -- --train`; every number is in
[`scripts/lib/trainScore.mjs`](../../../scripts/lib/trainScore.mjs), the shots are in
[`scripts/score-train.mjs`](../../../scripts/score-train.mjs).

## 1. Run it

```sh
npm run build
npm run refs:stations -- train                           # resolve docs/landscape/train/refs/manual.json picks (once)
npm run score:landscape -- --train --runs 3 --baseline <last scorecard.json>
# then the blind judges (landscape-acceptance section 4) on .verify/train/judge/pack/, then rescore:
npm run score:landscape -- --train --skip-capture --baseline <last scorecard.json>
# --shots seat-day,table recaptures only those shots while you iterate
```

Local output (never committed, per `AGENTS.md` Verification reporting): `docs/landscape/train/evidence/<version>/score/scorecard.{md,json}`, the renders and the render/photo
side-by-sides. Real WebGPU renders only.

## 2. Shots

All on the open line 45 km past Zürich HB, clear day at 14:30 unless named, in the 1st-class lounge car:

| Shot | What it judges |
| --- | --- |
| `seat-day`, `seat-dusk`, `seat-night` | the seat view across the table and window; dusk and night with the cabin lamps on |
| `aisle` | the aisle from the opposite seat: seat rows, ceiling, PID screen, door |
| `window` | the window close-up: glass, frame, gasket, sill, reflections |
| `table` | table laminate, cup, kettle, journal, seat fabric, carpet |
| `ext-front`, `ext-side`, `roof` | three-quarter front of the power car, the coach side at 24 m, the roof line from above |
| `bogie` | bogie, wheels and underframe at 5 m |
| `passing` | the oncoming train at about 30 m |

## 3. References

**The scorer knows one train: the SBB RABe 501 Giruno,** and three others as passing trains. Judge the other trains by eye
against the photos in [`player-fleet.md`](../../../docs/landscape/train/refs/player-fleet.md), with the checks of the
[train handbook](../rolling-stock-craft/TRAIN_HANDBOOK.md). `docs/landscape/train/refs/manual.json` names the
Commons categories and the picked photos per shot; `refs:stations -- train` checks each pick is open-licence and
writes `refs.json` (page, author, licence). Dusk and night have no matching photo yet: they are judged on light.
Colour, edge and palette numbers compare whole frames for `seat-day`, `aisle` and `table` only, where the cabin fills
both frames; exterior photos are judged by the judges, not by pixels.

## 4. What caps each dimension

- **Fidelity:** a shot without a reference photo (cap 3); cabin colour distance to the photos (> 0.45 → 2, > 0.30 → 3).
- **Detail:** share of cabin triangles that sample a texture or normal map (< 25 % → 1, < 60 % → 2); box proxies in view
  (→ 1); cabin edge density against the photos (< 0.5 × → 2, < 0.75 × → 3).
- **Richness:** cabin palette against the photos; fewer than 8 distinct cabin materials in view (→ 2).
- **Material and light:** judged with the [ground-scene-realism](https://github.com/MaxHan7/ground-scene-realism) skill.
  Measured: cabin triangles without
  roughness or normal variation (plastic look), cabin triangles that neither receive shadows nor carry AO (no contact
  shadow), crushed and blown pixels at dusk and night (dark detail).
- **Completeness (blocks merge):** the static interior gate (`check-interiors`: floating or buried props, sockets), the
  0.55 m camera clearance in every window shot. Gaps, seams, z-fighting and light leaks are judged; the measured score
  stops at 3.
- **Stability (blocks merge):** `core/renderStability` and `train/rollingStock` tests, and a live sweep:
  the visible part list of the player's train from 15 m to 1.6 km (day and night) and of the passing train from 30 m
  must not change. A change is a LOD swap and caps stability at 1. The player's train never uses a reduced LOD.
- **Performance (blocks merge):** a steady 60 fps over the runs, and the frame time without the cap. The scorer still
  lowers the score above 220 draw calls. The owner decides by the frame rate: when draw calls are the only cause, say so,
  and do not block for it. Never reduce near-object detail: cut cost only far away or out of view, with no
  visible swap.

## 5. Report

As in landscape-acceptance: lead with the verdict and the top three causes, report scorecard results in chat,
classify each finding as proven or inferred. If the card disagrees with the renders, fix the rule in `trainScore.mjs` before you report.

## Gotchas

- **Cold, dim cabin = sky light through the roof, not paint.** The hemisphere light and the sky environment ignore the roof. Put every new cabin material through `applyCabinCeilingFill` (bounce light). Above about 0.45 it gains almost nothing.
- **Diagnose colour by histogram bins before you edit.** Compare the bins of render and photo for each shot (`colourHistogram` in `scripts/lib/landscapeMetrics.mjs`) and fix the bins with the largest difference. A guess from the side-by-sides picked the wrong cause.
- **A warm haze can hide a blue cast.** Fix both at the same time: the grade adds blue to every dark pixel. Keep dark cabin fabric a light blue-grey, and check the mean luma against the photos.
- **Glass is the largest surface in the seat view,** about half of the frame. A fault of the glass outranks every cabin part. Each point of day opacity dims the view: above about 0.15 the glass reads as fog. The dark dots at the pane edge (`fritZone`) must also mask the night reflection.
- **`WindowSurround.ts` builds the window liner, gasket and sill at runtime** from the `pane_win_*` boxes, in three draw calls for the whole car. No Blender run is needed.
- **Flat light needs a sun patch, not less fill.** Interior surfaces never see the sun through the glass. Less sky fill made the cabin darker and no more directional.
- **Judge only the shots that changed.** Judges give unchanged renders other scores from run to run. With `--baseline` a shot under `UNCHANGED_SHOT_MAX_DIFF` keeps its earlier score. Do not raise that limit: a changed cabin wall measured only 0.57.
- **A judged score is the median of the medians of the shots.** Read a drop as real only when the median of a shot fell.
- **New objects alone do not move the score.** After new shells, luggage and signs the judges named flat light and missing contact shadows in their place.
