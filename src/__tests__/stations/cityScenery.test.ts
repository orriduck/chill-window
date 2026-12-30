import { describe, expect, it } from 'vitest'
import { createStreetPropGeometries, streetPropColourHex } from '../../world/stations/streetPropGeometry'
import { buildTownRoadJunctions, type TownRoad } from '../../world/stations/legRoads'
import { newAcc } from '../../world/stations/StationKitGeometry'

describe('city scenery geometry & grounding regressions', () => {
  it('builds grounded, vertex-coloured architectural street props with linear dark metals & deep evergreen planters', () => {
    const geos = createStreetPropGeometries()
    const expected = ['lamp', 'bollard', 'signal', 'signalMast', 'planter', 'bench'] as const
    for (const key of expected) {
      const g = geos[key]
      const pos = g.getAttribute('position')
      const col = g.getAttribute('color')
      expect(pos.count).toBeGreaterThan(0)
      expect(col).toBeTruthy()
      expect(col.count).toBe(pos.count)
      expect(g.hasAttribute('uv')).toBe(false)
      g.computeBoundingBox()
      const bb = g.boundingBox!
      expect(bb.min.y, `${key} should tuck below kerb to prevent slope floating`).toBeLessThan(0)
      expect(Number.isFinite(bb.max.y)).toBe(true)
    }

    // Verify lamp diffuser stays within StationKitMaterials isLampHead bounds (y in [6.28, 6.62], x >= 0.95)
    const lp = geos.lamp.getAttribute('position')
    const lc = geos.lamp.getAttribute('color')
    let diffuserVerts = 0
    for (let i = 0; i < lp.count; i++) {
      if (lc.getX(i) > 0.7 && lp.getY(i) >= 6.28 && lp.getY(i) <= 6.62 && lp.getX(i) >= 0.95) diffuserVerts++
    }
    expect(diffuserVerts).toBeGreaterThan(0)

    // Verify planter greenery uses deep natural linear greens (no pale toy mint cones)
    const pc = geos.planter.getAttribute('color')
    let greenVerts = 0
    let maxGreen = 0
    for (let i = 0; i < pc.count; i++) {
      const r = pc.getX(i), g = pc.getY(i), b = pc.getZ(i)
      if (g > r * 1.6 && g > b * 1.6) {
        greenVerts++
        if (g > maxGreen) maxGreen = g
      }
    }
    expect(greenVerts).toBeGreaterThan(0)
    expect(maxGreen).toBeLessThan(0.18)

    expect(streetPropColourHex('planters', 0)).toBe(0xffffff)
    expect(streetPropColourHex('benches', 0)).toBe(0xffffff)
  })

  it('keeps multi-arm road junction aprons crisp and compact instead of bloating into circular hubs', () => {
    const acc = newAcc()
    const world = (past: number, lat: number) => ({ x: past, z: lat })
    const ground = () => 0
    const anchor = { x: 0, y: 0, z: 0 }
    const makeArm = (x1: number, z1: number): TownRoad => ({
      cls: 4,
      oneway: false,
      halfM: 4,
      points: [[0, 0], [x1, z1]],
      from: 0,
      to: 1
    })
    const roads: TownRoad[] = [
      makeArm(40, 0),
      makeArm(-40, 0),
      makeArm(0, 40),
      makeArm(0, -40)
    ]
    buildTownRoadJunctions(acc, roads, -100, 100, world, ground, anchor, -50)
    expect(acc.pos.length).toBeGreaterThan(0)
    let maxX = 0, maxZ = 0
    for (let i = 0; i < acc.pos.length; i += 3) {
      maxX = Math.max(maxX, Math.abs(acc.pos[i]))
      maxZ = Math.max(maxZ, Math.abs(acc.pos[i + 2]))
    }
    // Tight road-aligned 4-way apron for 4 m half-width arms stays compact around the junction box (well below old 2.2 m bloat).
    expect(maxX).toBeLessThan(5.0)
    expect(maxZ).toBeLessThan(5.0)
  })
})
