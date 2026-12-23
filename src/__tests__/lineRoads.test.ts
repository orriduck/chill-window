import { describe, expect, it } from 'vitest'
import { MEASURED_LINES } from '../generated/lines'
import { decodeRoads } from '../world/stations/legRoads'

const PORTAL_M = 6
const PASSAGE_M = 50

describe.each(MEASURED_LINES.filter((line) => line.roads))('streets beside the open line $id', (line) => {
  it('keeps off the tracks, except over a tunnel and under a bridge', async () => {
    const { roads } = decodeRoads(await line.roads!()), { tunnels, bridges } = line.profile!
    expect(roads.length).toBeGreaterThan(1000)
    const inside = (spans: readonly (readonly [number, number])[], past: number, marginM: number) => spans.some(([a, b]) => past > a + line.leadM - marginM && past < b + line.leadM + marginM)
    const faults: string[] = []
    for (const road of roads) road.points.forEach(([past, side], i) => {
      const before = road.points[i - 1]
      const near = Math.abs(side) - road.halfM < (side > 0 ? 10 : 6) || (before && before[1] * side < 0)
      if (near && !inside(tunnels, past, PORTAL_M) && !inside(bridges, past, PASSAGE_M)) faults.push(`${Math.round(past)} m, ${side} m to the side`)
    })
    expect(faults.slice(0, 5)).toEqual([])
  })

  it('takes the paint off the marked streets where others join', async () => {
    const { roads } = decodeRoads(await line.roads!())
    expect(roads.filter((road) => road.junction).length).toBeGreaterThan(200)
    expect(roads.filter((road) => road.junction && road.cls > 4)).toEqual([])
  })
})
