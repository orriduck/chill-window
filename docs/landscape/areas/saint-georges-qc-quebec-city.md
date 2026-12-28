# Saint-Georges to Gare du Palais

The train descends the Chaudière valley through Vallée-Jonction and Sainte-Marie, passes Charny in Lévis, crosses the St Lawrence on the Pont de Québec and enters the city by Sainte-Foy. The rail trace measures 116,159 m in UTM 19N. The 99 km planning figure in issue #611 preceded tracing the approaches. The route is continuous in the game. It includes proposed works and does not describe a current VIA service.

## Route and evidence

| Survey metres | Alignment |
| --- | --- |
| 0–3,516 | Proposed connector. A cubic curve starts at the inherited platform (46.10912, −70.66786) and joins the mapped right of way at 46.1330224, −70.6902918. |
| 3,516–39,999 | Proposed restoration of the Québec Central alignment including the railway trail. A 13 m join connects OSM ways 99966310 and 697213543. Grade crossings on the restored stretch are inferred at intersections with mapped public roads. |
| 39,999–94,527 | Mapped rail including construction and the Charny yard. The game smooths the short track change there. |
| 94,527–95,515 | Pont de Québec, way 25734029. The measured deck differs by one metre from the published 987 m overall length. |
| 95,515–116,159 | VIA approach to covered track 510228036. The game stops 32 m before the buffers, 132 m back from the headhouse centre. |

The [local report on reuse of the railway](https://www.enbeauce.com/actualites/municipal/449518/piste-cyclable-saint-georges-recommande-l-ancienne-voie-ferree) and [Vallée-Jonction railway history](https://grandquebec.com/chaudiere-appalaches/centre-ferroviaire/) inform the restoration. [Infrastructure Canada](https://www.canada.ca/en/housing-infrastructure-communities/news/2024/05/backgrounder-did-you-know-that-the-quebec-bridge-by-numbers.html) gives the 549 m main span and 195 m suspended span. The [federal bridge history](https://www.canada.ca/en/housing-infrastructure-communities/news/2024/11/the-government-of-canada-confirms-the-acquisition-of-the-quebec-bridge.html) distinguishes completion in 1917 from opening in 1919.

## Station and streets

The atlas pin is 46.8174, −71.2138 at 12 m. The platform frame follows the covered track at 46.8187093, −71.2144405, bearing 164.2°. Two modelled tracks flank a single island under the shed. Passengers step directly onto a level concourse between the buffers and the diverging wings of the truncated Y. The street entrance faces away from the tracks.

Gilbert Bochenek’s [street elevation](https://commons.wikimedia.org/wiki/File:GarePalaisQuebec.JPG) guides the seven tall lights, corbelled towers, limestone bands, copper standing seams and triangular dormers. The roof has raised metal ribs, snow rails and a ridge crest. The renderer adds patina, joint shading and relief in local metres. The entrance apron steps down from the concourse to the angled street edge, with a central ramp, benches, planters and triple-globe lamps. The paving layout and bilingual sign are game adaptations.

The kit retains the source survey. Thirteen approach ways are omitted from the rendered track, including four yard tracks that intersect the bank about 950 m before the stop. The outward curve ramps in over 100 m after the crossover. The elevated Autoroute Dufferin-Montmorency needs extra clearance over the curved terminal approach. The vertical allowances are game dimensions. The Pont de Québec roadway and truss are part of one model, with track laid by the track tool. The Boulevard Champlain, Henri-IV and Charest approaches leave room for parallel streets under their decks. Esri World Imagery was consulted for visual comparison only.

The water crossing format stores half-width in quarter metres in a single byte. The St Lawrence is modelled at 360 m half-width, beyond that field’s 63.75 m limit. Where this saturated crossing falls on a span wider than the mapped channel, the river mesh uses the full channel geometry and a single level from the deck profile. At Pont de Québec the estimated water level is 47.8 m below the track. This is an approximation for scenery and does not model tides.

### Approaches and forecourt

The yard paving ends in the incoming frame. At the reversal the outgoing normal had swapped the two edges of the strip between 32 and 34 m, twisting it across the tracks. The shed columns outside the central island now reach below the yard surface.

The entrance paving follows the oblique near edge of the mapped street. The ramp cheeks close down to the foundation, and the bollards stand behind the lowered curb. The Saint-Charles and Saint Lawrence polygons share a quay elevation at the railway truss. The station apron is 0.40 m below the rail. The water mesh starts 2 cm above it before the renderer lowers the water inside the quay.

The channel width at Pont de Québec is an estimate from the two mapped banks and [Esri World Imagery](https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer), checked visually on 2026-12-27. It leaves the riverside streets on land. The valley cut tapers laterally outside the truss. Local road grades ease the approaches at the waterfront, the ramp north of the bridge, Henri-IV and Charest. They interpolate relative heights from adjoining road surfaces and do not change the rail profile.

## Inputs and rebuild

Checked 2026-12-27. [Geofabrik Québec](https://download.geofabrik.de/north-america/canada/quebec.html), 2026-12-26, © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). [Overture Maps buildings](https://docs.overturemaps.org/guides/buildings/), 2026-12-16.0, ODbL 1.0, supplements footprints and missing heights. Preserve authored height and building:levels. AWS Terrain Tiles Terrarium heights estimate relative relief across the leg. Track samples use a 10 m interval and a maximum grade of 18‰. The grid cannot resolve individual bridge decks. The river cuts and the station water levels are approximations.

Use osmium to cut complete ways in −71.45,46.05,−70.58,46.94. Export railway and abandoned:railway linestrings with type and ID attributes into ways.geojsonl. Run the following from the repository root with the extract and scratch inputs in the current directory.

```sh
leg=saint-georges-qc-quebec-city
uv run tools/station-refs/quebec.py ways.geojsonl profile.json.gz
node tools/station-refs/lib/railProfile.mjs "$leg" profile.json.gz
uv run tools/station-refs/rideways.py "$leg" profile.json.gz
node tools/station-refs/rebakeLeg.mjs "$leg" --profile profile.json.gz --extract quebec.osm.pbf --steps crossings,roads,towns,scape --buildings-supplement overture --overture-release 2026-12-16.0
node tools/asset-studio/build-station-hero.mjs --only quebec-city
node tools/asset-studio/build-leg-landmarks.mjs --leg "$leg"
uv run tools/asset-studio/build-quebec-leg-textures.py
```
