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

**Shot-based scores are invalid.** All 11 shot pack images of this run have the same MD5 (each shows the platform
view). A Zürich HB run in another worktree the same evening has the same fault, so it is in the capture path, not in
the Basel kit. Fidelity, detail, richness and the horizon sweep from this run mean nothing until that is fixed. Another
worker owns the fix.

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
every shot. Valid as frame-time numbers; the frames themselves may not be the intended camera. The static
triangle caps (850 k, 1.1 M) fail in 8 shots; they are diagnostics only (PR #254), and Zürich exceeds them too.

**Approach, dwell, departure (P2, P3).** Not measured: the real-time approach run was still going at the 22:12 stop
and was stopped. No scorecard was written.

## Time from zero to scored

21:13 start, 21:14 first kit, 21:35 full-data kit, 21:48 scorer started (lock wait), shot pack, route and layout done
by 21:56. Hands-on work: one line of code and five commands. Most of the time was the 730 MB extract download and
the GPU queue; neither repeats per station once the extracts are kept.

## Next

1. Fix the capture fault, then rescore Basel with judges for fidelity, detail and richness.
2. Rederive all old station cards from the extracts (one batch, `--keep-extracts`) and kit them behind the flag.
3. Batch-score them and rank causes by frame share times gap.
4. Station building parts: take them from swissBUILDINGS3D or OSM `building:part` where a card has one part only.
