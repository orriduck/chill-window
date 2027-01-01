import { expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { fitMap, tracksThrough } from '../../../tools/scene/fit.mjs'

type P = [number, number]

it('finds a place of the game on the real map from its streets', () => {
  // A track that bends to the east, in metres east and north of a rough place that lies 300 m too far back.
  const R = 1_500, track = Array.from({ length: 121 }, (_, i): P => { const u = (i * 25 - 1_500) / R; return [R * (1 - Math.cos(u)), R * Math.sin(u)] })
  const ground = (along: number, left: number): P => { const u = (along + 300) / R; return [R - (R + left) * Math.cos(u), (R + left) * Math.sin(u)] }
  const streets: P[][] = [[[-180, -60], [-170, 90]], [[-40, -120], [-35, 140]], [[60, 20], [64, 210]], [[190, -90], [150, 120]], [[-180, 45], [-60, 40], [90, 48], [200, 42]]]
  const mapStreets = streets.map((line) => line.slice(1).flatMap((b, i) => Array.from({ length: 21 }, (_, k): P => ground(line[i][0] + ((b[0] - line[i][0]) * k) / 20, line[i][1] + ((b[1] - line[i][1]) * k) / 20))))
  const tracks = tracksThrough([{ id: 1, nodes: [1, 2], points: track.slice(0, 70) }, { id: 2, nodes: [3, 2], points: track.slice(69).reverse() }], { bearing: 0 })
  const fit = fitMap(streets, mapStreets, tracks)
  expect(fit.ok).toBe(true)
  for (const q of [[0, 0], [100, 50], [-150, -80]] as P[]) {
    const [e, n] = fit.toEast(q), [x, y] = ground(...q), back = fit.toPlan([x, y])
    expect(Math.hypot(e - x, n - y)).toBeLessThan(1)
    expect(Math.hypot(back[0] - q[0], back[1] - q[1])).toBeLessThan(1)
  }
})
