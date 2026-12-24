# Brief: the stations Innsbruck, Salzburg and Sargans

**State:** on hold, ready to start. Written on 2026-12-23 at v2.4.278. Three parts, in this order, at least one PR each. Method: [`area-design`](../../../.agents/skills/area-design/SKILL.md). Building: [`station-craft`](../../../.agents/skills/station-craft/SKILL.md). Cards: [Innsbruck](innsbruck-hbf.md), [Salzburg](salzburg-hbf.md), [Sargans](sargans.md).

## Goal

The owner wants each stop of the ride Zürich to Salzburg to look like the real place, at the standard of Zürich HB. Innsbruck has its line, land and viaduct, but not its building. Salzburg has almost nothing real. Sargans needs a light pass only.

## Present state

| Place | What you see today | Look here |
| --- | --- | --- |
| Innsbruck | The hall is a flat grey box, 175 m long, with one dark glass wall to the tracks | Stop, left window, and from above at -60 m |
| Salzburg | Patchwork of paving, soil and grass; the large roof over the platforms is missing | 800 m after the stop, both windows |
| Sargans | Good platform; patchwork bed in the throat | 800 m after the stop, left window |

## Part 1: Innsbruck, package D

Sources: [square front](https://commons.wikimedia.org/wiki/File:Innsbruck_Hbf_Vorplatz_2.jpg), [hall inside](https://commons.wikimedia.org/wiki/File:Bahnhofshalle_Innsbruck_Hbf_(2026-07-08).jpg), [track plan](https://commons.wikimedia.org/wiki/File:Gleisplan_Innsbruck_Hbf.png), 35 links in [`refs`](../stations/refs/innsbruck-hbf.json). Surface model of Land Tirol for the roof height (the card names it).

1. Read the roof height from the surface model. The map gives one level; do not use it.
2. Put the footprint and the aerial photo in the station frame. The front faces Südtiroler Platz, to the left.
3. Correct [`innsbruck-hbf.arch.json`](../stations/arch/innsbruck-hbf.arch.json): hall, lower wings, glass front, platform side. Then change the driver `tools/asset-studio/blender/stations/innsbruck_hbf.py`.
4. Rider first: the wall and roof edge that the seat sees, then the platforms and canopies, then the square.
5. Compare three photos with the same camera in the game. Correct. Three rounds at most.

## Part 2: Salzburg

1. **PR a, data and ground.** Settle the line (`track`), take the yard from the map (`rails`), then ground, mountains and `gardenCover`. This removes the patchwork, the largest fault.
2. **Rail height.** Look for a fine ground model of Land Salzburg and of Bavaria. Write licence, grid and height datum in the card before you load data. Then use `stoprail.py` as at Innsbruck. No source: write to the owner, and keep the general height.
3. **PR b, water and edges.** The Saalach needs its bed and a bridge at -5,850 m. The two hits after 8.9 km are the same fault. Make the shared fix for water under a track; [`clearanceKnown.json`](../../../tools/station-packs/clearanceKnown.json) lists the other stations.
4. **PR c, building.** First the roof over the platforms, then the historic front. Sources: [platforms and older canopy](https://commons.wikimedia.org/wiki/File:Salzburg_HBF_platforms_and_older_canopy.jpg), [train at the platform](https://commons.wikimedia.org/wiki/File:Salzburg_HBF_-_Train_at_platform.jpg), [`refs`](../stations/refs/salzburg-hbf.json).

## Part 3: Sargans, light pass

One PR: tracks in the new form, one bed in the throat, the three old clearance hits (streets at -1,296 to -1,250 m and at 1,020 m). Compare the building with the [photos of the Max Vogt station](https://commons.wikimedia.org/wiki/File:SA092_Sargans_MaxVogt_20240721_142639.jpg). Change it only where the seat sees a fault.

## Limits

| | Innsbruck | Salzburg | Sargans |
| --- | --- | --- | --- |
| Pack left, KB gzip | 100 | 657 | 959 |

Hero model: at most 400 KB raw and 160 KB gzip. Innsbruck has less than that left, so the new model may add 100 KB at most over the old one. Asset caps: `docs/ASSET_LOADING.md`. Do not move a stop. Steady 45 fps.

## Necessary tests

| Test | Part |
| --- | --- |
| Photo beside picture, three cameras | 1, 2c, 3 |
| Ride sweep, -2 to 2 km, before and after | All |
| Ride sweep, -10 to 10 km | 2a and 2b, once at the end |
| `npm run check:station-heroes` | 1, 2c |
| Path and track tests ([`CHECKS.md`](CHECKS.md), check 7) | 2a, 3 |
| Horizon count and one look around | 2a |
| Two other stations | 2b, because the water rule is shared |
| Frame rate, moving train | Once for each part |
| Night, at the platform | 1 and 2c: the glass and lamps change |

Not necessary: three dates, all stations. The scorer: once, at the end of each part.

## Done means

A person who knows the place names it from the seat without a caption. The clearance list has no row for the three stations. Each card is up to date.

## Known traps

- A front once faced the wrong street at Zürich. Step 2 of part 1 prevents it.
- A new `kit` run can drop hand-set values. Run the tests and look at the horizon after it.
- `boston-district.glb` is baked from the same kit code. If its hash changes, stop and ask.
- The surface model shows trains and trees too. Take the roof height at several points.

## Open questions for the owner

1. Salzburg: is a coarse estimate of the rail height good enough, if no free ground model exists?
2. Innsbruck: may the hall take an interior behind the glass, or does dark glass stay?
