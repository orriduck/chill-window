# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.45

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 5 levels; merge blocked by: performance, performance (regressed).

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 1.71 (1) | cabin colours sit 0.23 further from the reference photos than the photos sit from each other (≤ 0.10 to pass) |
| Detail by view distance | **2** | 1 | – | 1.57 (1) | – |
| Richness | **2** | 1 | – | 1.5 (1) | – |
| Material and light | **2** | 1 | – | 2 (1) | – |
| Completeness and correctness (blocks merge) | **3** | 0 | 3 | 2.5 (1) | gaps, seams, z-fighting and light leaks are not measured automatically; the judges decide above 3 |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **2** | 1 | 4 | – | below a steady 45 fps in seat-day (0) |

## Top causes (largest gap first)

1. **fidelity** (caps at 2, −1): cabin colours sit 0.23 further from the reference photos than the photos sit from each other (≤ 0.10 to pass)
2. **performance** (caps at 2, −1): below a steady 45 fps in seat-day (0)

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 50.053 | 0.134 | 12 | 0 | 3.74 ± 0 | 4.7 ± 0 | 0 | 0k | 187k |
| seat-dusk | 49.195 | 0.145 | 11 | 45.37 | 3.35 ± 0 | 4 ± 0 | 165 | 644k | 187k |
| seat-night | 49.205 | 0.147 | 14 | 44.99 | 3.53 ± 0 | 4.2 ± 0 | 165 | 645k | 187k |
| aisle | 85.256 | 0.15 | 13 | 45.07 | 3.47 ± 0 | 4.1 ± 0 | 162 | 645k | 187k |
| window | 38.551 | 0.152 | 9 | 44.46 | 3.7 ± 0 | 7.7 ± 0 | 128 | 520k | 162k |
| table | 87.576 | 0.067 | 10 | 44.88 | 3.11 ± 0 | 3.6 ± 0 | 148 | 559k | 187k |
| ext-front | 4.756 | 0.646 | 12 | 60.24 | 2.66 ± 0 | 4.1 ± 0 | 123 | 2057k | 952k |
| ext-side | 24.408 | 0.379 | 8 | 45.03 | 2.53 ± 0 | 3.2 ± 0 | 93 | 621k | 158k |
| bogie | 58.88 | 0.208 | 7 | 45.32 | 2.35 ± 0 | 2.8 ± 0 | 93 | 606k | 158k |
| roof | 19.122 | 0.482 | 10 | 44.81 | 2.59 ± 0 | 3.2 ± 0 | 93 | 726k | 222k |
| passing | 4.606 | 0.47 | 9 | 45.12 | 2.52 ± 0 | 3.1 ± 0 | 93 | 619k | 292k |
| passing-cr220j | 15.513 | 0.157 | 6 | 45.44 | 2.3 ± 0 | 2.8 ± 0 | 102 | 1640k | 1059k |
| passing-avelia-liberty | 13.132 | 0.117 | 7 | 45.41 | 2.42 ± 0 | 2.8 ± 0 | 102 | 1644k | 1043k |
| passing-tgv-m | 21.715 | 0.061 | 4 | 44.71 | 2.24 ± 0 | 2.7 ± 0 | 102 | 1650k | 1048k |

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

Light: seat-day mean luma 85.5, crushed 0.02 %, blown 0 %; seat-dusk mean luma 73.08, crushed 6.68 %, blown 0 %; seat-night mean luma 72.17, crushed 13.04 %, blown 0 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 53 parts, day 30 m 53 parts, day 60 m 53 parts, day 120 m 53 parts, day 250 m 53 parts, day 500 m 53 parts, day 1000 m 53 parts, day 1600 m 53 parts, night 15 m 55 parts, night 30 m 55 parts, night 60 m 55 parts, night 120 m 55 parts, night 250 m 55 parts, night 500 m 55 parts, night 1000 m 55 parts, night 1600 m 55 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (1 run; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): ext-front 2057k (2.42×), passing-cr220j 1640k (1.93×), passing-avelia-liberty 1644k (1.93×), passing-tgv-m 1650k (1.94×).

Budgets: pass, initial JS 534.4 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.71 | 1.71, 1.71, 1.71 | 4 | 1 |
| detail | 1.57 | 1.64, 1.57, 1.5 | 4 | 1 |
| richness | 1.5 | 1.86, 1.5, 1.43 | 4 | 1 |
| material | 2 | 1.86, 2.21, 2 | 4 | 1 |
| completeness | 2.5 | 2.64, 2.5, 2.07 | 4 | 1 |

Judge notes: judge-1 window: Window frame and trees are plain; no blind, vent grille or table props like the real car · judge-1 ext-front: Nose is a smooth generic shape, no front lights detail, grille or wipers; windows flat grey · judge-1 passing-avelia-liberty: Roof-only view; blue cap and louvre slats do not match the white nose of the Avelia, flat paint · judge-1 ext-side: Side is flat: windows are grey blanks, door has a smudged panel, no bogie detail, no rounded window frames · judge-1 passing: Flat panels, no body seams between cars, smeared doors, thin bogie parts · judge-1 passing-tgv-m: White blank nose with only a logo; no windscreen, no lights, wrong head shape for TGV M · judge-1 table: Table is dark with blue lighting, seats low detail, no clutter like real; floor blocky texture · judge-1 bogie: Window panes are flat grey blanks, door has a smudged blotch, gangway is a black block, bogie is tiny · judge-1 seat-dusk: Props and seat are fair, but window view is flat and floor is dark; table cup and kettle only · judge-1 passing-cr220j: Blue stripe train is not a CR220J: nose is a blunt block with a black stripe slab, no windscreen · judge-1 roof: Roof is flat dark with disc marks; windows are grey blanks, seams between cars missing · judge-1 aisle: Seats lack stitched dot pattern and wood panels; walls plain, aisle flat, no luggage racks · judge-1 seat-day: Cabin lacks wood tone panels, seat shape rough, no reading lights or signs at the door end · judge-1 seat-night: Night window is black void and cabin light is flat; seat and kettle ok but no shadows below · judge-2 window: Window frame and stylised trees are generic; no vent grille, perforated shade or table detail · judge-2 ext-front: Nose and cab glass are blocky and the body is flat grey-white; no seams, gaskets or bogie parts at this distance · judge-2 passing-avelia-liberty: Nose is a blue-capped rounded form without the Avelia Liberty face, headlights and cab glass; flat surfaces · judge-2 ext-side: Flat painted windows, no window frames or black glazing band detail, bogie and underframe are simple blobs · judge-2 passing: Body panels are flat with painted detail; real car has dark glazing band, door seams and bogie detail · judge-2 passing-tgv-m: Nose is a flat white capsule with a loose inOui logo; no TGV M cab glass, headlight or swoosh · judge-2 table: Blocky seats and a table with flat light; kettle and cup are the only props, no cables, bag or laptop clutter · judge-2 bogie: Door and windows are flat shapes with a smeared red blot; bogie is a few dark discs, no gangway hoses or dampers · judge-2 seat-dusk: Seat and rail geometry read fine but the night window is nearly black and the cabin is crude next to a real coach · judge-2 passing-cr220j: Nose is a flat white slab with painted stripe and a black patch; no cab glass, no CR220J face, no body relief · judge-2 roof: Roof is dark flat panels with simple discs; real train shows pantograph and roof gear and a clear nose · judge-2 aisle: Seats and floor are blocky and the car is dim; no luggage racks, signs or panelling variety as in the photo · judge-2 seat-day: Seat backs and panels are plain boxes; no wood-look wall, door fittings or seat dot pattern · judge-2 seat-night: Window is pitch black and seat is plain; lights are bright but props are few · judge-3 window: Render window is a flat frame with a cartoon forest and no sill vents, table or props. · judge-3 ext-front: Render nose is a flat dark window shape with no red lower nose or detail. · judge-3 passing-avelia-liberty: Blue roof and flat vent slats do not match the real nose, which has no such parts. · judge-3 ext-side: Render windows are flat grey boxes with no window frames, wrong spacing, and no underfloor detail. · judge-3 passing: Render nose is cut by a tree and has no red nose or detail; cars lack door and gangway detail. · judge-3 passing-tgv-m: Render is a plain white tube with a floating logo and a black box on the roof, not a TGV M nose. · judge-3 table: Render table is dark and flat with a cartoon kettle; the dark blue light is not like the cabin. · judge-3 bogie: Render has a blurry door smear, a stepped glitch at the window end and a simple bogie with no cables. · judge-3 seat-dusk: Night cabin is very dark with a blank window, flat floor and plain seats with a blocky red head rest. · judge-3 passing-cr220j: Render has a flat blue stripe and one black slab for windows, with no doors, grab handles or seams. · judge-3 roof: Render roof has big dark panels with circles, and the front car has black window slabs, unlike the real Giruno. · judge-3 aisle: Render seats are blocky black slabs, the ceiling is bare, and there are no luggage racks or wood panels.
