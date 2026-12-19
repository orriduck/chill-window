import * as THREE from 'three/webgpu'
import { getNearestStationAtDistance } from '../GlobalRailNetwork'
import type { SplineSample } from '../WorldSpline'
import {
  LAMP_COLORS,
  SIGNAL_FAMILIES,
  familyHasDistantSignal,
  getSignalStyle,
  signalFamilyForCountry,
  type SignalAspect,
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
const MAX_PER_FAMILY = 48

export interface SignalSite {
  s: number
  track: 1 | 2
  role: SignalRole
  family: SignalFamily
}

function snap(s: number): number {
  return Math.round((s - SIGNAL_PHASE_M) / SIGNAL_SNAP_M) * SIGNAL_SNAP_M + SIGNAL_PHASE_M
}

function aspectFor(role: SignalRole): SignalAspect {
  return role === 'distant' || role === 'home' ? 'caution' : 'clear'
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
    const family = signalFamilyForCountry(near.station.country)
    const stop = near.stopS
    const add = (s: number, track: 1 | 2, role: SignalRole) => {
      const ss = snap(s)
      if (ss >= minS && ss <= maxS) sites.push({ s: ss, track, role, family })
    }
    add(stop - HOME_BEFORE_STOP_M, 1, 'home')
    add(stop + STARTER_AFTER_STOP_M, 1, 'starter')
    add(stop + HOME_BEFORE_STOP_M, 2, 'home')
    add(stop - STARTER_AFTER_STOP_M, 2, 'starter')
    if (familyHasDistantSignal(family)) {
      add(stop - HOME_BEFORE_STOP_M - DISTANT_BEFORE_HOME_M, 1, 'distant')
      add(stop + HOME_BEFORE_STOP_M + DISTANT_BEFORE_HOME_M, 2, 'distant')
    }
  }
  const firstBlock = Math.ceil((minS - SIGNAL_PHASE_M) / BLOCK_SIGNAL_SPACING_M)
  for (let k = firstBlock; k * BLOCK_SIGNAL_SPACING_M + SIGNAL_PHASE_M <= maxS; k++) {
    const s = k * BLOCK_SIGNAL_SPACING_M + SIGNAL_PHASE_M
    const near = getNearestStationAtDistance(s)
    if (near.distanceM < STATION_BLOCK_CLEAR_M) continue
    const family = signalFamilyForCountry(near.station.country)
    sites.push({ s, track: 1, role: 'block', family })
    sites.push({ s: s + SIGNAL_SNAP_M * 2, track: 2, role: 'block', family })
  }
  return sites
}

export interface SignalPlacementContext {
  sampleLocal(s: number): SplineSample
  track2LateralM(s: number): number
  skip(s: number, smp: SplineSample): boolean
}

/** Pooled per-country signal bodies plus one shared emissive lamp mesh; rebuilt when the chunk window steps. */
export class TracksideSignals {
  readonly group = new THREE.Group()
  private readonly bodies = new Map<SignalFamily, THREE.InstancedMesh>()
  private readonly lamps: THREE.InstancedMesh
  private readonly bodyMat: THREE.MeshStandardNodeMaterial
  private readonly lampMat: THREE.MeshBasicNodeMaterial
  private readonly lampGeom: THREE.SphereGeometry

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
      this.group.add(mesh)
    }
    this.lampGeom = new THREE.SphereGeometry(1, 10, 6)
    this.lampGeom.scale(1, 1, 0.45)
    this.lampMat = new THREE.MeshBasicNodeMaterial({ toneMapped: false })
    this.lampMat.name = 'TracksideSignalLamp'
    this.lamps = new THREE.InstancedMesh(this.lampGeom, this.lampMat, MAX_PER_FAMILY * 2)
    this.lamps.name = 'TracksideSignalLamps'
    this.lamps.count = 0
    this.lamps.visible = false
    this.lamps.frustumCulled = false
    this.lamps.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PER_FAMILY * 2 * 3), 3)
    this.group.add(this.lamps)
  }

  rebuild(minS: number, maxS: number, ctx: SignalPlacementContext): void {
    const counts = new Map<SignalFamily, number>()
    let lampCount = 0
    const basis = new THREE.Matrix4()
    const m = new THREE.Matrix4()
    const lampM = new THREE.Matrix4()
    const up = new THREE.Vector3(0, 1, 0)
    const fwd = new THREE.Vector3()
    const side = new THREE.Vector3()
    const pos = new THREE.Vector3()
    const lampPos = new THREE.Vector3()

    for (const site of signalSitesInRange(minS, maxS)) {
      const smp = ctx.sampleLocal(site.s)
      if (ctx.skip(site.s, smp)) continue
      const family = site.family
      const n = counts.get(family) ?? 0
      if (n >= MAX_PER_FAMILY || lampCount >= MAX_PER_FAMILY * 2) continue
      const style = getSignalStyle(family)
      const dir = site.track === 1 ? 1 : -1
      const lat = site.track === 1 ? -MAST_LAT_M : ctx.track2LateralM(site.s) + MAST_LAT_M
      fwd.set(smp.tangent.x * dir, 0, smp.tangent.z * dir).normalize()
      side.set(smp.flatRight.x, 0, smp.flatRight.z).multiplyScalar(lat < 0 ? -1 : 1)
      pos.set(smp.pos.x + smp.flatRight.x * lat, smp.pos.y - 0.28, smp.pos.z + smp.flatRight.z * lat)
      basis.makeBasis(side, up, fwd)
      m.copy(basis).setPosition(pos)
      const body = this.bodies.get(family)!
      body.setMatrixAt(n, m)
      counts.set(family, n + 1)

      const aspect = aspectFor(site.role)
      const slot = style.slots[style.aspectSlot[aspect]]
      lampPos.set(slot.x, slot.y, slot.z - 0.01).applyMatrix4(m)
      lampM.copy(basis).scale(new THREE.Vector3(style.lampRadius, style.lampRadius, style.lampRadius)).setPosition(lampPos)
      this.lamps.setMatrixAt(lampCount, lampM)
      this.lamps.setColorAt(lampCount, LAMP_COLORS[aspect])
      lampCount++
    }

    for (const [family, mesh] of this.bodies) {
      const n = counts.get(family) ?? 0
      mesh.count = n
      mesh.visible = n > 0
      if (n > 0) mesh.instanceMatrix.needsUpdate = true
    }
    this.lamps.count = lampCount
    this.lamps.visible = lampCount > 0
    if (lampCount > 0) {
      this.lamps.instanceMatrix.needsUpdate = true
      this.lamps.instanceColor!.needsUpdate = true
    }
  }

  dispose(): void {
    this.bodyMat.dispose()
    this.lampMat.dispose()
    this.lampGeom.dispose()
    for (const mesh of this.bodies.values()) mesh.dispose()
    this.lamps.dispose()
  }
}
