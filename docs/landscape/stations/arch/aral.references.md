# Aral Tengizi — reference and uncertainty record

Checked 2026-12-21. The hero represents the hall opened in September 2026, not the superseded historic station or a regional template relabeled as Aral.

| Source | Identity / location evidence | Rights and use |
| --- | --- | --- |
| [KTZ press service, 18 September 2026](https://railways.kz/ru/news2026/v-kyzylordinskoj-oblasti-zavershena-rekonstrukciya-treh-zhelezno/) | Article explicitly identifies Aral Tengizi among three reconstructed stations. Its Aral exterior image reads «АРАЛ ТЕҢІЗІ ВОКЗАЛЫ»; adjacent photographs show the tall-window waiting hall. Other images on this same article show Toretam and Zhosaly and were not used as Aral architecture. | © Kazakhstan Temir Zholy; no open image license established. Linked/viewed as factual architectural reference only. No photo pixels, texture, logo raster or source image are distributed in this repository/model. |
| [Kyzylorda regional government, news 1294371](https://www.gov.kz/org/kyzylorda/press/news/details/1294371?lang=en) | Official opening article; labeled new Aral Tengizi building behind the characteristic boat monument and the station square. The caption/site identity, roof lettering and setting corroborate the KTZ exterior. | Government page footer states all rights reserved; no open image license claimed. Private reference only, no embedded image. |
| [OSM way 220451653](https://www.openstreetmap.org/way/220451653), cached Geofabrik Kazakhstan, 2026-12-19 | Mapped `building=train_station` adjoining station node 1802312886. Anchored near 46.8009° N, 61.6751° E, right of the unchanged snapped track frame. Footprint bounds: along −25.2..+23.1 m, left −41.8..−26.7 m. | © OpenStreetMap contributors, ODbL 1.0. Derived geometry and attribution retained. Footprint may describe the former envelope and is not presented as a new-building survey. |

KTZ exterior image: [official photograph](https://railways.kz/media/filer_public_thumbnails/filer_public/e2/d5/e2d5ce70-7239-491a-91f1-6a830193fa5d/whatsapp_image_2026-09-18_at_122801.jpeg__1280.0x720.0_q85_subsampling-2.jpg). Interior: [official hall photograph](https://railways.kz/media/filer_public_thumbnails/filer_public/e5/fc/e5fc2e58-dddf-42d7-9f12-323d4454b5e1/whatsapp_image_2026-09-18_at_122804.jpeg__1280.0x720.0_q85_subsampling-2.jpg). Government photograph: [official square view](https://www.gov.kz/uploads/2026/9/18/4f43f3c04fa5e6166d7354e7202c865188b977d180818391bf046d0b16068a6f_original.239463.jpg).

Observed form: low flat cornice and parapet; pale repeated vertical piers; narrow tall dark glazing; dark base; blue roofline lettering; one open waiting hall with tall glazing. These features drive the station-specific Blender script. No historic mansard, clerestory monitor, platform canopy or elevator kiosk is inferred from regional templates.

| Dimension / detail | Model choice and evidence status |
| --- | --- |
| Ground anchor / axis | Existing OSM snapped frame, 97.7°. No `STOP_ALONG_M`, route coordinate or rail trace changes in this follow-up. |
| Facade length | 47.4 m inside the mapped 48.3 m envelope. Estimate from dated OSM footprint, not an independently measured new facade. |
| Building depth | 13 m inside the mapped envelope. Estimated; the official photograph does not establish the rear extent. |
| Roof height | 9.6 m relative to railhead; inferred from the facade width-to-height ratio and people/window scale. Not an OSM height tag or measured survey. |
| Bay rhythm | 16 bays across the width, approximately counted from partly obscured exterior photographs. End and rear elevations are conservative inferred continuations, informed by the hall photographs. |
| Openings and entry | Pier sections, door divisions and step/riser dimensions are model estimates from partly obscured photos, not measured details. The common platform/floor datum remains 0.96 m. |
| Building area | KTZ reports 439.8 m²; the OSM polygon reports 699 m². Floor area, outline area and reconstruction epoch differ. The model does not claim either as its surveyed footprint. |
| Platforms | Two mapped features. The player platform follows the existing game Track 1/2 clearance convention at y=0.96 m and ends before Track 2's east return. This is a documented gameplay adaptation; real platform height and width are not surveyed. |
| Signs / clock / benches | Existing KTZ gameplay furniture convention and runtime materials. Freestanding supports replace unsupported hanging canopy hardware. Inventory and exact furniture positions are designed, not claimed as photo observations. |
| Materials | Shared stone/concrete, dark window, steel and asphalt names; sRGB vertex colors. No new texture images. Finish colors are photo-derived estimates under unknown light. |

Rejected search hit: [20231216 Aral Railway Station 01.jpg](https://commons.wikimedia.org/wiki/File:20231216_Aral_Railway_Station_01.jpg) is geotagged 40.551514° N, 81.204736° E in China. Its CC BY-SA license does not make it evidence for Kazakhstan's Aral Tengizi.

Private source snapshots, per-image URLs, model audit and before/after renders are retained in the Item 105 follow-up evidence directory. Photo-based exterior identification is established; metric fidelity of inferred dimensions remains a limitation.

## Narrow correction after independent review, 2026-12-21

The same KTZ September 2026 city facade shows a flat projecting entrance porch, two outer piers and a broad upper fascia. The earlier hero omitted the porch and made this band too thin. The correction keeps the 9.6 m estimated roof and fixed track frame: the fascia spans y=7.85–9.6 m; the city porch is estimated at 10.2 m along the facade, 3.3 m projection, soffit 4.25 m and roof top 4.7 m. Concealed faces, pier sections and access steps remain estimates. No trackside canopy, decoration or additional surveyed claim was added. A separate porch exclusion keeps the neighboring building outside the old headhouse box intact.

Actual runtime binding replaces exported materials. The earlier `steel_brushed` title and `glass_canopy` pane role ignored `COLOR_0`, despite its presence in the GLB. The title now uses the existing `concrete_arch` role that consumes vertex color. The pale canopy panes are removed to expose the existing opaque `iron_dark` backer, whose fixed runtime color is #2d343d. This approximates the observed dark window slots; it does not establish measured glazing reflectance, a transparent interior or vertex-colored glass. Shared material definitions are unchanged. Decoded accessor values and actual live bound materials/renders are recorded in the correction evidence rather than inferring appearance from material names.
