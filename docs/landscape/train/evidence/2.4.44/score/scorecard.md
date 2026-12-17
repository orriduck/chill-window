# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.44

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 5 levels; merge blocked by: detail (regressed), material (regressed).

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 1.91 (1) | cabin colours sit 0.23 further from the reference photos than the photos sit from each other (≤ 0.10 to pass) |
| Detail by view distance | **2** | 1 | – | 1.55 (1) | – |
| Richness | **1** | 2 | – | 1.45 (1) | – |
| Material and light | **2** | 1 | – | 1.82 (1) | – |
| Completeness and correctness (blocks merge) | **3** | 0 | 3 | 2.73 (1) | gaps, seams, z-fighting and light leaks are not measured automatically; the judges decide above 3 |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (largest gap first)

1. **fidelity** (caps at 2, −1): cabin colours sit 0.23 further from the reference photos than the photos sit from each other (≤ 0.10 to pass)

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 50.062 | 0.134 | 12 | 46.13 | 3.2 ± 0.79 | 4.2 ± 0.7 | 161 | 677k | 187k |
| seat-dusk | 49.169 | 0.145 | 11 | 45.24 | 3.26 ± 0.13 | 3.8 ± 0.2 | 165 | 646k | 187k |
| seat-night | 49.203 | 0.147 | 14 | 45.07 | 3.17 ± 0.14 | 3.8 ± 0.2 | 165 | 645k | 187k |
| aisle | 85.269 | 0.15 | 13 | 45.01 | 3.18 ± 0.19 | 3.6 ± 0.3 | 162 | 645k | 187k |
| window | 38.429 | 0.15 | 9 | 45.44 | 2.98 ± 0.05 | 4.4 ± 1.6 | 128 | 520k | 162k |
| table | 87.576 | 0.067 | 10 | 44.94 | 2.99 ± 0.1 | 3.6 ± 0.2 | 148 | 558k | 187k |
| ext-front | 4.783 | 0.646 | 12 | 44.12 | 3.1 ± 0.3 | 5.57 ± 6 | 123 | 1983k | 952k |
| ext-side | 24.414 | 0.38 | 8 | 45.03 | 2.67 ± 0.06 | 3.17 ± 0.2 | 93 | 621k | 158k |
| bogie | 58.743 | 0.206 | 7 | 45.15 | 2.64 ± 0.11 | 3.2 ± 0.2 | 93 | 606k | 158k |
| roof | 19.126 | 0.482 | 10 | 45.16 | 2.59 ± 0.3 | 3.2 ± 0.2 | 93 | 725k | 222k |
| passing | 4.333 | 0.436 | 10 | 45.2 | 2.67 ± 0.12 | 3.17 ± 0.3 | 93 | 619k | 292k |

![seat-day](./seat-day.webp)
![seat-dusk](./seat-dusk.webp)
![seat-night](./seat-night.webp)
![aisle](./aisle.webp)
![window](./window.webp)
![table](./table.webp)
![ext-front](./ext-front.webp)
![ext-side](./ext-side.webp)
![bogie](./bogie.webp)
![roof](./roof.webp)
![passing](./passing.webp)

## Reference photos (SBB RABe 501 Giruno, Wikimedia Commons)

| Shot | Photo | Author, licence | Colour distance | Edge density render / photo | Palette bins render / photo |
| --- | --- | --- | --- | --- | --- |
| seat-day | [SBB 501 First Class Interior.jpg](https://commons.wikimedia.org/wiki/File:SBB_501_First_Class_Interior.jpg) | Superalbs, CC BY-SA 4.0 | 0.644 | 0.222 / 0.343 (0.65×) | 14 / 21 |
| seat-day | [Stadler EC250 - innoTrans 2016 (8).jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_-_innoTrans_2016_(8).jpg) | ubahnverleih, CC0 | 0.722 | 0.222 / 0.435 (0.51×) | 14 / 17 |
| seat-day | [InnoTrans 2016 (230) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(230)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.685 | 0.222 / 0.305 (0.73×) | 14 / 16 |
| aisle | [Inside the new Giruno train 2019-05-13 1.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_1.jpg) | Gefyrotes, CC BY-SA 4.0 | 0.563 | 0.214 / 0.37 (0.58×) | 15 / 19 |
| aisle | [SBB Giruno by Stadler (32932027547).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(32932027547).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.581 | 0.214 / 0.412 (0.52×) | 15 / 15 |
| aisle | [SBB Giruno by Stadler (47824061852).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(47824061852).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.592 | 0.214 / 0.349 (0.61×) | 15 / 14 |
| window | [Inside the new Giruno train 2019-05-13 5.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_5.jpg) | Gefyrotes, CC BY-SA 4.0 | – | – | – |
| window | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 015.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_015.jpg) | Raboe001, CC BY-SA 3.0 de | – | – | – |
| table | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 003.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_003.jpg) | Raboe001, CC BY-SA 3.0 de | 0.795 | 0.097 / 0.396 (0.24×) | 11 / 14 |
| table | [InnoTrans 2016 (236) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(236)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.72 | 0.097 / 0.294 (0.33×) | 11 / 18 |
| ext-front | [EC250 "Giruno" on test run.jpg](https://commons.wikimedia.org/wiki/File:EC250_%22Giruno%22_on_test_run.jpg) | Daniel Wipf, CC BY-SA 4.0 | – | – | – |
| ext-front | [FFS RABe 501 023 Wallis Brescia 20240714.jpg](https://commons.wikimedia.org/wiki/File:FFS_RABe_501_023_Wallis_Brescia_20240714.jpg) | Moliva, CC BY-SA 4.0 | – | – | – |
| ext-front | [Stadler EC250 - innoTrans 2016 (3).jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_-_innoTrans_2016_(3).jpg) | ubahnverleih, CC0 | – | – | – |
| ext-side | [Stadler EC250 Innotrans 2016 01.jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_Innotrans_2016_01.jpg) | PetrS., CC BY-SA 4.0 | – | – | – |
| ext-side | [3 FFS B7 501 93 85 6 501 201-1 Erstfeld 250617.jpg](https://commons.wikimedia.org/wiki/File:3_FFS_B7_501_93_85_6_501_201-1_Erstfeld_250617.jpg) | NAC, CC BY-SA 4.0 | – | – | – |
| bogie | [Stadler EC250 Innotrans 2016 08.jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_Innotrans_2016_08.jpg) | PetrS., CC BY-SA 4.0 | – | – | – |
| roof | [Giruno Bellinzona.jpg](https://commons.wikimedia.org/wiki/File:Giruno_Bellinzona.jpg) | E235JREMU, CC BY-SA 4.0 | – | – | – |
| passing | [SBB RABe 501 004 Erlen.jpg](https://commons.wikimedia.org/wiki/File:SBB_RABe_501_004_Erlen.jpg) | Plutowiki, CC0 | – | – | – |
| passing | [SBB RABe 501 Erlen.jpg](https://commons.wikimedia.org/wiki/File:SBB_RABe_501_Erlen.jpg) | Plutowiki, CC0 | – | – | – |

Colour, edge and palette numbers compare whole frames for seat-day, aisle, table only (cabin fills both frames). Photo-to-photo colour distance (the noise floor fidelity is measured against): seat-day 0.461, aisle 0.393, table 0.488, all 0.447. Missing references: seat-dusk, seat-night.

![seat-day vs photo](./ref-seat-day.webp)
![aisle vs photo](./ref-aisle.webp)
![window vs photo](./ref-window.webp)
![table vs photo](./ref-table.webp)
![ext-front vs photo](./ref-ext-front.webp)
![ext-side vs photo](./ref-ext-side.webp)
![bogie vs photo](./ref-bogie.webp)
![roof vs photo](./ref-roof.webp)
![passing vs photo](./ref-passing.webp)

## Material and light (cabin of the car the player sits in)

| Material | Triangles | Maps | Roughness | Receives shadow |
| --- | --- | --- | --- | --- |
| Merged_ArmchairRoot_matte_slate | 24.5k | none | 0.4 | 100 % |
| Merged_ArmchairRoot_theme_upholstery_primary | 19.2k | map, normalMap, roughnessMap | 1 | 100 % |
| Merged_ArmchairRoot_ext_swiss_white | 12.9k | none | 0.24 | 100 % |
| Merged_ArmchairRoot_theme_brass | 12.4k | map, normalMap, roughnessMap | 1 | 100 % |
| Merged_ArmchairRoot_theme_wood | 9.2k | normalMap, roughnessMap, colorNode | 1 | 100 % |
| ext_slate_dark / wall_left_ext_slate_dark | 6k | map, normalMap, roughnessMap | 0.7 | 100 % |
| ext_slate_dark / wall_right_ext_slate_dark | 6k | map, normalMap, roughnessMap | 0.7 | 100 % |
| theme_brass / wall_left_theme_brass | 6k | map, normalMap, roughnessMap | 1 | 100 % |
| theme_brass / wall_right_theme_brass | 6k | map, normalMap, roughnessMap | 1 | 100 % |
| Merged_bogie_0_cast_iron | 5.4k | normalMap, roughnessMap | 1.3 | 100 % |
| Consolidated_matte-dielectric / Consolidated_matte-dielectric_Trim | 4.1k | none | 0.84 | 100 % |
| Merged_end_bulkheads_theme_brass | 4k | map, normalMap, roughnessMap | 1 | 100 % |
| Merged_ArmchairRoot_cab_console_glow | 3.7k | none | 0.18 | 100 % |
| Merged_ArmchairRoot_theme_headrest_accent | 3.7k | map, normalMap, roughnessMap | 0.94 | 100 % |
| Merged_bogie_0_ext_wheel_steel | 3.3k | normalMap, roughnessMap | 0.96 | 100 % |
| Merged_bogie_0_ext_ivory | 2.9k | map, normalMap, roughnessMap | 1 | 100 % |

Light: seat-day mean luma 85.52, crushed 0.02 %, blown 0 %; seat-dusk mean luma 73.1, crushed 6.69 %, blown 0 %; seat-night mean luma 72.14, crushed 13.05 %, blown 0 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 53 parts, day 30 m 53 parts, day 60 m 53 parts, day 120 m 53 parts, day 250 m 53 parts, day 500 m 53 parts, day 1000 m 53 parts, day 1600 m 53 parts, night 15 m 55 parts, night 30 m 55 parts, night 60 m 55 parts, night 120 m 55 parts, night 250 m 55 parts, night 500 m 55 parts, night 1000 m 55 parts, night 1600 m 55 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (3 runs; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): ext-front 2054k (2.42×).

Budgets: pass, initial JS 534.5 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.91 | 1.91, 1.82, 1.91 | 4 | 1 |
| detail | 1.55 | 1.55, 1.55, 1.55 | 4 | 1 |
| richness | 1.45 | 1.45, 1.45, 1.36 | 4 | 1 |
| material | 1.82 | 1.73, 1.82, 2 | 4 | 1 |
| completeness | 2.73 | 2.73, 2.27, 2.73 | 4 | 1 |

Judge notes: judge-1 passing: Render nose is a flat blunt wedge and body is plain with no door detail or seams. · judge-1 ext-side: Render body is flat painted panels with grey blank windows, no gasket, vents or underframe detail. · judge-1 ext-front: Render nose lacks the real red mask shape and windows are blank black slabs. · judge-1 table: Render table is flat blue with no stitched fabric seats and floor reads as blocky noise. · judge-1 roof: Render roof is a plain dark slab with a few circles, no real roof equipment. · judge-1 aisle: Render seats are blocky with flat dark fabric and no wood panelling or luggage racks. · judge-1 seat-day: Render lacks wood panels, door and signage and seat stitching. · judge-1 bogie: Render door is a flat red slab with smudge texture and a tiny blank bogie, no cables or coupling. · judge-1 window: Render window is a bare frame with no vent strip, perforation or tray details. · judge-1 seat-dusk: Seat and table props read but the cabin is dark with flat light and floating lamp glow. · judge-1 seat-night: Night cabin is nearly black with window showing nothing, light does not pool on surfaces. · judge-2 passing: Render body is flat white with thin stripe; nose and window band shape differ from the real train, large dark windows. · judge-2 seat-dusk: Seat and table props are blocky and generic; night light is flat with little shadow under seat and kettle. · judge-2 ext-side: Render side is flat painted surfaces with grey blank windows, no roof vents, no underfloor equipment, smeared door. · judge-2 ext-front: Render nose is a different shape with thin red line, no big red front, no gloss; bogies are tiny. · judge-2 table: Render table is a plain blue slab with a smooth steam blob; seat fabric and floor read as noise, no small props. · judge-2 roof: Roof is a flat dark slab with a few discs, no real roof equipment; car ends are blocky. · judge-2 aisle: Render seats are blocky, no blue dotted fabric, floor and seat bases plain, no wooden panels or doors. · judge-2 seat-night: Window outside is almost black with no reflections; seat and table are generic shapes with flat lighting. · judge-2 seat-day: Render window and seat edge are plain slabs, no wood, no luggage racks, no signs. · judge-2 bogie: Render door and window are flat panels with a smudged red patch; bogie and wheels are tiny blobs. · judge-2 window: Render window frame is a plain dark bevel, no perforated film, no vent grille, no sill or table props. · judge-3 passing: Render body is flat white with plain stripe, no panel seams, generic nose. · judge-3 seat-dusk: Seat and cabin shapes are right but surfaces are flat and the night light is unrealistic. · judge-3 ext-side: Render has grey slab windows, no roof vents, no bogie detail, wrong window shape. · judge-3 ext-front: Render nose is simplified, shallow and lacks the red face and cab detail. · judge-3 table: Render table lights are flat and dark with a blue cast, and the props are sparse. · judge-3 roof: Render roof is a flat blue-black slab with few fittings and no real pantograph detail. · judge-3 aisle: Render seats are blocky with flat black fabric and the cabin lacks the real signs and racks. · judge-3 seat-night: The window glass is pitch black and the interior is flat lit. · judge-3 seat-day: Render has no wood panelling, no door bay and no signs, and the glass is clear without reflections. · judge-3 bogie: Render door has a blurry smudge texture, flat painted body and a stubby bogie. · judge-3 window: Render window has no perforated pane, no vent grille, no tray or props on the sill.
