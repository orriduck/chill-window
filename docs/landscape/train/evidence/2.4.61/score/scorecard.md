# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.61

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 6 levels; merge blocked by: completeness, material (regressed).

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 1.79 (1) | – |
| Detail by view distance | **2** | 1 | – | 1.5 (1) | – |
| Richness | **2** | 1 | – | 1.5 (1) | – |
| Material and light | **1** | 2 | – | 1.43 (1) | – |
| Completeness and correctness (blocks merge) | **2** | 1 | 3 | 2.29 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **fidelity/detail/richness/material/completeness** (caps at 1, −2; glass: route 53 %, seat 53 %, rank 1.066): judges name glass in 20 note clauses, e.g. "seat-dusk: the window shows the outside with no interior reflection"
2. **fidelity/detail/richness/material/completeness** (caps at 1, −2; cabin-shell: route 31 %, seat 32 %, rank 0.614): judges name cabin-shell in 11 note clauses, e.g. "seat-dusk: Night cabin is plausible"
3. **fidelity/detail/richness/material/completeness** (caps at 1, −2; seats: route 11 %, seat 11 %, rank 0.212): judges name seats in 16 note clauses, e.g. "table: the seat cushion is a lumpy blob"

Other causes: fidelity/detail/richness/material/completeness ≤ 1: judges name table-props in 14 note clauses, e.g. "seat-dusk: book are low-poly with flat shading."; fidelity/detail/richness/material/completeness ≤ 1: judges name window-frame in 4 note clauses, e.g. "window: gasket look right"; fidelity/detail/richness/material/completeness ≤ 1: judges name train-exterior in 116 note clauses, e.g. "passing-cr220j: Render end car is a smooth white tube with flat painted stripes"

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 48.108 | 0.172 | 13 | 44.48 | 3.08 ± 0.06 | 3.67 ± 0.2 | 165 | 656k | 194k |
| seat-dusk | 48.303 | 0.192 | 16 | 44.59 | 3.01 ± 0.17 | 3.7 ± 0.4 | 169 | 667k | 194k |
| seat-night | 53.215 | 0.183 | 14 | 44.35 | 3.13 ± 0.34 | 3.63 ± 0.3 | 169 | 667k | 194k |
| aisle | 83.424 | 0.167 | 12 | 45.08 | 3.16 ± 0.37 | 3.63 ± 0.3 | 165 | 667k | 194k |
| window | 38.132 | 0.181 | 10 | 44.33 | 2.97 ± 0.33 | 5.37 ± 0.7 | 131 | 543k | 168k |
| table | 86.149 | 0.097 | 9 | 44.87 | 2.82 ± 0.07 | 3.27 ± 0.1 | 152 | 582k | 194k |
| ext-front | 4.785 | 0.646 | 12 | 44.58 | 2.6 ± 0.13 | 3.13 ± 0.1 | 123 | 1929k | 952k |
| ext-side | 24.351 | 0.385 | 8 | 44.48 | 2.54 ± 0.13 | 3.67 ± 1.7 | 93 | 640k | 158k |
| bogie | 58.616 | 0.206 | 7 | 44.95 | 2.22 ± 0.32 | 2.73 ± 0.2 | 93 | 623k | 158k |
| roof | 19.086 | 0.477 | 10 | 44.56 | 2.41 ± 0.06 | 3.03 ± 0.3 | 93 | 695k | 222k |
| passing | 4.676 | 0.438 | 10 | 44.3 | 2.41 ± 0.37 | 3.1 ± 0.4 | 100 | 636k | 292k |
| passing-cr220j | 16.007 | 0.147 | 6 | 44.91 | 2.49 ± 0.36 | 3.23 ± 0.6 | 102 | 1303k | 1044k |
| passing-avelia-liberty | 13.864 | 0.118 | 5 | 44.61 | 2.34 ± 0.09 | 2.87 ± 0.4 | 102 | 1306k | 1028k |
| passing-tgv-m | 21.592 | 0.061 | 4 | 44.84 | 2.44 ± 0.24 | 3.37 ± 0.8 | 102 | 1305k | 1048k |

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

Light: seat-day mean luma 95.84, crushed 0.1 %, blown 0 %; seat-dusk mean luma 94.7, crushed 4.02 %, blown 0.01 %; seat-night mean luma 95.38, crushed 3.5 %, blown 0.01 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 53 parts, day 30 m 53 parts, day 60 m 53 parts, day 120 m 53 parts, day 250 m 53 parts, day 500 m 53 parts, day 1000 m 53 parts, day 1600 m 53 parts, night 15 m 55 parts, night 30 m 55 parts, night 60 m 55 parts, night 120 m 55 parts, night 250 m 55 parts, night 500 m 55 parts, night 1000 m 55 parts, night 1600 m 55 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (3 runs; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): ext-front 1929k (2.27×), passing-cr220j 1312k (1.54×), passing-avelia-liberty 1314k (1.55×), passing-tgv-m 1320k (1.55×).

Budgets: pass, initial JS 537.1 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.79 | 1.79, 1.79, 1.86 | 4 | 1 |
| detail | 1.5 | 1.5, 1.5, 1.43 | 4 | 1 |
| richness | 1.5 | 1.5, 1.5, 1.5 | 4 | 1 |
| material | 1.43 | 1.43, 1.5, 1.36 | 4 | 1 |
| completeness | 2.29 | 2.29, 2.07, 2.29 | 4 | 1 |

Not judged again (render within 0.3/255 mean difference of v2.4.59, earlier score kept): ext-front (0.17), ext-side (0), bogie (0), roof (0.04).

Judge notes: judge-1 passing-cr220j: Render end car is a smooth white tube with flat painted stripes; no cab glazing shape, doors, panel seams or bogie detail visible. · judge-1 seat-dusk: Night cabin is plausible, but the window shows the outside with no interior reflection, and the teapot and book are low-poly with flat shading. · judge-1 table: Render table is a flat grey slab with visible tile seams, the seat cushion is a lumpy blob, and the props float without contact shadows. · judge-1 seat-day: Render cabin has all-white walls and no wood laminate seat backs, signage, luggage racks or glass partitions like the real first-class car. · judge-1 passing-tgv-m: Render power car is a featureless white tube with only a logo; there is no cab glazing, nose, doors or seams, and a dark post looks stuck on the body. · judge-1 passing: Render livery is close, but the car next to the cab has a wide black band with no window frames, and the nose is very small. · judge-1 aisle: Render seats repeat with blocky white side frames and the walls are uniform white; the wood laminate, magazine holders and real glass doors are missing. · judge-1 window: The render's frit dots and gasket look right, but the glass has no reflection and the walls are plain flat panels. · judge-1 passing-avelia-liberty: Render end car is a blue-roofed tube with roof slats and no cab windscreen, headlights or nose shape; the render does not match the Avelia nose at all. · judge-1 seat-night: The night window is almost black and has a weak glow; there is no clear reflection of the lit cabin. The props are low-poly. · judge-2 passing-cr220j: Render power car is a smooth tube with painted stripes: no cab windscreen, headlights, doors, bogies or panel seams; the window band is a flat dark painted shape. · judge-2 seat-dusk: Night cabin is lit evenly with no warm light pools on seats or table, and the window shows no interior reflection; the seat cushions and kettle look like blobs. · judge-2 table: Render table and wall laminate are flat grey slabs with visible panel lines; the folded table leaves and bracket read as boxes, and there is no contact shadow under the props. · judge-2 seat-day: Render cabin has no wood-veneer seat shells, no signs, labels or overhead racks of the real coach; the walls and seat frames are plain white plastic. · judge-2 passing-tgv-m: Render TGV car is a blank white tube with only an inOui logo: no dark nose, cab window, doors, roof equipment or skirts, and an odd black post sits on the body. · judge-2 passing: Render livery is close, but its window band is split into separate boxes with posts, the red roofline stripe is thin, and the bogies and gangways are simple dark shapes. · judge-2 aisle: Render seats have white plastic shells and blocky bases instead of slim frames; the headrest weave reads as a big pattern and the light is flat with no shadows under seats. · judge-2 window: Render glass frit is a thin dot band only, the glass has almost no reflection, and the sill and wall are plain grey with no visible seams or gaskets. · judge-2 passing-avelia-liberty: Render Avelia car is a smooth blue-over-white tube with flat roof slats: no cab glazing, red headlights, nose cone or doors, and the bogies are hidden under a dark band. · judge-2 seat-night: Night window is an almost black pane with one glow spot and no reflection of the lit cabin; the cabin light is flat and the seat cushions look like soft blobs. · judge-3 passing-cr220j: Render body is a smooth tube with flat painted stripes: no cab windscreen visible, no doors, no panel seams, no window band; nose shape and livery do not match the photo. · judge-3 seat-dusk: Night cabin is lit but flat: no reflection of the lit interior on the dark window glass, the teapot and book read as simple untextured shapes, and seat fabric has little relief. · judge-3 table: Render table is a flat grey slab with visible tile seams; no contact shadows under the cup or pot, the wall laminate is flat, and the seat cushion reads as a blob. · judge-3 seat-day: Render cabin lacks the wood-veneer seat backs, signs, labels and luggage racks of the real coach; white seat frames are flat plastic with no contact shadow. · judge-3 passing-tgv-m: Render power car is a blank white tube with no cab windscreen, nose, doors or grey skirt; a dark bracket floats at the coach joint and the roof grille is a flat slab. · judge-3 passing: Render coaches have a broad red band and a different nose; windows are dark boxes without frames, and bogies and roof equipment are barely modelled. · judge-3 aisle: Render seat frames and armrests are flat white plastic, lighting is even with weak shadows, and the real coach's wood-veneer panels and magazines are missing. · judge-3 window: Render window glass has the dot frit but almost no reflection; the wall panel is plain and flat, and the scene has none of the sill grille depth or table props. · judge-3 passing-avelia-liberty: Render end car is a smooth blue-and-white tube: no windscreen, headlights or nose shape like the photo; roof vents are floating slats. · judge-3 seat-night: Night window shows no reflection of the lit cabin, only a dark pane with a glow; props remain simple shapes with no contact shadows. · judge-1 ext-side: Render: seven separate square windows with dark posts instead of the continuous black glazing band with rounded inset windows; red doors at both car ends the real coach lacks; flat grey panes, no roof grilles, bogies barely visible, no UIC number/labels. · judge-1 ext-front: Render: nose shape and red mask are close but simplified; side windows are a flat black block, no door outlines, no bogie detail or skirts, no headlight clusters or grilles; uniform matte paint. · judge-1 roof: Render: separate windows with posts and red end doors the real train does not have; roof is a flat navy slab with a few round blobs instead of the grey roof with equipment fairings; dark matte panes; next car has a different blank window band. · judge-1 bogie: Render: bogie is two simple discs with no springs, dampers, brake discs or cables; separate windows with posts instead of the glossy black band; an odd notched step in the black band next to the door and a floating trim strip; bulky ribbed gangway. · judge-2 ext-side: Render: separate framed windows with black posts and a red door on the white body, unlike the real continuous black band with rounded windows; flat grey glass with no reflection, bogies are dark blobs, no number plates, roof grilles missing. · judge-2 ext-front: Render: nose is a small boxy cab with no red-wrapped front, headlights or bogie detail; red stripe is a thin line rather than the swept red band; body flat-lit with no visible bogies or skirts. · judge-2 roof: Render: roof is a flat navy panel with a few round vents and no pantograph wells or equipment; posted windows and red doors unlike the real train; gangway bellows look like black blocks. · judge-2 bogie: Render: the bogie is two dark discs under a flat skirt, with no springs, dampers, brake units or cables; the door is a flat red slab; windows are grey panels; and the gangway is ribbed black blocks with a visible step at the body edge. · judge-3 ext-side: Render coach side: flat grey window panes with no reflection or interior, separate posts between windows where the real car has a continuous black band with rounded framed windows, bogies barely visible, no underframe equipment or markings. · judge-3 ext-front: Render Giruno nose is too blunt and low-poly, with a dark windscreen band; bogies hidden in black skirt, no doors with yellow-red markings, no pantograph detail, plain flat body panels.
