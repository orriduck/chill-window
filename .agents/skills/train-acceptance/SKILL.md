---
name: train-acceptance
description: Accept or reject the player's train (exterior and carriage interior) and say how far it is from good. Load before you start, review or merge any rolling-stock, cabin, material or train-lighting change, and whenever someone asks "is the train good enough".
---

# Train acceptance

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
python3 /tmp/gpu-flock.py /tmp/chill-window-gpu.lock npm run score:landscape -- --train --runs 3 --baseline <last scorecard.json>
# then the blind judges (landscape-acceptance section 4) on .verify/train/judge/pack/, then rescore:
npm run score:landscape -- --train --skip-capture --baseline <last scorecard.json>
# --shots seat-day,table recaptures only those shots while you iterate
```

Output: `docs/landscape/train/evidence/<version>/score/scorecard.{md,json}`, the renders and the render/photo
side-by-sides. Commit that folder with the train PR. Real WebGPU renders only.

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

The player's train is the SBB RABe 501 Giruno (Stadler SMILE). `docs/landscape/train/refs/manual.json` names the
Commons categories and the picked photos per shot; `refs:stations -- train` checks each pick is open-licence and
writes `refs.json` (page, author, licence). Dusk and night have no matching photo yet: they are judged on light.
Colour, edge and palette numbers compare whole frames for `seat-day`, `aisle` and `table` only, where the cabin fills
both frames; exterior photos are judged by the judges, not by pixels.

## 4. What caps each dimension

- **Fidelity:** a shot without a reference photo (cap 3); cabin colour distance to the photos (> 0.45 → 2, > 0.30 → 3).
- **Detail:** share of cabin triangles that sample a texture or normal map (< 25 % → 1, < 60 % → 2); box proxies in view
  (→ 1); cabin edge density against the photos (< 0.5 × → 2, < 0.75 × → 3).
- **Richness:** cabin palette against the photos; fewer than 8 distinct cabin materials in view (→ 2).
- **Material and light:** judged with the ground-scene-realism skill at
  `/Users/chen.liang/.orca/bots/fish/skills/ground-scene-realism/SKILL.md`. Measured: cabin triangles without
  roughness or normal variation (plastic look), cabin triangles that neither receive shadows nor carry AO (no contact
  shadow), crushed and blown pixels at dusk and night (dark detail).
- **Completeness (blocks merge):** the static interior gate (`check-interiors`: floating or buried props, sockets), the
  0.55 m camera clearance in every window shot. Gaps, seams, z-fighting and light leaks are judged; the measured score
  stops at 3.
- **Stability (blocks merge):** `renderStability`, `rollingStock` and `doubleTrackAndStations` tests, and a live sweep:
  the visible part list of the player's train from 15 m to 1.6 km (day and night) and of the passing train from 30 m
  must not change. A change is a LOD swap and caps stability at 1. The player's train never uses a reduced LOD.
- **Performance (blocks merge):** per shot over the runs, the landscape limits (850 k triangles, 220 draws, 24 / 34 /
  50 ms avg / p95 / max) and a steady 45 fps. Never reduce near-object detail to pass it: cut cost only far away or out
  of view, with no visible swap.

## 5. Report

As in landscape-acceptance: lead with the verdict and the top three causes, attach the scorecard and side-by-sides,
classify each finding as proven or inferred. **Calibration:** v2.4.27 (the first baseline) must show what the shots
plainly show; if the card disagrees with the renders, fix the rule in `trainScore.mjs` and its test before you report.

## Gotchas

- **Cold, dim cabin = sky light through the roof, not paint.** The scene hemisphere light and sky environment ignore
  the roof, so cabin whites render as saturated dark blue (histogram bins `cyan s2 v0`) and the fidelity colour
  distance stays high whatever wall colour you pick. v2.4.54 adds `applyCabinCeilingFill` (bounce light as emission
  scaled by each cabin material's own diffuse albedo); put every new cabin material through it. Its day strength
  does not depend on the lamp toggle. Raising it past about 0.45 gains almost nothing: AgX and the grade compress the
  whites below the photos' bright bins (`grey s0 v3`), so the next fidelity gain is not more fill.
- **Diagnose fidelity by histogram bins before you edit.** Compare render and photo bins per shot (8 hue × 3
  saturation × 4 value, `colourHistogram` in `scripts/lib/landscapeMetrics.mjs`) and fix the bins with the largest
  difference; guessing from the side-by-sides picked the wrong cause first.
- **An additive warm haze can hide a blue cast.** The fixed `LoungeGoldenSunbeams` planes drew a brown wedge over the
  aisle side of the seat view. Fading them near the camera and edge-on removed the wedge, but the colour distance
  first got worse: the haze had been masking dark navy shadows. Fix the blue at the same time. In v2.4.55 the cabin
  materials take `aoNode` 0.5 (the roof hides half the sky) and neutral dark albedos, because the grade's shadow
  split-toning adds blue to every dark pixel.
- **Neutral dark fabric reads brown under a warm fill.** v2.4.55 made the seats neutral grey to kill the navy cast.
  Under the warm cabin fill, the judges then saw brown-black seats where the photos show blue-grey dotted fabric. Keep
  the SBB fabric a light blue-grey (v2.4.56: `#666d7b`). A light albedo keeps it out of the deep-shadow band, where
  the grade turns every pixel navy. Also check mean luma against the photos (about 110 for the seat, aisle and table
  references) before you trust a "cleaner" darker frame.
- **Window surround without Blender.** `WindowSurround.ts` builds the reveal liner, gasket bead and sill grille at
  runtime from the `pane_win_*` boxes, collected in `mountCoachShellFromGlb` before the panes are merged by material.
  It makes three draw calls for the whole car. The contact shade near the glass lives in the liner's vertex colours,
  so there is no extra decal. The night glass reflection is a direction-based fake (`reflect(view, normal)` → ceiling
  strip and wall bands) faded by dusk and the cabin lamps. Opacity above about 0.15 makes the glass read as fog.
- **Glass is the biggest surface in the seat view.** The frame-share mask puts 53 % of the seat frame behind glass
  (v2.4.57), so a glass fault (no reflection, no tint) outranks every cabin part. Exterior-shot notes about windows
  belong to the train exterior, not to the cabin glass (`judgedCauses` maps them by shot id).
- **Day glass: frit and a ceiling reflection, never a veil.** v2.4.59 adds a black ceramic dot-frit band (dots grow
  toward the pane edge, `fritZone` in `createWindowGlazingMaterial`), a 3.5 % grey-green day tint and a day cabin
  reflection that only lifts the upper pane (it mirrors the ceiling) and grows at grazing angles. The view outside
  is most of the glass share, so each extra point of day opacity dims the largest part of the frame. Mask the
  glazing emission by the frit, or the dots glow white under the night cabin reflection.
- **Judge only the shots that changed.** Judges gave unchanged renders (mean pixel difference under 1/255) lower scores
  from run to run, and that noise blocked two merges. With `--baseline` on the capture run, a shot whose render is within
  `UNCHANGED_SHOT_MAX_DIFF` (0.3 level of 255, mean absolute difference) of the baseline render keeps its earlier judged
  score (`evidence.judges.perShot`) and stays out of the pack. The scorecard lists the kept shots. Scorecards before
  v2.4.59 have no `perShot`, so they cannot carry. Do not raise the limit to 1: unchanged shots measure 0–0.17, but a
  visible cabin wall change measured only 0.57–0.91 on the window shots, because the wall is a small part of the frame.
- **A judged score is the median of per-shot medians.** Until v2.4.65 it was the median of each judge's mean over all
  shots. On PR 284 every shot's material median was unchanged from v2.4.59 (2 on the 6 cabin shots, 1 on the 8
  exterior and passing shots), but the per-judge means moved from 1.43/1.50/1.64 to 1.57/1.43/1.43, so the median
  crossed the 1.5 rounding edge and material fell 2 → 1. One judge scoring two exterior shots one level higher was enough.
  `scoreJudges` now takes each shot's median over the kept judges (carried shots included) and the median of those;
  under it material is 1 at both v2.4.59 and v2.4.64. Per-judge means stay in the scorecard for agreement only. Read a
  drop as real only when a shot's median fell.
- **Less sky fill does not make the cabin directional.** v2.4.64 lowered the day hemisphere and IBL and pulled them
  neutral (an outdoor fix). In the seat view mean luma fell 3–4 levels and the luma spread did not move (46 → 46);
  the judges still named flat light and weak contact shadows, and the table palette fell 10 → 7 bins (richness and
  material medians 1.57/1.50 → 1.43). The cabin has no sun patch at all: interior surfaces never see the sun through
  the glass. Directional contrast needs a sun patch or window-shaped key, and contact shadow under the props, not a
  change to the fill.
- **New cabin objects do not move the judged medians by themselves.** v2.4.63 (shipped as v2.4.66) added wood-veneer seat shells, a steel
  kettle, rack luggage and cabin signs. The judges stopped naming those objects as missing, but the medians stayed at
  1.43–2.36. Their notes moved to flat light, missing contact shadows and glass with no reflection. Walnut veneer read
  as "orange strips" to all three judges; the reference seats show a pale veneer, so use pale ash (`#a8977f`–`#d9ccb6`).
- **Sun patches are traced in the active car's frame, so they follow the real sun.** v2.4.67 (`cabinLight.ts`) traces
  each cabin fragment toward the sun to the window wall, looks up the window openings (baked per car from the
  `pane_win_*` boxes) and tests four samples against a baked top/bottom height map of the furniture
  (`CabinLightBake.ts`). On the judged route at 14:30 the sun stands on the −x side at about 44°: the pair seats
  shadow most of the aisle floor and the seat view looks at the shade side, so no judged day shot shows a large
  patch. That is correct; do not fake a patch on the shade side. The scene's own sun never enters the cabin (inferred:
  the glass casts into the shadow map).
- **Directional day light comes from the windows, not from more fill.** The same pass lowers the flat ceiling fill
  (0.85 → 0.6) and adds a window-sky term: surfaces near and facing a window opening get more daylight. Seat and
  table luma stayed within 3 levels of v2.4.66 (seat-day mean 92.2 → 92.9).
- **Contact shadow from a baked furniture map shows only on light surfaces.** The floor channel darkens the carpet
  under seats and tables, but the carpet is so dark that the change is hard to see. The table-top channel (props
  whose base sits on a table top) is what the judges can see: keep its blur near 7 cm.
- **Night glass mirrors a real cube capture of the cabin, one face per frame.** The active car's meshes (not the
  glazing, which samples the cube) and the interior light rig sit on layer 7. A 512 px HalfFloat cube camera, a
  child of the car root, renders only that layer, one face per frame, and only when the car, the lamps, the glow
  or the dusk level changes. The glass box-projects the reflection inside the cabin. A 256 px cube read as blocky
  in the seat view. Do not precompile the capture with `compileAsync` while the cube target is bound: it froze the
  canvas on the boot frame for every later shot, even when serialised.
- **A mirror-strength night reflection reads as a ghost room.** At v2.4.67 all three judges called the cube
  reflection "a doubled, blocky ghost cabin over the scene" on `seat-dusk` and `seat-night`, and both shots' fidelity
  median fell 3 → 2. The reflection was about 40 % of the cabin radiance and aliased (no MSAA in the cube). Real
  double glazing reflects under 10 % at this angle; next step: lower the gain about 3×, blur the cube (mips or a
  rougher sample) and keep the outside readable through it.
- **Exterior medians move without an exterior change.** In the same pass `ext-side` (render diff 1.02/255) and
  `passing` lost one richness level each, which moved the 14-shot richness median 2 → 1 while every cabin shot kept
  its richness median. Check per-shot medians before you blame the change.
