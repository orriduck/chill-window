import * as THREE from 'three/webgpu'
import { WorldSpline } from '../WorldSpline'
import { UnifiedWorldSurface } from '../UnifiedWorldSurface'
import { ConcentricTerrainSystem } from '../ConcentricTerrainSystem'
import { ForestLodSystem } from '../ForestLodSystem'
import { setTerrainSessionSeed } from '../TerrainPatchField'
import { DOUBLE_TRACK_CENTER_LAT_M } from '../GlobalRailNetwork'

export { decodeRealTrackBin, setRealTrackLine } from '../realTrack'

export const AUDIT_SEED = 20261213
export const TUNNEL_CROWN_ABOVE_RAIL_M = 2.35 + 5.95
export const MIN_COVER_ABOVE_CROWN_M = 2
export const MIN_DECK_CLEARANCE_M = 1.5
export const MIN_TREE_TRACK_CLEARANCE_M = 12
const RING0_CHUNK_M = 60

export interface AuditRig {
  spline: WorldSpline
  surface: UnifiedWorldSurface
  rings: ConcentricTerrainSystem
  forest: ForestLodSystem
  dispose: () => void
}

export interface TreeAudit {
  checkedTrees: number
  floatingTreeCount: number
  outOfTerrainBoundsTrees: number
  maxTreeGapM: number
  /** Nearest near-tier tree to the double-track centre within ±300 m of `s` (Infinity when none). */
  trackClearanceM: number
}

/** Headless world at the fixed audit seed: terrain rings and forest, no renderer. */
export function createAuditRig(seed = AUDIT_SEED): AuditRig {
  setTerrainSessionSeed(seed)
  const spline = new WorldSpline()
  const surface = new UnifiedWorldSurface(spline)
  const mat = new THREE.MeshStandardNodeMaterial()
  const rings = new ConcentricTerrainSystem(spline, surface, mat)
  const forest = new ForestLodSystem(spline, null, surface)
  return {
    spline,
    surface,
    rings,
    forest,
    dispose: () => {
      forest.dispose()
      rings.dispose()
      mat.dispose()
    }
  }
}

export function settleAuditRig(rig: AuditRig, s: number): void {
  rig.spline.rebaseToS(s)
  rig.spline.recenterOriginImmediate(s)
  const smp = rig.spline.sampleLocal(s)
  const c = Math.floor(s / RING0_CHUNK_M)
  rig.rings.rebuildAround(s, smp.worldPos, (c - 12) * RING0_CHUNK_M, (c + 24) * RING0_CHUNK_M)
  rig.forest.rebuildAround(s, smp.pos)
}

export function renderedTerrainAt(rig: AuditRig, s: number, lateralM: number): number {
  const smp = rig.spline.sampleLocal(s)
  const p = smp.worldPos.clone().addScaledVector(smp.flatRight, lateralM)
  return rig.surface.sampleRenderedTerrainHeight(p.x, p.z).y
}

export function auditTrees(rig: AuditRig, s: number): TreeAudit {
  const audit = rig.forest.auditGroundContact()
  let trackClearanceM = Infinity
  rig.forest.group.updateMatrixWorld(true)
  const m = new THREE.Matrix4()
  const p = new THREE.Vector3()
  for (const child of rig.forest.group.children) {
    if (!(child instanceof THREE.InstancedMesh) || !/^ForestNear(Shad)?Canopy_/.test(child.name)) continue
    for (let i = 0; i < child.count; i++) {
      child.getMatrixAt(i, m)
      p.setFromMatrixPosition(m).applyMatrix4(child.matrixWorld).add(rig.spline.originOffset)
      const proj = rig.surface.projectWorldXZToSpline(p.x, p.z)
      if (Math.abs(proj.s - s) > 300) continue
      trackClearanceM = Math.min(trackClearanceM, Math.abs(proj.lateralM - DOUBLE_TRACK_CENTER_LAT_M))
    }
  }
  return {
    checkedTrees: audit.checkedTrees,
    floatingTreeCount: audit.floatingTreeCount,
    outOfTerrainBoundsTrees: audit.outOfTerrainBoundsTrees,
    maxTreeGapM: audit.maxTreeGapM,
    trackClearanceM
  }
}

/** Rendered terrain above the tunnel crown at the bore centre (m); must be >= `MIN_COVER_ABOVE_CROWN_M`. */
export function tunnelCoverAt(rig: AuditRig, s: number): number {
  const rail = rig.spline.sampleLocal(s).worldPos.y
  return renderedTerrainAt(rig, s, DOUBLE_TRACK_CENTER_LAT_M) - (rail + TUNNEL_CROWN_ABOVE_RAIL_M)
}

/** Smallest rail-to-terrain gap across the deck width (m); must be >= `MIN_DECK_CLEARANCE_M`. */
export function deckClearanceAt(rig: AuditRig, s: number): number {
  const rail = rig.spline.sampleLocal(s).worldPos.y
  return Math.min(...[-8, 0, DOUBLE_TRACK_CENTER_LAT_M, 8].map((lat) => rail - renderedTerrainAt(rig, s, lat)))
}
