import * as THREE from 'three/webgpu'
import { DOUBLE_TRACK_SPACING_M } from '../world/GlobalRailNetwork'
import { TRACK_BED_Y, buildTrackMeshes } from '../world/trackGeometry'
import { solveYardTrackGraph, yardTrackPaths, type YardTrackGraph } from './yardTrackGraph'
import { detectYardTurnoutSites, emitTurnoutHardware, type TurnoutGeometrySink } from './turnoutHardware'

/** Where yard line coordinates (z along the line from the stop, x left of Track 1) land in the station group. */
export interface YardLineMap {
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
/** No sleeper stands within this of the end of a yard track, where it runs into another one. */
const YARD_SLEEPER_END_M = 2

export interface YardTrackMaterials {
  yardBallastMat: THREE.Material
  yardTrackBedMat: THREE.Material
  brushedSteelMat: THREE.Material
  yardSleeperMat: THREE.Material
}

/** Every siding and turnout (plus optional through-reverse main-track continuations): three meshes and one instanced mesh. */
export function buildYardTrackGeometry(
  staticRoot: THREE.Group,
  graph: YardTrackGraph,
  map: YardLineMap,
  mats: YardTrackMaterials,
  throughContinuation?: { z0: number; z1: number }
): void {
  const paths = yardTrackPaths(graph, (z) => map.track2X(z), YARD_PATH_STEP_M)
  if (throughContinuation && throughContinuation.z1 > throughContinuation.z0) {
    const { z0, z1 } = throughContinuation
    const n = Math.max(1, Math.ceil((z1 - z0) / YARD_PATH_STEP_M))
    const track1Pts: [number, number][] = []
    const track2Pts: [number, number][] = []
    for (let i = 0; i <= n; i++) {
      const z = z0 + ((z1 - z0) * i) / n
      track1Pts.push([z, 0])
      track2Pts.push([z, map.track2X(z)])
    }
    paths.push({ kind: 'siding', pts: track1Pts }, { kind: 'siding', pts: track2Pts })
  }
  if (!paths.length) return
  const v = new THREE.Vector3()
  const { ballast, bed, rail, sleepers } = buildTrackMeshes(
    'Yard',
    paths.map(({ pts }) => pts.map(([z, x]): [number, number, number] => { const p = map.toLocal(z, x, v); return [p.x, p.y, p.z] })),
    { ballast: mats.yardBallastMat, bed: mats.yardTrackBedMat, rail: mats.brushedSteelMat, sleeper: mats.yardSleeperMat },
    {
      sleepersFromM: YARD_SLEEPER_END_M,
      rangeM: Infinity,
      more: (sink) => {
        const steel: TurnoutGeometrySink = { quad: (a, b, c, d, n) => sink.quad('railSide', [a, b, c, d], [n, n, n, n], [[0, 0], [0, 0], [0, 0], [0, 0]]) }
        for (const site of detectYardTurnoutSites(graph, map, TRACK_BED_Y)) emitTurnoutHardware(site, steel)
      }
    }
  )
  staticRoot.add(ballast, bed, rail!)
  if (sleepers) staticRoot.add(sleepers)
}
