# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.57

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 4 levels; merge blocked by: nothing.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 2.14 (1) | – |
| Detail by view distance | **2** | 1 | – | 1.64 (1) | – |
| Richness | **2** | 1 | – | 1.71 (1) | – |
| Material and light | **2** | 1 | – | 1.64 (1) | – |
| Completeness and correctness (blocks merge) | **3** | 0 | 3 | 2.57 (1) | gaps, seams, z-fighting and light leaks are not measured automatically; the judges decide above 3 |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **3** | 0 | 4 | – | one run is not a number: use --runs 3 for the spread |

## Top causes (largest gap first)


## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 48.15 | 0.168 | 13 | 44.97 | 3 ± 0 | 3.6 ± 0 | 186 | 921k | 194k |
| seat-dusk | 48.437 | 0.185 | 16 | 44.48 | 2.79 ± 0 | 3.4 ± 0 | 169 | 667k | 194k |
| seat-night | 53.633 | 0.173 | 14 | 44.85 | 3.01 ± 0 | 3.5 ± 0 | 169 | 667k | 194k |
| aisle | 83.406 | 0.165 | 12 | 45 | 3.16 ± 0 | 3.9 ± 0 | 165 | 665k | 194k |
| window | 37.622 | 0.185 | 9 | 45.18 | 3.01 ± 0 | 4.8 ± 0 | 131 | 542k | 168k |
| table | 85.768 | 0.095 | 9 | 44.22 | 2.96 ± 0 | 3.4 ± 0 | 152 | 582k | 194k |
| ext-front | 4.784 | 0.647 | 12 | 44.64 | 2.51 ± 0 | 3.1 ± 0 | 123 | 1928k | 952k |
| ext-side | 24.433 | 0.38 | 8 | 44.81 | 2.45 ± 0 | 3.4 ± 0 | 93 | 639k | 158k |
| bogie | 58.794 | 0.203 | 7 | 44.44 | 2.29 ± 0 | 2.7 ± 0 | 93 | 623k | 158k |
| roof | 19.058 | 0.475 | 10 | 43.63 | 2.37 ± 0 | 3 ± 0 | 93 | 696k | 222k |
| passing | 4.87 | 0.439 | 10 | 44.36 | 2.46 ± 0 | 2.9 ± 0 | 98 | 635k | 292k |
| passing-cr220j | 15.16 | 0.164 | 6 | 44.2 | 2.45 ± 0 | 3.8 ± 0 | 102 | 1296k | 1059k |
| passing-avelia-liberty | 14.269 | 0.116 | 5 | 43.91 | 2.3 ± 0 | 2.9 ± 0 | 102 | 1300k | 1043k |
| passing-tgv-m | 22.139 | 0.055 | 4 | 43.97 | 2.38 ± 0 | 3.2 ± 0 | 102 | 1307k | 1048k |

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
![passing-cr220j](./passing-cr220j.webp)
![passing-avelia-liberty](./passing-avelia-liberty.webp)
![passing-tgv-m](./passing-tgv-m.webp)

## Reference photos (SBB RABe 501 Giruno, Wikimedia Commons)

| Shot | Photo | Author, licence | Colour distance | Edge density render / photo | Palette bins render / photo |
| --- | --- | --- | --- | --- | --- |
| seat-day | [SBB 501 First Class Interior.jpg](https://commons.wikimedia.org/wiki/File:SBB_501_First_Class_Interior.jpg) | Superalbs, CC BY-SA 4.0 | 0.619 | 0.255 / 0.343 (0.74×) | 14 / 21 |
| seat-day | [Stadler EC250 - innoTrans 2016 (8).jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_-_innoTrans_2016_(8).jpg) | ubahnverleih, CC0 | 0.613 | 0.255 / 0.435 (0.59×) | 14 / 17 |
| seat-day | [InnoTrans 2016 (230) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(230)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.574 | 0.255 / 0.305 (0.84×) | 14 / 16 |
| aisle | [Inside the new Giruno train 2019-05-13 1.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_1.jpg) | Gefyrotes, CC BY-SA 4.0 | 0.608 | 0.243 / 0.37 (0.66×) | 16 / 19 |
| aisle | [SBB Giruno by Stadler (32932027547).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(32932027547).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.558 | 0.243 / 0.412 (0.59×) | 16 / 15 |
| aisle | [SBB Giruno by Stadler (47824061852).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(47824061852).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.506 | 0.243 / 0.349 (0.7×) | 16 / 14 |
| window | [Inside the new Giruno train 2019-05-13 5.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_5.jpg) | Gefyrotes, CC BY-SA 4.0 | – | – | – |
| window | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 015.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_015.jpg) | Raboe001, CC BY-SA 3.0 de | – | – | – |
| table | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 003.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_003.jpg) | Raboe001, CC BY-SA 3.0 de | 0.516 | 0.133 / 0.396 (0.34×) | 10 / 14 |
| table | [InnoTrans 2016 (236) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(236)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.52 | 0.133 / 0.294 (0.45×) | 10 / 18 |
| ext-front | [EC250 "Giruno" on test run.jpg](https://commons.wikimedia.org/wiki/File:EC250_%22Giruno%22_on_test_run.jpg) | Daniel Wipf, CC BY-SA 4.0 | – | – | – |
| ext-front | [FFS RABe 501 023 Wallis Brescia 20240714.jpg](https://commons.wikimedia.org/wiki/File:FFS_RABe_501_023_Wallis_Brescia_20240714.jpg) | Moliva, CC BY-SA 4.0 | – | – | – |
| ext-front | [Stadler EC250 - innoTrans 2016 (3).jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_-_innoTrans_2016_(3).jpg) | ubahnverleih, CC0 | – | – | – |
| ext-side | [Stadler EC250 Innotrans 2016 01.jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_Innotrans_2016_01.jpg) | PetrS., CC BY-SA 4.0 | – | – | – |
| ext-side | [3 FFS B7 501 93 85 6 501 201-1 Erstfeld 250617.jpg](https://commons.wikimedia.org/wiki/File:3_FFS_B7_501_93_85_6_501_201-1_Erstfeld_250617.jpg) | NAC, CC BY-SA 4.0 | – | – | – |
| bogie | [Stadler EC250 Innotrans 2016 08.jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_Innotrans_2016_08.jpg) | PetrS., CC BY-SA 4.0 | – | – | – |
| roof | [Giruno Bellinzona.jpg](https://commons.wikimedia.org/wiki/File:Giruno_Bellinzona.jpg) | E235JREMU, CC BY-SA 4.0 | – | – | – |
| passing | [SBB RABe 501 004 Erlen.jpg](https://commons.wikimedia.org/wiki/File:SBB_RABe_501_004_Erlen.jpg) | Plutowiki, CC0 | – | – | – |
| passing | [SBB RABe 501 Erlen.jpg](https://commons.wikimedia.org/wiki/File:SBB_RABe_501_Erlen.jpg) | Plutowiki, CC0 | – | – | – |
| passing-cr220j | [CR220J1-2601 at CARS Testing Track (20250219152835).jpg](https://commons.wikimedia.org/wiki/File:CR220J1-2601_at_CARS_Testing_Track_(20250219152835).jpg) | N509FZ, CC BY-SA 4.0 | – | – | – |
| passing-cr220j | [CR220J CRCC.jpg](https://commons.wikimedia.org/wiki/File:CR220J_CRCC.jpg) | Bibin7259, CC0 | – | – | – |
| passing-cr220j | [CR220J.jpg](https://commons.wikimedia.org/wiki/File:CR220J.jpg) | Bibin7259, CC0 | – | – | – |
| passing-avelia-liberty | [Avelia Liberty at South Station November 2025 1.jpg](https://commons.wikimedia.org/wiki/File:Avelia_Liberty_at_South_Station_November_2025_1.jpg) | 4300streetcar, CC BY 4.0 | – | – | – |
| passing-avelia-liberty | [Avelia Liberty test set at South Station (6), April 2021.JPG](https://commons.wikimedia.org/wiki/File:Avelia_Liberty_test_set_at_South_Station_(6),_April_2021.JPG) | Ari Ofsevit, CC BY-SA 4.0 | – | – | – |
| passing-tgv-m | [TGV M Nouvelle Génération 1011 et TGV Duplex 226 à Marseille Saint-Charles.jpg](https://commons.wikimedia.org/wiki/File:TGV_M_Nouvelle_G%C3%A9n%C3%A9ration_1011_et_TGV_Duplex_226_%C3%A0_Marseille_Saint-Charles.jpg) | Trainsandstations, CC BY 4.0 | – | – | – |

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
![passing-cr220j vs photo](./ref-passing-cr220j.webp)
![passing-avelia-liberty vs photo](./ref-passing-avelia-liberty.webp)
![passing-tgv-m vs photo](./ref-passing-tgv-m.webp)

## Material and light (cabin of the car the player sits in)

| Material | Triangles | Maps | Roughness | Receives shadow |
| --- | --- | --- | --- | --- |
| Merged_ArmchairRoot_matte_slate | 24.5k | normalMap, roughnessMap | 0.72 | 100 % |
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
| window_reveal_liner | 3.1k | normalMap, roughnessMap | 0.82 | 100 % |

Light: seat-day mean luma 96.04, crushed 0.01 %, blown 0 %; seat-dusk mean luma 94.8, crushed 3.85 %, blown 0.01 %; seat-night mean luma 95.68, crushed 3.33 %, blown 0.01 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 53 parts, day 30 m 53 parts, day 60 m 53 parts, day 120 m 53 parts, day 250 m 53 parts, day 500 m 53 parts, day 1000 m 53 parts, day 1600 m 53 parts, night 15 m 55 parts, night 30 m 55 parts, night 60 m 55 parts, night 120 m 55 parts, night 250 m 55 parts, night 500 m 55 parts, night 1000 m 55 parts, night 1600 m 55 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (1 run; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): seat-day 921k (1.08×), ext-front 1928k (2.27×), passing-cr220j 1296k (1.52×), passing-avelia-liberty 1300k (1.53×), passing-tgv-m 1307k (1.54×).

Budgets: pass, initial JS 534.8 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 97 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 2.14 | 2.14, 2.14, 2.07 | 4 | 1 |
| detail | 1.64 | 1.79, 1.64, 1.43 | 4 | 1 |
| richness | 1.71 | 1.71, 1.93, 1.64 | 4 | 1 |
| material | 1.64 | 1.79, 1.64, 1.36 | 4 | 1 |
| completeness | 2.57 | 2.64, 2.57, 2.36 | 4 | 1 |

Judge notes: judge-1 bogie: A: windows are blurry grey smudges with no reflection, door is a flat red slab with a smeared patch, body has no seams, labels or bogie detail, and the black band has a jagged notch by the door. · judge-1 roof: A: roof is a flat dark slab with a few discs, flat matte body with no sheen, windows are uniform grey panels and too few/large versus the real train. · judge-1 passing: A: coach windows are evenly spaced flat grey boxes, door is a plain red panel without window or yellow marks, body is matte with no highlights, underframe detail missing. · judge-1 seat-dusk: Dusk seat view: window surround and sill read with depth and a rounded gasket, but the glass shows almost no cabin reflection and the kettle is a blobby dark shape; wall panel is bare. · judge-1 ext-side: B: window glass is a milky grey smudge with fuzzy edges and no reflection, doors are flat red slabs with a blurred patch, no body seams, numbers or underframe equipment. · judge-1 table: B: everything has a blue cast, table and wall are flat untextured grey, mug and kettle look like plastic, table has no hinge or cup-recess detail and the support under it is a plain box. · judge-1 aisle: A: seat shells are plain white plastic blocks without the wood laminate, luggage racks are thin slabs, lighting is flat with weak contact shadows under seats, no signs or pictograms on the end wall. · judge-1 passing-tgv-m: B: the near power car is a smooth white tube with one small logo, no doors, panel seams, grilles on the side or grey lower band, matte plastic look. · judge-1 passing-avelia-liberty: A: the near car is a featureless white and blue tube with no windows, doors or seams, a thin red line only, flat plastic shading. · judge-1 ext-front: B: nose shape and livery are right but the body is matte with no highlights, the first car side window is one long black slab, bogies and underframe are a dark blur, no door or panel seams. · judge-1 passing-cr220j: A: the near car is a plain white tube with flat blue and black stripes, no separate windows, doors, seams or logos, underframe is a row of dark blobs. · judge-1 seat-day: A: day seat view: gasket and sill have depth, but the glass has no reflection or tint at all, the wall panel is bare white, and the kettle and book have a strong blue plastic look. · judge-1 seat-night: Night seat view: the glass reads as a grey fog sheet with one glow spot rather than a reflection of the lit cabin (no seats or ceiling lights mirrored), and the kettle is a blobby dark shape. · judge-1 window: B: window frame has a rounded gasket but the glass has no reflection, dot-frit edge or tint, the sill grille is barely visible and the wall and blind box are flat plain panels. · judge-2 bogie: Render: bogie is two bare wheel discs under a flat skirt, windows are separate framed boxes on a black band, plastic door with painted panel. · judge-2 roof: Render: roof is flat navy with sticker-like ring vents, separated window boxes, no seams or underframe detail. · judge-2 passing: Render: body flat white with painted stripes, posts between windows the real coach does not have, bogies barely read. · judge-2 seat-dusk: Night: window glass is near-black with a single glow spot and almost no visible reflection of the lit cabin; sill and kettle look smooth and plasticky. · judge-2 ext-side: Render: grey opaque window panes with visible posts between them, no roof grilles, bogies are flat discs. · judge-2 table: Render: table and props are flat untextured shapes, window glass shows no reflection, weak contact shadows under cup and kettle. · judge-2 aisle: Render: seat sides are blocky white slabs, few signs and no luggage racks content, flat lighting with little contact shadow. · judge-2 passing-tgv-m: Render: power car is a smooth white slab with no windows, doors, seams or nose shape of the real unit. · judge-2 passing-avelia-liberty: Render: power car is a long blue-white tube with roof slats only, no cab windows, lights or doors visible. · judge-2 ext-front: Render: nose shape and red mask generic, side has one long black window band, bogies and underframe almost invisible. · judge-2 passing-cr220j: Render: car is a smooth tube with painted stripes and a black slab for windows, no doors, nose or seams. · judge-2 seat-day: Render: day window glass shows no reflection at all, kettle and table are smooth placeholder props, flat light. · judge-2 seat-night: Dusk/night: glass reads as a dark haze with one glow spot, the lit seats and ceiling strips are not reflected in it. · judge-2 window: Render: window surround has a rounded gasket but the sill and wall are flat, glass has no frit band or reflection. · judge-3 bogie: Render bogie is two wheel discs with no frame, springs or dampers; flat grey glass and a painted door with no seams. · judge-3 roof: Render roof is flat navy with sparse disc placeholders; no roof equipment covers, pantograph is thin lines. · judge-3 passing: Render cab nose is small and wedge-shaped; the body has no glossy reflections and the bogies are barely visible. · judge-3 seat-dusk: Night window shows the outside scene brightly with almost no reflection of the lit cabin, and the kettle looks blobby. · judge-3 ext-side: Render windows are matte grey panels with no rounded gasket depth or reflections; no running-gear detail or labels. · judge-3 table: Render table is flat grey with no contact shadows; seat fabric reads too blue and the window frame is a flat navy band. · judge-3 aisle: Render cabin lacks signage, magazines and luggage-rack detail; seat shells are blocky white plastic with flat light. · judge-3 passing-tgv-m: Render power car is a featureless white tube with only a logo; no cab windows, doors or panel seams. · judge-3 passing-avelia-liberty: Render nose is a plain rounded tube with oversized roof slats; no headlights, windscreen or front face. · judge-3 ext-front: Render cab nose is too short and low-profile; bogies and underframe are a dark smear with no parts. · judge-3 passing-cr220j: Render car is a plain tube with painted stripes and a black rectangle for windows; no doors, cab or nose detail. · judge-3 seat-day: Day window glass has no reflection at all and the window surround is a flat dark band; few cabin signs or props.
