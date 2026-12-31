import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { buildRingA, newAcc, type StationKitData } from '../../world/stations/StationKitGeometry'
import { setStationKitTerrain } from '../../world/stations/stationKits'

const makeFlatPlacer = () => ({
  fx: 1,
  fz: 0,
  lx: 0,
  lz: 1,
  ground: () => ({ low: 0, mid: 0, high: 0, top: 0 }),
  openGround: () => ({ low: 0, mid: 0, high: 0, top: 0 }),
  track: (x: number, z: number) => [x, z] as [number, number],
  routeS: (x: number) => x
})

describe('open Alpine Europe stations (Rules 10–11)', () => {
  it('invalidates cached stop poses when WorldSpline.ensureCoverage auto-rebases', () => {
    const spline = new WorldSpline(0)
    const surface = new UnifiedWorldSurface(spline)
    const stopS = 473_191
    const vBefore = spline.getRebaseVersion()
    const fnBefore = surface.getStopWorldPos()
    fnBefore(stopS)

    // Jump far outside AUTO_REBASE_JUMP_M to force ensureCoverage's internal reset.
    spline.ensureCoverage(stopS - 1_400, stopS + 4_200)
    expect(spline.getRebaseVersion()).toBeGreaterThan(vBefore)
    const fnAfter = surface.getStopWorldPos()
    expect(fnAfter).not.toBe(fnBefore)

    // Ground 100 m left of Salzburg Hbf must stay flattened at station grade (-0.40 m), not stale macro terrain.
    setStationKitTerrain('salzburg-hbf', null)
    const smp = spline.sampleLocal(stopS)
    const wx = smp.pos.x + smp.flatLeft.x * 100 + spline.originOffset.x
    const wz = smp.pos.z + smp.flatLeft.z * 100 + spline.originOffset.z
    const groundY = surface.sampleTerrainHeight(wx, wz)
    expect(groundY - smp.pos.y).toBeCloseTo(-0.4, 2)
  })

  it('drops ultra-narrow untagged canopy strips and caps narrow shelter heights on open Alpine stations', () => {
    const kit: StationKitData = {
      v: 1,
      id: 'innsbruck-hbf',
      name: 'Innsbruck Hbf',
      attribution: '',
      license: '',
      travelBearingDeg: 10.9,
      platformSideInGame: 'left',
      tileM: 500,
      station: null,
      // 1) 1.2 m x 6.0 m untagged 7 m strip (must be skipped)
      // 2) 2.2 m x 6.0 m untagged 7 m shelter (must be capped to 3.2 m)
      canopies: [
        [70, 100, 100, 160, 100, 160, 112, 100, 112],
        [70, 200, 100, 260, 100, 260, 122, 200, 122]
      ],
      a: [],
      b: [],
      c: [],
      d: [],
      roads: [],
      skyline: { far: [], outer: [], terrain: [] }
    }
    const acc = newAcc()
    const ex = { trackEndAlong: -Infinity, trackMinLeft: 0, trackMaxLeft: 0, boxes: [], ballast: [], rails: [] }
    for (const _ of buildRingA(kit, makeFlatPlacer() as never, ex, acc, [], { stationBuilding: false })) {
      // drain
    }
    expect(acc.pos.length).toBeGreaterThan(0)
    let minX = Infinity
    let maxY = -Infinity
    for (let i = 0; i < acc.pos.length; i += 3) {
      if (acc.pos[i] < minX) minX = acc.pos[i]
      if (acc.pos[i + 1] > maxY) maxY = acc.pos[i + 1]
    }
    // Strip 1 (x = 10..16 m) is omitted; strip 2 (x = 20..26 m) is capped at 3.2 m.
    expect(minX).toBeGreaterThan(19)
    expect(maxY).toBeCloseTo(3.2, 2)
  })

  it('registers all four open Alpine stations for post-quantization street clearance', () => {
    const src = readFileSync('tools/station-packs/streetClearance.mjs', 'utf8')
    for (const id of ['zurich-hb', 'sargans', 'innsbruck-hbf', 'salzburg-hbf']) {
      expect(src).toContain(`'${id}'`)
    }
  })
})
