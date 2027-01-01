# Polar crossing kit

[Issue #611](https://github.com/orriduck/chill-window/issues/611) uses the same fictional parts for Hudson Strait, Davis Strait, Denmark Strait, Iceland–Faroe and Faroe–Shetland–Orkney. The silhouettes borrow the bridge–island–tunnel sequence from the Hong Kong–Zhuhai–Macao Bridge and Shenzhen–Zhongshan Link. Dimensions are visual design choices. No station, route, region, power event, UI or boot request is attached.

## Assembly in metres

The GLBs use +X right, +Y up and travel towards −Z. The table lists the suffix after `public/models/world/polar-`. All named parts share the module origin except the hinged arm. Preserve the node transforms when extracting quantized meshes.

| Module | Named parts | Fit |
| --- | --- | --- |
| `checkpoint.glb` | Plinth, CustomsBooth, WeatherCanopy, BilingualSign, TwinFlags, ApproachLights, GateDrive, GateHinge → DropArm | 11.30 × 12 m footprint including flags. Plinth base Y=0. Top 7.06 m leaves 0.94 m below an 8 m interchange. Rotate GateHinge +90° about Z to clear X=0…4 m to height 4.4 m. |
| `viaduct.glb` | BoxGirder, WindParapets, MarinePiers, IceCollars, FanStays | 160 m repeat, 14 m deck, surface Y=16.05 m, girder bottom Y=13.38 m away from the piers. Sea Y=0. |
| `island.glb` | ArmoredSkirt, IceDeflector, DescendingRamp, PortalVault, ServiceApron, Beacon, Helipad | Approx. 117.5 × 269 m including armor. Bridge centre (−12, 0, 210) puts its deck end at (−12, 16.05, 130). Portal floor (12, 6.31, −38), exit floor (12, −3.63, −130). |
| `lining.glb`, `lining-b.glb` | SegmentalLining, RecessedLED, SeaMosaic | 6 m repeats on either side. Inner radius 5.4 m before finishes. Both leave 6 × 6 m clear above floor Y=0. |
| `border.glb` | SegmentalLining, RecessedLED, AuroraTransition, NeutralSeam | 24 m replaces four repeats. With centre at Z=0, place the nearest A and B centres at +15 and −15 m. The silver seam is the future lighting and power cue. |

The checkpoint uses a removable English/French board and fictional signal flags. The approach is a scenic service roadway. Its compressed curves and grade are unsuitable for routing trains. A future site supplies the water cutout and a graded transition from the island socket to the level lining. The interior has no rail geometry. Reverse the entire assembly for the opposite shore.

## Rebuild only this kit

From the repository root with Blender 5.3 and npm dependencies installed, run

```sh
blender -b --factory-startup --python-exit-code 1 -P tools/asset-studio/blender/polar_crossing.py
node tools/asset-studio/optimize-assets.mjs public/models/world/polar-*.glb
npx vitest run src/__tests__/roads/polarCrossing.test.ts --maxWorkers=1
```

The targeted optimizer also updates the version hashes. PBR finishes use vertex tints, ceramic roughness and emissive strips with no image dependencies. Metre UVs stay in Blender. The exported meshes omit unused UVs. The preview sea, checkpoint roadway, overhead slab and studio lighting are staging only.
