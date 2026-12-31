import type { PartMesher, Point } from './stationParts'

// Portland Transportation Center, in metres west and north of the platform
// anchor. The turnaround is one paved apron around a teardrop lawn, not a
// parking lot. Keep cars and stall markings out of the bus swept area.
export function buildBusCourt(m: PartMesher, ground: number): number[] {
  const apron: Point[] = [
    [32, 43], [34, 49], [29, 66], [21, 73], [-13, 54],
    [-24, 15], [-19, 13], [-9, 18], [5, 28]
  ]
  const lawn: Point[] = [
    [6.8, 43.5], [8, 40], [11, 38.6], [14, 39], [25, 45],
    [26, 48], [24, 52.5], [21, 53.5], [10.5, 49.5], [8, 47.5]
  ]
  m.cap('asphalt_platform', apron, ground + 0.075)
  // Project the curb inwards so its outside face never narrows the lane.
  const turf: Point[] = lawn.map(([x, z]) => [16 + 0.964 * (x - 16), 46 + 0.964 * (z - 46)])
  const rim = ground + 0.24
  m.cap('paint', turf, rim - 0.045, '#748249')
  for (let i = 0; i < lawn.length; i++) {
    const j = (i + 1) % lawn.length
    m.wall('stone', lawn[i], lawn[j], ground, rim, '#a49e90')
    m.wall('stone', turf[j], turf[i], rim - 0.05, rim, '#827e70')
    m.cap('stone', [lawn[i], lawn[j], turf[j], turf[i]], rim, i % 2 ? '#cec5b3' : '#bfb6a4')
  }

  // Single pedestrian crossing between the sidewalk and the depot entrance.
  for (let i = -4; i <= 4; i++) {
    m.box('paint', 22.2 + i * 0.71, ground + 0.09, 94.2 + i * 0.07, [-0.1, 0.995], 3.1, 0.016, 0.37, '#e7e6dc')
  }

  // Expansion joints across the concrete boarding strip along the depot.
  const u: Point = [0.864, 0.504]
  for (let i = 0; i < 15; i++) {
    const d = 2 * i
    m.box('stone', -10 + u[0] * d, ground + 0.06, 53.1 + u[1] * d, u, 1.97, 0.14, 2.4,
      ['#c4bcae', '#c8c1b3', '#bdb7a9'][i % 3])
  }
  return apron.flat()
}
