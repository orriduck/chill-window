import * as THREE from 'three/webgpu'
import { InstanceStage, type InstanceSink } from '../../core/instanceStage'
import { finishSteps, type Steps } from '../../core/slicedWork'
import { borderCrossingsInRange } from '../borderCrossing'
import { GLOBAL_LOOP_LENGTH_M, SCENERY_LOOP_M, countryAtS, getNearestStationAtDistance, sceneryMarks } from '../GlobalRailNetwork'
import { clearOfTracks } from '../stations/stationKits'
import type { SplineSample } from '../WorldSpline'
import { borderParapetAt } from './BorderCrossingStructures'
import { familyHasDistantSignal, signalFamilyForCountry, type SignalFamily } from './signalStyles'

export type SignKind = 'distance' | 'speed' | 'power-off' | 'power-on'
export type MicroSignKind = 'hectometre' | 'countdown' | 'whistle'

const MILE_M = 1609.344
const SPEED_BOARD_BEFORE_STOP_M = 1500
const BORDER_SPEED_BEFORE_NEUTRAL_M = 600
const DISTANT_SIGNAL_BEFORE_STOP_M = 1830
const WHISTLE_BOARD_BEFORE_STOP_M = 360
const HECTOMETRE_STEP_M = 200
const SIGN_SNAP_M = 60
const SIGN_LAT_M = 3.5
const BOLLARD_LAT_M = 3.25
const MAX_POSTS = 128
const MAX_PLATES = 296
const MAX_SEGMENTS = 1600

export interface SignSite {
  s: number
  track: 1 | 2
  kind: SignKind
  family: SignalFamily
  label: string
}

export interface MicroSignSite {
  s: number
  track: 1 | 2
  kind: MicroSignKind
  family: SignalFamily
  /** Stripe count (1..3) for approach countdown boards, or hectometre index (2, 4, 6, 8). */
  value: number
}

interface SignLook {
  postH: number
  postR: number
  postColor: string
  plateW: number
  plateH: number
  border: string | null
  face: string
  ink: string
  diamond?: boolean
}

/** Distance posts: kilometres everywhere (including Canada) except miles in the USA and the UK. */
export function distanceUnitM(family: SignalFamily): number {
  return family === 'us' || family === 'uk' ? MILE_M : 1000
}

/** Station-approach speed board value; DB Lf 7 and RZD boards show the speed in tens. */
export function speedBoardLabel(family: SignalFamily): string {
  if (family === 'de' || family === 'osjd') return '6'
  if (family === 'us' || family === 'uk') return '40'
  return '60'
}

const DISTANCE_LOOK: Record<SignalFamily, SignLook> = {
  ch: { postH: 1.9, postR: 0.035, postColor: '#7d8084', plateW: 0.42, plateH: 0.32, border: null, face: '#141516', ink: '#ecebe6' },
  de: { postH: 1.8, postR: 0.035, postColor: '#7d8084', plateW: 0.36, plateH: 0.5, border: '#141516', face: '#ecebe6', ink: '#141516' },
  fr: { postH: 1.6, postR: 0.035, postColor: '#7d8084', plateW: 0.4, plateH: 0.3, border: null, face: '#ecebe6', ink: '#141516' },
  cn: { postH: 1.0, postR: 0.09, postColor: '#d8d6d0', plateW: 0.42, plateH: 0.32, border: null, face: '#ecebe6', ink: '#141516' },
  osjd: { postH: 1.1, postR: 0.08, postColor: '#d8d6d0', plateW: 0.42, plateH: 0.32, border: '#141516', face: '#ecebe6', ink: '#141516' },
  jp: { postH: 1.2, postR: 0.07, postColor: '#e4e2dc', plateW: 0.36, plateH: 0.3, border: null, face: '#ecebe6', ink: '#141516' },
  us: { postH: 2.0, postR: 0.035, postColor: '#9aa0a3', plateW: 0.34, plateH: 0.46, border: null, face: '#ecebe6', ink: '#141516' },
  ca: { postH: 1.9, postR: 0.035, postColor: '#9aa0a3', plateW: 0.42, plateH: 0.34, border: '#141516', face: '#ecebe6', ink: '#141516' },
  uk: { postH: 1.4, postR: 0.035, postColor: '#9aa0a3', plateW: 0.44, plateH: 0.3, border: null, face: '#ecebe6', ink: '#141516' }
}

const SPEED_LOOK: Record<SignalFamily, SignLook> = {
  ch: { postH: 2.4, postR: 0.04, postColor: '#7d8084', plateW: 0.56, plateH: 0.56, border: '#141516', face: '#f59e0b', ink: '#141516', diamond: true },
  de: { postH: 2.4, postR: 0.04, postColor: '#7d8084', plateW: 0.5, plateH: 0.66, border: '#141516', face: '#ecebe6', ink: '#141516' },
  fr: { postH: 2.4, postR: 0.04, postColor: '#7d8084', plateW: 0.54, plateH: 0.54, border: '#141516', face: '#f2c418', ink: '#141516', diamond: true },
  cn: { postH: 2.2, postR: 0.05, postColor: '#d8d6d0', plateW: 0.6, plateH: 0.6, border: '#141516', face: '#ecebe6', ink: '#141516' },
  osjd: { postH: 2.2, postR: 0.05, postColor: '#d8d6d0', plateW: 0.46, plateH: 0.6, border: '#141516', face: '#ecebe6', ink: '#141516' },
  jp: { postH: 2.2, postR: 0.05, postColor: '#e4e2dc', plateW: 0.54, plateH: 0.54, border: '#141516', face: '#f2c418', ink: '#141516', diamond: true },
  us: { postH: 2.4, postR: 0.04, postColor: '#9aa0a3', plateW: 0.52, plateH: 0.52, border: '#141516', face: '#f2c418', ink: '#141516', diamond: true },
  ca: { postH: 2.4, postR: 0.04, postColor: '#9aa0a3', plateW: 0.56, plateH: 0.62, border: '#141516', face: '#ecebe6', ink: '#141516' },
  uk: { postH: 2.0, postR: 0.04, postColor: '#9aa0a3', plateW: 0.62, plateH: 0.5, border: '#141516', face: '#ecebe6', ink: '#141516' }
}

const POWER_OFF_LOOK: SignLook = {
  postH: 2.45,
  postR: 0.04,
  postColor: '#7d8084',
  plateW: 0.72,
  plateH: 0.42,
  border: '#141516',
  face: '#f59e0b',
  ink: '#141516'
}

const POWER_ON_LOOK: SignLook = {
  postH: 2.45,
  postR: 0.04,
  postColor: '#7d8084',
  plateW: 0.72,
  plateH: 0.42,
  border: '#141516',
  face: '#15803d',
  ink: '#ecebe6'
}

/** Seven-segment layout: [x, y, horizontal] in units of digit width, origin at the digit centre. */
const SEGMENTS: [number, number, boolean][] = [
  [0, 1, true], [0.5, 0.5, false], [0.5, -0.5, false], [0, -1, true], [-0.5, -0.5, false], [-0.5, 0.5, false], [0, 0, true]
]
const DIGIT_SEGMENTS: Record<string, number[]> = {
  '0': [0, 1, 2, 3, 4, 5], '1': [1, 2], '2': [0, 1, 6, 4, 3], '3': [0, 1, 6, 2, 3], '4': [5, 6, 1, 2],
  '5': [0, 5, 6, 2, 3], '6': [0, 5, 4, 3, 2, 6], '7': [0, 1, 2], '8': [0, 1, 2, 3, 4, 5, 6], '9': [0, 1, 2, 3, 5, 6]
}

const C_PLINTH = '#9c9992'
const C_CLAMP = '#5c6066'
const C_WHITE = '#ecebe6'
const C_BLACK = '#141516'
const C_AMBER_CAP = '#f2c418'

function snap(s: number): number {
  return Math.round(s / SIGN_SNAP_M) * SIGN_SNAP_M
}

/** Distance posts on track 1, station-approach speed boards, and border neutral-section POWER OFF / POWER ON boards within [minS, maxS]. */
export function signSitesInRange(minS: number, maxS: number): SignSite[] {
  const sites: SignSite[] = []
  for (const unit of [1000, MILE_M]) {
    for (const { s, k } of sceneryMarks(minS, maxS, unit)) {
      const family = signalFamilyForCountry(countryAtS(s))
      if (distanceUnitM(family) !== unit) continue
      const loopS = (((k * unit) % SCENERY_LOOP_M) + SCENERY_LOOP_M) % SCENERY_LOOP_M
      const n = Math.round(loopS / unit) % 1000
      sites.push({ s: snap(s), track: 1, kind: 'distance', family, label: String(n) })
    }
  }
  const seen = new Set<number>()
  for (let probe = minS - SPEED_BOARD_BEFORE_STOP_M; probe <= maxS + SPEED_BOARD_BEFORE_STOP_M; probe += 1000) {
    const near = getNearestStationAtDistance(probe)
    if (seen.has(near.stopS)) continue
    seen.add(near.stopS)
    const a = snap(near.stopS - SPEED_BOARD_BEFORE_STOP_M) + 20
    const b = snap(near.stopS + SPEED_BOARD_BEFORE_STOP_M) - 20
    if (a >= minS && a <= maxS) {
      const famA = signalFamilyForCountry(countryAtS(a))
      sites.push({ s: a, track: 1, kind: 'speed', family: famA, label: speedBoardLabel(famA) })
    }
    if (b >= minS && b <= maxS) {
      const famB = signalFamilyForCountry(countryAtS(b))
      sites.push({ s: b, track: 2, kind: 'speed', family: famB, label: speedBoardLabel(famB) })
    }
  }

  // Neutral-section POWER OFF / POWER ON boards and approach speed board around international crossings
  const borderPad = BORDER_SPEED_BEFORE_NEUTRAL_M + 300
  const lo = minS - borderPad
  const hi = maxS + borderPad
  const lapStart = Math.floor(lo / GLOBAL_LOOP_LENGTH_M)
  const lapEnd = Math.floor(hi / GLOBAL_LOOP_LENGTH_M)
  for (const spec of borderCrossingsInRange(lo, hi)) {
    if (!spec.neutralSection) continue
    const half = spec.neutralHalfSpanM
    for (let lap = lapStart; lap <= lapEnd; lap++) {
      const worldBorderS = lap * GLOBAL_LOOP_LENGTH_M + spec.borderS
      if (worldBorderS < lo || worldBorderS > hi) continue
      const off1 = worldBorderS - half
      const on1 = worldBorderS + half
      const warn1 = off1 - BORDER_SPEED_BEFORE_NEUTRAL_M
      const warn2 = on1 + BORDER_SPEED_BEFORE_NEUTRAL_M
      if (warn1 >= minS && warn1 <= maxS) {
        sites.push({ s: warn1, track: 1, kind: 'speed', family: signalFamilyForCountry(countryAtS(warn1)), label: String(Math.round(spec.targetSpeedKmh)) })
      }
      if (off1 >= minS && off1 <= maxS) {
        sites.push({ s: off1, track: 1, kind: 'power-off', family: signalFamilyForCountry(countryAtS(off1)), label: 'OFF' })
      }
      if (on1 >= minS && on1 <= maxS) {
        sites.push({ s: on1, track: 1, kind: 'power-on', family: signalFamilyForCountry(countryAtS(on1)), label: 'ON' })
      }
      if (on1 >= minS && on1 <= maxS) {
        sites.push({ s: on1, track: 2, kind: 'power-off', family: signalFamilyForCountry(countryAtS(on1)), label: 'OFF' })
      }
      if (off1 >= minS && off1 <= maxS) {
        sites.push({ s: off1, track: 2, kind: 'power-on', family: signalFamilyForCountry(countryAtS(off1)), label: 'ON' })
      }
      if (warn2 >= minS && warn2 <= maxS) {
        sites.push({ s: warn2, track: 2, kind: 'speed', family: signalFamilyForCountry(countryAtS(warn2)), label: String(Math.round(spec.targetSpeedKmh)) })
      }
    }
  }
  return sites
}

/**
 * Enriched lineside micro-detail boards (200 m hectometre bollards, 3-2-1 distant approach countdown
 * chevron boards, and station-throat whistle boards) rendered into the exact same 3 instanced meshes.
 */
export function microDetailSitesInRange(minS: number, maxS: number): MicroSignSite[] {
  const sites: MicroSignSite[] = []

  // 1. Station-approach countdown markers (3, 2, 1 stripes before distant/home signal) + whistle boards
  const seen = new Set<number>()
  const reach = DISTANT_SIGNAL_BEFORE_STOP_M + 400
  for (let probe = minS - reach; probe <= maxS + reach; probe += 1000) {
    const near = getNearestStationAtDistance(probe)
    if (seen.has(near.stopS)) continue
    seen.add(near.stopS)
    const stop = near.stopS

    const whistleS = snap(stop - WHISTLE_BOARD_BEFORE_STOP_M) + 12
    if (whistleS >= minS && whistleS <= maxS) {
      sites.push({ s: whistleS, track: 1, kind: 'whistle', family: signalFamilyForCountry(countryAtS(whistleS)), value: 1 })
    }

    const stopFamily = signalFamilyForCountry(countryAtS(stop))
    const baseBefore = familyHasDistantSignal(stopFamily) ? DISTANT_SIGNAL_BEFORE_STOP_M : 630
    for (let stripes = 1; stripes <= 3; stripes++) {
      const s = snap(stop - baseBefore - stripes * 100) + 12
      if (s >= minS && s <= maxS) {
        sites.push({ s, track: 1, kind: 'countdown', family: signalFamilyForCountry(countryAtS(s)), value: stripes })
      }
    }
  }

  // 2. 200 m intermediate hectometre / cess reflector bollards on open line (skips km posts)
  for (const { s, k } of sceneryMarks(minS, maxS, HECTOMETRE_STEP_M)) {
    const mod5 = ((k % 5) + 5) % 5
    if (mod5 === 0) continue // km post already stands here
    const near = getNearestStationAtDistance(s)
    if (near.distanceM < 420) continue
    const family = signalFamilyForCountry(countryAtS(s))
    sites.push({ s, track: 1, kind: 'hectometre', family, value: mod5 * 2 })
  }

  return sites
}

export interface SignPlacementContext {
  sampleLocal(s: number): SplineSample
  track2LateralM(s: number): number
  skip(s: number, smp: SplineSample): boolean
  nearLevelCrossing?(s: number): boolean
}

function makeMesh(geom: THREE.BufferGeometry, mat: THREE.Material, max: number, name: string): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geom, mat, max)
  mesh.name = name
  mesh.count = 0
  mesh.visible = false
  mesh.frustumCulled = false
  mesh.castShadow = false
  mesh.receiveShadow = false
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3)
  return mesh
}

/**
 * Lineside boards and micro-detail markers in three draws total:
 * posts, plates (including plinths & diamond speed plaques), and seven-segment numerals/chevrons.
 */
export class TracksideSigns {
  readonly group = new THREE.Group()
  private readonly posts: THREE.InstancedMesh
  private readonly plates: THREE.InstancedMesh
  private readonly segments: THREE.InstancedMesh
  private readonly mat: THREE.MeshStandardNodeMaterial
  private readonly inkMat: THREE.MeshStandardNodeMaterial
  private readonly postGeom = new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0)
  private readonly boxGeom = new THREE.BoxGeometry(1, 1, 1)

  private readonly staged: Record<'posts' | 'plates' | 'segments', InstanceStage>
  // Hoisted scratch math for zero runtime allocations inside rebuild()
  private readonly up = new THREE.Vector3(0, 1, 0)
  private readonly zAxis = new THREE.Vector3(0, 0, 1)
  private readonly fwd = new THREE.Vector3()
  private readonly side = new THREE.Vector3()
  private readonly base = new THREE.Matrix4()
  private readonly local = new THREE.Matrix4()
  private readonly out = new THREE.Matrix4()
  private readonly pos = new THREE.Vector3()
  private readonly q = new THREE.Quaternion()
  private readonly scl = new THREE.Vector3()
  private readonly col = new THREE.Color()

  constructor() {
    this.group.name = 'TracksideSigns'
    this.mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.52, metalness: 0.08 })
    this.mat.name = 'TracksideSignBoard'
    this.inkMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.68, metalness: 0 })
    this.inkMat.name = 'TracksideSignInk'
    this.posts = makeMesh(this.postGeom, this.mat, MAX_POSTS, 'TracksideSignPosts')
    this.plates = makeMesh(this.boxGeom, this.mat, MAX_PLATES, 'TracksideSignPlates')
    this.segments = makeMesh(this.boxGeom, this.inkMat, MAX_SEGMENTS, 'TracksideSignNumerals')
    this.group.add(this.posts, this.plates, this.segments)
    this.staged = { posts: new InstanceStage(this.posts), plates: new InstanceStage(this.plates), segments: new InstanceStage(this.segments) }
  }

  private put(
    mesh: InstanceSink,
    i: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    c: string,
    rotZ = 0
  ): void {
    if (rotZ !== 0) this.q.setFromAxisAngle(this.zAxis, rotZ)
    else this.q.identity()
    this.local.compose(this.pos.set(x, y, z), this.q, this.scl.set(sx, sy, sz))
    this.out.multiplyMatrices(this.base, this.local)
    mesh.setMatrixAt(i, this.out)
    mesh.setColorAt(i, this.col.set(c))
  }

  private setBaseFrame(s: number, smp: SplineSample, track: 1 | 2, latM: number, track2LatM: number, upM = -0.3): boolean {
    const dir = track === 1 ? 1 : -1
    const lat = clearOfTracks(s, track === 1 ? -latM : track2LatM + latM)
    if (lat === null) return false
    this.fwd.set(smp.tangent.x * dir, 0, smp.tangent.z * dir).normalize()
    this.side.set(smp.flatRight.x, 0, smp.flatRight.z).multiplyScalar(lat < 0 ? -1 : 1)
    this.base
      .makeBasis(this.side, this.up, this.fwd)
      .setPosition(smp.pos.x + smp.flatRight.x * lat, smp.pos.y + upM, smp.pos.z + smp.flatRight.z * lat)
    return true
  }

  rebuild(minS: number, maxS: number, ctx: SignPlacementContext): void {
    finishSteps(this.rebuildSteps(minS, maxS, ctx))()
  }

  *rebuildSteps(minS: number, maxS: number, ctx: SignPlacementContext): Steps<() => void> {
    const { posts, plates, segments } = this.staged
    let nPost = 0
    let nPlate = 0
    let nSeg = 0

    // 1. Primary distance posts, speed boards & neutral-section POWER OFF / POWER ON boards
    for (const site of signSitesInRange(minS, maxS)) {
      yield
      const isPowerBoard = site.kind === 'power-off' || site.kind === 'power-on'
      const segNeed = isPowerBoard ? 16 : site.label.length * 7
      if (nPost >= MAX_POSTS || nPlate + 4 > MAX_PLATES || nSeg + segNeed > MAX_SEGMENTS) break
      const smp = ctx.sampleLocal(site.s)
      if (ctx.skip(site.s, smp) || (!isPowerBoard && ctx.nearLevelCrossing?.(site.s))) continue
      const look =
        site.kind === 'power-off'
          ? POWER_OFF_LOOK
          : site.kind === 'power-on'
            ? POWER_ON_LOOK
            : site.kind === 'speed'
              ? SPEED_LOOK[site.family]
              : DISTANCE_LOOK[site.family]
      const mount = isPowerBoard ? borderParapetAt(site.s) : null
      if (!this.setBaseFrame(site.s, smp, site.track, mount?.lateralM ?? SIGN_LAT_M, ctx.track2LateralM(site.s), mount?.upM)) continue

      const plateY = look.postH - look.plateH * 0.5
      const rotZ = look.diamond ? Math.PI * 0.25 : 0
      this.put(posts, nPost++, 0, 0, 0.04, look.postR, look.postH - 0.02, look.postR, look.postColor)
      // Concrete foundation collar + rear mounting bracket
      this.put(plates, nPlate++, 0, 0.09, 0.04, 0.22, 0.18, 0.22, C_PLINTH)
      this.put(plates, nPlate++, 0, plateY, 0.015, look.plateW * 0.65, 0.055, 0.04, C_CLAMP)
      if (look.border) {
        this.put(plates, nPlate++, 0, plateY, -0.01, look.plateW + 0.055, look.plateH + 0.055, 0.02, look.border, rotZ)
      }
      this.put(plates, nPlate++, 0, plateY, -0.03, look.plateW, look.plateH, 0.025, look.face, rotZ)

      if (site.kind === 'power-off') {
        // High-contrast 'OFF' block glyphs (+x is left when facing approaching train along -z)
        const stroke = 0.034
        const h = 0.22
        const halfH = h * 0.5 - stroke * 0.5
        // 'O' at cx = +0.20
        this.put(segments, nSeg++, 0.252, plateY, -0.048, stroke, h, 0.008, look.ink)
        this.put(segments, nSeg++, 0.148, plateY, -0.048, stroke, h, 0.008, look.ink)
        this.put(segments, nSeg++, 0.20, plateY + halfH, -0.048, 0.138, stroke, 0.008, look.ink)
        this.put(segments, nSeg++, 0.20, plateY - halfH, -0.048, 0.138, stroke, 0.008, look.ink)
        // 'F' at cx = 0.0
        this.put(segments, nSeg++, 0.052, plateY, -0.048, stroke, h, 0.008, look.ink)
        this.put(segments, nSeg++, 0.0, plateY + halfH, -0.048, 0.138, stroke, 0.008, look.ink)
        this.put(segments, nSeg++, 0.012, plateY + 0.005, -0.048, 0.114, stroke, 0.008, look.ink)
        // 'F' at cx = -0.20
        this.put(segments, nSeg++, -0.148, plateY, -0.048, stroke, h, 0.008, look.ink)
        this.put(segments, nSeg++, -0.20, plateY + halfH, -0.048, 0.138, stroke, 0.008, look.ink)
        this.put(segments, nSeg++, -0.188, plateY + 0.005, -0.048, 0.114, stroke, 0.008, look.ink)
        // Top/bottom broken-breaker indicator bars (UIC EL1 cue)
        this.put(segments, nSeg++, 0.19, plateY + 0.165, -0.048, 0.22, 0.024, 0.008, look.ink)
        this.put(segments, nSeg++, -0.19, plateY + 0.165, -0.048, 0.22, 0.024, 0.008, look.ink)
        continue
      }

      if (site.kind === 'power-on') {
        // High-contrast 'ON' block glyphs (+x is left when facing approaching train along -z)
        const stroke = 0.036
        const h = 0.22
        const halfH = h * 0.5 - stroke * 0.5
        // 'O' at cx = +0.13
        this.put(segments, nSeg++, 0.185, plateY, -0.048, stroke, h, 0.008, look.ink)
        this.put(segments, nSeg++, 0.075, plateY, -0.048, stroke, h, 0.008, look.ink)
        this.put(segments, nSeg++, 0.13, plateY + halfH, -0.048, 0.146, stroke, 0.008, look.ink)
        this.put(segments, nSeg++, 0.13, plateY - halfH, -0.048, 0.146, stroke, 0.008, look.ink)
        // 'N' at cx = -0.13
        this.put(segments, nSeg++, -0.075, plateY, -0.048, stroke, h, 0.008, look.ink)
        this.put(segments, nSeg++, -0.185, plateY, -0.048, stroke, h, 0.008, look.ink)
        this.put(segments, nSeg++, -0.13, plateY, -0.048, stroke, 0.23, 0.008, look.ink, -0.52)
        // Continuous closed-breaker top bar (UIC EL2 cue)
        this.put(segments, nSeg++, 0, plateY + 0.165, -0.048, 0.58, 0.026, 0.008, look.ink)
        continue
      }

      // Numeric digits (remain upright even inside diamond speed-limit plaques)
      const chars = site.label.length
      const digitScale = look.diamond ? 0.5 : 0.62
      const digitH = look.plateH * digitScale
      const digitW = Math.min(digitH * 0.55, (look.plateW * (look.diamond ? 0.66 : 0.82)) / (chars + (chars - 1) * 0.35))
      const stroke = digitW * 0.18
      const pitch = digitW * 1.35
      for (let c = 0; c < chars; c++) {
        const cx = ((chars - 1) * 0.5 - c) * pitch
        for (const segIdx of DIGIT_SEGMENTS[site.label[c]] ?? []) {
          const [sx, sy, horizontal] = SEGMENTS[segIdx]
          const x = cx - sx * digitW
          const y = plateY + sy * digitH * 0.5
          this.put(
            segments,
            nSeg++,
            x,
            y,
            -0.048,
            horizontal ? digitW : stroke,
            horizontal ? stroke : digitH * 0.5,
            0.008,
            look.ink
          )
        }
      }
    }

    // 2. Micro-details: approach countdown chevron boards, whistle boards & 200 m hectometre bollards
    for (const site of microDetailSitesInRange(minS, maxS)) {
      yield
      if (nPost >= MAX_POSTS || nPlate + 3 > MAX_PLATES || nSeg + 5 > MAX_SEGMENTS) break
      const smp = ctx.sampleLocal(site.s)
      if (ctx.skip(site.s, smp) || ctx.nearLevelCrossing?.(site.s)) continue

      if (site.kind === 'hectometre') {
        if (!this.setBaseFrame(site.s, smp, site.track, BOLLARD_LAT_M, ctx.track2LateralM(site.s))) continue
        const darkBody = site.family === 'ch' || site.family === 'de'
        this.put(posts, nPost++, 0, 0, 0.02, 0.042, 0.72, 0.042, darkBody ? '#2a2c30' : '#d8d6d0')
        this.put(plates, nPlate++, 0, 0.58, -0.022, 0.14, 0.12, 0.02, darkBody ? C_WHITE : C_BLACK)
        this.put(plates, nPlate++, 0, 0.43, -0.02, 0.14, 0.045, 0.018, C_AMBER_CAP)
      } else if (site.kind === 'countdown') {
        if (!this.setBaseFrame(site.s, smp, site.track, SIGN_LAT_M, ctx.track2LateralM(site.s))) continue
        const postH = 1.65
        const plateH = 0.78
        const plateW = 0.28
        const plateY = postH - plateH * 0.5
        this.put(posts, nPost++, 0, 0, 0.04, 0.032, postH - 0.02, 0.032, '#7d8084')
        this.put(plates, nPlate++, 0, plateY, -0.01, plateW + 0.04, plateH + 0.04, 0.018, C_BLACK)
        this.put(plates, nPlate++, 0, plateY, -0.028, plateW, plateH, 0.02, C_WHITE)
        // 1, 2, or 3 diagonal black countdown stripes (Ne 3 / Repere style)
        for (let st = 0; st < site.value; st++) {
          const sy = plateY + (st - (site.value - 1) * 0.5) * 0.2
          this.put(segments, nSeg++, 0, sy, -0.044, plateW * 0.86, 0.065, 0.008, C_BLACK, 0.36)
        }
      } else {
        // Whistle board ('P' / 'W' compact trackside marker before station throat)
        if (!this.setBaseFrame(site.s, smp, site.track, SIGN_LAT_M, ctx.track2LateralM(site.s))) continue
        const postH = 1.7
        const plateW = 0.34
        const plateH = 0.46
        const plateY = postH - plateH * 0.5
        this.put(posts, nPost++, 0, 0, 0.04, 0.032, postH - 0.02, 0.032, '#7d8084')
        this.put(plates, nPlate++, 0, plateY, -0.01, plateW + 0.045, plateH + 0.045, 0.018, C_BLACK)
        this.put(plates, nPlate++, 0, plateY, -0.028, plateW, plateH, 0.02, C_WHITE)
        // Crisp 'P' glyph built from 4 bar segments (0 extra draw calls)
        this.put(segments, nSeg++, 0.065, plateY, -0.044, 0.042, 0.28, 0.008, C_BLACK)
        this.put(segments, nSeg++, 0.0, plateY + 0.115, -0.044, 0.14, 0.042, 0.008, C_BLACK)
        this.put(segments, nSeg++, 0.0, plateY + 0.005, -0.044, 0.14, 0.042, 0.008, C_BLACK)
        this.put(segments, nSeg++, -0.055, plateY + 0.06, -0.044, 0.042, 0.13, 0.008, C_BLACK)
      }
    }

    return () => {
      posts.show(nPost)
      plates.show(nPlate)
      segments.show(nSeg)
    }
  }

  dispose(): void {
    this.mat.dispose()
    this.inkMat.dispose()
    this.postGeom.dispose()
    this.boxGeom.dispose()
    this.posts.dispose()
    this.plates.dispose()
    this.segments.dispose()
  }
}
