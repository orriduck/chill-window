import * as THREE from 'three/webgpu'
import { beforeAll, describe, expect, it } from 'vitest'
import { SURF_GLASS, SURF_PLAIN, accToGeometry, newAcc, pushVert } from '../../world/stations/StationKitGeometry'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { loadScapes } from '../../world/legScape'
import { riverSpot } from '../../world/rivers'
import { takeKitWater } from '../../world/water/kitWater'

const INN_S = 227_800
/** The middle of the Vadiesen tunnel, a gallery under a green bank. */
const VADIESEN_S = 185_972
const PROVIDENCE_S = getStationStopS(getStationIndexById('providence'))
/** The Inn runs under the line between Innsbruck and Salzburg. */
const INN_BRIDGE_S = 323_463
/** The middle of the Arlberg tunnel, 10.6 km through rock. */
const ARLBERG_S = 175_728

describe('water and its shores', () => {
  let spline: WorldSpline, surface: UnifiedWorldSurface
  beforeAll(async () => {
    await loadScapes()
    spline = new WorldSpline()
    surface = new UnifiedWorldSurface(spline)
  })
  const overRail = (s: number, lateralM: number) => {
    surface.ensureCacheAround(s)
    const { worldPos, flatLeft } = spline.sampleLocal(s)
    return surface.evaluateWorldSurface(worldPos.x + flatLeft.x * lateralM, worldPos.z + flatLeft.z * lateralM).height - worldPos.y
  }

  it('gives the Inn a bed under its water and dry banks', () => {
    const wet: number[] = []
    for (let lateral = 10; lateral <= 160; lateral += 2) if ((riverSpot(INN_S, -lateral)?.out ?? 1) < 0) wet.push(lateral)
    const [first, last] = [wet[0], wet[wet.length - 1]], middle = overRail(INN_S, (first + last) / 2)
    expect(last - first).toBeGreaterThan(20)
    for (const bank of [first - 6, last + 6]) expect(overRail(INN_S, bank)).toBeGreaterThan(middle + 1)
  })

  it('lets the Inn run on under the bridge of the line', () => {
    const under = Array.from({ length: 41 }, (_, i) => INN_BRIDGE_S - 100 + i * 5).filter((s) => (riverSpot(s, 2)?.out ?? 1) < 0)
    expect(under.length).toBeGreaterThan(8)
    for (const lateral of [-30, 0, 30]) expect(overRail(under[under.length >> 1], lateral)).toBeLessThan(-3)
  })

  it('stands the mountain on a tunnel through rock', () => {
    expect(overRail(ARLBERG_S, 2)).toBeGreaterThan(20)
  })

  it('stands no hill over a tunnel through flat ground, only a bank of earth outside a town', () => {
    for (const lateral of [-40, 40]) expect(overRail(VADIESEN_S, lateral)).toBeLessThan(5)
    for (const lateral of [-6, 0]) expect(overRail(VADIESEN_S, lateral)).toBeGreaterThan(6.3)
    for (const past of [-450, -400, -340]) for (const lateral of [-20, -12, 0, 12, 20]) expect(overRail(PROVIDENCE_S + past, lateral)).toBeLessThan(1)
  })

  it('takes the water out of a turned station where its streets show it', () => {
    const acc = newAcc(), quad = (x: number, surf: number) => {
      const at = [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]].map(([a, b]) => pushVert(acc, a, 0, b, 0, 1, 0, [0, 0, 0], surf))
      acc.idx.push(at[0], at[2], at[1], at[0], at[3], at[2])
    }
    quad(0, SURF_PLAIN)
    quad(100, SURF_GLASS)
    const streets = accToGeometry(acc), turned = new THREE.Matrix4().makeRotationY(Math.PI / 2)
    const water = takeKitWater(streets, turned, true)!, at = new THREE.Vector3(105, 0, 5).applyMatrix4(turned)
    expect(streets.index!.count).toBe(6)
    expect(water.contains(at.x, at.z)).toBe(true)
    expect(water.contains(105, 5)).toBe(false)
  })
})
