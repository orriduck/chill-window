# South Bend to Toledo

South Bend lies 241,145 m west of [Toledo](toledo-cleveland.md) along the Amtrak Lake Shore Limited / Norfolk Southern Chicago Line (`EPSG:32616`).
In the global loop, station 151 (`south-bend`) precedes station 152 (`toledo`), so the surveyed line runs eastbound (`from: "south-bend", to: "toledo"`).
Leaving South Bend eastbound spans the 149 m multi-span steel deck-truss St. Joseph River Bridge (`pastM 3932`), crosses the Elkhart River near Mishawaka/Elkhart on a 93 m steel deck-truss bridge (`pastM 13042`), climbs across northern Indiana moraine (summit `302 m` at km 100), crosses into northwestern Ohio past Bryan and over the Tiffin River on a 61 m riveted steel deck-truss bridge near Stryker (`pastM 165404`), passes under the Ohio Turnpike and Toledo suburban corridors (South Byrne Rd, South Reynolds Rd, South Fearing Blvd), and arrives at Toledo Martin Luther King Jr. Plaza (`187.7 m` world rail Y).

## A. Inputs and distance

- [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Geofabrik Indiana (`us_indiana.osm.pbf`) and Ohio (`us_ohio.osm.pbf`) extracts, merged and clipped to WGS84 bounds −86.42, 41.32, −83.42, 41.82 via `osmium`.
- Traced with [the line settings](../../../tools/station-refs/lines/south-bend-toledo.json) and `openline.py` in UTM 16N (`EPSG:32616`): **241,145 m** (`241.1 km`), 42 mapped bridges, 0 tunnels.
- `profile.ts`, `scape.ts`, `crossings.ts`, `rivers.ts`, `towns.ts`, `roads.ts`, and `landmarks.ts` are all lazy-loaded (zero static line imports in `src/generated/lines/index.ts`).

## B. Ground and railway

- South Bend station frame: `41.678255, −86.287422`, travel bearing `114.3°`, odd station index `151` (`platformSideInGame = +1`, platform on `+X`).
- `startLiftM: 216.6689` aligns seamlessly with Toledo's `176.9089` handoff (`check:heights -- --fetch`: `ok`, 122 places, rail rises `123.1 m` vs ground `120.5 m`, median error `0.7 m`, worst `5.2 m`).
- `public/stations/south-bend.terrain.json`: `n = 121`, `cellM = 150`, `minM = −19`, `maxM = +63`, `voidsFixed = 0`.
- `public/stations/south-bend.json`: `799 KB` (`a = 244`, `b = 8,670`, `c = 190`, `d = 20`, `roads = 1,534`).

## C. Roads, crossings, buildings, and water

- `crossings.ts`: **223 crossings**, 0 mouths (`15.3 KB raw / 9.7 KB gz`, AWS Terrain Tiles `terrarium` provider).
- `roads.ts`: **8,864 rows**, **1,229 km** (`167 KB raw / 109 KB gz`), `0` bridges left to kits, `316` level crossings.
- `towns.ts`: **35,330 houses**, **4,852 wings** (`422 KB raw / 221 KB gz`).
- `rivers.ts`: **23 KB raw** (St. Joseph River, Elkhart River, Pigeon River, Cedar Creek, Tiffin River, Bean Creek, Swan Creek).
- `scape.ts`: **2,380 cross-sections** (`242 KB raw / 69.3 KB gz`).

## D. Station building, photo-backed signage, and dedicated Leg landmarks

- **South Bend Station** (`public/stations/south-bend.hero.glb`, `tools/asset-studio/blender/stations/south_bend.py`, `docs/landscape/stations/arch/south-bend.arch.json`):
  - **38.2 KB meshopt / 8.5 KB gz**, `2,176 tris`, `12 draw calls`, `23 sockets`, `0 embedded images`.
  - Passes `npm run check:station-heroes` (0 intruding triangles, flush furniture, plinth plunges `<= −1.0 m`).
  - Photo-verified against Wikimedia Commons (`File:South_Bend_(13551299765).jpg`, `File:South_Bend_Station_(23822027504)_(1).jpg`, `File:South_Bend_Amtrak_station.jpg`): 1970 CSS&SB cobalt-blue concrete-block depot (`#1c4f94`), warm buff/tan belt-course stripe (`#ccb284`), wide overhanging flat porch canopy, roll-up baggage door, teal benches, freestanding twin-post aluminum Amtrak `South Bend, IN` platform signs, canopy fascia signs, and steel-blue open-front trackside shelters.
- **Dedicated Leg landmarks** (`src/generated/lines/south-bend-toledo/landmarks/*.glb`, `tools/asset-studio/blender/landmarks/south_bend_toledo_landmarks.py`):
  1. `st-joseph-river-bridge-south-bend.glb` — **26.6 KB raw / 3.5 KB gz**, `2,316 tris`, `3 draws` (`pastM 3932`, 149 m).
  2. `elkhart-river-bridge-elkhart.glb` — **21.6 KB raw / 2.7 KB gz**, `1,708 tris`, `3 draws` (`pastM 13042`, 93 m).
  3. `tiffin-river-bridge-stryker.glb` — **16.3 KB raw / 2.7 KB gz**, `1,140 tris`, `3 draws` (`pastM 165404`, 61 m).

## E. Verification

- `npm run check:station-heroes`: PASS.
- `npm run check:heights -- --fetch`: `south-bend – toledo` `ok` (122 places, median error `0.7 m`, worst `5.2 m`).
- `npm run typecheck`: PASS.
- `npx vitest run` (`aboutPage`, `seamlessRide`, `shuttle`, `legHeights`, `measuredLines`, `pennNewHaven`, `lineRoads` `south-bend-toledo`): PASS.
