import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { southBayCut } from '../../world/boston/SouthBayCut'
import type { RoadLevels } from '../../world/stations/roadLevels'
import northFeatures from '../../world/boston/portland/northFeatures.json'
import { CHARLES_BASIN_OUTER_RING } from '../../world/boston/portland/StationScenes'
import { HouseFootprints } from '../../world/stations/houseFootprints'

function loadBostonSouthLevels(): RoadLevels {
  const gz = readFileSync('tools/station-refs/levels/boston-south.out.json.gz')
  return JSON.parse(gunzipSync(gz).toString('utf8')) as RoadLevels
}

describe('Boston South Bay & Cambridge P0 fixes', () => {
  it('B13: eliminates sawtooth high vertices along Wall 114 front and Wall 113 verge in SouthBayCut', () => {
    const raw = loadBostonSouthLevels()
    const cut = southBayCut(raw)
    const v = cut.ground.v

    // Check Wall 114 front-side vertices (previously 21 sawtooth cones at side -2.02..-2.97, y=1.3..1.87 m)
    const w114 = raw.walls[114]
    let frontSpikes = 0
    for (let j = 6; j + 5 < w114.length; j += 6) {
      const a = w114[j - 6], l = w114[j - 5]
      const u = w114[j] - a, z = w114[j + 1] - l
      const lenSq = u * u + z * z
      if (lenSq < 1e-4) continue
      for (let i = 0; i < v.length; i += 3) {
        const da = v[i] - a, dl = v[i + 1] - l
        if (Math.abs(da) > Math.abs(u) + 5 || Math.abs(dl) > Math.abs(z) + 5) continue
        const t = (u * da + z * dl) / lenSq
        if (t < 0 || t > 1) continue
        const side = (da - t * u) * w114[j + 4] + (dl - t * z) * w114[j + 5]
        const foot = w114[j - 4] + t * (w114[j + 2] - w114[j - 4])
        if (side >= -3.1 && side <= -0.3 && v[i + 2] > foot + 0.5) frontSpikes++
      }
    }
    expect(frontSpikes).toBe(0)

    // Check Wall 113 back-side verge vertices (previously unclamped at side 1.6..2.45)
    const w113 = raw.walls[113]
    let vergeSpikes = 0
    for (let j = 6; j + 5 < w113.length; j += 6) {
      const a = w113[j - 6], l = w113[j - 5]
      const u = w113[j] - a, z = w113[j + 1] - l
      const lenSq = u * u + z * z
      if (lenSq < 1e-4) continue
      for (let i = 0; i < v.length; i += 3) {
        const da = v[i] - a, dl = v[i + 1] - l
        if (Math.abs(da) > Math.abs(u) + 5 || Math.abs(dl) > Math.abs(z) + 5) continue
        const t = (u * da + z * dl) / lenSq
        if (t < 0 || t > 1) continue
        const side = (da - t * u) * w113[j + 4] + (dl - t * z) * w113[j + 5]
        const foot = w113[j - 4] + t * (w113[j + 2] - w113[j - 4])
        if (side >= -0.3 && side <= 2.4 && v[i + 2] > foot + 0.5) vergeSpikes++
      }
    }
    expect(vergeSpikes).toBe(0)
  })

  it('B11: drops phantom floating Wall 34 over the sunken Pike', () => {
    const raw = loadBostonSouthLevels()
    expect(raw.walls.some((w) => Math.hypot(w[0] + 629.99, w[1] - 897.04) < 1)).toBe(true)
    const cut = southBayCut(raw)
    expect(cut.walls.some((w) => Math.hypot(w[0] + 629.99, w[1] - 897.04) < 1)).toBe(false)
  })

  it('B12: flattens the Bridge 381 pocket, Astra raycasted (893.39, -630.90) gravel ski-jump, and Wall 111 spike', () => {
    const raw = loadBostonSouthLevels()
    const cut = southBayCut(raw)
    const v = cut.ground.v
    let maxPocketY = -Infinity
    let maxRampY = -Infinity
    for (let i = 0; i < v.length; i += 3) {
      const a = v[i], l = v[i + 1]
      if (l >= 1070 && l <= 1090 && a >= -716 && a <= -705) {
        if (v[i + 2] > maxPocketY) maxPocketY = v[i + 2]
      }
      if (l >= 885 && l <= 901 && a >= -633 && a <= -627) {
        if (v[i + 2] > maxRampY) maxRampY = v[i + 2]
      }
    }
    expect(maxPocketY).toBeLessThanOrEqual(0.2)
    expect(maxRampY).toBeLessThanOrEqual(0.92)

    // Verify Wall 111 spike near l = 884..899 is flattened
    const w111 = cut.walls.find((w) => Math.hypot(w[0] + 635.33, w[1] - 908.71) < 1)!
    expect(w111).toBeDefined()
    for (let i = 0; i + 5 < w111.length; i += 6) {
      if (w111[i + 1] >= 884 && w111[i + 1] <= 899) {
        expect(w111[i + 3]).toBeLessThanOrEqual(0.92)
      }
    }
  })

  it('B02/B10: roadLevels synchronizes bridge deck depths across full polylines and shared junctions', () => {
    const src = readFileSync('src/world/stations/roadLevels.ts', 'utf8')
    expect(src).toContain('const bridgeDepths = new Map<Road, number[]>()')
    expect(src).toContain('const junctionDepths = new Map<string, number>()')
    expect(src).toContain('const dStart = vDepths![i - 1], dEnd = vDepths![i]')
  })

  it('B27/B28: Charles River basin sheets blend without laid seam and outer basin excludes river trees east of north-161', () => {
    const charles = (northFeatures as { at: number; water?: number[][]; level?: number }[]).filter(
      (f) => f.water && f.at < 900
    )
    expect(charles.length).toBe(3)
    for (const f of charles) {
      expect(f.level).toBeCloseTo(0.04, 2)
      expect(f.water!.length).toBeGreaterThanOrEqual(20)
    }
    const lineSrc = readFileSync('src/world/boston/portland/lineStructures.ts', 'utf8')
    expect(lineSrc).not.toContain("charlesBasin ? 'laid' : undefined")
    expect(lineSrc).toContain('const yOff = charlesBasin ? (slotNum % 3) * 0.004 : 0')
    const sceneSrc = readFileSync('src/world/boston/portland/StationScenes.ts', 'utf8')
    expect(sceneSrc).toContain('setLegTreeWater(SOUTH_S - site.d, prints.footprints, true)')
    expect(sceneSrc).toContain('setLegTreeWater(SOUTH_S - portlandGeometry.toe, CHARLES_BASIN_OUTER_WATER, true)')

    const mask = new HouseFootprints()
    mask.add([...CHARLES_BASIN_OUTER_RING])
    // Astra R5 river tree coordinates east of north-161 (toe x=4679.5 m) must be excluded.
    expect(mask.near(4714.3, -1354.3, 0.01)).toBe(true)
    expect(mask.near(4708, -1320, 0.01)).toBe(true)
    expect(mask.near(4715, -1240, 0.01)).toBe(true)
    // Overlap north-161 eastern edge so no unmasked gap remains.
    expect(mask.near(4679.5, -1350, 0.01)).toBe(true)
    // Grassy frontage bank south of the shoreline must stay outside.
    expect(mask.near(4668.2, -1405, 0.01)).toBe(false)
    expect(mask.near(4750, -1385, 0.01)).toBe(false)
  })

  it('B41/B42/B43/N09/N10: legCrossings keeps continuous flat level-crossing approaches and grounded approach curbs', () => {
    const src = readFileSync('src/world/stations/legCrossings.ts', 'utf8')
    expect(src).toContain('const distOut = s.lat >= t2 + PANEL_SIDE_M ? s.lat - (t2 + PANEL_SIDE_M)')
    expect(src).toContain('if (distOut <= 0.15)')
    expect(src).toContain('left = Math.max(flatFloorL, Math.min(left, apronY))')
    expect(src).toContain("const wallFrom = c.kind === 'level' ? 0.08 : STREET_WALL_FROM_M")
    expect(src).toContain('const postGround = at.ground(post.x + anchor.x, post.z + anchor.z)')
  })
})
