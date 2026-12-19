# Regional look per country — reference pass

Goal (roadmap issue #204, art item 2): from the window alone a rider can tell the country and region.
Today Jiangnan / North China, Hokkaido, the US Pacific Northwest and the US East still read as Europe,
because the shared kit (chalet houses, euro-lattice catenary, spruce-heavy forest, nordic crossings)
is the same everywhere.

This page lists, per region, the cues that carry the most frames from a moving train. Order follows
frame share. Links point to the reference page; no image is copied into the repo. Jiangnan already has
a deeper reference set in [`docs/landscape/jiangnan/README.md`](../landscape/jiangnan/README.md).

Systems we can drive per region: `RegionSpec` (palette, tree mix, field pattern, bridge kit,
catenary style, crossing kit), settlement clusters and biome landmarks in `WorldStructures.ts`,
station kits in `src/world/stations/`, and tree species via `src/world/treejs/`.

## 1. Jiangnan (Shanghai – Suzhou – Hangzhou – Nanjing)

| Cue | What it looks like | Reference |
| --- | --- | --- |
| Houses | Two-storey lime-white walls (`#ebe3dc`), grey-black tile gable roofs (`#66605b`), stepped horse-head firewalls on the gable ends, small dark windows, a thin tiled pent eave between floors | [Huizhou architecture](https://en.wikipedia.org/wiki/Huizhou_architecture), [Zhouzhuang](https://en.wikipedia.org/wiki/Zhouzhuang) |
| Newer village houses | Three-storey white-tile or pale render boxes with a dark hip roof and a small roof pavilion; very common from the HSR | [photos.json](../landscape/jiangnan/photos.json) |
| Bridges | HSR on long pale box-girder viaducts on T-piers; single stone arches over canals | [Shanghai–Nanjing intercity railway](https://en.wikipedia.org/wiki/Shanghai%E2%80%93Nanjing_intercity_railway) |
| Catenary | Single concrete or round steel masts with cantilever arms, no lattice portals | same |
| Poles and wires | Concrete poles with two crossarms along farm lanes | [Utility pole](https://en.wikipedia.org/wiki/Utility_pole) |
| Fields | Flat paddy grid with straight bunds, fish ponds, canals | [docs/landscape/jiangnan.md](../landscape/jiangnan.md) |
| Vegetation | Weeping willow on banks, camphor rows, bamboo clumps, dawn redwood lines; no spruce | [Salix babylonica](https://en.wikipedia.org/wiki/Salix_babylonica), [Cinnamomum camphora](https://en.wikipedia.org/wiki/Cinnamomum_camphora), [Phyllostachys edulis](https://en.wikipedia.org/wiki/Phyllostachys_edulis), [Metasequoia](https://en.wikipedia.org/wiki/Metasequoia_glyptostroboides) |
| Air | Pale haze, near-white horizon sky | [palette.json](../landscape/jiangnan/palette.json) |

## 2. North China Plain (Beijing – Jinan – Xuzhou)

| Cue | What it looks like | Reference |
| --- | --- | --- |
| Houses | One-storey grey or red brick courtyard houses, flat or shallow roofs, walled yards, red gates | [Siheyuan](https://en.wikipedia.org/wiki/Siheyuan) |
| Fields | Very large flat wheat and maize fields, tree lines along roads, dry ditches | [North China Plain](https://en.wikipedia.org/wiki/North_China_Plain) |
| Vegetation | Poplar windbreak rows (tall and thin), willow, locust; dusty olive palette | [Populus tomentosa](https://en.wikipedia.org/wiki/Populus_tomentosa) |
| Air | Yellow-grey haze, low contrast | — |

## 3. Hokkaido (Sapporo – Asahikawa)

| Cue | What it looks like | Reference |
| --- | --- | --- |
| Houses | Detached houses with flat or butterfly roofs (snow-melt), colourful steel roofs on older farms, gambrel-roof barns, Quonset-style sheds | [Gambrel](https://en.wikipedia.org/wiki/Gambrel), [Quonset hut](https://en.wikipedia.org/wiki/Quonset_hut) |
| Fields | Rolling patchwork of wheat, potato and beet with shelterbelt lines | [Biei, Hokkaido](https://en.wikipedia.org/wiki/Biei,_Hokkaido), [Ishikari Plain](https://en.wikipedia.org/wiki/Ishikari_Plain) |
| Poles and wires | Wooden or concrete poles with dense wires; tall red-white arrow markers (yabane) on road edges for snow | [Utility pole](https://en.wikipedia.org/wiki/Utility_pole) |
| Rail | Narrow-profile overhead line on single poles; HSR on concrete viaducts with snow shelters | [Hokkaido Shinkansen](https://en.wikipedia.org/wiki/Hokkaido_Shinkansen) |
| Vegetation | Sakhalin fir, white birch, larch shelterbelts, bamboo grass (sasa) understorey | [Abies sachalinensis](https://en.wikipedia.org/wiki/Abies_sachalinensis), [Betula platyphylla](https://en.wikipedia.org/wiki/Betula_platyphylla) |

## 4. US Pacific Northwest (Seattle – Portland)

| Cue | What it looks like | Reference |
| --- | --- | --- |
| Houses | Craftsman bungalows and cedar-shingle farmhouses, big red barns, metal machine sheds | — |
| Forest | Very tall dark Douglas fir and western red cedar walls, moss, ferns; wet dark-green palette | [Temperate rainforest](https://en.wikipedia.org/wiki/Temperate_rainforest), [Douglas fir](https://en.wikipedia.org/wiki/Douglas_fir), [Thuja plicata](https://en.wikipedia.org/wiki/Thuja_plicata) |
| Rail | No catenary (diesel); wooden poles with crossarms beside the line; steel truss bridges | [Utility pole](https://en.wikipedia.org/wiki/Utility_pole) |
| Air | Low grey cloud, drizzle, soft light | — |

## 5. US East (Boston – New York – Washington)

| Cue | What it looks like | Reference |
| --- | --- | --- |
| Houses | Clapboard Cape Cod and saltbox houses, triple-deckers near towns, white church steeples, brick mill buildings | [Cape Cod house](https://en.wikipedia.org/wiki/Cape_Cod_(house)), [Saltbox](https://en.wikipedia.org/wiki/Saltbox), [Triple-decker](https://en.wikipedia.org/wiki/Triple-decker), [New England town](https://en.wikipedia.org/wiki/New_England_town) |
| Rail | Northeast Corridor: old steel catenary portals with weight-tensioned wires, many truss and stone arch bridges | [Northeast Corridor](https://en.wikipedia.org/wiki/Northeast_Corridor) |
| Poles and wires | Wooden poles with transformers and many wires along every road | [Utility pole](https://en.wikipedia.org/wiki/Utility_pole) |
| Vegetation | Mixed deciduous: sugar maple, oak, birch; strong autumn colour | [Acer saccharum](https://en.wikipedia.org/wiki/Acer_saccharum) |
| Fences | Dry-stone walls in fields, split-rail fences | — |

## Order of work

1. Jiangnan houses: replace the chalet kit in Jiangnan settlements with white-wall, dark-tile houses
   with horse-head gables (first PR).
2. Jiangnan catenary (`cn-hsr-mast`) and concrete poles; then North China brick courtyards and poplar rows.
3. Hokkaido: flat-roof houses, gambrel barns, birch and fir mix, yabane markers.
4. US PNW: Douglas fir and cedar mix, no catenary, timber poles, red barns.
5. US East: clapboard houses, steeples, maple mix, NEC catenary.
