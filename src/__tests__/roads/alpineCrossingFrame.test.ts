import { expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { GLOBAL_LEGS, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { decodeCrossings } from '../../world/crossings'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { LegTowns } from '../../world/stations/LegTowns'
import { roadGround } from '../../world/stations/legRoads'
import * as builder from '../../world/stations/legCrossings'

it('keeps the Inn valley road deck in the train frame while building a tile on a 190 km leg', async () => {
  await loadScapes()
  const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'sargans')!
  const s = getStationStopS(leg.fromStationIndex + 1) + 154_500
  const { line, toGame } = legLineAt(s, 0)!
  const spline = new WorldSpline(s)
  spline.recenterOriginImmediate(s)
  const surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(s)
  const mat = new THREE.MeshStandardNodeMaterial()
  const towns = new LegTowns(spline, surface, mat, mat)
  // The real crossings alone exercise the retaining walls. Leave unrelated houses and streets out.
  Object.assign(towns, {
    line, builder, crossings: decodeCrossings(line.crossings!, toGame),
    houses: [], roads: { roads: [], longestM: 0 }
  })
  const before = spline.getFrameVersion()
  try {
    towns.update(s, 1, 60_000)
    expect(towns.group.getObjectByName('LegRoads_51')).toBeDefined()
    expect(spline.getFrameVersion()).toBe(before)
  } finally {
    towns.dispose()
    mat.dispose()
  }
}, 60_000)

it('keeps the Trübbach road on the valley floor west of the rail', async () => {
  await loadScapes()
  const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'sargans')!
  const s = getStationStopS(leg.fromStationIndex + 1) + 4830
  const spline = new WorldSpline(s)
  spline.recenterOriginImmediate(s)
  const surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(s)
  const { worldPos, flatLeft } = spline.sampleLocal(s)
  const road = worldPos.clone().addScaledVector(flatLeft, 220)
  const rise = roadGround(surface)(road.x, road.z) - worldPos.y
  // The highway crossing anchors this section on the level valley floor.
  expect(Math.abs(rise)).toBeLessThan(5)
})
