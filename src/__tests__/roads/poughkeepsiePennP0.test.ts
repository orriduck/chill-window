import { describe, expect, it } from 'vitest'
import { loadScapes } from '../../world/legScape'
import { gamePast, surveyedLines } from '../../world/surveyedRail'
import { applyCrossings, resetCrossings } from '../../world/crossings'
import { decodeRoads } from '../../world/stations/legRoads'

describe('poughkeepsie-penn P0 road and terrain repairs', () => {
  it('preserves all 10,926 mapped road segments and keeps the W 153rd cls=6 stub unbridged', async () => {
    const line = surveyedLines().find((l) => l.line.id === 'poughkeepsie-penn')!.line
    const { roads } = decodeRoads(await line.roads!())
    const totalSegments = roads.reduce((sum, r) => sum + r.points.length - 1, 0)
    expect(totalSegments).toBe(10926)

    const w153Stub = roads.find((r) => {
      if (r.cls !== 6 || r.points.length !== 2) return false
      const [a, b] = r.points
      return Math.min(a[0], b[0]) >= 106054 && Math.max(a[0], b[0]) <= 106058 && Math.min(a[1], b[1]) < -15
    })
    expect(w153Stub).toBeDefined()
    expect(w153Stub!.bridge).toBe(false)
  })

  it('grounds Bear Mountain Goat Trail, Breakneck Rd, Scarborough loop, and Riverside Dr to surveyed grades', async () => {
    await loadScapes()
    resetCrossings()
    const surveyed = surveyedLines().find((l) => l.line.id === 'poughkeepsie-penn')!
    const at = (past: number) => surveyed.stopS + gamePast(surveyed, past)

    // Breakneck Ridge Route 9D (north of tunnel, real 3DEP +5.5 m vs scape dip +2.9 m)
    expect(applyCrossings(2.9, at(30860), -65, 0)).toBeCloseTo(5.5, 1)
    // Bear Mountain Bridge Rd / Goat Trail (real 3DEP +85.7 m vs scape dip +82.4 m)
    expect(applyCrossings(82.4, at(46441), -85.5, 0)).toBeCloseTo(85.7, 1)
    // Scarborough turnaround loop stays eased down rather than holding +4.6 m on flat land
    expect(applyCrossings(0, at(70954), 13, 0)).toBeCloseTo(2.2, 1)
    // Riverside Dr curve above viaduct stays flush with West 134th St level (+13.0..13.3 m)
    expect(applyCrossings(8.0, at(107520.5), -52, 0)).toBeCloseTo(13.0, 1)
  })
})
