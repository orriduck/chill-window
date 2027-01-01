---
name: landscape-acceptance
description: Score a finished set of Chill Window scenery (a station, a region or a ring) and say how far it is from good. Load at the end of a work package, before you call a station or region done, and whenever someone asks "is this scenery good enough".
---

# Landscape acceptance

> When to run it: once, at the end of a package ([`area-design`](../area-design/SKILL.md)). It ranks a finished area. It does not find suspicious places: the inspector and rounds 4 and 5 do. Report the result in chat and commit no output.

Judge scenery with one scorecard, never by feel. The tool is `npm run score:landscape -- --station <id>`.
Every number the verdict uses is in [`scripts/lib/landscapeScore.mjs`](../../../scripts/lib/landscapeScore.mjs).
The shot pack, rings and pass tables (V1–V5, P1–P4) are in
[`docs/landscape/stations/VERIFY.md`](../../../docs/landscape/stations/VERIFY.md). This skill only adds the scale and the verdict.

## 1. Run it

**First the inspector.** The scorer looks at the station; most of the ride is open line. Run it on the legs of both sides before the scorer, and put its counts in the report:

```sh
node tools/station-refs/suspects.mjs --line <first station of the leg>
```

Each new or repaired place also needs its output of [`scene-toolkit`](../scene-toolkit/SKILL.md): streets and buildings that are real and not drawn have a verdict, and the level of each crossing is the real one.

An area with a `thing-in-train` or `land-over-rail` row, or with a new row that has no verdict, is not ready to score. Fix that first ([`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md), "The inspector of the open line").

```sh
npm run build
npm run refs:stations -- viewpoints --only <id>      # photos with a known camera (once per station)
npm run refs:stations -- streets --only <id>         # OSM street graph for the roads dimension (once per station)
npm run score:landscape -- --station <id> --runs 3 --approach [--earth-view "<Earth URL view>"]
# --parts sweep,refs,roads recaptures only those parts while you iterate; then the blind judges (section 4), then rescore:
npm run score:landscape -- --station <id> --skip-capture --baseline <last scorecard.json>
```

Local output (never committed, per `AGENTS.md` Verification reporting): `docs/landscape/stations/evidence/<version>/<id>/score/scorecard.{md,json}` with the side-by-sides.
Use real WebGPU renders only, never fakes.

## 2. Scale (0–4 per dimension)

Score 4 means "as good as a real photo of the place". Score 3 is the pass level.
A dimension's score is the lowest of three numbers: its measured level, the blind judges' median, and every cap the evidence forces.

| Dimension | 0 | 1 | 2 | 3 (pass) | 4 (photo) |
| --- | --- | --- | --- | --- | --- |
| **Fidelity** (OSM, photos) | wrong kind of place | right kind, wrong layout or colours | layout right (V1), buildings generic, station building off | a local knows the spot: V1 and V3 pass, landmarks at their bearings, palette distance ≤ 0.30 | same as the photo from the same camera |
| **Detail** by view distance | placeholder shapes (diamond trees, plain boxes) | flat untextured walls, one painted window grid | relief on the nearest row only | per ring as below, no visible tiling | photo-level surface detail |
| **Richness** | one building, one tree, repeated | few colours, the same facade side by side | variety, but no street life | facade, roof, colour, tree and prop variety as in the photos; signs, furniture, parked cars where the photos show them | as rich as the photo |
| **Material and light** | one plastic sheen everywhere | materials differ only by colour | materials read, light flat | reads right at delivery size | photo-real |
| **Roads** (OSM street graph) | no streets, or random strips | patchy road pieces stitched together, gaps, all roads one width, or signals and tram missing where OSM has many | network right; junctions notched or seamed; some furniture missing | shape, widths by class, one-piece junctions and furniture match OSM (limits below) | as in a photo from the air and from the window |
| **Completeness** | horizon missing, holes in terrain | visible gaps, floating or buried objects | small gaps or seams | none noticed at delivery size (≤ 3 % of bearings flagged) | none on close look (≤ 1 %) |
| **Stability** | constant pop | jump cuts or LOD swaps seen | one swap at a border | V5 rules hold, stability tests pass | V5 capture diff ≤ noise floor |
| **Performance** | cannot hold the 45 fps cap | streaming stalls (frames over 100 ms) or under 85 % of seconds held | p99 under 45 ms, at most 1 hitch a minute, 95 % of seconds held | 45 fps held, p95 at most 34 ms, no hitch, on every route segment |

**Detail per ring.** Ring A (0–0.5 km, platform, arrive, exterior shots): window depth, cornices, balconies, shopfronts,
roof tiles; normal and roughness maps on every facade; texel density about 1 cm per screen pixel or finer at 50 m.
Ring B (0.5–2 km): window rows and roof colour; no single window grid repeated on every block. Ring C and D (2–10 km):
silhouette and skyline only; the horizon band carries the rest.

**Horizon sweep.** A level camera 25 m above the stop renders 12 headings three ways (full, sky only twice, band only)
and compares the band with the card's OSM skyline (`rings.skyline`, 0–10 km). Completeness counts open sky where OSM
has hills or a skyline, and band pieces hanging in the sky. Fidelity counts band height off the OSM profile (RMS, and
bearings ≥ 1.5° too high). Content beyond 10 km (a skyline 20 km away) cannot be checked and reads as too high: say so.

**Roads.** `refs:stations -- streets` writes `docs/landscape/stations/streets/<id>.json` (2 km of OSM: road graph
with junction nodes, class, lanes, width, oneway, surface, bridges and tunnels, signals, crossings, tram ways, bus and
tram stops; derived only, ODbL). The scorer renders top-down tiles of the street surface alone (`stationRoads`
isolation) and draws the OSM graph at its tagged width (else lanes × 3.25 m, else a class default) into the same
screen through the engine's own projection, within 0.5 km (about 0.36 m per pixel) and 2 km (about 1.5 m per pixel).
Top-down shots use a 44° field of view: the exterior camera eases any other value back to 44° every frame, so a
render at another value no longer matches its projection.
Limits are `ROAD_RULES` in `landscapeScore.mjs`; the measures are in `scripts/lib/roadMetrics.mjs`.

- Network: mask IoU with OSM ≥ 0.6 per zone, centreline p90 ≤ 4 m (or 3 pixels, if larger), ≥ 90 % of OSM junction
  clusters matched by a kit junction within 12 m that the render shows.
- Hierarchy: major roads (motorway to secondary; tertiary where a zone has no major road) at least 85 % as much
  wider than residential streets as OSM says; median width error per way ≤ 25 %.
- Continuity: ≤ 0.1 gaps per km where OSM is continuous (a gap is at least 3 m or 4 pixels long; gaps on bridges
  listed apart; `worstGapWays` gives the OSM way and where), no more than twice OSM's count of separate road pieces.
- Junction surface: ≤ 5 % of simple junctions with notched corners (fill < 92 % of the junction disc) or lane
  markings running through the junction.
- Furniture (present or absent, not art): ≥ 85 % of signalised junctions with signals, of painted crossings with a
  zebra, of OSM tram line with track. Counted only where OSM has 3 or more (0.5 km of tram).

Roads that cross on different levels (OSM `bridge`, `tunnel`, `layer`) are interchanges, not junctions: OSM
junctions come only from shared nodes, tunnels are left out of the OSM mask, and a kit road end over or under a
bridge is not a scene junction. Road type from imagery (satellite, aerial photos) is not inferred yet.

Failure signs the roads causes name: patchy stitched road pieces, all roads the same width, missing junction fill
(notched corners), markings through junctions, signals missing at signalised junctions, tram tracks missing.
The blind judges score `roads` on the window and air shots (`roads-air`). The scorecard shows
`roads-topdown-*.webp`: render, OSM and an overlay (green both, red OSM only, blue scene only).

**Material and light.** Judge it with the [ground-scene-realism](https://github.com/MaxHan7/ground-scene-realism) skill
(plastic look, glass vs wet, contact shadow,
reflections, dark detail). Do not repeat its checks here.

**Close-up street-surface gate.** Every station acceptance pass (`depot-street` + `aerial` at noon and low sun) must verify:
1. **Parking, parks & lawns:** zero unstriped flat gray `PAVING` slabs spanning residential blocks or depot forecourts where OSM maps parking, parks, or lawns.
2. **Street & park trees:** visible street/park tree canopy (`> 0` trees in Ring A residential streets/parks even when OSM `natural=tree` is empty).
3. **1-story Overture facades:** zero windowless white-gray Overture boxes (`>= 2.6 m` footprints show windows, siding/brick, and varied tones).
4. **Clear-weather atmosphere & apron roughness:** zero horizontal mist sheets slicing buildings and zero mirror-like `roughness < 0.3` aprons in clear weather.

A fail on any of these four checks blocks acceptance until fixed.

**Performance is frame-time stability, not render load.** `npm run verify:route-stability` (run by the scorer)
rides real route segments at the 45 fps cap and records every rendered frame: dense city (Zürich HB out),
mountains (Sargans to Innsbruck), station approaches (Innsbruck, Wien), open country (Linz to Wien, east of Wien), forest (Maine).
It covers at least three countries. Per segment: share of 1 s windows at ≥ 43 fps (held), p95 and p99 frame time,
hitches (frames over 50 ms; over 100 ms is a streaming stall), and the CPU work: the worst frame and the share over 22.2 ms. Limits are `STABILITY_RULES` in
`scripts/lib/frameStability.mjs`. The worst segment sets the level. On a 60 Hz screen the cap renders
33.3 / 16.7 / 16.7 ms, so p95 and p99 of 33.4 ms is a clean ride. Triangles and draw calls stay in the scorecard as
diagnostics, to find the cause of a hitch; they do not set the score. `npm run check:budgets` is unchanged.

## 3. Verdict

- **Accepted:** every dimension is 3 or more, the judges took part, and the inspector is clean on the legs of both sides: nothing in the train, no land over a rail, a verdict for the worst 20 rows. A dimension with no score is not accepted.
- **How much worse:** the scorecard gives the gap to 3 per dimension, the total gap, and the top three causes,
  ordered by points lost and then by size. Each cause is a measured fact ("facades sample no texture on 100 % of their
  triangles"), not an opinion. Fix the top cause first.
- **Rank of causes: frame share × gap.** `npm run score:frame-share` renders an object-ID mask (one flat colour per
  class: sky, far terrain, near ground, track, trees, buildings, roads, water, station, cabin parts, glass) at the
  seat view and at the left-window shot of ten regions, and writes `docs/landscape/frame-share/route.json`. Both
  scorers read that file, add `classes`, `seatShare`, `routeShare` and `rank` = route share × points lost to every
  cause, and sort by rank. Judged dimensions with no measured cause get one cause per class the judges name.
  The locally generated frame-share ranking combines the newest train and station scorecards. The rank
  feeds round 3 of [`area-design`](../area-design/SKILL.md). Rerun it when the cabin or the camera changes; scenery changes rarely move it.
- **Blocks the merge:** a new row of the inspector without a verdict, completeness, stability or performance below 3, or any dimension lower than the baseline
  scorecard (`--baseline`). Fidelity, detail, richness and material below 3 do not block a merge that raises them;
  they block calling the station done.
- **The heuristic is wrong** when the scorecard disagrees with what Chen sees on the same build. Fix the rule in
  `landscapeScore.mjs` before you report.

## 4. Matched viewpoints and judges

- **References with a known camera.** `refs:stations -- viewpoints` writes `refs/<id>.viewpoints.json` from Panoramax
  (position, heading, field of view) plus any `viewpoints` you add to `refs/<id>.manual.json` (Commons photos with a
  camera point; read the heading off the OSM map). The file's `missing` list says which shots still lack a reference and
  how to get one. Google Earth is only looked at: pass the view string with `--earth-view`, never fetch or commit it.
- **Automatic measures** (per viewpoint, render vs photo, same crop): colour histogram distance, edge density ratio
  (detail proxy), palette bins ratio (richness), skyline overlap. They hold for daylight street photos with open sky.
  Night, rain or crowds in the photo make them unreliable; drop such photos.
- **Blind judges.** The scorer writes a pack to `.verify/landscape/<id>/judge/pack/` (shuffled render/photo pairs, the
  key kept apart in `judge-key/`). Run at least three judges (separate agents or people). Each judge reads only the pack's
  `PROMPT.md` and images and writes `judge/answers/<judge>.json`. The scorer drops a judge who scores the real photos
  below 3 and reports agreement (share of judge pairs within one level). Agreement under 0.67: add judges before trusting the median.
  A pack with no photo pair has no anchor: treat its medians as provisional and get a matched photo first.
- **Photos left out.** A photo with no open daylight sky (tunnel, hall, night) is left out automatically; cameras within
  6 m of the track axis are skipped (inside the train or under the tracks). Add other bad ones to `excludeViewpoints` in the manual file.

## 4b. Open line (near ground and trees from the seat)

`npm run score:open-line` scores the two classes that fill the ride frame outside the glass: near ground and trees.
It renders the seat view at Zürich HB +45 km and a seat and a window shot (seat 1, yaw 270, pitch -12) in each of
`alps`, `france`, `danube`, takes the object-ID mask of the same pose, and compares each class with matched photos in
`docs/landscape/open-line/refs.json` (one box per class per photo). Per class and shot: detail = edge density ratio,
variation = luma spread ratio, colour = mean-colour distance, periodicity caps a tiled class at 2. Limits are
`OPEN_LINE_RULES` in `scripts/score-open-line.mjs`. It writes local uncommitted output to `docs/landscape/open-line/evidence/<version>/` (never committed) and a
blind judge pack in `.verify/open-line/judge/pack/` (scores `ground` and `trees` 0–4). Use `--baseline` to compare.

## 4c. Cruise audit: one ride, four faults, two lights

One headless ride along the track looks for four faults at once. Round 4 of [`area-design`](../area-design/SKILL.md) starts it; this section holds the limits.

**State: planned as one command.** Until it exists, run the tools of the last column on the same build. No tool reads Long Animation Frames yet.

| Fault | Limit | Today |
| --- | --- | --- |
| Clipping: something in the box of the train, or the camera in a mesh | 0 on the open line, 0 new in the bake | The bake for the kit (clearance box). The inspector for land, streets, bridges and houses of the open line (`thing-in-train`, `land-over-rail`). `npm run scene -- scan` by eye for landmark models, masts and signals |
| Missing facade: a wall that is open, flat or without a texture toward the line | 0 within 150 m; textured share as in section 2 | `npm run score:landscape`, left and right pictures of the sweep |
| Crushed shadow: pixels with no detail left | Under 5 % of the land below the horizon at low sun, estimated. Tunnels and night do not count | By eye. `scripts/score-train.mjs` measures it for the train only |
| Long Animation Frame (LoAF) over 50 ms | 0 on a moving ride after the first 6 s | `npm run verify:route-stability` counts late frames, not their cause |

- **Low sun is a first-class light.** Each audit runs twice: noon, and the last hour before sunset. An area that passes at noon only is not accepted. Take the sunset of the place and the date; do not write one hour for all. `npm run scene -- scan <leg> --from KM --to KM --hours 13,17.8` sets the local *solar* time (17.8 is the low sun of `npm run probe:shadows`).
- At low sun look for black sides of houses, shadows that end in a line, light under the ballast, and leaks at tunnel mouths.
- **LoAF needs a moving ride.** The sweep jumps from place to place, and each jump makes long frames of its own. Take pictures from the sweep and LoAF from a ride at speed.
- **Compare two builds at the same place and speed.** The Fixed Speed switch holds 0 to 300 km/h through the stations ([`docs/DEBUG.md`](../../../docs/DEBUG.md#fixed-speed)).
- **LoAF sees the main thread, not the GPU.** A frame can be late with no LoAF entry. Keep the frame-time check beside it. The entry names the script, so it finds the cause; only Chromium has it.
- "Headless" means a browser without a window on the real GPU. A software renderer proves nothing.

## 5. Report

Lead with the verdict and the top three causes, then the counts of the inspector for each leg. Report the scorecard results in chat. Classify each finding as
proven or inferred, as in [`area-design`](../area-design/SKILL.md), "Proof".

## Gotchas

- **Compare like with like.** Scores from different judges, or with another set of photos, are not comparable: a station can drop when its first photos arrive. Compare the measured parts.
- **Frame rate tests pass on a black or frozen view.** Run `npm run verify:visual` too, and check that the pictures differ. Time pictures by frames that the engine drew, not by page ticks.
- **The scorer serves `dist/`.** Build after each code change. It clicks the entry button, which starts the train sound: use `scripts/probe-track-joins.mjs` when the work must stay muted.
- **Set pictures at 44° field of view, or hold another one:** the camera eases back to 44°.
- **One GPU run at a time.** With other workers, use the shared lock, start the run first, and do CPU work while it waits. A start that waits over 60 s is a busy GPU, not a broken build. `/tmp` is empty after a restart: keep results in `.verify/`.
- **Headless and normal Chrome can differ.** Check both before you claim a render result.

- **An ID render must match the real frame, so check it side by side once.** Three traps in the frame-share mask:
  WebGPU applies the renderer's tone mapping on the canvas output even with `toneMapped = false` (set
  `renderer.toneMapping` to none for the pass); `LoungeGoldenSunbeams` and the dust motes are `transparent` with
  opacity 1, so drop overlays by blending, opacity and name, not by opacity alone; window panes face outward, so
  the glass pass draws them double-sided. A material with `visible = false` (seat triggers) draws nothing.
- **Never reset the clock per shot after a jump.** `setElapsedForTest(120)` at every shot puts `elapsed` behind
  the station kit's last update, so its fade-out gets dt = 0 and the released kit stays drawn, in the wrong place:
  a Zürich facade showed up over a Jiangnan field. The frame-share tool moves the clock forward per pose and hides a
  releasing kit. `verify-regions` and the train scorer still reset the clock per shot (same trap, not fixed yet).
- **What fills the seat view is the cabin, not the land.** On the open line glass is about half of the seat frame, near ground 29 %, trees 15 %; roads, buildings and stations are under 1 %. A station-only cause ranks near zero for the ride even with a gap of 3.
- **Measure the hue of the shade per class (`renderByClass`) before you touch a material.** Blue shade came from the sky fill, not from the paint: four material changes did nothing. Neutral light costs colour variety, so watch richness.
- **Near ground needs geometry, not more noise.** Fine noise on the meadow raised the edge density only from 0.12 to 0.18 of the photos. Blades, tussocks and a ballast shoulder do more. The seat sees 5 to 20 m: put the density there.
- **Raise `MAX_GRASS_INSTANCES` with the density,** or the pack drops the far tufts first.
- **Open-line photo boxes must be checked on the centre crop.** The scorer crops each photo to 480 x 300; a box drawn on the full photo landed on the sky.
- **A 96-bin histogram distance cannot match a render to a photo of another day.** The open-line scorer uses the distance of the mean colours.
