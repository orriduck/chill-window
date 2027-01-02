import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { MEASURED_STOPS } from '../../generated/stops'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { surveyedLines } from '../../world/surveyedRail'
import { evaluateElevation, evaluateSurveyLift } from '../../world/WorldSpline'
// @ts-expect-error plain JS tool
import { STOPS_INDEX, stopsIndex } from '../../../tools/station-refs/lib/stops.mjs'

// The lines at Oreway are drawn with `maxGrade` 18 per mille.
const STEEPEST: Record<string, number> = { oreway: 0.018 }

describe('stops with a rail height on both sides', () => {
  beforeAll(loadScapes)
  it('have an index that matches their settings', () => {
    expect(readFileSync(STOPS_INDEX, 'utf8')).toBe(stopsIndex())
  })

  it.each(MEASURED_STOPS.map((m) => [m.id, m] as const))('%s: keeps the measured height, a level platform and a railway grade', (id, m) => {
    const stop = getStationStopS(getStationIndexById(id)), y0 = evaluateElevation(stop), end = m.fromM + (m.cm.length - 1) * 100
    for (const along of [-150, 100, 180]) expect(evaluateElevation(stop + along)).toBeCloseTo(y0, 1)
    for (let i = 0; i < m.cm.length; i += 10) {
      const along = m.fromM + i * 100
      if (Math.abs(along) >= 400) expect(Math.abs(evaluateElevation(stop + along) - y0 - m.cm[i] / 100)).toBeLessThan(0.4)
    }
    let low = Infinity
    for (let s = stop + m.fromM - m.easeM[0] - 500; s < stop + end + m.easeM[1] + 500; s += 50) {
      const y = evaluateElevation(s)
      low = Math.min(low, y)
      expect(Math.abs(evaluateElevation(s + 50) - y) / 50).toBeLessThan(STEEPEST[id] ?? 0.0125)
    }
    expect(low).toBeGreaterThan(12)
  })

  it('moves the general land with the rail and nothing else', () => {
    const m = MEASURED_STOPS[0], stop = getStationStopS(getStationIndexById(m.id))
    expect(evaluateSurveyLift(stop)).toBeCloseTo(m.overM, 3)
    // The line that leaves the stop holds its own heights to the next one, and gives the general land back after it.
    const next = surveyedLines().find((l) => l.line.from === m.id)!
    const out = next.startS + next.lengthM + next.line.arrive!.easeOutM
    expect(evaluateSurveyLift(out + 10)).toBe(0)
    expect(Math.abs(evaluateSurveyLift(out - 100))).toBeLessThan(0.05)
  })
})
