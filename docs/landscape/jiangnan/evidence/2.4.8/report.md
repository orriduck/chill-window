# Marsh reed LOD — v2.4.8 evidence

Base: v2.4.7 (`horizon-bands-pilot`, f8c4261). Head: `reed-lod-stable`. Same `npm run verify:release` shot pack.

## Triangles (120-frame mean)

| Shot | v2.4.7 | v2.4.8 | Change |
| --- | --- | --- | --- |
| window-dusk | 837,323 | 686,997 | −150,326 (−18.0%) |
| window-left | 755,070 | 622,365 | −132,705 (−17.6%) |
| window-right | 725,912 | 581,827 | −144,085 (−19.8%) |
| border-in | 750,071 | 649,907 | −100,164 (−13.4%) |
| border-out | 771,397 | 642,017 | −129,380 (−16.8%) |
| window-glass | 773,251 | 636,800 | −136,451 (−17.6%) |
| cabin-night | 755,547 | 623,182 | −132,365 (−17.5%) |
| hub-approach | 553,780 | 528,214 | −25,566 (−4.6%) |

Draws stay ≤ 189 (one more inside wetlands: the far reed mesh). Every shot holds 45 fps.

## Look

![Near and mid reeds, v2.4.7 | v2.4.8 | difference × 6](reed-crops.webp)

Rows: window-dusk, border-in (crop of the near and mid ground). The difference map shows only willow leaf
edges in the wind. Whole-frame mean difference v2.4.7 → v2.4.8: window-dusk 1.49, border-in 2.06,
hub-approach 1.42, window-left 0.00 (base-vs-base noise is about 1.4).

## Stability

The tier is chosen once, by the clump's lateral distance from the track (30 m), when the clump is placed.
`renderStability.test.ts` drives two marsh stretches (right and left camera) and asserts that no on-screen
reed pops, moves or changes tier. Making the tier follow camera distance fails the test.

## Found, not fixed

The runtime reed geometry is only the cattail-head primitive of `marsh-reeds.glb`. It is read in the
meshopt-quantized space without its node transform, so each clump draws as four stretched posts about
1.8 m tall, half under the ground. This PR keeps that look unchanged; the asset fix is a follow-up.
