# Polar rail crossing kit

[Issue #611](https://github.com/orriduck/chill-window/issues/611) uses one fictional double-track crossing family. The Davis Strait study pairs Canada with Greenland. The two ensigns, country names, English/French customs lettering and maple leaf and sun ceramics belong to this study. Localize those parts before using the checkpoint or border ring on Denmark Strait, Iceland–Faroe or Faroe–Shetland. Hudson Strait and the domestic Shetland–Orkney section can use the civil works and ordinary lining alone. See [visual references](../../REFERENCES.md).

## Modules

All lengths are in metres. GLB coordinates are +X right, +Y up and −Z forward. Keep node transforms when decoding quantized geometry. Each file lives under `public/models/world/polar-`. Sizes and triangle counts cover one copy of each module.

| Suffix | Bytes / triangles | Named parts | Fit |
| --- | ---: | --- | --- |
| `checkpoint.glb` | 1,182,372 / 87,396 | BorderPlatforms, PlatformCanopies, PlatformEdges, ReturnEdges, PlatformReturns, InspectionHalls, WaitingRoom, ReturnLounge, SeatingAndLights, PassportControl, LaneReaders, ReturnReaders, BorderNames, CustomsGantry, CanadaFlag, GreenlandFlag | Two 204 × 8.4 platforms, 122 m of canopy and two 64 m halls, each with six counters and five passenger gates. Rail top Y=0. Top Y=7.825 leaves 0.175 below an 8 m overpass. Gantry underside Y=6.237. |
| `perimeter.glb` | 33,392 / 1,408 | OutboundMesh | Both sides, X=±5.4, from Z=0 to −12. Three-metre post pitch, 2.92 m diamond mesh and three canted top wires. |
| `viaduct.glb` | 189,316 / 6,608 | BoxGirder, WindParapets, MarinePiers, IceCollars, FanStays | 160 m repeat, 14 m deck. Sea Y=0, deck Y=16.05, girder underside Y=13.38 between piers. |
| `island.glb` | 1,613,328 / 91,276 | ArmoredSkirt, IceDeflector, DescendingRamp, PortalVault, QuayPaving, RampRails, PatrolPath, ServiceApron, Beacon, Helipad | Approximately 118 × 790 overall. A 780 m curved descent meets the portal at Z=−114. |
| `lining.glb`, `lining-b.glb` | 162,508 and 163,420 / 8,196 each | SegmentalLining, RecessedLED, SeaMosaic | 6 m repeats with cool or warm glazes. Semi-axes 6.75 × 5.4 before finishes. |
| `border.glb` | 710,260 / 44,076 | SegmentalLining, RecessedLED, AuroraTransition, NeutralSeam | 24 m replaces four repeats. With the silver seam at Z=0, place the nearest A and B centres at +15 and −15. |

## Assembly

- Supply both tracks with the project track tool. Centres are X=±2.1 from the alignment. Rail heads sit 0.58 above the civil deck and lining floor. The mesh tests reserve ±1.62 laterally at 0.12–5.6 above each rail head. These are visual fit checks for a fictional scene.
- At the platform exit Z=−102 the end railings return to the two fences. For a straight 60 m approach, place perimeter origins at Z=−102, −114, −126, −138 and −150. The viaduct centre at (0, −16.63, −242) puts its two terminal posts at −162. For another positive gap D, use N=ceil(D/12) panels at pitch D/N and scale each panel locally along Z by D/(12N). Rotate the assembly as a unit for the opposite shore.
- In island space put the last bridge centre at (−12, 0, 470). The deck runs from (−12, 16.05, 390) to (12, −9.15, −390). For run s=390−Z, X=−12 cos(πs/780). Deck Y=16.05−25.2 f/720 where f=s²/120 for s<60, s−30 up to 720, then 720−(780−s)²/120. The steepest grade is 3.5%. Place the first lining centre at (12, −9.15, −393) with its crown 1.05 m below sea level. Site integration must mask water across the trench and determine the onward profile and seabed cover.
- All seven keys are unbound regional assets. No station, route, UI or power event is attached. Studio water, shoreline, track-tool geometry and light sources only appear in offline previews.

## Rebuild

With Blender 5.3 and npm dependencies installed, run these from the repository root.

```sh
node tools/asset-studio/build-polar-crossing.mjs
npx vitest run src/__tests__/roads/polarCrossing.test.ts --maxWorkers=1
```

Set `BLENDER_BIN` if Blender is outside PATH. The dedicated exporter applies Meshopt with 16-bit positions and refreshes asset hashes. The [shared finish bake](../../tools/asset-studio/polar-materials.mjs) embeds WebP base colour, metallic-roughness and tangent-space normals using `EXT_texture_webp`. The two shores share one ceramic set within the border GLB. Each full or half-size tile maps the entire glaze profile, so the matte edge follows the existing joint. The island uses vertex colour on loose armour stone and mapped concrete on the cast skirt. The waterline darkening assumes sea level Y=0.
