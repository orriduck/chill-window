# New York Penn terrain

Run `npx vitest run src/__tests__/track/` against the shipped grid. To rebuild from the
[pinned inputs](new-york-penn.sha256), use a private cache outside Git.

```sh
export CHILL_REFS_CACHE_DIR="$HOME/.cache/cw-penn-120"
export CHILL_PACK_CACHE_DIR="$CHILL_REFS_CACHE_DIR/packs"
uv run tools/station-refs/3dep/bake.py
npm run assets:hashes
npm run packs:bake
npm run check:packs
```

With inputs and dependencies cached, use
`uv run --offline tools/station-refs/3dep/bake.py --offline`.
The regular kit refresh preserves the grid and rejects a different stop frame.

## Sources checked 2026-12-22

The [U.S. Geological Survey 3DEP](https://www.usgs.gov/3d-elevation-program)
[seamless bare-earth product](https://pubs.usgs.gov/tm/11b9/tm11B9.pdf)
covers both states. The two dated GeoTIFFs use the same NAD83 longitude and
latitude grid (EPSG:4269) and NAVD88 orthometric metres (EPSG:5703).
Each pixel spans 1/3 arc-second, approximately 7.8 m east by 10.3 m north.
The [National Map catalog](https://tnmaccess.nationalmap.gov/api/v1/products?datasets=National%20Elevation%20Dataset%20%28NED%29%201%2F3%20arc-second&bbox=-74.138,40.643,-73.855,40.86&prodFormats=GeoTIFF)
gives the following publication dates. The source date ranges cover whole
tiles. Local flight dates remain unknown.

| Tile | Publication | Source dates from USGS metadata |
| --- | --- | --- |
| [n41w075](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/historical/n41w075/USGS_13_n41w075_20261028.xml) | 2026-10-28 | 1941-01-01 to 2025-04-09 |
| [n41w074](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/historical/n41w074/USGS_13_n41w074_20260917.xml) | 2026-09-17 | 1931-01-01 to 2024-04-16 |

[U.S. Census Bureau TIGER/Line® 2025 Area Water](https://www2.census.gov/geo/tiger/TIGER2025/AREAWATER/)
supplies NAD83 shoreline polygons. The [2025 county boundaries](https://www2.census.gov/geo/tiger/TIGER2025/COUNTY/tl_2025_us_county.zip)
place the 10 km disk in New York, Kings, Queens and Bronx counties in NY
and Hudson and Bergen in NJ. Essex, NJ enters only in the outer blend.
These seven counties cover the source pixel centres through 11.66 km,
including the interpolation and filter margins.

Both products are public domain. USGS requests credit and requires describing
changes. The Census Bureau requires acknowledgment in each archive's
`.shp.iso.xml` use constraints. See [Census documentation, chapter 1](https://www2.census.gov/geo/pdfs/maps-data/data/tiger/tgrshp2025/TGRSHP2025_TechDoc.pdf)
and the [in-app credits](../../../public/about/index.html#data). The adaptation
is for scenery. Neither agency endorses it.

## Processing and limits

The [Penn frame](../../../docs/landscape/stations/osm/new-york-penn.json)
uses 40.750238° N, 73.992811° W and bearing 118.4°. PROJ uses the inverse
of NAD83 to WGS 84 (1), with 4 m stated accuracy. The 12 overlapping columns
at 74° W match exactly across 2,400 rows. Trim six columns from each side
before filtering. A mismatch or any NoData in the cropped mosaic stops the bake.

The 75 m grid samples 3 × 3 and 7 × 9 native pixels, blending the two means
between 2 and 5 km. Only pixels of the centre's water class contribute.
The mapped Hudson, East and Harlem rivers and New York and Upper New York
bays share the median of their 10 km DEM samples (−0.641 m NAVD88). This
scenery approximation removes inconsistent water levels across source
surveys. It represents neither tide nor depth. Other mapped waters retain
local elevations. The 652 below-zero land samples remain land.

Within 10 km the grid contains 45,092 land, 8,828 estuary and 1,949 other
water samples. The complete 309 × 309 grid has 75,221 supported points
through the 11.5 km fade and interpolation halo. Unused square corners
are zero padding. Heights use signed decimetres relative to the sampled
stop ground (10.881 m NAVD88), independent of rail grade. The existing
2.1–2.8 km core transition, 60–240 m track clearance blend and DEM horizon
remain in force.

The water mask is used only during sampling. Existing OSM water meshes
keep their original extent. Narrow piers and channels can disappear at
75 m, and bilinear interpolation can slope the edge of a water cell.
