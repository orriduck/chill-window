import { expect, it } from 'vitest'
import { buildCrossing, type CrossingPlace } from '../../world/stations/legCrossings'
import { newAcc } from '../../world/stations/StationKitGeometry'
import type { Crossing } from '../../world/crossings'

it('keeps a mapped river-bank path continuous under its railway bridge without inventing a bridge over nearby water', () => {
  const c: Crossing = {
    kind: 'under', cls: 11, halfM: 1.5, riverBankPath: true, oneway: false,
    pave: [false, false], stairs: [false, false], mid: 2, lo: 1, hi: 3,
    points: [40, 15, 0, -15, -40].map((lat, i) => ({ past: 1000, lat, h: -7, run: [0, 25, 40, 55, 80][i] })),
    from: 1000, to: 1000, reachM: 34, low: null, span: null
  }
  const at: CrossingPlace = {
    world: (past, lateralM) => ({ x: lateralM, z: past }), railY: () => 0, track2: () => 4.2,
    ground: () => -7, river: () => ({ out: -1, y: -1 }), anchor: { x: 0, y: 0, z: 0 }, dryM: -Infinity
  }
  const acc = newAcc(); buildCrossing(acc, c, [c], at)
  const roadHeights = acc.pos.filter((_, i) => i % 3 === 1 && acc.nrm[Math.floor(i / 3) * 3 + 1] > 0.9 && acc.pos[i] < -1)
  expect(roadHeights.length).toBeGreaterThan(20)
  expect(Math.max(...roadHeights) - Math.min(...roadHeights)).toBeLessThan(0.001)
  expect(Math.max(...roadHeights)).toBeLessThan(-6.8)
})
