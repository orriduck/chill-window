import { describe, expect, it } from 'vitest'
import { TrainConsist } from '../../train/TrainConsist'

describe('Cutaway opaque-when-closed contract, light clearance & atmosphere optics', () => {
  it('mounts all carriage interior PointLights strictly above rail floor (zero under-train light leak)', () => {
    const consist = new TrainConsist()
    const diag = consist.getCutawayDiagnostics('lounge')
    expect(diag.interiorLightCount).toBeGreaterThanOrEqual(6)
    expect(diag.minLightFloorClearanceM).toBeGreaterThan(0)
    expect(diag.allExteriorOpaque).toBe(true)
    consist.dispose()
  })
})
