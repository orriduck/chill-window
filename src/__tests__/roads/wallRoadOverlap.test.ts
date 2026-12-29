import { describe, expect, it } from 'vitest'
import { buildTownRoad, prepareRoadTileLayout, type TownRoad } from '../../world/stations/legRoads'
import { newAcc } from '../../world/stations/StationKitGeometry'

/**
 * Counts vertical retaining-wall triangles emitted by buildTownRoad (near-horizontal normal).
 */
function countWallTris(acc: ReturnType<typeof newAcc>): number {
  let walls = 0
  for (let i = 0; i < acc.idx.length; i += 3) {
    const v0 = acc.idx[i]
    const ny = Math.abs(acc.nrm[v0 * 3 + 1])
    if (ny < 0.2) walls++
  }
  return walls
}

describe('legRoads blocksRoad retaining-wall suppression', () => {
  const world = (past: number, lat: number) => ({ x: past, z: lat })
  const anchor = { x: 0, y: 0, z: 0 }

  it('suppresses a grounded retaining wall that slices through another laid road pavement', () => {
    // Ground drops steeply near z=10 so roadA (elevated via higher centerline ground) emits a retaining wall.
    // roadB crosses directly through roadA's edge at a lower elevation inside the wall's vertical span.
    const slopedGround = (x: number, z: number) => {
      if (Math.abs(x) < 2 && z < 20) return 11.8
      if (z < 2) return 10
      if (z > 14) return 12
      return 10.7 - Math.max(0, 1 - Math.abs(x) / 30) * 0.2
    }
    const roadA: TownRoad = {
      from: -10,
      to: 20,
      cls: 3,
      oneway: false,
      junction: true,
      bridge: false,
      halfM: 6,
      points: [[0, -10], [0, 20]],
    }
    const roadB: TownRoad = {
      from: -20,
      to: 20,
      cls: 2,
      oneway: true,
      junction: false,
      bridge: false,
      halfM: 5,
      points: [[-20, 8], [20, 8]],
    }

    const layoutNoOther = prepareRoadTileLayout([roadA], world, slopedGround)
    const accAlone = newAcc()
    buildTownRoad(accAlone, roadA, world, slopedGround, anchor, -10, undefined, layoutNoOther)
    const wallsAlone = countWallTris(accAlone)
    expect(wallsAlone).toBeGreaterThan(0)

    const layoutBoth = prepareRoadTileLayout([roadA, roadB], world, slopedGround)
    const accBoth = newAcc()
    buildTownRoad(accBoth, roadA, world, slopedGround, anchor, -10, undefined, layoutBoth)
    const wallsBoth = countWallTris(accBoth)
    expect(wallsBoth).toBeLessThan(wallsAlone)
  })
})
