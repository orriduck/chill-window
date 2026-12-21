# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.211

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 13 levels; merge blocked by: stability, performance, stability (regressed), performance (regressed).

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **3** | 0 | – | – | cabin colours sit 0.13 further from the reference photos than the photos sit from each other (≤ 0.05 for 4) |
| Detail by view distance | **–** | 3 | – | – | – |
| Richness | **–** | 3 | – | – | – |
| Material and light | **–** | 3 | – | – | – |
| Completeness and correctness (blocks merge) | **3** | 0 | 3 | – | gaps, seams, z-fighting and light leaks are not measured automatically; the judges decide above 3 |
| Stability (blocks merge) | **2** | 1 | 4 | – | live LOD sweep (visible train parts against camera distance) not run |
| Performance (blocks merge) | **0** | 3 | 0 | – | seat-night: uncapped p95 frame 3.13 × the limit; seat-day: uncapped p95 frame 2.82 × the limit |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **performance** (caps at 0, −3; frame: route 100 %, seat 100 %, rank 3): seat-night: uncapped p95 frame 3.13 × the limit
2. **performance** (caps at 0, −3; frame: route 100 %, seat 100 %, rank 3): seat-day: uncapped p95 frame 2.82 × the limit
3. **stability** (caps at 2, −1; frame: route 100 %, seat 100 %, rank 1): live LOD sweep (visible train parts against camera distance) not run

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 47.172 | 0.173 | 12 | 44.78 | 14.7 ± 0 | 95.9 ± 0 | 161 | 508k | 180k |
| seat-night | 65.55 | 0.169 | 16 | 44.88 | 14.75 ± 0 | 106.4 ± 0 | 165 | 508k | 181k |

![seat-day](./seat-day.webp)
![seat-night](./seat-night.webp)

## Reference photos (SBB RABe 501 Giruno, Wikimedia Commons)

| Shot | Photo | Author, licence | Colour distance | Edge density render / photo | Palette bins render / photo |
| --- | --- | --- | --- | --- | --- |
| seat-day | [SBB 501 First Class Interior.jpg](https://commons.wikimedia.org/wiki/File:SBB_501_First_Class_Interior.jpg) | Superalbs, CC BY-SA 4.0 | 0.615 | 0.408 / 0.343 (1.19×) | 15 / 21 |
| seat-day | [Stadler EC250 - innoTrans 2016 (8).jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_-_innoTrans_2016_(8).jpg) | ubahnverleih, CC0 | 0.648 | 0.408 / 0.435 (0.94×) | 15 / 17 |
| seat-day | [InnoTrans 2016 (230) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(230)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.524 | 0.408 / 0.305 (1.34×) | 15 / 16 |

Colour, edge and palette numbers compare whole frames for seat-day, aisle, table only (cabin fills both frames). Photo-to-photo colour distance (the noise floor fidelity is measured against): seat-day 0.461, all 0.461. Missing references: seat-dusk, seat-night.

![seat-day vs photo](./ref-seat-day.webp)

## Material and light (cabin of the car the player sits in)

| Material | Triangles | Maps | Roughness | Receives shadow |
| --- | --- | --- | --- | --- |
| Merged_ArmchairRoot_matte_slate | 24.5k | normalMap, roughnessMap | 0.72 | 100 % |
| Merged_ArmchairRoot_theme_upholstery_primary | 19.2k | map, normalMap, roughnessMap | 1 | 100 % |
| Merged_ArmchairRoot_ext_swiss_white | 12.9k | none | 0.24 | 100 % |
| Merged_ArmchairRoot_theme_brass | 12.4k | map, normalMap, roughnessMap | 1 | 100 % |
| SeatShellVeneer / Merged_SeatShellVeneer | 9.2k | normalMap, colorNode, roughnessNode | 0.44 | 100 % |
| ext_slate_dark / wall_left_ext_slate_dark | 6k | map, normalMap, roughnessMap | 0.7 | 100 % |
| ext_slate_dark / wall_right_ext_slate_dark | 6k | map, normalMap, roughnessMap | 0.7 | 100 % |
| theme_brass / wall_left_theme_brass | 6k | map, normalMap, roughnessMap | 1 | 100 % |
| theme_brass / wall_right_theme_brass | 6k | map, normalMap, roughnessMap | 1 | 100 % |
| Merged_end_bulkheads_theme_brass | 4k | map, normalMap, roughnessMap | 1 | 100 % |
| Merged_ArmchairRoot_cab_console_glow | 3.7k | none | 0.18 | 100 % |
| Merged_ArmchairRoot_theme_headrest_accent | 3.7k | map, normalMap, roughnessMap | 0.94 | 100 % |
| LuggageFabric / Merged_LuggageFabric | 3.5k | normalMap | 0.86 | 0 % |
| gangway_bellows_ext_rubber | 3.2k | none | 0.9 | 100 % |
| window_reveal_liner | 3.1k | normalMap, roughnessMap | 0.82 | 100 % |
| window_gasket | 3.1k | none | 0.62 | 100 % |

Light: seat-day mean luma 87.65, crushed 0.14 %, blown 0 %; seat-night mean luma 75.77, crushed 2.11 %, blown 0.01 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-night clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.

## Performance (1 run; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): none.

Budgets: pass, initial JS 468.5 KB gzip. Console/page errors: 0.
