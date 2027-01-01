# Tadoussac to Baie-Comeau

Issue #611, segment 1, stop 8. The route plan puts the port at corridor km 798. Distances here start at the Tadoussac platform and follow the 183.252 km projected alignment in UTM 19N (EPSG 32619).

| Stop | Latitude | Longitude | Platform elevation | Forward bearing |
| --- | ---: | ---: | ---: | ---: |
| Tadoussac, provisional | 48.142757 | -69.711420 | 23.1 m | 100° |
| Baie-Comeau | 49.2249801 | -68.1492016 | 21.4 m | 88.7° |

## Alignment and shoreline

The first 177.559 km are a proposed passenger connection. Route 138 gives the broad alignment past Les Escoumins and Forestville. Smoothing the mapped road and moving the reference path about 125 m inland lets the railway cross headlands and inlets. The longitudinal grade uses [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) with an 18‰ design limit and level platforms. The cut depths, fills, bridge openings and coastal cliffs are estimates. Inspect the long tidal crossing at km 64.14–67.90 and the Manicouagan approaches in particular.

The last 5.693 km follow the [port branch](https://www.openstreetmap.org/way/320431825) to the east end of [way 612299865](https://www.openstreetmap.org/way/612299865), where it meets way 80394580. The freight and ferry context comes from [SOPOR](https://sopor.ca/nos-installations/). The DEM at the rail join gives 21.4 m, below the initial 35 m estimate. The local track tangent sets the boarding direction.

The estuary is the sea-facing polygon of the clipped coastline. Its surface is 23.1 m below the western platform. Inland cover comes from mapped forest, rock, scrub, water and settlements. Eastbound, look right across the St. Lawrence and left for the boreal slopes. The source is the [Québec extract](https://download.geofabrik.de/north-america/canada/quebec.html), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Sources checked 2027-01-01.

## Port stop

The passenger pavilion is a design proposal on the north side of the industrial line. A 229 m platform meets a level stone apron, brick waiting room, glazed lookout and storm canopy. The platform begins 1.68 m from track centre and the building begins 9 m away. South of the track, the Cartier junction and Maisonneuve bridge approaches share endpoints in the road registration file. The port spur eases to a tangent where its short surveyed trace ends.

## Regeneration

Use a fresh working directory in `$D` and the Québec PBF in `$QC`. The station road generator also reads the adjoining Tadoussac station survey. Run from the repository root with the normal station bake lock. The profile uses cached Terrarium tiles.

```sh
leg=tadoussac-baie-comeau
export CHILL_REFS_CACHE_DIR="$D/cache"
osmium extract -b -69.91,48.0,-67.98,49.38 "$QC" -o "$D/shore.osm.pbf"
osmium tags-filter "$D/shore.osm.pbf" w/ref=138 w/railway=rail w/natural=coastline w/route=ferry -o "$D/ways.osm.pbf"
osmium export "$D/ways.osm.pbf" --geometry-types=linestring -a id -f geojsonseq -o "$D/ways.geojsonl"
osmium tags-filter "$D/shore.osm.pbf" a/natural=water w/waterway=river -o "$D/water.osm.pbf"
osmium export "$D/water.osm.pbf" -f geojsonseq -o "$D/water.geojsonl"
uv run tools/station-refs/coteNord.py "$D"
node tools/station-refs/lib/railProfile.mjs "$leg" "$D/profile.json.gz"
uv run tools/station-refs/rideways.py "$leg" "$D/profile.json.gz"
node tools/station-refs/rebakeLeg.mjs "$leg" --profile "$D/profile.json.gz" --extract "$D/shore.osm.pbf" --steps crossings,roads,towns,scape
cat "$D/sea.geojsonl" >> "$CHILL_REFS_CACHE_DIR/legs/$leg/cover.geojsonl"
node tools/station-refs/rebakeLeg.mjs "$leg" --profile "$D/profile.json.gz" --extract "$D/shore.osm.pbf" --steps scape --keep
```

## Integration

Join the temporary two-stop section to the western route after the Tadoussac change lands. Reconcile the next leg's origin with the port join, then regenerate the station numbers and manifests. The loading portrait needs a clean, licensed photograph, framing and attribution. Full-leg fault comparison, moving passenger views, grade and road continuity, lighting, performance and independent review remain open.
