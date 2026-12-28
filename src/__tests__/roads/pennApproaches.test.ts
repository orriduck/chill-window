import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three/webgpu'
import { buildCrossing } from '../../world/stations/legCrossings'
import { accToGeometry, newAcc } from '../../world/stations/StationKitGeometry'
import { beforeAll, expect, it } from 'vitest'
import { crossingsOf, crossingAt, crossingSkew, openingOf } from '../../world/crossings'
import { applyLegScape, loadScapes } from '../../world/legScape'
import { surveyedLines } from '../../world/surveyedRail'
import { evaluateElevation } from '../../world/WorldSpline'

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
