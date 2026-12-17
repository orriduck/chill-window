# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.62

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 8 levels; merge blocked by: completeness, richness (regressed), material (regressed).

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 2.07 (1) | – |
| Detail by view distance | **1** | 2 | – | 1.43 (1) | – |
| Richness | **1** | 2 | – | 1.43 (1) | – |
| Material and light | **1** | 2 | – | 1.43 (1) | – |
| Completeness and correctness (blocks merge) | **2** | 1 | 3 | 2.36 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **fidelity/detail/richness/material/completeness** (caps at 1, −2; glass: route 53 %, seat 53 %, rank 1.066): judges name glass in 17 note clauses, e.g. "seat-day: ceiling are flat grey with no wood veneer panels"
2. **fidelity/detail/richness/material/completeness** (caps at 1, −2; cabin-shell: route 31 %, seat 32 %, rank 0.614): judges name cabin-shell in 16 note clauses, e.g. "aisle: ceiling are flat white with even light"
3. **fidelity/detail/richness/material/completeness** (caps at 1, −2; seats: route 11 %, seat 11 %, rank 0.212): judges name seats in 10 note clauses, e.g. "seat-day: B: seat layout"

Other causes: fidelity/detail/richness/material/completeness ≤ 1: judges name table-props in 12 note clauses, e.g. "table: B: the table is a flat grey slab hovering above the floor on a blocky dark support"; fidelity/detail/richness/material/completeness ≤ 1: judges name window-frame in 5 note clauses, e.g. "table: and the window frame"; fidelity/detail/richness/material/completeness ≤ 1: judges name train-exterior in 121 note clauses, e.g. "passing-tgv-m: B: the power car side is one blank white slab with no doors"

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 48.001 | 0.18 | 12 | 45.03 | 3.46 ± 0.39 | 4.03 ± 0.5 | 168 | 667k | 199k |
| seat-dusk | 48.168 | 0.201 | 16 | 45.01 | 3.22 ± 0.48 | 3.83 ± 0.4 | 172 | 671k | 199k |
| seat-night | 52.953 | 0.19 | 14 | 44.96 | 3.23 ± 0.09 | 3.87 ± 0.4 | 172 | 670k | 199k |
| aisle | 83.363 | 0.17 | 13 | 44.92 | 3.41 ± 0.18 | 4 ± 0.4 | 168 | 670k | 199k |
| window | 38.038 | 0.182 | 10 | 44.98 | 3.05 ± 0.2 | 5.4 ± 0.5 | 134 | 546k | 173k |
| table | 85.778 | 0.1 | 9 | 45.06 | 3.1 ± 0.24 | 3.7 ± 0.5 | 157 | 586k | 199k |
| ext-front | 4.794 | 0.646 | 12 | 44.81 | 2.88 ± 0.39 | 3.47 ± 0.4 | 123 | 1928k | 952k |
| ext-side | 24.346 | 0.384 | 8 | 45.08 | 2.69 ± 0.38 | 3.27 ± 0.5 | 93 | 638k | 158k |
| bogie | 58.619 | 0.206 | 7 | 45.16 | 2.66 ± 0.21 | 3.1 ± 0.2 | 93 | 622k | 158k |
| roof | 19.092 | 0.477 | 10 | 44.87 | 2.43 ± 0.13 | 3 ± 0.2 | 93 | 697k | 222k |
| passing | 4.814 | 0.455 | 10 | 45.1 | 2.61 ± 0.15 | 3.13 ± 0.2 | 100 | 634k | 292k |
| passing-cr220j | 14.456 | 0.16 | 6 | 44.83 | 2.51 ± 0.54 | 3.1 ± 0.6 | 102 | 1319k | 1059k |
| passing-avelia-liberty | 13.946 | 0.118 | 5 | 45.11 | 2.71 ± 0.36 | 3.5 ± 0.5 | 102 | 1327k | 1043k |
| passing-tgv-m | 21.642 | 0.064 | 4 | 45 | 2.66 ± 0.59 | 3.8 ± 2.2 | 102 | 1327k | 1048k |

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
| seat-day | [SBB 501 First Class Interior.jpg](https://commons.wikimedia.org/wiki/File:SBB_501_First_Class_Interior.jpg) | Superalbs, CC BY-SA 4.0 | 0.609 | 0.259 / 0.343 (0.76×) | 16 / 21 |
| seat-day | [Stadler EC250 - innoTrans 2016 (8).jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_-_innoTrans_2016_(8).jpg) | ubahnverleih, CC0 | 0.594 | 0.259 / 0.435 (0.6×) | 16 / 17 |
| seat-day | [InnoTrans 2016 (230) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(230)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.562 | 0.259 / 0.305 (0.85×) | 16 / 16 |
| aisle | [Inside the new Giruno train 2019-05-13 1.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_1.jpg) | Gefyrotes, CC BY-SA 4.0 | 0.564 | 0.247 / 0.37 (0.67×) | 15 / 19 |
| aisle | [SBB Giruno by Stadler (32932027547).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(32932027547).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.555 | 0.247 / 0.412 (0.6×) | 15 / 15 |
| aisle | [SBB Giruno by Stadler (47824061852).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(47824061852).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.504 | 0.247 / 0.349 (0.71×) | 15 / 14 |
| window | [Inside the new Giruno train 2019-05-13 5.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_5.jpg) | Gefyrotes, CC BY-SA 4.0 | – | – | – |
| window | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 015.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_015.jpg) | Raboe001, CC BY-SA 3.0 de | – | – | – |
| table | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 003.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_003.jpg) | Raboe001, CC BY-SA 3.0 de | 0.517 | 0.142 / 0.396 (0.36×) | 10 / 14 |
| table | [InnoTrans 2016 (236) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(236)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.521 | 0.142 / 0.294 (0.48×) | 10 / 18 |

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
| SeatShellVeneer / Merged_SeatShellVeneer | 9.2k | normalMap, colorNode, roughnessNode | 0.44 | 100 % |
| ext_slate_dark / wall_left_ext_slate_dark | 6k | map, normalMap, roughnessMap | 0.7 | 100 % |
| ext_slate_dark / wall_right_ext_slate_dark | 6k | map, normalMap, roughnessMap | 0.7 | 100 % |
| theme_brass / wall_left_theme_brass | 6k | map, normalMap, roughnessMap | 1 | 100 % |
| theme_brass / wall_right_theme_brass | 6k | map, normalMap, roughnessMap | 1 | 100 % |
| Merged_bogie_0_cast_iron | 5.4k | normalMap, roughnessMap | 1.3 | 100 % |
| Consolidated_matte-dielectric / Consolidated_matte-dielectric_Trim | 4.1k | none | 0.84 | 100 % |
| Merged_end_bulkheads_theme_brass | 4k | map, normalMap, roughnessMap | 1 | 100 % |
| Merged_ArmchairRoot_cab_console_glow | 3.7k | none | 0.18 | 100 % |
| Merged_ArmchairRoot_theme_headrest_accent | 3.7k | map, normalMap, roughnessMap | 0.94 | 100 % |
| LuggageFabric / Merged_LuggageFabric | 3.5k | normalMap | 0.86 | 0 % |
| Merged_bogie_0_ext_wheel_steel | 3.3k | normalMap, roughnessMap | 0.96 | 100 % |

Light: seat-day mean luma 95.78, crushed 0.1 %, blown 0 %; seat-dusk mean luma 94.31, crushed 4.02 %, blown 0.01 %; seat-night mean luma 94.48, crushed 3.51 %, blown 0.01 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 53 parts, day 30 m 53 parts, day 60 m 53 parts, day 120 m 53 parts, day 250 m 53 parts, day 500 m 53 parts, day 1000 m 53 parts, day 1600 m 53 parts, night 15 m 55 parts, night 30 m 55 parts, night 60 m 55 parts, night 120 m 55 parts, night 250 m 55 parts, night 500 m 55 parts, night 1000 m 55 parts, night 1600 m 55 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (3 runs; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): ext-front 1929k (2.27×), passing-cr220j 1328k (1.56×), passing-avelia-liberty 1339k (1.58×), passing-tgv-m 1335k (1.57×).

Budgets: pass, initial JS 537.2 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 2.07 | 1.86, 2.07, 2.14 | 4 | 1 |
| detail | 1.43 | 1.43, 1.43, 1.43 | 4 | 1 |
| richness | 1.43 | 1.43, 1.5, 1.43 | 4 | 1 |
| material | 1.43 | 1.43, 1.43, 1.43 | 4 | 1 |
| completeness | 2.36 | 2.29, 2.36, 2.36 | 4 | 1 |

Not judged again (render within 0.3/255 mean difference of v2.4.59, earlier score kept): ext-front (0.13), ext-side (0), bogie (0), roof (0.04).

Judge notes: k1 passing-tgv-m: B: the power car side is one blank white slab with no doors, grilles, cab window or dark nose band; the nose shape is not the TGV M nose. · k1 passing: A: livery roughly right but the window band is a flat painted strip, the nose is a different car's livery, and bogies and roof equipment are generic boxes. · k1 seat-day: B: seat layout and headrest covers read right, but walls and ceiling are flat grey with no wood veneer panels, and light is flat with weak contact shadows. · k1 table: B: the table is a flat grey slab hovering above the floor on a blocky dark support, and the window frame and wall panels look like untextured plastic. · k1 aisle: A: good layout and signage, but walls and ceiling are flat white with even light and no glazed partition or magazines; seat shells look like pale plywood. · k1 seat-dusk: Dusk cabin: lights pool along the ceiling, but the window shows no reflection of the lit cabin and the side wall stays flat grey. · k1 passing-cr220j: B: the power car is a blank white tube with flat painted stripes and a black box for windows; no doors, cab glass, headlights or nose shape of the Fuxing CR train. · k1 passing-avelia-liberty: A: blue-and-white livery only; the body is a smooth tube with no cab window, headlights or nose, and the roof vents are loose flat slats. · k1 seat-night: Night cabin: the window is a black void with a single glowing blob and no reflection of the lit interior; walls and seats lit evenly. · k1 window: B: window frame and wall are flat grey plastic with no sill grille, gasket depth or reflections in the glass; the dot frit is the only detail. · k2 passing-tgv-m: Render power car has no windscreen, no door, no grey skirt and no red nose stripe; the side is a blank white extrusion with only a small logo. · k2 passing: Render coaches have one continuous dark window band without the separate windows and pillars; the nose is a flat wedge, and the bogies and roof have almost no parts. · k2 seat-day: Render cabin wall, ceiling and racks are flat untextured light grey; there is no wood veneer on the visible seat shells and almost no contact shadow under the kettle. · k2 table: Render table is a flat grey slab with no edge trim or fold hinge; its dark support bars float and cross into the floor and seat, and the light is flat. · k2 aisle: Render layout and props are close, but the walls and racks are flat white, the light is even with weak shadows, and the seat fabric reads as a pattern printed on plastic. · k2 seat-dusk: Night render: the ceiling strip lights glow, but they cast almost no pools of light on the seats, table or floor; the kettle and book stay evenly lit. · k2 passing-cr220j: Render body has no windscreen, headlights or doors; the blue band and dark window band are painted on a smooth tube with no side windows. · k2 passing-avelia-liberty: Render power car has a blue roof and a red line only; there is no cab glass, no headlights, no nose cap and no side windows, so it reads as a white box. · k2 seat-night: Night render window is almost opaque black with no reflection of the lit cabin; the cabin light is flat, with no shadow under the kettle or the seat. · k2 window: Render window frit and sill grille are right, but the wall panels are flat untextured grey and the glass shows no reflection of the cabin. · k3 passing-tgv-m: Render power car is a plain white tube: no dark wraparound windscreen nose, no doors, no grey skirt or lower band, only a small logo; roof has no fairings. · k3 passing: Render coach has a black window band and red stripe roughly right, but the cab nose is wrong (dark/red streak instead of a red-orange cab), body flat, bogies barely there. · k3 seat-day: Render cabin reads as the right 1st-class layout but the light is flat: no contact shadows under seats and kettle, glass has no reflection, few signs or displays. · k3 table: Render table seems to float with dark box blocks below and odd seams across it; mug sits in a cutout, no shadows, wall panels look blank. · k3 aisle: Render saloon has the right seats, display and racks, but surfaces are clean and flat-lit, wood shell sides look cardboard-like, no light pools or shadows. · k3 seat-dusk: Night cabin: light strips glow but seats, kettle and table cast almost no shadow; the window shows the outside instead of a reflection of the lit cabin. · k3 passing-cr220j: Render power car is a blank tube with painted blue and black bands: no cab windscreen shape, no side windows, doors or bogies; it is coupled to a coach in a different livery. · k3 passing-avelia-liberty: Render power car is a white tube with a blue roof and floating grille slats: no nose shape, windscreen or headlights; it does not match the coaches behind it. · k3 seat-night: Night cabin: the window is an opaque dark slab with no reflection of the lit interior, and props have no contact shadows. · k3 window: Render window has the frit dot border and sill grille right, but the glass has no reflection and the wall around it is bare, flat panels. · judge-1 ext-side: Render: seven separate square windows with dark posts instead of the continuous black glazing band with rounded inset windows; red doors at both car ends the real coach lacks; flat grey panes, no roof grilles, bogies barely visible, no UIC number/labels. · judge-1 ext-front: Render: nose shape and red mask are close but simplified; side windows are a flat black block, no door outlines, no bogie detail or skirts, no headlight clusters or grilles; uniform matte paint. · judge-1 roof: Render: separate windows with posts and red end doors the real train does not have; roof is a flat navy slab with a few round blobs instead of the grey roof with equipment fairings; dark matte panes; next car has a different blank window band. · judge-1 bogie: Render: bogie is two simple discs with no springs, dampers, brake discs or cables; separate windows with posts instead of the glossy black band; an odd notched step in the black band next to the door and a floating trim strip; bulky ribbed gangway. · judge-2 ext-side: Render: separate framed windows with black posts and a red door on the white body, unlike the real continuous black band with rounded windows; flat grey glass with no reflection, bogies are dark blobs, no number plates, roof grilles missing. · judge-2 ext-front: Render: nose is a small boxy cab with no red-wrapped front, headlights or bogie detail; red stripe is a thin line rather than the swept red band; body flat-lit with no visible bogies or skirts. · judge-2 roof: Render: roof is a flat navy panel with a few round vents and no pantograph wells or equipment; posted windows and red doors unlike the real train; gangway bellows look like black blocks. · judge-2 bogie: Render: the bogie is two dark discs under a flat skirt, with no springs, dampers, brake units or cables; the door is a flat red slab; windows are grey panels; and the gangway is ribbed black blocks with a visible step at the body edge. · judge-3 ext-side: Render coach side: flat grey window panes with no reflection or interior, separate posts between windows where the real car has a continuous black band with rounded framed windows, bogies barely visible, no underframe equipment or markings. · judge-3 ext-front: Render Giruno nose is too blunt and low-poly, with a dark windscreen band; bogies hidden in black skirt, no doors with yellow-red markings, no pantograph detail, plain flat body panels.
