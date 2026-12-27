import { readFileSync } from 'node:fs'
import { Mesh, Raycaster, Vector3 } from 'three/webgpu'
import { beforeAll, expect, it } from 'vitest'
// @ts-expect-error untyped station bake
import { addPlatformBays } from '../../../tools/station-packs/districtPlatforms.mjs'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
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

it('encloses the West Side cuts and both sides under the Manhattan West deck', () => {
  const stop = getStationStopS(getStationIndexById('new-york-penn'))
  const spline = new WorldSpline(stop), anchor = spline.sampleLocal(stop).worldPos
  const placer = makePlacer(spline, new UnifiedWorldSurface(spline), stop, anchor)
  const gallery = pennWestGallery(placer)
  let step = gallery.next()
  while (!step.done) step = gallery.next()
  const mesh = new Mesh(geometry.accToGeometry(step.value))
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
