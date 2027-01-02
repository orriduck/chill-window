# Reykjavík to Höfn · Iceland South Coast Corridor

Item 214 **NA-2** — strictly additive CPU-only `[impl-only]` Draft PR tracing Iceland's dramatic south coast along the real OSM Ring Road (Route 1, *Suðurlandsvegur*). Zero edits to `GlobalRailNetwork.ts`, `WorldStreamer.ts`, `ConcentricTerrainSystem.ts`, `src/generated/lines/index.ts`, `package.json`, existing GLBs, or Boston so NA-1 (`tasiilaq → reykjavik`), NA-2, and NA-3 (`hofn → ...`) integrate with zero conflicts.

## 1. Sources

- **Coastline, Ring Road (Route 1), braided rivers, glaciers, runways, streets, buildings:** [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright) via Geofabrik Iceland (`iceland-latest.osm.pbf`, snapshot `2027-01-01T21:22:00Z`, `62 MB`).
- **Elevation / DEM (estimated, no rail-top survey):** [Copernicus DEM GLO-30](https://registry.opendata.aws/copernicus-dem/) (EGM2008 orthometric MSL, `~30 m` resolution, 15 `1°×1°` GeoTIFF tiles `N63–N64 / W015–W023`).
- **Cross-check DEM:** [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen Terrarium PNG `z10` and `z12`).
- **Climate normals:** Icelandic Meteorological Office (Veðurstofa Íslands) 1991–2020 normals (Reykjavík `Jan −0.5°C / Jul +10.6°C`, Höfn `Jan +0.4°C / Jul +10.4°C`).

## 2. Locked shared anchors (reconciliation contract for NA-1 & NA-3)

Both `main` / station-card points sat in open water — OSM `node/5830610821` (*Gamla höfnin*, `64.151669, -21.942103`) sits `35 m` inside Reykjavík Old Harbour basin, and the route-table Höfn point (`64.2500, -15.2100`) sits `42 m` inside Hornafjörður fjord (confirmed by both OSM coastline orientation and Copernicus `0.00 m` sea level). Both endpoints below are verified **dry land** across the full `240 m × 32 m` station footprint plus forecourt (`32 m × 18 m`):

| Endpoint | Locked WGS84 (lat, lon) | Pad MSL (m) | Rail MSL (m) | Table `elevM` (preserved) | True bearing (fwd / rev) | Platform / forecourt | IANA (UTC) | Status |
| --- | --- | ---: | ---: | ---: | --- | --- | --- | --- |
| `reykjavik` | **`64.136500, -21.914000`** | **`20.7`** | **`22.0`** | `14` | **`100.0° / 280.0°`** | `left` / `right` | `Atlantic/Reykjavik` (`0`) | **Locked** — Klambratún park lawn beside trunk *Miklabraut* (share with NA-1) |
| `hofn` | **`64.266500, -15.200600`** | **`3.2`** | **`8.0`** | `8` | **`165.0° / 345.0°`** | `right` / `right` | `Atlantic/Reykjavik` (`0`) | **Locked** — north gateway east of primary *Hafnarvegur* (share with NA-3) |

### DEM datum reconciliation (Copernicus GLO-30 vs AWS Terrarium)

Above `60°N` in Iceland, **AWS Terrain Tiles `z10` is orthometric MSL**, whereas **`z12` switches to ArcticDEM WGS84 ellipsoidal** (`+64..+67 m` above EGM2008 MSL — matching the real geoid undulation across southern Iceland):

| Point | Copernicus GLO-30 (MSL) | Terrarium `z10` | Terrarium `z12` | `z12 − Copernicus` |
| --- | ---: | ---: | ---: | ---: |
| `reykjavik` (`64.1365, -21.9140`) | `20.70 m` | `9.30 m` | `87.32 m` | **`+66.62 m`** |
| `hofn` (`64.2665, -15.2006`) | `3.20 m` | `4.23 m` | `67.58 m` | **`+64.38 m`** |
| Faxaflói / Hornafjörður / Atlantic sea | `0.00 m` | `−7.98..−25.25 m` | `−8.02..−25.46 m` | bathymetry noise |

Using Copernicus GLO-30 eliminates both the `+64..+67 m` ellipsoid jump and offshore bathymetry cliffs (`sea = 0.00 m` everywhere). Note that `GlobalRailNetwork.ts` retains `reykjavik.elevM = 14` and `hofn.elevM = 8` untouched (`hofn` matches `8.0 m` MSL exactly on a storm-surge-safe `+4.8 m` embankment).

## 3. Dry-land, runway & building clearances

Verified against Geofabrik Iceland `natural=coastline` orientation (land left, sea right), `natural=water` polygons, `building=*` footprints, and `aeroway=runway` lines across `240 × 32 m` + forecourt:

| Check | `reykjavik` (Klambratún) | `hofn` (Hafnarvegur-N) |
| --- | ---: | ---: |
| Wet / water samples | **`0`** | **`0`** |
| Building hits | **`0`** | **`0`** |
| Min coastline setback | `1,037.0 m` | `460.0 m` (clear of Hornafjörður) |
| Min inland water setback | `1,020.3 m` | `1,145.4 m` |
| Nearest building | `80.4 m` (`way/233131933`) | `91.6 m` (`way/193118835`) |
| Nearest airport runway | `1,205 m` (RKV `19/01`) | `2,761 m` (HFN `18/36`) |
| Pad terrain span (`240 m`) | `6.7 m` (`18.8..25.5 m` MSL) | `2.85 m` (`3.15..6.01 m` MSL) |
| OSM fabric within `±2 km` | `6,552` bldgs (`72` colour-tagged), `248.5 km` roads | `776` bldgs (`0` colour-tagged), `37.1 km` roads |

## 4. Direct mapped road connections (no isolated parking islands)

Both forecourts sit on the same side as their target arterial street (zero track crossings):

| Station | Forecourt coord (`MSL`) | Mapped OSM street (`wayId`) | Join coord (`MSL`) | Distance | Grade | Class / surface / lanes |
| --- | --- | --- | --- | ---: | ---: | --- |
| `reykjavik` | `64.136217, -21.914115` (`21.1 m`) | **Miklabraut** (`way/517407227`) | `64.135736, -21.914502` (`22.4 m`) | `56.7 m` | `+2.3%` | `trunk` / asphalt / `2` |
| `hofn` | `64.266426, -15.201240` (`3.3 m`) | **Hafnarvegur** (`way/723269525`) | `64.266426, -15.201676` (`3.7 m`) | `21.0 m` | `+1.9%` | `primary` / asphalt / `2` |

## 5. Corridor alignment, basalt tunnels & braided glacial river bridges

Generated reproducibly by `tools/station-refs/reykjavik_hofn.py` (`tools/station-refs/lines/reykjavik-hofn.json`):

- **Geodesic:** `325.05 km` · **Coastal rail alignment:** **`435.199 km`** (`4,353` samples @ `100 m`, sinuosity `1.339`).
- **Vertical profile (Copernicus GLO-30 MSL):** start `22.00 m`, end `8.00 m`, min `6.00 m`, max `85.00 m` (base-tunnel cap preventing sky viaducts off Kambarnir or Vík), **peak grade `15.00‰`** (`<= 17.0‰` ceiling), **`max |d2| = 16 cm/100 m²` (`Rv >= 62,500 m`)**, level departure (`0..400 m`) and arrival (last `600 m`) pads.
- **Self-checks:** `0` tunnel–bridge overlaps, `0` portals `< 8 m` cover, `0` buried samples outside tunnels, `0` airborne samples outside bridges, `0` water samples outside bridges/tunnels, `0` unbridged named rivers, max rail-above-ground **`+35.2 m`** (at km `182.0` descending east of Reynisfjall onto Mýrdalssandur).
- **5 basalt cliff tunnels (`31.30 km`):**
  - `km 0.50–1.80` (`1.30 km`): eastern Reykjavík ridge cut-and-cover departure
  - `km 6.70–7.10` (`0.40 km`): Rauðavatn basalt ridge
  - `km 14.00–39.60` (`25.60 km`): **Hellisheiði Basalt Base Tunnel** (under the `367 m` volcanic plateau, emerging cleanly at Hveragerði lowland level)
  - `km 170.50–171.10` (`0.60 km`): Pétursey / Dyrhólaey approach headland
  - `km 176.20–179.60` (`3.40 km`): **Reynisfjall (Vík)** coastal basalt cliff tunnel
- **29 bridges/viaducts (`14.20 km`) including all 16 real named glacial/coastal rivers:**

| River | Type | Alignment km | Offset from OSM bridge | Bridge span (min) |
| --- | --- | ---: | ---: | ---: |
| Ölfusá | glacial-fed | `53.30` | `35.8 m` | `220 m` |
| Þjórsá | glacial | `71.80` | `5.2 m` | `260 m` |
| Ytri-Rangá | spring-fed | `89.00` | `3.8 m` | `180 m` |
| Markarfljót | braided-glacial | `121.50` | `7.5 m` | `420 m` |
| Jökulsá á Sólheimasandi | braided-glacial | `155.50` | `31.8 m` | `240 m` |
| Múlakvísl | braided-glacial | `189.90` | `27.5 m` | `260 m` |
| Kúðafljót | braided-glacial | `223.60` | `24.9 m` | `450 m` |
| Skaftá | braided-glacial | `255.30` | `34.9 m` | `260 m` |
| Núpsvötn | braided-glacial | `289.70` | `28.8 m` | `520 m` |
| Gígjukvísl | braided-glacial | `295.00` | `33.0 m` | `420 m` |
| Skeiðará | braided-glacial | `313.90` | `16.4 m` | `260 m` |
| Fjallsá | proglacial | `362.10` | `8.0 m` | `220 m` |
| Jökulsá á Breiðamerkursandi | proglacial-lagoon | `372.80` | `43.1 m` | `300 m` |
| Steinavötn | braided-glacial | `391.60` | `18.2 m` | `180 m` |
| Kolgríma | braided-glacial | `409.90` | `37.5 m` | `160 m` |
| Hornafjarðarfljót | braided-glacial | `427.40` | `43.1 m` | `360 m` |

## 6. Climate, biomes & Icelandic coastal architecture

- **Biome (`iceland-volcanic-south-coast`, `region: 'north-atlantic'`):**
  - Black-sand outwash plains (`sandur`, `#242528`), mossy basalt cliffs (`#5C6F3A` / `#36393F`), sparse treeless tundra/subarctic scrub (`#686A50`), distant **Vatnajökull / Mýrdalsjökull / Eyjafjallajökull** glacier caps (`23` OSM glacier polygons; north scape reaches **`1,341 m` MSL**).
  - **`treeDensity: 0`**, `woodlandAffinity: 0`, `riverForestAffinity: 0`, `broadleafTreesAllowed: false`, `lushLawnAllowed: false`; `scape.ts` encodes **`0.0%` forest cover** and **`5.3%` sea/lagoon water** clamped cleanly at `−1.5 m` MSL (zero seabed cliffs).
- **Nordic corrugated-iron houses (`ICELAND_CORRUGATED_HOUSE_PALETTE`):** harbour red `#B9382D`, cobalt blue `#245EAA`, ochre `#E89D1C`, coastal white `#F2EFE9`, glacier teal `#287F99`, moss green `#50816B` (especially important for Höfn where `0/776` buildings carry `building:colour` in OSM).

## 7. Lazy modules & verifier handoff

Generated under `src/generated/lines/reykjavik-hofn/` (not wired into `src/generated/lines/index.ts` in this strictly additive draft):

| File | Raw | Gzip (lvl 9) |
| --- | ---: | ---: |
| `bends.ts` | `17,445 B` | `7,324 B` |
| `crossings.ts` | `471 B` | `356 B` |
| `profile.ts` | `16,439 B` | `3,234 B` |
| `roads.ts` | `1,247 B` | `616 B` |
| `scape.ts` | `226,777 B` | `64,035 B` |
| `towns.ts` | `425 B` | `332 B` |
| **Total** | **`262,804 B`** | **`75,897 B`** |

- **Next integration pass (coordinator / verifier):** wire `reykjavik-hofn` into `src/generated/lines/index.ts`, reconcile `REYKJAVIK_LOCKED_ANCHOR` with NA-1 (`tasiilaq → reykjavik`) and `HOFN_LOCKED_ANCHOR` with NA-3, bake scoped station packs, and run the WebGPU 4-quadrant visual gate.
