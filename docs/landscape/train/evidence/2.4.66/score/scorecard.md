# Train scorecard: SBB Giruno RABe 501 (player's train), v2.4.66

Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in `scripts/lib/trainScore.mjs`. Target 3 on every dimension; 4 = a real photo.
Verdict: **not accepted**; total gap 7 levels; merge blocked by: completeness.

| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |
| --- | --- | --- | --- | --- | --- |
| Fidelity to references | **2** | 1 | – | 2 (1) | – |
| Detail by view distance | **1** | 2 | – | 1 (1) | – |
| Richness | **2** | 1 | – | 2 (1) | – |
| Material and light | **1** | 2 | – | 1 (1) | – |
| Completeness and correctness (blocks merge) | **2** | 1 | 3 | 2 (1) | – |
| Stability (blocks merge) | **3** | 0 | 4 | – | frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3 |
| Performance (blocks merge) | **4** | 0 | 4 | – | – |

## Top causes (route frame share × gap first; shares from `docs/landscape/frame-share/route.json`, v2.4.57)

1. **fidelity/detail/richness/material/completeness** (caps at 1, −2; glass: route 53 %, seat 53 %, rank 1.066): judges name glass in 14 note clauses, e.g. "seat-night: no cabin reflection"
2. **fidelity/detail/richness/material/completeness** (caps at 1, −2; cabin-shell: route 31 %, seat 32 %, rank 0.614): judges name cabin-shell in 5 note clauses, e.g. "seat-night: Night cabin reads plausibly"
3. **fidelity/detail/richness/material/completeness** (caps at 1, −2; seats: route 11 %, seat 11 %, rank 0.212): judges name seats in 21 note clauses, e.g. "seat-night: seat cushion"

Other causes: fidelity/detail/richness/material/completeness ≤ 1: judges name table-props in 15 note clauses, e.g. "seat-night: table props look soft"; fidelity/detail/richness/material/completeness ≤ 1: judges name window-frame in 2 note clauses, e.g. "table: the window-sill vent repeats uniformly."; fidelity/detail/richness/material/completeness ≤ 1: judges name train-exterior in 87 note clauses, e.g. "passing-cr220j: Render car body is a smooth blank shell with painted stripes: no windows"

## Shots

| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seat-day | 48.089 | 0.179 | 11 | 44.41 | 3.15 ± 0.56 | 3.67 ± 0.5 | 168 | 661k | 199k |
| seat-dusk | 48.206 | 0.202 | 16 | 44.74 | 3.12 ± 0.24 | 3.57 ± 0.2 | 172 | 671k | 199k |
| seat-night | 52.965 | 0.191 | 14 | 44.56 | 3 ± 0.05 | 3.5 ± 0 | 172 | 672k | 199k |
| aisle | 83.453 | 0.169 | 11 | 45.02 | 2.96 ± 0.2 | 3.47 ± 0.1 | 168 | 671k | 199k |
| window | 38.208 | 0.18 | 8 | 44.93 | 2.97 ± 0.09 | 5.13 ± 0.6 | 134 | 547k | 173k |
| table | 85.974 | 0.097 | 7 | 44.59 | 2.86 ± 0.08 | 3.43 ± 0.1 | 157 | 587k | 199k |
| ext-front | 4.705 | 0.628 | 10 | 44.65 | 2.64 ± 0.11 | 3.2 ± 0.2 | 123 | 1928k | 952k |
| ext-side | 24.348 | 0.376 | 10 | 44.56 | 2.41 ± 0.4 | 3.07 ± 0.4 | 93 | 640k | 158k |
| bogie | 58.783 | 0.203 | 9 | 44.72 | 2.41 ± 0.47 | 2.83 ± 0.5 | 93 | 623k | 158k |
| roof | 18.953 | 0.468 | 11 | 44.16 | 2.32 ± 0.12 | 2.87 ± 0.1 | 93 | 695k | 222k |
| passing | 5.215 | 0.402 | 12 | 44.57 | 2.45 ± 0.11 | 2.97 ± 0.1 | 98 | 634k | 292k |
| passing-cr220j | 14.942 | 0.164 | 7 | 44.92 | 2.51 ± 0.28 | 3.1 ± 0.2 | 102 | 1311k | 1059k |
| passing-avelia-liberty | 14.751 | 0.113 | 5 | 44.9 | 2.38 ± 0.05 | 3 ± 0.2 | 102 | 1316k | 1028k |
| passing-tgv-m | 21.818 | 0.063 | 5 | 44.82 | 2.34 ± 0.07 | 2.9 ± 0.2 | 102 | 1312k | 1048k |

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
| seat-day | [SBB 501 First Class Interior.jpg](https://commons.wikimedia.org/wiki/File:SBB_501_First_Class_Interior.jpg) | Superalbs, CC BY-SA 4.0 | 0.55 | 0.254 / 0.343 (0.74×) | 15 / 21 |
| seat-day | [Stadler EC250 - innoTrans 2016 (8).jpg](https://commons.wikimedia.org/wiki/File:Stadler_EC250_-_innoTrans_2016_(8).jpg) | ubahnverleih, CC0 | 0.644 | 0.254 / 0.435 (0.58×) | 15 / 17 |
| seat-day | [InnoTrans 2016 (230) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(230)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.498 | 0.254 / 0.305 (0.83×) | 15 / 16 |
| aisle | [Inside the new Giruno train 2019-05-13 1.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_1.jpg) | Gefyrotes, CC BY-SA 4.0 | 0.594 | 0.245 / 0.37 (0.66×) | 14 / 19 |
| aisle | [SBB Giruno by Stadler (32932027547).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(32932027547).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.578 | 0.245 / 0.412 (0.59×) | 14 / 15 |
| aisle | [SBB Giruno by Stadler (47824061852).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(47824061852).jpg) | Kecko from Rural area of Eastern Switzerland, CC BY 2.0 | 0.556 | 0.245 / 0.349 (0.7×) | 14 / 14 |
| window | [Inside the new Giruno train 2019-05-13 5.jpg](https://commons.wikimedia.org/wiki/File:Inside_the_new_Giruno_train_2019-05-13_5.jpg) | Gefyrotes, CC BY-SA 4.0 | – | – | – |
| window | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 015.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_015.jpg) | Raboe001, CC BY-SA 3.0 de | – | – | – |
| table | [Stadler SMILE 2026 - ECE 9 Hamburg Basel - by-RaBoe 003.jpg](https://commons.wikimedia.org/wiki/File:Stadler_SMILE_2026_-_ECE_9_Hamburg_Basel_-_by-RaBoe_003.jpg) | Raboe001, CC BY-SA 3.0 de | 0.451 | 0.138 / 0.396 (0.35×) | 7 / 14 |
| table | [InnoTrans 2016 (236) Travelarz.JPG](https://commons.wikimedia.org/wiki/File:InnoTrans_2016_(236)_Travelarz.JPG) | Travelarz, CC BY-SA 3.0 pl | 0.453 | 0.138 / 0.294 (0.47×) | 7 / 18 |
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

Light: seat-day mean luma 92.2, crushed 0.15 %, blown 0 %; seat-dusk mean luma 94.16, crushed 4.03 %, blown 0.01 %; seat-night mean luma 94.52, crushed 3.48 %, blown 0.01 %

## Completeness and stability

Static interior gate: pass. Camera clearance (0.55 m) in window shots: seat-day clear, seat-dusk clear, seat-night clear, aisle clear, window clear, table clear.
Stability tests (renderStability.test.ts, rollingStock.test.ts, doubleTrackAndStations.test.ts): pass.
Live LOD sweep, player train: day 15 m 53 parts, day 30 m 53 parts, day 60 m 53 parts, day 120 m 53 parts, day 250 m 53 parts, day 500 m 53 parts, day 1000 m 53 parts, day 1600 m 53 parts, night 15 m 55 parts, night 30 m 55 parts, night 60 m 55 parts, night 120 m 55 parts, night 250 m 55 parts, night 500 m 55 parts, night 1000 m 55 parts, night 1600 m 55 parts.
Live LOD sweep, passing train: 250 m 8 parts, 500 m 8 parts, 1000 m 8 parts, 1600 m 8 parts.

## Performance (3 runs; mean ± spread = max − min over runs)

Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under 22.2 ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; 425k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): ext-front 1929k (2.27×), passing-cr220j 1320k (1.55×), passing-avelia-liberty 1319k (1.55×), passing-tgv-m 1320k (1.55×).

Budgets: pass, initial JS 537.2 KB gzip. Console/page errors: 0.

## Blind judges (3 kept, 0 dropped for scoring photos below 3)

Real photo spotted in 100 % of pairs.

| Dimension | Median of shot medians | Per judge (mean) | Photo median | Agreement (pairs within 1) |
| --- | --- | --- | --- | --- |
| fidelity | 2 | 2.07, 1.86, 2.07 | 4 | 1 |
| detail | 1 | 1.43, 1.43, 1.43 | 4 | 1 |
| richness | 2 | 1.64, 1.64, 1.57 | 4 | 1 |
| material | 1 | 1.43, 1.43, 1.43 | 4 | 1 |
| completeness | 2 | 2.43, 2.14, 2.21 | 4 | 1 |

Not judged again (render within 0.3/255 mean difference of v2.4.64, earlier score kept): window (0.26), ext-front (0.12), ext-side (0), bogie (0), roof (0.04).

Judge notes: j1 passing-cr220j: Render car body is a smooth blank shell with painted stripes: no windows, doors, bogies or nose glazing visible, and the blue band shape differs from the photo's swept window band. · j1 seat-night: Night window is almost black with a single glowing blob and no cabin reflection; seat cushion and table props look soft and flat-lit. · j1 passing-avelia-liberty: Render power car is a featureless tube with a blue roof cap and slat-like roof vents; no cab windows, headlights, doors or bogies, unlike the photo's sculpted nose. · j1 table: Render table is a flat grey slab with blocky dark undersupports and visible panel seams; seat fabric pattern is flat and the window-sill vent repeats uniformly. · j1 passing: Render cars have flat painted windows and doors with no glazing depth, bogies are vague, and the nose car clips into the trees with a dark undersized cab. · j1 seat-dusk: Dusk scene reads well but the window shows no interior reflection and the seat cushion and table look soft-edged and flat-lit. · j1 aisle: Render seats use too-pale raw wood shells and flat red headrests; light is even with weak contact shadows, though the layout, signs, racks and display are present. · j1 seat-day: Render window seat area is flat-lit with no contact shadows; seat cushion has a blobby lump and the window glass shows no reflection. · j1 passing-tgv-m: Render power car is a plain white shell with only an inoui logo: no grey skirt, nose stripe, cab glass, doors or panel seams that the real TGV shows. · j2 passing-cr220j: Render nose is a blunt flat-sided slab with no cab windows, doors, headlights or bogie detail; stripes painted on a featureless body. · j2 seat-night: Night cabin reads plausibly but the seat cushion and table props look soft and blobby, and light pools are flat with weak contact shadows. · j2 passing-avelia-liberty: Render power car is a smooth white-and-blue tube with no windscreen, nose shape, doors or panel seams; roof grilles are the only relief. · j2 table: Render table is a flat tiled slab hovering with an odd dark block beneath it; seat edges are simple extrusions with no stitching. · j2 passing: Render SBB coaches have the right livery but the power car nose is a small detached wedge that does not match the Giruno cab shape. · j2 seat-dusk: Dusk cabin light is flat across walls and seats; the folded cushion on the seat looks like a lumpy placeholder. · j2 aisle: Render layout and props are right but wood seat shells and fabrics are flat-shaded, with little contact shadow under seats and tables. · j2 seat-day: Render seat lacks the wood shell and handle detail of the real first-class seat; the cushion and notebook on the table read as soft blobs. · j2 passing-tgv-m: Render TGV nose is a plain white tube with no black windscreen band, cab door, headlights or panel seams; only an inOui logo identifies it. · j3 passing-cr220j: Render body is a smooth tube with painted stripes only: no doors, no window band, no nose lights or cab glass, bogies hidden under a flat black skirt. · j3 seat-night: Night window is near-black with one glowing blob, and the seat cushion and table props have flat lighting with weak contact shadows. · j3 passing-avelia-liberty: Render power car is a plain blue-and-white capsule with roof slats only: no cab windscreen, headlights, doors or visible bogies. · j3 table: Render table and wall are flat untextured panels with visible seams, the table support is a floating dark block, and no contact shadows under props. · j3 passing: Render SBB coaches have the livery but flat sides, windows as dark boxes, bogies barely shown, and the following car's window band is one black slab. · j3 seat-dusk: Dusk scene reads well but the kettle and book sit on a flat table with no shadow, and the seat cushion geometry looks lumpy. · j3 aisle: Render layout and seats are close, but seat fabric and wood shells are flat with no stitching, lighting is flat, and the ceiling has a visible tiled pattern. · j3 seat-day: Render window side reads right but the table and kettle have no contact shadow and the wall panels and seat fabric are flat. · j3 passing-tgv-m: Render TGV is a blank white tube with one inOui logo: no dark nose band, cab glass, doors, window band or grey skirt line. · judge-1 bogie: A: windows are flat matte grey panels with no reflections, the bogie is two axle caps on a dark block with no wheels or dampers readable, and there are jagged notches in the black band beside the door. · judge-1 window: A: the glass shows no reflection or thickness and the wall and sill are plain flat panels; the frit dots and grille are the only fine detail. · judge-1 ext-side: B: windows are matte grey panels with ragged edges and no reflections, the body is one flat matte surface with no panel seams, vents or number labels, and the bogies are barely modelled. · judge-1 ext-front: A: the nose is simplified (no coupler hatch lines, wipers, grilles or cab door seams) and the body paint and glass have the same dull finish with no sky reflection. · judge-1 roof: A: the roof is a flat dark sheet with a few discs and a thin pantograph; no roof boxes, cables, insulators or panel seams, and the right-hand car has a solid black band with no windows. · judge-2 bogie: Render bogie is a pair of dark discs under a flat skirt with no springs, dampers, axle boxes or cables; the gangway is a black ribbed box and the body paint has no gloss. · judge-2 window: Render window has a dot-frit border but the glass shows no reflection of the cabin, and the sill and wall are plain flat panels with no table or props. · judge-2 ext-side: Render coach body is flat matte with grey opaque windows (rectangular, not the photo's rounded panes), no roof grilles, UIC number labels or visible bogie springs; the gangway bellows bulge past the body. · judge-2 ext-front: Render nose has the right red-white livery but no wiper, vents or coupler cover, the body is gloss-free and the windscreen has no reflections. · judge-2 roof: Render roof is flat dark navy with a few white disc placeholders instead of the photo's light grey roof equipment covers; the black gangway block between cars reads as a gap. · judge-3 bogie: Render bogie is a near-empty dark void with two small discs: no frame, springs, dampers or brake discs; windows are matte grey with no reflection. · judge-3 window: Render window glass shows no reflection or tint and the sill and wall are plain flat panels with no props. · judge-3 ext-side: Render coach has square matte windows with posts between them, no roof grilles, UIC number or underframe detail.
