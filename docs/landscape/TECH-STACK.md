# Landscape rendering tech stack

One section per technique: what it is, where it comes from and under which licence, what it costs (measured), what it
bought (scorer delta), and the decision. Scores come from `npm run score:landscape`
([landscape-acceptance skill](../../.agents/skills/landscape-acceptance/SKILL.md)).

## Station facades: one TSL material with interior mapping

**Technique.** All station-kit buildings (rings A to D, every station) share one `MeshStandardNodeMaterial` in
[`StationKitMaterials.ts`](../../src/world/stations/StationKitMaterials.ts). It draws the facade detail in the fragment
shader, with no extra triangles:

- window grid sized by storey height and bay width (16 style seeds from the tint alpha byte);
- window recess by parallax: the view ray meets the glass plane 0.26 m behind the wall, so the jambs, head and sill
  reveal show at a slant; frames, mullions, transoms and stone sills;
- floor bands, a cornice under the eave, a darker plinth, ground-floor shopfronts with large glazing and a coloured
  fascia band (the new per-vertex `span` attribute gives each wall its street level and eave);
- weathering: vertical streaks, grime under each sill and a darker base, from the shared noise LUT
  ([`tslNoise.ts`](../../src/core/tslNoise.ts));
- interior mapping behind each pane: a box room ray-cast per window, faces sampled from a 512 × 512 procedural room
  atlas ([`facadeInteriorAtlas.ts`](../../src/world/stations/facadeInteriorAtlas.ts), 4 room types × back wall, side
  wall, floor, ceiling); room type, lit or dark, blinds and pane tilt are picked per window by hash; a Fresnel sky
  reflection sits on top of the glass;
- roofs: clay tile or slate courses with per-tile colour jitter and a course normal on pitched roofs; gravel grain and
  patches on flat roofs;
- curtain-wall (glass) buildings use the same path with full-height panes and spandrels.

Normal and roughness both sample the noise LUT and carry the reveal, band, cornice and sill tilts, so the material audit
counts every facade triangle as textured.

**Sources and licence.** Interior mapping: Joost van Dongen, "Interior Mapping: A new technique for rendering realistic
buildings", CGI 2008 ([paper](https://www.proun-game.com/Oogst3D/CODING/InteriorMapping/InteriorMapping.pdf)). The
three-fenestra package ([jsDelivr](https://www.jsdelivr.com/package/npm/three-fenestra)) was the classic-material
reference; no code was copied and no dependency was added (the port is TSL only). tsl-textures
([GitHub](https://github.com/boytchev/tsl-textures), MIT) was checked for building blocks; none were copied, because
the shared seamless noise LUT already covers grain and streaks with one texture fetch each. The room atlas is drawn
at runtime from code in this repo; no image asset ships.

**Cost.** No extra triangles or draw calls (draws 155 / 188 / 137 / 112 on platform / arrive / depart / exterior, same as
base). One 512 × 512 RGBA atlas (1 MB with mips) and a `span` attribute (8 bytes per kit vertex). Frame time with the
45 fps cap and vsync off (`verify:stations --uncapped`, 3 runs each, mean ± spread, base = 2.4.19):

| Shot | Base avg ms | After avg ms | Base p95 ms | After p95 ms |
| --- | --- | --- | --- | --- |
| platform | 2.46 ± 0.05 | 2.51 ± 0.13 | 2.93 ± 0.20 | 2.90 ± 0.20 |
| arrive | 2.77 ± 0.10 | 2.90 ± 0.20 | 3.37 ± 0.50 | 3.53 ± 0.20 |
| depart | 2.42 ± 0.13 | 2.44 ± 0.16 | 2.87 ± 0.20 | 3.03 ± 0.20 |
| exterior | 2.14 ± 0.10 | 2.12 ± 0.06 | 2.53 ± 0.20 | 2.50 ± 0.20 |

The worst case is about +0.13 ms on `arrive`, inside the run spread. Capped approach run (1 run): 45 fps, 0 slow
frames, max 202 draws, worst 120-frame triangles 872,827 / 1,064,323 (approach / depart), the same as 2.4.19. Initial
JS 529.4 KB gzip: the material and atlas live in the lazy station-kit chunk. Raw numbers:
[`uncapped-ab.json`](stations/evidence/2.4.20/zurich-hb/facade/uncapped-ab.json).

**What it bought.** Zurich HB, [2.4.20 scorecard](stations/evidence/2.4.20/zurich-hb/score/scorecard.md) against
[2.4.17](stations/evidence/2.4.17/zurich-hb/score/scorecard.md), 3 blind judges each:

| Dimension | 2.4.17 | 2.4.20 | Evidence caps 2.4.17 → 2.4.20 | Judges median 2.4.17 → 2.4.20 |
| --- | --- | --- | --- | --- |
| Fidelity | 1 | 1 | 2 → 2 | 1.17 → 1.17 |
| Detail | 1 | 1 | 1 → 3 | 1 → 1.08 |
| Richness | 1 | 1 | 2 → 2 | 1.08 → 1.08 |
| Material and light | 1 | 1 | 2 → none | 1.17 → 1.17 |
| Completeness | 2 | 2 | 4 → 4 | 1.92 → 1.75 |
| Stability | 3 | 3 | 3 → 3 | – |
| Performance | 2 | 2 | 2 → 2 | – |

No dimension dropped. The facade caps are gone: detail is now held only by edge density (0.56 × the photos) and
material by nothing measured. The judges did not move, and their notes say why: the views are judged on the empty
flat grey ground, the faceted mountain backdrop, the missing Landesmuseum and station canopy, and missing street
props. At delivery size a window detail of a few pixels does not change those verdicts. Before and after window
shots: [`facade/`](stations/evidence/2.4.20/zurich-hb/facade/).

**Decision.** Keep it. It removes the facade caps at no measurable cost and makes the near
rows read as buildings (reveals, sills, rooms behind glass, shopfronts at street level). It does not raise the judged
scores on its own; the next gains for Zurich are the ground surface, the backdrop, the landmark buildings and street
props. Not done: night check of the lit rooms, and glass reflects a fake sky gradient (no screen-space reflections),
so it cannot mirror the buildings across the street.

## Station streets: road markings and street props

**Technique.** Two cheap layers on top of the OSM street grid of each station kit, the same for every station:

- **Markings in the road shader.** Street ribbons now carry their cross-street and along-street position in metres
  (the `span` attribute) and their half width and OSM road class in `tint`
  ([`buildRoads`](../../src/world/stations/StationKitGeometry.ts)). The road material
  ([`StationKitMaterials.ts`](../../src/world/stations/StationKitMaterials.ts)) draws lane lines (dashed, lane count
  from the width), a solid centre line on four-lane streets and edge lines on tertiary and busier streets, a darker
  gutter at each kerb, pavers on living and pedestrian streets, a red busway, asphalt patches and grit from the
  shared noise LUT, and worn paint. No extra triangles.
- **Zebra crossings at junctions.** Junctions are the OSM nodes that two kit roads share. Where a tertiary or busier
  street meets another street, each street arm gets a 3.2 m zebra strip set back by the other street's half width
  (one quad each; 3,534 triangles at Zurich).
- **Instanced street props, by rule.** Street lamps every 32 m along drivable streets (both sides on wide streets),
  parked cars along residential, unclassified and tertiary kerbs (random gaps and colours), and bollards where a
  pedestrian street meets traffic ([`buildStreetProps`](../../src/world/stations/StationKitGeometry.ts),
  [`streetPropGeometry.ts`](../../src/world/stations/streetPropGeometry.ts)). Each kind is one `InstancedMesh` with
  per-instance colour (3 draw calls), capped at 600 lamps, 350 cars and 200 bollards within 800 m, and culled as a
  whole against the view. Lamps are 36 triangles and bollards 12. Since 2.4.23 a car is a 56-triangle hatchback
  silhouette (body with hood and rear deck, dark glass cabin with a body-coloured roof, dark axle blocks for the
  wheels); vertex colours keep glass and tyres dark while the instance colour paints the body (it was two 24-triangle
  boxes at 500 cars, which judges called "black box props").
- **Paint colour per country** (2.4.23). [`roadMarkingRules.ts`](../../src/world/stations/roadMarkingRules.ts) holds a
  small table keyed by the station's country: Switzerland paints crossings yellow; the USA, Canada and China paint the
  centre line yellow; everyone else paints white. The active kit sets three uniforms on the shared road material, so
  no shader recompiles.

**Not done.** The kit has no OSM tram lines, traffic signals, crossings, lamps or stops: the OSM derive step drops
tram ways and keeps no street nodes, and no raw OSM cache exists on this machine. Tram tracks in the street, tram
poles with overhead wires, signals and stops need a new `street` channel in `tools/station-refs` and a re-derive of
the kits; that is the next step. Props are placed by rule only.

**Source and licence.** Own code. Street classes and junctions come from the OSM data already in the kits
(© OpenStreetMap contributors, ODbL).

**Cost.** +3 draw calls (max 191 on `arrive`, limit 220) and about +38k triangles in view (props 22k for 600
lamps at 36 triangles, cars and bollards; zebra strips 3.5k). Frame time with the cap and vsync off
(`verify:stations --uncapped`, 2 runs each, mean ± spread, base = 2.4.20): platform 2.54 ± 0.03 → 2.43 ± 0.04 ms,
arrive 2.94 ± 0.11 → 2.80 ± 0.24, depart 2.55 ± 0.16 → 2.44 ± 0.18, exterior 2.28 ± 0.23 → 2.25 ± 0.31: no change
beyond the run spread. The approach run was not repeated (the GPU queue was full); adding the measured +38k to the
2.4.20 approach worst 120-frame means gives about 911k / 1.10M triangles, still over the 850k budget as before
(inferred, not measured). Raw numbers: [`uncapped-ab.json`](stations/evidence/2.4.21/zurich-hb/streets/uncapped-ab.json).

**What it bought.** Zurich HB, [2.4.21 scorecard](stations/evidence/2.4.21/zurich-hb/score/scorecard.md) against
[2.4.20](stations/evidence/2.4.20/zurich-hb/score/scorecard.md), 3 blind judges each. Scores held on every judged
dimension (fidelity 1, detail 1, richness 1, material 1, completeness 2, stability 3). The judge medians rose a
little on richness (1.08 → 1.17) and completeness (1.75 → 1.92); the others held. The 2.4.21 card shows performance 3
only because its approach run is missing; read it as 2, unchanged. Judges now name the zebra crossings, lamps and
cars, and still ask for tram tracks, overhead wires, the station canopy, the Landesmuseum and a real ground texture.
They also call the parked cars "black box props" and note that Zurich crossings are yellow, not white.

**2.4.25 (country paint, car silhouette).** Zurich HB [2.4.25 scorecard](stations/evidence/2.4.25/zurich-hb/score/scorecard.md)
against [2.4.22](stations/evidence/2.4.22/zurich-hb/score/scorecard.md), 3 blind judges, 1 capture run: fidelity
1 → 2, richness 1 → 2, detail 1 → 1, material 1 → 1, completeness 2 → 2, stability 3 → 3 (judge medians 1.42 → 1.5,
1 → 1.58, 1.08 → 1.33, 1.08 → 1.33, 2 → 2.25). The 2.4.22 card was captured on a branch without the 2.4.21 street layer,
so this delta covers 2.4.21 and 2.4.25 together. Performance reads 3 only because the approach run is missing; read
it as 2. Cost of the car change: +8k triangles on `platform` against 2.4.21 (350 cars × 56 instead of 500 × 24), no
new draw call. Judges now see yellow crossings; one still calls the zebra bars oversized and one saw a car too close
to the camera.

**Decision.** Keep it: the street views read as streets, at no frame-time cost and within the draw budget.

### Next steps: a `street` channel from OSM

Tram tracks, tram poles with overhead wires, traffic signals and stops are what the judges still ask for at Zurich.
They need data the kits do not carry. Plan:

1. **Extract** (`tools/station-refs/lib/osm.mjs`): add to the raw Overpass query `node[highway~"^(traffic_signals|crossing|street_lamp|bus_stop)$"]`,
   `node[railway~"^(tram_stop|tram_crossing)$"]`, `node[public_transport=stop_position]` and keep the
   `way[railway=tram]` ways that are already fetched (radius 1.2 km, ring A and the inner ring B).
2. **Derive** (`derive.mjs`): stop dropping `railway=tram` (today `continue`); write a new `street` block next to
   `roads`: `trams` (polylines with `embedded` from `embedded_rails` or a shared road node, and `electrified`),
   `signals`, `crossings` (with `crossing` / `crossing:markings` type), `lamps`, `stops` (kind, name).
3. **Kit** (`kit.mjs`): encode `street` in decimetres like `roads` ([kind, x, y] rows for nodes, flat polylines for
   trams). Keep it optional, so kits without the block stay byte-identical, and re-derive the stations whose OSM has
   it (`npm run refs:stations -- osm --only <id>` then `cards`); the `stationRings` test pins kit = buildKit(osm).
4. **Draw:** tram tracks as a road-shader layer (two 1.435 m-gauge dark rails and a groove, from a per-vertex tram
   flag on the ribbons that share a tram way); tram poles every 30–35 m beside the track as one more instanced mesh,
   with wires as one thin quad strip per span (contact wire plus a messenger, sag from a cosine); signals and
   stop shelters as instanced meshes at their OSM nodes; OSM crossings replace the junction rule where present, and
   OSM lamps replace the 32 m rule where tagged.
5. **Budget:** about 2 more draw calls (poles and wires, signals and shelters) and under 20k triangles within 800 m.
   Score Zurich and one tram-free station against the last scorecard.
