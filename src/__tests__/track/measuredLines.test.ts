import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { GLOBAL_LEGS, LEG_GRID_M, getStationIndexById, getStationStopS, sceneryS, sceneryShift } from '../../world/GlobalRailNetwork'
import { MEASURED_LINES } from '../../generated/lines'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline, evaluateCurvature } from '../../world/WorldSpline'
import { legLineAt, legScapeShare, loadScapes } from '../../world/legScape'
import { makePlacer } from '../../world/stations/StationSurroundings'
import { setStationKitTerrain, decodeStationKitTerrain } from '../../world/stations/stationKits'
// @ts-expect-error plain JS tool
import { LINES_INDEX, linesIndex } from '../../../tools/station-refs/lib/lines.mjs'

describe('measured lines', () => {
  beforeAll(loadScapes)

  it('have an index that matches their settings', () => {
    expect(readFileSync(LINES_INDEX, 'utf8')).toBe(linesIndex())
  })

  it('give a leg its real length, and leave the scenery of the stops behind it as it was', () => {
    for (const line of MEASURED_LINES) {
      const leg = GLOBAL_LEGS.find((l) => l.fromStationId === line.from && l.toStationId === line.to)!
      if (line.legM) expect(Math.abs(leg.lengthM - line.legM)).toBeLessThanOrEqual(LEG_GRID_M / 2)
    }
    for (const [id, before] of [['linz-hbf', 550_480], ['boston-south', 35_704_490], ['saint-georges-qc', 36_226_444], ['paris-gare-de-lyon', 44_161_607]] as const) {
      const stop = getStationStopS(getStationIndexById(id))
      expect(sceneryS(stop)).toBe(before)
      // A negative offset (Boston) gives a signed zero remainder.
      expect(Math.abs(sceneryShift(stop) % LEG_GRID_M)).toBe(0)
    }
  })

  it('do not turn a longer leg back onto itself', () => {
    for (const line of MEASURED_LINES) {
      const from = getStationStopS(getStationIndexById(line.from)) + 12_000, to = getStationStopS(getStationIndexById(line.to)) - 12_000
      let turn = 0, low = 0, high = 0
      for (let s = from; s < to; s += 50) {
        turn += evaluateCurvature(s) * 50
        low = Math.min(low, turn)
        high = Math.max(high, turn)
      }
      expect(((high - low) * 180) / Math.PI, line.from).toBeLessThan(260)
    }
  })

  it('go on where the kit of Innsbruck ends, on both sides, without a field fence', () => {
    const stop = getStationStopS(getStationIndexById('innsbruck-hbf'))
    for (const [at, id] of [[-9_500, 'sargans-innsbruck'], [9_500, 'innsbruck-salzburg']] as const) {
      expect(legLineAt(stop + at, 0)?.line).toMatchObject({ id, fieldFence: false })
      expect(legScapeShare(stop + at)).toBe(1)
    }
  })

  it('keep the houses of a kit off false cliffs only where its ground grid is coarse', () => {
    const slope = (id: string) => {
      const stop = getStationStopS(getStationIndexById(id)), spline = new WorldSpline(stop)
      setStationKitTerrain(id, decodeStationKitTerrain(JSON.parse(readFileSync(`public/stations/${id}.terrain.json`, 'utf8'))))
      try {
        return makePlacer(spline, new UnifiedWorldSurface(spline), stop, spline.sampleLocal(stop).worldPos.clone()).maxSlope
      } finally {
        setStationKitTerrain(id, null)
      }
    }
    expect(slope('salzburg-hbf')).toBe(0.36)
    expect(slope('sargans')).toBe(0.36)
    expect(slope('zurich-hb')).toBeUndefined()
    expect(slope('innsbruck-hbf')).toBeUndefined()
  })
})
