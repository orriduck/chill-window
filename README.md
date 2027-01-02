# Oreway → Emeril Junction

Review of [PR #964](https://github.com/orriduck/chill-window/pull/964) at `093a6c4704021c84a934412827ed4f66a551bcf2` on Apple M1 Max. The Itinerary displays 40 of 195 stations open in v2.4.41.86. The 61.739 km mapped line occupies 61.697 km on the game grid.

[Loading](loading.jpg) · [Itinerary](guide.jpg) · [Chase](station-chase-day.jpg) · [Platform](station-platform.jpg) · [Overhead](station-overhead-day.jpg) · [Seat 0](station-seat0-day.jpg) · [Seat 1](station-seat1-day.jpg)

[Switch](junction-switch.jpg) · [Wabush turnout](wabush-turnout.jpg) · [Branch split](wabush-wide.jpg) · [Oreway dwell](oreway-dwell.jpg) · [Departure](oreway-depart.jpg) · [Seam](oreway-seam.jpg)

[20 km](bridge-20.jpg) · [32 km](bridge-32.jpg) · [Overhead](bridge-32-high.jpg) · [Golden](bridge-32-golden.jpg) · [Night](bridge-32-night.jpg) · [40 km](bridge-40.jpg) · [54 km](bridge-54.jpg) · [Overhead](bridge-54-high.jpg)

## WebGPU

The moving samples use rendered frames at 960 × 540, DPR 1, after a five-second warm-up. The passes cover 638.2 m and 637.7 m through the northern bridge. The JPEGs are separate captures. [Frame measurements](perf.json) include absolute route positions and the measured interval.

| Camera | Frames | Time | FPS | p95 ms | Max ms | Over 50 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| WINDOW | 892 | 20.07 s | 44.45 | 33.4 | 33.5 | 0 |
| Chase | 902 | 20.05 s | 44.99 | 33.4 | 33.4 | 0 |

The pre-rebase station probe at `c5a01223` used 1440 × 900 DPR 1.5 and exceeded its triangle and draw-call limits. Exterior and horizon-180 averaged 34.84 and 34.70 FPS, both with 50 ms p95. The other eight shots averaged 44.53–45.25 FPS. All ten views registered zero floating or out-of-bounds trees. The partial runs and near-view scorecard did not accept completeness, stability or performance. Layout and route stability were outside this scoped run. The newer main changes the streamer, so these static diagnostics are historical.

## Strict full-leg comparison

| Leg | Base | P0/P1/P2 before | P0/P1/P2 after | Added | Worsened | Gone |
| --- | --- | --- | --- | ---: | ---: | --- |
| Oreway → Emeril Junction | 41c5cb55 | 0/2/0 | 0/0/0 | 0 | 0 | 2 P1 |
| Sept-Îles → Oreway | 3917628a | 0/0/1 | 0/0/1 | 0 | 0 | 0 |
| Port-Cartier → Sept-Îles | 3917628a | 0/0/7 | 0/0/7 | 0 | 0 | 0 |

The first row uses the opened draft because main ends at Oreway. Two spans had land under their decks. Their mapped abutments now bound the openings. The Wabush turnout starts at switch 3728572187. Shore edges at the long northern span remain coarse, and distant vegetation is sparse.

Typecheck, docs check, 120 tests in 25 files with one worker and eight scoped pack checks passed. Emeril pack `7dabe7bb3d8e` weighs 191,894 B raw and 91,281 B gzip, with meshopt and one instanced pair of bollards. Only Emeril was baked locally. The Oreway departure uses the published pack `ec73215e6ab9` from main. [Three saved-ride samples](oreway-seam.json) span 36.8 m from dwell to departure with full kit visibility.

The loading portrait is a painted adaptation of [QuincyMorgan’s CC0 photo](https://commons.wikimedia.org/wiki/File:Emeril_station,_Labrador.jpg). The real halt is 2.3 km north of the proposed boarding island. Map data © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright). Elevations are estimated from AWS Terrain Tiles.
