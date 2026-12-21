# Station surroundings pilot · decision record · 20 December 2026

**Decision • Experimental draft.** Grounding improved in the sampled geometry. Resource alerts and unresolved streets keep this at pilot. [See the pictures and references](#evidence-atlas) or [run the single-station trial](HANDOFF.md).

The question is whether the **same mapped ground** reaches the window when the real line arrives late and when it was present at bake time. This is a cold boarding experiment on c9912ea6, v2.4.211. It does not certify all station art.

## Coverage before intervention

[All 33 live packs](trunk.jsonl) have OSM and DEM. 157 other stops have no live station pack. Do not count a reference card as delivered scenery. The screen replays a late line on every pack, including stops normally prefetched. It measures exposure under that condition, not its frequency in production.

| Order | Passenger exposure × severity × applicable stations | Data, cost and disposition |
| --- | --- | --- |
| 1 · terrain projection | Open views between buildings and beyond the platform. Entire blocks can hang in the sky. 26/33 packs have positive four-corner clearance in the forced replay. | 419 / 8,798 checked far proxies, 237 outside the conservative grid sample. A runtime invalidation can reuse every asset and draw. |
| 2 · town profile | Sustained near and middle views. Repeated boxes obscure the difference between a small town and a city. 16/33 stations have height or levels on fewer than 10% of mapped buildings within 2 km. | All 10,995 eligible near exterior rings survive compilation at decimetre precision. This says nothing about OSM omissions, inner courtyards, exclusions or the final visible count. No basis for adding storeys. |
| 3 · streets and ground | Crossings visible briefly at speed, broad empty verges at low speed. 33 road graphs, unknown defect prevalence. | Measure road masks separately. Junction work carries more layout and rendering risk than cache invalidation. |
| 4 · planting and local landmarks | Repeat silhouettes and sparse public space are visible at dwell. Only 22/33 packs have even one candidate view with a heading. | Hand review required. No new objects, vegetation, coastline or photo-derived textures. |

Do not multiply unknowns into a synthetic score. Sargans exposes a mountain skyline break. İzmit puts dense hillside development beside the bay. **Győr is the flat-city holdout** with higher height coverage, never used to choose the fix. The Aral WIP lacks a trunk pack. Reversing termini add a direction confound. Innsbruck belongs to a separate effort. Three real rides cannot establish rates for the whole network.

## Frozen checks

The reference condition loads the real line before projecting terrain. The failing condition loads it after the jump and rebases at exactly the same stop. Compare a preloaded input, an explicit one-time cache clear and automatic rebase invalidation. Reject changing DEM, sinking boxes or culling tiles to compensate for a stale projection.

- Same deterministic inputs imply identical corner heights between preload and late load. Require zero changed corners, zero foundations above all four corners, and the same checks and block counts. Check both the builder and decoded WebGPU geometry. Do not infer full ground contact on a slope from this screen.
- Reject absent track, DEM, OSM timestamp, mismatched exterior rings or empty checks. Missing dated, licensed, located reference means no visual acceptance. Reject new floating or out-of-bounds trees, browser/page/WGSL errors and changed station hashes. Fixed views must match train distance, lens, time and weather. A moving sequence is contextual only.
- Human check at approach, stop and exit individually. Require no new detached skyline, street break, terrain cut through the train or lost visible landmark. Record front, middle and horizon separately. An obstruction or missing viewpoint is unknown. Never grade a photo by pixel similarity. Preserve exact pixels where parity is claimed, investigate every changed frame otherwise.
- Apply the repository road criteria to each zone separately. Network IoU ≥0.60, centreline p90 ≤max(4 m, 3 pixels), junction recall ≥90%, gaps ≤0.1/km. Flag existing misses separately and block any new downgrade. A 2-D road mask cannot certify deck elevation.

### Trunk resource envelope

Muted Chrome WebGPU, 1280 × 800 at DPR 1.5, 14:30 clear, seed 20261213, forward lounge seat 0, 54° window. At each stop five successive 60-frame stationary samples precede a real-time ride from −300 m to +300 m with dwell. The motion profile is a rolling last 600 frames per interval. No screenshots during steady timing. The first exploratory exterior captures lagged a frame and are excluded. The separate fixed pass pins each external camera for 16 animation frames and measures decoded geometry. Reuse this harness unchanged on both sides.

| Station | Stationary FPS median [range] | Moving interval minimum FPS | p95 / peak ms | Peak draws / triangles | Geometries / textures | JS heap / backing MiB after GC | Pack bytes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Sargans | 44.80 [44.61–44.99] | 44.45 | 33.4 / 33.5 | 211 / 529,820 | 904 / 488 | 86.17 / 257.42 | 1,447,652 |
| İzmit | 44.79 [44.74–45.05] | 40.96 | 33.4 / 33.5 | 222 / 631,841 | 911 / 486 | 89.89 / 239.64 | 2,017,391 |
| Győr | 44.64 [44.57–44.81] | 44.31 | 33.4 / 33.5 | 214 / 611,879 | 901 / 486 | 87.14 / 239.83 | 1,524,178 |

- At the 45 FPS cap on this display, 16.7 and 33.4 ms intervals alternate. Reject p95 above the observed 33.5 ms envelope or a steady median below the observed 44.57 FPS floor. A real-time segment below its own trunk minimum triggers follow-up, not a claim of speedup. One moving run per arm cannot resolve sub-frame noise.
- Keep peak draws within 220. İzmit already misses by two. Do not expand that miss. No new geometry or texture allocation is expected. Flag any resource-count increase and any triangle peak above the trunk sample. Check JS and backing storage after forced GC separately against the observed cross-station maxima (89.89 and 257.42 MiB, rounded to two decimals). These are investigation thresholds, not total process memory or GPU memory limits. VRAM is unknown.
- Require identical hashes and byte counts for all 33 packs. Retain repository caps of 4 MiB raw and 1.5 MiB gzip per pack, 32 KiB gzip index, 550 KB initial gzip JS (trunk 467.3 KB). No asset changes.
- Failure or missing evidence at the holdout stops rollout. Even a passing pilot needs an independent single-station reproduction from the handoff before any expansion.

## Isolation and decision

On a synchronous jump, the engine can project a provisional curve before the streamed real track arrives. The arrival calls `WorldSpline.rebaseToS`, replacing its knots at the same anchor. The surface reused the old projection because both its anchor and focus still matched. The baked proxies already used the real line. At local X,Z (−2704, −1196) m in Sargans the old terrain was 21.526 m high against 347.004 m with the line present. The [regression test](../../../../src/__tests__/stationKitTerrain.test.ts) fails on that 325.478 m discrepancy before the change.

| Controlled experiment | Sargans / İzmit positive clearances | Decision |
| --- | --- | --- |
| Current late load | 51 / 39 | Preserve as the failing control. |
| Input ready before first jump | 0 / 0 | Useful reference. Blocking every jump on I/O would change boarding. |
| Manually discard cached samples after registration | 0 / 0 | Confirms the cause. Each caller would have to remember the rule. |
| Include spline rebase version in cache validity | 0 / 0 | [Prototype](../../../../src/world/UnifiedWorldSurface.ts). Keeps streaming, also rebuilds after a redundant same-anchor rebase. Measure that cost before production. |

The [replay](../../../../scripts/audit-station-ground.mjs) drains the actual builder and evaluates the same terrain triangles at the four base corners. Sample only when every corner has max(|X|, |Z|) between 1,652 and 5,148 m. The base must clear the highest of the four to count. Intersections between corners, partial overhangs, 237 seam/edge blocks, non-box shapes, near buildings and absolute survey elevation remain unknown. The [pilot output](pilot.jsonl) has 0 changed corners against preload, down from 22,231 on trunk. All 33 pack identifiers, hashes, bytes and sample counts agree. The first exploratory run used different origins beyond the automatic rebase distance. Its 1,367/8,704 result was discarded. Both curves now rebase after construction and assert the same anchor.

## Evidence atlas

Each fixed sheet has trunk on the left and pilot on the right. Rows show window crops at −300, −180, 0, +180 and +300 m, then a diagnostic exterior and a street camera. The ride sheets show the uninterrupted approach, first stop, dwell and departure at real simulation speed with a manual departure command. The sampling loop captures frames at distance crossings, so use the fixed sheets for matched views. Inspect the sky above the centre of the Sargans exterior.

| Place | Game views | Real sources, inspected 2026-12-20 | Mapped context within 2 km |
| --- | --- | --- | --- |
| Sargans | [Fixed](sargans.webp) · [Ride](sargans-ride.webp) | [OSM 16 Dec](../maps/sargans.png) · [Card](../osm/sargans.json) · [DEM](../../../../public/stations/sargans.terrain.json) · [Photo 2019-02-24](https://panoramax.openstreetmap.fr/derivates/dd/ea/b8/d8/2226-41fb-88ac-dc431a1d664a/sd.jpg) · [Pose](../refs/sargans.viewpoints.json) | 4,932 buildings, 7.2% coverage, 1.3% tagged heights or levels. 410 eligible near outlines. |
| İzmit | [Fixed](izmit.webp) · [Ride](izmit-ride.webp) | [OSM 19 Dec](../maps/izmit.png) · [Card](../osm/izmit.json) · [DEM](../../../../public/stations/izmit.terrain.json) · [Panorama 2026-05-10](https://panoramax.burakonder.net/derivatives/6e/6c/35/f2/85fa-48bf-a467-2fb1a93f7e66/sd.jpg) · [Pose](../refs/izmit.viewpoints.json) | 7,495 buildings, 11.7% coverage, 2.4% tagged. 429 eligible near outlines. |
| Győr | [Fixed](gyor.webp) · [Ride](gyor-ride.webp) | [OSM 19 Dec](../maps/gyor.png) · [Card](../osm/gyor.json) · [DEM](../../../../public/stations/gyor.terrain.json) · [Photo 2026-07-15](https://panoramax.openstreetmap.fr/derivates/32/0d/a4/cf/7d01-442f-a40a-81f6b8674780/sd.jpg) · [Pose](../refs/gyor.viewpoints.json) | 6,733 buildings, 17.4% coverage, 19.6% tagged. 506 eligible near outlines. |

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, December 2026. AWS Terrain Tiles z12, 150 m relative grid, acquisition dates unknown. Panoramax images are CC BY-SA 4.0 per capture metadata and linked for inspection only. No photo assets were added. The street cameras use the recorded track-relative offsets, heading and nominal lens at 2.2 m. Absolute bearing / field of view in degrees are 119 / 59, 211 / 60 and 103 / 69 respectively. Panorama orientation, pitch, geolocation and real eye height carry uncertainty. No matching real in-train sequence was available. Do not infer exact façade offsets, tree species or missing buildings from these views.

### Human review by phase

| Site | Approach | Dwell | Exit and distant view | Real-world gap |
| --- | --- | --- | --- | --- |
| Sargans | Shops and empty frontage give way to benches and trees. | The brown station wall masks the ridge. | Tracks open to the valley. Detached blocks in the exterior sky disappear, but boxy silhouettes remain. | The older, blurred low-light photo gives canopy and train context only. Forecourt detail and road connections remain weak. |
| İzmit | Low sheds, pavement and a hillside behind them. | A bench and roof frame a brief view across the tracks. | The barrier and repetitive blocks remain. The bay is behind the window camera. Objects appear over water in the exterior and need independent shoreline checks. | The panorama includes a multilane corridor, guardrails and trees. The reconstructed view reads as a wide empty verge. Lane alignment is unknown. |
| Győr | Plain sheds turn into blocks and platform posts. | The wall and sign obscure the skyline. | The low roofline and large paved apron still dominate. No clear passenger-visible win from one distant correction. | The civic façade, lettering and clipped planting in the photo are not recognisable in the game street view. Check pose and coverage before proposing landmark work. |

No new cut through the train, detached skyline or lost landmark was visible at these samples. Occluded streets remain unknown. The primary visible improvement is in the Sargans diagnostic exterior. A geometry pass alone does not establish a richer ride.

## Browser result and stop decision

[Per-phase samples](phases.csv) · [Matched measurements and alerts](rides.jsonl) · [One-station reproduction](HANDOFF.md)

The fixed pass reconstructs decoded Meshopt foundation columns by connected XZ positions, then samples the actual Ring 2 triangles in world space. The mesh is enabled in all six measurements. This checks geometry even if it lies behind the camera. A clearance is the distance above the highest sampled corner. Negative values allow foundation embedment.

| Station | Decoded gaps, trunk → pilot | Excluded | Worst clearance, m | Pilot steady FPS median [range] | Moving minimum | p95 / peak ms | Peak draws / triangles | Geometries / textures | Heap / backing MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Sargans | 51 → 0 of 440 | 29 | +833.75 → −2.95 | 45.38 [45.14–45.55] | 44.29 | 33.4 / 33.5 | 211 / 529,808 | 904 / 488 | 88.01 / 260.44 |
| İzmit | 39 → 0 of 472 | 11 | +108.20 → −2.97 | 44.77 [44.72–44.77] | 43.83 | 33.4 / 33.5 | 222 / 631,817 | 911 / 486 | 89.48 / 239.60 |
| Győr | 1 → 0 of 108 | 1 | +10.38 → −2.99 | 44.70 [44.65–44.85] | 44.69 | 33.4 / 33.5 | 214 / 611,999 | 901 / 486 | 86.22 / 238.58 |

No console, page, HTTP or WGSL errors were recorded. All sampled tree audits returned zero floating and zero out-of-bounds trees. Both arms used muted Chrome WebGPU on the same M1 Max. Reported FPS in a short sample can straddle the 45 FPS limiter. The fixed train distances, camera modes, fields of view and climate matched in all 21 pairs. The street, exterior and stopped poses matched at logged precision. Seven nonzero-distance window pairs retained up to 1 cm eye and 4.2 cm target differences from the moving camera. Every pair was inspected. Only the Győr stopped window was pixel-identical. Terrain, lighting response and camera motion can all affect pixels.

**Stop at pilot.** The holdout passed geometry. Its approach triangle peak rose by 120 from 611,879, crossing the frozen investigation line. Both stationary peaks were 577,036. The approach intervals ended 0.2 m apart. A visibility change and sampling jitter have not been separated. Sargans backing storage exceeded the screen by 3.02 MiB, and the slowest approach interval fell from 44.45 to 44.29 FPS. İzmit repeated the existing 222 draw peak. No speedup, memory leak or throughput regression can be established from these single runs. Keep the alerts. Repeat matched cold runs in reversed order, sample triangle counts at fixed distances and time the same-anchor rebuild before any production proposal.

## What can move forward

1. **Assessment complete.** Retain the 33-pack screen and contextual evidence. Track a source outline independently from its inclusion in a visible mesh. Tagged heights can inform generation. Untagged height, tree species, site furniture, grade separation and civic landmarks need evidence and human review.
2. **Verification available.** Run the scripted input checks, late-load controls, decoded mesh checks and resource comparison. A missing Aral pack and a missing Shalkar reference both failed closed in negative checks. A person must inspect direction, occlusion, continuity, shoreline and intersections. Reject visibly misplaced geometry even with a green numerical screen.
3. **Pilot only.** Keep the existing station data unchanged. Before a production change, resolve the resource alerts, check redundant rebase cost, assess the street-mask registration and obtain an independent review. The next visual experiment should establish where mapped streets and heights are lost before adding detail. Compare independent road control points with the projected mask and inspect a known junction at street level.
4. **Trial handoff pending.** The coordinator can assign [one Salzburg reproduction](HANDOFF.md) to GPT-6.1-Sol. The operator checks independent completion against the held record in `trunk.jsonl` and `pilot.jsonl`, including missing evidence and honest failures. If instructions require coaching, revise them before repeating. No batch station work until that reproduction and the outstanding pilot checks pass. Any rollout requires a separate production decision.

## Secondary road check and engineering verification

Both runs used `npm run score:landscape -- --station sargans --parts roads,near` under the same GPU lock in independent capture directories. [Partial scorecard](../evidence/2.4.211/sargans/score/scorecard.md) · [500 m overlay](../evidence/2.4.211/sargans/score/roads-topdown-inner.webp) · [2 km overlay](../evidence/2.4.211/sargans/score/roads-topdown-outer.webp).

| Road zone | IoU, trunk → pilot | Centreline p90, m | Matched junctions | Mask gaps per km | Decision |
| --- | --- | --- | --- | --- | --- |
| 500 m | 0.07 → 0.07 | 12.80 → 12.80 | 19 / 174 both | 5.70 → 5.70 | Fail both |
| 2 km | 0.05 → 0.05 | 13.36 → 13.36 | 68 / 1,171 both | 4.67 → 4.67 | Fail both |

The overlays show coherent offsets between the two networks. Verify the common camera frame before attributing the 94 inner and 539 outer mask discontinuities to individual roads. The inner minor-road width estimate moved from 8.35 to 8.18 m and the major/minor ratio from 0.91 to 0.93. The road score stayed at zero. The partial card lacks complete horizon, stability, route performance and independent visual reviews and is **not accepted**. No other station has a new road score in this pilot.

All seven local `npm run verify:release -- --ci` steps passed on the prototype, including 1,126 tests with two todos and a Wrangler dry-run. The separate locked browser runs cover only this protocol. Initial JS remained 467.3 KB gzip, models 8.01 MB, textures 3.61 MB and pack index 5,616 B gzip. A detached trunk checkout with freshly baked packs reproduced the entire failing screen and both development controls byte for byte with the final CLI.
