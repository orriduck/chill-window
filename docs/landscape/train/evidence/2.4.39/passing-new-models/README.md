# Passing trains: CR220J, Avelia Liberty, TGV M (v2.4.39)

Real WebGPU renders (headless Chrome, Metal) from the open line 45 km past Zurich HB, 14:30 local time.
Each image shows a side view (left) and a nose three-quarter view (right). The spawn hook forces the model;
in normal play China, the USA and France pick it on two of every three encounters.

| Model | Image | Power car | Coach |
| --- | --- | --- | --- |
| `cr220j-fuxing` | [cr220j-fuxing.webp](cr220j-fuxing.webp) | 26,474 triangles | 15,266 triangles |
| `amtrak-avelia-liberty` | [amtrak-avelia-liberty.webp](amtrak-avelia-liberty.webp) | 21,310 triangles | 14,720 triangles |
| `sncf-tgv-m` | [sncf-tgv-m.webp](sncf-tgv-m.webp) | 22,390 triangles | 15,452 triangles |

## References

Collected with `node tools/station-refs/cli.mjs train --model=<id>`; picks in `docs/landscape/train/refs/passing/<id>/manual.json`.

### China Railway CR220J Fuxing

- side: [CR220J1-2601 at CARS Testing Track (20250219152835).jpg](https://commons.wikimedia.org/wiki/File:CR220J1-2601_at_CARS_Testing_Track_(20250219152835).jpg), N509FZ, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- side: [FXD3D-J0001 (CR220J) on Mile-Mengzi Railway (Feb 2026).jpg](https://commons.wikimedia.org/wiki/File:FXD3D-J0001_(CR220J)_on_Mile-Mengzi_Railway_(Feb_2026).jpg), 米轨-Train, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0)
- front-three-quarter: [CR220J1-2601 at CARS Testing Track (20250219152420).jpg](https://commons.wikimedia.org/wiki/File:CR220J1-2601_at_CARS_Testing_Track_(20250219152420).jpg), N509FZ, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- nose: [CR220J1-2601 at CARS Testing Track (20250219152835).jpg](https://commons.wikimedia.org/wiki/File:CR220J1-2601_at_CARS_Testing_Track_(20250219152835).jpg), N509FZ, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- livery: [FXD3D-J0001 (CR220J) on Mile-Mengzi Railway (Feb 2026).jpg](https://commons.wikimedia.org/wiki/File:FXD3D-J0001_(CR220J)_on_Mile-Mengzi_Railway_(Feb_2026).jpg), 米轨-Train, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0)

### Amtrak NextGen Acela (Alstom Avelia Liberty)

- side: [Avelia Liberty Newark, DE.jpg](https://commons.wikimedia.org/wiki/File:Avelia_Liberty_Newark,_DE.jpg), Fan Railer, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- front-three-quarter: [Avelia Liberty Newark, DE.jpg](https://commons.wikimedia.org/wiki/File:Avelia_Liberty_Newark,_DE.jpg), Fan Railer, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- nose: [Acela Express train 2173 September 2025.jpg](https://commons.wikimedia.org/wiki/File:Acela_Express_train_2173_September_2025.jpg), 4300streetcar, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0)
- livery: [Acela Express train 2173 September 2025.jpg](https://commons.wikimedia.org/wiki/File:Acela_Express_train_2173_September_2025.jpg), 4300streetcar, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0)

### SNCF TGV M (Alstom Avelia Horizon)

- side: [TGV M Nouvelle Génération 1011 et TGV Duplex 226 à Marseille Saint-Charles.jpg](https://commons.wikimedia.org/wiki/File:TGV_M_Nouvelle_G%C3%A9n%C3%A9ration_1011_et_TGV_Duplex_226_%C3%A0_Marseille_Saint-Charles.jpg), Trainsandstations, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0)
- front-three-quarter: [TGV M Nouvelle Génération 1011 et TGV Duplex 226 à Marseille Saint-Charles.jpg](https://commons.wikimedia.org/wiki/File:TGV_M_Nouvelle_G%C3%A9n%C3%A9ration_1011_et_TGV_Duplex_226_%C3%A0_Marseille_Saint-Charles.jpg), Trainsandstations, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0)
- nose: [TGV M Nouvelle Génération 1011 et TGV Duplex 226 à Marseille Saint-Charles.jpg](https://commons.wikimedia.org/wiki/File:TGV_M_Nouvelle_G%C3%A9n%C3%A9ration_1011_et_TGV_Duplex_226_%C3%A0_Marseille_Saint-Charles.jpg), Trainsandstations, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0)
- livery: [TGV-M et ETR-1000 en gare de Chambéry en soirée (mai 2026).JPG](https://commons.wikimedia.org/wiki/File:TGV-M_et_ETR-1000_en_gare_de_Chamb%C3%A9ry_en_soir%C3%A9e_(mai_2026).JPG), Florian Pépellin, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
