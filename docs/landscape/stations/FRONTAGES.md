# Baked apartment frontages

The ordinary station kit generator optionally reads `frontages/<station>.json`. The first reviewed input covers apartment centroids in (0, 400] m along and (0, 85] m left of the Innsbruck stop. Other kits take the original path. The client reads the usual pack index and scene. There is no second representation or camera-dependent placement.

## Evidence and interpretation

- The OSM card (2026-12-18 21:21:19 UTC) and Geofabrik Austria extract (2026-12-19 21:20:56 UTC) supply way identity, outlines, levels, entrances, road axes and sided sidewalk tags. [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright). The input records SHA-256 values of the card, pre-join kit and local OPL cut. Ten of eleven apartment ways agreed on levels and outline. One remains ordinary. Nine entrance sections have positive sidewalk evidence. A separately mapped footway supplies an axis only. No sidewalk widths were measured.
- The compiler projects a ground-level entrance onto the simplified wall and casts an outward normal. The inferred road distance selects a lane from the game's actual triangles. The generator rechecks way, levels and decimetre outline before resolving current Ring A indices. Rebuild the input if the evidence goes stale.
- The wall still uses the kit's street and eave heights. Tagged walls fit complete bays to the quantised shader projection, leave partial returns solid and narrow selected bays. Floor count comes from the source. Bay width, trim, colour and rhythm are design choices keyed to the way.
- The bake clips each wall section against the full span of road triangles, placed buildings, water, platforms, track reserves and buffered rail and tram lines. A door inside the carriageway cannot supply a section. A clear centre ray alone does not guarantee a safe panel. The game omits entire buildings that intrude into its railway reserve. Their empty ground may receive the procedural margin only where the actual scene has room.
- The design allows a path up to 1.65 m wide, a 12 cm edging and a planted remainder interrupted at the entrance. On the opposite side of a street or close carriageway pair, a 35 cm setback precedes a shoulder, turf and unpaved band within 19 m, cut short by obstacles. These are art limits. They imply no surveyed use or property boundary. Untreated railway and unsupported areas stay unchanged.
- Tops follow the existing ground triangles 45 mm above grade and return 25 mm below it. Retain the original grade under the caps. Cutting holes into that surface before mesh quantisation caused cracks. Use decoded pack geometry to check actual clearance, ground coverage and bay ends.

## Replay

Run on the branch with the corrected station frame. From the repository root run `npm run refs:stations -- kit --only innsbruck-hbf`, then `npm run build`. Check that removing only `apartmentFronts` and `frontageSections` recovers the original station object, including signals and tram coordinates. Inspect the resulting `dist/packs/index.json` and the referenced `scene.glb`. The pack index and scene are generated build products. For a single-station iteration use a private copy of a warm `CHILL_PACK_CACHE_DIR` with the focal entry absent. Geometry-only edits can reuse a stale entry, even after a forced bake into a populated cache. Confirm the cold output and served hash agree.

Run `npx vitest run src/__tests__/{stationFrontage,streetEvidence,stationKitTerrain}.test.ts` for focused tests. To regenerate the evidence from a matching unjoined kit and complete local OPL cut, run the following command with a new output directory.

```sh
node tools/station-refs/apartment-fronts.mjs docs/landscape/stations/osm/innsbruck-hbf.json "$KIT" "$OPL" "$OUT" 0 400 0 85
```

Review `evidence.json` before copying `frontages.json` into the station input directory. The ordinary build needs only the reviewed sidecar.
