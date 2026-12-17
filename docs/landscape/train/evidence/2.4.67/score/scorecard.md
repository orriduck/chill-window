# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.67

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 8 levels; merge blocked by: completeness, richness (regressed).

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 2 (1) | – |
| Detail by view distance | **1** | 2 | – | 1 (1) | – |
| Richness | **1** | 2 | – | 1 (1) | – |
| Material and light | **1** | 2 | – | 1 (1) | – |
| Completeness and correctness (blocks merge) | **2** | 1 | 3 | 2 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **fidelity/detail/richness/material/completeness** (caps at 1, −2; glass: route 53 %, seat 53 %, rank 1.066): judges name glass in 17 note clauses, e.g. "seat-dusk: doubled reflection of the cabin interior that reads as a messy ghost image"
2. **fidelity/detail/richness/material/completeness** (caps at 1, −2; cabin-shell: route 31 %, seat 32 %, rank 0.614): judges name cabin-shell in 15 note clauses, e.g. "seat-dusk: lighting is otherwise plausible."
3. **fidelity/detail/richness/material/completeness** (caps at 1, −2; seats: route 11 %, seat 11 %, rank 0.212): judges name seats in 9 note clauses, e.g. "table: seats are clean"

Other causes: fidelity/detail/richness/material/completeness ≤ 1: judges name table-props in 10 note clauses, e.g. "table: Render table"; fidelity/detail/richness/material/completeness ≤ 1: judges name window-frame in 8 note clauses, e.g. "window: Render window frame"; fidelity/detail/richness/material/completeness ≤ 1: judges name train-exterior in 82 note clauses, e.g. "bogie: Render shows a red hinged door"

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 47.631 | 0.204 | 11 | 44.79 | 3.48 ± 0.14 | 4.07 ± 0.4 | 168 | 661k | 199k |
| seat-dusk | 48.64 | 0.215 | 15 | 45.19 | 3.48 ± 0.45 | 4.13 ± 0.6 | 172 | 670k | 199k |
| seat-night | 50.017 | 0.22 | 14 | 44.94 | 3.64 ± 0.1 | 4.53 ± 0.6 | 172 | 671k | 199k |
| aisle | 83.01 | 0.19 | 12 | 45.02 | 3.48 ± 0.42 | 4.3 ± 1 | 168 | 670k | 199k |
| window | 38.474 | 0.182 | 8 | 44.98 | 3.38 ± 0.44 | 5.9 ± 2.3 | 134 | 547k | 173k |
| table | 85.285 | 0.118 | 8 | 45 | 3.32 ± 0.31 | 3.83 ± 0.5 | 157 | 587k | 199k |
| ext-front | 4.708 | 0.629 | 10 | 44.95 | 3 ± 0.21 | 3.57 ± 0.1 | 123 | 1928k | 952k |
| ext-side | 24.335 | 0.378 | 10 | 44.92 | 2.54 ± 0.14 | 3.23 ± 0.1 | 93 | 638k | 158k |
| bogie | 58.812 | 0.209 | 9 | 44.97 | 2.55 ± 0.12 | 3 ± 0.2 | 93 | 622k | 158k |
| roof | 18.987 | 0.473 | 11 | 44.93 | 2.55 ± 0.27 | 3.13 ± 0.2 | 93 | 698k | 222k |
| passing | 7.39 | 0.381 | 10 | 45.13 | 2.96 ± 0.49 | 4.53 ± 3.3 | 98 | 634k | 292k |
| passing-cr220j | 14.794 | 0.166 | 7 | 44.86 | 2.71 ± 0.32 | 3.8 ± 1.1 | 102 | 1331k | 1059k |
| passing-avelia-liberty | 14.096 | 0.121 | 5 | 45.16 | 2.68 ± 0.12 | 3.23 ± 0.3 | 102 | 1326k | 1043k |
| passing-tgv-m | 21.919 | 0.056 | 5 | 45.06 | 2.79 ± 0.22 | 3.47 ± 0.3 | 102 | 1328k | 1048k |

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
| seat-day | [SBB 501 First Class Interior.jpg](https://commons.wikimedia.org/wiki/File:SBB_501_First_Class_Interior.jpg) | Superalbs, CC BY-SA 4.0 | 0.555 | 0.269 / 0.343 (0.78×) | 17 / 21 |
| seat-day | [Stadler EC250 - innoTrans 2016 (8).jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_-_innoTrans_2016_(8).jpg) | ubahnverleih, CC0 | 0.634 | 0.269 / 0.435 (0.62×) | 17 / 17 |
| seat-day | [InnoTrans 2016 (230) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(230)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.498 | 0.269 / 0.305 (0.88×) | 17 / 16 |
| aisle | [Inside the new Giruno train 2019-05-13 1.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_1.jpg) | Gefyrotes, CC BY-SA 4.0 | 0.575 | 0.266 / 0.37 (0.72×) | 15 / 19 |
| aisle | [SBB Giruno by Stadler (32932027547).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(32932027547).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.547 | 0.266 / 0.412 (0.65×) | 15 / 15 |
| aisle | [SBB Giruno by Stadler (47824061852).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(47824061852).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.523 | 0.266 / 0.349 (0.76×) | 15 / 14 |
| window | [Inside the new Giruno train 2019-05-13 5.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_5.jpg) | Gefyrotes, CC BY-SA 4.0 | – | – | – |
| window | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 015.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_015.jpg) | Raboe001, CC BY-SA 3.0 de | – | – | – |
| table | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 003.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_003.jpg) | Raboe001, CC BY-SA 3.0 de | 0.416 | 0.163 / 0.396 (0.41×) | 8 / 14 |
| table | [InnoTrans 2016 (236) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(236)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.437 | 0.163 / 0.294 (0.55×) | 8 / 18 |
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
| Merged_ArmchairRoot_matte_slate | 24.5k | normalMap, roughnessMap, emissiveNode, aoNode | 0.72 | 100 % |
| Merged_ArmchairRoot_theme_upholstery_primary | 19.2k | map, normalMap, roughnessMap, emissiveNode, aoNode | 1 | 100 % |
| Merged_ArmchairRoot_ext_swiss_white | 12.9k | none | 0.24 | 100 % |
| Merged_ArmchairRoot_theme_brass | 12.4k | map, normalMap, roughnessMap, emissiveNode, aoNode | 1 | 100 % |
| SeatShellVeneer / Merged_SeatShellVeneer | 9.2k | normalMap, colorNode, roughnessNode, emissiveNode, aoNode | 0.44 | 100 % |
| ext_slate_dark / wall_left_ext_slate_dark | 6k | map, normalMap, roughnessMap | 0.7 | 100 % |
| ext_slate_dark / wall_right_ext_slate_dark | 6k | map, normalMap, roughnessMap | 0.7 | 100 % |
| theme_brass / wall_left_theme_brass | 6k | map, normalMap, roughnessMap, emissiveNode, aoNode | 1 | 100 % |
| theme_brass / wall_right_theme_brass | 6k | map, normalMap, roughnessMap, emissiveNode, aoNode | 1 | 100 % |
| Merged_bogie_0_cast_iron | 5.4k | normalMap, roughnessMap | 1.3 | 100 % |
| Consolidated_matte-dielectric / Consolidated_matte-dielectric_Trim | 4.1k | none | 0.84 | 100 % |
| Merged_end_bulkheads_theme_brass | 4k | map, normalMap, roughnessMap, emissiveNode, aoNode | 1 | 100 % |
| Merged_ArmchairRoot_cab_console_glow | 3.7k | none | 0.18 | 100 % |
| Merged_ArmchairRoot_theme_headrest_accent | 3.7k | map, normalMap, roughnessMap, emissiveNode, aoNode | 0.94 | 100 % |
| LuggageFabric / Merged_LuggageFabric | 3.5k | normalMap, emissiveNode, aoNode | 0.86 | 0 % |
| Merged_bogie_0_ext_wheel_steel | 3.3k | normalMap, roughnessMap | 0.96 | 100 % |

Light: seat-day mean luma 92.85, crushed 0.12 %, blown 0 %; seat-dusk mean luma 94.96, crushed 4.01 %, blown 0.01 %; seat-night mean luma 93.89, crushed 3.71 %, blown 0.01 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 53 parts, day 30 m 53 parts, day 60 m 53 parts, day 120 m 53 parts, day 250 m 53 parts, day 500 m 53 parts, day 1000 m 53 parts, day 1600 m 53 parts, night 15 m 55 parts, night 30 m 55 parts, night 60 m 55 parts, night 120 m 55 parts, night 250 m 55 parts, night 500 m 55 parts, night 1000 m 55 parts, night 1600 m 55 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (3 runs; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): ext-front 1928k (2.27×), passing-cr220j 1336k (1.57×), passing-avelia-liberty 1328k (1.56×), passing-tgv-m 1330k (1.56×).

Budgets: pass, initial JS 537.2 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Median of shot medians | Per judge (mean) | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 2 | 1.79, 1.86, 1.86 | 4 | 1 |
| detail | 1 | 1.43, 1.43, 1.43 | 4 | 1 |
| richness | 1 | 1.5, 1.79, 1.5 | 4 | 1 |
| material | 1 | 1.43, 1.43, 1.43 | 4 | 1 |
| completeness | 2 | 2.29, 2.07, 2.07 | 4 | 1 |

Judge notes: judge-1 bogie: Render shows a red hinged door and black window band with posts, not the Giruno plug door; bogie is hidden, almost no undercarriage detail. · judge-1 ext-side: Render windows are flat grey panes with posts between them, and there are no roof grilles, number markings or real bogie detail. · judge-1 table: Render table and seats are clean, but small parts are missing (power sockets, the table fold and hinge, seat stitching); the shading is soft but flat. · judge-1 passing: Render nose is a blunt low-poly wedge, red stripe placement is wrong, and gangway bellows are oversized black bands. · judge-1 seat-dusk: At night the window shows an aliased, doubled reflection of the cabin interior that reads as a messy ghost image; lighting is otherwise plausible. · judge-1 passing-avelia-liberty: Render end car is a blue/white box with plain roof slats; no nose shape, cab window or headlights match the real Avelia front. · judge-1 seat-night: Night window reflection is a pixelated doubled image of the cabin; ceiling light strips glow well but there is no contact shadow under props. · judge-1 ext-front: Render nose is too short and blocky with a black skirt, bogies barely visible; no cab door, grille or pantograph detail. · judge-1 window: Render window frame and sill read as plain grey plastic; the frit dot band is present but there is no glass reflection and no props on the sill. · judge-1 passing-tgv-m: Render 'inOui' car is a plain white slab with no TGV nose, cab windows or roof equipment; only the logo hints at the model. · judge-1 aisle: Render cabin layout is close, but the textures are generic, shading under the seats is flat, and the aisle floor looks like an untextured strip. · judge-1 passing-cr220j: Render end car is a box with a blue stripe; no streamlined nose, cab windows or bogie detail like the real Fuxing unit. · judge-1 seat-day: Render seat row is repetitive and clean, but the wood backs, signs and info screens of the real cabin are missing; the window frame is plain. · judge-1 roof: Render roof is flat dark with round blobs instead of the real roof equipment; window band with posts and hinged red doors do not match. · judge-2 bogie: Render bogies are just dark discs and wheels with no frame, springs or dampers; doors red instead of grey with no window posts matching the real flush ribbon glazing. · judge-2 ext-side: Render windows are flat grey panels with no glass reflections or rounded gaskets; underframe and bogies are black blobs, no lettering below the logo. · judge-2 table: Render table and props are clean but the seat fabric reads as flat print; little contact shadow under the kettle and cup. · judge-2 passing: Render nose is a blocky wedge with a stiff stripe, the far car has an unbroken black band with no windows, and bogies are plain discs. · judge-2 seat-dusk: Night window reflection shows a ghosted cabin with blocky props overlaid on the outside, reading as a doubled scene rather than glass. · judge-2 passing-avelia-liberty: Render power car is a blue-white slab with roof slats and no nose, cab windows or headlights; it looks nothing like the photo. · judge-2 seat-night: Window reflection mirrors the cabin with blocky low-detail props and a stray bright light, glass looks like a second room. · judge-2 ext-front: Render cab nose is blunt with tiny headlights, the coach glazing lacks posts and door detail, bogies and underframe almost invisible. · judge-2 window: Render window frit dots and sill are present but the glazing has no reflection and the window frame is flat grey. · judge-2 passing-tgv-m: Render inOui car is a plain white tube with no nose, cab, doors or windows; only a small logo identifies it. · judge-2 aisle: Render seats and racks are close, but walls and ceiling are flat and the far end lacks the glass door and signage detail of the photo. · judge-2 passing-cr220j: Render car is a white tube with painted blue and black stripes, no nose, windows, doors or bogies visible. · judge-2 seat-day: Render seats lack the wood-shell backs and wall signage; window frame and walls are flat grey with little shading. · judge-2 roof: Render roof is a flat black slab with round vent decals; windows are dark boxes with a white line, bogies are not visible. · judge-3 bogie: render: bogies are almost invisible dark blobs, posts between windows and a flat painted door; the real train has one continuous black window band and no bogie detail is missing like this · judge-3 ext-side: render: square window panes separated by posts instead of rounded windows in a glossy black band; flat matte body, roof has no vents, bogies are bare discs · judge-3 table: render: table and wall surfaces are flat grey with no contact shadows; kettle and cup read as clean CG props · judge-3 passing: render: front car has a blank black window band with no windows or door, nose is a smooth blob, gangway is a dark bellows block · judge-3 seat-dusk: night render: window reflection shows a blocky ghost cabin over the scene; ceiling lights pool well but table and wall surfaces stay flat · judge-3 passing-avelia-liberty: render: the blue-white power car has no windows, no nose lights and no doors, a slab with black roof slats; does not match the Avelia front at all · judge-3 seat-night: night render: interior reflection in the window shows boxy low-detail geometry and a floating table slab · judge-3 ext-front: render: end car side is a blank black band with no windows or doors; nose has no grille or red wrap shape of the real Giruno · judge-3 window: render: window frame and wall are flat grey panels with no props; window glass has dot frit but no reflection · judge-3 passing-tgv-m: render: TGV car is a plain white slab with a small logo, no windows, no nose shape, cab glass reads as a clipped dark fin · judge-3 aisle: render: seats and layout are close but luggage racks hold blocky bags and light is flat under the seats · judge-3 passing-cr220j: render: the blue-striped car has no windows, doors or nose; the stripes are painted flat on a featureless body
