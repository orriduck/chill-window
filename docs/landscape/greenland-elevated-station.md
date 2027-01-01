# Greenland · a roof over the fjord

[Corridor proposal #611](https://github.com/orriduck/chill-window/issues/611) · design study, checked 2027-01-01

The coloured roof tells a rider which stop is approaching. Underneath, two glazed stair halls lead straight up from the snow to separate side platforms. Most of the tundra remains open beneath the deck. The model needs no continuous embankment or terrain cut. Pile depth, snow shedding and wind protection are visual design assumptions pending site engineering.

## What informed the shape

- **Shanghai.** [PFEIFER’s project photographs, p. 12](https://pfeifer-structures.com.cn/uploadfile/upload/2020042909185274.pdf#page=12) show the long undulating Line 17 roofs at Zhaoxiang and Middle Jiasong Road, with colour at the edge and glazing below. Here the leading edge sweeps back towards the eaves. Forked steel ribs carry an insulated standing-seam shell out over the boarding lanes.
- **Denmark and Switzerland.** [PLH’s five elevated Ørestad stops](https://www.plh.dk/projects/metro-stations-orestad) put transparent, illuminated pavilions on concrete. [Erlenbach im Simmental, figures 6–7](https://unece.org/sites/default/files/2024-11/Final_Small_COFFI%20Market%20Statement%20for%20Switzerland%202024%20UN-ECE.pdf#page=12) shows the rhythm of a small timber shelter. Keep the view through the windbreak, with larch overhead and warm light recessed along the grain.
- **Greenland.** [Sisimiut’s painted wooden houses](https://visitgreenland.com/articles/the-13-best-viewpoints-in-sisimiut/) and [Ilulissat Icefjord Centre’s curved steel frames, wood and glass](https://www.isfjordscentret.gl/en/about-us/architecture/) suggested a single saturated roof over a warm interior. The town colours below are design choices. The falling roof edges face away from the tracks. Three sill spacers suggest a sealed triple-glazed unit using one transparent shell to limit overdraw.

## Placement in metres

The GLB contains two independent roots at the same origin. Instantiate them separately. X runs across the line, Y points up and Z follows the tracks. Blender exports (x, y, z) as (x, z, −y).

| Element | Dimensions and placement |
| --- | --- |
| PolarStation | Centre on Track 1 at rail level. Two straight, level track centres at X = 0 and −4.20, standard gauge 1.435. The [track tool](../../src/world/trackSection.ts) supplies both tracks separately. Exclude curves, switches and widened island layouts. |
| Clearance | Keep X ±1.62 about each centre free from Y 0.05 through 5.80 for the entire length. Both platform noses stand 1.70 from the nearest centre, leaving 80 mm beyond that envelope. |
| Boarding | Two 216 × 5.52 platforms at Y 0.96, Z −108 to +108. Outer screens centre 7.03 from the nearest track. Four 5.52 × 2.44 shelters centre at Z ±27. |
| Canopy and hall | Roof 32 across, 80 long at the crown and 48 at the eaves. Crown Y 9.13 including standing seams. Ribs every 6. Each 36 m hall has a lift and five stair flights of 12 rises, from Y −9.88 to +0.96. Nominal ground Y −10, piles to −11. |
| PolarSpan | One 24 × 11 box girder, top Y −0.55 and keel −2.13. Twin 1.54 diameter columns at 4.96 centres below the cap. Slatted parapets reach Y 1.35. Place centres at Z ±120, then repeat every 24. |

## One finish per town

Clone only the **CoastalEnamel** material per instance and set its sRGB base colour. Share the geometry and the other finishes. The default is Nuuk.

| Nuuk · fjord red | Sisimiut · ochre | Qaqortoq · cobalt | Paamiut · moss | Tasiilaq · fjord blue |
| --- | --- | --- | --- | --- |
| `#B9382D` | `#E89D1C` | `#245EAA` | `#50816B` | `#287F99` |

Run `blender -b -t 2 --python-exit-code 1 -P tools/asset-studio/blender/greenland_station.py` with project dependencies installed. This updates the [world kit](../../public/models/world/greenland_station_kit.glb) and asset hashes. The lazy manifest key `greenland-station-kit` reserves the kit for explicit use. No station or route loads it yet. Snow, mountains, rails and studio lights appear only in the offline previews.
