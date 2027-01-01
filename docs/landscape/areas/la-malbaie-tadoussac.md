# Pointe-au-Pic to Tadoussac

[Track B, issue 611](https://github.com/orriduck/chill-window/issues/611) places the stop at nominal corridor km 616. The proposed rail alignment measures 73,481 m in UTM 19N (EPSG 32619). The town, shore and relief come from mapped data. The railway, station, bridge openings and fjord bore are design choices for the ride. There is no mapped railway at the landing for the scene tool to follow.

| Stop | Latitude | Longitude | Elevation | Travel bearing | Platform |
| --- | ---: | ---: | ---: | ---: | --- |
| La Malbaie (Pointe-au-Pic) | 47.6245188 | −70.1414497 | 7.3 m | 14.1° | left |
| Tadoussac | 48.142757 | −69.711420 | 23.1 m | 100.0° | right |

## Source and construction

The departure uses the [#937 anchor](https://github.com/orriduck/chill-window/pull/937) at `5cd2ef63f2380f801a0baaa2fb6b3bd940650fad`. The arrival follows a terrace east of École Saint-Joseph. The z14 Terrarium sample there is 23.05 m. [Rue des Pionniers](https://www.openstreetmap.org/way/33008079) runs inland of the stop. The street steps and granite walk reach its near curb. A timber footbridge connects the cedar pavilion and veranda to the island. Its underside clears the primary rail by 6.35 m. The island spans −7.08 to −1.68 m across the track frame.

The offline [Québec extract](https://download.geofabrik.de/north-america/canada/quebec.html) of 2026-12-26 supplies the roads, buildings, land cover and water polygons (© OpenStreetMap contributors, ODbL 1.0). [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) supply the 10 m alignment samples and the wider z12 relief every 100 m. Offline checks on 2027-01-01 intersected the projected line with these water polygons.

| Survey km | Features to inspect |
| --- | --- |
| 0–20 | The [St Lawrence estuary](https://www.openstreetmap.org/relation/2427871) touches the alignment at 0.592–1.003 and 2.676–3.787. Check both decks and continuity with the departure station. |
| 20–40 | Check the coast through Saint-Siméon and the Rivière Noire bridge at 34.27. |
| 40–60 | Check the covered section under Lac à Mailloux at 44.89 and the smaller lake at 57.93. |
| 60–73.481 | The last rock tunnel ends at 63.117. The subsea bore runs from 63.317 to 73.317. The [Saguenay](https://www.openstreetmap.org/relation/1563926) intersects at 67.855–69.570 and 71.579–71.740. [Lac de l’Anse à l’Eau](https://www.openstreetmap.org/way/105660023) crosses at 72.339–72.469 on a separate estimated 25 m shelf. |

The 240 m trench depth comes from the brief. The design rail reaches −272 m before profile smoothing. The north climb is about 7.1%, a steep compromise imposed by the short crossing. The two tidal polygons use the same sea datum. Distance fitting takes place at km 8–55 so the east portal remains 164 m before the stop.

## Rebuild and handoff

With the Québec extract, cached height tiles and both station kits available, use the standard bake lock for these steps.

```sh
leg=la-malbaie-tadoussac
profile="$TMPDIR/$leg.json.gz"
uv run tools/station-refs/saguenay.py "$profile"
node tools/station-refs/lib/railProfile.mjs "$leg" "$profile"
uv run tools/station-refs/rideways.py "$leg" "$profile"
node tools/station-refs/rebakeLeg.mjs "$leg" --profile "$profile" --extract quebec --steps crossings,roads,towns,scape
```

The generator also writes the Tadoussac station line. Use `writeRealTrackModule` with the station line files to refresh the delta tables. The first 10 km beyond Tadoussac are a straight design tangent for the unopened line. Replace that tangent with the Baie-Comeau alignment when connecting it. Preserve the anchors and bearings above.

The fitted ride spans 73,445 m. The preceding rock tunnel ends at ride km 63.081 and the subsea lining runs from 63.281 to 73.281. Its north end widens with the second track to clear the 8.76 m island spacing. The platform starts 24 m beyond the portal. The 71.3‰ peak grade exceeds the normal 45‰ screen. Even at a constant 45‰ the two slopes together could only descend about 225 m in 10 km with level endpoints. Treat this crossing as a fictional ride design. No engineering or bathymetric survey establishes clearance.

The forest cuts follow z14 terrain. The road shoulders at Boulevard De Comporté, Port-au-Saumon, Saint-Siméon and the Route 138 approach follow the mapped road bends. Their heights are relative to the nearby rail, with transitions into the coarser terrain. The bilingual platform board is an estimate based on Québec City. The [loading illustration](https://commons.wikimedia.org/wiki/File:Chapelle_et_H%C3%B4tel_de_Tadoussac.JPG) shows the actual chapel and hotel near the proposed stop. Nowisaod’s photograph and the painted adaptation are licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
