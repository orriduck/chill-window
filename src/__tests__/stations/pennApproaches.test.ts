import { readFileSync } from 'node:fs'
import { Mesh, Raycaster, Vector3 } from 'three/webgpu'
import { beforeAll, expect, it } from 'vitest'
// @ts-expect-error untyped station bake
import { addPlatformBays } from '../../../tools/station-packs/districtPlatforms.mjs'
// @ts-expect-error untyped station bake
import { addPennPaving, pennStreetKit, pennStreetLevel } from '../../../tools/station-packs/pennWest.mjs'
import { getStationIndexById, getStationStopS, GLOBAL_LOOP_LENGTH_M } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { pennWestGallery } from '../../world/stations/PennWestGallery'
import * as geometry from '../../world/stations/StationKitGeometry'
import { makePlacer } from '../../world/stations/StationSurroundings'

beforeAll(loadScapes)

function checkSides(mesh: Mesh, eye: Vector3, left: Vector3, reach: number, leftReach = reach) {
  for (const side of [-1, 1]) {
    const ray = new Raycaster(eye, left.clone().multiplyScalar(side), 0, side === 1 ? leftReach : reach)
    const distance = ray.intersectObject(mesh)[0]?.distance
    expect(distance, `side ${side} at ${eye.toArray()}`).toBeGreaterThan(3)
  }
}

const penn = getStationStopS(getStationIndexById('new-york-penn'))

function approach(stop: number) {
  const spline = new WorldSpline(stop), anchor = spline.sampleLocal(stop).worldPos
  const placer = makePlacer(spline, new UnifiedWorldSurface(spline), stop, anchor)
  const gallery = pennWestGallery(placer)
  let step = gallery.next()
  while (!step.done) step = gallery.next()
  return { mesh: new Mesh(geometry.accToGeometry(step.value)), spline, anchor }
}

it('keeps daylight out beside both JO tunnel walls without closing either track on successive laps', () => {
  for (const lap of [0, 1, 2]) {
    const stop = penn + lap * GLOBAL_LOOP_LENGTH_M
    const { mesh, spline, anchor } = approach(stop)
    const p = spline.sampleLocal(stop + 366)
    for (const left of [-8.15, -4.2, 0, 3.95]) {
      const eye = p.worldPos.clone().sub(anchor).addScaledVector(p.flatLeft, left)
      eye.y += 2.4
      const ray = new Raycaster(eye, p.tangent.clone().normalize(), 0, 8)
      expect(ray.intersectObject(mesh).length > 0).toBe(left < -5 || left > 3)
    }
  }
})

it('encloses the West Side cuts and both sides under the Manhattan West deck', () => {
  const stop = penn
  const { mesh, spline, anchor } = approach(stop)
  for (const along of [-2130, -1510, -1375, -580, -540, -445]) {
    const p = spline.sampleLocal(stop + along)
    const eye = p.worldPos.clone().sub(anchor)
    eye.y += 2.4
    checkSides(mesh, eye, p.flatLeft, along < -600 ? 12 : 18)
  }
})

it('keeps street traffic out of the underground view from Seventh Avenue to JO', () => {
  const kit = JSON.parse(readFileSync('public/stations/new-york-penn.json', 'utf8'))
  const acc = geometry.newAcc()
  addPlatformBays(kit, ([a, l]: number[]) => [l, a], geometry, acc, geometry.rgb, () => 0)
  const mesh = new Mesh(geometry.accToGeometry(acc))
  for (const along of [123, 187, 277, 318, 322, 356, 369]) {
    checkSides(mesh, new Vector3(0, 2.4, along), new Vector3(1, 0, 0), along < 320 ? 44 : 14, 10)
  }
})

function pennBlock() {
  const source = JSON.parse(readFileSync('public/stations/new-york-penn.json', 'utf8'))
  const kit = pennStreetKit(source, geometry.KIT_ROAD_FLAG_NO_BALLAST_CUT)
  const street = pennStreetLevel({ lx: 1, lz: 0, fx: 0, fz: 1, ground: () => ({ low: -0.4, mid: -0.4, high: -0.4 }) })
  const paving = geometry.newAcc(), structures = geometry.newAcc()
  addPennPaving(kit, street, geometry, paving)
  addPlatformBays(kit, ([a, l]: number[]) => [l, a], geometry, structures, geometry.rgb, ([x, z]: number[]) => street.ground(x, z).mid)
  const surfaces = [paving, structures].map(acc => new Mesh(geometry.accToGeometry(acc)))
  const height = (x: number, z: number, from = 16) =>
    new Raycaster(new Vector3(x, from, z), new Vector3(0, -1, 0)).intersectObjects(surfaces)[0]?.point.y ?? 0
  return { kit, height, street, paving: surfaces[0] }
}

it('keeps the Manhattan West garden in a raised seat wall and grass beyond the west walk', () => {
  const { height, paving } = pennBlock()
  expect(height(7.4, -459.5)).toBeGreaterThan(13.3)
  expect(height(7.4, -449)).toBeGreaterThan(13.48)
  expect(height(7.4, -446)).toBeLessThan(13.2)
  const grass = (l: number, a: number) => {
    const [hit] = new Raycaster(new Vector3(l, 16, a), new Vector3(0, -1, 0)).intersectObject(paving)
    const tint = paving.geometry.getAttribute('tint')
    return tint.getY(hit.face!.a) > tint.getX(hit.face!.a)
  }
  expect(grass(-105, -442)).toBe(true)
  expect(grass(-105, -439)).toBe(false)
  expect(grass(-76, -601)).toBe(true)
  expect(grass(-73, -625)).toBe(false)
  expect(grass(-80, -625)).toBe(true)
})

it('seats each mapped plaza tree in a raised bed above its local paving', () => {
  const { kit, height, paving } = pennBlock()
  for (const [a, l] of kit.districtDeck.trees) {
    const beside = new Vector3(l / 10 + 0.3, 16, a / 10)
    const grade = new Raycaster(beside, new Vector3(0, -1, 0)).intersectObject(paving)[0].point.y
    expect(height(beside.x, beside.z) - grade, `tree at ${l / 10}, ${a / 10}`).toBeGreaterThan(0.2)
  }
})

it('guards the exposed plaza above the cut and connects both Ninth Avenue sidewalks at curb height', () => {
  const { height, street, paving } = pennBlock()
  for (let x = -67; x <= 79; x += 5) expect(height(x, -599.8)).toBeGreaterThan(13.8)
  for (let z = -599; z < -445; z += 5) {
    for (const x of [-67.2, 79.8]) {
      const walk = new Raycaster(new Vector3(x, 16, z), new Vector3(0, -1, 0)).intersectObject(paving)[0]
      expect(height(x, z) - walk.point.y).toBeGreaterThan(0.8)
    }
  }
  for (let x = -66; x < 78; x += 5) {
    const axis = -429.3 + 1.9 * (x - 84.4) / 157.1
    const lane = street.ground(x, axis).mid + geometry.roadLiftM(3)
    for (const sign of [-1, 1]) expect(height(x, axis + sign * 7) - lane).toBeCloseTo(0.14, 1)
  }
})

it('follows the LiDAR rise from 31st to 33rd, easing back into the adjoining terrain below 8%', () => {
  const { street } = pennBlock()
  const grade = (l: number) => street.ground(l, -430.3 + 0.012 * l).mid
  expect(grade(84) - grade(-73)).toBeCloseTo(14.09 - 12.24, 1)
  for (let l = -320; l < 330; l++) expect(Math.abs(grade(l + 1) - grade(l))).toBeLessThan(0.08)
  for (const l of [-320, 330]) expect(grade(l)).toBeCloseTo(-0.4)
})

it('shows the Farley roof and four curved skylights above the buried station', () => {
  const { height } = pennBlock()
  expect(height(20, -400, 60)).toBeGreaterThan(40)
  for (let x = -22; x <= 26; x += 16) {
    expect(height(x, -239, 60) - height(x - 7, -239, 60)).toBeGreaterThan(1.8)
  }
})

it('leaves the W 33rd carriageway clear between the two opposite corner crossings', () => {
  const { kit } = pennBlock()
  const stripes = geometry.crossingPaths(kit, geometry.roadJunctions(kit)).filter(path =>
    path.pts.every(([a, l]) => Math.abs(a + 429.3) < 2 && Math.abs(l - 84.4) < 35))
  expect(stripes).toHaveLength(2)
  const limits = stripes.map(path => path.pts.map(p => p[1]).sort((a, b) => a - b)).sort((a, b) => a[0] - b[0])
  expect(limits[0][1]).toBeLessThan(84.4 - 5.6)
  expect(limits[1][0]).toBeGreaterThan(84.4 + 5.6)
})
