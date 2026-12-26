import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { Vector3 } from 'three/webgpu'
import { COVERS, NODES, POINTS } from '../../generated/lines/providence-boston/approach'
import survey from '../../world/boston/nec.json'
import { GLOBAL_LOOP_LENGTH_M } from '../../world/GlobalRailNetwork'
import { WorldSpline, isSurveyedCover, isCityCover, computeTunnelFactor } from '../../world/WorldSpline'
import { bostonPosition, SOUTH_S } from '../../world/boston/BostonDeparture'
import { southOrigin } from '../../world/boston/ProvidenceApproach'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { decodeStationKitTerrain, setStationKitTerrain, stationKitTerrain } from '../../world/stations/stationKits'
import { coverRoof } from '../../world/stations/trackside'
import { applyCrossings, crossingsOf } from '../../world/crossings'
import { loadScapes } from '../../world/legScape'
import { gamePast, surveyedLines } from '../../world/surveyedRail'

beforeAll(loadScapes)

it('takes the train through the Tower 1 curve and onto the modelled track 4 from either end of the approach', () => {
  for (const [lap, offset] of [[0, 21_000], [GLOBAL_LOOP_LENGTH_M, 0]]) {
    const stop = SOUTH_S + lap, path = new WorldSpline(stop - offset)
    const at = path.sampleLocal(stop), origin = southOrigin(at.worldPos, at.flatLeft)
    const datum = bostonPosition(SOUTH_S, new Vector3()).y
    for (const d of [-34, 0, 200, 432, 526, 586.5, 623, 655.5, 679.6, 819, 1_200, 2_000, 20_519]) {
      const position = path.sampleLocal(stop - d).worldPos.sub(origin)
      const rail = bostonPosition(SOUTH_S - d, new Vector3())
      expect(Math.hypot(position.dot(at.flatLeft) - rail.x, position.dot(at.tangent) - rail.z), String(d)).toBeLessThan(0.01)
      if (d <= 432) expect(position.y).toBeCloseTo(rail.y - datum, 2)
    }
  }
})

it('keeps both I-90 bores below the open rail and separates the Back Bay covers', () => {
  for (const d of [526, 586.5, 623, 655.5, 679.6, 819, 1_200, 1_550]) {
    expect(computeTunnelFactor(SOUTH_S - d), String(d)).toBe(0)
  }
  for (const d of [1_430, 1_900, 2_600, 3_900]) {
    expect(isSurveyedCover(SOUTH_S - d), String(d)).toBe(true)
    expect(isCityCover(SOUTH_S - d)).toBe(true)
  }
})

it('keeps the fill behind the Back Bay headwalls and the open cut at track level', async () => {
  await loadScapes()
  const id = 'boston-south', previous = stationKitTerrain(id)
  const terrain = JSON.parse(readFileSync('public/stations/boston-south.terrain.json', 'utf8'))
  setStationKitTerrain(id, decodeStationKitTerrain(terrain))
  try {
    const spline = new WorldSpline(SOUTH_S - 1_550), surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(SOUTH_S - 1_550)
    for (const d of [1_390, 1_410, 1_482, 1_550, 1_651, 1_680, 2_050]) {
      const sample = spline.sampleLocal(SOUTH_S - d)
      const covered = [1_410, 1_680, 2_050].includes(d)
      for (const side of [-11.5, -7.5, 0, 4, 7.5, 11.5]) {
        const height = surface.evaluateCorridorPoint(sample, side).height - sample.worldPos.y
        if (covered) expect(height).toBeCloseTo(coverRoof(side), 2)
        else expect(height).toBeLessThan(0)
      }
    }
  } finally {
    setStationKitTerrain(id, previous)
  }
})

it('opens the bed at both abutments on all twelve river crossings, including the two long spans', async () => {
  await loadScapes()
  const line = surveyedLines().find(l => l.line.from === 'providence')!
  const water = crossingsOf(line.line.crossings).filter(c => c.kind === 'water')
  expect(water).toHaveLength(12)
  for (const [a, b] of [[8002, 8119], [11568, 11579], [13130, 13161], [13222, 13245], [16092, 16110], [17727, 17744], [24292, 24310], [26430, 26437], [45234, 45460], [46992, 47001], [49763, 49804], [56098, 56119]]) {
    const start = gamePast(line, a), end = gamePast(line, b)
    const c = water.find(c => c.points[c.mid].past > start && c.points[c.mid].past < end)!
    expect(c, `${a}-${b}`).toBeDefined()
    expect(Math.abs(c.points[c.mid].past + c.span![0] - start)).toBeLessThan(1.0)
    expect(Math.abs(c.points[c.mid].past + c.span![1] - end)).toBeLessThan(1.0)
    for (const at of [start, end]) expect(applyCrossings(0, line.stopS + at, 0, 0)).toBeLessThan(-2)
  }
})

it('restores the complete Boston survey exactly, including cant, stop controls and covers', () => {
  expect(POINTS).toEqual(survey.points)
  expect(NODES).toEqual(survey.nodes)
  expect(COVERS).toEqual(survey.legs.flatMap(([a, , , , t], i) => t ? [[a, survey.legs[i + 1][0]]] : []))
})
