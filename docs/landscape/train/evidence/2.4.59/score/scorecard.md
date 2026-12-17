# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.59

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 6 levels; merge blocked by: completeness, detail (regressed), completeness (regressed).

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 2.14 (1) | – |
| Detail by view distance | **1** | 2 | – | 1.43 (1) | – |
| Richness | **2** | 1 | – | 1.57 (1) | – |
| Material and light | **2** | 1 | – | 1.5 (1) | – |
| Completeness and correctness (blocks merge) | **2** | 1 | 3 | 2.36 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **3** | 0 | 4 | – | one run is not a number: use --runs 3 for the spread |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **fidelity/detail/richness/material/completeness** (caps at 1, −2; glass: route 53 %, seat 53 %, rank 1.066): judges name glass in 24 note clauses, e.g. "seat-night: Night render: window is almost opaque black with a hot reflection blob"
2. **fidelity/detail/richness/material/completeness** (caps at 1, −2; cabin-shell: route 31 %, seat 32 %, rank 0.614): judges name cabin-shell in 17 note clauses, e.g. "seat-night: wall fittings are good"
3. **fidelity/detail/richness/material/completeness** (caps at 1, −2; seats: route 11 %, seat 11 %, rank 0.212): judges name seats in 22 note clauses, e.g. "table: no contact shadows under props or seats"

Other causes: fidelity/detail/richness/material/completeness ≤ 1: judges name table-props in 23 note clauses, e.g. "table: Render: table"; fidelity/detail/richness/material/completeness ≤ 1: judges name window-frame in 7 note clauses, e.g. "window: rounded gasket read right"; fidelity/detail/richness/material/completeness ≤ 1: judges name train-exterior in 132 note clauses, e.g. "ext-side: Render: seven separate square windows with dark posts instead of the continuous black glazing band with rounded inset windows"

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 48.111 | 0.172 | 13 | 44.99 | 3.17 ± 0 | 3.7 ± 0 | 186 | 921k | 194k |
| seat-dusk | 48.294 | 0.192 | 16 | 45.02 | 2.95 ± 0 | 3.7 ± 0 | 169 | 667k | 194k |
| seat-night | 53.208 | 0.183 | 14 | 44.01 | 2.75 ± 0 | 3.3 ± 0 | 169 | 667k | 194k |
| aisle | 83.449 | 0.167 | 12 | 44.69 | 3.04 ± 0 | 3.8 ± 0 | 165 | 666k | 194k |
| window | 38.052 | 0.179 | 10 | 45.22 | 2.94 ± 0 | 4.5 ± 0 | 131 | 542k | 168k |
| table | 85.918 | 0.096 | 9 | 44.96 | 2.84 ± 0 | 3.2 ± 0 | 152 | 581k | 194k |
| ext-front | 4.785 | 0.646 | 12 | 44 | 2.68 ± 0 | 3.2 ± 0 | 123 | 1929k | 952k |
| ext-side | 24.367 | 0.385 | 8 | 44.49 | 2.5 ± 0 | 3.1 ± 0 | 93 | 640k | 158k |
| bogie | 58.626 | 0.207 | 7 | 45.23 | 2.38 ± 0 | 2.8 ± 0 | 93 | 622k | 158k |
| roof | 19.053 | 0.477 | 10 | 45.03 | 2.14 ± 0 | 2.8 ± 0 | 93 | 695k | 222k |
| passing | 6.641 | 0.31 | 9 | 44.6 | 2.45 ± 0 | 3.5 ± 0 | 100 | 635k | 292k |
| passing-cr220j | 15.342 | 0.158 | 6 | 44.89 | 2.26 ± 0 | 2.8 ± 0 | 102 | 1324k | 1059k |
| passing-avelia-liberty | 13.286 | 0.122 | 7 | 44.54 | 2.34 ± 0 | 3.1 ± 0 | 102 | 1304k | 1043k |
| passing-tgv-m | 22.284 | 0.056 | 4 | 44.7 | 2.41 ± 0 | 3.2 ± 0 | 102 | 1321k | 1048k |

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
| seat-day | [SBB 501 First Class Interior.jpg](https://commons.wikimedia.org/wiki/File:SBB_501_First_Class_Interior.jpg) | Superalbs, CC BY-SA 4.0 | 0.616 | 0.253 / 0.343 (0.74×) | 15 / 21 |
| seat-day | [Stadler EC250 - innoTrans 2016 (8).jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_-_innoTrans_2016_(8).jpg) | ubahnverleih, CC0 | 0.607 | 0.253 / 0.435 (0.58×) | 15 / 17 |
| seat-day | [InnoTrans 2016 (230) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(230)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.569 | 0.253 / 0.305 (0.83×) | 15 / 16 |
| aisle | [Inside the new Giruno train 2019-05-13 1.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_1.jpg) | Gefyrotes, CC BY-SA 4.0 | 0.608 | 0.244 / 0.37 (0.66×) | 15 / 19 |
| aisle | [SBB Giruno by Stadler (32932027547).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(32932027547).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.557 | 0.244 / 0.412 (0.59×) | 15 / 15 |
| aisle | [SBB Giruno by Stadler (47824061852).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(47824061852).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.506 | 0.244 / 0.349 (0.7×) | 15 / 14 |
| window | [Inside the new Giruno train 2019-05-13 5.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_5.jpg) | Gefyrotes, CC BY-SA 4.0 | – | – | – |
| window | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 015.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_015.jpg) | Raboe001, CC BY-SA 3.0 de | – | – | – |
| table | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 003.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_003.jpg) | Raboe001, CC BY-SA 3.0 de | 0.53 | 0.137 / 0.396 (0.35×) | 10 / 14 |
| table | [InnoTrans 2016 (236) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(236)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.531 | 0.137 / 0.294 (0.47×) | 10 / 18 |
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

Light: seat-day mean luma 95.86, crushed 0.1 %, blown 0 %; seat-dusk mean luma 94.77, crushed 4.02 %, blown 0.01 %; seat-night mean luma 95.46, crushed 3.5 %, blown 0.01 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 53 parts, day 30 m 53 parts, day 60 m 53 parts, day 120 m 53 parts, day 250 m 53 parts, day 500 m 53 parts, day 1000 m 53 parts, day 1600 m 53 parts, night 15 m 55 parts, night 30 m 55 parts, night 60 m 55 parts, night 120 m 55 parts, night 250 m 55 parts, night 500 m 55 parts, night 1000 m 55 parts, night 1600 m 55 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (1 run; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): seat-day 921k (1.08×), ext-front 1929k (2.27×), passing-cr220j 1324k (1.56×), passing-avelia-liberty 1304k (1.53×), passing-tgv-m 1321k (1.55×).

Budgets: pass, initial JS 537 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 97 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 2.14 | 1.64, 2.14, 2.21 | 4 | 1 |
| detail | 1.43 | 1.43, 1.43, 1.64 | 4 | 1 |
| richness | 1.57 | 1.5, 1.64, 1.57 | 4 | 1 |
| material | 1.5 | 1.43, 1.5, 1.64 | 4 | 1 |
| completeness | 2.36 | 2.36, 2.5, 2.14 | 4 | 1 |

Judge notes: judge-1 ext-side: Render: seven separate square windows with dark posts instead of the continuous black glazing band with rounded inset windows; red doors at both car ends the real coach lacks; flat grey panes, no roof grilles, bogies barely visible, no UIC number/labels. · judge-1 passing-tgv-m: Render: inOui power car is a long featureless white tube with only a tiny logo; no grey skirt, side doors, cab window shape or nose detail; matte plastic with no highlights; roof vents are flat slats. · judge-1 table: Render: table and props read as plain grey slabs and blobby kettle/mug, no fold hinge or table edge trim, no contact shadows under props or seats, dark window shows no view; seat fabric dot pattern is right but cushions are flat. · judge-1 ext-front: Render: nose shape and red mask are close but simplified; side windows are a flat black block, no door outlines, no bogie detail or skirts, no headlight clusters or grilles; uniform matte paint. · judge-1 passing: Render: intermediate car has separate square windows and red door at the end instead of the continuous band with yellow-framed mid doors; gangway bellows are bulky black ribs; cab car nose is faceted and matte, bogies are simple discs. · judge-1 passing-cr220j: Render: blue/white power car is a blank tube with a painted black band and blue stripes; no windows, doors, cab glazing or bogie detail; it is coupled to an SBB red-white consist, a livery mismatch. · judge-1 seat-night: Night render: window is almost opaque black with a hot reflection blob, so the scenery is gone; reflection of the cabin is barely readable; props (kettle, notebook) are blobby; headrest numbers and wall fittings are good but seats lack contact shadow. · judge-1 roof: Render: separate windows with posts and red end doors the real train does not have; roof is a flat navy slab with a few round blobs instead of the grey roof with equipment fairings; dark matte panes; next car has a different blank window band. · judge-1 aisle: Render: layout, red numbered headrests, PIS screen and luggage racks are right, but seat sides are blocky white plastic, headrest texture is a coarse herringbone, light is flat with no shadow under seats, and there is a faint haze in the aisle. · judge-1 seat-day: Render: no wood-veneer seat shells, step platforms, wall signage or bins; the table props are blobby and the seat cushion has a lumpy blue throw; flat lighting with no contact shadows; glass shows the view clearly but has no reflection. · judge-1 seat-dusk: Dusk render: cabin reflection in the glass is subtle and plausible, but a bright lamp reflection blob sits mid-pane; props remain blobby; seats and wall lack contact shadows; ceiling light strips are good. · judge-1 passing-avelia-liberty: Render: blue-roof power car is a blank tube with no windows, cab, lights or doors; roof slats float above the surface; coupled to an SBB consist, a livery mismatch with the Avelia nose in the photo. · judge-1 window: Render: frit dot border and rounded gasket read right and the view stays clear, but the glass has no visible reflection, the sill grille and wall panels are flat, and no table or props are in view. · judge-1 bogie: Render: bogie is two simple discs with no springs, dampers, brake discs or cables; separate windows with posts instead of the glossy black band; an odd notched step in the black band next to the door and a floating trim strip; bulky ribbed gangway. · judge-2 ext-side: Render: separate framed windows with black posts and a red door on the white body, unlike the real continuous black band with rounded windows; flat grey glass with no reflection, bogies are dark blobs, no number plates, roof grilles missing. · judge-2 passing-tgv-m: Render: power car is a long blank white box with only an inoui logo, no cab nose, windscreen, grey skirt or doors; flat shading, plain roof slats. · judge-2 table: Render: table and props are smooth placeholder shapes (blobby kettle and cup), seat fabric dots look painted, the aisle carpet shows a visible stripe tiling, weak contact shadows. · judge-2 ext-front: Render: nose is a small boxy cab with no red-wrapped front, headlights or bogie detail; red stripe is a thin line rather than the swept red band; body flat-lit with no visible bogies or skirts. · judge-2 passing: Render: nose is a faceted flat wedge with a dark stripe and blocky lamps; windows sit in posted frames with a red stripe that the real train lacks; bogies are dark discs; flat lighting. · judge-2 passing-cr220j: Render: blue-striped power car is a plain long tube with painted bands, no cab windscreen, doors or windows; does not match the trailing SBB-style coaches; flat material. · judge-2 seat-night: Night cabin: good layout, light strips and red headrests; kettle and cup are blobby placeholders, window glass is a dark mirror with only one lamp reflection and little view, table and wall light flat. · judge-2 roof: Render: roof is a flat navy panel with a few round vents and no pantograph wells or equipment; posted windows and red doors unlike the real train; gangway bellows look like black blocks. · judge-2 aisle: Render: seat shells and arm frames are plain white blocks, the headrest weave and cushion dots look painted, there are no luggage magazines or wall signs, and the aisle carpet stripes repeat. · judge-2 seat-day: Render: the glass is clear but shows no reflection, so the window reads as an open hole; kettle and cup are placeholders; seat sides are flat white blocks; the floor and table have weak contact shadows. · judge-2 seat-dusk: Dusk cabin: plausible light pools and a soft reflection, but the kettle is a blob placeholder, the outside view looks dim and muddy through the glass, and the wall panels are plain. · judge-2 passing-avelia-liberty: Render: blue-roof power car is a plain capsule with no nose, windscreen or lamps; roof slats float on top; flat shading; it does not match the coaches it pulls. · judge-2 window: Render: the frit dot border and gasket read well, but the glass shows no reflection or sky glare; the window blind and sill are flat, and the wall has only one small bracket for detail. · judge-2 bogie: Render: the bogie is two dark discs under a flat skirt, with no springs, dampers, brake units or cables; the door is a flat red slab; windows are grey panels; and the gangway is ribbed black blocks with a visible step at the body edge. · judge-3 ext-side: Render coach side: flat grey window panes with no reflection or interior, separate posts between windows where the real car has a continuous black band with rounded framed windows, bogies barely visible, no underframe equipment or markings. · judge-3 passing-tgv-m: Render power car is a smooth featureless white slab with only a small inOui logo; nose, cab glass, panel seams, grilles and bogies missing, does not read as a TGV M/Avelia. · judge-3 table: Render table scene: table and props are untextured plastic, kettle and cup lumpy, no contact shadows; seat fabric dots and sill grille are the only fine detail; window shows a flat dark green slab. · judge-3 ext-front: Render Giruno nose is too blunt and low-poly, with a dark windscreen band; bogies hidden in black skirt, no doors with yellow-red markings, no pantograph detail, plain flat body panels. · judge-3 passing: Render: nose has a hard faceted crease and black chin box; intermediate coach windows flat grey with posts, black bellows look like a slab, wheels are plain discs, door drawn as a flat red rectangle. · judge-3 passing-cr220j: Render CR Fuxing-style car: livery stripes painted on a flat body, no windows or doors, black window band ends in a hard rectangle; no nose detail, bogies or seams. · judge-3 seat-night: Night cabin: window is a near-black pane with one blob reflection, so the outside is almost invisible and the cabin reflection is weak; kettle and book read as soft clay; ceiling lighting and seats are decent. · judge-3 roof: Render from above: roof is a flat navy plane with sticker-like white discs instead of real roof equipment; windows flat grey with posts; front car has no windows; bogies and gangway barely modelled. · judge-3 aisle: Render saloon: layout and red '1' headrests match, display present, but no luggage racks with magazines, no wood-panel end wall, plastic-looking armrest frames, floor carpet tiling visible, flat lighting with weak seat shadows. · judge-3 seat-day: Render lacks the real car's wood-backed seats, raised platform, signage, end-wall display and door area; the table props are lumpy clay; window view is clear but glass shows little reflection. · judge-3 seat-dusk: Dusk cabin: window dims the outside trees heavily and shows only a single bright light blob, no reflection of the seats or ceiling; props are soft untextured shapes. · judge-3 passing-avelia-liberty: Render: blue-roofed car is a long smooth tube with painted stripes and a roof grille of floating slats; no nose, headlights or cab glass like the Avelia Liberty; no seams or bogies.
