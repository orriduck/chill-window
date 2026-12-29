import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SIGNAL_FOOTING_CLEAR_M } from '../../world/trackside/TracksideSignals'
import { clearOfTracks } from '../../world/stations/stationKits'

const readSrc = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8')

describe('tunnels, yard signal clearance, and outer-ring water reflections', () => {
  it('masks open water cover out of reflection bank hits in waterMaterial.ts (SE-WATER-EDGE-001 / SE-ALB-WATER-001)', () => {
    const src = readSrc('src/world/water/waterMaterial.ts')
    expect(src).toContain('const isDryBank = float(1).sub(smoothstep(0.35, 0.85, landCover)).toVar()')
    expect(src).toContain('.mul(isDryBank).toVar()')
  })

  it('uses dominant-axis box projection for stoneUv in WorldStreamer.ts so tunnel aprons and diagonal walls do not stretch (TW-ART-SIN-001)', () => {
    const src = readSrc('src/world/WorldStreamer.ts')
    expect(src).toContain('const stoneIsTop = stoneNAbs.y.greaterThan(stoneNAbs.x.max(stoneNAbs.z))')
    expect(src).toContain('const stoneIsXFace = stoneNAbs.x.greaterThan(stoneNAbs.z)')
    expect(src).not.toContain('const stoneUv = vec2(positionWorld.x.add(positionWorld.z).mul(0.16), positionWorld.y.mul(0.18))')
  })

  it('tucks mountain tunnel portal wing walls into the rock cut to eliminate bright sky gaps (TW-ART-SIN-001)', () => {
    const src = readSrc('src/world/WorldStructures.ts')
    expect(src).toContain('shape.moveTo(-3.5, -1.6)')
    expect(src).toContain('shape.lineTo(-3.5, 11.2)')
    expect(src).toContain('const wingDepth = 4.6')
  })

  it('gives TracksideSignals footing + relay-box clearance beyond adjacent sleeper ends (TW-CHI-005)', () => {
    expect(SIGNAL_FOOTING_CLEAR_M).toBeGreaterThanOrEqual(2.35)
    expect(clearOfTracks(0, -3.1, SIGNAL_FOOTING_CLEAR_M)).toBe(-3.1)
    const src = readSrc('src/world/trackside/TracksideSignals.ts')
    expect(src).toContain('SIGNAL_FOOTING_CLEAR_M)')
  })
})
