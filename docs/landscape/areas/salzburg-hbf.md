# Area card: Salzburg Hbf

State on 2026-12-23. The whole leg from Innsbruck has real rail height, land and houses ([card](innsbruck-salzburg.md)). The method is in the [`area-design`](../../../.agents/skills/area-design/SKILL.md) skill. **Next work:** [brief](brief-alpine-stations.md), part 2.

## 1. Place

| Field | Value |
| --- | --- |
| Station | `salzburg-hbf`, Austria, regional, through station, 9 real tracks |
| Stop and range | Route 473,191 m (`GLOBAL_STATIONS`). Kit to 10 km on both sides |
| Line in | From Freilassing, over the Saalach. It needs the map extracts of Austria **and** Oberbayern |
| Line out | Westbahn to Linz |
| Stops before and after | Innsbruck Hbf, 193 km before. Linz Hbf after |
| Reference card | [`stations/salzburg-hbf.md`](../stations/salzburg-hbf.md) |

## 2. Inputs

| Input | State | File or source | Height datum, licence, trap |
| --- | --- | --- | --- |
| Traced line | have, with **drift** | [`osm/salzburg-hbf.line.json`](../stations/osm/salzburg-hbf.line.json) | The drawn line is 1.0 to 3.0 m off the mapped track at the median. Budapest, Baku, Belgrade, York and Niš have the same. The `track` tool settles it, as at Zürich (#520) |
| Rail height | have on the way in, **estimated** | `src/generated/lines/innsbruck-salzburg/profile.ts` | AWS Terrain Tiles. A fine ground model of Land Salzburg and of Bavaria would replace it. The way out to Linz has none |
| Ground, whole disk | have, coarse | `public/stations/salzburg-hbf.terrain.json`, 150 m | AWS tiles, zoom 12 |
| Ground beside the line | **missing** | | Comes with the rail height |
| Tracks | have, 449 rows, old form | `rails` in the kit, no `railM` | Run `rails` |
| Buildings, roads, water | have | `public/stations/salzburg-hbf.json` | ODbL. 45 % of the heights are tagged |
| Mountains beyond 9 km | **missing** | `farskyline.py` | 72 of 180 directions are open. Some are really flat (north) |
| Land, houses beside the line in | have, the whole leg to 4 km before the stop | `src/generated/lines/innsbruck-salzburg/` | Heights under it are estimated |
| Line out, streets | **missing** | `legscape.py`, `legtowns.py`, `legroads.py` | |
| Station building | have, parametric | `salzburg-hbf.hero.glb`, [`arch` file](../stations/arch/salzburg-hbf.arch.json) | Historic front pavilions, and a modern roof over the platforms (2009 to 2014) |

## 3. Videos and pictures

| Link | Shows | Valid |
| --- | --- | --- |
| [Innsbruck to Salzburg](https://www.youtube.com/watch?v=eT4PZ663qbU) | Line in, the last part | Looked at only from 2:00 to 6:20, at Innsbruck |
| [Linz to Salzburg](https://www.youtube.com/watch?v=p-iKBMlIKmQ) | Cab view against our direction of travel | **Not checked** |
| 36 photos, for example [platforms and older canopy](https://commons.wikimedia.org/wiki/File:Salzburg_HBF_platforms_and_older_canopy.jpg) | [`refs/salzburg-hbf.json`](../stations/refs/salzburg-hbf.json) | Station and city |

## 4. Views

Seen on 2026-12-23, 13:00, 1 July, built site, 60 m before and 800 m after the stop:

- The station building toward the tracks is a long white block with a flat roof. The large curved roof over the platforms is missing: each platform has a narrow dark canopy.
- At 800 m squares of paving, soil and grass meet in straight edges. This is the largest fault: it fills the lower half of both windows.
- The mountains to the south are visible and plausible.

## 5. Strip list

**Missing.** Make it in Round 0.

## 6. Known traps

- `STOP_ALONG_M` is 220. Other values move the stop off the track ([`NOTES.md`](../stations/NOTES.md)).
- Water crosses the line in the clearance check: -5,888 to -5,810 m (the Saalach), 8,942 to 8,952 m and 9,142 to 9,160 m. The water sheet lies at ground height. Other stations have the same fault: one shared fix lowers or cuts the water under each track. The river needs its own bed (`rivers`, as at Innsbruck).
- A turnout at 0.5 km has a sharp kink, and a house at -9.8 km stands 9 m from the track (both inferred).

## 7. Budget left

Pack: 879 of 1,536 KB gzip. Draw calls and frame rate: not measured.

## 8. Work packages

| Package | State | Next step |
| --- | --- | --- |
| A Data | open | Line drift, rail height, fine ground, mountains |
| B Ground and tracks | open | `rails` in the new form, `gardenCover` |
| C Roads and edges | open | Saalach bridge, walls and fences |
| D Station building | open | Platform roof first, then the front |
| E Line to the next stop | half | Line out to Linz |

## 9. Record

**Top gap left:** the patchwork ground in the throat, then the missing platform roof.
