import { describe, expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/cleveland-erie/crossings'
import { applyCrossingsList, decodeCrossings } from '../../world/crossings'

const crossings = decodeCrossings(CROSSINGS, (m) => m, true)
const crossingAt = (pastM: number, kind?: string) => {
  const c = crossings.find(
    (o) => Math.abs(o.points[o.mid].past - pastM) < 1 && (!kind || o.kind === kind)
  )
  expect(c, `missing crossing at ${pastM}`).toBeDefined()
  return c!
}

const maxAdjacentGrade = (points: readonly { past: number; lat: number; h: number }[]) => {
  let worst = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const d = Math.hypot(b.past - a.past, b.lat - a.lat)
    if (d > 0.5) worst = Math.max(worst, Math.abs(b.h - a.h) / d)
  }
  return worst
}

describe('cleveland-erie P0/P1 crossing profile repairs', () => {
  it('clears adjacent-rail 3DEP bridge-deck spikes on underpasses (incl. P0 Nottingham Rd at km 14.53)', () => {
    for (const pastM of [6523.5, 14531.5, 14972.0, 134692.5, 142431.0]) {
      const c = crossingAt(pastM, 'under')
      expect(maxAdjacentGrade(c.points), `underpass at ${pastM} m`).toBeLessThan(0.25)
    }
    const nottingham = crossingAt(14531.5, 'under')
    for (const p of nottingham.points) {
      if (p.lat >= -56 && p.lat <= -9.5) expect(p.h).toBeLessThan(-3.5)
    }
  })

  it('keeps Ashtabula River and parallel gorge footpath below deck level (clears P0 land-step at km 87.03)', () => {
    const river = crossingAt(87005.0, 'water')
    for (const p of river.points) {
      expect(p.h).toBeLessThanOrEqual(-22.0)
    }
    const path = crossingAt(87024.0, 'under')
    expect(maxAdjacentGrade(path.points)).toBeLessThan(0.2)
    for (const p of path.points) {
      if (p.lat >= -22 && p.lat <= 57) expect(p.h).toBeLessThan(-18.0)
    }
  })

  it('keeps Eddy Rd, Millfair Rd, and km 85.95 overpasses free of bare-earth deck drops and under-span fill', () => {
    for (const pastM of [9274.0, 85948.0, 140767.5]) {
      const c = crossingAt(pastM, 'over')
      expect(maxAdjacentGrade(c.points), `overpass at ${pastM} m`).toBeLessThan(0.25)
    }

    const eddy = crossingAt(9274.0, 'over')
    expect(eddy.boundedApproach).toBe(true)
    // Lakeland Freeway passes under Eddy Rd at lat ~ -50 m: terrain must stay down at ground level.
    expect(applyCrossingsList(0, 9270.0, -50, 0, [eddy])).toBeLessThan(0.5)

    const millfair = crossingAt(140767.5, 'over')
    expect(millfair.boundedApproach).toBe(true)
    // Second parallel rail corridor passes under Millfair Rd at lat ~ +85 m: keep span open.
    expect(applyCrossingsList(0, 140761.0, 85, 0, [millfair])).toBeLessThan(0.5)
    // East approach embankment meets the 106 m terrain column behind the abutment.
    expect(applyCrossingsList(0, 140759.5, 106, 0, [millfair])).toBeGreaterThan(10.0)
  })
})
