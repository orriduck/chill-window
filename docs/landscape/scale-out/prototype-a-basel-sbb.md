# Scale-out prototype A: Basel SBB from the station compiler

Goal: one station that nobody built by hand, made only by the existing reference pipeline and kit renderer, then
scored with the [landscape-acceptance](../../../.agents/skills/landscape-acceptance/SKILL.md) skill against Zürich HB.
Plan: [scale-out skill](../../../.agents/skills/scale-out/SKILL.md).

## Why Basel SBB

- Same region style as Zürich (`swiss-alps`), so the Zürich facade, roof and colour rules apply with no new style pack.
- Good open data: dense OSM (14,846 buildings in 2 km, 186 signals, 337 tram ways) and swissBUILDINGS3D coverage.
- Hard case: a border station (Switzerland, Alsace, Baden) with a large through station and no hand art.

## What it took (2026-12-16, wall clock)

| Step | Command | Time |
| --- | --- | --- |
| Kit from the old OSM card | `refs:stations -- kit --only basel-sbb` | 5 s |
| Street graph (downloads the extracts) | `refs:stations -- streets --only basel-sbb --keep-extracts` | 6 min 47 s (730 MB download) |
| Rederive the OSM card from the extract | `refs:stations -- osm --only basel-sbb --rederive --keep-extracts` | 12 s |
| Kit again | `refs:stations -- kit --only basel-sbb` | 1 s |
| Viewpoints (Panoramax) | `refs:stations -- viewpoints --only basel-sbb` | 20 s, 0 photos found |
| Code | add `basel-sbb` to `STATION_KIT_PREVIEW_IDS` | 1 line |
| Score | `CHILL_PAGE_QUERY=kits=basel-sbb npm run score:landscape -- --station basel-sbb --runs 1 --approach` | see below |

No hand-placed geometry, no station-specific code. The first kit, from the card committed earlier, was thin: 0 trees,
0 green areas, 0 tram lines and 759 road pieces. The card had been derived before those channels existed. After the
rederive: 2,800 trees, 245 green areas, 337 tram lines, 2,897 road pieces. Every other old card has the same gap.

## The flag

Basel loads only with `?kits=basel-sbb` in the page URL (`STATION_KIT_PREVIEW_IDS` in
`src/world/stations/stationKits.ts`). Without it the app is unchanged. `CHILL_PAGE_QUERY` adds the query to every
script that starts a preview (`scripts/lib/browser.mjs`).

## Results against Zürich HB

One scorer run on 2026-12-16 (v2.4.44 base, headless WebGPU, Apple GPU, under the shared GPU lock). The run waited
about 13 minutes for the lock behind other workers' jobs.

**Rescore on the fixed scorer (2026-12-17, v2.4.48 build).** The first run's shot images were all one frame
(fixed on main in v2.4.47). The rescore found one more fault: the scorer asked "is the kit loaded" before the camera
reached Basel, so it scored "no station kit". It now asks the engine whether the station has a kit
(`hasStationKitForTest`). Scorecard: [`evidence/2.4.48/basel-sbb/score`](../stations/evidence/2.4.48/basel-sbb/score/scorecard.md).
Zürich: the v2.4.49 run of the arch branch on the same scorer. No judges took part in either.

| Dimension | Basel SBB (compiled) | Zürich HB (hand-tuned) | Basel binding cause |
| --- | --- | --- | --- |
| Fidelity | 2 | 2 | station building footprint IoU 0.24 |
| Detail | – | – | needs judges |
| Richness | 2 | 3 | 4 colour bins hold ≥ 1 % of buildings in view |
| Material and light | – | – | needs judges |
| Roads | 0 | 0 | 0 of 58 OSM traffic signals drawn (shared gap) |
| Completeness | 3 | 3 | open sky over OSM hills in 1.7 % of bearings |
| Stability | 3 | 3 | V5 border capture not automated |
| Performance | 4 | 4 | – |
| Total gap to 3 | 11 | 10 | |

Basel needs a station building override and a wider facade palette (the Zürich colours were measured in Zürich).
Roads share every top cause with Zürich, so a roads fix lifts both. Basel has fewer road gaps (51 against 190 within
2 km).

**Layout (V1), geometry only, valid.** Scene placements against OSM footprints:

| Measure | Basel SBB (compiled) | Zürich HB (hand-tuned, same night) |
| --- | --- | --- |
| Ring A buildings drawn / in OSM | 588 / 615 | 543 / 561 |
| Ring A median footprint IoU, height error max | 1.0, 0.1 m | 1.0, 0 m |
| Station building: parts, IoU, drawn / OSM area | 1, **0.24**, 2,218 / 9,375 m² | 4, 1.0, 19,119 / 19,120 m² |
| Ring B buildings drawn / in OSM, area ratio | 14,145 / 14,230, 0.97 | 12,256 / 12,312, 0.97 |
| Ring B centroid error p90 / max | 0.84 / 10.91 m | 0.70 / 12.94 m |
| Ring C blocks drawn (tiles seen), Ring D landmarks | 328 (109), 57 | 425 (146), 102 |

The compiler matches Zürich on rings A to D with no hand work. The one gap is the station building: it draws one
part of 2,218 m² where OSM has 9,375 m². That is the landmark override case from the scale-out skill, once the scorer
can measure its frame share.

**Route stability (P2), valid.** All six route segments: 45 fps held, p95 and p99 33.4 ms, max 33.5 ms, 0 hitches
(level 4). The route does not pass Basel, so this shows only that the flag costs nothing when Basel is not near.

**Shot pack cost at Basel.** 133–169 draw calls (limit 220), 0.63–2.07 M triangles, 45 fps with max frame 33.5 ms in
every shot. The static
triangle caps (850 k, 1.1 M) fail in 8 shots; they are diagnostics only (PR #254), and Zürich exceeds them too.

**Approach, dwell, departure (P2, P3).** Approach 320 s, dwell 180 s, departure 316 s: 45 fps, p95 33.4 ms, max
33.5 ms, 0 slow frames in each. Draw calls peak at 208 on the approach (limit 220), the closest margin in the run.

## Time from zero to scored

21:13 start, 21:14 first kit, 21:35 full-data kit, 21:48 scorer started (lock wait), shot pack, route and layout done
by 21:56. Hands-on work: one line of code and five commands. Most of the time was the 730 MB extract download and
the GPU queue; neither repeats per station once the extracts are kept.

## Next

1. Fix the capture fault, then rescore Basel with judges for fidelity, detail and richness.
2. Rederive all old station cards from the extracts (one batch, `--keep-extracts`) and kit them behind the flag.
3. Batch-score them and rank causes by frame share times gap.
4. Station building parts: take them from swissBUILDINGS3D or OSM `building:part` where a card has one part only.

## Round 2: compiler fixes (v2.4.61)

Goal: fix the station building and the palette in the compiler, not by hand, then compile a second station with no
hand edits.

### Why the Basel building was off (IoU 0.24)

The OSM station node (`node/3080746011`) sits on the station building, and the game line runs through the card
origin. The track corridor and the yard reserve then cut the building to one 2,218 m² part. The real tracks start
42.5 m to the right.

| Fix | Where | Effect on Basel SBB |
| --- | --- | --- |
| Move the card origin onto the nearest open-air track across the travel axis (station tracks count even when tagged `service=siding`) | `snapToTrack` in `tools/station-refs/lib/derive.mjs`, recorded as `resolved.snap` | origin moved 42.5 m; building now 4–81 m left of the line |
| Station level height 4.0 m (median of 122 OSM station buildings with `height` and `building:levels`, Switzerland and Yorkshire extracts) | `STATION_LEVEL_M`, `stationHeight` | 6.4 m → 8 m |
| OSM `building:part` rows inside the outline; parts that rise above the outline are drawn on top of it | `stationParts` (derive and `StationKitGeometry.ts`) | 3 parts, one 12 m part shows |
| A building that spans the line gets a roof over the corridor when it clears 7 m | `buildRingA` | York train shed |
| Compiled kits draw their real station building; the procedural station house, its avenue and its yard reserve are skipped (Zürich HB keeps them) | `kitDrawsStationHouse` | yard reserve 30.6 m → 13.8 m |

### Why the palette was flat (4 colour bins)

Almost no Basel building carries a colour tag (1 of 642 in ring A), so every wall came from the Swiss pack, whose
colours all render as low-saturation greys. The new `palette` command measures the facade colours from the station's
Commons photos (exposure-normalised k-means, sky, vegetation and saturated clusters dropped) and the kit uses them for
untagged walls (`pal`). Basel's measured palette is mostly grey too (6 of 8 colours under saturation 0.12), so the
render gained little.

### Basel SBB scorer pass

Scorecard: [`evidence/2.4.61/basel-sbb/score`](../stations/evidence/2.4.61/basel-sbb/score/scorecard.md). Same
scorer, settings and shots as the v2.4.48 run; no judges.

| Measure | v2.4.48 | v2.4.61 | Zürich HB (v2.4.52) |
| --- | --- | --- | --- |
| Station building IoU (parts, drawn / OSM m²) | 0.24 (1, 2,218 / 9,375) | **0.99** (2, 10,218 / 9,366) | 1.0 |
| Fidelity | 2 | **3** | 2 |
| Richness (median colour bins) | 2 (4) | 2 (4.5) | 3 (matched photos) |
| Roads | 0 | 1 | 0 |
| Completeness, stability, performance | 3, 3, 4 | 3, 3, 4 | 3, 3, 4 |
| Total gap | 11 | **9** | 10 |
| Approach max draw calls (limit 220) | 208 | 213 | – |

Route: six segments at 45 fps, p95 33.4 ms, max 33.5 ms, 0 hitches. Approach, dwell and departure: 45 fps, 0 slow
frames. Richness is the one dimension still under Zürich: Zürich scores it against matched viewpoint photos, which
Basel lacks (Panoramax: 0), so Basel is held to the absolute 6-bin rule.

### Second station: York, compiled with no hand edits

Why York: a mid-size through station (11 platforms) with dense, well-tagged OSM (station `building:part` rows nearby,
212 traffic signals), 41 open-licence Commons photos, small extracts (North and East Yorkshire, 82 MB against 730 MB for
Basel), and a second region (`britain`), so the measured palette and the station rules are tested outside the Swiss
pack. Hands-on work: `streets`, `osm --rederive`, `visual`, `palette`, `kit` with `--only york`, and one line in
`STATION_KIT_PREVIEW_IDS`. The origin moved 2.2 m (the OSM node already sat on a track). The station building has no
height tag, so it takes the train-station default of 12 m; it spans the line, so the corridor part is a train-shed roof
with 9 m clearance.

Scorecard: [`evidence/2.4.61/york/score`](../stations/evidence/2.4.61/york/score/scorecard.md).

| Dimension | York (compiled) | Basel SBB (v2.4.61) |
| --- | --- | --- |
| Fidelity | 3 | 3 |
| Richness (median colour bins) | 2 (5) | 2 (4.5) |
| Roads | 1 | 1 |
| Completeness | 4 | 3 |
| Stability | 3 | 3 |
| Performance | 4 | 4 |
| Total gap | **9** | **9** |
| Station building IoU (parts) | 1.0 (3) | 0.99 (2) |

Route: six segments at 45 fps, 0 hitches. Dwell and departure: 0 slow frames. **Approach: one 333 ms frame** at
2,620 m before the stop (t = 144 s), with the kit ready since t ≈ 10 s and one new geometry first drawn in that second
(611 → 612). Basel's approach has none. Cause not found yet; it looks like a first-sight pipeline compile
([wien-approach-stall.md](../../perf/wien-approach-stall.md)).

### Neither kit is accepted

Both stay behind `?kits=`. What still holds them back:

- Detail and material and light need judges (gap 3 each, unscored).
- Richness: both stations lack matched viewpoint photos (Panoramax: 0 for Basel), so the absolute 6-bin rule applies;
  the measured palettes are mostly grey.
- Roads: junction surfaces and road widths, shared with Zürich.
- York: the 333 ms approach frame.

## Round 3: compiler fixes (v2.4.62)

Goal: close the four gaps left after round 2 inside the compiler, with no hand edits.

| Gap | Fix | Where |
| --- | --- | --- |
| No matched photos (richness held to the absolute 6-bin rule) | `viewpoints` adds Commons photos with a camera point (GeoData primary coordinate) and a `{{Location}}` heading; a busy-search error is no longer cached. York had no viewpoints file at all: it now has 7 Panoramax and 1 Commons picture, Basel 2 Commons | `tools/station-refs/lib/viewpoints.mjs` |
| Palette mostly grey | `palette` measures the matched photos first, then the Commons class photos (York: warm stone `#846855`, `#ba8f70`, `#e7bf93` now in the wall set) | `tools/station-refs/lib/palette.mjs` |
| Kit ground one pale plane | The road material used the sRGB tint as linear albedo (paving at 0.56); it now converts it. Ground cells inside OSM green are grass; the rest are asphalt lots or paving by 120 m block | `StationKitMaterials.ts`, `groundClasses` |
| York shed roof a flat slab | Through train sheds get a round vault (ridged when `roof:shape` is gabled or hipped) with a glazed crown band, iron ribs and glazed end screens; the wings get parallel vaults of about 25 m span. Crowns sit at the building height | `shedRoof`, `shedSpans` |
| York 333 ms approach frame | The kit precompile skipped ring B meshes that the distance LOD had hidden, so their pipeline compiled on first sight. While the kit compiles (before it joins the scene) every mesh is visible | `StationSurroundings.applyRingVisibility` |
| Basel approach draw calls 213 of 220 | Ring B chunks 2 km instead of 1 km: at most 4 facade draws instead of 16 | `RING_B_CHUNK_M` |

### York scorer pass, run 1 (before the vault-height fix)

Same scorer and settings as v2.4.61; no judges.

| Measure | v2.4.61 | v2.4.62 run 1 |
| --- | --- | --- |
| Approach max frame, slow frames | 333 ms, 1 | **33.5 ms, 0** |
| Approach max draw calls | 203 | **200** |
| Fidelity | 3 (no matched photo) | 2 (palette distance 0.61 to 5 matched photos) |
| Detail | – | 2 (edge density 0.28 × the matched photos) |
| Richness | 2 (5 bins, absolute rule) | 2 (colour variety 0.40 × the matched photos) |
| Completeness | 4 | 2 (the vaults stood on top of the 12 m walls and crossed the horizon in the 25 m sweep) |

The matched photos replace the "unmeasured" caps with measured ones, so fidelity and detail now show real gaps.
The completeness drop came from the vault height; the fix keeps the crown at the building height. Run 2 of York and
the Basel SBB pass follow in this PR.

### Scorer passes after the vault-height fix

Scorecards: [`evidence/2.4.62/york/score`](../stations/evidence/2.4.62/york/score/scorecard.md),
[`evidence/2.4.62/basel-sbb/score`](../stations/evidence/2.4.62/basel-sbb/score/scorecard.md). No judges.

| Dimension | York v2.4.61 | York v2.4.62 | Basel v2.4.61 | Basel v2.4.62 | Zürich HB (v2.4.52) |
| --- | --- | --- | --- | --- | --- |
| Fidelity | 3 (unmeasured) | 2 (palette 0.61) | 3 (unmeasured) | 2 (palette 0.69) | 2 |
| Detail | – | 2 (edges 0.29) | – | 3 | – |
| Richness | 2 | 2 (variety 0.40) | 2 | 2 (variety 0.46) | 3 |
| Roads | 1 | 1 | 1 | 1 | 0 |
| Completeness | 4 | 4 | 3 | 3 | 3 |
| Stability, performance | 3, 4 | 3, 4 | 3, 4 | 3, 4 | 3, 4 |

York approach: 45 fps, max frame 33.5 ms, 0 slow frames, max draw calls 200. York departure: one 117 ms frame 2.9 km
past the stop (run 1 of the same route had none; not reproduced, cause unknown). Basel SBB approach (earlier run,
same code for Basel): 0 slow frames, max draw calls 210 (213 in v2.4.61).

Neither kit reaches Zürich on every dimension: richness stays at 2 against Zürich's 3, now measured against matched
photos. Both stay behind `?kits=`.

Shared-code check on Zürich HB (boot kit): `probe:zurich` passes (ready 7.2 s, longest block after entry 0 ms, no frame
over 250 ms, view never frozen). `verify:visual` (run muted, sound steps skipped) shows the same failures as earlier
versions (window cruise 203 draw calls, triangle caps, empty ground cover); window-cruise triangles rose about 8 %
(1.25 M against 1.15–1.17 M) with the 2 km ring B chunks.

| Kit | v2.4.61 | v2.4.62 |
| --- | --- | --- |
| York exterior | ![York before](round-3/york-exterior-before.webp) | ![York after](round-3/york-exterior-after.webp) |
| Basel SBB exterior | ![Basel before](round-3/basel-sbb-exterior-before.webp) | ![Basel after](round-3/basel-sbb-exterior-after.webp) |
| Zürich HB exterior | – | ![Zurich after](round-3/zurich-hb-exterior-after.webp) |

