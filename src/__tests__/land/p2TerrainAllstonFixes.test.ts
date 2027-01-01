import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('P2 terrain & Allston regression guards', () => {
  it('ProceduralRing avoids high-frequency sharp ridged spur derivatives and extreme luminance contrast', () => {
    const src = readFileSync(resolve('src/world/regions/horizons/HorizonBandSystem.ts'), 'utf8')
    // Must use wider finite-difference step for spurSlopeAz and smooth broad noise.
    expect(src).toContain('const spurDang = PROCEDURAL_SLOPE_DANG * 6')
    expect(src).toContain('const broad = tslNoise2D(c.mul(7.5)')
    // Must keep low-relief coastal spur weight restrained and slopeAz clamped to [-1, 1].
    expect(src).toContain('const spurWeight = mix(float(0.24), float(0.46), tall)')
    expect(src).toContain('.clamp(-1.0, 1.0)')
  })

  it('ForestLodSystem checks stationKitLandAt on positive ground-contact gaps and legHouses for mapped kit trees', () => {
    const src = readFileSync(resolve('src/world/ForestLodSystem.ts'), 'utf8')
    expect(src).toContain('if (kitY !== null) gap = placedY - Math.max(ground.y, kitY)')
    expect(src).toContain('if (legHouses?.near(wx, wz, MAPPED_TREE_HOUSE_CLEAR_M) || (usesKit && nearStationKitHouse(wx, wz, MAPPED_TREE_HOUSE_CLEAR_M))) continue')
  })
})
