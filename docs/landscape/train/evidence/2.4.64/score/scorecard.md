# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.64

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 7 levels; merge blocked by: richness (regressed), material (regressed).

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 1.79 (1) | – |
| Detail by view distance | **1** | 2 | – | 1.43 (1) | – |
| Richness | **1** | 2 | – | 1.43 (1) | – |
| Material and light | **1** | 2 | – | 1.43 (1) | – |
| Completeness and correctness (blocks merge) | **3** | 0 | 3 | 2.5 (1) | gaps, seams, z-fighting and light leaks are not measured automatically; the judges decide above 3 |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **3** | 0 | 4 | – | one run is not a number: use --runs 3 for the spread |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **fidelity/detail/richness/material** (caps at 1, −2; glass: route 53 %, seat 53 %, rank 1.066): judges name glass in 14 note clauses, e.g. "window: evenly lit panels"
2. **fidelity/detail/richness/material** (caps at 1, −2; cabin-shell: route 31 %, seat 32 %, rank 0.614): judges name cabin-shell in 7 note clauses, e.g. "window: render window bay is bare: flat grey wall"
3. **fidelity/detail/richness/material** (caps at 1, −2; seats: route 11 %, seat 11 %, rank 0.212): judges name seats in 11 note clauses, e.g. "aisle: A: seat shells are plain white plastic instead of the wood-laminate backs"

Other causes: fidelity/detail/richness/material ≤ 1: judges name table-props in 12 note clauses, e.g. "seat-dusk: The kettle on the table is a lumpy low-poly blob"; fidelity/detail/richness/material ≤ 1: judges name window-frame in 2 note clauses, e.g. "window: window frame are flat"; fidelity/detail/richness/material ≤ 1: judges name train-exterior in 82 note clauses, e.g. "passing: A: red roof-line stripe has ragged edges"

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 48.263 | 0.17 | 11 | 44.98 | 3.64 ± 0 | 4.4 ± 0 | 165 | 656k | 194k |
| seat-dusk | 48.31 | 0.192 | 16 | 44.91 | 3.13 ± 0 | 3.8 ± 0 | 169 | 665k | 194k |
| seat-night | 53.138 | 0.182 | 14 | 45.19 | 3.42 ± 0 | 4.2 ± 0 | 169 | 665k | 194k |
| aisle | 83.499 | 0.166 | 11 | 44.89 | 3.27 ± 0 | 3.8 ± 0 | 165 | 666k | 194k |
| window | 38.287 | 0.179 | 8 | 45.22 | 3.22 ± 0 | 5.9 ± 0 | 131 | 542k | 168k |
| table | 86.124 | 0.093 | 7 | 44.9 | 3 ± 0 | 3.4 ± 0 | 152 | 581k | 194k |
| ext-front | 4.722 | 0.628 | 10 | 44.92 | 2.94 ± 0 | 3.5 ± 0 | 123 | 1928k | 952k |
| ext-side | 24.349 | 0.376 | 10 | 45.04 | 2.71 ± 0 | 3.3 ± 0 | 93 | 638k | 158k |
| bogie | 58.783 | 0.203 | 9 | 45.26 | 2.55 ± 0 | 3 ± 0 | 93 | 622k | 158k |
| roof | 18.981 | 0.468 | 11 | 45.03 | 2.89 ± 0 | 3.6 ± 0 | 93 | 696k | 222k |
| passing | 5.087 | 0.427 | 12 | 44.92 | 2.75 ± 0 | 3.5 ± 0 | 97 | 633k | 292k |
| passing-cr220j | 15.618 | 0.161 | 6 | 45.11 | 2.48 ± 0 | 2.9 ± 0 | 102 | 1320k | 1059k |
| passing-avelia-liberty | 13.753 | 0.121 | 6 | 44.99 | 2.51 ± 0 | 3.3 ± 0 | 102 | 1327k | 1043k |
| passing-tgv-m | 22.719 | 0.054 | 5 | 44.94 | 2.32 ± 0 | 2.9 ± 0 | 102 | 1321k | 1048k |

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

## Performance (1 run; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): ext-front 1928k (2.27×), passing-cr220j 1320k (1.55×), passing-avelia-liberty 1327k (1.56×), passing-tgv-m 1321k (1.55×).

Budgets: pass, initial JS 537.2 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.79 | 1.79, 1.79, 2.07 | 4 | 1 |
| detail | 1.43 | 1.71, 1.36, 1.43 | 4 | 1 |
| richness | 1.43 | 2, 1.36, 1.43 | 4 | 1 |
| material | 1.43 | 1.79, 1.29, 1.43 | 4 | 1 |
| completeness | 2.5 | 2.57, 2.5, 2.36 | 4 | 1 |

Judge notes: judge-1 window: B: wall and window frame are flat, evenly lit panels; glass has no reflection and the sill has no grille depth or table. · judge-1 passing: A: red roof-line stripe has ragged edges, windows are matte grey slabs without reflections, and the bogies and underframe gear are barely modelled. · judge-1 passing-tgv-m: B: the near car is a blank white extruded shell with only a tiny logo; no doors, windows, panel seams, grey lower band or carmine livery sweep. · judge-1 aisle: A: seat shells are plain white plastic instead of the wood-laminate backs, and the light is flat with weak contact shadows under seats and tables. · judge-1 passing-avelia-liberty: A: the near car is a featureless white and blue shell with no windows, doors, seams or nose detail; the blue has a uniform plastic sheen. · judge-1 seat-dusk: The kettle on the table is a lumpy low-poly blob, and the glass shows only a single lamp glow with no cabin reflection. · judge-1 ext-front: A: the nose is simplified (no coupler hatch line, grilles or headlight cluster shape), the cab side has one long blank dark band, and bogies are hidden in a black skirt. · judge-1 roof: A: the roof is a flat dark slab with a few discs instead of the grey equipment boxes and fairings, and windows are matte grey without reflections. · judge-1 bogie: A: the bogie is almost absent (two small discs under a black box, no wheels, springs, dampers or cables), and the door and windows are flat matte slabs. · judge-1 ext-side: A: windows are matte grey rectangles with ragged, noisy edges and no reflection; the body has no gloss, no vehicle numbers or labels, and no visible wheels. · judge-1 table: B: the table support is a stack of dark blocks, the table and wall panels are flat untextured greys, and the props cast almost no contact shadow. · judge-1 passing-cr220j: B: the near car is a blank shell with painted stripes; the dark band has no windows, and there are no doors, seams, nose shape or bogies. · judge-1 seat-night: The night window is a near-black panel with one lamp glow and no reflection of the lit cabin; the kettle is a lumpy blob. · judge-1 seat-day: B: no wood-laminate seat backs or partition, wall panels are flat white with even light, and the glass has no reflection. · judge-2 window: render window bay is bare: flat grey wall and sill, no table, no reflections on the glass · judge-2 passing: render body is a flat box: no roof equipment, bogies hidden in black, nose shape and window band differ from the photo · judge-2 passing-tgv-m: render inOui car is a plain white tube with no windows, doors, cab glass or nose; only the logo identifies it · judge-2 aisle: render seat backs are white plastic shells, not the wood-veneer backs; no luggage racks, signs or reading lights · judge-2 passing-avelia-liberty: render power car is a generic tube with a blue top; no cab nose, headlights or windows matching the photo · judge-2 seat-dusk: night cabin: lighting is flat, the seat cushion reads like a draped blob and the kettle is a crude shape · judge-2 ext-front: render nose lacks the cab window shape, wipers and grilles; bogies and underframe are a black slab · judge-2 roof: render roof is flat black with painted circles; the next car has a different body section and stripe height · judge-2 bogie: render bogie is two discs with no frame, springs or cables; window band has a stepped notch near the door · judge-2 ext-side: render windows are flat grey panels with posts between them; no roof grilles, car markings or bogie detail · judge-2 table: render table and seats are untextured flat panels; seat cushion top looks broken and the fold seam is missing · judge-2 passing-cr220j: render power car is a tube with painted stripes; no cab, headlights, doors or bogies like the photo · judge-2 seat-night: night cabin: window is a near-black void, light is flat, and props are crude shapes · judge-2 seat-day: render lacks the wood-veneer seat backs, signage and racks; walls and table are plain flat white · judge-3 window: Render: window wall is flat grey panels with no trim detail; window glass shows no reflection of the cabin. · judge-3 passing: Render: cab nose is a small blunt wedge, not the Giruno nose; red band and dark window band do not match the real car; bogies nearly invisible. · judge-3 passing-tgv-m: Render: the TGV-style power car is a plain cream tube with only a logo; no nose shape, windscreen, doors or panel seams. · judge-3 aisle: Render: seat headrest covers too large and bright; white seat shell blocks look chunky; light flat with weak contact shadows. · judge-3 passing-avelia-liberty: Render: the Avelia-style car is a smooth tube with a blue roof band and roof slats; no nose, headlights or windscreen. · judge-3 seat-dusk: Night render: coffee pot and table props are blobby and low-poly; window does not reflect the lit cabin at night. · judge-3 ext-front: Render: nose is a shallow generic wedge with a too-small windscreen; no visible bogie detail; body is flat untextured paint. · judge-3 roof: Render: separate red doors and white end panels break the continuous Giruno window band; roof is flat black with circle decals. · judge-3 bogie: Render: bogie is reduced to two dark discs with no frame, springs or dampers; window glass is matte grey with no reflection. · judge-3 ext-side: Render: square matte windows with posts and red end doors do not match the real rounded windows in a glossy black band; bogies barely shown. · judge-3 table: Render: table seems to float over dark slab legs; coffee pot is a blob; seat fabric is a flat dot pattern. · judge-3 passing-cr220j: Render: the Fuxing-style car is a cream tube with painted blue and black stripes; no nose, windows, doors or bogies.
