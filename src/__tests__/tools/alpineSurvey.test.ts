import { expect, it } from 'vitest'
import { SCAPE } from '../../generated/lines/sargans-innsbruck/scape'
// @ts-expect-error Node verifier has no declarations
import { checkStationBearings } from '../../../tools/station-refs/verifyPass1.mjs'

it('checks Sargans against the platform before the Buchs turn and rejects a reversed departure', () => {
  const options = { legId: 'sargans-innsbruck', fromStation: 'sargans' }
  const result = checkStationBearings(options)
  expect(result.status).toBe('PASS')
  expect(result.stations[0].bearingDiffDeg).toBeLessThan(5)
  const reversed = [[47.04503, 9.44514], [47.04554, 9.44334], [47.046, 9.442]]
  expect(checkStationBearings({ ...options, rideWays: { [options.legId]: reversed } }).status).toBe('FAIL')
})

it('keeps the Rosanna valley below its hillside without subtracting the tunnel roof twice', () => {
  const heights = Buffer.from(SCAPE.heights, 'base64')
  for (const m of [108800, 109120]) {
    const row = (m - SCAPE.startM) / SCAPE.stepM
    const left = (offset: typeof SCAPE.offsets[number]) =>
      heights.readInt16LE(2 * (row * SCAPE.offsets.length * 2 + SCAPE.offsets.indexOf(offset))) * SCAPE.unitM
    expect(left(140)).toBeGreaterThan(left(210))
    expect(left(210)).toBeGreaterThan(left(320))
    expect(left(320)).toBeLessThan(0)
    expect(left(320)).toBeGreaterThan(-50)
  }
})
