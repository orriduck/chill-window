# Six station districts from the lounge window

Local comparison on 2026-12-21 against [the merged #459 build](https://github.com/orriduck/chill-window/commit/19640748b07e25ca7a7f2913874ac5d621f41a93). The clips show the baseline on the left and the new district on the right. Each still shows the same pair from top to bottom. These files are review evidence outside the published site.

## Where to look

| Line through the pilot | Window evidence | Visible change and limits |
| --- | --- | --- |
| Basel SBB → Zürich HB → Sargans | [Ride](zurich.mp4) · [Still](zurich.webp) | On the north side of the throat, the four Zollstrasse blocks keep their footprints. Glazing, reveals and horizontal bands now distinguish the Gleisarena from the adjacent residential fronts. |
| Providence → Boston South → Portland ME | [Ride](boston.mp4) · [Still](boston.webp) · [Departure](boston-tower.webp) | Downtown blocks and street trees line the approach. The departure angle shows the horizontal strips of One Financial Center. The existing playable headhouse can mask the street at the stop. |
| Poughkeepsie → New York Penn → New Haven Union | [Ride](ny.mp4) · [Still](ny.webp) | Midtown blocks, trees and a stepped New Yorker volume occupy the surface district. Foreground buildings and the window frame conceal much of the crown. The game crosses above ground. Real Penn has underground platforms, so this view is a geographic interpretation. |
| Hangzhou East → Shanghai Hongqiao → Suzhou North | [Ride](shanghai.mp4) · [Still](shanghai.webp) | The west entrance returns, transit centre and Cordis hotel share the mapped station frame. The terminal has straight eaves. Near-building and tree coverage here is particularly sparse. |
| Tianjin South → Beijing South → Tangshan | [Ride](beijing.mp4) · [Still](beijing.webp) | The curved curtain wall and sloping soffit follow the oval terminal perimeter. The smaller three-storey block is on the approach. Both Chinese halls retain an opening for the playable line, with no reconstructed full spans. |
| Lille Europe → Paris Gare de Lyon → Sens | [Ride](paris.mp4) · [Still](paris.webp) | The adjacent blocks replace a wooded platform backdrop. The tower has four dials and a stepped slate roof. The platform canopy and window crop obscure the clock from much of this ride. |

## Window scorecard

Only the lounge passenger view was sampled. The existing dynamic shot pack also visits other cameras, so this is a window comparison with [frame intervals and pack hashes](measurements.json). It does not establish full landscape acceptance, cold entry, mobile performance or online readiness.

| Pilot | Offset m / seat / yaw° / pitch° | FPS before → after | p95 ms | Max ms | Hitches | New clip travel m | Pack gzip KB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Zürich | -104 / 1 / 269 / 4 | 45 → 45 | 33.4 → 33.4 | 33.5 → 33.4 | 0 → 0 | 68.69 | 1348 |
| Boston | -120 / 0 / 25 / 7 | 45 → 45 | 33.4 → 33.4 | 33.4 → 33.4 | 0 → 0 | 68.51 | 358 |
| New York | -495 / 0 / 25 / 8 | 45 → 45 | 33.4 → 33.4 | 33.4 → 33.4 | 0 → 0 | 83.33 | 412 |
| Shanghai | -178 / 0 / 25 / 3 | 45 → 45 | 33.4 → 33.4 | 33.4 → 33.4 | 0 → 0 | 68.51 | 162 |
| Beijing | 198 / 1 / 269 / 4 | 44.75 → 45 | 33.4 → 33.4 | 33.4 → 33.4 | 0 → 0 | 83.38 | 195 |
| Paris | -260 / 1 / 280 / 5 | 45 → 45 | 33.4 → 33.4 | 33.4 → 33.4 | 0 → 0 | 76 | 459 |

All six near rings stayed fully revealed in the candidate clips. The visual review found no obvious flash or disappearance and return in these windows. The station masks, train passing and canopy occlusions remain visible. The raw controls and frame deltas are in the linked JSON. The recording and timing runs were separate.

The 21 scoped tests cover pack loading, district geometry, raised roof undersides, and the approach envelope for mapped buildings over 10.5 km either side of each new station. All 38 packs passed the file, format, source and size checks. The 32 unrelated packs retained their hashes. The district compiler reproduced all five committed kit files byte for byte.

Same Apple M1 Max, headless Chrome WebGPU, 1200 × 750 at DPR 1, ordinary muted entry, lounge, curtains and lamps off, terrain seed 20261213, clear dry June 21 at 14.5 local solar hours. The playback used the existing motion controller after a controlled jump to one station offset on the second circuit. The displayed offset is measured at the locomotive. The camera rides in the coach. One 5 s unrecorded pass per version follows a 380 ms lead-in. The frame summary uses the rendered deltas from `scripts/lib/frameStability.mjs` with hitches above 50 ms. Compare against the same segment on the same machine. No minimum FPS was applied.

The separate 5 s canvas recordings start at the same offsets and preserve natural train movement. The video omits the DOM overlay. Each side has its own clock, so positions can differ slightly. At each animation callback the probe checked forward distance, pack state, reveal and near-ring triangle count. These distinguish an unloaded district from a passing column or train. They cannot rule out every subpixel shimmer or a distant LOD transition outside the clips. The close detail stays in the parent's baked A mesh and uses the existing visibility rules. The comparison does not force an alternate LOD.

## Ground truth and decisions

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Inputs are the committed [station cards and massing](../../osm/) from December 14 (Paris) and December 16 (other cities), 2026. Rebuild with `npm run refs:stations -- kit --only paris-gare-de-lyon,boston-south,new-york-penn,shanghai-hongqiao,beijing-south` then `npm run build`. The standard kit writer and terrain writer use the same frame. The default trip, tracks, headhouses and platform assets stay in place. Selected mapped facades are authored in metres and baked into pack v2. No images, third-party models, tiles or code from reference projects are redistributed.

| Station frame (lat, lon) | Cartography, photograph or architectural reference | Interpretation |
| --- | --- | --- |
| Zürich 47.378101, 8.539364 | [Aerial](https://commons.wikimedia.org/wiki/File:Aerial_photograph_of_Z%C3%BCrich_05.jpg) · [PORR](https://www.porr.ch/projekte/detail/gleisarena-zuerich) · [EBP](https://www.ebp.global/ch-de/projekte/gleistribune-zurich-zollstrasse-fassadenplanung-und-umsetzung) | OSM ways 637954773–6, rail-facing relief only. Six and seven levels on the offices. Bay spacing is inferred. |
| Boston 42.350237, −71.055936 | [Track](https://www.openstreetmap.org/way/27112672) · [One Financial Center](https://www.openstreetmap.org/way/29614632) · [SAH](https://sah-archipedia.org/buildings/MA-01-FD25) · [Boston Planning photograph](https://www.bostonplans.org/getattachment/ea6116aa-6ded-49d7-903b-448942e1b4ad#page=31) | The route-table point lies west of the station. Recenter the whole district on the rail midpoint. Use 46 bands over the tagged 180 m. |
| New York 40.750238, −73.992811 | [Aerial](https://commons.wikimedia.org/wiki/File:NYC_Penn_Station_aerial_vc.jpg) · [New Yorker](https://www.openstreetmap.org/way/265258287) | Massing estimate 128 m, designed setbacks. Omit the unrelated Herald Square subway entry from surface station geometry. |
| Shanghai 31.195978, 121.316200 | [Station](https://www.openstreetmap.org/way/70364443) · [North side](https://commons.wikimedia.org/wiki/File:Shanghai_Hongqiao_Railway_Station_north_side.JPG) · [West bus stop](https://commons.wikimedia.org/wiki/File:201805_Shanghai_Hongqiao_West_Bus_Stop.jpg) | Ways 392964430 and 523612452. The 20 m eave and 40 m hotel are visual estimates. Only three mapped non-station near buildings survive the source filters, with no individual street-tree points. |
| Beijing 39.863483, 116.372399 | [Station](https://www.openstreetmap.org/way/43045237) · [Farrells](https://farrells.com/project-details/beijing-south-railway-station) · [Approach](https://www.openstreetmap.org/way/520617018) | Mapped oval and approach footprint. The eave profile, supports, finishes and taper are inferred from the reference. |
| Paris 48.844319, 2.374972 | [Rail](https://www.openstreetmap.org/way/116046787) · [Tower](https://www.openstreetmap.org/way/115948339) · [SNCF](https://www.garesetconnexions.sncf/sites/default/files/field_files/2015-01/journeesdupatrimoine.pdf#page=2) · [Paris 12](https://mairie12.paris.fr/pages/la-gare-de-lyon-gare-cathedrale-18208) | Rail midpoint, 67 m tower, four 6.5 m dials. Roof courses and fixed hands are design decisions. |

The five new districts include mapped roads, water, green areas, individual trees where available, nearby building outlines, selected massing and distant landmarks. Keep all first-row massing within 850 m, taller volumes and the rail corridor farther out. Building heights use source estimates where surveyed values are unavailable. Palette and facade details are interpretations. Boston and Paris drop far tiles and angular building bins tied to the previous origin. Their terrain horizon remains an approximation from that observation. [AWS Terrarium](https://registry.opendata.aws/terrain-tiles/) ([attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)) supplies the relative terrain on a 121 × 121 grid at 150 m spacing. The existing flat station terrace and slope shading remain. No certified bare-earth survey or new lidar is claimed.

The [roadmap](https://github.com/orriduck/chill-window/issues/204), [real-scene workflow](https://github.com/2606360985/repinsky-gamedev-skills/tree/main/blender-realscene) and [campus map](https://github.com/FallmanGone/thu-living-map) informed the separation of map geometry, metric details and sightline checks. The linked X post could not be verified independently. Photographs served as visual references only.

## Follow-up on the first CI run

[Run 50971451784](https://github.com/orriduck/chill-window/actions/runs/50971451784/job/157357585251) had three failures. After merging main at `5378e4bc`, the about generator changed only the count of attributed kits from 33 to 38. Two headless comparisons at the fixed audit seed isolated the Shanghai assumptions.

- At the Hongqiao approach 1,500 m before the stop, main had 226 distant procedural houses. With the district, the sampled house sites sit at 11.2–13.1 m, above the 5 m water-town limit. The test checks for empty pools there and retains the >100 distant-house check on the same canal stretch as the foreground sample. Over three 140 m steps, all 39 near instances were found in their matching far variants with unchanged transforms.
- At the original station centre the bare rig masked the forest without registering any park polygons. Loading the actual district and DEM gave 89 green areas and 432 checked trees, with zero floating or outside terrain. No near-tier canopy fell within the centre clearance sample. A separate point 3,500 m inbound had 4,120 checked trees and 14.5 m minimum sampled clearance.

The three failing cases and TypeScript passed locally. These probes exercise geometry and placement. The films, pack checks and 21 earlier tests above remain evidence for the original six-city change. No camera runs were repeated for this test and attribution correction.
