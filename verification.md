# Sept-Îles verification

## Measurements

Port-Cartier to Sept-Îles spans 39,676 game metres and 39,665.7 projected metres. The first comparison uses the integrated draft at `ca4a21162738c76740579660832e567374ec07db`. The leg did not exist on main. The Port-Cartier regression check uses `cfd8bece4d64c005c3948a834cab756cae45af4f`.

**The requested P0/P1 threshold is met. The strict gate still blocks on P2 regressions.** The route scan without image layers changed from 1/2/14 to 0/0/7 in P0/P1/P2 order. The adjacent Baie-Comeau to Port-Cartier leg held at 0/0/8 with no new or worsened findings.

The combined strict comparison includes the image layers. It counts even very small increases in measured size.

| Level | At ca4a21162738c76740579660832e567374ec07db | Now | Added | Worsened | Gone |
| --- | ---: | ---: | ---: | ---: | ---: |
| P0 | 1 | 0 | 0 | 0 | 1 |
| P1 | 2 | 0 | 0 | 0 | 2 |
| P2 | 158 | 120 | 5 | 58 | 43 |

Of 120 current P2 rows, 113 are image comparisons and seven are road measurements. The 58 increases include 53 ground comparisons, a grade change at km 13.188 (9.31% → 10.18%), two floating-point differences near km 7.623 and 7.907 and two road joins near km 23.052 and 23.148 (increases of 2.6 and 0.36 mm). The scan also warns about Port-Cartier’s bearing relative to the route chord and 13 steep terrain samples (maximum 154.5 m).

|Window (km)|Ground flags before → after|Labelled wrong area before → after|
|---|---:|---:|
|19.5–23.2|68 → 67|2.08% → 2.00%|
|13.13–13.14|34 → 35|27.40% → 27.48%|
|39.62–39.63|42 → 11|4.56% → 3.34%|

The full-leg scan covers the entire route. The layer comparison covers nine 600 m squares at the highway, estuary and yard. The level classifier identified no comparable vertically stacked pairs in these samples. The absence of level errors gives no independent clearance proof. This proposed railway has no matching real track over much of the bay. The map comparison also labels parts of the proposed alignment as ground mismatches. All findings are retained.

### Moving WebGPU on Apple M1 Max

Two 16-second samples with a five-second warmup on approach to the yard, with the 45 FPS cap in place.

|View|Moving km|FPS|Worst second|p95 ms|Max ms|Hitches|
|---|---|---:|---:|---:|---:|---:|
|seat|38.90-39.17|44.99|44.52|33.4|33.5|0|
|chase|38.90-39.17|44.78|42.59|33.4|33.4|0|

### Local checks

- Core plus the selected station, UI, track and region suites passed 208 tests across 40 files on the pre-Cleveland revision. The endpoint-only real-track checks, seamless ride, both station tests and About page passed 18 tests across five files after rebasing. Four targeted road and crossing cases passed. The earlier whole lineRoads run also flagged Innsbruck–Salzburg, outside this leg.
- TypeScript, docs, build, budget, release and Wrangler dry run passed. The budget check initially flagged a stale local Cleveland kit after the upstream update. Refreshing just that ignored pack resolved the check. No global bake was used.
- Sept-Îles pack `0c719998212c` totals 696,305 payload bytes and 345,430 bytes gzipped file by file. Port-Cartier remains `31e5acd5c7a4`. Initial JS is 535.6 KB gzip against 550 KB.
- Port-Cartier fit p90/max in metres was 0.31/1.81 inbound and 0.07/1.15 outbound. Sept-Îles was 0.05/0.06 inbound and 1.19/2.51 outbound. The yard guide matches 81% of 63 streets at km 39.62, up from 44% using the same integrated draft location. The platform frame improves measurement registration in the map tool. It does not add missing streets.


## Builds served

The 80 matched after views and the blind packet used `6edc5acc189adc017324bc54adf5ca5828ae1b56` (2.4.39.78). The final loading cover, wide guide, layers and FPS used `918c064d851fe8a5d2a328a2ab353ab85242f2a6` (2.4.39.79) after integrating Cleveland. The two Track B packs are identical on these after builds. Every capture job compared the served HTML, JS entry, pack index and both endpoint pack directories against local bytes.

### pre

```
stations/port-cartier/31e5acd5c7a4/
stations/sept-iles/b883790cd935/
163b214ee888314099ead9368b33e6e37f4e76adcce8d9ad09f2d1ce0b4ea050  index.html
7fc1f8ab7a08c85bf023fec39acde1b612074cb62d9bf3b235b8aeefaddf7e1a  assets/index-BiolkQxP.js
33762653de5d1c2ebaadb8b18706c4e8d942011e560ff78ae0058b529a9601c4  packs/index.json
```

### post

```
stations/port-cartier/31e5acd5c7a4/
stations/sept-iles/0c719998212c/
39cf6159f845e13d889dd100423dcaca77a0cae3a0dc97eaf6e62e935c5873c9  index.html
f7400926d64166dec5689745a21be2270c20fdce6bd0f3c60c2467c2be34c50f  assets/index-C3I-6UKz.js
c7453464a2ed8f84c3fcdf0f0628dc9e468db52376b85cd958fc35eb2ae7f545  packs/index.json
```

### wideguide

```
stations/port-cartier/31e5acd5c7a4/
stations/sept-iles/0c719998212c/
d26d80f3d34814a3b127bd9748b689519314e10f9f2b7c96732dbd8cad094dc8  index.html
a1bd44542047865723acea4dadd0f25371a4f5dfd3fe2b47bc5b4169e09eafc2  assets/index-CUoG0Ftr.js
c7453464a2ed8f84c3fcdf0f0628dc9e468db52376b85cd958fc35eb2ae7f545  packs/index.json
```

### newboot

```
stations/port-cartier/31e5acd5c7a4/
stations/sept-iles/0c719998212c/
d26d80f3d34814a3b127bd9748b689519314e10f9f2b7c96732dbd8cad094dc8  index.html
a1bd44542047865723acea4dadd0f25371a4f5dfd3fe2b47bc5b4169e09eafc2  assets/index-CUoG0Ftr.js
c7453464a2ed8f84c3fcdf0f0628dc9e468db52376b85cd958fc35eb2ae7f545  packs/index.json
```

### fps

```
stations/port-cartier/31e5acd5c7a4/
stations/sept-iles/0c719998212c/
d26d80f3d34814a3b127bd9748b689519314e10f9f2b7c96732dbd8cad094dc8  index.html
a1bd44542047865723acea4dadd0f25371a4f5dfd3fe2b47bc5b4169e09eafc2  assets/index-CUoG0Ftr.js
c7453464a2ed8f84c3fcdf0f0628dc9e468db52376b85cd958fc35eb2ae7f545  packs/index.json
```
