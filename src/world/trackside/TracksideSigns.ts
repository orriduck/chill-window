import * as THREE from 'three/webgpu'
import { GLOBAL_LOOP_LENGTH_M, getNearestStationAtDistance } from '../GlobalRailNetwork'
import type { SplineSample } from '../WorldSpline'
import { signalFamilyForCountry, type SignalFamily } from './signalStyles'

export type SignKind = 'distance' | 'speed'

const MILE_M = 1609.344
const SPEED_BOARD_BEFORE_STOP_M = 1500
const SIGN_SNAP_M = 60
const SIGN_LAT_M = 3.5
const MAX_SIGNS = 40
const MAX_SEGMENTS = MAX_SIGNS * 28
const MAX_PLATES = MAX_SIGNS * 2

export interface SignSite {
  s: number
  track: 1 | 2
  kind: SignKind
  family: SignalFamily
  label: string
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
}

/** Distance posts: kilometres everywhere except miles in the USA, Canada (railway miles) and the UK. */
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
  uk: { postH: 1.4, postR: 0.035, postColor: '#9aa0a3', plateW: 0.44, plateH: 0.3, border: null, face: '#ecebe6', ink: '#141516' }
}

const SPEED_LOOK: Record<SignalFamily, SignLook> = {
  ch: { postH: 2.4, postR: 0.04, postColor: '#7d8084', plateW: 0.6, plateH: 0.5, border: '#141516', face: '#ecebe6', ink: '#141516' },
  de: { postH: 2.4, postR: 0.04, postColor: '#7d8084', plateW: 0.5, plateH: 0.66, border: '#141516', face: '#ecebe6', ink: '#141516' },
  fr: { postH: 2.4, postR: 0.04, postColor: '#7d8084', plateW: 0.6, plateH: 0.5, border: '#141516', face: '#f2c418', ink: '#141516' },
  cn: { postH: 2.2, postR: 0.05, postColor: '#d8d6d0', plateW: 0.6, plateH: 0.6, border: '#141516', face: '#ecebe6', ink: '#141516' },
  osjd: { postH: 2.2, postR: 0.05, postColor: '#d8d6d0', plateW: 0.46, plateH: 0.6, border: '#141516', face: '#ecebe6', ink: '#141516' },
  jp: { postH: 2.2, postR: 0.05, postColor: '#e4e2dc', plateW: 0.6, plateH: 0.5, border: '#141516', face: '#f2c418', ink: '#141516' },
  us: { postH: 2.4, postR: 0.04, postColor: '#9aa0a3', plateW: 0.5, plateH: 0.62, border: null, face: '#ecebe6', ink: '#141516' },
  uk: { postH: 2.0, postR: 0.04, postColor: '#9aa0a3', plateW: 0.62, plateH: 0.5, border: '#141516', face: '#ecebe6', ink: '#141516' }
}

/** Seven-segment layout: [x, y, horizontal] in units of digit width, origin at the digit centre. */
const SEGMENTS: [number, number, boolean][] = [
  [0, 1, true], [0.5, 0.5, false], [0.5, -0.5, false], [0, -1, true], [-0.5, -0.5, false], [-0.5, 0.5, false], [0, 0, true]
]
const DIGIT_SEGMENTS: Record<string, number[]> = {
  '0': [0, 1, 2, 3, 4, 5], '1': [1, 2], '2': [0, 1, 6, 4, 3], '3': [0, 1, 6, 2, 3], '4': [5, 6, 1, 2],
  '5': [0, 5, 6, 2, 3], '6': [0, 5, 4, 3, 2, 6], '7': [0, 1, 2], '8': [0, 1, 2, 3, 4, 5, 6], '9': [0, 1, 2, 3, 5, 6]
}

function snap(s: number): number {
  return Math.round(s / SIGN_SNAP_M) * SIGN_SNAP_M
}

/** Distance posts on track 1 and station-approach speed boards on both tracks within [minS, maxS]. */
export function signSitesInRange(minS: number, maxS: number): SignSite[] {
  const sites: SignSite[] = []
  for (const unit of [1000, MILE_M]) {
    for (let k = Math.ceil(minS / unit); k * unit <= maxS; k++) {
      const s = k * unit
      const near = getNearestStationAtDistance(s)
      const family = signalFamilyForCountry(near.station.country)
      if (distanceUnitM(family) !== unit) continue
      const loopS = ((s % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M
      const n = Math.round(loopS / unit) % 1000
      sites.push({ s: snap(s), track: 1, kind: 'distance', family, label: String(n) })
    }
  }
  const seen = new Set<number>()
  for (let probe = minS - SPEED_BOARD_BEFORE_STOP_M; probe <= maxS + SPEED_BOARD_BEFORE_STOP_M; probe += 1000) {
    const near = getNearestStationAtDistance(probe)
    if (seen.has(near.stopS)) continue
    seen.add(near.stopS)
    const family = signalFamilyForCountry(near.station.country)
    const label = speedBoardLabel(family)
    const a = snap(near.stopS - SPEED_BOARD_BEFORE_STOP_M) + 20
    const b = snap(near.stopS + SPEED_BOARD_BEFORE_STOP_M) - 20
    if (a >= minS && a <= maxS) sites.push({ s: a, track: 1, kind: 'speed', family, label })
    if (b >= minS && b <= maxS) sites.push({ s: b, track: 2, kind: 'speed', family, label })
  }
  return sites
}

export interface SignPlacementContext {
  sampleLocal(s: number): SplineSample
  track2LateralM(s: number): number
  skip(s: number, smp: SplineSample): boolean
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

/** Lineside boards in three draws: posts, plates and seven-segment numerals, all instanced with colours. */
export class TracksideSigns {
  readonly group = new THREE.Group()
  private readonly posts: THREE.InstancedMesh
  private readonly plates: THREE.InstancedMesh
  private readonly segments: THREE.InstancedMesh
  private readonly mat: THREE.MeshStandardNodeMaterial
  private readonly inkMat: THREE.MeshStandardNodeMaterial
  private readonly postGeom = new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0)
  private readonly boxGeom = new THREE.BoxGeometry(1, 1, 1)

  constructor() {
    this.group.name = 'TracksideSigns'
    this.mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0.05 })
    this.mat.name = 'TracksideSignBoard'
    this.inkMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.7, metalness: 0 })
    this.inkMat.name = 'TracksideSignInk'
    this.posts = makeMesh(this.postGeom, this.mat, MAX_SIGNS, 'TracksideSignPosts')
    this.plates = makeMesh(this.boxGeom, this.mat, MAX_PLATES, 'TracksideSignPlates')
    this.segments = makeMesh(this.boxGeom, this.inkMat, MAX_SEGMENTS, 'TracksideSignNumerals')
    this.group.add(this.posts, this.plates, this.segments)
  }

  rebuild(minS: number, maxS: number, ctx: SignPlacementContext): void {
    let nPost = 0
    let nPlate = 0
    let nSeg = 0
    const up = new THREE.Vector3(0, 1, 0)
    const fwd = new THREE.Vector3()
    const side = new THREE.Vector3()
    const base = new THREE.Matrix4()
    const local = new THREE.Matrix4()
    const out = new THREE.Matrix4()
    const pos = new THREE.Vector3()
    const q = new THREE.Quaternion()
    const scl = new THREE.Vector3()
    const col = new THREE.Color()
    const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, c: string) => {
      local.compose(pos.set(x, y, z), q.identity(), scl.set(sx, sy, sz))
      out.multiplyMatrices(base, local)
      mesh.setMatrixAt(i, out)
      mesh.setColorAt(i, col.set(c))
    }

    for (const site of signSitesInRange(minS, maxS)) {
      if (nPost >= MAX_SIGNS || nPlate + 2 > MAX_PLATES || nSeg + site.label.length * 7 > MAX_SEGMENTS) break
      const smp = ctx.sampleLocal(site.s)
      if (ctx.skip(site.s, smp)) continue
      const look = site.kind === 'speed' ? SPEED_LOOK[site.family] : DISTANCE_LOOK[site.family]
      const dir = site.track === 1 ? 1 : -1
      const lat = site.track === 1 ? -SIGN_LAT_M : ctx.track2LateralM(site.s) + SIGN_LAT_M
      fwd.set(smp.tangent.x * dir, 0, smp.tangent.z * dir).normalize()
      side.set(smp.flatRight.x, 0, smp.flatRight.z).multiplyScalar(lat < 0 ? -1 : 1)
      base.makeBasis(side, up, fwd).setPosition(smp.pos.x + smp.flatRight.x * lat, smp.pos.y - 0.3, smp.pos.z + smp.flatRight.z * lat)

      const plateY = look.postH - look.plateH * 0.5
      put(this.posts, nPost++, 0, 0, 0.04, look.postR, look.postH - 0.02, look.postR, look.postColor)
      if (look.border) put(this.plates, nPlate++, 0, plateY, -0.01, look.plateW + 0.05, look.plateH + 0.05, 0.02, look.border)
      put(this.plates, nPlate++, 0, plateY, -0.03, look.plateW, look.plateH, 0.025, look.face)

      const chars = site.label.length
      const digitH = look.plateH * 0.62
      const digitW = Math.min(digitH * 0.55, (look.plateW * 0.82) / (chars + (chars - 1) * 0.35))
      const stroke = digitW * 0.18
      const pitch = digitW * 1.35
      for (let c = 0; c < chars; c++) {
        const cx = ((chars - 1) * 0.5 - c) * pitch
        for (const segIdx of DIGIT_SEGMENTS[site.label[c]] ?? []) {
          const [sx, sy, horizontal] = SEGMENTS[segIdx]
          const x = cx - sx * digitW
          const y = plateY + sy * digitH * 0.5
          put(this.segments, nSeg++, x, y, -0.048, horizontal ? digitW : stroke, horizontal ? stroke : digitH * 0.5, 0.008, look.ink)
        }
      }
    }

    for (const [mesh, n] of [[this.posts, nPost], [this.plates, nPlate], [this.segments, nSeg]] as const) {
      mesh.count = n
      mesh.visible = n > 0
      if (n > 0) {
        mesh.instanceMatrix.needsUpdate = true
        mesh.instanceColor!.needsUpdate = true
      }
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
