import * as THREE from 'three/webgpu'
import { DOUBLE_TRACK_SPACING_M } from '../world/GlobalRailNetwork'
import { LineJoins, setLineJoins } from '../world/lineJoins'
import { buildTrackMeshes } from '../world/trackMeshes'
import { solveYardTrackGraph, yardTrackPaths, type YardTrackGraph } from './yardTrackGraph'

/** Where yard line coordinates (z along the line from the stop, x left of Track 1) land in the station group. */
export interface YardLineMap {
  /** Route distance of the stop (z = 0). */
  stopS?: number
  /** Track 2 centre line, metres left of Track 1, at z. */
  track2X(z: number): number
  /** Station-local point of line coordinates (z, x); y is the rail top. */
  toLocal(z: number, x: number, out: THREE.Vector3): THREE.Vector3
}

interface YardLayoutLike {
  tier: string
  trackLocalXs: number[]
  extraTrackLocalXs: number[]
  extraPlatforms: { centerX: number; width: number; centerZ: number; length: number }[]
  terminusEndZ?: number
}

/** A straight, level line: the station group frame itself. */
export function rigidYardLine(layout: YardLayoutLike): YardLineMap {
  const t2 = layout.trackLocalXs[1] ?? -DOUBLE_TRACK_SPACING_M
  return { track2X: () => t2, toLocal: (z, x, out) => out.set(x, 0, z) }
}

/** End of the straight main-track continuation past a `'through-reverse'` fold: past the yard pad and every `+z` turnout landing. */
export function throughContinuationEndZ(layout: YardLayoutLike, graph?: YardTrackGraph): number {
  const g = graph ?? yardTrackGraphFor(layout)
  let maxZ = layout.tier === 'hub' ? 175 : 95
  for (const s of g.sidings) if (s.z1 > maxZ) maxZ = s.z1
  for (const t of g.turnouts) {
    if (t.zParent > maxZ) maxZ = t.zParent
    if (t.zChild > maxZ) maxZ = t.zChild
  }
  return maxZ + 8
}

/** Sidings and turnout ladders of a station yard (line coordinates). */
export function yardTrackGraphFor(layout: YardLayoutLike): YardTrackGraph {
  const hub = layout.tier === 'hub'
  return solveYardTrackGraph({
    sidingXs: layout.extraTrackLocalXs,
    platforms: layout.extraPlatforms.map((p) => ({ x0: p.centerX - p.width / 2, x1: p.centerX + p.width / 2, z0: p.centerZ - p.length / 2, z1: p.centerZ + p.length / 2 })),
    defaultSpan: hub ? [-341, 161] : [-261, 81],
    terminusEndZ: layout.terminusEndZ
  })
}

const YARD_PATH_STEP_M = 2
const YARD_LINE_STEP_M = 4
/** The running lines reach this far past the yard tracks that join them. */
const YARD_LINE_MARGIN_M = 1

export interface YardTrackMaterials {
  yardBallastMat: THREE.Material
  yardTrackBedMat: THREE.Material
  brushedSteelMat: THREE.Material
  yardSleeperMat: THREE.Material
}

type YardRun = [number, number, number][]

/** Rail-top points of the yard tracks, and of the two running lines they join from `from` metres along the line. */
export function yardTrackRuns(graph: YardTrackGraph, map: YardLineMap, throughContinuation?: { z0: number; z1: number }): { paths: YardRun[]; fixed: YardRun[]; from: number } {
  const v = new THREE.Vector3(), line = [() => 0, (z: number) => map.track2X(z)]
  const at = (z: number, x: number): [number, number, number] => { const p = map.toLocal(z, x, v); return [p.x, p.y, p.z] }
  const lines = (z0: number, z1: number, stepM: number): YardRun[] => {
    const n = Math.max(1, Math.ceil((z1 - z0) / stepM))
    return line.map((x) => Array.from({ length: n + 1 }, (_, i) => { const z = z0 + ((z1 - z0) * i) / n; return at(z, x(z)) }))
  }
  const yard = yardTrackPaths(graph, (z) => map.track2X(z), YARD_PATH_STEP_M), on = throughContinuation && throughContinuation.z1 > throughContinuation.z0 ? throughContinuation : null
  const zs = yard.flatMap(({ pts }) => [pts[0][0], pts[pts.length - 1][0]]), from = Math.min(...zs) - YARD_LINE_MARGIN_M
  const to = Math.min(Math.max(...zs) + YARD_LINE_MARGIN_M, on?.z0 ?? Infinity)
  return {
    paths: [...yard.map(({ pts }) => pts.map(([z, x]) => at(z, x))), ...(on ? lines(on.z0, on.z1, YARD_PATH_STEP_M) : [])],
    fixed: to > from ? lines(from, to, YARD_LINE_STEP_M) : [],
    from: Number.isFinite(from) ? from : 0
  }
}

/** Every siding and turnout (plus optional through-reverse main-track continuations): three meshes and one instanced mesh. */
export function buildYardTrackGeometry(
  staticRoot: THREE.Group,
  graph: YardTrackGraph,
  map: YardLineMap,
  mats: YardTrackMaterials,
  throughContinuation?: { z0: number; z1: number }
): void {
  const { paths, fixed, from } = yardTrackRuns(graph, map, throughContinuation), joins = new LineJoins()
  if (!paths.length) return
  const { ballast, bed, rail, sleepers } = buildTrackMeshes(
    'Yard',
    paths,
    { ballast: mats.yardBallastMat, bed: mats.yardTrackBedMat, rail: mats.brushedSteelMat, sleeper: mats.yardSleeperMat },
    { joins, fixed, fixedFromS: (map.stopS ?? 0) + from, rangeM: Infinity }
  )
  if (map.stopS !== undefined) setLineJoins(`yard:${map.stopS}`, joins)
  staticRoot.add(ballast, bed, rail!)
  if (sleepers) staticRoot.add(sleepers)
}
