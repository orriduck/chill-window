import { readFileSync } from 'node:fs'
import { Mesh, Raycaster, Vector3 } from 'three/webgpu'
import { beforeAll, expect, it } from 'vitest'
// @ts-expect-error untyped station bake
import { addPlatformBays } from '../../../tools/station-packs/districtPlatforms.mjs'
// @ts-expect-error untyped station bake
import { addPennPaving, pennStreetLevel } from '../../../tools/station-packs/pennWest.mjs'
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

function plazaPaving(kit: unknown) {
  const paving = geometry.newAcc()
  const street = pennStreetLevel({ lx: 1, lz: 0, fx: 0, fz: 1, ground: () => ({ low: -0.4, mid: -0.4, high: -0.4 }) })
  addPennPaving(kit, street, geometry, paving)
  return new Mesh(geometry.accToGeometry(paving))
}

it('keeps grass in the Manhattan West garden and beside the raised sidewalk', () => {
  const mesh = plazaPaving(JSON.parse(readFileSync('public/stations/new-york-penn.json', 'utf8')))
  const grass = (l: number, a: number) => {
    const [hit] = new Raycaster(new Vector3(l, 16, a), new Vector3(0, -1, 0)).intersectObject(mesh)
    const tint = mesh.geometry.getAttribute('tint')
    const i = hit.face!.a
    return tint.getY(i) > tint.getX(i)
  }
  expect(grass(8, -458)).toBe(true)
  expect(grass(8, -442)).toBe(false)
  expect(grass(-105, -438)).toBe(true)
  expect(grass(-105, -436)).toBe(false)
  expect(grass(-76, -601)).toBe(true)
  expect(grass(-73, -625)).toBe(false)
  expect(grass(-80, -625)).toBe(true)
})

it('seats each mapped plaza tree in a raised bed above the paving', () => {
  const kit = JSON.parse(readFileSync('public/stations/new-york-penn.json', 'utf8'))
  const acc = geometry.newAcc()
  addPlatformBays(kit, ([a, l]: number[]) => [l, a], geometry, acc, geometry.rgb, () => 0)
  const mesh = new Mesh(geometry.accToGeometry(acc))
  for (const [a, l] of kit.districtDeck.trees) {
    const besideTrunk = new Vector3(l / 10 + 0.3, 14, a / 10)
    const bed = new Raycaster(besideTrunk, new Vector3(0, -1, 0), 0, 1).intersectObject(mesh)[0]
    expect(bed?.point.y, `tree at ${l / 10}, ${a / 10}`).toBeGreaterThan(13.2)
  }
})

it('protects the open Manhattan West plaza edges while keeping the Ninth Avenue frontage open', () => {
  const kit = JSON.parse(readFileSync('public/stations/new-york-penn.json', 'utf8'))
  const acc = geometry.newAcc()
  addPlatformBays(kit, ([a, l]: number[]) => [l, a], geometry, acc, geometry.rgb, () => 0)
  const mesh = new Mesh(geometry.accToGeometry(acc))
  const surfaces = [mesh, plazaPaving(kit)]
  const height = (x: number, z: number) =>
    new Raycaster(new Vector3(x, 15, z), new Vector3(0, -1, 0), 0, 3).intersectObjects(surfaces)[0]?.point.y ?? 0
  const edge = []
  for (let x = -67.5; x < 81; x++) {
    edge.push(height(x, -599.8))
    if (Math.abs(x) > 46) edge.push(height(x, -437.2))
  }
  for (let z = -599.5; z < -437; z++) edge.push(height(-67.8, z), height(80.8, z))
  for (let z = -437; z < -434.5; z++) edge.push(height(-45.8, z), height(45.8, z))
  expect(Math.min(...edge)).toBeGreaterThan(13.8)
  for (let x = -45; x <= 45; x++) expect(height(x, -436)).toBeCloseTo(13)
})

it('eases both Ninth Avenue approaches into the adjoining streets below 8% grade', () => {
  const kit = JSON.parse(readFileSync('public/stations/new-york-penn.json', 'utf8'))
  const acc = geometry.newAcc()
  const street = pennStreetLevel({ lx: 1, lz: 0, fx: 0, fz: 1, ground: () => ({ low: -0.4, mid: -0.4, high: -0.4 }) })
  const pavement = (x: number, z: number) => street.ground(x, z).mid
  addPlatformBays(kit, ([a, l]: number[]) => [l, a], geometry, acc, geometry.rgb, ([x, z]: number[]) => pavement(x, z))
  const mesh = new Mesh(geometry.accToGeometry(acc))
  const [, , , a0, l0, a1, l1] = kit.districtDeck.ninth.map((n: number) => n / 10)
  for (const end of [l0, l1]) {
    const side = Math.sign(end)
    let previous = 13.08
    for (let d = 47; d <= 286; d++) {
      const x = d * side, z = a0 + (a1 - a0) * (x - l0) / (l1 - l0)
      const y = d > Math.abs(end) ? pavement(x, z) + geometry.roadLiftM(3)
        : new Raycaster(new Vector3(x, 16, z), new Vector3(0, -1, 0)).intersectObject(mesh)[0]?.point.y
      expect(Math.abs(y - previous), `grade at ${x} m`).toBeLessThanOrEqual(0.08)
      previous = y
    }
    expect(previous).toBeCloseTo(-0.4 + geometry.roadLiftM(3))
  }
})
