# Boston South terrain

From the repository root, with project dependencies installed, run the small island and harbour
chip first. It checks 13 × 13 nodes plus the station datum without writing a station asset.
The bake reads pinned inputs into ignored `.cache/boston118/` and writes only the Boston terrain JSON.
With an existing cache, `check` recomputes the entire grid offline and compares the file byte for byte.

```sh
uv run tools/station-refs/massgis/bake.py chip
uv run tools/station-refs/massgis/bake.py bake
uv run --offline tools/station-refs/massgis/bake.py check
CHILL_PACK_CACHE_DIR="$PWD/.cache/boston118/packs" npm run build
npx vitest run src/__tests__/track/
```

## Sources checked 2026-12-22

MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts EOTSS.
[Public domain and source credit](https://www.mass.gov/info-details/massgis-frequently-asked-questions).

* The [Latest and Best index](https://www.mass.gov/info-details/massgis-data-latest-and-best-quality-lidar-terrain-data-index)
  supplies the Central-Eastern Massachusetts [2021 bare-earth DEM](https://www.mass.gov/info-details/massgis-data-lidar-terrain-data).
  [The manifest](boston-south.tiles) pins northwest easting, northing, archive SHA-256 and basename
  under `2021_LIDAR/be_rasters/`. The 209 archives cover the disk, blend and filter support.
  Each 1.5 km tile contains 3000 × 3000 half-metre Float32 pixels, NoData −999999,
  NAD83(2011) / UTM 19N (EPSG:6348), NAVD88 metres with GEOID18.
* The [October 2023 lidar raster mask](https://s3.us-east-1.amazonaws.com/download.massgis.digital.mass.gov/shapefiles/state/Lidar_2013-2021_Raster_Mask.zip)
  has the same horizontal grid reference. Its ocean polygons follow lidar water-edge breaklines.
  Preserve their holes. Within 10 km, 230 nodes classified as bay by the older map are outside
  these polygons and 2,204 nodes classified otherwise are inside. Use the lidar shoreline for both.
  [December 2019 MassDEP HYDRO25K](https://www.mass.gov/info-details/massgis-data-massdep-hydrography-125000)
  supplies inland water only (codes 1 and 6, Massachusetts State Plane EPSG:26986).
* [OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright), 2026-12-16 station
  extract. Apply [alignDistrict](../lib/districts.mjs) to a fresh card. Way 27112672 centres
  the disk at 42.3502374973, −71.0559364384, bearing 20.321733° clockwise from north.
  Project the station tangent plane into UTM before sampling. Rows increase along, columns left.

## Coverage and water

These counts are 75 m **grid nodes**, not native pixels. The last two columns are subsets of the lidar OCEAN=1 mask.
All land and mapped inland-water centres have finite 2021 samples. No indexed 2021 centre was NoData.
Two 2013–14 Sandy IMG tiles are excluded, including a partial tile in the skirt.
No elevations from Sandy enter the grid.

| Band | Total | Land | Inland water | OCEAN=1 | No index | Sandy excluded |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0–5 km | 13,965 | 10,621 | 34 | 3,310 | 0 | 0 |
| 5–10 km | 41,904 | 29,879 | 576 | 11,449 | 1,024 | 399 |
| 10–11.5 km | 17,984 | 12,098 | 296 | 5,590 | 2,578 | 39 |
| Bilinear halo beyond 11.5 km | 1,368 | 941 | 25 | 402 | 164 | 30 |

The earlier 162-tile census inside 10 km included one Sandy tile. Its 40,880 valid outer-band
centres include 399 over that constant −2.1 m surface. This bake uses 40,481 finite 2021 centres
in that band and allows a missing centre only inside the lidar ocean mask.

Use 10 m dry-block means and bilinearly sampled 30 m and 70 m windows, blending between 2 and
5 km. If a dry centre's filter touches water or missing pixels, keep the native centre to avoid
averaging across the shoreline. Keep inland-water pixels at their source level. The lidar OCEAN=1 mask includes
impounded water. Applying one sea level to the entire mask lowers the Charles River by about
1.6 m. Across the disk and halo, retain 16,497 finite samples on repeated, hydro-flattened
levels (at least four identical native heights). Assign the other 20 isolated hits the nearest
supported level. For the 4,234 unavailable offshore centres only, use the observed harbour
median −1.6269 m NAVD88 as a surface estimate. **Depth and tidal stage are unknown.** No
water height represents bare earth or a measured seabed.

Subtract the unrounded 3.9088104 m stop sample and encode signed little-endian decimetres.
The 309 × 309 grid includes the 10–11.5 km fade and an interpolation halo. Unused corners are
zero padding. StationPanorama uses the same terrain from 0.5 to 10 km. Keep the existing
playable track, rail bed, 2.1–2.8 km terrace transition and inner water sheets.

## Water in the station pack

The existing 2 km centre filter selects three inner water areas whose vertices reach 1.68 km.
Their vertices sit 2 cm above the rendered ground. The straight triangles can still intersect
the non-planar terrain between those vertices. This inner geometry is unchanged.

The global water plane at game y = 0 cannot cover the outer harbour. The stop rail is at
y = 10.8 m, local ground at 10.4 m and the quantized harbour offset is −5.5 m. Place a
separate sheet 2 cm above this reference at y = 4.92 m. The Charles reach near station
(along, left) = (−934, 3047) m uses +0.01 m NAVD88 and renders at y = 6.52 m.

Clip the lidar mask to 2.1–10 km, leaving a small rounding margin at both ends. Simplify
at 1.5 m and snap to decimetres. The mask retains 11 components and nine holes. Nearest
wet grid nodes partition the interior by elevation. Constrained triangles preserve the
coast and islands independently of the 75 m grid. Stream these triangles with the kit and
reuse its water material. A 25 m cover mask keeps trees off the sheets.

The mesh covers about 80.15 km² before terrain occlusion. Of 14,277 mapped water nodes
in the annulus, 15 fall outside the mesh. Four other nodes fall inside. All differences
are within 1 m of the original coastline or the radial cuts. Narrow channels can be hidden
by terrain interpolation, especially around banks, the track and the terrace. No new sheet
bridges the protected core or extends into the outer fade.
