import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MEASURED_LINES } from '../generated/lines'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { WorldSpline } from '../world/WorldSpline'
import { legLineAt, legScapeShare } from '../world/legScape'
import { departureProfile } from '../world/railProfile'
import { makePlacer } from '../world/stations/StationSurroundings'
import { edgeStyleOf } from '../world/stations/railEdges'
import { setStationKitTerrain, decodeStationKitTerrain } from '../world/stations/stationKits'
// @ts-expect-error plain JS tool
import { LINES_INDEX, linesIndex } from '../../tools/station-refs/lib/lines.mjs'

describe('measured lines', () => {
  it('have an index that matches their settings', () => {
    expect(readFileSync(LINES_INDEX, 'utf8')).toBe(linesIndex())
  })

  it('are found by their own land and nothing else', () => {
    const line = MEASURED_LINES.find((l) => l.id === 'zurich-sargans')!, stop = getStationStopS(getStationIndexById(line.from))
    expect(legLineAt(stop + 20_000, 0)?.line).toBe(line)
    expect(legLineAt(getStationStopS(getStationIndexById('salzburg-hbf')), 6_500)).toBeNull()
    expect(departureProfile(line.from)?.leadM).toBe(line.leadM)
  })

  it('go on where the kit of Innsbruck ends, on both sides, without a field fence', () => {
    const stop = getStationStopS(getStationIndexById('innsbruck-hbf'))
    for (const [at, id] of [[-9_500, 'sargans-innsbruck'], [9_500, 'innsbruck-salzburg']] as const) {
      expect(legLineAt(stop + at, 0)?.line).toMatchObject({ id, fieldFence: false })
      expect(legScapeShare(stop + at)).toBe(1)
    }
  })

  it('need an edge style of their own country', () => {
    expect(edgeStyleOf('Switzerland').tallWallM).toBeGreaterThan(0)
    expect(edgeStyleOf('Austria').tallWallM).toBeGreaterThan(0)
    expect(() => edgeStyleOf('Italy')).toThrow(/Italy/)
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
