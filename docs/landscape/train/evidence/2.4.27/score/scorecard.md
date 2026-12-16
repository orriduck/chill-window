# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.29

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 8 levels; merge blocked by: completeness.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 2 (1) | cabin colours sit 0.22 further from the reference photos than the photos sit from each other (≤ 0.10 to pass) |
| Detail by view distance | **1** | 2 | – | 1.27 (1) | – |
| Richness | **1** | 2 | – | 1.36 (1) | – |
| Material and light | **1** | 2 | – | 1.36 (1) | – |
| Completeness and correctness (blocks merge) | **2** | 1 | 3 | 2.27 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (largest gap first)

1. **fidelity** (caps at 2, −1): cabin colours sit 0.22 further from the reference photos than the photos sit from each other (≤ 0.10 to pass)

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 49.913 | 0.136 | 12 | 45.32 | 3.1 ± 0.81 | 4 ± 0.9 | 161 | 678k | 187k |
| seat-dusk | 49.404 | 0.151 | 11 | 45.33 | 3.26 ± 0.3 | 3.93 ± 0.6 | 165 | 645k | 187k |
| seat-night | 49.681 | 0.148 | 14 | 45.22 | 3.08 ± 0.52 | 3.73 ± 0.4 | 165 | 646k | 187k |
| aisle | 85.262 | 0.152 | 14 | 45.01 | 3.37 ± 0.27 | 3.97 ± 0.3 | 162 | 645k | 187k |
| window | 38.367 | 0.154 | 9 | 45.09 | 3.03 ± 0.33 | 4.07 ± 1 | 128 | 520k | 162k |
| table | 87.513 | 0.067 | 10 | 45.01 | 2.99 ± 0.35 | 3.57 ± 0.8 | 148 | 559k | 187k |
| ext-front | 5.235 | 0.589 | 12 | 44.98 | 2.92 ± 0.04 | 5.43 ± 4.3 | 122 | 1982k | 952k |
| ext-side | 24.486 | 0.363 | 7 | 45.25 | 2.66 ± 0.08 | 3.27 ± 0.1 | 92 | 621k | 158k |
| bogie | 58.762 | 0.214 | 7 | 44.71 | 2.57 ± 0.03 | 3.1 ± 0.2 | 92 | 606k | 158k |
| roof | 19.539 | 0.475 | 10 | 44.97 | 2.65 ± 0.24 | 3.27 ± 0.3 | 92 | 725k | 222k |
| passing | 4.71 | 0.414 | 10 | 44.89 | 2.66 ± 0.23 | 3.33 ± 0.5 | 92 | 619k | 292k |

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
| seat-day | [SBB 501 First Class Interior.jpg](https://commons.wikimedia.org/wiki/File:SBB_501_First_Class_Interior.jpg) | Superalbs, CC BY-SA 4.0 | 0.642 | 0.238 / 0.343 (0.69×) | 14 / 21 |
| seat-day | [Stadler EC250 - innoTrans 2016 (8).jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_-_innoTrans_2016_(8).jpg) | ubahnverleih, CC0 | 0.722 | 0.238 / 0.435 (0.55×) | 14 / 17 |
| seat-day | [InnoTrans 2016 (230) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(230)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.692 | 0.238 / 0.305 (0.78×) | 14 / 16 |
| aisle | [Inside the new Giruno train 2019-05-13 1.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_1.jpg) | Gefyrotes, CC BY-SA 4.0 | 0.561 | 0.218 / 0.37 (0.59×) | 15 / 19 |
| aisle | [SBB Giruno by Stadler (32932027547).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(32932027547).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.578 | 0.218 / 0.412 (0.53×) | 15 / 15 |
| aisle | [SBB Giruno by Stadler (47824061852).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(47824061852).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.588 | 0.218 / 0.349 (0.62×) | 15 / 14 |
| window | [Inside the new Giruno train 2019-05-13 5.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_5.jpg) | Gefyrotes, CC BY-SA 4.0 | – | – | – |
| window | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 015.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_015.jpg) | Raboe001, CC BY-SA 3.0 de | – | – | – |
| table | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 003.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_003.jpg) | Raboe001, CC BY-SA 3.0 de | 0.758 | 0.098 / 0.396 (0.25×) | 10 / 14 |
| table | [InnoTrans 2016 (236) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(236)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.702 | 0.098 / 0.294 (0.33×) | 10 / 18 |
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
| ext_slate_dark / wall_left_ext_slate_dark | 6k | map, normalMap, roughnessMap | 1.05 | 100 % |
| ext_slate_dark / wall_right_ext_slate_dark | 6k | map, normalMap, roughnessMap | 1.05 | 100 % |
| theme_brass / wall_left_theme_brass | 6k | map, normalMap, roughnessMap | 1 | 100 % |
| theme_brass / wall_right_theme_brass | 6k | map, normalMap, roughnessMap | 1 | 100 % |
| Merged_bogie_0_cast_iron | 5.4k | normalMap, roughnessMap | 1.3 | 100 % |
| Consolidated_matte-dielectric / Consolidated_matte-dielectric_Trim | 4.1k | none | 0.84 | 100 % |
| Merged_end_bulkheads_theme_brass | 4k | map, normalMap, roughnessMap | 1 | 100 % |
| Merged_ArmchairRoot_cab_console_glow | 3.7k | none | 0.18 | 100 % |
| Merged_ArmchairRoot_theme_headrest_accent | 3.7k | map, normalMap, roughnessMap | 0.94 | 100 % |
| Merged_bogie_0_ext_wheel_steel | 3.3k | normalMap, roughnessMap | 0.96 | 100 % |
| Merged_bogie_0_ext_ivory | 2.9k | map, normalMap, roughnessMap | 1 | 100 % |

Light: seat-day mean luma 85.07, crushed 0.02 %, blown 0 %; seat-dusk mean luma 73.38, crushed 7.36 %, blown 0 %; seat-night mean luma 72.04, crushed 13.24 %, blown 0 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 52 parts, day 30 m 52 parts, day 60 m 52 parts, day 120 m 52 parts, day 250 m 52 parts, day 500 m 52 parts, day 1000 m 52 parts, day 1600 m 52 parts, night 15 m 54 parts, night 30 m 54 parts, night 60 m 54 parts, night 120 m 54 parts, night 250 m 54 parts, night 500 m 54 parts, night 1000 m 54 parts, night 1600 m 54 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (3 runs; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): ext-front 2053k (2.42×).

Budgets: pass, initial JS 531.5 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 2 | 1.64, 2, 2 | 4 | 1 |
| detail | 1.27 | 1.27, 1.73, 1.27 | 4 | 1 |
| richness | 1.36 | 1.27, 1.55, 1.36 | 4 | 1 |
| material | 1.36 | 1.36, 2.18, 1.36 | 4 | 1 |
| completeness | 2.27 | 2, 2.82, 2.27 | 4 | 1 |

Judge notes: judge-1 table: Render: whole scene washed in flat blue light, table is a plain slab with painted seams, carpet is a blocky low-res pattern, seats read as dark boxes. · judge-1 seat-dusk: Night render: tree foliage outside the window is lit as bright as day while the sky is dark; wall panels and table are flat untextured with no contact shadow under the kettle. · judge-1 window: Render: window frame and sill are plain grey slabs with no gasket, frit dots or sill grille; seat headrest is cut off at frame edge with blurred red texture. · judge-1 aisle: Render: seats are black blocks with oversized red headrest covers, no blue fabric or wood-veneer seat backs; aisle floor is flat and lighting has no contact shadows. · judge-1 roof: Render: roof is a flat black slab with a few painted circles, no roof equipment or pantograph detail; white body shows panel seams and window posts the real train lacks. · judge-1 ext-front: Render: nose shape is low and blunt, separate black front skirt slab; intermediate cars have separate dark windows with posts and red doors not matching the continuous band; bogies hidden. · judge-1 passing: Render: cab car nose looks clipped/intersecting with the following car's body; coaches have individual window boxes and visible panel grid instead of the real continuous black window band. · judge-1 bogie: Render: bogie is just two small wheel discs under a flat black skirt, no frame, springs, dampers or cables; body has grid panel seams and a door painted flat red. · judge-1 ext-side: Render: no SBB logo or lettering, flat grey windows with no reflection, panel grid seams across the white body, thin red stripe instead of real red roofline band; bogies are tiny wheel stubs. · judge-1 seat-night: Night render: walls, sill and table are flat untextured surfaces; kettle and notebook sit without contact shadow; glass shows no interior reflection at night. · judge-1 seat-day: Render: seat is a dark slab with a red block, no fabric pattern or wood shell; strong blue cast and blurry glow over the kettle; window has no frame gasket. · judge-2 table: Render table is flat and dark with few props; seat fabric and carpet look pixelated, no contact shadows. · judge-2 seat-dusk: Seat and cabin shapes read right with warm light, but surfaces are smooth and generic, props are few. · judge-2 window: Render window is a plain black frame with no vent grille, perforated film, sill detail or table props. · judge-2 aisle: Render seats are blocky with flat black fabric, no wood panels, no luggage racks matching real, bare ceiling and walls. · judge-2 roof: Render roof is a flat dark slab with few discs, wrong nose shape, no pantograph detail, gangways black blocks. · judge-2 ext-front: Render nose is a smooth blob with wrong red shape, no wipers, grilles or coupler detail, and the livery differs. · judge-2 passing: Render has uniform dark windows, plain stripes, no door handrails, no logos, nose mostly hidden. · judge-2 bogie: Render has no hoses, no bogie parts, no air springs; the bogie is tiny blobs and the gangway a black block. · judge-2 ext-side: Render side has square dark windows with no rounded frames, no SBB logo, no labels, no roof vents, no skirt panels. · judge-2 seat-night: Night cabin is mostly dark; window shows pitch black and seats have little detail beyond red headrests. · judge-2 seat-day: Render has bright washed lighting, no wood panelling, no display screen, no raised floor platforms, a flat dark table. · judge-3 table: Render table is a flat slab with a cutout cup holder; carpet texture shows blocky pixel tiling and the whole scene has a flat blue cast with no contact shadows. · judge-3 seat-dusk: Dusk cabin reads well, but the seat back is a flat black slab with a painted red headrest panel, and the kettle has an odd glowing steam blob. · judge-3 window: Render window has a plain bevelled frame and a flat grey sill, with no dot-frit border, no louvred sill grille and no gasket detail. · judge-3 aisle: Render seats are black instead of the blue dotted moquette and lack the wood-veneer backs; the ceiling grid reads as tiled panels and the light is flat. · judge-3 roof: Render cars have vertical panel seams and window posts the real body lacks, and the rightmost car shows a black band with no windows; the gangways are wide black blocks. · judge-3 ext-front: Render nose is too short and blunt, with a black skirt slab; the cab-car side shows one long black window band, and the bogies are hidden in a dark skirt. · judge-3 passing: In the render, the cab nose pokes out below and in front of an intermediate car at the wrong height, so parts intersect; the side shows window posts and panel seams the real body lacks. · judge-3 bogie: Render bogie is just two dark wheel discs, with no frame, springs, dampers or cables; the white body has grid seams and a flat window band without the rounded gasketed windows. · judge-3 ext-side: Render coach has vertical panel seams and window posts, a grey roof instead of black with roof grilles, no SBB logo or lettering, and bogies that are bare wheels. · judge-3 seat-night: Night cabin glass shows no interior reflection at all; the seat back is a flat slab, and the kettle steam glows like a light. · judge-3 seat-day: Render has an overexposed bluish cast with flat seat slabs and a washed-out aisle; it lacks the veneer seat backs, the info screen, signage and the luggage rack detail.
