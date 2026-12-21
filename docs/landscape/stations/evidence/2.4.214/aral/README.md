# Aral 34-station local candidate

Base c06940ea / v2.4.214. **Local 34 packs and 34 heroes; live remains 33/60.** No remote action or version bump.

The two original validation gaps are closed: Aral has a station-specific [sourced hero](../../../arch/aral.references.md), and the normal About generator says 34 kits. Original 33 packs are byte-identical before/after in the same environment/cache, including an independent cold-control bake.

The final CI-mode guard passed all seven stages with normal prebuild. Tests  1182 passed | 2 todo (1184). Test concurrency was 1 to avoid machine-contention timeouts; the 5 s test timeout and all geometry/pack/performance limits were unchanged. Earlier attempts and exact failures remain in private logs.

Hero: 60,576 B meshopt, 5,568 triangles, 10 draws, 25 sockets, zero embedded images and zero clearance intrusions. Shared reflective glass over a dark non-emissive backer avoids the existing window_glow shader's amber override. Placement/scale and uncertainty: [arch](../../../arch/aral.arch.json), [references](../../../arch/aral.references.md), [export audit](verification.json).

Aral pack: 807552 B raw / 371595 B gzip, six roles. Initial JS 469.3 KB gzip. Main's route count, route-table coordinates, stop offset, shared renderer/generators, UI and test thresholds are unchanged. The original candidate's 3.8 m cross-track card snap is preserved; this follow-up adds no coordinate workaround.

## Bounded ordinary runtime

110 s of normal dt-driven approach, dwell and departure per station, under the existing GPU lock. No per-frame position pinning or unthrottled loop. Same deterministic terrain, clear June daytime, 1280×800 at DPR 1, headless Chrome WebGPU. Ten 10 s measured windows follow the first loading window; screenshot work between windows is outside these FPS summaries.

| Run | FPS | p95/max ms | held share | max sampled draws | >50 ms hitches |
| --- | ---: | ---: | ---: | ---: | ---: |
| before aral | 44.95 | 33.4/33.5 | 1 | 167 | 0 |
| before shalkar | 44.99 | 33.4/33.5 | 1 | 162 | 0 |
| after aral | 45 | 33.4/49.9 | 1 | 163 | 0 |
| after shalkar | 44.89 | 33.4/50 | 0.99 | 162 | 0 |

Cold first 10 s after the test teleport are **not a clean streaming-performance pass**:

| Run | FPS | max ms | >100 ms hitches |
| --- | ---: | ---: | ---: |
| before aral | 42.25 | 516.6 | 2 |
| before shalkar | 43.56 | 300 | 1 |
| after aral | 40.71 | 416.6 | 3 |
| after shalkar | 39.59 | 616.6 | 3 |

Final Aral and control kits stayed ready/reveal=1 throughout the steady samples. Zero console/page/WGSL errors were observed. In-view continuity was visually inspected in the sampled motion frames and eight ready-state closeups. This is bounded evidence, not an exhaustive every-object audit. The 45 FPS cap plus 16.7/33.4 ms pacing does not measure GPU reserve; no GPU timestamp or unthrottled headroom claim is made.

[Motion Aral before/after](aral-motion-before-after.webp) · [unchanged Shalkar](shalkar-motion-before-after.webp) · [eight-shot sheet](contact.webp). Motion frames show comparable stages, not pixel-registered stills. First closeup attempts before pack readiness were invalidated privately and retaken after ready/reveal=1.

## Encoding and acceptance limits

Local Node 26.6.0 / macOS arm64 / zlib 1.2.12; repository CI declares Node 24 / Ubuntu. All 33 deployed road PNGs decode to identical pixels. Four deployed/local GLBs have identical decoded accessors; the largest node-matrix difference is 6.66e-12. Those environment/encoding tails are not credited as station geometry savings. Remote CI was not run in this no-push slice.

The actual landscape scorer was run with --parts near,refs. Its [scorecard](score/scorecard.md) is **NOT ACCEPTED**: matched cameras, judges, layout/roads and its global route run are incomplete. The green local CI guard and two bounded journeys do not substitute for full scenery acceptance or production verification. Source dimensions beyond the dated OSM anchor are estimates.

Successor: independent review/full acceptance of this candidate, then Kazaly using the preserved street unit and real-platform stop-coverage proof. Do not count Aral shipped until independent production verification establishes it. Raw traces, snapshots, logs and journey frames remain in the owned workspace's .verify/item105 and .verify/item105-followup directories.
