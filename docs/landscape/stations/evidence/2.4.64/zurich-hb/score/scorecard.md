# Landscape scorecard: Zürich HB (`zurich-hb`), v2.4.64

Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in `scripts/lib/landscapeScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 10 levels; merge blocked by: completeness, stability, performance, richness (regressed), completeness (regressed), stability (regressed), performance (regressed).

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 1.6 (1) | layout not measured (run verify:stations --layout) |
| Detail by view distance | **2** | 1 | – | 1.6 (1) | – |
| Richness | **1** | 2 | – | 1.2 (1) | – |
| Material and light | **1** | 2 | – | 1 (1) | – |
| Roads against the OSM network | **2** | 1 | – | 2 (1) | roads not measured |
| Completeness and correctness (blocks merge) | **2** | 1 | – | 1.6 (1) | horizon sweep not measured |
| Stability (blocks merge) | **2** | 1 | – | – | stability tests not run |
| Performance (blocks merge) | **2** | 1 | – | – | route stability run not measured |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **fidelity** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): layout not measured (run verify:stations --layout)
2. **stability** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): stability tests not run
3. **performance** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): route stability run not measured

Other causes: detail/richness/material ≤ 1: judges name far-terrain + near-ground + track + trees + buildings + roads + water + station in 1 note clauses, e.g. "item-05: B: everything is one pale grey stone colour with flat light"; detail/richness/material ≤ 1: judges name near-ground in 4 note clauses, e.g. "item-02: beige ground patches with a visible seam line fill the right half"; detail/richness/material ≤ 1: judges name trees in 3 note clauses, e.g. "item-03: the big tree mass"; completeness ≤ 2: horizon sweep not measured; detail/richness/material ≤ 1: judges name buildings in 19 note clauses, e.g. "item-01: grey slab blocks)"; detail/richness/material ≤ 1: judges name roads in 13 note clauses, e.g. "item-01: ground beside the road is a flat pale teal sheet"; detail/richness/material ≤ 1: judges name station in 7 note clauses, e.g. "item-01: B: the big dark station roof on the left is missing (only a low far canopy"; roads ≤ 2: roads not measured

## Horizon sweep (completeness)


## Roads (OSM street channel against top-down renders)

Not measured: run with --parts roads.

## Matched viewpoints (fidelity, detail, richness)

| Viewpoint | Licence | Colour distance | Edge density render / photo | Palette bins render / photo | Skyline IoU |
| --- | --- | --- | --- | --- | --- |
| [panoramax-005e2eee](https://api.panoramax.xyz/#focus=pic&pic=005e2eee-1b37-43c8-9480-c97d10e2ab06) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-15fe5792](https://api.panoramax.xyz/#focus=pic&pic=15fe5792-e07d-44c3-82dd-fd95d356443f) | CC-BY-SA-4.0 | left out: no sky at the top of the frame (indoor, tunnel or night) | | | |
| [panoramax-58269fe2](https://api.panoramax.xyz/#focus=pic&pic=58269fe2-1686-4539-9fc6-3f50bc0b7d73) | CC-BY-SA-4.0 | 0.527 | 0.233 / 0.246 (0.95×) | 8 / 16 | 0.798 |
| [panoramax-3183f856](https://api.panoramax.xyz/#focus=pic&pic=3183f856-b609-495a-a93f-51f0cfe52c28) | CC-BY-SA-4.0 | 0.369 | 0.263 / 0.384 (0.68×) | 7 / 11 | 0.762 |
| [panoramax-5fb8c308](https://api.panoramax.xyz/#focus=pic&pic=5fb8c308-4bce-451a-b742-92187c986876) | CC-BY-SA-4.0 | 0.484 | 0.294 / 0.339 (0.87×) | 9 / 14 | 0.829 |
| [panoramax-e19d1eaf](https://api.panoramax.xyz/#focus=pic&pic=e19d1eaf-19b4-4109-9db6-8ada7a9c4e25) | CC-BY-SA-4.0 | 0.408 | 0.243 / 0.299 (0.81×) | 7 / 13 | 0.818 |
| [panoramax-bacac31f](https://api.panoramax.xyz/#focus=pic&pic=bacac31f-ff10-4d79-8797-177570649179) | CC-BY-SA-4.0 | 0.437 | 0.262 / 0.334 (0.78×) | 6 / 18 | 0.796 |
| [panoramax-ba6f7220](https://api.panoramax.xyz/#focus=pic&pic=ba6f7220-0889-4c40-9739-3595e8f2cbf4) | CC-BY-SA-4.0 | left out: the "sky" is grey and dim (a ceiling or tunnel, not sky) | | | |

![panoramax-58269fe2](./ref-panoramax-58269fe2.webp)
![panoramax-3183f856](./ref-panoramax-3183f856.webp)
![panoramax-5fb8c308](./ref-panoramax-5fb8c308.webp)
![panoramax-e19d1eaf](./ref-panoramax-e19d1eaf.webp)

_Photos: Panoramax contributors, licence per row (link). Renders and photos are cropped to the same frame; poses are approximate (station frame, 2.2 m eye)._

Missing references: **platform**: Commons platform photo: add it to refs/zurich-hb.manual.json "viewpoints" with lat, lon and heading read off the OSM map (platform number, canopy line); **arrive**: Cab-ride or window video in the card (look only): note the timestamp and the route distance in "viewpoints" with "serves": ["arrive"]; no frame is copied; **depart**: As arrive, for the departure side; **exterior**: Google Earth view at the station building (look only): pass it with --earth-view; or a Commons exterior photo with its camera point; **skyline**: Commons or Panoramax photo from a raised point (bridge, tower) looking at the skyline bearing in the card; add its camera point and heading; **aerial**: Google Earth oblique view (look only, --earth-view) or a Commons aerial photo with a known camera point; **horizon**: Panoramax 360° picture from a raised open point within 2 km, or a Commons panorama with its camera point

## Near shots (station kit pixels)

| Shot | Mask % | Edge density | Row periodicity | Palette bins |
| --- | --- | --- | --- | --- |

Materials in the scene near the stop (largest first): 

## Performance: frame-time stability on the route run

Route run not measured.

### Render load at the station shots (diagnostic, not scored; 0 runs, mean ± spread)

| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |
| --- | --- | --- | --- | --- | --- | --- |

Budgets: fail. Console/page errors: 0. Stability tests: fail.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.6 | 1.6, 1.2, 1.6 | 4 | 1 |
| detail | 1.6 | 1.4, 1.6, 1.6 | 4 | 1 |
| richness | 1.2 | 1.4, 1, 1.2 | 4 | 1 |
| material | 1 | 1, 1, 1 | 4 | 1 |
| completeness | 1.6 | 1.6, 1.6, 2 | 4 | 1 |
| roads | 2 | 2, 1.6, 2 | 4 | 1 |
