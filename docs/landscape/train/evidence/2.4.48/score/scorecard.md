# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.48

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 4 levels; merge blocked by: nothing.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 1.79 (1) | cabin colours sit 0.23 further from the reference photos than the photos sit from each other (≤ 0.10 to pass) |
| Detail by view distance | **2** | 1 | – | 1.57 (1) | – |
| Richness | **2** | 1 | – | 1.5 (1) | – |
| Material and light | **2** | 1 | – | 2 (1) | – |
| Completeness and correctness (blocks merge) | **3** | 0 | 3 | 2.5 (1) | gaps, seams, z-fighting and light leaks are not measured automatically; the judges decide above 3 |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (largest gap first)

1. **fidelity** (caps at 2, −1): cabin colours sit 0.23 further from the reference photos than the photos sit from each other (≤ 0.10 to pass)

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 50.422 | 0.137 | 12 | 44.86 | 3.29 ± 0.89 | 3.8 ± 1.1 | 181 | 733k | 187k |
| seat-dusk | 49.17 | 0.145 | 11 | 45.1 | 3.11 ± 0.35 | 3.73 ± 0.1 | 165 | 659k | 187k |
| seat-night | 49.204 | 0.147 | 14 | 45.01 | 3.11 ± 0.21 | 3.77 ± 0.4 | 165 | 658k | 187k |
| aisle | 85.27 | 0.15 | 13 | 45 | 3.16 ± 0.35 | 3.73 ± 0.8 | 162 | 659k | 187k |
| window | 38.547 | 0.152 | 9 | 45.03 | 3.03 ± 0.1 | 5.47 ± 0.7 | 128 | 535k | 162k |
| table | 87.578 | 0.067 | 10 | 44.91 | 2.88 ± 0.31 | 3.33 ± 0.4 | 148 | 575k | 187k |
| ext-front | 4.785 | 0.646 | 12 | 44.82 | 2.79 ± 0.39 | 3.37 ± 0.3 | 123 | 1928k | 952k |
| ext-side | 24.408 | 0.379 | 8 | 44.97 | 2.53 ± 0.16 | 3 ± 0.2 | 93 | 638k | 158k |
| bogie | 58.74 | 0.206 | 7 | 44.92 | 2.44 ± 0.19 | 2.93 ± 0.3 | 93 | 622k | 158k |
| roof | 19.119 | 0.481 | 10 | 45.02 | 2.57 ± 0.33 | 3.13 ± 0.3 | 93 | 696k | 222k |
| passing | 4.956 | 0.436 | 10 | 45.19 | 2.49 ± 0.18 | 3.5 ± 0.9 | 98 | 634k | 292k |
| passing-cr220j | 15.581 | 0.154 | 6 | 44.98 | 2.46 ± 0.25 | 2.93 ± 0.2 | 102 | 1330k | 1059k |
| passing-avelia-liberty | 13.067 | 0.133 | 6 | 44.95 | 2.29 ± 0.15 | 2.8 ± 0.2 | 102 | 1335k | 1043k |
| passing-tgv-m | 22.507 | 0.058 | 4 | 44.95 | 2.46 ± 0.32 | 3.13 ± 0.7 | 102 | 1328k | 1048k |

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

Light: seat-day mean luma 85.54, crushed 0.01 %, blown 0 %; seat-dusk mean luma 73.1, crushed 6.69 %, blown 0 %; seat-night mean luma 72.17, crushed 13.04 %, blown 0 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 53 parts, day 30 m 53 parts, day 60 m 53 parts, day 120 m 53 parts, day 250 m 53 parts, day 500 m 53 parts, day 1000 m 53 parts, day 1600 m 53 parts, night 15 m 55 parts, night 30 m 55 parts, night 60 m 55 parts, night 120 m 55 parts, night 250 m 55 parts, night 500 m 55 parts, night 1000 m 55 parts, night 1600 m 55 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (3 runs; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): seat-day 899k (1.06×), ext-front 1929k (2.27×), passing-cr220j 1333k (1.57×), passing-avelia-liberty 1336k (1.57×), passing-tgv-m 1328k (1.56×).

Budgets: pass, initial JS 534.6 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 97 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.79 | 1.79, 1.71, 1.93 | 4 | 1 |
| detail | 1.57 | 1.57, 1.5, 1.86 | 4 | 1 |
| richness | 1.5 | 1.36, 1.5, 1.71 | 4 | 1 |
| material | 2 | 2, 1.93, 2.29 | 4 | 1 |
| completeness | 2.5 | 2.5, 2.07, 2.86 | 4 | 1 |

Judge notes: judge-1 window: Window frame and sill are plain; no perforated screen, vent slats, or table clutter. · judge-1 aisle: Seats and ceiling are generic; no luggage racks, pale wood, sockets or door glazing like the real coach. · judge-1 passing: Body is flat white with a black window band; no panel seams, gap-bridging gangway or bogie detail. · judge-1 passing-tgv-m: Blank grey-white oversized flat body that does not look like the TGV nose, with no livery detail or glazing. · judge-1 roof: Roof is a flat dark slab with a few discs; no real roof equipment and the nose looks like a block. · judge-1 passing-avelia-liberty: Blue/white nose has the wrong shape and no cab windscreen or lights, so it is not an Avelia Horizon. · judge-1 seat-day: Seat wood side panels and tables are missing or painted; light is flat with no contact shadow. · judge-1 ext-front: Nose is generic and small; real red-white fairing with bogie and door seams is missing. · judge-1 seat-night: Night cabin is almost black; window shows no reflection and the table shows few lights. · judge-1 ext-side: Side is flat: dark window panels with no frames, no bogie parts, no roof grilles. · judge-1 passing-cr220j: Nose is a flat panel with a black blob stripe and no cab glass, bogies or underframe detail. · judge-1 table: Table is tiny and dark, and the seat and floor texture is blocky and tiled. · judge-1 seat-dusk: Night window is almost black with a lone glowing dot; little contact shadow. · judge-1 bogie: Door is a flat red slab with a blurred patch; the gangway is a blocky bellows and the bogie is tiny and flat. · judge-2 window: Render window is a flat rectangle with no vent grille, mesh, or table; cabin side wall is blank. · judge-2 aisle: Render seats are blocky with smooth flat fabric, no overhead racks, plain ceiling and generic table. · judge-2 passing: Render body is flat painted panels with plain dark windows, no door detail, nose barely visible. · judge-2 passing-tgv-m: Render nose is a plain white slab with no cab glass or lights; wrong TGV shape, flat body. · judge-2 roof: Render roof is flat dark with a few circles; coach ends and bogies are plain and generic. · judge-2 passing-avelia-liberty: Render is a blue-roofed blank white tube with no cab window or lights; does not match the Avelia nose. · judge-2 seat-day: Render seat shapes are right but missing wood panels, stitching and signs; table has a blob kettle. · judge-2 ext-front: Render nose is simplified with flat painted red band; missing grilles, bogie detail and door seams. · judge-2 seat-night: Window is pitch black with a stray glowing dot; table and kettle are flat, with no shadow or reflection. · judge-2 ext-side: Render side is flat panels with grey boxes for windows and generic bogies, no underfloor equipment. · judge-2 passing-cr220j: Render is a plain white tube with a blue stripe and black slab; no cab glass, lights or doors. · judge-2 table: Render is dim blue-tinted, with flat table and seats, and few props. · judge-2 seat-dusk: Seat and wall surfaces are smooth with few small props; floating glowing dots and a stray lamp outside. · judge-2 bogie: Render coach end is blurry flat panels with smudged door texture and blocky bellows; bogie is tiny. · judge-3 window: Render window frame and seat are plain; no vent grille, perforated trim, table or props · judge-3 aisle: Render seats are blocky, lack stitching dots and wood-look backs; flat light · judge-3 passing: Render nose is generic and cars lack Giruno shape, gaps and bogie detail · judge-3 passing-tgv-m: Render is a plain white smooth shell, no cab glass or nose detail, wrong grey/red look · judge-3 roof: Render roof flat dark with few fittings and no pantograph detail like real roof · judge-3 passing-avelia-liberty: Render blue roof cap with vents, wrong nose and livery for this train · judge-3 seat-day: Render seats and wall are generic; missing wood panels, bins, signs · judge-3 ext-front: Render nose is smooth with no grilles, wipers or bogie detail · judge-3 seat-night: Cabin is very dark; seat and table are plain, light pools are weak · judge-3 ext-side: Render windows are flat grey boxes, no seams, bogies are blobs, door has a smudge texture · judge-3 passing-cr220j: Render nose is a blunt tube with a black box; stripe layout is wrong · judge-3 table: Render table is flat blue with few props; no seat texture
