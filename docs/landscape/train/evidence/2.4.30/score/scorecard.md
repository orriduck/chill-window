# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.30

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 8 levels; merge blocked by: completeness.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 1.82 (1) | cabin colours sit 0.22 further from the reference photos than the photos sit from each other (≤ 0.10 to pass) |
| Detail by view distance | **1** | 2 | – | 1.45 (1) | – |
| Richness | **1** | 2 | – | 1.45 (1) | – |
| Material and light | **1** | 2 | – | 1.36 (1) | – |
| Completeness and correctness (blocks merge) | **2** | 1 | 3 | 2.45 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (largest gap first)

1. **fidelity** (caps at 2, −1): cabin colours sit 0.22 further from the reference photos than the photos sit from each other (≤ 0.10 to pass)

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 50.024 | 0.135 | 12 | 50.39 | 3.3 ± 0.88 | 4.6 ± 1 | 161 | 680k | 187k |
| seat-dusk | 49.435 | 0.152 | 11 | 45.24 | 3.37 ± 0.23 | 4 ± 0.2 | 165 | 646k | 187k |
| seat-night | 49.699 | 0.148 | 14 | 45.28 | 3.3 ± 0.2 | 3.9 ± 0 | 165 | 645k | 187k |
| aisle | 85.306 | 0.151 | 13 | 44.86 | 3.19 ± 0.18 | 3.87 ± 0.1 | 162 | 645k | 187k |
| window | 38.652 | 0.153 | 9 | 45.04 | 2.9 ± 0.02 | 3.97 ± 0.9 | 128 | 520k | 162k |
| table | 87.506 | 0.067 | 10 | 45.1 | 3.45 ± 0.8 | 3.93 ± 1 | 148 | 559k | 187k |
| ext-front | 5.217 | 0.596 | 11 | 46.22 | 3.05 ± 0.38 | 3.9 ± 0.7 | 123 | 1878k | 952k |
| ext-side | 24.424 | 0.381 | 8 | 45.04 | 2.76 ± 0.03 | 3.43 ± 0.1 | 93 | 621k | 158k |
| bogie | 58.806 | 0.207 | 7 | 45.09 | 2.7 ± 0.12 | 3.23 ± 0.6 | 93 | 606k | 158k |
| roof | 19.447 | 0.483 | 10 | 45.22 | 2.82 ± 0.15 | 3.57 ± 0.9 | 93 | 725k | 222k |
| passing | 10.894 | 0.19 | 7 | 44.88 | 2.78 ± 0.42 | 3.33 ± 0.3 | 93 | 619k | 292k |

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
| seat-day | [SBB 501 First Class Interior.jpg](https://commons.wikimedia.org/wiki/File:SBB_501_First_Class_Interior.jpg) | Superalbs, CC BY-SA 4.0 | 0.642 | 0.237 / 0.343 (0.69×) | 14 / 21 |
| seat-day | [Stadler EC250 - innoTrans 2016 (8).jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_-_innoTrans_2016_(8).jpg) | ubahnverleih, CC0 | 0.722 | 0.237 / 0.435 (0.54×) | 14 / 17 |
| seat-day | [InnoTrans 2016 (230) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(230)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.692 | 0.237 / 0.305 (0.78×) | 14 / 16 |
| aisle | [Inside the new Giruno train 2019-05-13 1.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_1.jpg) | Gefyrotes, CC BY-SA 4.0 | 0.561 | 0.217 / 0.37 (0.59×) | 15 / 19 |
| aisle | [SBB Giruno by Stadler (32932027547).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(32932027547).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.58 | 0.217 / 0.412 (0.53×) | 15 / 15 |
| aisle | [SBB Giruno by Stadler (47824061852).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(47824061852).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.588 | 0.217 / 0.349 (0.62×) | 15 / 14 |
| window | [Inside the new Giruno train 2019-05-13 5.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_5.jpg) | Gefyrotes, CC BY-SA 4.0 | – | – | – |
| window | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 015.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_015.jpg) | Raboe001, CC BY-SA 3.0 de | – | – | – |
| table | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 003.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_003.jpg) | Raboe001, CC BY-SA 3.0 de | 0.758 | 0.098 / 0.396 (0.25×) | 10 / 14 |
| table | [InnoTrans 2016 (236) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(236)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.702 | 0.098 / 0.294 (0.33×) | 10 / 18 |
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

Light: seat-day mean luma 85.71, crushed 0.02 %, blown 0 %; seat-dusk mean luma 73.54, crushed 6.6 %, blown 0 %; seat-night mean luma 72.15, crushed 12.55 %, blown 0 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 53 parts, day 30 m 53 parts, day 60 m 53 parts, day 120 m 53 parts, day 250 m 53 parts, day 500 m 53 parts, day 1000 m 53 parts, day 1600 m 53 parts, night 15 m 55 parts, night 30 m 55 parts, night 60 m 55 parts, night 120 m 55 parts, night 250 m 55 parts, night 500 m 55 parts, night 1000 m 55 parts, night 1600 m 55 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (3 runs; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): ext-front 1948k (2.29×).

Budgets: pass, initial JS 531.6 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Render median | Per judge | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 1.82 | 1.82, 1.82, 2 | 4 | 1 |
| detail | 1.45 | 1.45, 1.45, 1.44 | 4 | 1 |
| richness | 1.45 | 1.45, 1.45, 1.33 | 4 | 1 |
| material | 1.36 | 1.36, 1.27, 2 | 4 | 1 |
| completeness | 2.45 | 2, 2.45, 2.78 | 4 | 1 |

Judge notes: default aisle: Render cabin is sparse: no wood seat-back shells, no luggage racks with labels, no wall signs or magazines; seat fabric reads flat. · default roof: Render roof is a flat dark slab with painted circles; no roof equipment, vents or pantograph detail, and the gangway reads as a black box. · default seat-dusk: Kettle steam is an opaque white blob; wall and table are flat laminate with no small fittings beyond two switches. · default seat-day: Render lighting is washed out and flat; seat shells lack the wood back, the kettle steam is an opaque blob. · default passing: Render nose is faceted and low-poly, the black roof band of the real train is missing, door decal is a blurred rectangle, bogies barely visible. · default ext-side: Render has a white roof where the real car has a black roof with vents above the red stripe; windows are flat grey panes, no rounded gaskets, no UIC number lettering. · default seat-night: Night cabin lighting is plausible but surfaces are flat; steam blob and missing racks, signs and seat-back details. · default ext-front: Render nose lacks the red front mask shape, headlight clusters and windscreen detail; underframe and bogies are a dark slab. · default window: Render window has a thick plain frame, no dot-frit border, no sill grille, and glass without reflections. · default bogie: Render bogies are tiny discs hidden under a flat skirt (no springs, dampers, axle boxes or cables); door window is a blurred decal. · default table: Render has a strong blue colour cast with flat light; table lacks edge profile and hinge detail, steam is an opaque streak. · opus aisle: Render cabin is near-empty: no luggage racks with lights, no wood-veneer seat backs, no signage, magazines or wall sockets; seats are blocky with painted-on fabric. · opus roof: Render cars are flat boxes: roof is a plain dark slab with a few painted discs, the red stripe runs off the window band unlike the real train, and the inter-car gangway is a plain block. · opus seat-dusk: Night cabin reads plausibly but the kettle steam is an opaque white smear and the seat/table surfaces are smooth and untextured; light strips lack real fixture detail. · opus seat-day: Render daytime lighting is flat and blue-washed, the seat is a dark blob with no stitching or wood-veneer back, and the steam reads as a grey translucent pillar. · opus passing: Render nose is a faceted low-poly wedge with no windscreen detail visible, the window band carries posts between windows the real train lacks, and windows are flat grey boxes. · opus ext-side: Render window band has thick black posts and square-cornered grey panes instead of rounded gasketed windows on a seamless black band; no roof grilles, no fleet number or underframe detail, bogies barely visible. · opus seat-night: Same as the dusk view: steam is an opaque white smear over the kettle, and the aisle beyond the seats falls into an undefined dark void. · opus ext-front: Render nose is too blunt and boxy with an oversized flat black skirt; side has a large flat black panel instead of individual windows, and no bogie or pantograph detail at this distance. · opus window: Render window has no frit dot border, no sill grille and no table; the frame is a flat bevelled slab and the wall is a plain grey plane. · opus bogie: Render bogie is only two dark wheel discs under a flat skirt (no springs, dampers, axle boxes or brake discs); window posts and a black ledge notch near the door break the band, and the door has a blurry painted window. · opus table: Render table and seat are untextured flat slabs under a heavy blue cast; the floor carpet shows a blocky noise pattern and the steam is a grey smear. · sonnet aisle: Render seats are dark and flat with generic armrests; no wood panels, bins, or vestibule detail; lighting flat. · sonnet roof: Roof is a flat navy slab with few circles; body is plain white with a single red line and no panel seams. · sonnet seat-dusk: Night interior is dim and flat; seat and table props are generic with little reflection or contact shadow. · sonnet seat-day: Render window area is bluish and flat, seat is plain black, missing wood trim, stitching and cabin signs. · sonnet passing: Nose is blobby with navy cab glass, no seams or fine parts; gangway is a black blocky bellows and windows are plain grey. · sonnet ext-side: Windows are flat grey rectangles with no frames or reflections; underframe and bogies are dark blobs; no roof vents. · sonnet seat-night: Very dark scene; window shows no exterior and the cabin has little visible detail beyond the seat and table. · sonnet ext-front: Nose shape is simplified, no wipers or fine parts; body is smooth and flat with small distant detail. · sonnet window: Window frame is a plain grey slab with no vent grille, dotted glass film or sill detail. · sonnet bogie: Door area is a flat red panel with a smeared texture patch; bogies are tiny dark blobs and the gangway is a blocky shape; no cables or underframe parts. · sonnet table: Table has a few props but no fold seam detail, flat blue light, stripey carpet noise and plain seat fabric.
