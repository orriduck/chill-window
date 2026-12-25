import { Group } from 'three/webgpu'
import { WorldSpline } from '../../world/WorldSpline'
import { PortlandStationScenes } from '../../world/boston/portland/StationScenes'
import { legHousesVersion, stopGroundNear } from '../../world/stations/houseFootprints'
import { expect, it } from 'vitest'
import { coastLand, northLand, portlandGeometry as rail } from '../../world/boston/portland/geometry'
import { PortlandRoute } from '../../world/boston/portland/route'
import { SOUTH_S } from '../../world/boston/BostonService'
import features from '../../world/boston/portland/coastFeatures.json'
import profile from '../../world/boston/portland/coastGround.json'
import coast from '../../world/boston/portland/coast.json'
import { buildLineStructure } from '../../world/boston/portland/lineStructures'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { stationTriangles } from '../../world/boston/portland/stationStrips'

it('keeps the Downeaster on the connected trace, with a continuous ground profile', () => {
  let worst = 0
  for (const { p, s } of rail.coastRows) {
    const q = rail.coastPosition(rail.junction - s)
    worst = Math.max(worst, Math.hypot(q.x - p.x, q.z - p.z))
  }
  expect(worst).toBeLessThanOrEqual(.601)
  expect(profile.rail.length).toBe(profile.ground.length)
  expect(profile.ground.every(row => row.length === profile.offsets.length && row.every(Number.isFinite))).toBe(true)
  expect(profile.rail.every((z, i) => !i || Math.abs(z - profile.rail[i - 1]) <= profile.step * .02 * 10)).toBe(true)
})

it('keeps decks at mapped spans and leaves a clear crossing at each connected highway', () => {
  const route = new PortlandRoute()
  route.distance = rail.freeport
  expect(features.filter(f => f.span).map(f => f.way)).toEqual(coast.spans.filter(s => s[3]).map(s => s[0]))
  expect(coast.crossings.filter(([node]) => !features.some(f => f.node === node))).toEqual([[101563015, 11993.89]])
  for (const feature of features) {
    const d = rail.junction - feature.at, s = SOUTH_S - d
    const root = buildLineStructure('test', d, feature, true)
    const positions = stationTriangles(root)
    expect(positions.length).toBeGreaterThan(0)
    for (const p of positions) {
      expect(p.array.every(Number.isFinite)).toBe(true)
      if (feature.width) expect(p.array.every((v, i) => i % 3 !== 1 || v < 0)).toBe(true)
    }
    if (feature.width) {
      expect(route.stationFence(s, 1)).toBe(false)
      expect(route.stationFence(s, -1)).toBe(false)
      for (const x of [-12, 0, 12]) expect(route.stationSurface(s, x, 10, 35)).toBeCloseTo(9.78, 4)
    }
  }
})

it('keeps the Brunswick crossing clear before its mesh arrives and releases it with the branch', () => {
  const route = new PortlandRoute(), scene = new PortlandStationScenes(), parent = new Group()
  const spline = new WorldSpline(SOUTH_S)
  spline.portland = route
  const crossing = features.find(f => f.node === 2597870982)!
  const s = SOUTH_S - rail.junction + crossing.at
  route.distance = rail.brunswick - 12
  try {
    scene.update(parent, spline, null)
    const p = spline.sampleWorldPosition(s), version = legHousesVersion()
    expect(stopGroundNear(s - 2, s + 2)?.near(p.x, p.z, 1)).toBe(true)
    route.distance += 122
    scene.update(parent, spline, null)
    expect(legHousesVersion()).toBe(version)
    expect(stopGroundNear(s - 2, s + 2)?.near(p.x, p.z, 1)).toBe(true)
    route.distance = 0
    scene.update(parent, spline, null)
    expect(stopGroundNear(s - 2, s + 2)).toBeNull()
  } finally {
    scene.dispose()
  }
})

it('lays the land of both lines at Portland at its measured height', () => {
  const far: string[] = []
  for (const [leg, from, to] of [['north', -20_000, rail.end], ['west', rail.junction - 1_500, rail.brunswick]] as const) {
    for (let d = from; d > to; d -= leg === 'west' ? 5_100 : 23_000) {
      const spline = new WorldSpline(SOUTH_S - d), route = spline.portland = new PortlandRoute()
      route.leg = leg
      route.distance = d
      const land = new UnifiedWorldSurface(spline), at = spline.sampleLocal(SOUTH_S - d), { rail: start, data } = leg === 'west'
        ? { rail: rail.junction, data: coastLand } : { rail: rail.toe, data: northLand }
      land.ensureCacheAround(SOUTH_S - d)
      for (const left of [-1_200, -300, 300, 1_200]) {
        const { height } = land.evaluateWorldSurface(at.worldPos.x - at.flatRight.x * left, at.worldPos.z - at.flatRight.z * left)
        const off = height - at.elevation - data.ground(start - d, left) + data.altitude(start - d)
        if (Math.abs(off) > 12) far.push(`${leg} ${d.toFixed(0)}, ${left} m to the left: ${off.toFixed(0)} m`)
      }
    }
  }
  expect(far).toEqual([])
}, 20_000)
