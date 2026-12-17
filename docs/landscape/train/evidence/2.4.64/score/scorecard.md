# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.64

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 7 levels; merge blocked by: completeness, material (regressed).

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 1.79 (1) | – |
| Detail by view distance | **1** | 2 | – | 1.43 (1) | – |
| Richness | **2** | 1 | – | 1.5 (1) | – |
| Material and light | **1** | 2 | – | 1.43 (1) | – |
| Completeness and correctness (blocks merge) | **2** | 1 | 3 | 2.43 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **fidelity/detail/richness/material/completeness** (caps at 1, −2; glass: route 53 %, seat 53 %, rank 1.066): judges name glass in 15 note clauses, e.g. "seat-dusk: table are plain flat panels with no laminate grain or labels."
2. **fidelity/detail/richness/material/completeness** (caps at 1, −2; cabin-shell: route 31 %, seat 32 %, rank 0.614): judges name cabin-shell in 12 note clauses, e.g. "aisle: luggage racks"
3. **fidelity/detail/richness/material/completeness** (caps at 1, −2; seats: route 11 %, seat 11 %, rank 0.212): judges name seats in 11 note clauses, e.g. "seat-dusk: the seat cushion edge is wavy"

Other causes: fidelity/detail/richness/material/completeness ≤ 1: judges name table-props in 22 note clauses, e.g. "seat-dusk: The kettle on the table is a lumpy blob"; fidelity/detail/richness/material/completeness ≤ 1: judges name window-frame in 1 note clauses, e.g. "window: and the sill"; fidelity/detail/richness/material/completeness ≤ 1: judges name train-exterior in 92 note clauses, e.g. "passing-tgv-m: A: the passing train is a blank cream slab with only a logo"

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 48.263 | 0.17 | 11 | 44.8 | 3.49 ± 0.48 | 4.33 ± 0.9 | 165 | 656k | 194k |
| seat-dusk | 48.308 | 0.192 | 16 | 45 | 3.33 ± 0.44 | 3.93 ± 0.6 | 169 | 665k | 194k |
| seat-night | 53.142 | 0.182 | 14 | 45.01 | 3.43 ± 0.43 | 4 ± 0.2 | 169 | 665k | 194k |
| aisle | 83.5 | 0.167 | 11 | 45.14 | 3.28 ± 0.26 | 3.87 ± 0.2 | 165 | 666k | 194k |
| window | 38.29 | 0.179 | 8 | 45.08 | 3.32 ± 0.2 | 5.93 ± 2.9 | 131 | 542k | 168k |
| table | 86.329 | 0.093 | 7 | 44.98 | 3.08 ± 0.1 | 3.63 ± 0.3 | 152 | 581k | 194k |
| ext-front | 4.722 | 0.628 | 10 | 44.74 | 2.9 ± 0.19 | 3.57 ± 0.1 | 123 | 1929k | 952k |
| ext-side | 24.348 | 0.376 | 10 | 45.12 | 2.63 ± 0.07 | 3.4 ± 0.6 | 93 | 638k | 158k |
| bogie | 58.853 | 0.204 | 9 | 45.08 | 2.57 ± 0.23 | 3.13 ± 0.5 | 93 | 621k | 158k |
| roof | 18.974 | 0.468 | 11 | 45 | 2.61 ± 0.03 | 3.4 ± 0.3 | 93 | 698k | 222k |
| passing | 8.575 | 0.371 | 10 | 45.04 | 2.69 ± 0.08 | 3.37 ± 0.1 | 100 | 634k | 292k |
| passing-cr220j | 15.636 | 0.159 | 6 | 45.08 | 2.48 ± 0.1 | 3 ± 0 | 102 | 1323k | 1059k |
| passing-avelia-liberty | 13.854 | 0.12 | 6 | 44.97 | 2.55 ± 0.41 | 3.33 ± 0.8 | 102 | 1326k | 1043k |
| passing-tgv-m | 22.503 | 0.058 | 5 | 44.89 | 2.51 ± 0.45 | 3.6 ± 1.1 | 102 | 1326k | 1048k |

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
| seat-day | [SBB 501 First Class Interior.jpg](https://commons.wikimedia.org/wiki/File:SBB_501_First_Class_Interior.jpg) | Superalbs, CC BY-SA 4.0 | 0.558 | 0.248 / 0.343 (0.72×) | 15 / 21 |
| seat-day | [Stadler EC250 - innoTrans 2016 (8).jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_-_innoTrans_2016_(8).jpg) | ubahnverleih, CC0 | 0.649 | 0.248 / 0.435 (0.57×) | 15 / 17 |
| seat-day | [InnoTrans 2016 (230) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(230)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.506 | 0.248 / 0.305 (0.81×) | 15 / 16 |
| aisle | [Inside the new Giruno train 2019-05-13 1.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_1.jpg) | Gefyrotes, CC BY-SA 4.0 | 0.641 | 0.243 / 0.37 (0.66×) | 14 / 19 |
| aisle | [SBB Giruno by Stadler (32932027547).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(32932027547).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.58 | 0.243 / 0.412 (0.59×) | 14 / 15 |
| aisle | [SBB Giruno by Stadler (47824061852).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(47824061852).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.559 | 0.243 / 0.349 (0.7×) | 14 / 14 |
| window | [Inside the new Giruno train 2019-05-13 5.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_5.jpg) | Gefyrotes, CC BY-SA 4.0 | – | – | – |
| window | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 015.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_015.jpg) | Raboe001, CC BY-SA 3.0 de | – | – | – |
| table | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 003.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_003.jpg) | Raboe001, CC BY-SA 3.0 de | 0.468 | 0.134 / 0.396 (0.34×) | 7 / 14 |
| table | [InnoTrans 2016 (236) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(236)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.467 | 0.134 / 0.294 (0.46×) | 7 / 18 |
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

Light: seat-day mean luma 92.19, crushed 0.15 %, blown 0 %; seat-dusk mean luma 94.63, crushed 4.05 %, blown 0.01 %; seat-night mean luma 95.47, crushed 3.48 %, blown 0.01 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 53 parts, day 30 m 53 parts, day 60 m 53 parts, day 120 m 53 parts, day 250 m 53 parts, day 500 m 53 parts, day 1000 m 53 parts, day 1600 m 53 parts, night 15 m 55 parts, night 30 m 55 parts, night 60 m 55 parts, night 120 m 55 parts, night 250 m 55 parts, night 500 m 55 parts, night 1000 m 55 parts, night 1600 m 55 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (3 runs; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): ext-front 1929k (2.27×), passing-cr220j 1328k (1.56×), passing-avelia-liberty 1332k (1.57×), passing-tgv-m 1331k (1.57×).

Budgets: pass, initial JS 537.2 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.79 | 1.79, 1.71, 2.14 | 4 | 1 |
| detail | 1.43 | 1.64, 1.43, 1.43 | 4 | 1 |
| richness | 1.5 | 1.64, 1.36, 1.5 | 4 | 1 |
| material | 1.43 | 1.57, 1.43, 1.43 | 4 | 1 |
| completeness | 2.43 | 2.57, 2.43, 2.43 | 4 | 1 |

Judge notes: judge-1 passing-tgv-m: A: the passing train is a blank cream slab with only a logo; no windows, doors, panel seams or bogie detail, and the body has one matte sheen. · judge-1 seat-dusk: The kettle on the table is a lumpy blob and the seat cushion edge is wavy; walls and table are plain flat panels with no laminate grain or labels. · judge-1 aisle: B: light is flat with weak contact shadows under the seats; seat shells are blocky white plastic, and the wood laminate, luggage racks, signs and partition details of the real cabin are missing. · judge-1 bogie: A: windows are flat matte grey panels with no reflections, the bogie is two axle caps on a dark block with no wheels or dampers readable, and there are jagged notches in the black band beside the door. · judge-1 window: A: the glass shows no reflection or thickness and the wall and sill are plain flat panels; the frit dots and grille are the only fine detail. · judge-1 table: B: the kettle is a lumpy low-poly blob, the table and wall are flat grey with no laminate or edge trim, and props cast almost no contact shadow. · judge-1 passing: B: windows are matte grey rectangles with ragged edges and no reflections, the right-hand car has a solid black band with no windows, and there are no logos, numbers or door controls. · judge-1 seat-day: A: walls, table and seat shells are plain flat panels under even light; the kettle is a lumpy blob and the wood laminate, signs and luggage racks of the real cabin are missing. · judge-1 passing-cr220j: A: the passing train is a smooth blank body with painted stripes and a solid black band; no windows, doors, cab glass, seams or readable bogies. · judge-1 seat-night: The kettle is a lumpy blob and the window glass shows no cabin reflection at night; walls and table stay plain flat panels. · judge-1 ext-side: B: windows are matte grey panels with ragged edges and no reflections, the body is one flat matte surface with no panel seams, vents or number labels, and the bogies are barely modelled. · judge-1 ext-front: A: the nose is simplified (no coupler hatch lines, wipers, grilles or cab door seams) and the body paint and glass have the same dull finish with no sky reflection. · judge-1 roof: A: the roof is a flat dark sheet with a few discs and a thin pantograph; no roof boxes, cables, insulators or panel seams, and the right-hand car has a solid black band with no windows. · judge-1 passing-avelia-liberty: B: the passing train is a blank white and blue shell with no windows, doors, cab glass or seams; only roof slats and a thin red line break the surface. · judge-2 passing-tgv-m: Render power car is a blank white tube with only an inOui logo: no cab glazing, doors, grey skirt band or roof fairing seen in the TGV-M photo; flat matte paint with no highlights. · judge-2 seat-dusk: Dusk cabin: kettle and notebook are blobby low-poly props, the window lamp blooms as a flat disc, and seats lack contact shadow on the table and floor. · judge-2 aisle: Render saloon lacks the photo's wood partition, signage stickers, magazines, power sockets and luggage-rack detail; seat shells are blocky white boxes and lighting is flat. · judge-2 bogie: Render bogie is a pair of dark discs under a flat skirt with no springs, dampers, axle boxes or cables; the gangway is a black ribbed box and the body paint has no gloss. · judge-2 window: Render window has a dot-frit border but the glass shows no reflection of the cabin, and the sill and wall are plain flat panels with no table or props. · judge-2 table: Render table and props float with no contact shadows; the kettle is a lumpy low-poly mesh, and the dark under-table block looks like an untextured placeholder. · judge-2 passing: Render cab nose and coaches are smooth untextured shells; windows are flat grey panels, the yellow door frames and SBB numbers are missing, and the bogies are discs. · judge-2 seat-day: Render has no wood-veneer seat backs, passenger info screen, signage or seat-number labels the photo shows; props on the table are crude and lighting has no shadow pools. · judge-2 passing-cr220j: Render passing train is a plain tube with blue stripes and a black band, no cab window, headlights, doors or bogie detail of the CR Fuxing seen in the photo. · judge-2 seat-night: Night cabin: window is a near-black pane with no interior reflection of the lit cabin, and props are low-poly with no contact shadow. · judge-2 ext-side: Render coach body is flat matte with grey opaque windows (rectangular, not the photo's rounded panes), no roof grilles, UIC number labels or visible bogie springs; the gangway bellows bulge past the body. · judge-2 ext-front: Render nose has the right red-white livery but no wiper, vents or coupler cover, the body is gloss-free and the windscreen has no reflections. · judge-2 roof: Render roof is flat dark navy with a few white disc placeholders instead of the photo's light grey roof equipment covers; the black gangway block between cars reads as a gap. · judge-2 passing-avelia-liberty: Render Avelia Liberty power car is a blue-and-white tube with roof slats only: no cab face, headlights or nose cap visible, and the paint has no gloss or panel seams. · judge-3 passing-tgv-m: Render TGV-M power car is a flat featureless white tube with no cab glass, door, grilles, or grey lower skirt; only an inoui decal. · judge-3 seat-dusk: Night cabin: reflections absent on the dark window and props (kettle, notebook) are lumpy low-poly with flat shading. · judge-3 aisle: Render seats lack seat numbers, pictograms, door signage and the wood-veneer seat backs; armrests and frames are blocky white plastic with flat light. · judge-3 bogie: Render bogie is a near-empty dark void with two small discs: no frame, springs, dampers or brake discs; windows are matte grey with no reflection. · judge-3 window: Render window glass shows no reflection or tint and the sill and wall are plain flat panels with no props. · judge-3 table: Render table and seats are blocky with weak contact shadows; kettle is a lumpy blob and the table seems to float over its pedestal. · judge-3 passing: Render body lacks the dark window band shape and yellow door markings of the real Giruno; windows are matte grey and the cab nose is coarse. · judge-3 seat-day: Render cabin misses the wood veneer, signage, info screens and luggage-rack detail; seat light is flat with little contact shadow. · judge-3 passing-cr220j: Render CR220J power car is a plain tube with stripes painted on: no windows, doors, cab glass or bogie detail. · judge-3 seat-night: Dark window shows no interior reflection at night; props are low-poly and light on the table is flat. · judge-3 ext-side: Render coach has square matte windows with posts between them, no roof grilles, UIC number or underframe detail. · judge-3 ext-front: Render nose is too short and flat-fronted compared with the Giruno, with no red wrap around the windscreen or visible bogies.
