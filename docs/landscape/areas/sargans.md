# Area card: Sargans

State on 2026-12-23, v2.4.278. The arrival from Zürich is done, the station is light, the departure is general. The method is in the [`area-design`](../../../.agents/skills/area-design/SKILL.md) skill. **Next work:** [brief](brief-alpine-stations.md), part 3.

## 1. Place

| Field | Value |
| --- | --- |
| Station | `sargans`, Switzerland, regional, through station with a reversal in the timetable of the real trains |
| Stop and range | Route 90,072 m (`GLOBAL_STATIONS`). Kit to 10 km on both sides |
| Travel bearing | 114.9°. In game the platform is on the right |
| Line in | From Zürich along the Walensee: [Zürich card](zurich-hb.md) |
| Line out | The Buchs line. `LINE_VIA` pins it ([`NOTES.md`](../stations/NOTES.md)) |
| Stops before and after | Zürich HB, 90 km before. Innsbruck Hbf, 190 km after |
| Reference card | [`stations/sargans.md`](../stations/sargans.md) |

## 2. Inputs

| Input | State | File or source | Height datum, licence, trap |
| --- | --- | --- | --- |
| Traced line | have | [`osm/sargans.line.json`](../stations/osm/sargans.line.json) | ODbL. The nearest track is the Buchs branch: the stop must take a through track |
| Rail height, arrival | have, surveyed | `arrive` in [`zurich-sargans.json`](../../../tools/station-refs/lines/zurich-sargans.json) | swissTLM3D, LN02. The stop lies at survey distance 90,050 m |
| Rail height, departure | **missing** | | It goes back to the general line in 24 km. Source to try: the same swissTLM3D survey to the border at Buchs |
| Ground, whole disk | have, coarse | `public/stations/sargans.terrain.json`, 150 m | AWS tiles, zoom 12. Metres off near water |
| Ground beside the line | have, -9.6 to -2.05 km | `trackside` in the same file | swissALTI3D, 2 m, LN02. The yard and the departure are missing |
| Tracks | have, 84 rows, old form | `rails` in the kit, no `railM` | The new form comes from the `rails` tool ([`TOOLS.md`](TOOLS.md)) |
| Buildings, roads, water | have | `public/stations/sargans.json` | ODbL. 1.3 % of the heights are tagged |
| Mountains beyond 9 km | have | `skyline.terrain`, older form | No low direction |
| Land, houses beside the open line | have on both sides | `src/generated/lines/{zurich-sargans,sargans-innsbruck}/` | ODbL |
| Streets beside the open line | have on both sides | `roads.ts` of both lines | ODbL |
| Station building | have, parametric | `sargans.hero.glb`, [`arch` file](../stations/arch/sargans.arch.json) | Compact concrete and glass wedge between the two lines |

## 3. Videos and pictures

| Link | Shows | Valid |
| --- | --- | --- |
| [St. Margrethen, Buchs, Sargans](https://www.youtube.com/watch?v=q6XCQ6fATWM) | Cab view, the other direction of our departure | **Not checked** |
| [Rear cab, St. Gallen to Sargans](https://www.youtube.com/watch?v=zl-sLUebje8) | Looks back: this is our direction of travel after Sargans | **Not checked** |
| 33 photos | [`refs/sargans.json`](../stations/refs/sargans.json) | Many show the castle or trains, few the station |

## 4. Views

Seen on 2026-12-23, 13:00, 1 July, built site, 60 m before and 800 m after the stop:

- Platform, signs, canopies, street and parked cars are good. The houses on both sides stand close and are plausible.
- At 800 m the bed is a patchwork: gravel, bare soil and grass meet in straight edges.
- From above, the grass and the bare ground of the wide plain meet in steps of 150 m.
- At 90 km the ground between the houses has no grass blades.

## 5. Strip list

**Missing.** Make it from -2 km to 10 km in round 1.

## 6. Known traps

- The clearance check knows three old hits, all from streets: -1,296 to -1,272 m, -1,258 to -1,250 m and 1,020 to 1,028 m (`tools/station-packs/clearanceKnown.json`). Remove the rows when they are fixed.
- The bridge at 89.9 km stays flat: two grounds cut through one another inside 2 km.
- A through station has one block of fine ground. It can hold both sides, with a gap for the yard.

## 7. Budget left

Pack: 577 of 1,536 KB gzip. Draw calls from the seat, 74 to 93 km: 161 to 184.

## 8. Work packages

| Package | State | Next step |
| --- | --- | --- |
| A Data | arrival done | Rail height and fine ground of the departure |
| B Ground and tracks | old form | `rails` in the new form, one bed in the throat |
| C Roads and edges | arrival done | The three clearance hits |
| D Station building | good enough | Light pass only |
| E Line to the next stop | land, houses and streets done | |

## 9. Record

PRs #497, #503, #504, #523. **Top gap left:** the patchwork ground in the throat.
