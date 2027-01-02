import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { finishSteps, type Steps } from '../../core/slicedWork'
import { roomForMast } from '../crossings'
import { evaluateCurvature, type SplineSample } from '../WorldSpline'
import { SINGLE_TRACK_M, surveyedSecondTrackDrop } from '../surveyedRail'
import { mastLegsClear, underStationKitOverpass, underYardGantry } from '../stations/stationKits'
import { beamSiteSteps } from './catenaryBeamSites'
import { box, cyl, insulator, tube } from './paintedParts'

/** Overhead line masts of the open line: one steel mast with a hinged cantilever beside each track. */
export const MAST_LAT_M = 2.85
export const CONTACT_Y = 5.65
/** The upper wire at a mast. Between two masts it sags. */
export const MESSENGER_Y = 7.0
const MAST_TOP_Y = 7.75
const MAST_FOOT_Y = -0.42
const FOUNDATION_BOTTOM_Y = -1.05
/** Masts stand at route metre 15 of every 60; in tight curves, or where that place is taken, also at 45. */
export const MAST_SLOT_M = 60
const MAST_PHASES_M = [15, 45] as const
const TIGHT_CURVE = 1 / 750

const STEEL = new THREE.Color('#8b9092')
const TUBE = new THREE.Color('#a3a8aa')
const CONCRETE = new THREE.Color('#9b978e')
const CERAMIC = new THREE.Color('#5b3426')
const PLATE = new THREE.Color('#e4e2da')
const PLATE_INK = new THREE.Color('#23262a')

/** The mast stands at +x of the track, whose rail top is the origin. Turn it half round for the track on the other side. */
export function buildCatenaryMastGeometry(): THREE.BufferGeometry {
  const m = MAST_LAT_M, face = m - 0.13, h = MAST_TOP_Y - MAST_FOOT_Y, mid = (MAST_TOP_Y + MAST_FOOT_Y) / 2
  const upper: [number, number, number] = [0, MESSENGER_Y, 0], hinge = 5.72, bracket = 0.62
  const onStrut = (y: number): number => face - bracket - ((y - hinge) / (MESSENGER_Y - hinge)) * (face - bracket)
  const regY = 5.98
  const parts: THREE.BufferGeometry[] = [
    // Wide-flange column: two flanges across the track and the web between them.
    box(0.018, h, 0.24, m - 0.12, mid, 0, STEEL),
    box(0.018, h, 0.24, m + 0.12, mid, 0, STEEL),
    box(0.222, h, 0.012, m, mid, 0, STEEL),
    box(0.42, 0.03, 0.42, m, MAST_FOOT_Y + 0.015, 0, STEEL),
    cyl(0.36, 0.38, MAST_FOOT_Y - FOUNDATION_BOTTOM_Y, m, FOUNDATION_BOTTOM_Y, 0, CONCRETE, 12),
    // Cantilever: top tube to the messenger, strut below it, registration tube and steady arm.
    tube([face - bracket, MESSENGER_Y + 0.02, 0], [-0.12, MESSENGER_Y + 0.02, 0], 0.028, TUBE),
    tube([face - bracket, hinge, 0], [0.05, MESSENGER_Y - 0.03, 0], 0.035, TUBE),
    tube([onStrut(regY) + 0.04, regY, 0], [-0.55, regY + 0.05, 0], 0.022, TUBE),
    tube([-0.5, regY, 0], [0, CONTACT_Y + 0.02, 0], 0.014, TUBE),
    tube([-0.35, regY + 0.03, 0], [onStrut(6.75), 6.75, 0], 0.008, TUBE, 4),
    box(0.05, 0.09, 0.07, upper[0], MESSENGER_Y, 0, TUBE),
    ...insulator([face, MESSENGER_Y + 0.02, 0], [face - bracket, MESSENGER_Y + 0.02, 0], 0.085, 6, CERAMIC),
    ...insulator([face, hinge, 0], [face - bracket, hinge, 0], 0.085, 6, CERAMIC),
    box(0.06, 0.16, 0.2, face, MESSENGER_Y + 0.02, 0, STEEL),
    box(0.06, 0.16, 0.2, face, hinge, 0, STEEL),
    // Number plate, seen from the train.
    box(0.012, 0.3, 0.2, face - 0.012, 2.35, 0, PLATE),
    box(0.004, 0.05, 0.13, face - 0.02, 2.41, 0, PLATE_INK),
    box(0.004, 0.05, 0.13, face - 0.02, 2.3, 0, PLATE_INK)
  ]
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  merged.computeBoundingSphere()
  return merged
}

export interface CatenaryLine {
  sampleLocal(s: number): SplineSample
  track2LateralM(s: number): number
  hasOverhead?(s: number): boolean
  isTerminusReturn?(s: number): boolean
}

/** One supported place of the line: `right` is the offset of the second track, or null where only one track is wired. */
export interface CatenarySite { s: number; smp: SplineSample; right: number | null }

export function secondWireLat(line: CatenaryLine, s: number): number | null {
  const lat = line.track2LateralM(s)
  return lat < SINGLE_TRACK_M || surveyedSecondTrackDrop(s) > 0 ? null : lat
}

/** A place where the overhead line may have a support, on masts or on a beam. */
export function openPlace(line: CatenaryLine, s: number): CatenarySite | null {
  if (line.hasOverhead?.(s) === false || line.isTerminusReturn?.(s) || underYardGantry(s) || !roomForMast(s)) return null
  const smp = line.sampleLocal(s)
  if (smp.tunnelFactor > 0.25 || smp.stationFactor > 0.08) return null
  if (smp.viaductFactor > 0.35 && (smp.bridgeVariant === 'steel-truss' || smp.bridgeVariant === 'cable-stayed')) return null
  const right = secondWireLat(line, s)
  for (const lat of [0, -MAST_LAT_M, (right ?? 0) + MAST_LAT_M]) {
    if (underStationKitOverpass(smp.worldPos.x + smp.flatRight.x * lat, smp.worldPos.z + smp.flatRight.z * lat, smp.worldPos.y)) return null
  }
  return { s, smp, right }
}

/** Masts keep this far from a beam, so they stand only where the beams leave a gap. */
const BEAM_CLEAR_M = 50

/** Places of the masts in [minS, maxS], in order. */
export const catenarySites = (line: CatenaryLine, minS: number, maxS: number): CatenarySite[] => finishSteps(catenarySiteSteps(line, minS, maxS))

export function* catenarySiteSteps(line: CatenaryLine, minS: number, maxS: number): Steps<CatenarySite[]> {
  const out: CatenarySite[] = [], beams = yield* beamSiteSteps(line, minS - BEAM_CLEAR_M, maxS + BEAM_CLEAR_M)
  for (let slot = Math.floor(minS / MAST_SLOT_M) * MAST_SLOT_M; slot <= maxS; slot += MAST_SLOT_M) {
    yield
    let placed = false
    for (const phase of MAST_PHASES_M) {
      const s = slot + phase
      if (s < minS || s > maxS || (placed && Math.abs(evaluateCurvature(s)) < TIGHT_CURVE)) continue
      if (!mastLegsClear(s, line.track2LateralM(s)) || beams.some((b) => Math.abs(b.s - s) < BEAM_CLEAR_M)) continue
      const site = openPlace(line, s)
      if (!site) continue
      out.push(site)
      placed = true
    }
  }
  return out
}
