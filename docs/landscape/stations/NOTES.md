# Station notes

Facts about single stations that no tool can find again: why a pin exists, which source is right, and which fault to expect. The cards `<id>.md` are generated, and each `cards` run writes them new, so hand notes live here. The method is in the [`area-design`](../../../.agents/skills/area-design/SKILL.md) skill.

The stop track, axis and line of a station are in `osm/<id>.json` (`resolved.snap`) and `osm/<id>.line.json`. The pins are in `tools/station-refs/lib/derive.mjs` (`STOP_ALONG_M`, `TERMINUS_IDS`, `ALLOW_TUNNEL_SNAP`), `tools/station-refs/lib/track.mjs` (`LINE_VIA`, `maxTurnDeg`) and `tools/station-refs/overrides.json`. Kilometres are along the line from the stop: minus is the arrival side.

## Line and stop

| Station | Pin and reason | Expect |
| --- | --- | --- |
| Zürich HB | Terminus. `LINE_VIA` out holds the surface line through Wiedikon and Enge | Card: [`areas/zurich-hb.md`](../areas/zurich-hb.md) |
| Sargans | `LINE_VIA` out: the Buchs line. Runs through: 890 in, 881 loop, 880 out (radius 385 m or more). The Buchs branch (`way/103562685`) joins the **east** throat at +306 m, so a reversal cannot reach it. Real Zürich to Buchs trains do reverse here | Needs the extracts of Switzerland and Austria. The nearest track is the Buchs branch, which bends 44° behind the platform: the snap must take a through track |
| Innsbruck Hbf | `LINE_VIA` in: Arlbergbahn from the west. Without it the tracer goes south on the Brenner line. `STOP_ALONG_M` 60: the platform track is curved, and other values move the stop to another track | Card: [`areas/innsbruck-hbf.md`](../areas/innsbruck-hbf.md). The Nordkette rises to 17.4° |
| Salzburg Hbf | `STOP_ALONG_M` 220: 155 m gave 24 m error, 200 m gave 15 m, 220 m gave 11 m | Trains come in from Freilassing: needs Austria and Oberbayern |
| Linz Hbf | None. Sidings within 12 m once pulled the axis 3.2° off; the axis follows the stop track | The Terminal Tower stands beside the hall: keep it outside the exclude boxes |
| Wien Hbf | `STOP_ALONG_M` 210: the map point is near the west curve (42 m error at 0, 16 m at 210) | |
| Győr | `LINE_VIA` in: line 1 through Abda. Without it the tracer takes the line to Sopron | Needs Hungary and Slovakia |
| Budapest-Keleti | Terminus at the **west** end: the axis turns to the buffers. `STOP_ALONG_M` 27. Pins: in line 1 by Kelenföld, out line 120a by Rákos | The way in loops round from the west. Shares its throat with the way out to about 4 km |
| Szeged | Terminus since the Tisza bridge was lost. `STOP_ALONG_M` 50. Pins: in line 140, out line 136 | Both lines share the throat to 3.7 km. Needs Hungary, Serbia and Romania |
| Belgrade Centar | None. The tracks lie under the station deck and carry `tunnel=building_passage`: keep that tag in the rail graph | Curved platforms: 46 m off the straight stop at -384 m |
| Niš | `LINE_VIA` in: Belgrade line. Without it the tracer goes south to Preševo with an error of only 2.1 m. `maxTurnDeg` 15 for one 13.4° corner in `way/170772570` | |
| Sofia Central | None. The line out has parts under `railway=construction` (3 to 5.4 km): the graph must read them | The bus station beside it is not the station building |
| Plovdiv | None. The snap must prefer the main track over the siding 6.6 m away | |
| Edirne | None | Needs Turkey, Greece and Bulgaria |
| İstanbul Marmaray | `ALLOW_TUNNEL_SNAP`: the real line is the deep tunnel under Sirkeci, whose surface line is a dead end. `STOP_ALONG_M` 20, `maxTurnDeg` 16 | The hill of Üsküdar stands 53 to 77 m over the line at 3.8 to 4.8 km. Sea is mapped as coastline |
| İzmit | None | Narrow strip between the gulf and a motorway: few streets, 17 m error at -432 m |
| Eskişehir, Ankara YHT, Tbilisi Central | None | Tbilisi: a canyon, ground from -73 to +874 m |
| Yozgat | `overrides.json`: the table point is 5.5 km from the station | Rural: few streets and sidings. Aircraft photos made the palette blue |
| Sivas | `LINE_VIA` in: the high-speed line. `maxTurnDeg` 15 | The yard turns about 1°: +9.6 to +13.0 m along the platform |
| Erzincan, Erzurum, Kars | `maxTurnDeg` 17, 17, 15: coarse corners in the map | Erzurum lies at 1,859 m, with peaks 1,285 m higher |
| Akhalkalaki | `overrides.json`: the table point found the bus station 9.9 km north. `maxTurnDeg` 15 | The gauge changes here, 1435 to 1520 mm. 1,705 m high |
| Ganja | `maxTurnDeg` 14: one 12.3° corner at +5.4 km | The extract is under `asia/azerbaijan`, not `europe` |
| Baku Central | Terminus. `STOP_ALONG_M` -86. Pins: in from Biləcəri, out to Abşeron | A hole of -191.8 m in the height tiles at (0, 1800) is filtered |
| Aktau Port | `overrides.json`: Mangistau passenger station, 13 km from the table point. Aktau Port itself is a cargo quay with no platforms | The sea is 6.6 km away or more. Orbit photos made the palette blue |
| Beyneu | Reverses at a through station (`through-reverse`): both lines use the south-east throat. Two pins | The only station with this mode |
| Shalkar | None. Runs through; the line from Beyneu joins the **east** throat at +2.4 km with no curve to the west | No photos: region colours |
| York | None | The hall spans the main line and the regional yard. Keep the Royal York Hotel (`kit.a[44]`) |
| Basel SBB | None. The snap moved the stop 42.5 m; a filter for main lines only moved it 155 m, because platform tracks carry `service=siding` | Needs Switzerland, Alsace and Freiburg. Platforms bend with the line |
| Boston South | Own terminal and own line. Sources and survey: [`studies/boston-terminal.md`](studies/boston-terminal.md) | Build: below |

Zürich HB, Budapest, Szeged, Baku and Beyneu turn the train. The number of turns before a stop sets which way the train faces, so a new reversal changes the seat side at all later stops.

## Station building and yard

| Station | Fact |
| --- | --- |
| Even stations | The platform is on the other side, and track 2 swings from -8.76 to -4.20 m after +55 m. End the island platform at +48 to +50 m |
| Ganja, Kurdamir, Tbilisi, Baku | The train stops turned: the window seat stands near -265 to -283 m. Put roof, signs and people there |
| Erzincan | A siding at +5.2 m: the platform needs 4.70 m for its clock |
| Kars | A turnout at +80 m: end the platform at +68 m |
| Niš, Plovdiv | Open tracks at +6.6 and +6.3 m: do not cover them with a platform |
| Sivas | Keep `kit.a[3]`: the platform box ends at +48.0 m |
| Ganja | Keep `kit.a[2]`: the box starts at -41.1 m |
| İzmit | The hall box ends at +62.5 m, or it takes the gulf and the next houses |
| Baku Central | The builder skips each `train_station` outline once a hero exists. The hero must contain the Sabunchu hall (`way/299627012`) |
| Wien Hbf | The roof tapers: hang signs from the height of the roof at that place |
| Ankara YHT | Bridge piers at ±25.5 m keep the window free. The street side falls: plinth to -3.6 m |
| Szeged | Uses the general terminal style with Hungarian signs |

## Known faults, still open

- Flat beige ground beside the tracks of thin yards: Plovdiv, Edirne, Ankara, Sivas, Erzurum, Beyneu.
- Trees too dense for dry steppe at Shalkar, +2.4 km.
- Salzburg: a turnout at +0.5 km has a sharp kink, and a house at -9.8 km stands 9 m from the track (both inferred).
- These come from the first build of each station in December 2026. Take a new picture before you work on one.

## Build of Boston South

The kit can be written without a new terrain run, from the card in the repository:

```sh
node --input-type=module -e "import {writeKit} from './tools/station-refs/lib/kit.mjs'; writeKit('boston-south', 'docs/landscape/stations/osm', 'public/stations')"
node tools/asset-studio/build-station-hero.mjs --only boston-south
node tools/station-refs/boston-entry/bake.mjs
npm run assets:hashes && npm run packs:bake && npm run check:station-heroes
node_modules/.bin/vitest run src/__tests__/bostonTerminal.test.ts src/__tests__/stationDistricts.test.ts --maxWorkers=1 -t 'Boston|boston-south'
```

`src/world/boston/boston-district.glb` is baked from the shared kit code. A shared fix can change it: then keep the old way for Boston, or ask first.

Boston keeps the old level ground beside its beds (`LEVEL_APRON_KIT_IDS`): its surveyed streets and tunnel rims were fitted to it.
