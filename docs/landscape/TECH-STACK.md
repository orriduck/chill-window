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

## Add-on techniques measured on Zurich HB: hex tiling, GTAO, aerial perspective

Three community techniques were built behind a `?fx=` URL flag and measured against the same build with the flag
off (base = 2.4.19, before the facade, street and terrain PRs landed). The code is kept on the unmerged branch
[`chen-fx-experiments`](https://github.com/orriduck/chill-window/tree/chen-fx-experiments) so a later attempt can start
from it. **None of the three ships**: none moved a scorer dimension or a visible realism point at Zurich HB, for the
reasons below.

**How it was measured.** Fixed shots `platform`, `arrive`, `depart`, `skyline`, `horizon-0` from `buildShots`
(`verify-stations.mjs`), 1440 × 900 at dpr 1.5, real WebGPU on an Apple M4 Max (Metal). Cost: the 45 fps cap
dropped and vsync off, 150 to 180 rAF frames per shot, configs interleaved per run so heat drift hits all alike
(3 runs; GTAO with denoise 2 runs, the third browser crashed). Visual: mean absolute pixel difference from base on the
same shot (0–255 per channel). `platform` is not deterministic between page loads (people, the passing train): its
difference is about 7 to 12 for every config, including hex, which cannot change it, so it is left out of the
difference column. All GPU runs went through the shared GPU lock. Raw numbers:
[`uncapped-ab.json`](stations/evidence/2.4.19/zurich-hb/fx/uncapped-ab.json).

**Scorer.** `npm run score:landscape -- --station zurich-hb` on the 2.4.19 experiment build: base with `--runs 2
--approach`, GTAO (with denoise) and aerial perspective with `--parts near,sweep,refs` (performance from the base run).
No judges took part, so judged dimensions rest on the evidence caps. Hex tiling was not scored: it changed no pixel on
any scorer shot.

| Dimension | Base | GTAO | Aerial |
| --- | --- | --- | --- |
| Fidelity | 2 | 2 | 2 |
| Detail | 1 | 1 | 1 |
| Richness | 2 | 2 | 2 |
| Material and light | 2 | 2 | 2 |
| Completeness | 3 | 4 | 4 |
| Stability | 3 | 3 | 3 |
| Performance | 2 | 2 | 2 |

Matched viewpoints moved by at most 0.002 in colour distance and 0.01 in edge ratio; skyline IoU did not move. The
completeness step is not a technique gain: base flagged sky through band holes at 2 bearings (1.111 %, 140–142° and
328–330°), and both flag runs flagged none, although the aerial term barely changes the band and GTAO does not touch
it. The hole count sits at the detector's threshold and flips between runs.

### Hex-tiling anti-repetition

**Technique.** Mikkelsen's hex tiling: three texture reads per sample on a triangle grid, each with its own random
offset, blended by sharpened barycentric weights; reads use the gradients of the unshifted UV, so no mip seams. A
small TSL helper (`hexTileCoords` / `hexSample`, about 40 lines), offsets only, so tangent-space normal maps stay valid.
Applied to the world-space ballast albedo and roughness and the terrain duff albedo, normal and roughness.

**Source and licence.** M. Mikkelsen, "Practical Real-Time Hex-Tiling", JCGT 11(3), 2022
([paper](https://jcgt.org/published/0011/03/05/paper.pdf)). [three-hex-tiling](https://www.npmjs.com/package/three-hex-tiling)
(GLSL patch of classic materials) was read as a reference only; no code copied, no dependency.

**Cost.** Six extra texture reads on ballast, nine on terrain. Uncapped frame interval within the run spread on every
shot (arrive 2.76 vs 2.87 ms, depart 2.35 vs 2.41 ms, skyline 2.38 vs 2.38 ms). Draws and triangles unchanged.

**Benefit.** None at Zurich HB: pixel difference 0.0 on `arrive`, `skyline` and `horizon-0`, 0.1 on `depart`. The
surfaces it changes are not on screen there. At 2.4.19 the ground around Zurich HB was the station-kit road and paving,
which sampled no texture at all (`StationKitRoad`, maps: none, in the scorecard's material table), and the judges' first
complaint is that "empty flat grey ground", not repetition.

**Decision.** Drop for now. The street material that landed after the measurement draws asphalt and pavers
procedurally from the shared noise LUT, and the facade material draws its detail per window, so neither has a tiled
photo texture to de-repeat. Same depart shot, base and flag:
[`hex-depart`](stations/evidence/2.4.19/zurich-hb/fx/hex-depart-before-after.webp).

### GTAO (screen-space ambient occlusion)

**Technique.** three.js `GTAONode` (`three/addons/tsl/display/GTAONode.js`) on the scene pass depth, normals rebuilt from
depth (the pipeline has no MRT), half resolution, 12 samples, radius 1.6 m, applied as `mix(1, ao, 0.75)` on the scene
colour before bloom. Second try: the same with `DenoiseNode` (depth-aware, 16 taps, inline in the composite). Both
modules load in a lazy chunk only when the flag is on.

**Source and licence.** three.js r187 (MIT), [WebGPU AO example](https://threejs.org/examples/webgpu_postprocessing_ao),
[post-processing manual](https://threejs.org/manual/en/webgpu-postprocessing). GTAO after Jimenez et al., "Practical
Real-Time Strategies for Accurate Indirect Occlusion", 2016.

**Cost.** Small. Uncapped frame interval, base → GTAO with denoise: arrive 2.84 → 2.86 ms, depart 2.52 → 2.32 ms,
horizon 2.25 → 2.42 ms (all inside the spread); skyline p95 2.80 → 3.45 ms (+0.65 ms, the one shot outside the
spread). One extra draw (the AO pass). Every number is far under the 22.2 ms frame budget of the 45 fps cap; what bounds
this uncapped loop is the CPU side of the frame (inferred: frame interval stays about 2.5 ms whatever the GPU pass
does).

**Benefit.** Contact darkening does show where a seat meets the sill and where the platform wall meets the floor,
but it is faint in the station views (pixel difference 2.4 on `arrive`, 1.0 on `skyline`, 0.4 on `horizon-0`, 0.9 on
`depart`), and it brings a regression: a fine grain on every flat surface (cabin walls, the book, the sill, brick),
seen in both tries, because the half-resolution GTAO noise needs temporal filtering to settle, and the pipeline has
FXAA, not TRAA. The platform props (benches, carts, the station house) already get instanced contact-shadow decals
(`ContactAOSystem`), which answer the ground-scene-realism "sticker or floating" check without noise. Before and after (left base, right GTAO with denoise):
[`gtao-arrive`](stations/evidence/2.4.19/zurich-hb/fx/gtao-arrive-before-after.webp),
[`gtao-skyline`](stations/evidence/2.4.19/zurich-hb/fx/gtao-skyline-before-after.webp).

**Decision.** Drop. Grain on every surface costs more realism than the faint contact gain.

### Physical aerial perspective

**Technique.** A port of the idea, not the package: per-channel Rayleigh extinction over the view distance,
`T = exp(-β·d·k)` with sea-level β = (5.8, 13.5, 33.1) × 10⁻⁶ m⁻¹ and k = 1.6, then in-scatter of the sky blue
`rgb·T + sky·(1 − T)`, applied in the scene `fogNode` before the existing scalar fog and on the three horizon band
materials (skyline bands at their true distance).

**Source and licence.** [@takram/three-atmosphere](https://www.npmjs.com/package/@takram/three-atmosphere) (MIT) has a
WebGPU `AerialPerspectiveNode` (Bruneton precomputed scattering). Not added: 0.19.1 unpacks to 37 MB, ships
precomputed LUT textures, and lists `@react-three/fiber`, `@react-three/drei` and `postprocessing` as peer
dependencies, which AGENTS.md bans. Rayleigh coefficients: Bruneton and Neyret, "Precomputed Atmospheric
Scattering", 2008.

**Cost.** None measurable: uncapped frame interval inside the spread on every shot (skyline 2.58 vs 2.38 ms with a
0.27 ms spread). Draws and triangles unchanged.

**Benefit.** None visible: pixel difference 0.0 on `arrive`, `depart` and `skyline`, 0.1 / 0.2 / 0.6 (R / G / B) on
`horizon-0`, a slight blue shift of the far band only. The existing height fog in
[`Atmosphere.ts`](../../src/atmosphere/Atmosphere.ts) already turns distance blue (valley tint from 220 m, horizon merge
from 2.6 km), and at Zurich the far content sits inside the fog's range. Before and after (top base, bottom flag):
[`aerial-horizon-0`](stations/evidence/2.4.19/zurich-hb/fx/aerial-horizon-0-before-after.webp).

**Decision.** Drop. The physically based term adds nothing the tuned fog does not already give. What the horizon
sweep shows wrong at Zurich is shape (a dark grey regional band standing above the city skyline, open sky at
230–232°), not haze colour; fix the band, not the scattering.

### Retry conditions

- **GTAO**: retry once TRAA is in the render pipeline. three.js ships `TRAANode`
  (`three/addons/tsl/display/TRAANode.js`); it needs a velocity MRT on the scene pass. Then turn on
  `useTemporalFiltering` on the GTAO node, which settles the grain over frames, and remeasure the platform and arrive
  shots.
- **Hex tiling**: retry once the station-kit ground gets a tiled paving texture (a photo PBR set from
  `public/textures/pbr/` on streets, squares or platforms). Start from `hexTileCoords` / `hexSample` on
  `chen-fx-experiments`, and check the repeat in the `exterior` and `aerial` shots, where the ground fills the frame.
