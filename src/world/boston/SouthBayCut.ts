import { box, rgb, SURF_PLAIN, type Acc } from '../stations/StationKitGeometry'
import type { RoadLevels } from '../stations/roadLevels'

type Point = [number, number, number]
type Wall = number[]
type Strip = (p: Point[], n: Point, colour: Point) => void

// Survey coordinates, in metres along and left of the South Station frame.
// Match the physical ends, not the array order of the OSM extract.
const near = (p: number[], a: number, l: number) => Math.hypot(a - p[0], l - p[1]) < 1

export function southBayCut(data: RoadLevels, tracks: readonly (readonly (readonly number[])[])[] = []) {
  // At the split both rail surveys detect the same step. Keep the longer
  // strand. West of Arlington the Pike edge itself carries the bank.
  const walls: Wall[] = []
  for (const w of data.walls) {
    if (walls.some(other => near(other, w[0], w[1]) && near(other.slice(-7), w[w.length - 7], w[w.length - 6]))) continue
    // Drop phantom high wall 34 floating over the sunken Pike near (a=-629, l=892) (B11):
    // its front face points away from the tracks so only its 0.9 m cap hangs across the sky.
    if (near(w, -599.89, 707.56) || near(w, -366.35, 7.04) || near(w, -629.99, 897.04)) continue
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
  const join = (first: Wall | undefined, last: Wall | undefined, bend: number[][]) => {
    if (!first || !last) return
    const p = first.slice(-7, -1), q = last.slice(0, 6)
    const path = [p, ...bend, q], run = [0]
    for (let i = 1; i < path.length; i++) run.push(run[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
    const rows = bend.flatMap(([a, l], i) => {
      const t = run[i + 1] / run[run.length - 1]
      const u = path[i + 2][0] - path[i][0], v = path[i + 2][1] - path[i][1], len = Math.hypot(u, v)
      const sign = v * p[4] - u * p[5] < 0 ? -1 : 1
      return [a, l, p[2] + t * (q[2] - p[2]), p[3] + t * (q[3] - p[3]), sign * v / len, -sign * u / len]
    })
    walls.splice(walls.indexOf(first), 1)
    walls.splice(walls.indexOf(last), 1)
    walls.push([...first.slice(0, -1), ...rows, ...last])
  }
  // The class-2 returns break under the elevated spans. Follow the open
  // ramp outside the travelled lanes. Interpolate only between measured ends.
  join(strand(-391.61, 51.36), strand(-452.61, 96.87), [[-429.3, 72.1], [-438.9, 80.5], [-446.8, 89]])
  join(strand(-434.69, 65.5), strand(-467.46, 104.73), [[-449, 78.6], [-457.4, 88.7], [-463, 97]])
  // Follow the one-metre ground break round the three ramp noses.
  // The upper return on the east ramp is a separate tier above the cut.
  const ramp = strand(-420.25, 69.82)
  if (ramp) walls.splice(walls.indexOf(ramp), 1, [-429.5, 88, 0, 3.55, 1, 0, -429, 80, -1, 3.68, 1, 0.1,
    -426.7, 74, -3.6, 3.74, 0.86, 0.51, -424, 71, -4.4, 3.69, 0.48, 0.88, ...ramp])
  const fork = strand(-449.16, 67.63)
  if (fork) walls.splice(walls.indexOf(fork), 1, [-460.5, 79, -3.6, -1.12, 0.72, 0.69,
    -455, 72.6, -3.8, -0.1, 0.66, 0.75, ...fork])
  walls.push([-483.3, 105.2, -1.9, 0.3, 0.7, 0.71, -479.5, 103.8, -2.7, 0.61, 0.4, 0.92,
    -474.3, 101, -4.5, 0.56, 0.34, 0.94, -468, 100, -5, 0.42, 0.13, 0.99, 0])
  // The street decks interrupt the survey at the lip, but their bearing
  // faces continue below the street. Join only across the mapped spans.
  join(strand(-677.78, 1126.82), strand(-705.62, 1201.85), [])
  join(strand(-631.32, 1028.23), strand(-677.78, 1126.82), [[-673.25, 1119.52]])
  const overlap = strand(-673.25, 1119.52)
  if (overlap && !strand(-677.78, 1126.82)) walls.splice(walls.indexOf(overlap), 1)
  join(strand(-775.63, 1262.02), strand(-704.34, 1070.09), [])
  join(strand(-556.19, 660.79), strand(-589.02, 855.04), [])
  join(strand(-556.19, 660.79), strand(-610.8, 943.27), [])
  join(strand(-551.4, 551.56), strand(-556.19, 660.79), [])
  join(strand(-550.16, 472.43), strand(-551.4, 551.56), [])
  join(strand(-537.68, 387.21), strand(-550.16, 472.43), [[-546.7, 431], [-549.2, 448]])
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
  // The gore between the entrance ramp and the Pike narrows to a point.
  // Turn the wall back along the slip lane instead of spanning its mouth.
  const gore = strand(-538.13, 329.69)
  if (gore) {
    walls.splice(walls.indexOf(gore), 1, [...gore.slice(0, -1), -541.7, 358, -0.05, 2.36, 1, 0, -542.3, 366, -0.1, 1.6, 1, 0,
      -542.7, 371, -0.15, 0.05, 1, 0, 0])
  }
  const slip = strand(-537.68, 387.21)
  if (slip) walls.splice(walls.indexOf(slip), 1, [-511.9, 343, 0.5, 0.85, 0.73, 0.68, -521, 354, 0.23, 2.35, 0.81, 0.59,
    -528.8, 366, -0.04, 3.3, 0.9, 0.44, -534, 377, -0.18, 3.82, 0.94, 0.34, ...slip])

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
    const pike = l > 250 && l < 1295 && a < -500 && a > -785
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
  // Also lower the local gravel perimeter around the narrow 2-story building kit.a[349]
  // (a = -561..-554, l = 175..183, floor ≈ -1.33 m) so its glass storefront door is clear (B07).
  for (let i = 0; i < v.length; i += 3) {
    const a = v[i], l = v[i + 1]
    if (l >= 1070 && l <= 1090 && a >= -716 && a <= -705 && result[i + 2] > 0.2) {
      result[i + 2] = Math.min(result[i + 2], -0.37)
    } else if (l >= 885 && l <= 901 && a >= -633 && a <= -627 && result[i + 2] > 0.92) {
      result[i + 2] = Math.min(result[i + 2], 0.86)
    } else if (a >= -561 && a <= -554 && l >= 175 && l <= 183 && result[i + 2] > -1.48) {
      result[i + 2] = Math.min(result[i + 2], -1.48)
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
    if (r[0] !== 0 || r[2] !== 3.3 || r.length !== 21) return true
    const a0 = r[3], l0 = r[4], a1 = r[r.length - 3], l1 = r[r.length - 2]
    const isOverlap340 = Math.abs(a0 + 419.68) < 1 && Math.abs(l0 - 74.01) < 1 && Math.abs(a1 + 342.97) < 1 && Math.abs(l1 - 70.13) < 1
    return !isOverlap340
  }).map((r) => [...r])
  // Round 10: ground dangling elevated ramps (#91E, #150S, #192S) & sync mismatched shared nodes.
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
  const extendRampToGround = (r: number[], fromEnd: 's' | 'e', targetA: number, targetY: number, targetL?: number) => {
    const n = (r.length - 3) / 3
    if (n < 2) return
    const i0 = fromEnd === 'e' ? n - 2 : 1
    const i1 = fromEnd === 'e' ? n - 1 : 0
    const a0 = r[3 + i0 * 3], l0 = r[4 + i0 * 3]
    const a1 = r[3 + i1 * 3], l1 = r[4 + i1 * 3]
    const da = a1 - a0 || 1, dl = l1 - l0
    const extL = targetL ?? (l1 + (dl / da) * (targetA - a1))
    if (fromEnd === 'e') {
      r.push(targetA, extL, targetY)
    } else {
      r.splice(3, 0, targetA, extL, targetY)
    }
    // Smooth the entire ramp from its high end down to ground so every span stays <= 8% grade.
    const m = (r.length - 3) / 3
    const run: number[] = [0]
    for (let i = 1; i < m; i++) {
      run.push(run[i - 1] + Math.hypot(r[3 + i * 3] - r[3 + (i - 1) * 3], r[4 + i * 3] - r[4 + (i - 1) * 3]))
    }
    const span = run[m - 1] || 1
    const yStart = fromEnd === 'e' ? r[5] : targetY
    const yEnd = fromEnd === 'e' ? targetY : r[5 + (m - 1) * 3]
    for (let i = 0; i < m; i++) {
      r[5 + i * 3] = yStart + (yEnd - yStart) * (run[i] / span)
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
    // Red-box #91E, #150S, #192S: South Station Bus Terminal ramps clipped at a≈-132 while hovering
    // over the open flat gravel apron (ground ≈ -0.38 m). Extend along their tangents to a=-66.0 (~129 m
    // total run) so every span grades linearly at ~7.85–7.89% (<= 8.0%) down to y=-0.38.
    if (r[0] === 9 && r[2] === 2.6) {
      if (isEnd(r, 'e', -132.64, 14.14)) extendRampToGround(r, 'e', -66.0, -0.38)
      else if (isEnd(r, 's', -131.86, 20.39)) extendRampToGround(r, 's', -66.0, -0.38)
      else if (isEnd(r, 's', -133.18, 28.53)) extendRampToGround(r, 's', -66.0, -0.38)
    }
    // #117S (-805.36, 69.44, 0.55): extend ~60 m along tangent to meet #263/#280 at (-815.1, 129.0, -0.08)
    // and grade linearly to crest [10] (y=8.42) over ~120.3 m -> ~7.06% (<= 8.0%), 0.00 m step.
    if (r[0] === 2 && r[2] === 8 && isEnd(r, 's', -805.36, 69.44)) {
      extendApproachToCrest(r, 's', -815.1, 129.0, -0.08, 10)
    }
    // #124S (-1556.73, 139.22, 2.63): extend 35 m straight along tangent to meet kit road #35/#955 at
    // (-1591.73, 139.72, -0.27) and grade linearly to crest [11] (y=10.26) over ~160.0 m -> ~6.58% (<= 8.0%).
    if (r[0] === 0 && r[2] === 5.2 && isEnd(r, 's', -1556.73, 139.22)) {
      extendApproachToCrest(r, 's', -1591.73, 139.72, -0.27, 11)
    }
    // #131E (-251.89, 58.95, -4.22) -> #132S (-251.89, 58.95, -6.81): 2.60 m blocking slab before mouth[10].
    if (r[0] === 0 && r[2] === 7.6 && isEnd(r, 'e', -251.89, 58.95) && isEnd(r, 's', -312.42, 65.47)) {
      rampToEndY(r, 'e', -6.81)
    }
    // #142E & #241E (-381.37, 184.89, 4.61 / 4.55) -> #143S (-381.37, 184.89, 2.35, just above ground 2.24 m).
    // Resulting slopes: #142 = -7.14%, #241 = -7.94% (both <= 8.0%).
    if (r[0] === 0 && r[2] === 3.3 && isEnd(r, 'e', -381.37, 184.89)) {
      rampToEndY(r, 'e', 2.35)
    }
    // Smooth the first 30 m of #143 (indices 0..4, from y=2.35 down to y=0.03) -> -7.73% (<= 8.0%).
    if (r[0] === 0 && r[2] === 3.3 && isEnd(r, 's', -381.37, 184.89) && r.length > 18) {
      const n = (r.length - 3) / 3
      const endIdx = Math.min(4, n - 1)
      const run: number[] = [0]
      for (let i = 1; i <= endIdx; i++) {
        run.push(run[i - 1] + Math.hypot(r[3 + i * 3] - r[3 + (i - 1) * 3], r[4 + i * 3] - r[4 + (i - 1) * 3]))
      }
      const span = run[endIdx] || 1
      const yEnd = r[5 + endIdx * 3]
      for (let i = 0; i <= endIdx; i++) {
        r[5 + i * 3] = 2.35 + (yEnd - 2.35) * (run[i] / span)
      }
    }
    // #23E & #144E (-586.07, 119.08, 5.39) cross over the Providence/Portland mainlines near s=758..766 m;
    // ramping them down to #140S (-0.06 m) puts the deck inside the train clearance envelope (4.3..5.6 m).
    // Leave their elevation above the rail corridor intact.
    // #243S (-818.66, 193.59, 3.20) -> #242E (-818.66, 193.59, 1.28).
    if (r[0] === 2 && r[2] === 6.2 && isEnd(r, 's', -818.66, 193.59) && isEnd(r, 'e', -816.89, 161.65)) {
      rampToEndY(r, 's', 1.28)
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
  return { ...data, roads, walls, ground: { ...data.ground, v: result } }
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
