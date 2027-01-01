import * as THREE from 'three/webgpu'
import { abs, float, mix, normalView, positionViewDirection, pow, uniform, uv, vec3 } from 'three/tsl'
import { InstanceStage } from '../../core/instanceStage'
import { finishSteps, type Steps } from '../../core/slicedWork'
import { useTrainStore, type StationPhase, type TrainState } from '../../store/trainStore'
import { countryAtS, getNearestStationAtDistance, sceneryMarks, stationZoneCapAtS } from '../GlobalRailNetwork'
import { isTerminusStationIndex } from '../terminus'
import { clearOfTracks } from '../stations/stationKits'
import type { SplineSample } from '../WorldSpline'
import {
  LAMP_COLORS,
  SIGNAL_FAMILIES,
  familyHasDistantSignal,
  getSignalStyle,
  signalFamilyForCountry,
  type LiveSignalAspect,
  type SignalFamily,
  type SignalRole
} from './signalStyles'

/** Automatic block spacing on open line (metres of arc length). */
export const BLOCK_SIGNAL_SPACING_M = 1500
/** Signals sit midway between the 30 m catenary portal pitch (portals at s mod 60 = 15 and 45). */
const SIGNAL_PHASE_M = 30
const SIGNAL_SNAP_M = 60
const DISTANT_BEFORE_HOME_M = 1200
const HOME_BEFORE_STOP_M = 630
const STARTER_AFTER_STOP_M = 330
const STATION_BLOCK_CLEAR_M = 2400
/** Lateral clearance from the outer rail of each track to the mast. */
const MAST_LAT_M = 3.1
/** Extra clearance for signal concrete footing (±0.22 m) and relay cabinet overhang (+0.48 m) beyond sleeper ends. */
export const SIGNAL_FOOTING_CLEAR_M = 2.40
const MAX_PER_FAMILY = 48
const MAX_PLACED_SIGNALS = 128
/** Supports up to 2 lit lamps per signal (e.g. UK/FR double-amber or CH/DE/CN/OSJD/JP green+amber). */
const MAX_LAMPS = MAX_PER_FAMILY * 4
/** Radius of the glow in lamp radii. */
const GLOW_RADII = 5.5
const GLOW_GAIN = 1.5
const GLOW_FROM = 0.25
/** Trailing occupied block held at red behind the locomotive (covers 301 m consist + trailing block). */
export const BLOCK_PROTECT_BEHIND_M = 1800
/** Second trailing block showing caution as the train clears ahead. */
export const BLOCK_CAUTION_BEHIND_M = 3300

export interface SignalSite {
  s: number
  track: 1 | 2
  role: SignalRole
  family: SignalFamily
  /** Associated station stop arc-length `s` for distant/home/starter signals. */
  stopS?: number
  /** True when the associated station is a dead-end terminus with physical buffer stops. */
  isTerminus?: boolean
  /** Precomputed local track speed cap (km/h) at `s`. */
  speedLimitKmh?: number
}

export interface SignalTrainState {
  trainS: number
  speedKmh: number
  phase: StationPhase
  nextStationDistanceM: number
  daylightFactor: number
  speedLimitKmh?: number
}

export interface SignalLampLighting {
  /** Base HDR emissive gain (calibrated to AgX + bloom threshold 1.12). */
  gain: number
  /** Optical Fresnel center-core glow factor (subtle by day, warm optical bloom core at dusk/night). */
  duskGlow: number
}

interface PlacedSignalRecord {
  s: number
  track: 1 | 2
  role: SignalRole
  family: SignalFamily
  stopS: number | undefined
  isTerminus: boolean
  speedLimitKmh: number
  aspect: LiveSignalAspect
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function snap(s: number): number {
  return Math.round((s - SIGNAL_PHASE_M) / SIGNAL_SNAP_M) * SIGNAL_SNAP_M + SIGNAL_PHASE_M
}

/**
 * Compute day vs dusk/night signal lamp emissive gain and optical core intensity.
 * - Bright day (`daylightFactor ≈ 1.0`): crisp high-contrast LED (`gain ~1.32`, minimal halo).
 * - Dusk / twilight (`daylightFactor ≈ 0.15–0.55`): warm glowing bloom edge (`gain ~1.93`) without white washout.
 * - Deep night (`daylightFactor ≈ 0.0`): photocell-moderated vibrant glow (`gain ~1.80`, rich saturated lens edge).
 */
export function computeSignalLampLighting(
  daylightFactor: number,
  out: SignalLampLighting = { gain: 1.32, duskGlow: 0.16 }
): SignalLampLighting {
  const d = Number.isFinite(daylightFactor) ? clamp01(daylightFactor) : 0.85
  const duskT = clamp01((0.78 - d) / 0.63)
  const nightDim = clamp01((0.18 - d) / 0.18)
  out.gain = 1.32 + duskT * 0.64 - nightDim * 0.16
  out.duskGlow = 0.16 + duskT * 0.74
  return out
}

/**
 * Pure, zero-allocation live railway signal aspect solver driven by real train position,
 * distance to next stop, active speed limit, station motion phase, and terminus buffers.
 */
export function evaluateLiveSignalAspect(
  site: Pick<SignalSite, 's' | 'track' | 'role' | 'stopS' | 'isTerminus' | 'speedLimitKmh'>,
  state: SignalTrainState
): LiveSignalAspect {
  // Dead-end terminus buffer protection: signals beyond/facing dead-end buffers hold red.
  if (site.isTerminus && ((site.track === 1 && site.role === 'starter') || (site.track === 2 && site.role === 'home'))) {
    return 'stop'
  }

  const ds = site.s - state.trainS
  const speedCap = state.speedLimitKmh ?? site.speedLimitKmh ?? 160

  // Opposing running track (Track 2 runs -s): red on occupied opposing block & station interlockings.
  if (site.track === 2) {
    if (ds <= 250 && ds >= -BLOCK_PROTECT_BEHIND_M) return 'stop'
    if (
      site.role !== 'block' &&
      Math.abs(ds) <= 1200 &&
      (state.phase === 'dwelling' || state.phase === 'braking' || state.phase === 'approaching')
    ) {
      return 'stop'
    }
    if (site.role === 'home') return 'caution'
    if (site.role === 'distant') return 'approach'
    return 'clear'
  }

  // Track 1 (player's running direction, +s): trailing automatic block protection behind locomotive.
  if (ds <= 0) {
    if (ds >= -BLOCK_PROTECT_BEHIND_M) return 'stop'
    if (ds >= -BLOCK_CAUTION_BEHIND_M) return 'caution'
    return 'clear'
  }

  // Ahead on Track 1: starter signal holds red until departure clearance.
  if (site.role === 'starter') {
    if (site.stopS !== undefined && state.trainS <= site.stopS + 60) {
      if (state.phase === 'dwelling' || state.phase === 'braking') return 'stop'
      if (state.phase === 'approaching' && state.nextStationDistanceM <= 1800) return 'stop'
      if (state.phase === 'departing') return 'clear'
    }
    return 'clear'
  }

  // Ahead on Track 1: station home signal transitions clear -> approach -> caution as braking begins.
  if (site.role === 'home') {
    if (site.stopS !== undefined && state.trainS < site.stopS) {
      const distToStop = site.stopS - state.trainS
      if (state.phase === 'braking' || distToStop <= 1650 || speedCap <= 85) return 'caution'
      if (state.phase === 'approaching' || distToStop <= 3400 || speedCap <= 125) return 'approach'
    }
    return 'clear'
  }

  // Ahead on Track 1: distant (pre-) signal previews the home signal aspect.
  if (site.role === 'distant') {
    if (site.stopS !== undefined && state.trainS < site.stopS) {
      const distToStop = site.stopS - state.trainS
      if (state.phase === 'braking' || distToStop <= 1650) return 'caution'
      if (state.phase === 'approaching' || distToStop <= 4200 || speedCap <= 135) return 'approach'
    }
    return 'clear'
  }

  // Ahead on Track 1: automatic open-line block signal.
  if (state.phase === 'braking' && ds <= state.nextStationDistanceM) return 'caution'
  if (
    (state.phase === 'approaching' || speedCap < 120) &&
    ds <= Math.max(state.nextStationDistanceM, 2400)
  ) {
    return 'approach'
  }
  return 'clear'
}

/**
 * Signal sites in [minS, maxS]: distant / home / starter signals around every station stop for both tracks
 * (track 1 runs +s, track 2 runs -s), and automatic block signals on open line between them.
 */
export function signalSitesInRange(minS: number, maxS: number): SignalSite[] {
  const sites: SignalSite[] = []
  const reach = DISTANT_BEFORE_HOME_M + HOME_BEFORE_STOP_M + SIGNAL_SNAP_M
  const seenStops = new Set<number>()
  for (let probe = minS - reach; probe <= maxS + reach; probe += 1000) {
    const near = getNearestStationAtDistance(probe)
    if (seenStops.has(near.stopS)) continue
    seenStops.add(near.stopS)
    const stop = near.stopS
    const isTerminus = isTerminusStationIndex(near.stationIndex1Based)
    const add = (s: number, track: 1 | 2, role: SignalRole) => {
      const ss = snap(s)
      if (ss >= minS && ss <= maxS) {
        const family = signalFamilyForCountry(countryAtS(ss))
        sites.push({
          s: ss,
          track,
          role,
          family,
          stopS: stop,
          isTerminus,
          speedLimitKmh: stationZoneCapAtS(ss)
        })
      }
    }
    const stopFamily = signalFamilyForCountry(countryAtS(stop))
    add(stop - HOME_BEFORE_STOP_M, 1, 'home')
    add(stop + STARTER_AFTER_STOP_M, 1, 'starter')
    add(stop + HOME_BEFORE_STOP_M, 2, 'home')
    add(stop - STARTER_AFTER_STOP_M, 2, 'starter')
    if (familyHasDistantSignal(stopFamily)) {
      add(stop - HOME_BEFORE_STOP_M - DISTANT_BEFORE_HOME_M, 1, 'distant')
      add(stop + HOME_BEFORE_STOP_M + DISTANT_BEFORE_HOME_M, 2, 'distant')
    }
  }
  for (const { s } of sceneryMarks(minS, maxS, BLOCK_SIGNAL_SPACING_M, SIGNAL_PHASE_M)) {
    const near = getNearestStationAtDistance(s)
    if (near.distanceM < STATION_BLOCK_CLEAR_M) continue
    const cap1 = stationZoneCapAtS(s)
    const s2 = s + SIGNAL_SNAP_M * 2
    sites.push({ s, track: 1, role: 'block', family: signalFamilyForCountry(countryAtS(s)), speedLimitKmh: cap1 })
    sites.push({ s: s2, track: 2, role: 'block', family: signalFamilyForCountry(countryAtS(s2)), speedLimitKmh: stationZoneCapAtS(s2) })
  }
  return sites
}

export interface SignalPlacementContext {
  sampleLocal(s: number): SplineSample
  track2LateralM(s: number): number
  skip(s: number, smp: SplineSample): boolean
}

const FAMILY_INDEX = new Map<SignalFamily, number>(SIGNAL_FAMILIES.map((f, i) => [f, i]))

interface Placement { pool: PlacedSignalRecord[]; matrices: Float32Array; bases: Float32Array }

const newPlacement = (): Placement => ({
  pool: Array.from({ length: MAX_PLACED_SIGNALS }, () => ({
    s: 0,
    track: 1,
    role: 'block',
    family: 'de',
    stopS: undefined,
    isTerminus: false,
    speedLimitKmh: 160,
    aspect: 'clear'
  })),
  matrices: new Float32Array(MAX_PLACED_SIGNALS * 16),
  bases: new Float32Array(MAX_PLACED_SIGNALS * 16)
})

/**
 * Pooled per-country signal bodies plus one shared optical-lens emissive lamp mesh.
 * Signal bodies rebuild when the chunk window steps; live aspects and dusk/night optical
 * luminance update with zero heap allocations and zero extra draw calls.
 */
export class TracksideSignals {
  readonly group = new THREE.Group()
  private readonly bodies = new Map<SignalFamily, THREE.InstancedMesh>()
  private readonly staged = new Map<SignalFamily, InstanceStage>()
  private readonly lamps: THREE.InstancedMesh
  private readonly bodyMat: THREE.MeshStandardNodeMaterial
  private readonly lampMat: THREE.MeshBasicNodeMaterial
  private readonly lampGeom: THREE.SphereGeometry
  /** Light that the lens spreads: it keeps a lamp visible where the lens itself is smaller than a pixel. */
  private readonly glow: THREE.InstancedMesh
  private readonly uSignalGain = uniform(1.32)
  private readonly uDuskGlow = uniform(0.16)

  // Pre-allocated placement pool & scratch math (zero runtime allocations on aspect updates)
  private placed: Placement = newPlacement()
  private placedCount = 0
  /** The placement that the next rebuild fills; it changes places with the one in view. */
  private spare: Placement = newPlacement()
  private readonly bodyCounts = new Uint16Array(SIGNAL_FAMILIES.length)
  private readonly scratchBasis = new THREE.Matrix4()
  private readonly scratchM = new THREE.Matrix4()
  private readonly scratchLampM = new THREE.Matrix4()
  private readonly scratchUp = new THREE.Vector3(0, 1, 0)
  private readonly scratchFwd = new THREE.Vector3()
  private readonly scratchSide = new THREE.Vector3()
  private readonly scratchPos = new THREE.Vector3()
  private readonly scratchLampPos = new THREE.Vector3()
  private readonly scratchScale = new THREE.Vector3()
  private readonly scratchLighting: SignalLampLighting = { gain: 1.32, duskGlow: 0.16 }
  private readonly liveState: SignalTrainState = {
    trainS: 0,
    speedKmh: 0,
    phase: 'dwelling',
    nextStationDistanceM: 0,
    daylightFactor: 0.85
  }
  private unsubStore: (() => void) | null = null

  constructor() {
    this.group.name = 'TracksideSignals'
    this.bodyMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.18 })
    this.bodyMat.name = 'TracksideSignalBody'
    for (const family of SIGNAL_FAMILIES) {
      const mesh = new THREE.InstancedMesh(getSignalStyle(family).geometry, this.bodyMat, MAX_PER_FAMILY)
      mesh.name = `TracksideSignals_${family}`
      mesh.count = 0
      mesh.visible = false
      mesh.frustumCulled = false
      mesh.castShadow = false
      mesh.receiveShadow = false
      this.bodies.set(family, mesh)
      this.staged.set(family, new InstanceStage(mesh))
      this.group.add(mesh)
    }

    this.lampGeom = new THREE.SphereGeometry(1, 10, 6)
    this.lampGeom.scale(1, 1, 0.45)
    this.lampMat = new THREE.MeshBasicNodeMaterial({ toneMapped: false })
    this.lampMat.name = 'TracksideSignalLamp'
    // Optical Fresnel lens shading: saturated outer glass rim + warm optical center core at dusk/night.
    // Three.js WebGPU NodeMaterial automatically multiplies `colorNode` by `instanceColor`.
    const ndotv = abs(normalView.normalize().dot(positionViewDirection.normalize())).clamp(0.0, 1.0)
    const rim = mix(float(0.62), float(1.0), ndotv)
    const core = pow(ndotv, float(2.4)).mul(this.uDuskGlow).mul(0.52)
    this.lampMat.colorNode = vec3(rim.add(core).mul(this.uSignalGain))

    this.lamps = new THREE.InstancedMesh(this.lampGeom, this.lampMat, MAX_LAMPS)
    this.lamps.name = 'TracksideSignalLamps'
    this.lamps.count = 0
    this.lamps.visible = false
    this.lamps.frustumCulled = false
    this.lamps.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LAMPS * 3), 3)
    this.group.add(this.lamps)

    const glowMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
    glowMat.name = 'TracksideSignalGlow'
    const off = uv().sub(0.5).length().mul(2).clamp(0, 1).oneMinus()
    glowMat.colorNode = vec3(pow(off, float(3)).mul(this.uDuskGlow.mul(this.uDuskGlow)).mul(GLOW_GAIN))
    this.glow = new THREE.InstancedMesh(new THREE.CircleGeometry(GLOW_RADII, 16).rotateY(Math.PI).translate(0, 0, -1.2), glowMat, MAX_LAMPS)
    this.glow.name = 'TracksideSignalGlow'
    this.glow.count = 0
    this.glow.visible = false
    this.glow.frustumCulled = false
    this.glow.instanceMatrix = this.lamps.instanceMatrix
    this.glow.instanceColor = this.lamps.instanceColor
    this.group.add(this.glow)

    this.syncFromStoreState(useTrainStore.getState())
    this.unsubStore = useTrainStore.subscribe((state) => this.syncFromStoreState(state))
  }

  private syncFromStoreState(state: TrainState): void {
    const ls = this.liveState
    if (
      ls.trainS === state.distanceM &&
      ls.speedKmh === state.speedKmh &&
      ls.phase === state.stationPhase &&
      ls.nextStationDistanceM === state.nextStationDistanceM &&
      ls.daylightFactor === state.daylightFactor
    ) {
      return
    }
    ls.trainS = state.distanceM
    ls.speedKmh = state.speedKmh
    ls.phase = state.stationPhase
    ls.nextStationDistanceM = state.nextStationDistanceM
    ls.daylightFactor = state.daylightFactor
    ls.speedLimitKmh = undefined
    this.updateAspects(ls, false)
  }

  /** Directly drive live signal state (zero-allocation; used by tests and external callers). */
  updateLiveState(state: SignalTrainState): void {
    const ls = this.liveState
    ls.trainS = state.trainS
    ls.speedKmh = state.speedKmh
    ls.phase = state.phase
    ls.nextStationDistanceM = state.nextStationDistanceM
    ls.daylightFactor = state.daylightFactor
    ls.speedLimitKmh = state.speedLimitKmh
    this.updateAspects(ls, false)
  }

  /** Read-only snapshot of active lamp lighting uniforms and placed signal count for tests. */
  getDiagnosticsForTest(): {
    placedCount: number
    lampCount: number
    gain: number
    duskGlow: number
    aspects: ReadonlyArray<{ s: number; track: 1 | 2; role: SignalRole; aspect: LiveSignalAspect }>
  } {
    const aspects: Array<{ s: number; track: 1 | 2; role: SignalRole; aspect: LiveSignalAspect }> = []
    for (let i = 0; i < this.placedCount; i++) {
      const r = this.placed.pool[i]
      aspects.push({ s: r.s, track: r.track, role: r.role, aspect: r.aspect })
    }
    return {
      placedCount: this.placedCount,
      lampCount: this.lamps.count,
      gain: this.uSignalGain.value,
      duskGlow: this.uDuskGlow.value,
      aspects
    }
  }

  private updateAspects(state: SignalTrainState, forceRepack: boolean): void {
    const lighting = computeSignalLampLighting(state.daylightFactor, this.scratchLighting)
    this.uSignalGain.value = lighting.gain
    this.uDuskGlow.value = lighting.duskGlow

    let dirty = forceRepack
    for (let i = 0; i < this.placedCount; i++) {
      const rec = this.placed.pool[i]
      const nextAspect = evaluateLiveSignalAspect(rec, state)
      if (rec.aspect !== nextAspect) {
        rec.aspect = nextAspect
        dirty = true
      }
    }
    this.glow.visible = this.lamps.count > 0 && lighting.duskGlow > GLOW_FROM
    if (!dirty) return

    let lampCount = 0
    const m = this.scratchM
    const basis = this.scratchBasis
    const lampM = this.scratchLampM
    const lampPos = this.scratchLampPos
    const scl = this.scratchScale

    for (let i = 0; i < this.placedCount; i++) {
      const rec = this.placed.pool[i]
      const style = getSignalStyle(rec.family)
      const litLamps = style.aspectLamps[rec.aspect]
      if (lampCount + litLamps.length > MAX_LAMPS) break
      m.fromArray(this.placed.matrices, i * 16)
      basis.fromArray(this.placed.bases, i * 16)
      scl.set(style.lampRadius, style.lampRadius, style.lampRadius)
      for (let j = 0; j < litLamps.length; j++) {
        const spec = litLamps[j]
        const slot = style.slots[spec.slot]
        lampPos.set(slot.x, slot.y, slot.z - 0.012).applyMatrix4(m)
        lampM.copy(basis).scale(scl).setPosition(lampPos)
        this.lamps.setMatrixAt(lampCount, lampM)
        this.lamps.setColorAt(lampCount, LAMP_COLORS[spec.color])
        lampCount++
      }
    }

    this.lamps.count = lampCount
    this.lamps.visible = lampCount > 0
    this.glow.count = lampCount
    this.glow.visible = lampCount > 0 && this.uDuskGlow.value > GLOW_FROM
    if (lampCount > 0) {
      this.lamps.instanceMatrix.needsUpdate = true
      this.lamps.instanceColor!.needsUpdate = true
    }
  }

  rebuild(minS: number, maxS: number, ctx: SignalPlacementContext): void {
    finishSteps(this.rebuildSteps(minS, maxS, ctx))()
  }

  *rebuildSteps(minS: number, maxS: number, ctx: SignalPlacementContext): Steps<() => void> {
    const { spare } = this
    this.bodyCounts.fill(0)
    let placed = 0
    const basis = this.scratchBasis
    const m = this.scratchM
    const up = this.scratchUp
    const fwd = this.scratchFwd
    const side = this.scratchSide
    const pos = this.scratchPos

    for (const site of signalSitesInRange(minS, maxS)) {
      yield
      if (placed >= MAX_PLACED_SIGNALS) break
      const smp = ctx.sampleLocal(site.s)
      if (ctx.skip(site.s, smp)) continue
      const family = site.family
      const famIdx = FAMILY_INDEX.get(family) ?? 0
      const n = this.bodyCounts[famIdx]
      if (n >= MAX_PER_FAMILY) continue
      const dir = site.track === 1 ? 1 : -1
      const lat = clearOfTracks(site.s, site.track === 1 ? -MAST_LAT_M : ctx.track2LateralM(site.s) + MAST_LAT_M, SIGNAL_FOOTING_CLEAR_M)
      if (lat === null) continue
      fwd.set(smp.tangent.x * dir, 0, smp.tangent.z * dir).normalize()
      side.set(smp.flatRight.x, 0, smp.flatRight.z).multiplyScalar(lat < 0 ? -1 : 1)
      pos.set(smp.pos.x + smp.flatRight.x * lat, smp.pos.y - 0.28, smp.pos.z + smp.flatRight.z * lat)
      basis.makeBasis(side, up, fwd)
      m.copy(basis).setPosition(pos)
      this.staged.get(family)!.setMatrixAt(n, m)
      this.bodyCounts[famIdx] = n + 1

      const rec = spare.pool[placed]
      rec.s = site.s
      rec.track = site.track
      rec.role = site.role
      rec.family = family
      rec.stopS = site.stopS
      rec.isTerminus = Boolean(site.isTerminus)
      rec.speedLimitKmh = site.speedLimitKmh ?? 160
      m.toArray(spare.matrices, placed * 16)
      basis.toArray(spare.bases, placed * 16)
      placed++
    }

    return () => {
      this.spare = this.placed
      this.placed = spare
      this.placedCount = placed
      for (let i = 0; i < SIGNAL_FAMILIES.length; i++) this.staged.get(SIGNAL_FAMILIES[i])!.show(this.bodyCounts[i])
      this.updateAspects(this.liveState, true)
    }
  }

  dispose(): void {
    this.unsubStore?.()
    this.unsubStore = null
    this.bodyMat.dispose()
    this.lampMat.dispose()
    this.lampGeom.dispose()
    for (const mesh of this.bodies.values()) mesh.dispose()
    this.lamps.dispose()
    this.glow.geometry.dispose()
    ;(this.glow.material as THREE.Material).dispose()
    this.glow.dispose()
  }
}
