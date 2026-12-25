## What

<!-- What changes for the rider, in one or two sentences. -->

## Why

<!-- The fault or the goal. Link the issue, area card or brief. -->

## Proof

<!-- Measured numbers and what you looked at, in text. Say what is proven and what is inferred.
     For scenery: top gap before, top gap after, passes used, suspicious places and their verdicts (.agents/skills/area-design/SKILL.md).
     Do not commit screenshots or verification media. -->

## Checks

- [ ] `npm run verify:release` passes (`-- --ci` if you have no WebGPU; say so)
- [ ] Frame rate on the moving train, machine named (only when geometry, materials or draw calls change)
- [ ] Docs synced (`npm run docs:sync`) and data sources with licences in `REFERENCES.md`
