import * as THREE from 'three/webgpu'
import { beforeAll, describe, expect, it } from 'vitest'
import { SURF_GLASS, SURF_PLAIN, accToGeometry, newAcc, pushVert } from '../../world/stations/StationKitGeometry'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { loadScapes } from '../../world/legScape'
import { riverSpot } from '../../world/rivers'
import { takeKitWater } from '../../world/water/kitWater'
import { NEAR_SHORE_FADE_END, NEAR_SHORE_FADE_START, nearShoreShareValue } from '../../world/water/ShoreMap'
import { WATER_LOOKS, measuredLineWaterKind, openWaterGeometry } from '../../world/water/waterMaterial'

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

  it('closes the Sisimiut bank between the sea and the elevated forecourt', () => {
    const acc = newAcc()
    // Sample the straight shoreline between two bends, away from the
    // mitres where a harbour corner shortens both adjoining banks.
    for (const [x, z] of [[45, -120], [145, -120], [145, -20], [45, -20], [45, -45], [45, -90]]) {
      pushVert(acc, x, -26, z, 0, 1, 0, [0, 0, 0], SURF_GLASS)
    }
    acc.idx.push(1, 3, 2, 1, 4, 3, 1, 5, 4, 1, 0, 5)
    const shore = takeKitWater(accToGeometry(acc), new THREE.Matrix4(), true, () => false, () => -10, true)!
    shore.walls!.computeBoundingBox()
    const box = shore.walls!.boundingBox!
    expect(box.max.y + 26).toBeGreaterThanOrEqual(16)
    expect(box.min.y + 26).toBeLessThan(0)
    expect(box.min.x).toBeGreaterThan(40)
    const bank = new THREE.Mesh(shore.walls!, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    const height = (x: number) => new THREE.Raycaster(new THREE.Vector3(x, 0, -68), new THREE.Vector3(0, -1, 0))
      .intersectObject(bank)[0].point.y + 26
    // The gravel shoulder crosses the mapped contour at the bend. The
    // slope must support it before falling gradually to the water.
    expect(height(45.7)).toBeCloseTo(16, 0)
    expect(height(56)).toBeGreaterThan(5)
    expect(height(56)).toBeLessThan(13)
    bank.geometry.dispose()
    bank.material.dispose()
  })

  it('drops interior bank seams where two station water polygons overlap', () => {
    const acc = newAcc(), quad = (x0: number, z0: number, x1: number, z1: number) => {
      const at = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([a, b]) => pushVert(acc, a, 0, b, 0, 1, 0, [0, 0, 0], SURF_GLASS))
      acc.idx.push(at[0], at[2], at[1], at[0], at[3], at[2])
    }
    // Two wide river polygons overlapping by 40 m far outside CITY_M (850 m) so banks are emitted on outer edges only.
    quad(1000, 0, 1100, 60)
    quad(1060, 0, 1160, 60)
    const water = takeKitWater(accToGeometry(acc), new THREE.Matrix4(), true)!
    expect(water.banks.length).toBeGreaterThan(0)
    // No bank line point may lie deep inside the overlapped interior strip (x in 1065..1095, z in 8..52).
    // Outer north/south banks at z=0 and z=60 sit ~3.9..5.7 m inside the water line (BANK_M[3][0] * wide).
    for (let i = 0; i < water.banks.length; i += 5) {
      const bx = water.banks[i], bz = water.banks[i + 2]
      const insideOverlap = bx > 1065 && bx < 1095 && bz > 8 && bz < 52
      expect(insideOverlap, `unexpected interior bank at (${bx.toFixed(1)}, ${bz.toFixed(1)})`).toBe(false)
    }
    // Bank shelf vertices inside the water channel must never float above the dropped water level (-QUAY_DROP_M = -1.1).
    const pos = water.walls!.getAttribute('position')
    let minY = Infinity
    for (let i = 0; i < pos.count; i++) minY = Math.min(minY, pos.getY(i))
    expect(minY).toBeLessThan(-1.1)
  })

  it('distinguishes sea, lake, and river water biome parameters and corridor mappings', () => {
    const { sea, lake, river, creek } = WATER_LOOKS
    // Sea leads in rolling swells, shoreline surf, and whitecap chop.
    expect(sea.swell).toBeGreaterThan(lake.swell * 4)
    expect(sea.chop).toBeGreaterThan(0.5)
    expect(sea.surf).toBeGreaterThan(lake.surf * 2)
    // Lake leads in glassy Fresnel reflectivity and fine capillary breeze ripples with no whitecaps.
    expect(lake.reflectivity).toBeGreaterThan(sea.reflectivity * 1.4)
    expect(lake.capillary).toBeGreaterThan(0.8)
    expect(lake.chop).toBe(0)
    // Rivers & creeks carry directional flow streaks & riffles without ocean swells or coastal surf.
    expect(river.flowVis).toBeGreaterThan(0.8)
    expect(creek.flowVis).toBeGreaterThan(0.7)
    expect(river.riffle).toBeGreaterThan(0.8)
    expect(river.swell).toBeLessThan(0.1)
    expect(river.surf).toBe(0)

    // US Great Lakes, Hudson River, Atlantic coast, and Alpine corridors map to their true water biome.
    expect(measuredLineWaterKind({ id: 'cleveland-erie' })).toBe('lake')
    expect(measuredLineWaterKind({ id: 'erie-buffalo' })).toBe('lake')
    expect(measuredLineWaterKind({ id: 'toledo-cleveland' })).toBe('lake')
    expect(measuredLineWaterKind({ id: 'zurich-sargans', alpine: true })).toBe('lake')
    expect(measuredLineWaterKind({ id: 'poughkeepsie-penn' })).toBe('river')
    expect(measuredLineWaterKind({ id: 'albany-poughkeepsie' })).toBe('river')
    expect(measuredLineWaterKind({ id: 'penn-new-haven' })).toBe('sea')
    expect(measuredLineWaterKind({ id: 'new-haven-providence' })).toBe('sea')
  })

  it('builds a concentrated open-water mesh with fine near-shore spacing and full draw extent', () => {
    const geom = openWaterGeometry(5400, 88)
    const pos = geom.getAttribute('position') as THREE.BufferAttribute
    expect(pos.count).toBe(89 * 89)
    let minX = Infinity
    let maxX = -Infinity
    let minStepNearOrigin = Infinity
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      expect(Number.isFinite(x) && Number.isFinite(z)).toBe(true)
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (Math.abs(z) < 1e-3 && Math.abs(x) > 1e-3) {
        minStepNearOrigin = Math.min(minStepNearOrigin, Math.abs(x))
      }
    }
    expect(minX).toBeCloseTo(-5400, 1)
    expect(maxX).toBeCloseTo(5400, 1)
    expect(minStepNearOrigin).toBeLessThan(12)
    geom.dispose()
  })

  it('fades the near shore map radially without square corners or rim clamping', () => {
    const span = 1536
    const innerR = span * NEAR_SHORE_FADE_START
    const midR = span * (NEAR_SHORE_FADE_START + NEAR_SHORE_FADE_END) * 0.5
    const outerR = span * NEAR_SHORE_FADE_END

    expect(NEAR_SHORE_FADE_END).toBeLessThan(0.5)
    expect(nearShoreShareValue(0, 0, span)).toBe(1)
    expect(nearShoreShareValue(innerR, 0, span)).toBe(1)
    expect(nearShoreShareValue(0, innerR, span)).toBe(1)

    // Radially symmetric: axis and diagonal points at the same radius agree exactly.
    const diag = midR / Math.SQRT2
    expect(nearShoreShareValue(midR, 0, span)).toBeCloseTo(0.5, 6)
    expect(nearShoreShareValue(0, midR, span)).toBeCloseTo(0.5, 6)
    expect(nearShoreShareValue(diag, diag, span)).toBeCloseTo(0.5, 6)

    // Strictly monotonic smooth transition (no step jump) across the feather band.
    const steps = 20
    let prev = 1
    for (let i = 1; i <= steps; i++) {
      const r = innerR + ((outerR - innerR) * i) / steps
      const val = nearShoreShareValue(r, 0, span)
      expect(val).toBeLessThanOrEqual(prev)
      expect(prev - val).toBeLessThan(0.12)
      prev = val
    }

    // Fully faded to 0 before the texture border, including along the diagonal.
    expect(nearShoreShareValue(outerR, 0, span)).toBe(0)
    expect(nearShoreShareValue(outerR / Math.SQRT2, outerR / Math.SQRT2, span)).toBe(0)
  })

  it('omits berms and temperate shore bushes on polar clipped open-ocean water edges', () => {
    const acc = newAcc()
    const at = [[1900, -100], [2040, -100], [2040, 100], [1900, 100]].map(([a, b]) =>
      pushVert(acc, a, 0, b, 0, 1, 0, [0, 0, 0], SURF_GLASS)
    )
    acc.idx.push(at[0], at[2], at[1], at[0], at[3], at[2])
    // Only the landward edge (x = 1900) touches dry land; the clipped sea edge (x = 2040) faces open ocean.
    const water = takeKitWater(
      accToGeometry(acc),
      new THREE.Matrix4(),
      true,
      () => false,
      undefined,
      true,
      (x) => x < 1950
    )!
    expect(water.banks.length).toBe(0)
    expect(water.walls).not.toBeNull()
    const pos = water.walls!.getAttribute('position')
    let maxX = -Infinity
    for (let i = 0; i < pos.count; i++) maxX = Math.max(maxX, pos.getX(i))
    expect(maxX).toBeLessThan(1950)
  })
})
