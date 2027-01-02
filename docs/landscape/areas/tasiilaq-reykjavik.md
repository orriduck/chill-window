# Tasiilaq to Reykjavík (Denmark Strait Crossing)

Item **214 NA-1** — strictly additive, CPU-only Draft PR for the **Denmark Strait Crossing** from **Tasiilaq (Greenland)** to **Reykjavík (Iceland)**. Zero edits to `GlobalRailNetwork.ts`, `WorldStreamer.ts`, `Water`, `ConcentricTerrainSystem.ts`, `package.json`, existing GLBs, or Boston files so NA-1 / NA-2 / NA-3 integrate cleanly with zero merge conflicts.

## Sources

- **Coastline, streets, buildings, runways, landmarks:** [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright) via Geofabrik Iceland (`iceland-latest.osm.pbf`, snapshot `2027-01-02T00:55:24Z`) and Geofabrik Greenland (`greenland-270101.osm.pbf`, snapshot `2027-01-01T21:22:00Z`).
- **East Greenland DEM (estimated):** [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen Terrarium z10), orthometric MSL derived via the PR #979 ArcticDEM sea-level linear fit (`seaLevel(lat) = -232.748 + 4.321 × lat`, **`+50.77 m`** at Tasiilaq).
- **Iceland / Reykjavík DEM (estimated):** **Copernicus DEM GLO-30** (EGM2008 orthometric MSL, `Copernicus_DSM_COG_10_N64_00_W022_00_DEM.tif` and `N64_00_W023_00`). Cross-checking AWS Terrarium around Reykjavík uncovered a **`~70–80 m` ArcticDEM tile-boundary jump** east of `-21.925° lon` (`88.25 m` at `-21.926°` vs `0.88 m` at `-21.921°`), so Iceland uses uniform EGM2008 GLO-30.
- **Climate normals:**
  - Tasiilaq: DMI 1991–2020 coastal normals (`Jan -6.8°C`, `Jul +6.5°C`, preserved from `skjoldungen-tasiilaq`).
  - Reykjavík: IMO (*Veðurstofa Íslands*) 1991–2020 WMO normals (`Jan +0.6°C`, `Jul +12.0°C`).
- **Bathymetry reference:** Greenland–Iceland Ridge / Denmark Strait sill depth **`~600–650 m`** (design reference **`620 m`**; overflow drops south of the sill into the Irminger Sea).

## Locked Shared Anchors (for NA-2 `reykjavik -> hofn`)

| Endpoint | Locked WGS84 | Pad MSL | Rail MSL | Table `elevM` | Bearing (Fwd / Ret) | Platform Side | Timezone | Status |
| --- | --- | ---: | ---: | ---: | --- | :---: | --- | --- |
| `tasiilaq` | **`65.6100, -37.6400`** | **`76.4 m`** (`127.2 m` z12) | **`86.4 m`** (`137.2 m` z12) | `18 m` (preserved `main`) | **`82.7°` / `262.7°`** | **`+1`** (left) | `America/Nuuk` (`UTC-2`) | Reused verbatim from `origin/main` & PR #979 |
| `reykjavik` | **`64.1474, -21.9010`** | **`4.2 m`** (GLO-30 `4.18 m`) | **`14.0 m`** (coastal viaduct deck) | `14 m` (exact match `main`) | **`86.0°` / `266.0°`** | **`+1`** (left) | `Atlantic/Reykjavik` (`UTC+0`) | **Verified dry land — lock for NA-2** |

### Why Reykjavík shifted from the old card & table coordinate

- Existing card `docs/landscape/stations/reykjavik.md` name-matched `node/5830610821` (*Gamla höfnin*, `64.151669, -21.942103`): **WATER**, `34.7 m` offshore past the Old Harbour coastline (`GLO-30 = 0.00 m`).
- Table point `(64.1500, -21.9400)` is dry land at the center (`42.8 m`), but a full `240 m × 20 m` station box clips warehouse `way/190317540` and sits `1.9 m` from the quay edge.
- **Locked Sæbraut north waterfront esplanade `(64.1474, -21.9010)`, heading `86.0°` true** (`1,913 m` east of the table point, **`1.0°` from the geodesic bearing to Höfn `84.97°`**):
  - **Dry land:** `0 / 39` wet points across the full `240 m × 20 m` platform box, **`minInland = 10.2 m`** (`natural=coastline` land-left/water-right + water polygons + GLO-30).
  - **Building clearance:** **`81.9 m`** from center / **`57.2 m`** from box edge to nearest mapped building (`way/174416196`, commercial).
  - **Airport clearance:** **`2,226 m`** clear of Reykjavík Airport (RKV) runway `19/01` (`way/917210349`).
  - **Flat coastal datum:** GLO-30 box range `[3.32..6.52] m` MSL (`span = 3.20 m`, center `4.18 m` MSL). Rail deck at **`14.0 m` MSL** matches `GlobalRailNetwork.ts` `elevM = 14` verbatim.
  - **Faxaflói approach:** Westbound bearings `290°–296°` from `(64.1474, -21.9010)` run over **100% open Faxaflói bay water** (`0 m` GLO-30) from `0.5 km` out to `15+ km`, clear of downtown Reykjavík, Seltjarnarnes, Grótta, Engey, and Viðey.
  - **Nearby landmarks:** *Samstarf* (`82 m`), *Einar Benediktsson og ljóðharpan* (`127 m`), *Berlínarmúrinn* (`216 m`), *Bjartsýni* (`393 m`), *Sólfar / Sun Voyager* (`695 m` west along Sæbraut).

## Early-Dive Ocean Crossing Pacing (`planGenericOceanCrossing`)

Matches `GlobalRailNetwork.ts` (`legLengthM = 794,359 m`, `startS = 41,759,665 m`, `endS = 42,554,024 m`, `safePadM = 5,200 m`):

| Section | Chainage in Leg (m) | Length | Notes |
| --- | --- | ---: | --- |
| Tasiilaq departure pad & ramp | `0 – 5,200` | `5.2 km` | `86.4 m` MSL pad descending gently onto coastal bridge |
| East Greenland scenic coastal bridge | `5,200 – 10,000` (`viaductRangeInLeg: [5200, 6020]`) | `4.8 km` | Open Arctic coastal view, granite headlands & icebergs |
| West artificial island & vault | `10,000 – 12,000` (`planOceanCrossingDive` mouth `11,950 m`) | `2.0 km` | Dive transition to `-8.57 m` portal vault |
| Denmark Strait subsea tunnel | `12,000 – 782,359` | `770.36 km` | Level `-80.57 m` MSL cruise (`≤ 10.8‰` dive/climb); `620 m` sill ref |
| **GL ↔ IS international border seam** | **`397,179.5`** (`borderS = 42,156,844.5 m`) | `±120 m` neutral | Pinned strictly inside the subsea tube (`45 km/h` VCB-open coast) |
| East artificial island & vault | `782,359 – 784,359` (`planOceanCrossingDive` mouth `782,409 m`) | `2.0 km` | Climb transition out of Faxaflói bay |
| Iceland basalt arrival bridge | `784,359 – 789,159` | `4.8 km` | Symmetric volcanic basalt coastal arrival overlooking Mt. Esja |
| Reykjavík Sæbraut pad & station | `789,159 – 794,359` | `5.2 km` | `14.0 m` MSL rail / `4.2 m` MSL ground pad |

## Road Connections (No Isolated Parking Island)

- **Tasiilaq (preserved PR #979):** Secondary asphalt street **[Ujuaap Aqq.](https://www.openstreetmap.org/way/879479954)** at `(65.6134687, -37.6333927)` (`26.7 m` MSL, curved `629 m` ramp `≤ 7.9%` winter grade).
- **Reykjavík (verified Geofabrik 2027-01-02):**
  - **[Sæbraut](https://www.openstreetmap.org/way/32720330)** (`primary`, 2-lane oneway westbound asphalt): **`20.1 m` south** at `(64.1472198, -21.9009684)`, **`4.96 m` MSL** (`+0.78 m` delta from pad `4.18 m` MSL).
  - **[Sæbraut](https://www.openstreetmap.org/way/677961183)** (`primary`, 2-lane oneway eastbound asphalt): **`38.9 m` south** at `(64.1470512, -21.9009414)`, **`4.97 m` MSL**.
  - **Service access ([`way/680983272`](https://www.openstreetmap.org/way/680983272)):** asphalt bidirectional, `59.9 m`, `4.97 m` MSL.
  - **Collectors:** **[Borgartún](https://www.openstreetmap.org/way/580175456)** (`tertiary`, `170.4 m`) and **[Katrínartún](https://www.openstreetmap.org/way/677961182)** (`secondary`, 3-lane, `318.4 m`).

## Climate & Biomes

| Side | Profile | Trees | Ground & Architecture |
| --- | --- | --- | --- |
| **East Greenland** (`0 – 397.2 km`) | `greenland-arctic` | `treeDensity: 0`, zero broadleaf | Treeless Precambrian granite, snow (`0.88`), frozen water (`0.72`), icebergs; `greenland_clapboard` houses in Tasiilaq |
| **Iceland** (`397.2 – 794.4 km`) | `iceland-basalt-tundra` | `treeDensity: 0.04` (urban dwarf birch/willow only; zero lush jungle) | Dark columnar basalt cliffs (`#2B2F34`), volcanic ash gravel (`#2F2E2C`), sparse moss/dwarf scrub (`#5E6A4A`). Reykjavík OSM (`≤ 2 km`: `5,859` buildings, `202` within `500 m`) shows **`metal` (`#1` tagged material — corrugated iron *bárujárn*)**, **`70%` gabled roofs (`255/367`)**, and colours `#333333`, `#D1D8E3`, `#FFFFFF`, `#FFFF00`, `#E5C895`, `#8D0C0C`, `#BDD4C6`. |

## Alignment, Profile & Lazy Module Sizes

Generated by `tools/station-refs/denmarkStrait.py` (`tools/station-refs/lines/tasiilaq-reykjavik.json`):

- **Raw geodesic waypoint alignment:** `758.661 km` (direct anchor-to-anchor `758.412 km`).
- **Runtime alignment:** **`794,359 m`** (`7,945` samples @ `100 m`, exact match to `GlobalRailNetwork.ts`).
- **Vertical profile (MSL):** `start = 86.40 m`, `cruise = -80.57 m`, `end = 14.00 m`, **peak grade `13.49‰`** (≤ `15‰`), **`max |d2| = 19 cm/100 m²` (`Rv ≥ 52,632 m`)**.
- **Horizontal curvature:** **`max |κ| = 29e-6/m` (`min R = 34,483 m`)**, subsea bore **`max |κ| = 16e-6/m` (`min R = 62,500 m`)**, tangent `0` across both `800 m` station throats.
- **Scape cover:** `3,972` rows @ `200 m`, **`97.9%` sea/fjord water**, **`0.0%` forest**.

| File (`src/generated/lines/tasiilaq-reykjavik/`) | Raw | Gzip (lvl 9) |
| --- | ---: | ---: |
| `bends.ts` | `16,532 B` | `738 B` |
| `crossings.ts` | `483 B` | `351 B` |
| `profile.ts` | `25,401 B` | `985 B` |
| `roads.ts` | `400 B` | `311 B` |
| `scape.ts` | `413,569 B` | `8,217 B` |
| `towns.ts` | `437 B` | `327 B` |
| **Total** | **`456,822 B`** | **`10,929 B`** |

## Integration Handoff (Zero Conflicts)

- **NA-2 (`reykjavik -> hofn`)** should lock identically to `REYKJAVIK_LOCKED_ANCHOR` (`64.1474, -21.9010`, pad `4.2 m` MSL, rail `14.0 m` MSL, fwd `86.0°` / ret `266.0°`, platform `+1`, `Atlantic/Reykjavik`).
- **Integration PR** will register `tasiilaq-reykjavik` in `src/generated/lines/index.ts`, add `iceland_corrugated` to `src/world/stations/townLooks.ts`, tune `reykjavik` profile away from `north-atlantic`'s `0.38` tree density toward `ICELAND_BASALT_TUNDRA_BIOME`, and update `GLOBAL_STATIONS` `reykjavik` lat/lon from `(64.15, -21.94)` to `(64.1474, -21.9010)`.
- No GPU lock used, no `bake.mjs` executed, no existing files modified.
