# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.37

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 8 levels; merge blocked by: completeness.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 1.73 (1) | cabin colours sit 0.23 further from the reference photos than the photos sit from each other (≤ 0.10 to pass) |
| Detail by view distance | **1** | 2 | – | 1.36 (1) | – |
| Richness | **1** | 2 | – | 1.36 (1) | – |
| Material and light | **1** | 2 | – | 1.27 (1) | – |
| Completeness and correctness (blocks merge) | **2** | 1 | 3 | 1.82 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (largest gap first)

1. **fidelity** (caps at 2, −1): cabin colours sit 0.23 further from the reference photos than the photos sit from each other (≤ 0.10 to pass)

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 50.06 | 0.134 | 12 | 50.03 | 3.16 ± 0.41 | 4.57 ± 0.5 | 161 | 675k | 187k |
| seat-dusk | 49.168 | 0.145 | 11 | 45.07 | 3.43 ± 0.61 | 4 ± 0.9 | 165 | 646k | 187k |
| seat-night | 49.199 | 0.147 | 14 | 45.15 | 3.19 ± 0.14 | 3.77 ± 0.1 | 165 | 645k | 187k |
| aisle | 85.255 | 0.15 | 13 | 44.7 | 3.03 ± 0.15 | 3.6 ± 0.2 | 162 | 645k | 187k |
| window | 38.548 | 0.152 | 9 | 44.97 | 3.06 ± 0.4 | 5.7 ± 3.4 | 128 | 520k | 162k |
| table | 87.578 | 0.067 | 10 | 45.26 | 2.81 ± 0.3 | 3.43 ± 0.5 | 148 | 559k | 187k |
| ext-front | 4.785 | 0.646 | 12 | 45.05 | 2.94 ± 0.43 | 4.63 ± 1.8 | 123 | 2053k | 952k |
| ext-side | 24.397 | 0.379 | 8 | 45.15 | 2.7 ± 0.08 | 3.8 ± 1.7 | 93 | 621k | 158k |
| bogie | 58.742 | 0.206 | 7 | 44.99 | 2.46 ± 0.34 | 3.1 ± 0.3 | 93 | 606k | 158k |
| roof | 19.125 | 0.482 | 10 | 44.91 | 2.63 ± 0.73 | 4.43 ± 3.8 | 93 | 725k | 222k |
| passing | 5.641 | 0.304 | 8 | 45.33 | 2.61 ± 0.34 | 3.17 ± 0.3 | 93 | 619k | 292k |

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

Light: seat-day mean luma 85.52, crushed 0.02 %, blown 0 %; seat-dusk mean luma 73.1, crushed 6.69 %, blown 0 %; seat-night mean luma 72.16, crushed 13.04 %, blown 0 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 53 parts, day 30 m 53 parts, day 60 m 53 parts, day 120 m 53 parts, day 250 m 53 parts, day 500 m 53 parts, day 1000 m 53 parts, day 1600 m 53 parts, night 15 m 55 parts, night 30 m 55 parts, night 60 m 55 parts, night 120 m 55 parts, night 250 m 55 parts, night 500 m 55 parts, night 1000 m 55 parts, night 1600 m 55 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (3 runs; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): ext-front 2053k (2.42×).

Budgets: pass, initial JS 533.6 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.73 | 1.73, 1.55, 1.91 | 4 | 1 |
| detail | 1.36 | 1.27, 1.36, 1.55 | 4 | 1 |
| richness | 1.36 | 1.36, 1.45, 1.36 | 4 | 1 |
| material | 1.27 | 1.27, 1.27, 1.91 | 4 | 1 |
| completeness | 1.82 | 1.82, 1.82, 2.55 | 4 | 1 |

Judge notes: default roof: Render: dark posts between every window and a separate red door band the real train lacks; roof is flat with placeholder disc shapes, no visible bogies. · default table: Render: table hangs over the aisle detached from the wall, seat fabric reads as blocky pixel noise, steam is an opaque white smear, whole view is flat blue-grey. · default window: Render: window frame is a plain beveled box with no glass reflection, no frit dots, no sill vent grille; wall panel is bare. · default seat-night: Night cabin: kettle has a glowing white blob where steam should be, window shows no interior reflection at night, seat back looks flat and fabric generic. · default ext-front: Render: nose is too short and blunt with the red band in the wrong place, bogies hidden by a solid skirt, no headlight cluster detail or panel seams. · default seat-day: Render: no wood-veneer seat backs, no signs or passenger display, steam blob on the table, light is flat with no contact shadows under seats. · default passing: Render: passing-train nose visibly intersects and overlaps the adjacent coach; window posts and blank door panel unlike the real continuous dark band. · default aisle: Render: all seats black with no wood-veneer backs, no seat logos, ceiling bins plain; parts generic though the layout and display read right. · default bogie: Render: bogie is two floating discs with no frame, dampers or springs; door is a flat red slab with a blurred patch; a dark post and odd notch at the door edge. · default ext-side: Render: dark posts between square windows instead of rounded windows in a continuous black band; no roof grilles, no vehicle numbers, bogies reduced to discs. · default seat-dusk: Dusk cabin: same glowing steam blob over the kettle, window glass shows no interior reflection, seat fabric and wall panels generic. · opus roof: Render: car body has separate posts and boxed windows the real flush black window band lacks; flat-black roof with odd round decals; end car shows a different blank glazing band. · opus table: Render: floor carpet shows a coarse blocky pixel texture; table and seats lack edges and shadows, the scene is flat and blue-tinted. · opus window: Render: window has no dot-frit border, no sill grille, glass without reflection; wall is flat plastic panels. · opus seat-night: Night render: lights read, but the seat and table are blocky; the window shows no interior reflection at night; seat cushion fabric looks like a crumpled sheet. · opus ext-front: Render: nose is a wide flat wedge with a low black skirt, not the tall rounded Giruno nose; red band and window band proportions are off; no visible bogies. · opus seat-day: Render: no wood-veneer seat backs, no signs or info screens; seat cushion looks like a draped sheet; light is flat with no contact shadows. · opus passing: Render: passing train cars have mismatched window treatments (separate boxes vs blank band); the near nose clips into the passing train and the bogies are simple discs. · opus aisle: Render: seats are black blocks with no fabric dot pattern; few props, no luggage-rack signs; glowing haze at the left; seats and tables look blocky. · opus bogie: Render: bogie is two wheel discs with no frame, springs or dampers; door has a blurry painted window; window band has stray notches and gaps near the door. · opus ext-side: Render: windows are evenly spaced boxes with posts in a band the real train has flush; no roof grilles, no underframe skirt detail, bogies are bare discs. · opus seat-dusk: Dusk render: the window shows the outside scene bright with no reflection of the lit cabin; seat cushion reads as a crumpled sheet; props are simple shapes. · sonnet roof: Render roof is a flat dark slab with painted discs and a flat painted livery, unlike the real grey roof equipment. · sonnet table: Render table is a flat blue slab with generic props and a dim, flat-lit floor. · sonnet window: Render window is a plain frame with no vent strip, perforated film or reflections; wall is flat. · sonnet seat-night: Night cabin is mostly black, with flat wall panels and floating lit props; seats lack stitching and contact shadow. · sonnet ext-front: Render nose is a smooth blob with a painted red cap, no wipers or grilles, bogies are tiny. · sonnet seat-day: Render cabin lacks wood panelling, luggage racks, signs and an aisle step; headrest is plain red. · sonnet passing: Render nose and cars are flat painted bands with a black blob window strip and a crude front. · sonnet aisle: Render seats are dark blocky shapes with no fabric pattern and no wood back panels; the rest is generic. · sonnet bogie: Render gangway and bogie are blobs with no cables, dampers or brake discs, and the livery is wrong. · sonnet ext-side: Render has flat grey windows, no window band, no roof grilles or underframe detail; the body is a plain slab. · sonnet seat-dusk: Dusk cabin is a flat-lit version of the same interior; props float and the walls are flat.
