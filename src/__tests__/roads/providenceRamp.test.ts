import { expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/providence-boston/crossings'
import { ROADS } from '../../generated/lines/providence-boston/roads'
import { decodeCrossings } from '../../world/crossings'
import { decodeRoads, giveWayToCrossings } from '../../world/stations/legRoads'

it('keeps the I-95 exit 43 ramp paved around the bend toward Roosevelt Avenue', () => {
  const { roads } = giveWayToCrossings(decodeRoads(ROADS), decodeCrossings(CROSSINGS))
  const ramp = roads.filter(r => r.oneway && r.cls === 5 && r.to >= 8200 && r.from <= 8275)
  // Sample the curve through the former 71 m gap, including both lips.
  for (const [along, right] of [[8203.5, 167.5], [8214.5, 164.5], [8243, 155.5], [8271.5, 146.5]]) {
    const paved = ramp.some(({ points, halfM }) => points.slice(1).some(([x, y], i) => {
      const [a, b] = points[i], dx = x - a, dy = y - b
      const t = Math.max(0, Math.min(1, ((along - a) * dx + (right - b) * dy) / (dx * dx + dy * dy || 1)))
      return Math.hypot(along - a - t * dx, right - b - t * dy) <= halfM
    }))
    expect(paved, `exit 43 at ${along} m`).toBe(true)
  }
})
