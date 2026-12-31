/**
 * Exact lateral vertex offsets used by terrain chunk meshes (`WorldStreamer`).
 * Shared with `ForestLodSystem`, `GroundCoverRing`, and granite crag placement via
 * `sampleTerrainMeshSurfaceHeight` so zero trees or rocks are ever buried or floating!
 */
export const TERRAIN_LATERAL_OFFSETS: readonly number[] = [
  -220, -180, -145, -124, -106, -91, -78, -67, -57, -48, -40, -33, -27, -22, -18, -11.5, -7.5, -4.0, 0,
  4.0, 7.5, 11.5, 18, 22, 27, 33, 40, 48, 57, 67, 78, 91, 106, 124, 145, 180, 220
]
