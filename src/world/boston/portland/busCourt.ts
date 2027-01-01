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

// OSM 1598513016 meets the platform 42 m before its west end. The open
// landing occupies one railing bay. NNEPRA PTC platform plan, figures 1–2.
export const PORTLAND_ENTRANCE = -42

export function buildTrainWalk(m: PartMesher, bays: { p: number[]; h: number }[], landing: [Point, Point], ground: number, top: number): number[][] {
  const outlines: number[][] = []
  // Share the posts at each mitred joint. The floor rises from the depot
  // threshold to platform height while the roof stays level.
  const level = (i: number) => ground + 0.16 + (top - ground - 0.16) * i / bays.length
  const at = ([x, z]: Point, y: number) => [x, y, z] as const
  for (const [i, { p, h }] of bays.entries()) {
    const [a, b, c, d] = [0, 2, 4, 6].map(k => [p[k], p[k + 1]] as Point)
    const y = level(i), next = level(i + 1)
    m.quad('stone', at(d, y), at(c, next), at(b, next), at(a, y), '#c2bdb2')
    m.cap('paint', [a, b, c, d], h + 0.22, '#d8dcd9')
    m.cap('paint', [a, b, c, d], h, '#c5c5bf', true)
    for (const [u, v, low, high] of [[a, b, y, next], [c, d, next, y]] as const) {
      m.quad('stone', at(v, ground - 0.4), at(u, ground - 0.4), at(u, low + 0.85), at(v, high + 0.85), '#9e9a92')
      m.quad('paint', at(v, high + 0.85), at(u, low + 0.85), at(u, h), at(v, h), '#48616a')
      m.wall('paint', u, v, h, h + 0.22, '#b9bfc0')
      m.bar('paint', at(u, low + 0.85), at(v, high + 0.85), 0.09, '#dce0e1')
      const mid: Point = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]
      m.bar('paint', at(mid, (low + high) / 2 + 0.85), at(mid, h), 0.08, '#dce0e1')
    }
    for (const q of [b, c]) m.bar('paint', at(q, next), at(q, h), 0.14, '#dce0e1')
    outlines.push(p)
    if (i === bays.length - 1) {
      const [near, far] = landing
      const slab = [b, near, far, c]
      m.wall('paint', b, c, h, h + 0.22, '#b9bfc0')
      m.cap('stone', slab, top, '#c6bca2')
      for (const [u, v] of [[b, near], [far, c]]) {
        m.wall('stone', u, v, ground - 0.4, top, '#aaa69c')
        for (const height of [0.55, 1.05]) m.bar('paint', at(u, top + height), at(v, top + height), 0.05, '#383b3f')
      }
      outlines.push(slab.flat())
    }
  }
  return outlines
}
