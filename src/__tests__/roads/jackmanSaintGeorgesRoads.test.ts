import { describe, expect, it } from 'vitest'
import { MEASURED_LINES } from '../../generated/lines'
import { CROSSINGS } from '../../generated/lines/jackman-me-saint-georges-qc/crossings'
import { ROADS } from '../../generated/lines/jackman-me-saint-georges-qc/roads'
import { applyCrossings, resetCrossings } from '../../world/crossings'
import { loadScapes } from '../../world/legScape'
import { decodeRoads } from '../../world/stations/legRoads'
import { gamePast, surveyedLines } from '../../world/surveyedRail'

describe('jackman-me-saint-georges-qc P0/P1 terrain and bench repairs', () => {
  it('preserves all 1,845 mapped road segments on jackman-me-saint-georges-qc', () => {
    const { roads } = decodeRoads(ROADS)
    const totalSegments = roads.reduce((sum, r) => sum + r.points.length - 1, 0)
    expect(totalSegments).toBe(1845)
  })

  it('widens preferLine past the ±500 m road corridor so off-axis station terrain stops adding a canyon wall', () => {
    const line = MEASURED_LINES.find((l) => l.id === 'jackman-me-saint-georges-qc')!
    expect(line.preferLine).toEqual([[61500, 68750, -1200, 1200, 450]])
    const [[from, to, left, right, blend]] = line.preferLine!
    // Full scape coverage reaches past every road node (max |right| = 500 m) and south P0 at 63.18 km.
    expect(from + blend).toBeLessThanOrEqual(62000)
    expect(to).toBeGreaterThanOrEqual(68750)
    expect(left + blend).toBeLessThanOrEqual(-550)
    expect(right - blend).toBeGreaterThanOrEqual(550)
  })

  it('replaces the obsolete +32 m fake-plateau bench at km 68.46–68.54 with a smooth scape-aligned grade', async () => {
    await loadScapes()
    resetCrossings()
    const surveyed = surveyedLines().find((l) => l.line.id === 'jackman-me-saint-georges-qc')!
    const at = (past: number) => surveyed.stopS + gamePast(surveyed, past)

    const bench = CROSSINGS.roadGrades!.find((g) => Math.abs(g[2] - 68462) < 1)
    expect(bench).toBeDefined()
    expect(applyCrossings(12.1, at(68489), -134, 0)).toBeCloseTo(4.2, 1)
    expect(applyCrossings(1.6, at(68540.5), -43, 0)).toBeCloseTo(1.6, 1)
  })
})
