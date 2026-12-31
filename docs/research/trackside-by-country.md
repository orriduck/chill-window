# Trackside objects by country

Reference table for lineside signals, signs, sleepers, turnouts and level crossings on the Chill Window network.
Sources are the national rulebook summaries on Wikipedia, the OpenRailwayMap tagging pages (which mirror the
rulebooks per country), and Wikimedia Commons photo categories. Look at photos; do not copy them into the repo.

Network coverage (station count by signal family, `src/world/trackside/signalStyles.ts`): `us` 70 (USA, Canada),
`cn` 44, `osjd` 31 (Russia, Kazakhstan, Georgia, Azerbaijan), `de` 26 (Austria, Hungary, Balkans, Türkiye,
Iceland and other generic European lines), `uk` 7, `fr` 5, `jp` 4, `ch` 3.

## Signals

| Country | Signal system | Head and mast as built | Distant signal | Running side | Sources |
| --- | --- | --- | --- | --- | --- |
| Switzerland | System L (and System N on new lines) colour-light | Black screen with white rim on a grey steel mast; lamps in a cluster (green, orange, red); white signal-number plate | Separate distant signal about 1 km before the home signal | Left | [Swiss railway signalling](https://en.wikipedia.org/wiki/Swiss_railway_signalling) |
| Germany | Ks (Kombinationssignal), H/V on older lines | Black screen, white border; mast plate white-red-white on main signals, yellow-black on distants | Ks distant or V signal 1,000 m (braking distance) before main | Right | [German railway signalling](https://en.wikipedia.org/wiki/German_railway_signalling), [ORM tagging Germany](https://wiki.openstreetmap.org/wiki/OpenRailwayMap/Tagging_in_Germany) |
| Austria | ÖBB light signals (Hauptsignal, Vorsignal) | Black screen, white border, similar to DB; rendered with the `de` family | Vorsignal at braking distance | Left on most main lines | [ORM signal tagging](https://wiki.openstreetmap.org/wiki/OpenRailwayMap/Tagging/Signal) |
| France | SNCF signalisation (Carré, Avertissement, Sémaphore) | Tall black target ("cible") with white rim, up to 9 lamp positions; white ID plate ("plaque") on the mast | Avertissement (yellow) before the Carré | Left (Alsace-Moselle right) | [French railway signalling](https://en.wikipedia.org/wiki/French_railway_signalling), [ORM tagging France](https://wiki.openstreetmap.org/wiki/OpenRailwayMap/Tagging_in_France) |
| China | China Railway colour-light (entry, exit, block, pre-signal) | Tapered concrete mast, black head with rounded top, 2–5 lamps; entry signal 2 heads; work platform on tall masts | Pre-signal (预告信号机) on non-automatic lines; on automatic block every block signal repeats the aspect | Left on double track | [ORM tagging China](https://wiki.openstreetmap.org/wiki/OpenRailwayMap/Tagging_in_China) |
| Russia / Kazakhstan (OSJD) | RZD/KTZ colour-light, 3–5 lamps | Round-topped black head with white rim, striped concrete or steel mast | Pre-entry signal on non-automatic lines | Right | [ORM signal tagging](https://wiki.openstreetmap.org/wiki/OpenRailwayMap/Tagging/Signal) |
| Japan | JR colour-light (home, starting, block, distant) | Black round-cornered backplate, 2–6 lamps in a column (Y G R Y), concrete mast, often white-black band | Distant signal (遠方信号機) before the home signal | Left | [Japanese railway signals](https://en.wikipedia.org/wiki/Japanese_railway_signals), [ORM tagging Japan](https://wiki.openstreetmap.org/wiki/OpenRailwayMap/Tagging_in_Japan) |
| USA / Canada | Speed or route signalling; searchlight, colour-light, position-light (PRR), colour-position-light (B&O) | As built: colour-light head with three lamps (green, yellow, red) on a black round-ended backplate, deep cowls, aluminium mast with ladder and platform. These heads replace the older searchlights | Approach (yellow) on the signal before a stop; no separate distant head | Right (mostly, either track signalled) | [North American railroad signals](https://en.wikipedia.org/wiki/North_American_railroad_signals), [Searchlight signal](https://en.wikipedia.org/wiki/Searchlight_signal), [Position light signal](https://en.wikipedia.org/wiki/Position_light_signal), [ORM tagging North America](https://wiki.openstreetmap.org/wiki/OpenRailwayMap/Tagging_in_North_America) |
| UK | Network Rail multiple-aspect (2, 3, 4 aspect) | LED head in a column (Y, G, Y, R top to bottom), black head on black backplate with white rim, signal ID plate; gantries on busy lines | 4-aspect: double yellow, single yellow; no separate distant head | Left | [UK railway signalling](https://en.wikipedia.org/wiki/UK_railway_signalling), [ORM tagging UK](https://wiki.openstreetmap.org/wiki/OpenRailwayMap/Tagging_in_the_United_Kingdom) |

OSM tags to read signals from: `railway=signal` with `railway:signal:main`, `railway:signal:distant`,
`railway:signal:combined`, `railway:signal:direction`, `railway:signal:position` (left, right, bridge, overhead);
values per country are prefixed (`DE-ESO:ks`, `FR:CARRE`, `CH-FDV:...`). The network today has no OSM signal
export, so the signals use the rulebook spacing (below). An OSM import can replace the spacing per station later.

Placement used now (per station, both tracks): home signal 630 m before the stop (past the turnout throat),
starter 330 m after it, distant 1,200 m before the home signal where the rulebook has one, and automatic block
signals every 1,500 m on open line (more than 2.4 km from a stop). Signals stand 3.1 m outside the outer rail,
on the side away from the other track, and sit midway between the catenary masts. A relay case stands 1.25 m behind each one. From dusk each lamp has a glow, so it shows where the lens is smaller than a pixel.

## Overhead line and pole lines

`hasOverheadLine(s)` (`src/world/electrification.ts`) says where trains take power from a wire: everywhere outside North America, and there only on the Northeast Corridor. Masts stand one beside each track (`catenaryMast.ts`), 60 m apart at most, and the wires sag between the real supports.

Beside lines without a wire in the USA and Canada, and on the `osjd` lines, a wooden pole line runs 11 m from the outer track (`UtilityPoles.ts`): 45 m pitch, two crossarms, five wires and a cable. No pole stands in water, on a road, on a track, near a house or inside a station kit.

## Signs

| Country | Kilometre / mile post | Speed board | Whistle board | Distance to station | Sources |
| --- | --- | --- | --- | --- | --- |
| Switzerland | Hectometre board every 100 m (white on black) | Lf signals: orange-black (temporary), white numbers | Whistle board "P" | Distant signal is the marker | [Swiss railway signalling](https://en.wikipedia.org/wiki/Swiss_railway_signalling) |
| Germany / Austria | Hectometre post (white on black, km over hm) | Lf 6 / Lf 7 (yellow triangle, white rectangle with number) | Pf 1 "Pfeiftafel" (white board, black "P") | Ne 2 distant-signal board, Ne 3 approach boards (1–3 stripes) | [German railway signalling](https://en.wikipedia.org/wiki/German_railway_signalling) |
| France | Kilometre and hectometre posts (white plate, black numbers) | TIV (yellow), TIV-R, TIV-PENDIS | "S" board (sifflet) | "Repère" boards before the Carré | [French railway signalling](https://en.wikipedia.org/wiki/French_railway_signalling) |
| China | Kilometre post (white concrete, black numbers, every km), half and hundred-metre posts | Speed board (white square, black number) | Whistle board "鸣" | Pre-signal and approach boards | [ORM tagging China](https://wiki.openstreetmap.org/wiki/OpenRailwayMap/Tagging_in_China) |
| Japan | Kilometre post (white post, black numbers) | Speed limit board (yellow/black, number) | Whistle board "汽" | Station approach board | [Japanese railway signals](https://en.wikipedia.org/wiki/Japanese_railway_signals) |
| USA / Canada | Milepost (white sign, black number) | Speed sign (two numbers: passenger over freight) | "W" whistle post, Canada "W" or "Ⓦ" | Station name board ahead of a station | [North American railroad signals](https://en.wikipedia.org/wiki/North_American_railroad_signals) |
| UK | Mileposts every quarter mile (with dots) | Permanent speed sign (white numbers on a black-edged board), "differential" two-number | "SW" (sound whistle) board | Countdown markers before stations | [UK railway signalling](https://en.wikipedia.org/wiki/UK_railway_signalling) |

OSM: `railway=milestone` with `railway:position` ([wiki](https://wiki.openstreetmap.org/wiki/Tag:railway%3Dmilestone)),
`railway=speed_board`/`railway:signal:speed_limit`, `railway:signal:whistle`.

## Sleepers

| Country | Main line sleeper | Spacing | Notes | Sources |
| --- | --- | --- | --- | --- |
| Switzerland, Germany, Austria, France | Prestressed concrete monoblock (B70 in Germany), bi-block in France; timber or steel on old secondary lines | 0.60 m | Grey concrete, Vossloh W-clips (DE/CH/AT), Pandrol or Nabla clips (FR) | [Railway sleeper](https://en.wikipedia.org/wiki/Railway_sleeper) |
| China | Concrete (Type III), slab track (CRTS) on high-speed lines | 0.60 m (1,667 per km) | HSR on viaduct: slab track, no ballast | [Railway sleeper](https://en.wikipedia.org/wiki/Railway_sleeper) |
| Russia / Kazakhstan | Concrete (Sh1) on main lines, timber still common | 0.54 m (1,840 per km) | 1,520 mm gauge | [Railway sleeper](https://en.wikipedia.org/wiki/Railway_sleeper) |
| Japan | Concrete on main lines, timber on local lines, slab on Shinkansen | about 0.58–0.62 m | Narrow gauge (1,067 mm) on JR conventional lines | [Railway sleeper](https://en.wikipedia.org/wiki/Railway_sleeper) |
| USA / Canada | Creosoted timber ("ties"), concrete on busy main lines | 19.5 in (0.495 m) timber, 24 in (0.61 m) concrete | Dark brown, tie plates and spikes | [Railway sleeper](https://en.wikipedia.org/wiki/Railway_sleeper) |
| UK | Concrete (F27 / G44), timber on old lines and in switches | about 0.65 m (1,540 per km) | Pandrol e-clips | [Railway sleeper](https://en.wikipedia.org/wiki/Railway_sleeper) |

Every track uses one pitch (`SLEEPER_PITCH_M = 0.6`, `src/world/trackBedPattern.ts`); the material follows the country (`src/world/trackside/sleepers.ts`: timber in North America, concrete elsewhere and on the Northeast Corridor):
3D instanced sleepers to 60 m, dithered out by 90 m onto a box-filtered stripe pattern in the ballast shader, so
the far blend has no pop. The bed pattern reads the same per-position material weight as the 3D sleepers. Per-country pitch is a follow-up.

## Turnouts and crossings

| Item | What it looks like | OSM | Sources |
| --- | --- | --- | --- |
| Turnout (points) | Two switch blades, a frog (crossing nose) with check rails, point machine beside the track, longer timbers/concrete bearers under the switch | `railway=switch` (`railway:switch=default`, `abt`, `single_slip`, `double_slip`) | [Railroad switch](https://en.wikipedia.org/wiki/Railroad_switch), [OSM wiki](https://wiki.openstreetmap.org/wiki/Tag:railway%3Dswitch) |
| Level crossing | EU: half barriers red-white, flashing red lights, St Andrew's cross; US: crossbuck, flashing lights, gates with red-white stripes, bell; UK: full or half barriers with "wig-wag" lights; China/Japan: yellow-black barriers, red flashing lights, Japan "踏切" sign with direction indicator | `railway=level_crossing` with `crossing:barrier`, `crossing:light`, `crossing:bell` | [Level crossing](https://en.wikipedia.org/wiki/Level_crossing), [OSM wiki](https://wiki.openstreetmap.org/wiki/Tag:railway%3Dlevel_crossing) |
| Diamond crossing | Two tracks cross at grade, four frogs | `railway=railway_crossing` | [OSM wiki](https://wiki.openstreetmap.org/wiki/Tag:railway%3Drailway_crossing) |

Photo categories: [Wikimedia Commons, railway signals by country](https://commons.wikimedia.org/wiki/Category:Railway_signals_by_country).
