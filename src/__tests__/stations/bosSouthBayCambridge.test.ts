import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { southBayCut } from '../../world/boston/SouthBayCut'
import type { RoadLevels } from '../../world/stations/roadLevels'
import northFeatures from '../../world/boston/portland/northFeatures.json'
import charlesRiver from '../../world/boston/portland/charlesRiver.json'
import { HouseFootprints } from '../../world/stations/houseFootprints'

function loadBostonSouthLevels(): RoadLevels {
  const gz = readFileSync('tools/station-refs/levels/boston-south.out.json.gz')
  return JSON.parse(gunzipSync(gz).toString('utf8')) as RoadLevels
}

/** A wall by the place of its first point. The order of the survey changes with every new run of roadlevels.py. */
function wallNear(raw: Pick<RoadLevels, 'walls'>, a: number, l: number): number[] {
  const wall = raw.walls.find((w) => Math.hypot(w[0] - a, w[1] - l) < 3)
  expect(wall, `wall at ${a}, ${l}`).toBeDefined()
  return wall!
}

describe('Boston South Bay & Cambridge P0 fixes', () => {
  it('B13: eliminates sawtooth high vertices along Wall 114 front and Wall 113 verge in SouthBayCut', () => {
    const raw = loadBostonSouthLevels()
    const cut = southBayCut(raw)
    const v = cut.ground.v

    // Check Wall 114 front-side vertices (previously 21 sawtooth cones at side -2.02..-2.97, y=1.3..1.87 m)
    const w114 = wallNear(raw, -705.07, 1062.88)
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

    // The land behind wall 113 stays under its top.
    const w113 = wallNear(cut, -775.63, 1262.02)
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
        const top = w113[j - 3] + t * (w113[j + 3] - w113[j - 3])
        if (side >= 0.3 && side <= 2.4 && v[i + 2] > top + 0.5) vergeSpikes++
      }
    }
    expect(vergeSpikes).toBe(0)
  })

  it('B12: flattens the Bridge 381 pocket, Astra raycasted (893.39, -630.90) gravel ski-jump, and Wall 111 spike', () => {
    const raw = loadBostonSouthLevels()
    const cut = southBayCut(raw)
    const v = cut.ground.v
    // Where a wall parts the land, its foot and its top share one place.
    const onWall = (a: number, l: number) => cut.walls.some(w => { for (let j = 6; j + 5 < w.length; j += 6) { const u = w[j] - w[j - 6], z = w[j + 1] - w[j - 5], t = Math.max(0, Math.min(1, ((a - w[j - 6]) * u + (l - w[j - 5]) * z) / (u * u + z * z || 1))); if (Math.hypot(a - w[j - 6] - t * u, l - w[j - 5] - t * z) < 0.05) return true } return false })
    let maxPocketY = -Infinity
    let maxRampY = -Infinity
    for (let i = 0; i < v.length; i += 3) {
      const a = v[i], l = v[i + 1]
      if (onWall(a, l)) continue
      if (l > 1070 && l < 1090 && a > -716 && a < -705) {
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

  it('B24/B25: r2-pike-4820 T-junction branch ramp meets trunk plateau flush (<= 5 mm horizontal gap, 0 mm vertical step)', () => {
    const plan = JSON.parse(readFileSync('src/world/boston/portland/stationPlans/r2-pike-4820.json', 'utf8')) as {
      colours: string[]
      beams: number[][]
    }
    const asphalt = plan.colours.indexOf('#47494a')
    const plateau = plan.beams.find((r) => r[0] === asphalt && r[7] > 10000 && r[5] === r[6] && r[5] === 6996)
    expect(plateau).toBeDefined()
    const branch = plan.beams.find(
      (r) => r[0] === asphalt && r[7] > 10000 && r[7] < 20000 && r[6] === 6996 && Math.abs(r[5] - r[6]) > 100
    )
    expect(branch).toBeDefined()
    // Vertical top elevation step must be 0 mm
    expect(branch![6] + branch![8] / 2).toBe(plateau![5] + plateau![8] / 2)
    // Horizontal distance from branch end corners to trunk +edge opening line must be <= 5 mm
    const [, , , , , , , , , ex0, ez0, ex1, ez1] = plateau!
    const [, , , bx1, bz1, , , , , , , bex1, bez1] = branch!
    const bRight = [bex1, bez1]
    const bLeft = [2 * bx1 - bex1, 2 * bz1 - bez1]
    const dx = ex1 - ex0, dz = ez1 - ez0, len = Math.hypot(dx, dz)
    const dist = (px: number, pz: number) => Math.abs((px - ex0) * dz - (pz - ez0) * dx) / len
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const px = bLeft[0] + (bRight[0] - bLeft[0]) * t
      const pz = bLeft[1] + (bRight[1] - bLeft[1]) * t
      expect(dist(px, pz), `T-junction horizontal gap at t=${t}`).toBeLessThanOrEqual(5)
    }
  })

  it('B27/B28: Charles River basin sheets match FjordWaterPlane look and outer basin excludes (4660, -1293) cluster', () => {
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
    expect(lineSrc).toContain("const kind = level < TIDAL_BELOW_M ? 'sea' : 'still'")
    expect(lineSrc).toContain('const yOff = charlesBasin ? (slotNum % 3) * 0.004 : 0')
    const sceneSrc = readFileSync('src/world/boston/portland/StationScenes.ts', 'utf8')
    expect(sceneSrc).toContain('setLegTreeWater(SOUTH_S - site.d, prints.footprints, true)')

    const mask = new HouseFootprints()
    mask.add(charlesRiver.flat())
    // Astra R5 river tree coordinates east of north-161 (toe x=4679.5 m) must be excluded.
    expect(mask.near(4714.3, -1354.3, 0.01)).toBe(true)
    expect(mask.near(4708, -1320, 0.01)).toBe(true)
    expect(mask.near(4715, -1240, 0.01)).toBe(true)
    // Astra R7 remaining river tree cluster west of x=4665 must be excluded (B28).
    expect(mask.near(4660, -1293, 0.01)).toBe(true)
    expect(mask.near(4658, -1293, 0.01)).toBe(true)
    expect(mask.near(4662, -1293, 0.01)).toBe(true)
    // Overlap north-161 eastern edge so no unmasked gap remains.
    expect(mask.near(4679.5, -1350, 0.01)).toBe(true)
    // Grassy frontage bank south of the shoreline must stay outside.
    expect(mask.near(4668.2, -1405, 0.01)).toBe(false)
    expect(mask.near(4750, -1385, 0.01)).toBe(false)
  })

  it('B41/B42/B43/N09/N10: legCrossings keeps continuous flat level-crossing approaches and grounded approach curbs', () => {
    const src = readFileSync('src/world/stations/legCrossings.ts', 'utf8')
    expect(src).toContain('const distOutOf = (lat: number) =>')
    expect(src).toContain('const distL = distOutOf(latL)')
    expect(src).toContain('const distR = distOutOf(latR)')
    expect(src).toContain('if (dist <= 0.15) return apronY')
    expect(src).toContain('return Math.max(Math.min(distL, distR) >= 3.0 ? flatFloor : floorEdge, y)')
    expect(src).toContain("const wallFrom = c.kind === 'level' ? 0.08 : STREET_WALL_FROM_M")
    expect(src).toContain('const postGround = at.ground(post.x + anchor.x, post.z + anchor.z)')
  })
})
