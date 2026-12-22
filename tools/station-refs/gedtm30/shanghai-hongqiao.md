# Shanghai Hongqiao terrain

## Geographic inputs checked 2026-12-22

[Ho & Hengl (2025), GEDTM30 v1.2](https://doi.org/10.5069/G9BV7DT1),
distributed by [OpenTopography](https://portal.opentopography.org/datasetMetadata?otCollectionID=OT.082025.4326.1)
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), supplies
predicted bare-earth metres for 2006–2015. The WGS84 grid has one arc-second
spacing (about 26 × 31 m here) and EGM2008 heights. The [model paper](https://doi.org/10.7717/peerj.19673)
describes the inputs. No local LiDAR survey or independent vertical accuracy
has been established. Roof and tree residuals may remain.

Source: EC JRC/Google. Contains modified Copernicus data (1984–2021).
[Global Surface Water v1.4](https://developers.google.com/earth-engine/datasets/catalog/JRC_GSW1_4_GlobalSurfaceWater#terms-of-use),
Jean-François Pekel, Andrew Cottam, Noel Gorelick & Alan S. Belward,
[High-resolution mapping of global surface water and its long-term changes](https://doi.org/10.1038/nature20584),
Nature 540, 418–422 (2016). [JRC's reuse terms and version notes](https://global-surface-water.appspot.com/download)
allow reuse with acknowledgement. The historical Occurrence interval matches
the [GEDTM30 production input and >20% threshold](https://codeberg.org/openlandmap/GEDTM30/src/commit/17460c5d3dac529c260c37781117a3517e5cca1d/modeling/production_code_v1.2.py#L649-L669).
JRC superseded v1.4 and corrected occurrence inconsistencies in v1.5.
The classes cannot establish today's shoreline, seasonal status or depth.

The [manifest](shanghai-hongqiao.json) pins the decoded source windows by
SHA-256 and records column, row, width and height. Only one JRC tile is
needed, 120°E–130°E and 30°N–40°N. Its 0.00025° pixels are approximately
24 × 28 m here (nominal Landsat resolution 30 m). Sample the 1,179 × 1,001
window at the 1,061 × 901 DTM pixel centres, resolving exact ties east
and south. Verify the aligned occurrence bytes separately. All 955,961
heights were finite and all 1,180,179 native occurrence codes were 0–99.
The [v2021 guide](https://storage.googleapis.com/global-surface-water/downloads_ancillary/DataUsersGuidev2021.pdf)
distinguishes 0 from missing code 255. Reject missing, out-of-range,
shifted or incomplete inputs. No separate model-quality mask is used.

## Station coordinates and limits

The [OSM frame](../../../docs/landscape/stations/osm/shanghai-hongqiao.json)
is 31.195978°N, 121.316200°E, bearing 357.4°. Keep the centre 65 × 65 samples
of [Mapzen Terrarium z12](https://registry.opendata.aws/terrain-tiles/)
from 33ce2a44, indices 28–92, in signed little-endian decimetres. The
original 4.8 m base and the low at (−450, −2250) m remain. The legacy
vertical datum and individual acquisition dates are uncertain.

At 150 m spacing, 1,305 nodes through 3.05 km preserve every interpolation
neighbour of the 2.8 km city. Fit a local zero of 3.9 m on 1,889 dry
overlap nodes and smoothstep to the new grid by 4.8 km. This local fit
does not transform vertical datums. Keep the original Ring C vertical
quantization origin from the main scene so a remote height change cannot
shift city blocks. The rail grade and the 60–240 m lateral blend stay intact.

The 155 × 155 grid supports 13,965 centres through 10 km, 4,516 in the
10–11.5 km fade and 640 beyond it for bilinear support. Only unused corners
are padded. The 5 × 5 median excludes the opposite class. From 4.8 to
10 km, 475 neighbourhoods mix classes. Of the 87 wet centres, 52 have
only 21–50% occurrence. Among 297 adjacent wet/dry pairs the median
dry-minus-wet height is 1.6 m. Twelve are inverted and one is level.
At along 4,650 m, left −1,650 and −1,800 m, occurrence is 84% and 0%.
Same-class medians are 1.6 and 4.2 m before registration, compared with
1.7 and 2.5 m if pooled. Keep observed ordering even where dry ground
is lower. The scalar grid interpolates across banks. Thin canals can
disappear. The three existing OSM water polygons reach only 2.612 km
and remain unchanged. No bathymetry or new water geometry is generated.

## Rebuild

From the repository root, run the following commands. Set
`CHILL_REFS_CACHE_DIR` to reuse a local directory containing
`shanghai-hongqiao-height.npz` and `shanghai-hongqiao-gsw14.npz`.
For cached inputs use `uv run --offline tools/station-refs/gedtm30/bake.py --station shanghai-hongqiao --offline`
in place of the first command.

```sh
uv run tools/station-refs/gedtm30/bake.py --station shanghai-hongqiao
npm run assets:hashes
node scripts/generate-about-page.mjs
node_modules/.bin/vitest run --maxWorkers=1 src/__tests__/{hongqiaoTerrain,aboutPage}.test.ts
node_modules/.bin/vitest run src/__tests__/stationDistricts.test.ts -t shanghai-hongqiao
```
