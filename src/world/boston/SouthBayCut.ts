import { box, rgb, SURF_PLAIN, type Acc } from '../stations/StationKitGeometry'
import { closeWalls, cutStep, evenTop, fillBehind, smoothBank, wallUnderDecks } from '../stations/groundCut'
import type { RoadLevels } from '../stations/roadLevels'

type Point = [number, number, number]
type Wall = number[]
type Strip = (p: Point[], n: Point, colour: Point) => void

// Survey coordinates, in metres along and left of the South Station frame.
// Match the physical ends, not the array order of the OSM extract.
/** Walls stand 5.4 m from the axis of a track. */
const TRACK_LAND_M = 5.3
/** From the surface of a deck down to a wall below it: the slab and the coping of the wall. */
const DECK_M = 1.7
/** The height of a road at a place, or Infinity beside it. With `cross`, only where the road crosses this direction. */
function roadAt(r: number[], a: number, l: number, beside: number, cross?: number[]): number {
  let y = Infinity
  for (let i = 6; i + 2 < r.length; i += 3) {
    const u = r[i] - r[i - 3], w = r[i + 1] - r[i - 2], f = Math.max(0, Math.min(1, ((a - r[i - 3]) * u + (l - r[i - 2]) * w) / (u * u + w * w || 1)))
    if (cross && Math.abs(u * cross[1] - w * cross[0]) < Math.hypot(u, w) / 2) continue
    if (Math.hypot(a - r[i - 3] - u * f, l - r[i - 2] - w * f) < r[2] + beside) y = Math.min(y, r[i - 1] + (r[i + 2] - r[i - 1]) * f)
  }
  return y
}
const inWestCut = (a: number, l: number) => l > 250 && l < 1345 && a < -500 && a > -850
const near = (p: number[], a: number, l: number) => Math.hypot(a - p[0], l - p[1]) < 1

/** The survey fades its west rim down to the level of the rail, but the city goes on there at street level. Here `d` is the
 * journey from Boston South and `r` the metres to the right of the line, which runs straight past the rim. */
const RIM = { axis: [-771.2, 1277.6], dir: [-0.351, 0.936], d: 1878, from: 1300 }
const onRim = (a: number, l: number): [number, number] => { const u = a - RIM.axis[0], w = l - RIM.axis[1]; return [RIM.d + u * RIM.dir[0] + w * RIM.dir[1], u * RIM.dir[1] - w * RIM.dir[0]] }
const offRim = (d: number, r: number): [number, number] => [RIM.axis[0] + (d - RIM.d) * RIM.dir[0] + r * RIM.dir[1], RIM.axis[1] + (d - RIM.d) * RIM.dir[1] - r * RIM.dir[0]]
const rampOf = (rows: readonly (readonly number[])[], d: number, k = 1) => { const i = Math.max(1, Math.min(rows.length - 1, rows.findIndex((p) => p[0] >= d) + (d > rows[rows.length - 1][0] ? rows.length : 0))), [p, q] = [rows[i - 1], rows[i]]; return p[k] + (q[k] - p[k]) * Math.max(0, Math.min(1, (d - p[0]) / (q[0] - p[0]))) }
/** Street level by the tops of the surveyed walls. To the right the ground falls towards Stuart Street. */
const STREET = [[1880, 9.4], [1903, 9.3], [1935, 8.4], [1955, 7.7], [1982, 6], [2040, 5.6]]
const streetAt = (d: number, r: number) => { const y = rampOf(STREET, d); return y - Math.min(y - 5.6, Math.max(0, r - 15) * 0.055) }
/** The wall between the railway and the Pike tunnel, and the two walls of the trench of the Providence line: [journey, right]. */
const PIKE_WALL = [[1878, 3.9], [1890, 4], [1905, 4.3], [1920, 5.4], [1940, 8.3], [1957, 11], [1974, 12.8], [2036, 12.8]]
const TRENCH = [
  [[1900.3, -19.9], [1918.4, -21.3], [1936.5, -22.7], [1948.8, -23.9], [1971, -25.1], [2003, -27.7], [2036, -30.5]],
  [[1902.1, -36], [1941.7, -39], [1961, -40.4], [1978, -42], [2003, -44], [2036, -46.7]]
]
const TRENCH_FOOT_M = 0.6, PIKE_STRIP_M = 39
/** Left edge of the railway cut and, from its first metre on, of the platform hall. */
const LINE_LEFT = [[1903, -10], [1908, -10], [1910, -12.7], [2036, -13]]
/** Behind the mouths of the tunnel, a lid lies over the railway from Clarendon Street to the head house of the station. */
const LID = { from: 1881, to: 1917, left: -10.8, right: 5, step: 4 }
const rimWall = (rows: readonly (readonly number[])[], side: number, foot: number): Wall => [...rows.flatMap(([d, r]) => [...offRim(d, r), foot, streetAt(d, r) + 0.1, side * RIM.dir[1], -side * RIM.dir[0]]), 0]
const inTrench = (d: number, r: number) => r < rampOf(TRENCH[0], d) && r > rampOf(TRENCH[1], d)
const inRailway = (d: number, r: number) => r > rampOf(LINE_LEFT, d) && r < rampOf(PIKE_WALL, d)
/** Height of the land at the rim, from its height `y` in the survey. */
function rimLevel(a: number, l: number, y: number): number {
  const [d, r] = onRim(a, l)
  if (d < 1882.5 || r > 60 || r < -75) return y
  if (d < 1903 || (l < RIM.from && r > 0)) return l > 1270 && r > rampOf(PIKE_WALL, d) && r < PIKE_STRIP_M ? Math.max(y, streetAt(d, r)) : y
  if (inRailway(d, r)) return Math.min(y, -0.2)
  if (inTrench(d, r)) return Math.min(y, TRENCH_FOOT_M)
  return Math.max(y, streetAt(d, r) - 0.15 * Math.max(0, r - PIKE_STRIP_M))
}
/** Lifts the rim. This comes last: no bank may slide back onto the railway. */
function liftRim(mesh: RoadLevels['ground']): RoadLevels['ground'] {
  const lifted = { ...mesh, v: mesh.v.map((y, i, v) => i % 3 < 2 ? y : rimLevel(v[i - 2], v[i - 1], y)) }
  const ground = [rimWall(PIKE_WALL, 1, -0.1), rimWall(LINE_LEFT, -1, -0.1), rimWall(TRENCH[0], 1, TRENCH_FOOT_M), rimWall(TRENCH[1], -1, TRENCH_FOOT_M)].reduce((m, w) => cutStep(m, w), lifted)
  const v = [...ground.v], t = [...ground.t], wide = (LID.right - LID.left) / 4
  let k = ground.k
  for (let d = LID.from; d < LID.to; d += LID.step) for (let r = LID.left; r < LID.right - 0.1; r += wide) {
    const n = v.length / 3
    for (const [e, q] of [[d, r], [d + LID.step, r], [d + LID.step, r + wide], [d, r + wide]]) v.push(...offRim(e, q), streetAt(e, q) + 0.12)
    t.push(n, n + 1, n + 2, n, n + 2, n + 3)
    k += '33'
  }
  return { ...ground, v, t, k }
}
/** The two mouths of the Pike tunnel. `westLand.mjs` draws the tunnel from here to its west mouth. */
const pikeMouth = (m: number[]) => near(m, -757.46, 1275.31) || near(m, -745.66, 1285.15)

export function southBayCut(data: RoadLevels, tracks: readonly (readonly (readonly number[])[])[] = []) {
  data = { ...data, mouths: data.mouths.map((m) => pikeMouth(m) ? [...m, 1] : m) }
  // At the split both rail surveys detect the same step. Keep the longer
  // strand. West of Arlington the Pike edge itself carries the bank.
  const walls: Wall[] = []
  for (const w of data.walls) {
    if (walls.some(other => near(other, w[0], w[1]) && near(other.slice(-7), w[w.length - 7], w[w.length - 6]))) continue
    if (near(w, -599.89, 707.56)) continue
    // The inner wall of the Pike tunnel stands in place of this one.
    if (near(w, -774.72, 1307.29)) continue
    // The platform hall of Back Bay draws its own walls.
    const [d, r] = onRim(w[0], w[1])
    if (d > 1910 && d < 2036 && inRailway(d, r)) continue
    if (near(w, -761.59, 1267.3)) {
      // Where the two edges meet, end the rail-side curb under the
      // road shoulder. Keep the section beside the wider verge.
      const start = w.findIndex((v, i) => i % 6 === 1 && v < 1030)
      if (start > 0) walls.push([...w.slice(start - 1, -1), 0])
    } else if (near(w, -635.33, 908.71)) {
      // Clamp the LiDAR bridge-edge spike on Wall 111 at l = 884..899 (top 3.88 m -> ~0.92 m) (B12).
      const clamped = [...w.slice(0, -1), 0]
      for (let i = 0; i + 5 < clamped.length; i += 6) {
        if (clamped[i + 1] >= 884 && clamped[i + 1] <= 899 && clamped[i + 3] > 0.92) {
          clamped[i + 3] = 0.92
        }
      }
      walls.push(clamped)
    }
    else walls.push(w)
  }
  const strand = (a: number, l: number) => walls.find(w => near(w, a, l))
  // Follow the one-metre ground break round the three ramp noses.
  // The upper return on the east ramp is a separate tier above the cut.
  const ramp = strand(-420.25, 69.82)
  if (ramp) walls.splice(walls.indexOf(ramp), 1, [-429.5, 88, 0, 3.55, 1, 0, -429, 80, -1, 3.68, 1, 0.1,
    -426.7, 74, -3.6, 3.74, 0.86, 0.51, -424, 71, -4.4, 3.69, 0.48, 0.88, ...ramp])
  walls.push([-483.3, 105.2, -1.9, 0.3, 0.7, 0.71, -479.5, 103.8, -2.7, 0.61, 0.4, 0.92,
    -474.3, 101, -4.5, 0.56, 0.34, 0.94, -468, 100, -5, 0.42, 0.13, 0.99, 0])
  // On the other side of the railway, follow the class-2 break where
  // the street shields it from above. Keep the setback at the abutment.
  const bank = strand(-642.73, 806.08)
  if (bank) walls.splice(walls.indexOf(bank), 1, [
    -664, 903, 0.46, 4.6, -0.96, -0.28, -661, 893, 0.45, 6.9, -0.97, -0.24,
    -656.5, 872, 0.44, 7.32, -0.98, -0.2, -652, 850, 0.44, 7.55, -0.98, -0.2,
    -647.4, 829, 0.44, 8.2, -0.98, -0.2, ...bank])
  const abutment = strand(-726.39, 1061.49)
  if (abutment) walls.splice(walls.indexOf(abutment), 1, [
    -731, 1046, 2.6, 5.25, -0.96, 0.28, -728, 1054, 2.1, 5.87, -0.97, 0.26,
    ...abutment.slice(0, -1), -722.9, 1069, 0.5, 7.56, -0.98, -0.18,
    -726, 1076, 0.5, 7.18, -0.91, -0.42, -730, 1085, 0.6, 5.8, -0.91, -0.42, 0])
  walls.push(...closeWalls(walls.filter((w) => inWestCut(w[0], w[1]))))
  const decks = data.roads.filter((r) => r[1] & 2), roof = (a: number, l: number, u: number, w: number) => Math.min(...decks.map((r) => roadAt(r, a, l, 0.3, [u, w]) - DECK_M))
  walls.forEach((w, i) => { if (inWestCut(w[0], w[1])) walls[i] = wallUnderDecks(evenTop(w), roof) })
  // A coarse ground triangle can reach through a vertical face. Set
  // back the break in slope under the verge, keeping the original high
  // side beyond it. Only touch vertices immediately beside this cut.
  const { v } = data.ground
  const result = [...v]
  const cells = new Map<number, number[]>()
  for (let i = 0; i < v.length; i += 3) {
    const key = Math.floor(v[i] / 8) * 1000 + Math.floor(v[i + 1] / 8)
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key)!.push(i)
  }
  for (const w of walls) for (let j = 6; j + 5 < w.length; j += 6) {
    const a = w[j - 6], l = w[j - 5], u = w[j] - a, z = w[j + 1] - l
    const lenSq = u * u + z * z
    if (lenSq < 1e-4) continue
    const throat = l < 10 && l > 3 && a > -370 && a < -285
    const ramp = l > 45 && l < 210 && a < -375 && a > -510
    const pike = inWestCut(a, l)
    if (!throat && !ramp && !pike) continue
    const len = Math.sqrt(lenSq)
    // Allow a small overlap past segment endpoints so curved wall corners never leave unclamped spikes.
    const tEps = Math.min(0.25, 1.2 / len)
    const minSide = pike ? -3.15 : -2.15
    const maxSide = pike ? 2.45 : 1.6
    for (let x = Math.floor((Math.min(a, a + u) - 4) / 8); x <= Math.floor((Math.max(a, a + u) + 4) / 8); x++) {
      for (let y = Math.floor((Math.min(l, l + z) - 4) / 8); y <= Math.floor((Math.max(l, l + z) + 4) / 8); y++) {
        for (const i of cells.get(x * 1000 + y) ?? []) {
          const da = v[i] - a, dl = v[i + 1] - l
          const tRaw = (u * da + z * dl) / lenSq
          if (!(tRaw >= -tEps && tRaw <= 1 + tEps)) continue
          const t = Math.max(0, Math.min(1, tRaw))
          const side = (da - t * u) * w[j + 4] + (dl - t * z) * w[j + 5]
          if (side < minSide || side > maxSide) continue
          // The land behind the wall keeps its height: cutStep parts it at the wall.
          if (pike && side > 0.15) continue
          const foot = w[j - 4] + t * (w[j + 2] - w[j - 4])
          result[i + 2] = Math.min(result[i + 2], foot - 0.12)
        }
      }
    }
  }
  // Under Bridge 381 (between Wall 113 and Wall 114, l = 1070..1090), a pocket of
  // coarse LiDAR ground vertices rises to 7.57 m right toward the bridge soffit (B12).
  // Clamp the visible gravel ski-jump pocket raycasted by Astra at
  // (a = -633..-627, l = 885..901) next to Wall 111 down to cut-floor level (0.86 m).
  for (let i = 0; i < v.length; i += 3) {
    const a = v[i], l = v[i + 1]
    if (l >= 1070 && l <= 1090 && a >= -716 && a <= -705 && result[i + 2] > 0.2) {
      result[i + 2] = Math.min(result[i + 2], -0.37)
    } else if (l >= 885 && l <= 901 && a >= -633 && a <= -627 && result[i + 2] > 0.92) {
      result[i + 2] = Math.min(result[i + 2], 0.86)
    }
  }
  // Chinatown-direction ramp (N11 / Round 7 red boxes):
  // 1) Coarse LiDAR ground triangles sit above the FULL curved road#134 -> road#131 -> road#132
  //    corridor (a = -422..-222, l = 48..90) and adjacent grass-island path#287, swallowing white
  //    lane lines. Lower piercing vertices cleanly beneath the road deck across the full bend.
  // 2) Beside tunnel portal mouth[10] (-222.02, 56.15, y = -6.89), a gravel/slope mound swallows
  //    the overpass pier footing. Flatten that portal apron mound cleanly down to -7.04 m.
  // 3) road#340 (cls=0, half=3.3) runs coplanar into road#134 (cls=0, half=7.6) from a=-419..-343
  //    with dy ≈ 0.005 m, creating X-shaped z-fighting triangles. Filter out the overlapping stub.
  const roads = data.roads.filter((r) => {
    if (r[0] !== 0 || r[2] !== 3.3) return true
    const a0 = r[3], l0 = r[4], a1 = r[r.length - 3], l1 = r[r.length - 2]
    const isOverlap340 = Math.abs(a0 + 419.68) < 1 && Math.abs(l0 - 74.01) < 1 && Math.abs(a1 + 342.97) < 1 && Math.abs(l1 - 70.13) < 1
    return !isOverlap340
  }).map((r) => [...r])
  // Match the ramp ends to their receiving decks.
  const isEnd = (r: number[], idx: 's' | 'e', a: number, l: number) =>
    idx === 's' ? Math.hypot(r[3] - a, r[4] - l) < 1 : Math.hypot(r[r.length - 3] - a, r[r.length - 2] - l) < 1
  const rampToEndY = (r: number[], fromEnd: 's' | 'e', targetY: number) => {
    const n = (r.length - 3) / 3
    if (n < 2) return
    const run = [0]
    for (let i = 1; i < n; i++) {
      run.push(run[i - 1] + Math.hypot(r[3 + i * 3] - r[3 + (i - 1) * 3], r[4 + i * 3] - r[4 + (i - 1) * 3]))
    }
    const total = run[n - 1] || 1
    if (fromEnd === 'e') {
      const y0 = r[5]
      for (let i = 1; i < n; i++) r[5 + i * 3] = y0 + (targetY - y0) * (run[i] / total)
    } else {
      const y1 = r[5 + (n - 1) * 3]
      for (let i = 0; i < n - 1; i++) r[5 + i * 3] = targetY + (y1 - targetY) * (run[i] / total)
    }
  }
  const extendApproachToCrest = (r: number[], fromEnd: 's' | 'e', targetA: number, targetL: number, targetY: number, crestIdx: number) => {
    const n = (r.length - 3) / 3
    if (n < 2) return
    if (fromEnd === 's') {
      r.splice(3, 0, targetA, targetL, targetY)
      const cIdx = Math.min((r.length - 3) / 3 - 1, crestIdx + 1)
      const run: number[] = [0]
      for (let i = 1; i <= cIdx; i++) {
        run.push(run[i - 1] + Math.hypot(r[3 + i * 3] - r[3 + (i - 1) * 3], r[4 + i * 3] - r[4 + (i - 1) * 3]))
      }
      const span = run[cIdx] || 1
      const yCrest = r[5 + cIdx * 3]
      for (let i = 0; i <= cIdx; i++) {
        r[5 + i * 3] = targetY + (yCrest - targetY) * (run[i] / span)
      }
    }
  }
  for (const r of roads) {
    // The bus approaches land on the elevated floor across its diagonal edge.
    // #192 continues up the separate parking slot in boston_south.py.
    if (r[0] === 9 && r[2] === 2.6) {
      const lift = 9 * 0.003 + 0.012
      if (isEnd(r, 'e', -132.64, 14.14)) {
        r.push(-119, 13.92, 0)
        rampToEndY(r, 'e', 10.36 - lift)
      } else if (isEnd(r, 's', -131.86, 20.39)) {
        r.splice(3, 0, -124, 20.31, 0)
        rampToEndY(r, 's', 10.36 - lift)
      } else if (isEnd(r, 's', -133.18, 28.53)) {
        r.splice(3, 0, -126.53, 28.57, 0)
        // Share #150's grade through the fork, then climb to the parking ramp.
        const landing = 18.24 - (126.53 - 42.87) * 0.076 - lift
        const fork = -173.09, forkY = 9.78 + (fork + 194.8) * 0.0076
        for (let i = 3; i < r.length; i += 3) {
          const grade = r[i] < fork ? 0.0076 : (landing - forkY) / (r[3] - fork)
          r[i + 2] = forkY + (r[i] - fork) * grade
        }
      }
    }
    if (r[0] === 0 && r[2] === 5.2 && isEnd(r, 's', -1556.73, 139.22)) {
      extendApproachToCrest(r, 's', -1591.73, 139.72, -0.07671 - 0.012, 11)
    }
  }
  for (const r of roads) {
    const isChinatownMain = r[0] === 0 && r[2] >= 7
    const isChinatownRamp = (r[0] === 0 || r[0] === 2) && r[2] >= 3
    const isIslandPath = r[0] === 9 && r[2] >= 2.5
    if (!isChinatownMain && !isChinatownRamp && !isIslandPath) continue
    for (let j = 3; j + 5 < r.length; j += 3) {
      const a0 = r[j], l0 = r[j + 1], y0 = r[j + 2]
      const a1 = r[j + 3], l1 = r[j + 4], y1 = r[j + 5]
      if (isChinatownMain) {
        if (Math.max(a0, a1) < -422 || Math.min(a0, a1) > -221 || Math.max(l0, l1) < 48 || Math.min(l0, l1) > 90) continue
      } else if (isChinatownRamp) {
        if (Math.max(a0, a1) < -390 || Math.min(a0, a1) > -215 || Math.max(l0, l1) < 15 || Math.min(l0, l1) > 110) continue
      } else {
        if (Math.max(a0, a1) < -395 || Math.min(a0, a1) > -275 || Math.max(l0, l1) < 76 || Math.min(l0, l1) > 118) continue
      }
      const u = a1 - a0, z = l1 - l0, lenSq = u * u + z * z
      if (lenSq < 1e-4) continue
      const halfPad = r[2] + (isChinatownMain ? 2.6 : isChinatownRamp ? 1.4 : 0.8)
      const maxAbove = isChinatownMain ? 5.0 : isChinatownRamp ? 1.8 : 1.5
      for (let x = Math.floor((Math.min(a0, a1) - halfPad) / 8); x <= Math.floor((Math.max(a0, a1) + halfPad) / 8); x++) {
        for (let y = Math.floor((Math.min(l0, l1) - halfPad) / 8); y <= Math.floor((Math.max(l0, l1) + halfPad) / 8); y++) {
          for (const i of cells.get(x * 1000 + y) ?? []) {
            const da = v[i] - a0, dl = v[i + 1] - l0
            const t = Math.max(0, Math.min(1, (u * da + z * dl) / lenSq))
            const dist = Math.hypot(da - t * u, dl - t * z)
            if (dist > halfPad) continue
            const roadY = y0 + t * (y1 - y0)
            if (result[i + 2] > roadY - 0.16 && result[i + 2] < roadY + maxAbove) {
              result[i + 2] = Math.min(result[i + 2], roadY - 0.22)
            }
          }
        }
      }
    }
  }
  // Flatten the concrete/gravel mound right beside tunnel portal mouth[10] (-222.02, 56.15, y=-6.89)
  // so the portal face reads sharply and the adjacent overpass piers stand cleanly on flat ground,
  // tapering smoothly between l=75..82 to avoid a jagged crater wall under the brick building.
  for (let i = 0; i < v.length; i += 3) {
    const a = v[i], l = v[i + 1]
    if (a >= -262 && a <= -220 && l >= 48 && l <= 82 && result[i + 2] < 0.2) {
      const target = l <= 75 ? -7.04 : -7.04 + ((l - 75) / 7) * 5.8
      if (result[i + 2] > target) result[i + 2] = target
    }
  }
  // A coarse ground triangle can also slice through the vertical NEC_Cover
  // concrete wall where the median strip edge runs beside the Back Bay cut
  // (SE-BOS-001). Push the break in slope just behind the wall (matching the
  // cut floor), leaving the upper median strip and the Pike wall untouched.
  const leftWallM = 3.25
  for (const trk of tracks) for (let j = 1; j < trk.length; j++) {
    const [a0, l0, y0] = trk[j - 1], [a1, l1, y1] = trk[j]
    const u = a1 - a0, z = l1 - l0, lenSq = u * u + z * z
    if (lenSq < 1e-4) continue
    if (Math.max(l0, l1) < 1040 || Math.min(l0, l1) > 1210 || Math.max(a0, a1) < -775 || Math.min(a0, a1) > -695) continue
    const len = Math.sqrt(lenSq)
    // Keep the wall normal on the NEC_Cover left side regardless of track travel direction.
    const sgn = z < 0 ? 1 : -1
    const nlA = sgn * (-z / len), nlL = sgn * (u / len)
    for (let x = Math.floor((Math.min(a0, a1) - 6) / 8); x <= Math.floor((Math.max(a0, a1) + 6) / 8); x++) {
      for (let y = Math.floor((Math.min(l0, l1) - 6) / 8); y <= Math.floor((Math.max(l0, l1) + 6) / 8); y++) {
        for (const i of cells.get(x * 1000 + y) ?? []) {
          const da = v[i] - a0, dl = v[i + 1] - l0
          const t = (u * da + z * dl) / lenSq
          if (!(t >= 0 && t <= 1)) continue
          const side = (da - t * u) * nlA + (dl - t * z) * nlL
          if (side < leftWallM - 1.3 || side > leftWallM + 1.35) continue
          const railY = y0 + t * (y1 - y0)
          if (result[i + 2] <= railY - 0.25 || result[i + 2] >= railY + 4.5) continue
          result[i + 2] = Math.min(result[i + 2], railY - 0.36)
        }
      }
    }
  }
  const cutWalls = walls.filter((w) => inWestCut(w[0], w[1]))
  // A bank must not bury a street or a rail that runs beside the wall.
  const lines = [...roads.filter((r) => !(r[1] & 2)), ...tracks.map((p) => [0, 0, TRACK_LAND_M - 0.5, ...p.flat()])]
  const free = (a: number, l: number, y: number) => !lines.some((r) => roadAt(r, a, l, 0.5) < y + 0.05)
  const open = (a: number, l: number, y: number) => free(a, l, y) && !decks.some((r) => roadAt(r, a, l, 0.3) < Infinity)
  const filled = cutWalls.reduce((mesh, w) => fillBehind(mesh, w, walls, open), { ...data.ground, v: result })
  const ground = cutWalls.reduce((mesh, w) => cutStep(mesh, w), smoothBank(filled, cutWalls.filter((w) => w.some((y, i) => i % 6 === 3 && y - w[i - 1] > 2)), walls, open))
  return { ...data, roads, walls: [...walls, rimWall(TRENCH[0].slice(2), 1, TRENCH_FOOT_M), rimWall(TRENCH[1], -1, TRENCH_FOOT_M)], ground: liftRim(ground) }
}

// The mainline and its ramp meet at the South Bay merge. Model the
// rail-facing barrier as a steel beam on a concrete retaining curb.
export const pikeEdge = (first: Point) => near(first, -757.46, 1275.31) || near(first, -564.14, 338.38)

const STEEL = rgb(0x85847d), EDGE = rgb(0xb7b3a6), SHADE = rgb(0x514f49)
const FORMS = [0x998a74, 0x948672, 0x9e907a, 0x928573, 0xa09280].map(rgb)

export function buildPikeEdge(acc: Acc, quad: Strip, world: (a: number, l: number) => [number, number],
  at: (t: number, inset: number, up: number) => Point, n: Point, length: number) {
  const back: Point = [-n[0], 0, -n[2]]
  const up: Point = [0, 1, 0]
  const rows = Math.max(1, Math.round(length / 3.6))
  for (let i = 0; i < rows; i++) {
    const a = i / rows, b = (i + 1) / rows
    const strip = (x: number, y: number, x1: number, y1: number, normal: Point, colour: Point) =>
      quad([at(a, x, y), at(b, x, y), at(b, x1, y1), at(a, x1, y1)], normal, colour)
    const [along, left, road] = at((a + b) / 2, 0.24, 0)
    const [x, z] = world(along, left)
    // Formwork, darker kick and a projecting coping. All faces share
    // edges, including on the curved approaches after GLB quantisation.
    const tone = FORMS[Math.abs(Math.round(left)) % FORMS.length]
    strip(0, -2.95, 0, -0.32, n, tone)
    strip(0, -0.32, 0, -0.22, n, SHADE)
    strip(0, -0.22, -0.09, -0.16, n, STEEL)
    strip(-0.09, -0.16, -0.09, 0.12, n, EDGE)
    strip(-0.09, 0.12, 0.46, 0.12, up, EDGE)
    strip(0.46, 0.12, 0.46, -0.04, back, STEEL)
    box(acc, x, z, n[0], n[2], 0.09, 0.085, road + 0.08, road + 0.88, SHADE, SURF_PLAIN)
    strip(0.32, 0.56, 0.32, 0.86, n, STEEL)
    strip(0.32, 0.86, 0.45, 0.86, up, EDGE)
    strip(0.45, 0.86, 0.45, 0.56, back, STEEL)
    strip(0.45, 0.56, 0.32, 0.56, [0, -1, 0], SHADE)
  }
}

/** Precast facing with a continuous toe and coping. Divide the face
 * itself into bands so no overlay can flicker on the quantised mesh. */
export function southBayFacing(quad: Strip, corners: Point[], n: Point) {
  const [a, b, c, d] = corners
  const colour = FORMS[Math.abs(Math.round((a[0] + a[1]) / 5)) % FORMS.length]
  const top = (p: Point, depth: number): Point => [p[0], p[1], p[2] - depth]
  const toe = (p: Point, q: Point): Point => [p[0], p[1], Math.min(p[2] + 1.08, q[2] - 0.44)]
  const l = toe(a, d), r = toe(b, c)
  quad([a, b, r, l], n, rgb(0x736c60))
  quad([l, r, top(c, 0.31), top(d, 0.31)], n, colour)
  quad([top(d, 0.31), top(c, 0.31), top(c, 0.23), top(d, 0.23)], n, SHADE)
  quad([top(d, 0.23), top(c, 0.23), c, d], n, EDGE)
}
