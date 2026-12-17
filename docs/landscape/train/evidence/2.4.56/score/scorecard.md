# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.56

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 4 levels; merge blocked by: nothing.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 1.79 (1) | – |
| Detail by view distance | **2** | 1 | – | 1.64 (1) | – |
| Richness | **2** | 1 | – | 1.64 (1) | – |
| Material and light | **2** | 1 | – | 1.57 (1) | – |
| Completeness and correctness (blocks merge) | **3** | 0 | 3 | 2.71 (1) | gaps, seams, z-fighting and light leaks are not measured automatically; the judges decide above 3 |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **3** | 0 | 4 | – | one run is not a number: use --runs 3 for the spread |

## Top causes (largest gap first)


## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 49.444 | 0.15 | 13 | 44.86 | 3.05 ± 0 | 3.9 ± 0 | 183 | 915k | 187k |
| seat-dusk | 48.878 | 0.158 | 14 | 44.54 | 3.06 ± 0 | 3.7 ± 0 | 166 | 661k | 187k |
| seat-night | 49.053 | 0.161 | 15 | 44.86 | 2.94 ± 0 | 3.4 ± 0 | 166 | 660k | 187k |
| aisle | 83.597 | 0.166 | 12 | 44.9 | 2.96 ± 0 | 3.4 ± 0 | 162 | 661k | 187k |
| window | 39.416 | 0.141 | 9 | 43.63 | 2.99 ± 0 | 5.6 ± 0 | 128 | 538k | 162k |
| table | 87.633 | 0.087 | 8 | 44.92 | 2.61 ± 0 | 3.1 ± 0 | 149 | 575k | 187k |
| ext-front | 4.756 | 0.647 | 12 | 44.46 | 2.61 ± 0 | 3.3 ± 0 | 123 | 1929k | 952k |
| ext-side | 24.403 | 0.379 | 8 | 44.07 | 2.46 ± 0 | 3.1 ± 0 | 93 | 640k | 158k |
| bogie | 58.692 | 0.201 | 7 | 44.29 | 2.29 ± 0 | 2.7 ± 0 | 93 | 624k | 158k |
| roof | 19.052 | 0.476 | 10 | 44.82 | 2.31 ± 0 | 2.9 ± 0 | 93 | 697k | 222k |
| passing | 6.851 | 0.303 | 8 | 44.49 | 2.42 ± 0 | 3 ± 0 | 97 | 635k | 292k |
| passing-cr220j | 14.54 | 0.166 | 6 | 44.6 | 2.33 ± 0 | 2.8 ± 0 | 102 | 1300k | 1059k |
| passing-avelia-liberty | 13.833 | 0.121 | 6 | 44.81 | 2.42 ± 0 | 2.9 ± 0 | 102 | 1309k | 1043k |
| passing-tgv-m | 22.052 | 0.056 | 4 | 45.09 | 2.31 ± 0 | 2.8 ± 0 | 102 | 1324k | 1048k |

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
| seat-day | [SBB 501 First Class Interior.jpg](https://commons.wikimedia.org/wiki/File:SBB_501_First_Class_Interior.jpg) | Superalbs, CC BY-SA 4.0 | 0.62 | 0.236 / 0.343 (0.69×) | 14 / 21 |
| seat-day | [Stadler EC250 - innoTrans 2016 (8).jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_-_innoTrans_2016_(8).jpg) | ubahnverleih, CC0 | 0.614 | 0.236 / 0.435 (0.54×) | 14 / 17 |
| seat-day | [InnoTrans 2016 (230) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(230)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.575 | 0.236 / 0.305 (0.77×) | 14 / 16 |
| aisle | [Inside the new Giruno train 2019-05-13 1.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_1.jpg) | Gefyrotes, CC BY-SA 4.0 | 0.609 | 0.242 / 0.37 (0.65×) | 16 / 19 |
| aisle | [SBB Giruno by Stadler (32932027547).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(32932027547).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.558 | 0.242 / 0.412 (0.59×) | 16 / 15 |
| aisle | [SBB Giruno by Stadler (47824061852).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(47824061852).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.507 | 0.242 / 0.349 (0.69×) | 16 / 14 |
| window | [Inside the new Giruno train 2019-05-13 5.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_5.jpg) | Gefyrotes, CC BY-SA 4.0 | – | – | – |
| window | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 015.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_015.jpg) | Raboe001, CC BY-SA 3.0 de | – | – | – |
| table | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 003.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_003.jpg) | Raboe001, CC BY-SA 3.0 de | 0.535 | 0.116 / 0.396 (0.29×) | 10 / 14 |
| table | [InnoTrans 2016 (236) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(236)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.541 | 0.116 / 0.294 (0.39×) | 10 / 18 |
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
| Merged_bogie_0_ext_ivory | 2.9k | map, normalMap, roughnessMap | 1 | 100 % |

Light: seat-day mean luma 98.79, crushed 0.02 %, blown 0 %; seat-dusk mean luma 95.31, crushed 6.71 %, blown 0 %; seat-night mean luma 95.72, crushed 8.16 %, blown 0 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 53 parts, day 30 m 53 parts, day 60 m 53 parts, day 120 m 53 parts, day 250 m 53 parts, day 500 m 53 parts, day 1000 m 53 parts, day 1600 m 53 parts, night 15 m 55 parts, night 30 m 55 parts, night 60 m 55 parts, night 120 m 55 parts, night 250 m 55 parts, night 500 m 55 parts, night 1000 m 55 parts, night 1600 m 55 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (1 run; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): seat-day 915k (1.08×), ext-front 1929k (2.27×), passing-cr220j 1300k (1.53×), passing-avelia-liberty 1309k (1.54×), passing-tgv-m 1324k (1.56×).

Budgets: pass, initial JS 534.8 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.79 | 1.86, 1.79, 1.43 | 4 | 1 |
| detail | 1.64 | 1.71, 1.64, 1.29 | 4 | 1 |
| richness | 1.64 | 1.71, 1.64, 1.5 | 4 | 1 |
| material | 1.57 | 1.57, 1.57, 1.29 | 4 | 1 |
| completeness | 2.71 | 2.93, 2.71, 2.64 | 4 | 1 |

Judge notes: judge-1 seat-day: Table, book and seat cushion carry a cold blue cast; no wood laminate, wall and table are flat plain panels, window glass has no reflection. · judge-1 aisle: Seat shells are plain white blocks with no wood laminate backs or grab handles; no luggage racks or signs, light is flat with weak contact shadows under seats. · judge-1 bogie: Body side is flat and matte with no gloss or reflections, windows are flat grey panes, door is a plain red slab, underframe and bogie are almost empty; odd stepped notches beside the door. · judge-1 seat-night: Night window is a pure black pane with no reflection of the lit cabin; seat shells and wall stay flat plain plastic. · judge-1 seat-dusk: Glass shows no cabin reflection at dusk; wall and table are flat untextured panels, kettle prop does not belong on this train. · judge-1 table: Mug, book and table top all read blue-grey (cold cast), table is a plain slab with painted seams, contact shadows under the props are weak. · judge-1 passing: Paint is matte with no highlights, windows are flat grey panes lighter than the black band, door has no window or yellow marks, bogies are simple discs. · judge-1 passing-avelia-liberty: Blue roof and white body are flat untextured colour with no gloss; no nose detail, lamps or panel lines visible, underframe is a plain dark strip. · judge-1 window: Window surround is a flat box frame with no sill air grille, no dot-frit edge and no reflection on the glass; wall is plain untextured white. · judge-1 ext-side: Windows are pale grey panes inside the black band (the real ones are dark and reflective), no car numbers or underframe text, body has no gloss, bogies and skirts are minimal. · judge-1 ext-front: Nose red is a thin stripe, not the full red front of the real train; doors lack the yellow tops and windows, paint is matte, bogies barely modelled. · judge-1 roof: Roof is a flat navy surface with a few discs where the real one is grey and packed with equipment and cables; windows flat grey, no reflections. · judge-1 passing-tgv-m: Power car is a plain white tube with a small logo: no grey swoosh, doors, grilles, panel seams or cab side window detail, and no gloss. · judge-1 passing-cr220j: Livery is three flat straight bands, not the curved blue sweep and dark window mask of the real train; no doors, windows or seams on the visible side, matte paint. · judge-2 seat-day: render cabin is white plastic with no wood laminate seat backs; seat fabric reads cool blue-grey and the walls are flat, with soft contact shadows · judge-2 aisle: render seats are chunky with blocky white side shells; there are no luggage racks with lights, signs or magazines; the light is flat and even · judge-2 bogie: render bogie is two plain wheel discs under a black box, with no frame, springs or dampers; the windows sit as dark posts in a band and the door is a flat red slab · judge-2 seat-night: night cabin: the window glass is pure black with no reflection of the lit interior; the light pools are plausible but the surfaces read as plastic · judge-2 seat-dusk: dusk cabin: the glass shows the outside with no interior reflection; the jug and table read as untextured plastic · judge-2 table: render table scene has a strong cold blue cast (navy cushion, blue mug, blue book); the table and jug are flat plastic with weak contact shadows · judge-2 passing: render nose has a navy cap where the real train has a red-wrapped nose; the coach windows are separate panes with posts, not a continuous black band · judge-2 passing-avelia-liberty: render power car is a generic blue-roof tube with roof louvres; the shape does not match the photo nose, and the end of the car looks cut off with an odd bracket · judge-2 window: render window has no frit dot band or sill grille; the glass has no reflections and the wall is a flat painted panel · judge-2 ext-side: render coach has rectangular windows with posts and grey glass, no roof grilles, no underframe detail or car number text; the bogies are bare wheels · judge-2 ext-front: render cab has a dark navy roof cap and a thin red stripe, where the real train has a large red front mask; the window band shape is simplified · judge-2 roof: render roof is flat navy with only a few disc vents; the real roof is grey with fairings; the windows show posts instead of a flush band · judge-2 passing-tgv-m: render inOui car is a bare white tube with only a logo; no windows, doors or dark nose shape are visible, and the end looks cut off · judge-2 passing-cr220j: render is a plain white tube with blue stripes and a black band where the windows should be; it has no doors, cab glass or bogies, and does not match the Fuxing shape · judge-3 seat-day: render: seat cushion and notebook pick up a cool blue tint, walls flat white with no wood veneer, small props sparse · judge-3 aisle: render: seat shells and partitions are blocky white plastic, no wood-veneer seat backs, flat even ceiling light · judge-3 bogie: render: body has a red cheatline and grey upper band the real train lacks, door is a flat red slab with a blurred patch, bogies are bare discs, glass has no reflection · judge-3 seat-night: night: seat fabric reads grey-brown and flat, no reflection of the lit cabin in the black window glass · judge-3 seat-dusk: dusk: warm cabin light reads plausible but window glass shows no interior reflection and the kettle is a smooth blob · judge-3 table: render: strong navy/blue cast over the seat, kettle, cup and notebook pages; table is a flat grey slab without edge trim or hinge · judge-3 passing: render: red cheatline along the body and dark roof band do not match the real livery, door blurred, nose generic · judge-3 passing-avelia-liberty: render: power car is a plain blue-white tube with no cab shape matching the photo, flat untextured surfaces · judge-3 window: render: window frame and sill are flat, glass shows no reflection or frit dot band, walls plain · judge-3 ext-side: render: red cheatline and posts between windows the real car lacks, windows not rounded, bogies are bare discs, roof vents missing · judge-3 ext-front: render: nose shape and red wrap too generic, red cheatline added along the body, black lower skirt instead of the real fairing · judge-3 roof: render: navy roof with circle decals and a red cheatline do not match the real light grey roof and red sole stripe, roof equipment missing
