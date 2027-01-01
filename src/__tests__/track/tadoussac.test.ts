import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { GLOBAL_LEGS, getStationPlatformSide, sampleGlobalLocation } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { decodeKitRoad } from '../../world/stations/StationKitGeometry'
import { sectionAhead } from '../../world/openStations'
import {
  computeTunnelFactor, computeTunnelStyle, evaluateElevation, evaluateTrack2LateralOffset, surveyedTunnelFactor
} from '../../world/WorldSpline'

const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'la-malbaie')!
const kit = JSON.parse(readFileSync('public/stations/tadoussac.json', 'utf8'))
const arch = JSON.parse(readFileSync('docs/landscape/stations/arch/tadoussac.arch.json', 'utf8'))
beforeAll(async () => { await loadScapes() })

it('allows the trip from Pointe-au-Pic to Tadoussac in both directions', () => {
  const { fromStationIndex: from, toStationIndex: to } = leg
  expect(leg.toStationId).toBe('tadoussac')
  expect(sectionAhead(from, 1)?.slice(0, 2)).toEqual([from, to])
  expect(sectionAhead(to, -1)?.slice(0, 2)).toEqual([to, from])
})

it('keeps the Tadoussac island in daylight between both rails', () => {
  expect(kit.platformSideInGame).toBe('right')
  expect(getStationPlatformSide(leg.toStationIndex + 1)).toBe(-1)
  expect(kit.travelBearingDeg).toBe(arch.travelBearingDeg)
  const platform = arch.platforms[0]
  for (const z of [platform.alongMin, 0, platform.alongMax]) {
    const s = leg.endS + z
    expect(computeTunnelFactor(s)).toBe(0)
    expect(Math.abs(evaluateTrack2LateralOffset(s))).toBeCloseTo(8.76)
  }
})

it('connects the pavilion walk to a continuous street along the inland curb', () => {
  const walk = arch.heroBoundsLocal.leftMaxM
  let nearestCurb = Infinity
  for (const row of kit.roads as number[][]) {
    const { coordOffset, halfWidthM } = decodeKitRoad(row)
    for (let i = coordOffset; i + 3 < row.length; i += 2) {
      const [a, x, b, y] = row.slice(i, i + 4).map(n => n / 10)
      if (Math.min(a, b) > -2 || Math.max(a, b) < 2) continue
      const center = x - a * (y - x) / (b - a)
      if (center > 0) nearestCurb = Math.min(nearestCurb, center - halfWidthM)
    }
  }
  expect(walk - nearestCurb).toBeGreaterThanOrEqual(0)
  expect(walk - nearestCurb).toBeLessThan(0.5)
})

it('keeps the ten-kilometre Saguenay bore covered below the fjord and clear of both portals', () => {
  const bore = leg.segments.find(seg => seg.kind === 'subsea')!
  const start = leg.startS + bore.startM, end = leg.startS + bore.endM
  expect(end - start).toBe(10_000)
  expect(sampleGlobalLocation(start + 5300).tunnelStyle).toBe('subsea')
  expect(computeTunnelFactor(start - 50)).toBe(0)
  expect(computeTunnelFactor(end + 50)).toBe(0)
  for (let s = start + 100; s < end; s += 100) {
    expect(surveyedTunnelFactor(s)).toBeCloseTo(1)
    expect(computeTunnelStyle(s)).toBe('subsea')
  }
  expect(evaluateElevation(start + 5300)).toBeLessThan(evaluateElevation(leg.startS) - 240)
})

it('keeps the preceding Charlevoix rock tunnel distinct from the subsea lining', () => {
  const rock = leg.endS - 10_600
  expect(computeTunnelFactor(rock)).toBeCloseTo(1)
  expect(computeTunnelStyle(rock)).toBe('mountain')
})

it('leaves both train envelopes clear through the flared Saguenay exit', async () => {
  const { WorldSpline } = await import('../../world/WorldSpline')
  const { buildSubseaTunnelSegment, createStructureMaterials } = await import('../../world/WorldStructures')
  const { MeshStandardNodeMaterial, Raycaster } = await import('three/webgpu')
  const spline = new WorldSpline(leg.endS - 164)
  const samples = Array.from({ length: 25 }, (_, i) => spline.sampleLocal(leg.endS - 207 + i * 3))
  const materials = createStructureMaterials(null, new MeshStandardNodeMaterial(), new MeshStandardNodeMaterial())
  const portal = buildSubseaTunnelSegment(samples, materials)
  portal.updateMatrixWorld(true)
  const ray = new Raycaster()
  ray.far = 4.8
  for (const sample of samples) {
    for (const center of [0, evaluateTrack2LateralOffset(sample.s)]) {
      for (const offset of [-1.55, 0, 1.55]) {
        ray.ray.origin.copy(sample.pos).addScaledVector(sample.flatRight, center + offset)
        ray.ray.origin.y += 0.15
        ray.ray.direction.set(0, 1, 0)
        expect(ray.intersectObject(portal).length, `at ${sample.s - leg.endS} m, right ${center + offset} m`).toBe(0)
      }
    }
  }
})
