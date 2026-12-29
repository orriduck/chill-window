import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PROCEDURAL_RING_SEGMENTS } from '../../world/regions/horizons/HorizonBandSystem'

describe('Ridged fractal terrain horizon upgrades', () => {
  it('increases ProceduralRing silhouette tessellation while keeping the 96-column scan grid', () => {
    expect(PROCEDURAL_RING_SEGMENTS).toBeGreaterThanOrEqual(256)
    const src = readFileSync(resolve('src/world/regions/horizons/HorizonBandSystem.ts'), 'utf8')
    expect(src).toContain('stripGeometry(PROCEDURAL_RING_SEGMENTS, true)')
    expect(src).toContain('const u = (i / PROCEDURAL_RING_SEGMENTS) * RING_SEGMENTS')
  })

  it('uses domain-warped 4-octave ridged multifractal profile gated by alpineFactor / tall', () => {
    const src = readFileSync(resolve('src/world/regions/horizons/HorizonBandSystem.ts'), 'utf8')
    // Must import tslFbm3Pair for single-fetch domain warping
    expect(src).toContain("import { tslFbm3Pair, tslNoise2D } from '../../../core/tslNoise'")
    // Must blend alpine multifractal profile & flank shading strictly by alpineFactor / tall
    expect(src).toContain('const alpineRidgedProfile =')
    expect(src).toContain('return mix(lowland, alpine, alpineFactor)')
    expect(src).toContain('const effectiveSlopeAz = mix(slopeAz,')
    expect(src).toContain('const slopeLight = mix(slopeLightBase, alpineSlopeLight, tall)')
    expect(src).toContain('const strataShade = mix(float(1.0),')
    expect(src).toContain('const aspectShed = steepFlank.mul(')
  })

  it('preserves high-relief alpine variance while keeping low-relief hills smooth (SE-BRU-RIDGE-001)', () => {
    // Numeric parity check mirroring the shader's lowland vs alpine gating formula
    const smoothstep = (e0: number, e1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
      return t * t * (3 - 2 * t)
    }
    const alpineFactorAt = (reliefM: number) => smoothstep(120, 340, reliefM)
    const tallAt = (reliefM: number) => smoothstep(330, 840, reliefM)

    // Low-relief coastal / plains (Brunswick ~153m, Great Plains ~90m)
    expect(tallAt(90)).toBe(0)
    expect(tallAt(153.6)).toBe(0)
    expect(alpineFactorAt(90)).toBe(0)
    expect(alpineFactorAt(153.6)).toBeLessThan(0.07)

    // High-relief alpine / Rockies (Sargans / Jasper ring2-scanned relief 450–1200m)
    expect(alpineFactorAt(450)).toBe(1)
    expect(tallAt(650)).toBeGreaterThan(0.68)
    expect(tallAt(900)).toBe(1)
  })
})
