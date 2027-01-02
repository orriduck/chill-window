import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { InstanceStage } from '../../core/instanceStage'
import { finishSteps, type Steps } from '../../core/slicedWork'
import { GLOBAL_STATIONS, countryAtS, getLegAtDistance, getStationStopS } from '../GlobalRailNetwork'
import { legScapeCover, legWaterY } from '../legScape'
import { roadBlocksFence } from '../roadClearance'
import { legHousesNear } from '../stations/houseFootprints'
import { clearOfTracks } from '../stations/stationKits'
import { trackGrassShare } from '../trackClearance'
import type { SplineSample } from '../WorldSpline'
import { WIRE_FADE_END_M, WireRibbon } from './catenaryWire'
import { box, cyl, insulator, tube } from './paintedParts'
import { signalFamilyForCountry } from './signalStyles'

export interface UtilityPoleContext {
  sampleLocal(s: number): SplineSample
  track2LateralM(s: number): number
  skip(s: number, smp: SplineSample): boolean
  sampleGroundY?(smp: SplineSample, lat: number): number
  nearLevelCrossing?(s: number): boolean
  insideCity?(s: number, wx: number, wz: number): boolean
  isTerminusReturn?(s: number): boolean
  hasOverhead?(s: number): boolean
}

const POLE_PITCH_M = 45
const POLE_LAT_M = 11
const POLE_H_M = 9.4
const POLE_IN_GROUND_M = 0.6
const BACK_M = 600
const AHEAD_M = 1_500
const MAX_POLES = Math.ceil((BACK_M + AHEAD_M) / POLE_PITCH_M) + 2
const HOUSE_CLEAR_M = 3
const TRACK_CLEAR_M = 4
/** Most a pole may stand above or below the rail: past it the wires would climb a slope that no line company uses. */
const RISE_MAX_M = 6
const BUILT_MAX = 0.5
const WIRE_STEPS = 6
const POWER_SAG_M = 0.75
const CABLE_SAG_M = 0.5

const TOP_ARM_Y = 9.1
const LOW_ARM_Y = 8.35
const CABLE_Y = 6.7
const PIN_M = 0.2
/** Where the wires hang on the pole: [across, height, sag, width share]. */
const WIRES: readonly (readonly [number, number, number, number])[] = [
  [-1.1, TOP_ARM_Y + PIN_M, POWER_SAG_M, 0.85],
  [-0.45, TOP_ARM_Y + PIN_M, POWER_SAG_M, 0.85],
  [1.1, TOP_ARM_Y + PIN_M, POWER_SAG_M, 0.85],
  [-0.85, LOW_ARM_Y + PIN_M, POWER_SAG_M, 0.8],
  [0.85, LOW_ARM_Y + PIN_M, POWER_SAG_M, 0.8],
  [0.13, CABLE_Y, CABLE_SAG_M, 1]
]

const C_WOOD = new THREE.Color('#6b5d4e')
const C_WOOD_DARK = new THREE.Color('#4a3f35')
const C_ARM = new THREE.Color('#7b6e5e')
const C_GALV = new THREE.Color('#8d9294')
const C_GLASS = new THREE.Color('#7f9a94')

/** Wooden pole with two crossarms, pin insulators, braces and an earth wire. x is across the line; the foot is at y = 0. */
export function buildUtilityPoleGeometry(): THREE.BufferGeometry {
  const parts = [
    cyl(0.145, 0.165, 2.2 + POLE_IN_GROUND_M, 0, -POLE_IN_GROUND_M, 0, C_WOOD_DARK, 9),
    cyl(0.1, 0.145, POLE_H_M - 2.2, 0, 2.2, 0, C_WOOD, 9),
    box(2.4, 0.11, 0.09, 0, TOP_ARM_Y - 0.06, -0.13, C_ARM),
    box(1.9, 0.11, 0.09, 0, LOW_ARM_Y - 0.06, -0.13, C_ARM),
    tube([-0.62, TOP_ARM_Y - 0.1, -0.15], [0, TOP_ARM_Y - 0.62, -0.12], 0.014, C_GALV, 4),
    tube([0.62, TOP_ARM_Y - 0.1, -0.15], [0, TOP_ARM_Y - 0.62, -0.12], 0.014, C_GALV, 4),
    tube([-0.5, LOW_ARM_Y - 0.1, -0.15], [0, LOW_ARM_Y - 0.55, -0.12], 0.014, C_GALV, 4),
    tube([0.5, LOW_ARM_Y - 0.1, -0.15], [0, LOW_ARM_Y - 0.55, -0.12], 0.014, C_GALV, 4),
    box(0.05, 2.4, 0.03, 0.155, 1.2, 0, C_GALV),
    box(0.12, 0.08, 0.08, 0.1, CABLE_Y, 0, C_GALV)
  ]
  for (const [x, y] of WIRES) if (y > CABLE_Y) parts.push(...insulator([x, y - PIN_M, -0.13], [x, y, -0.13], 0.05, 2, C_GLASS))
  const geometry = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  geometry.computeBoundingSphere()
  return geometry
}

/**
 * Boston to Portland has no pole line along the track. The map shows wires beside it in these places only: metres of route from and to,
 * and metres to the right of the track (docs/research/trackside-by-country.md).
 */
const DOWNEASTER_FROM_M = 5_455
const DOWNEASTER_POLES: readonly (readonly [number, number, number])[] = [
  [38_787, 39_041, 19.6], [39_693, 40_050, -20.4], [53_149, 53_352, -17], [63_558, 65_112, -11.3], [101_816, 102_016, 19.5], [102_097, 102_581, -11.3], [122_293, 122_638, 23.8]
]
let downeaster: readonly [number, number] | null = null

/** Offset of the mapped poles at `s`: null where the map has none, undefined on every other line. */
export function mappedPoleLat(s: number): number | null | undefined {
  downeaster ??= [stopOf('boston-south'), stopOf('portland-me')]
  if (s < downeaster[0] || s > downeaster[1]) return undefined
  const from = s - downeaster[0] + DOWNEASTER_FROM_M
  return DOWNEASTER_POLES.find(([a, b]) => from >= a && from <= b)?.[2] ?? null
}
const stopOf = (id: string): number => getStationStopS(GLOBAL_STATIONS.findIndex((st) => st.id === id) + 1)

/** North America and the former Soviet railways keep a pole line beside the track; elsewhere the cables lie in a duct. */
export function hasPoleLine(s: number): boolean {
  const mapped = mappedPoleLat(s)
  if (mapped !== undefined) return mapped !== null
  // Cross-ocean subsea-tunnel corridors carry power and comms in buried ducts, never on wooden poles on offshore islands.
  if (getLegAtDistance(s).leg.legKind === 'subsea-tunnel') return false
  const family = signalFamilyForCountry(countryAtS(s))
  return family === 'us' || family === 'ca' || family === 'osjd'
}

/** The pole line keeps to one side for a whole leg. */
const sideOf = (s: number): -1 | 1 => (getLegAtDistance(s).segIndex % 2 === 0 ? -1 : 1)

export class UtilityPoles {
  readonly group = new THREE.Group()
  private readonly material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 })
  private readonly poles = new THREE.InstancedMesh(buildUtilityPoleGeometry(), this.material, MAX_POLES)
  private readonly staged = new InstanceStage(this.poles)
  private readonly wires: WireRibbon

  constructor(wireMaterial: THREE.Material) {
    this.group.name = 'UtilityPoles'
    this.material.name = 'UtilityPole'
    this.poles.name = 'TracksideUtilityPoles'
    this.poles.count = 0
    this.poles.visible = false
    this.poles.frustumCulled = false
    this.poles.receiveShadow = true
    this.wires = new WireRibbon((Math.ceil((2 * WIRE_FADE_END_M) / POLE_PITCH_M) + 12) * WIRES.length * WIRE_STEPS, wireMaterial, 'TracksideUtilityWires')
    this.group.add(this.poles, this.wires.mesh)
  }

  /** The foot of the pole at `s` in the frame of the line, or null where no pole can stand. */
  private site(s: number, ctx: UtilityPoleContext): { x: number; y: number; z: number; rx: number; rz: number } | null {
    if (!hasPoleLine(s) || ctx.hasOverhead?.(s) || ctx.isTerminusReturn?.(s) || ctx.nearLevelCrossing?.(s)) return null
    const smp = ctx.sampleLocal(s)
    const mapped = mappedPoleLat(s)
    if ((mapped === undefined && ctx.skip(s, smp)) || smp.tunnelFactor > 0.05 || smp.viaductFactor > 0.05 || smp.stationFactor > 0.08) return null
    const side = sideOf(s), lat = mapped ?? (side < 0 ? -POLE_LAT_M : ctx.track2LateralM(s) + POLE_LAT_M)
    if (clearOfTracks(s, lat, TRACK_CLEAR_M) !== lat) return null
    const cover = legScapeCover(s, lat)
    if (cover && (cover.lake || cover.built > BUILT_MAX)) return null
    const wx = smp.worldPos.x + smp.flatRight.x * lat, wz = smp.worldPos.z + smp.flatRight.z * lat
    if (ctx.insideCity?.(s, wx, wz) || trackGrassShare(wx, wz) === 0 || legHousesNear(s, s)?.near(wx, wz, HOUSE_CLEAR_M)) return null
    const y = ctx.sampleGroundY?.(smp, lat) ?? smp.pos.y - 0.42
    if (y < Math.max(0.35, legWaterY(s) + 0.3) || Math.abs(smp.pos.y - y) > RISE_MAX_M || roadBlocksFence(wx, wz, y, y + 1)) return null
    return { x: smp.pos.x + smp.flatRight.x * lat, y, z: smp.pos.z + smp.flatRight.z * lat, rx: smp.flatRight.x, rz: smp.flatRight.z }
  }

  rebuild(centerS: number, ctx: UtilityPoleContext): void {
    finishSteps(this.rebuildSteps(centerS, ctx))()
  }

  *rebuildSteps(centerS: number, ctx: UtilityPoleContext): Steps<() => void> {
    const m = new THREE.Matrix4(), turn = new THREE.Quaternion(), euler = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3()
    let n = 0, last: { x: number; y: number; z: number; rx: number; rz: number; s: number } | null = null
    this.wires.start()
    for (let k = Math.ceil((centerS - BACK_M) / POLE_PITCH_M); k <= (centerS + AHEAD_M) / POLE_PITCH_M && n < MAX_POLES; k++) {
      yield
      const s = k * POLE_PITCH_M, p = this.site(s, ctx)
      if (!p) continue
      const lean = Math.sin(k * 12.9898), lean2 = Math.sin(k * 78.233)
      euler.set(lean * 0.014, Math.atan2(-p.rz, p.rx) + lean2 * 0.03, lean2 * 0.014, 'YXZ')
      this.staged.setMatrixAt(n++, m.compose(at.set(p.x, p.y, p.z), turn.setFromEuler(euler), size.setScalar(1)))
      // A line jumps a road or a yard track, but not a gap of more than one pole.
      if (last && s - last.s <= 2 * POLE_PITCH_M && Math.abs(s - centerS) < WIRE_FADE_END_M + 2 * POLE_PITCH_M) for (const [across, height, sag, share] of WIRES) {
        const a = [last.x + last.rx * across, last.y + height, last.z + last.rz * across], b = [p.x + p.rx * across, p.y + height, p.z + p.rz * across]
        const deep = sag * ((s - last.s) / POLE_PITCH_M) ** 2
        const on = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * deep * t * (1 - t), a[2] + (b[2] - a[2]) * t]
        for (let i = 0; i < WIRE_STEPS; i++) this.wires.push(...on(i / WIRE_STEPS), ...on((i + 1) / WIRE_STEPS), share)
      }
      last = { ...p, s }
    }
    return () => {
      this.wires.finish()
      this.staged.show(n)
    }
  }

  dispose(): void {
    this.poles.geometry.dispose()
    this.poles.dispose()
    this.material.dispose()
    this.wires.mesh.geometry.dispose()
  }
}
