import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three/webgpu'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { decodeRoads, prepareRoadTileLayout, roadGround } from '../../world/stations/legRoads'
import { buildCrossing, crossingHeights } from '../../world/stations/legCrossings'
import { accToGeometry, newAcc } from '../../world/stations/StationKitGeometry'
import { beforeAll, expect, it } from 'vitest'
import { crossingsOf, crossingAt, crossingSkew, openingOf } from '../../world/crossings'
import { applyLegScape, loadScapes } from '../../world/legScape'
import { surveyedLines } from '../../world/surveyedRail'
import { evaluateElevation, WorldSpline } from '../../world/WorldSpline'

beforeAll(loadScapes)

it('keeps both Grand Central Parkway carriageways inside the same railway bridge opening', () => {
  const penn = surveyedLines().find(l => l.line.from === 'new-york-penn')!
  const roads = crossingsOf(penn.line.crossings).filter(c => c.kind === 'under' && c.cls === 0 && Math.abs(c.points[c.mid].past - 9638) < 10)
  expect(roads).toHaveLength(2)
  const bridge = roads.reduce((a, b) => a.halfM > b.halfM ? a : b)
  const [start, end] = openingOf(bridge)
  for (const right of [-4.7, 0, 4.2, 8.9]) {
    for (const road of roads) {
      const offset = crossingAt(road, right).past - crossingAt(bridge, right).past
      const edge = road.halfM * crossingSkew(road)
      expect(offset - edge).toBeGreaterThan(start)
      expect(offset + edge).toBeLessThan(end)
    }
  }
})

it('brings the East River bank up gradually under the north end of Hell Gate Bridge', () => {
  const penn = surveyedLines().find(l => l.line.from === 'new-york-penn')!
  const bank = (m: number) => {
    const s = penn.stopS + m, rail = evaluateElevation(s)
    return applyLegScape(rail - 0.6, s, 12, rail, 0, 0, 0)
  }
  for (let m = 11673; m < 11805; m += 6) {
    expect(Math.abs(bank(m + 6) - bank(m)), `at ${m} m`).toBeLessThan(6)
  }
})

it('leaves both lower roadways of the George Washington Bridge clear beneath the upper span', () => {
  const hudson = surveyedLines().find(l => l.line.from === 'poughkeepsie')!
  const decks = crossingsOf(hudson.line.crossings).filter(c => c.kind === 'over' && Math.abs(c.points[c.mid].past - 104047) < 10)
  expect(decks).toHaveLength(4)
  const acc = newAcc()
  for (const deck of decks) buildCrossing(acc, deck, decks, {
    world: (past, lat) => ({ x: lat, z: -past }), railY: () => 0, track2: () => 4.2,
    ground: () => 0, anchor: { x: 0, y: 0, z: -104047 }, dryM: -Infinity
  })
  const mesh = new Mesh(accToGeometry(acc), new MeshBasicMaterial({ side: DoubleSide }))
  try {
    const ray = new Raycaster()
    const lower = decks.filter(c => c.points[c.mid].h < 21)
    expect(lower).toHaveLength(2)
    for (const deck of lower) {
      const point = (i: number) => {
        const p = deck.points[i]
        return new Vector3(p.lat, p.h + 2, 104047 - p.past)
      }
      for (let i = deck.lo; i < deck.hi; i++) {
        const delta = point(i + 1).sub(point(i))
        ray.far = delta.length()
        const direction = delta.normalize()
        for (const offset of [-4, 0, 4]) {
          const origin = point(i).addScaledVector(new Vector3(direction.z, 0, -direction.x), offset)
          ray.set(origin, direction)
          expect(ray.intersectObject(mesh), `roadway at ${deck.points[i].lat} m, offset ${offset}`).toHaveLength(0)
        }
      }
    }
  } finally {
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
})

it('keeps the lower roadway clear out to the Hudson clip on both halves of the George Washington Bridge', async () => {
  const line = surveyedLines().find(l => l.line.from === 'poughkeepsie')!.line
  const roads = decodeRoads(await line.roads!()).roads.filter(r =>
    r.bridge && r.cls === 0 && r.points.every(([past, side]) => Math.abs(past - 104086) < 25 && side > 130))
  expect(roads).toHaveLength(4)
  const decks = crossingsOf(line.crossings).filter(c => Math.abs(c.points[c.mid].past - 104047) < 10)
  const layout = prepareRoadTileLayout(roads, (past, side) => ({ x: side, z: -past }), () => -12, decks, () => 0, -10)
  for (const direction of [-1, 1]) {
    const pair = roads.filter(r => Math.sign(r.points[0][1] - r.points.at(-1)![1]) === direction)
    expect(pair).toHaveLength(2)
    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      const [lower, upper] = pair.map(r => layout.deckAt(r, layout.bridges.get(r)!.totalLen * fraction)!).sort((a, b) => a - b)
      expect(upper - lower).toBeGreaterThan(5.5)
    }
  }
})

it('carries the Riverbank Park access road across the railway without a sudden drop at the abutment', () => {
  const hudson = surveyedLines().find(l => l.line.from === 'poughkeepsie')!
  const road = crossingsOf(hudson.line.crossings).find(c => c.points[c.mid].past === 106708)!
  const spline = new WorldSpline(hudson.stopS + 106708)
  const surface = new UnifiedWorldSurface(spline)
  const s = hudson.stopS + 106708
  spline.rebaseToS(s)
  spline.recenterOriginImmediate(s)
  surface.ensureCacheAround(s)
  const rows = crossingHeights(road, {
    world: (past, side) => {
      const p = spline.sampleLocal(hudson.stopS + past)
      return { x: p.worldPos.x - side * p.flatLeft.x, z: p.worldPos.z - side * p.flatLeft.z }
    },
    railY: past => spline.sampleLocal(hudson.stopS + past).worldPos.y,
    track2: () => 4.2, ground: roadGround(surface), anchor: { x: 0, y: 0, z: 0 }, dryM: -Infinity
  })
  const centre = rows.findIndex(p => p && Math.hypot(p.x, p.z) < 1)
  expect(centre).toBeGreaterThan(9)
  for (let i = centre - 8; i <= centre + 3; i++) {
    const a = rows[i - 1]!, b = rows[i]!
    expect(Math.abs(b.y - a.y) / Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(0.12)
  }
})
