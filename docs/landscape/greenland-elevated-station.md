# Greenland · a roof over the fjord

[Corridor proposal #611](https://github.com/orriduck/chill-window/issues/611) · design study, checked 2027-01-01

The coloured roof tells a rider which stop is approaching. Underneath, two glazed stair halls lead straight up from the snow to separate side platforms. Most of the tundra remains open beneath the deck. The model needs no continuous embankment or terrain cut. Pile depth, snow shedding and wind protection are visual design assumptions pending site engineering.

## What informed the shape

- **Shanghai.** [PFEIFER’s project photographs, p. 12](https://pfeifer-structures.com.cn/uploadfile/upload/2020042909185274.pdf#page=12) show the long undulating Line 17 roofs at Zhaoxiang and Middle Jiasong Road, with colour at the edge and glazing below. Here the leading edge sweeps back towards the eaves. Forked steel ribs carry an insulated standing-seam shell out over the boarding lanes.
- **Denmark and Switzerland.** [PLH’s five elevated Ørestad stops](https://www.plh.dk/projects/metro-stations-orestad) put transparent, illuminated pavilions on concrete. [Erlenbach im Simmental, figures 6–7](https://unece.org/sites/default/files/2024-11/Final_Small_COFFI%20Market%20Statement%20for%20Switzerland%202024%20UN-ECE.pdf#page=12) shows the rhythm of a small timber shelter. Keep the view through the windbreak, with larch overhead and warm light recessed along the grain.
- **Greenland.** [Sisimiut’s painted wooden houses](https://visitgreenland.com/articles/the-13-best-viewpoints-in-sisimiut/) and [Ilulissat Icefjord Centre’s curved steel frames, wood and glass](https://www.isfjordscentret.gl/en/about-us/architecture/) suggested a single saturated roof over a warm interior. The town colours below are design choices. The falling roof edges face away from the tracks. Three sill spacers suggest a sealed triple-glazed unit using one transparent shell to limit overdraw.

## Placement in metres

The GLB contains three independent roots at the same origin. Instantiate them separately. X runs across the line, Y points up and Z follows the tracks. Blender exports (x, y, z) as (x, z, −y).

| Element | Dimensions and placement |
| --- | --- |
| PolarStation | Centre on Track 1 at rail level. Two straight, level track centres at X = 0 and −4.20, standard gauge 1.435. The [track tool](../../src/world/trackSection.ts) supplies both tracks separately. Exclude curves, switches and widened island layouts. |
| Clearance | Keep X ±1.62 about each centre free from Y 0.05 through 5.80 for the entire length. Both platform noses stand 1.70 from the nearest centre, leaving 80 mm beyond that envelope. |
| Boarding | Two 216 × 5.52 platforms at Y 0.96, Z −108 to +108. Outer screens centre 7.03 from the nearest track. Four 5.52 × 2.44 heated waiting rooms centre at Z ±27. |
| Canopy and hall | Roof 32 across, 80 long at the crown and 48 at the eaves. Crown Y 9.13 including standing seams. Ribs every 6. Each 36 m hall has a lift and five stair flights of 12 rises, from Y −9.88 to +0.96. Nominal ground Y −10, piles to −11. |
| PolarSpan | One 24 × 11 box girder, top Y −0.55 and keel −2.13. Twin 1.54 diameter columns at 4.96 centres below the cap. Slatted parapets reach Y 1.35. Place centres at Z ±120, then repeat every 24. |
| PolarForecourt | Optional 32 × 17.36 parking and drop-off module, excluding snowbanks. Its drive opens to +X. When rotating or moving the lot, align the lowered crossing at (9.90, −9.94, 20.76) with the station apron. |

## From the snow to the platform

Two 3.60 m accessible bays share a 2.32 m striped aisle. A level zebra crossing leads to the call button and a 1:40 ramp between handrails. A separate 2 m side path reaches the lift. Raised guidance strips connect the lift, stair landing, heated rooms, wheelchair bay and platform warning strip. The seven other stalls, five plug-in posts, low lights, sled racks and ploughed perimeter move with the lot. The pier and entrance drifts stay with their structures.

The ground entrance has two sets of doors 2.60 m apart, a warm air curtain and snow-melt grates. A louvred heat-exchanger cabinet and insulated supply and return risers suggest district heat at each core. Finned radiators line the glazing. Enclosed platform rooms have sliding doors, a three-wave heat sign and warm-air slots below timber seats. Hooded infrared strips cover the seats and the outside waiting zone. These are static design details. Heat supply, loads, drainage and step-free compliance need site engineering.

Double-sided departure signs, entrance headers and glazed timetable cases use sample Nuuk services. Times and destinations are fixed geometry. The wood-faced bins separate two waste streams.

## One finish per town

Clone only the **CoastalEnamel** material per instance and set its sRGB base colour. Share the geometry and the other finishes. The default is Nuuk.

| Nuuk · fjord red | Sisimiut · ochre | Qaqortoq · cobalt | Paamiut · moss | Tasiilaq · fjord blue |
| --- | --- | --- | --- | --- |
| `#B9382D` | `#E89D1C` | `#245EAA` | `#50816B` | `#287F99` |

Run `blender -b -t 2 --python-exit-code 1 -P tools/asset-studio/blender/greenland_station.py` with project dependencies installed. This updates the [world kit](../../public/models/world/greenland_station_kit.glb) and asset hashes. The lazy manifest key `greenland-station-kit` reserves the kit for explicit use. No station or route loads it yet. The snowfield, mountains, rails and studio lights appear only in the offline previews.

The [shared finish bake](../../tools/asset-studio/polar-materials.mjs) embeds WebP maps in the 1,084,816-byte GLB. It uses a 4 m repeat for cast concrete, 6 m for platform paving, 3 m for snow, 2 m for the painted shell and 1 m for larch. The pile UVs wrap once around each barrel. The red enamel remains tintable, and the lettering uses the existing LED finish for departure times.

## Proposed access roads

[Open the nine mapped approaches](greenland-station-access.geojson) for stops 22–30 of the [#611 corridor plan](https://gist.githubusercontent.com/orriduck/4d3b308f5a6106e486ae1fd0f9214111/raw/30d550e4f036a70df645a6745f1bf3c20d866541/north-atlantic-corridor.geojson). Each `station_access_road` runs from an illustrative forecourt to the target below. Coordinates are WGS84 longitude, latitude. The original point stays in `corridorAnchor`. No rail alignment or live route changes.

The seven town links and one local track terminate at mapped road vertices from [© OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright) via [Geofabrik Greenland](https://download.geofabrik.de/north-america/greenland.html), snapshot 2026-12-31 21:24 UTC. Four town starts shift by up to 15 m to clear mapped buildings. At Prins Christian Sund the connection is a track. At Skjoldungen the proposal point falls offshore and the extract shows no nearby street grid. The amber line uses a provisional landward site and a possible fjord landing. Both require survey. All nine approaches are proposals pending access, grade and right-of-way checks.

| Stop | Forecourt | Connection | Target |
| --- | --- | --- | --- |
| 22 · Sisimiut | -53.6736, 66.9394 | -53.6729015, 66.9393473 | [Aqqusinersuaq](https://www.openstreetmap.org/way/180999187) |
| 23 · Kangerlussuaq | -50.6892, 67.0086 | -50.6892203, 67.008738 | [Marius Olsen-ip Aqq.](https://www.openstreetmap.org/way/355250455) |
| 24 · Maniitsoq | -52.8996974, 65.416736 | -52.8981519, 65.4165572 | [Narsannguaq](https://www.openstreetmap.org/way/512613728) |
| 25 · Nuuk | -51.7388587, 64.175 | -51.7386803, 64.1751111 | [Imaneq](https://www.openstreetmap.org/way/85628068) |
| 26 · Paamiut | -49.6677042, 61.994391 | -49.667727, 61.9940838 | [Orthorssuup Aqq.](https://www.openstreetmap.org/way/182081935) |
| 27 · Qaqortoq | -46.0351897, 60.7189 | -46.0351205, 60.7184608 | [Torvevej](https://www.openstreetmap.org/way/510809304) |
| 28 · Prins Christian Sund | -43.1667, 60.0567 | -43.1662468, 60.0561667 | [Local service track](https://www.openstreetmap.org/way/1302562015) |
| 29 · Skjoldungen | -41.4711, 63.2359 | -41.4725, 63.23545 | Possible fjord landing only |
| 30 · Tasiilaq | -37.6336, 65.6135 | -37.6333927, 65.6134687 | [Ujuaap Aqq.](https://www.openstreetmap.org/way/879479954) |
