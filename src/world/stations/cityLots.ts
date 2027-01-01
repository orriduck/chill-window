import * as THREE from 'three/webgpu'
import { LOT_ASPHALT, PAVING, PITCH_TURF, ROAD_MARK_CODE, SURF_PLAIN, orientTri, pick, pushVert, rgb, roadLiftM, upTri, type Acc } from './StationKitGeometry'
import type { CityHouse } from './cityHouses'
import type { SideDeck, laySideDecks } from './sideDecks'
import type { SideRail } from './sideRails'
import { streetPropColourHex, type StreetPropGeometries } from './streetPropGeometry'

const WALK = 0, DRIVE = 1, LOT = 2, SQUARE = 3, TURF = 4, COURT = 5, YARD = 6, GRIT = 7
/** Street trees stand on these. */
export const PAVED_KINDS: ReadonlySet<number> = new Set([WALK, SQUARE, YARD, GRIT])
/** [kind, metres from the start of the leg, rings of steps in decimetres, frame of the stalls, parked cars as x, z, heading]. */
export type CityLotRow = readonly [kind: number, at: number, rings: readonly (readonly number[])[], frame?: readonly number[], cars?: readonly number[]]
/** Footways, car parks, drives and pitches, the large buildings in their real outlines, and the trees as x, z in the world and the radius of the crown. */
export interface CityLand { lots: CityLot[]; houses: CityHouse[]; trees: number[]; rails: SideRail[]; decks: SideDeck[]; layDecks: typeof laySideDecks }
export interface CityLot { kind: number; past: number; rings: THREE.Vector2[][]; frame?: readonly number[]; cars?: readonly number[] }

/** Street class of a drive: plain asphalt without marks. */
const DRIVE_CLS = 9
const KERB_M = 0.11, SKIRT_M = 0.4
const LIFT_M: Record<number, number> = { [WALK]: roadLiftM(6) + KERB_M, [DRIVE]: 0.21, [LOT]: 0.18, [COURT]: 0.21, [YARD]: 0.23 }
/** Railway land: stones between the tracks. */
const STONES = [0x5c5852, 0x5a5650, 0x5e5a53]
const LIFT_ELSE_M = 0.11
const KERB = rgb(0xa09c94), FLAGS = [0x9a968d, 0x928e86, 0xa19c92]
/** Longer edges are split, so that an area follows the ground. */
const EDGE_M = 9, FINE_EDGE_M = 4
/** Steeper land is a bank or the foot of a wall, and no one paves it. */
const STEEPEST = 0.28
/** With more of it than this on a bank, a pavement is left out: the rest would lie there in splinters. */
const BANK_SHARE = 0.3
/** The lot material reads the frame of the stalls from the span of a corner beyond this number. */
export const STALL_SPAN_M = 2_013
const LOTS_PER_CLOCK_CHECK = 24
const CAR_CELL_M = 300

/** Steps of x and z and the radius of the crown in decimetres -> x, z and radius in metres. */
export function decodeTrees(steps: readonly number[]): number[] {
  const at = [0, 0]
  return steps.map((v, i) => (i % 3 === 2 ? v : (at[i % 3] += v)) / 10)
}

export function decodeCityLots(rows: readonly CityLotRow[], pastOf: (d: number) => number): CityLot[] {
  return rows.map(([kind, at, rings, frame, cars]) => ({
    kind, past: pastOf(at), frame, cars,
    rings: rings.map((r) => {
      const out: THREE.Vector2[] = []
      let x = 0, z = 0
      for (let i = 0; i < r.length; i += 2) out.push(new THREE.Vector2((x += r[i]) / 10, (z += r[i + 1]) / 10))
      return out
    })
  }))
}

const DRIVE_SIDE_M = 1
/** Whether a place lies on a drive or just beside it. */
export function onDrives(lots: readonly CityLot[]): (x: number, z: number) => boolean {
  const drives = lots.filter((l) => l.kind === DRIVE).map(({ rings }) => ({ rings, box: new THREE.Box2().setFromPoints(rings[0]).expandByScalar(DRIVE_SIDE_M) })), p = new THREE.Vector2()
  const inRing = (r: readonly THREE.Vector2[], x: number, z: number) => r.reduce((odd, a, i) => { const b = r[(i || r.length) - 1]; return (a.y > z) !== (b.y > z) && x < ((b.x - a.x) * (z - a.y)) / (b.y - a.y) + a.x ? !odd : odd }, false)
  return (x, z) => drives.some(({ rings, box }) => box.containsPoint(p.set(x, z)) && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => rings.filter((r) => inRing(r, x + i * DRIVE_SIDE_M, z + j * DRIVE_SIDE_M)).length % 2 === 1))
}

/** Footways with kerbs, drives, car parks and pitches on the land beside the line, in the mesh of the streets. */
export function* layCityLots(acc: Acc, lots: readonly CityLot[], ground: (x: number, z: number) => number, anchor: { x: number; y: number; z: number }, dryM: number): Generator<void, void, void> {
  for (const [n, { kind, rings, frame }] of lots.entries()) {
    if (n % LOTS_PER_CLOCK_CHECK === 0) yield
    const lift = LIFT_M[kind] ?? LIFT_ELSE_M, seen = new Map<string, number>(), heights = new Map<string, number>()
    const key = (p: THREE.Vector2) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`
    const y = (p: THREE.Vector2) => { const k = key(p); let h = heights.get(k); if (h === undefined) heights.set(k, h = ground(p.x, p.y)); return h }
    const drive = kind === DRIVE || kind === COURT || kind === YARD
    const tint: [number, number, number] = drive ? [kind === YARD ? 0 : 3.5 / 16, 0, 1] : rgb(pick(kind === WALK ? FLAGS : kind === LOT ? LOT_ASPHALT : kind === TURF ? PITCH_TURF : kind === GRIT ? STONES : PAVING, n * 23 + 5))
    const surf = drive ? ROAD_MARK_CODE + DRIVE_CLS : SURF_PLAIN, [fx, fz, turn] = frame ?? [0, 0, 0], c = Math.cos(turn), s = Math.sin(turn)
    const vert = (p: THREE.Vector2) => {
      const k = key(p)
      let v = seen.get(k)
      if (v === undefined) {
        const dx = p.x - fx, dz = p.y - fz
        seen.set(k, v = pushVert(acc, p.x - anchor.x, y(p) + lift - anchor.y, p.y - anchor.z, 0, 1, 0, tint, surf, frame ? STALL_SPAN_M + dx * c + dz * s : 0, frame ? STALL_SPAN_M + dz * c - dx * s : 0))
      }
      return v
    }
    const edgeM = drive ? FINE_EDGE_M : EDGE_M
    const half = (a: THREE.Vector2, b: THREE.Vector2): THREE.Vector2 | null => a.distanceTo(b) > edgeM ? new THREE.Vector2((a.x + b.x) / 2, (a.y + b.y) / 2) : null
    const slope = (a: THREE.Vector2, b: THREE.Vector2, e: THREE.Vector2): number => {
      const ux = b.x - a.x, uz = b.y - a.y, vx = e.x - a.x, vz = e.y - a.y, area = ux * vz - uz * vx, h = y(b) - y(a), k = y(e) - y(a)
      return Math.abs(area) < 0.02 ? 0 : Math.hypot(h * vz - k * uz, k * ux - h * vx) / Math.abs(area)
    }
    const lay = (a: THREE.Vector2, b: THREE.Vector2, e: THREE.Vector2): void => {
      const ab = half(a, b), be = half(b, e), ea = half(e, a)
      if (ab && be && ea) { lay(a, ab, ea); lay(ab, b, be); lay(ea, be, e); lay(ab, be, ea) }
      else if (ab) { lay(a, ab, e); lay(ab, b, e) }
      else if (be) { lay(b, be, a); lay(be, e, a) }
      else if (ea) { lay(e, ea, b); lay(ea, a, b) }
      else {
        const area = Math.abs((b.x - a.x) * (e.y - a.y) - (b.y - a.y) * (e.x - a.x))
        whole += area
        if ([a, b, e].every((p) => y(p) >= dryM) && slope(a, b, e) < STEEPEST) tris.push([a, b, e])
        else bank += area
      }
    }
    const tris: [THREE.Vector2, THREE.Vector2, THREE.Vector2][] = []
    let whole = 0, bank = 0
    const flat = rings.flat()
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))) lay(flat[i], flat[j], flat[k])
    if (kind === WALK && bank > whole * BANK_SHARE) continue
    for (const [a, b, e] of tris) upTri(acc, vert(a), vert(b), vert(e))
    if (kind !== WALK) continue
    for (const [r, ring] of rings.entries()) {
      const way = THREE.ShapeUtils.isClockWise(ring) === (r === 0) ? 1 : -1
      const edge = (a: THREE.Vector2, b: THREE.Vector2): void => {
        const m = half(a, b)
        if (m) { edge(a, m); edge(m, b); return }
        const l = a.distanceTo(b)
        if (l < 0.02 || !seen.has(key(a)) || !seen.has(key(b))) return
        const ox = -(b.y - a.y) / l * way, oz = (b.x - a.x) / l * way
        const [p, q, u, v] = ([[a, 0], [b, 0], [b, SKIRT_M], [a, SKIRT_M]] as const).map(([at, down]) => pushVert(acc, at.x - anchor.x, y(at) + lift - down - anchor.y, at.y - anchor.z, ox, 0, oz, KERB, SURF_PLAIN, 0, 0))
        orientTri(acc, p, q, u, [ox, 0, oz])
        orientTri(acc, p, u, v, [ox, 0, oz])
      }
      ring.forEach((a, i) => edge(a, ring[(i + 1) % ring.length]))
    }
  }
}

/** The cars on the car parks, one mesh of a kind for each piece of the line. */
export function parkedCars(lots: readonly CityLot[], ground: (x: number, z: number) => number, anchor: { x: number; y: number; z: number }, geos: StreetPropGeometries, material: THREE.Material): THREE.InstancedMesh[] {
  const cells = new Map<string, number[]>()
  for (const { cars = [], past } of lots) for (let i = 0; i < cars.length; i += 3) {
    const h = Math.abs(Math.sin(cars[i] * 7.13 + cars[i + 1] * 3.71) * 43758.5453) % 1, kind = h < 0.5 ? 'car' : 'suv', key = `${Math.floor(past / CAR_CELL_M)},${kind}`
    cells.set(key, [...cells.get(key) ?? [], cars[i], cars[i + 1], cars[i + 2] + (h * 10 % 1 < 0.3 ? Math.PI : 0)])
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), colour = new THREE.Color()
  return [...cells].map(([key, list]) => {
    const mesh = new THREE.InstancedMesh(key.endsWith('car') ? geos.car : geos.suv, material, list.length / 3)
    mesh.name = `CityLotCars_${key}`
    for (let i = 0; i < mesh.count; i++) {
      const [x, z, turn] = list.slice(3 * i, 3 * i + 3)
      mesh.setMatrixAt(i, m.compose(at.set(x - anchor.x, ground(x, z) + LIFT_M[LOT] - anchor.y, z - anchor.z), q.setFromAxisAngle(up, turn), one))
      mesh.setColorAt(i, colour.setHex(streetPropColourHex('cars', Math.round(x * 3 + z * 7))))
    }
    mesh.computeBoundingSphere()
    mesh.matrixAutoUpdate = false
    mesh.userData.sharedGeo = true
    mesh.userData.kitReveal = 0
    return mesh
  })
}
