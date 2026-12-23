# Area card: <station name>

Copy this file to `<station-id>.md`. The method is in the [`area-design`](../../../.agents/skills/area-design/SKILL.md) skill. The card holds only what changes from area to area. Mark each input **have**, **missing** or **not needed**. Never fill a gap with a guess.

## 1. Place

| Field | Value |
| --- | --- |
| Station ID, country, tier | |
| Stop on the route (`getStationStopS`) and range of the area | |
| Travel bearing, open side of the train | |
| Line in, line out (railway names and end points at 10 km as lat/lon) | |
| Stops before and after, distance | |
| Reference card, station notes | `docs/landscape/stations/<id>.md`, row in [`NOTES.md`](../stations/NOTES.md) |

## 2. Inputs

| Input | State | File or source | Height datum, licence, trap |
| --- | --- | --- | --- |
| Traced line | | `docs/landscape/stations/osm/<id>.line.json` | |
| Rail height, surveyed or estimated | | | |
| Ground, whole disk | | `public/stations/<id>.terrain.json` | |
| Ground beside the line, 2 m or finer | | | |
| Tracks of the yard and beside the line | | kit field `railM` | |
| Buildings, roads, water | | `public/stations/<id>.json` | |
| Mountains beyond 9 km | | `farskyline.py` | |
| Land beside the open line | | `legscape.py` | |
| Houses beside the open line | | `legtowns.py` | |
| Streets beside the open line | | `legroads.py` | |
| Station building | | `public/stations/<id>.hero.glb` | |

## 3. Videos and pictures

| Link | Shows | Valid from, to (metres from the stop) |
| --- | --- | --- |

## 4. Views

Five or more fixed cameras, each with a real picture. Give the JSON for `--shots` ([`CHECKS.md`](CHECKS.md)).

## 5. Strip list

| From, to (m) | Left | Right | Crosses, level | Source |
| --- | --- | --- | --- | --- |

## 6. Known traps

## 7. Budget left

Pack size (limit 1,536 KB gzip), draw calls from the moving seat, frame rate with the machine named.

## 8. Work packages

| Package | State | Next step |
| --- | --- | --- |
| A Data | | |
| B Ground and tracks | | |
| C Roads and edges | | |
| D Station building | | |
| E Line to the next stop | | |

## 9. Record

PRs, rounds, top gap left, measured values, estimated values. No diary: a fault that can come back becomes a check.
