# Aral narrow correction

**Local correction verified within the scope below; full landscape and full release remain open. Live remains 33/60.** Base ce60c085 / v2.4.215; original candidate 692f7fa is retained unchanged. No PR, push, merge, deploy, version bump or new candidate commit.

## Actual material defect and correction

Normal production previews reproduce COLOR_0 present but ignored on both the old title and pale glass overlay. The decoded blue title sample is unchanged at [0.0078431, 0.0470588, 0.2509804] (normalized quantized linear values); export presence was never sufficient. The old live title uses #b6c0ca, vertexColors=false and no colorNode. The corrected title uses the existing concrete_arch role: vertexColors=true and colorNode present. Matched renders visibly show blue lettering.

| Bound title | vertexColors | colorNode | base material color |
| --- | --- | --- | --- |
| before title | false | false | #b6c0ca |
| after title | true | true | #ffffff |

Old glass is #a8c4da / opacity .42 / vertexColors=false. The pale overlay is removed; the existing opaque #2d343d iron_dark backer is exposed. That fixed dark role intentionally does not consume vertex color. It approximates the photo's dark slots and does not claim measured glazing reflectance or a transparent hall. Shared material definitions are unchanged.

[City before/after](city-day-pair.webp) · [track](track-day-pair.webp) · [close facade](facade-close-pair.webp) · [title](roof-title-pair.webp) · [dusk](city-dusk-pair.webp) · [night](city-night-pair.webp) · [Shalkar control](shalkar-control-pair.webp). Before is left; after is right. These are matched before/after cameras, not calibrated photograph viewpoints.

## Architecture, placement and packing

Same [KTZ/government September 2026 references](../../../arch/aral.references.md), rights and location; no source pixels are included. The visible city porch and broad fascia are restored. Estimates: porch 10.2 m wide, 3.3 m projection, soffit 4.25 m / roof 4.7 m; fascia y=7.85–9.6 m. Roof height, station frame, stop, direction and station-only 19° trace stay unchanged. Porch/steps and concealed faces are explicitly estimated. Separate porch exclusion avoids expanding the headhouse box across its neighbors.

Hero 57,724 B / 5,208 triangles / 9 draws / 29 sockets / zero images. All 34 static hero checks pass, including zero Track 1/2 intruding triangles, platform contact and plinth plunge. Actual bound mesh bounds agree with the decoded GLB to at most 1.7763568394002505e-15 m in the retained live-instance audit. Matched city and track views were visually inspected: the porch, broad band, blue title and dark slots are visible, with no newly confirmed geometry obstruction in this bounded inspection. Metric photo fidelity remains unverified.

All original 33 pack entries and six roles remain byte-identical to the fresh matched-environment ce60 normal build, before and after. Aral's five other roles are also byte-identical; only hero changes. New Aral pack 804700 B raw / 371573 B gzip. Source GLB equals packed hero. See [decoded/actual binding and pack audit](verification.json). Native Node26.6/macOS/zlib1.2.12, unchanged dependencies (lockfile differs from old candidate only in root version); no new claim about deployed Node24/Ubuntu byte encoding.

## Checks and limits

Pass: normal production prebuild/build, typecheck, 34 hero/pack checks, budgets, static release checks and docs check; 12 pack/About tests plus one Aral whole-path test pass (seven unrelated path tests filtered). No limits, test assertions or shared scorer changes. Full suite, full release guard, remote CI and full scoring were not run for this bounded correction. The prior independent full run ended with two timing failures, 1190 passed and two todo; that is not a pass for this head.

One acquisition of the persistent GPU lock inode 995930483, short fixed-camera windows, zero console/page/WGSL errors. Four-second stationary samples: before 44.88 FPS / max 33.5 ms; after 44.32 FPS / max 50 ms. They prove neither route performance nor GPU reserve. No lock wait was relabeled as a rendered result. No new cold-entry or continuous-journey benchmark was attempted.

## Separate follow-ups and next unit

No additional product geometry defect is confirmed by these bounded corrected views and clearance checks. This does not clear the recorded landscape failures. Layout still has a corridor-versus-Ring-B bounds/provenance bug and lacks the transformed hero footprint. The legacy junction detector is not the baked compiler graph; the unresolved outer pixel-component result remains 61 versus 19 components in the prior run. Horizon isolation's earlier identical frames were invalid, and the corrected retry expired on the GPU lock: genuine holes versus capture artifact remains unresolved. Old richness/near scores are historical measurements, not a new score for changed colors/architecture.

**Next viable verification unit:** CPU-only layout provenance contract: distinguish corridor indices from Ring B massing rows, include actual transformed hero footprint, then replay Aral's 4,176 + 389 rows and unchanged Shalkar at the existing IoU limits. Do not hide rows. The baked-junction graph and fixed-frame advancing-frame-id horizon isolation are separate subsequent verification units. Full landscape/route/judges/release stay open. **Kazaly remains the next station**, with passenger-platform stop coverage to prove before activation.
