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

## Scorecard against Zürich HB (v2.4.39)

PENDING
