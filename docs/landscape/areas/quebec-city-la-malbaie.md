# Gare du Palais to La Malbaie

The [operator’s La Malbaie stop](https://traindecharlevoix.com/les-gares/la-malbaie/) is on chemin du Havre in Pointe-au-Pic. The train stops beside the waterfront at 47.624519, −70.141450, several kilometres south of the town centre. The [published service](https://traindecharlevoix.com/en/schedule/) starts at Chute-Montmorency. The game adds a connection from central Québec City.

## Rail survey

| Metres from the platform | Source and treatment |
| --- | --- |
| 0–1,199 | The incoming and departing paths share the Gare du Palais anchor on way 510228036. From the 34 m buffer reversal, the eastbound train crosses the Saint-Charles and takes the Bridge subdivision crossover and five yard ways. |
| 1,199–10,073 | The game restores the disused track through Beauport, including OSM ways 1589914633 and 40762134. |
| 10,073–137,129 | The Charlevoix subdivision follows the north shore through Sainte-Anne-de-Beaupré, Le Massif, Baie-Saint-Paul and Saint-Irénée to way 104903877. The disused continuation toward Clermont only supplies station scenery. |

Use the [Geofabrik Québec extract](https://download.geofabrik.de/north-america/canada/quebec.html) dated 2026-12-26, © OpenStreetMap contributors, ODbL 1.0. Export railway=rail and railway=disused as GeoJSON sequences with way IDs. Run `uv run tools/station-refs/charlevoix.py rail.geojsonl profile.json.gz` to sample terrain and calculate bends every 20 m with a Gaussian filter of σ = 40 m. The profile uses [Terrarium elevation tiles](https://registry.opendata.aws/terrain-tiles/) for relative relief. A DEM can include cliff faces above a tunnel.

Run `npm run refs:stations -- track --only quebec-city --terminus quebec-city` separately from `npm run refs:stations -- track --only la-malbaie`. The city yard link is for the outbound trace only. Run `node tools/station-refs/rebakeLeg.mjs quebec-city-la-malbaie --profile profile.json.gz --extract quebec.osm.pbf --buildings-supplement overture`. For the tidal cover, retain complete multipolygon relations 2426031 and 2427871 with an osmium smart extract before running `legscape.py`. A narrow complete-ways crop alone loses the river. The 1 cm reference level represents the sea datum. It is independent of tide and weather.

The yard and the coastal line use different scales of smoothing. The OSM yard fit preserves the incoming Québec track and the existing crossover. The departure uses a constrained fit of the opposing bends around the Saint-Charles. The greatest discrepancy remains within the first kilometre where the shared crossover and minimum radius constrain the curve. The track generator runs `charlevoixFit.py` with `uv` after the standard settling pass. At Pointe-au-Pic the 8 m station table uses a 0.00005 per square metre steering rate cap to keep the S curves smooth after interpolation. This leaves the 20 m open-line curvature samples unchanged.

## Streets and relief

A graded approach follows the raised roadway beside the km 8.2 overpass. The inner edge of Boulevard Sainte-Anne clears the double track near km 9.2. Avenue Royale passes under the road deck near km 36. Graded roadside strips follow the hillside streets in Baie-Saint-Paul and Saint-Irénée. They estimate the benches where the height tiles span both a cutting and the hill above. Check the remaining street gaps and steep slopes against survey elevations before acceptance.

## Waterfront

The kit uses OSM streets, parking, paths, greens, trees and shoreline, with [Overture buildings](https://docs.overturemaps.org/guides/buildings/) 2026-12-16.0 for unmapped footprints. Both the coastline and the estuary relation cover the same water. The kit uses the relation once. The river height below the Clermont rail crossing is an estimate to clear the coarse bluff samples.

OSM way 300631156 and the [August 2024 platform view](https://commons.wikimedia.org/wiki/File:25.08.24_La_Malbaie_2195_and_2198_(54057020474).jpg) give the long pavilion, braced timber canopy and roof silhouette. Vertical dimensions are estimates. The hall stands on the river side. The player platform uses the game's existing left-hand boarding side and two-track envelope in place of the single real platform. The approaches of OSM ways 41167790, 41167952 and 41168327 move clear of this wider platform. The crossing south of the platform connects the two walks. The end-wall joinery and doors are inferred from the long elevation. The Manoir Richelieu bluff uses mapped massing and terrain. The hotel has no custom façade. Run `farskyline.py la-malbaie 47.6245188 -70.1414497` after rebuilding the kit to restore the distant ridges out to 60 km.

## Inspection windows

The 5 km wide corridor is split into seven passes. Inspect half a kilometre beyond the end of each adjoining window.
| Segment ID | Range (km) | Length (km) | Inspect (km) | Owned Stations | Arrival Seam |
| --- | --- | ---: | --- | --- | --- |
| `quebec-city-la-malbaie-s01` | 0.00–20.00 | 20.00 | 0.00–20.50 | `quebec-city` | — |
| `quebec-city-la-malbaie-s02` | 20.00–40.00 | 20.00 | 19.50–40.50 | — | — |
| `quebec-city-la-malbaie-s03` | 40.00–60.00 | 20.00 | 39.50–60.50 | — | — |
| `quebec-city-la-malbaie-s04` | 60.00–80.00 | 20.00 | 59.50–80.50 | — | — |
| `quebec-city-la-malbaie-s05` | 80.00–100.00 | 20.00 | 79.50–100.50 | — | — |
| `quebec-city-la-malbaie-s06` | 100.00–120.00 | 20.00 | 99.50–120.50 | — | — |
| `quebec-city-la-malbaie-s07` | 120.00–137.13 | 17.13 | 119.50–137.13 | `la-malbaie` | — |
