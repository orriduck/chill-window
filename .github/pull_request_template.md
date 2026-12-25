## What

<!-- What changes for the rider, in one or two sentences. -->

## Why

<!-- The fault or the goal. Link the issue, area card or brief. -->

## Proof

<!-- Measured numbers and what you looked at, in text. Say what is proven and what is inferred.
     For scenery: top gap before, top gap after, passes used, suspicious places and their verdicts (.agents/skills/area-design/SKILL.md).
     Do not commit screenshots or verification media. -->

<!-- Land, streets, bridges, rivers, houses, a station kit or a line changed? Add the table of the open-line inspector for each leg you touched
     (docs/landscape/areas/CHECKS.md, "Compare before and after"), with a verdict for each new row. Else delete the table.

| Kind | Before | After | New | Gone |
| --- | ---: | ---: | ---: | ---: |
-->

## Checks

- [ ] `npm run verify:release` passes (`-- --ci` if you have no WebGPU; say so)
- [ ] Open-line inspector against `main`: no new row without a verdict (only when land, streets, bridges, houses, a kit or a line change)
- [ ] Frame rate on the moving train, machine named (only when geometry, materials or draw calls change)
- [ ] Docs synced (`npm run docs:sync`) and data sources with licences in `REFERENCES.md`
