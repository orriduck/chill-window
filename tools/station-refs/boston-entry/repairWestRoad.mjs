/** Repair baked Boston west-corridor (r2-pike-*) station plans to match west.py:
 * 1. Share miter bisectors across adjacent same-width motorway slabs and their parallel walls/stripes.
 * 2. Remove fence rails/posts overlapping surface I-90 motorway carriageways (B16).
 * 3. Add a closing end post to every fence run whose final rail lacks one.
 * 4. Seat fence post footings sitting on surface asphalt slabs flush at slab top instead of sinking 15 cm.
 * 5. Add smooth graded retained approach ramps (<= 8% slope) at both ends of all 7 overpass/skew bridges (B15, B17, B19, B20, B22, B24, B25).
 *
 * Usage: node tools/station-refs/boston-entry/repairWestRoad.mjs
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const plansDir = 'src/world/boston/portland/stationPlans'
const files = readdirSync(plansDir).filter(f => f.startsWith('r2-pike-') && f.endsWith('.json')).sort()

const stripSpec = (w) => [
  { offset: 0, delta: 0, w },
  { offset: 1, delta: -(w / 2 - 170), w: 400 },
  { offset: 2, delta: -(w / 2 - 650), w: 140 },
  { offset: 3, delta: +(w / 2 - 170), w: 400 },
  { offset: 4, delta: +(w / 2 - 650), w: 140 },
]

function pointInQuad(px, pz, b) {
  const [, x, z, u, v, , , width, , ex, ez, eu, ev] = b
  const scale = width / (2 * Math.hypot(u - x, v - z))
  const nx = (z - v) * scale, nz = (u - x) * scale
  const ax = (ex ?? x + nx) - x, az = (ez ?? z + nz) - z
  const bx = (eu ?? u + nx) - u, bz = (ev ?? v + nz) - v
  const poly = [[x - ax, z - az], [x + ax, z + az], [u + bx, v + bz], [u - bx, v - bz]]
  let inside = false
  for (let i = 0, j = 3; i < 4; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j]
    if (((zi > pz) !== (zj > pz)) && (px < (xj - xi) * (pz - zi) / (zj - zi) + xi)) inside = !inside
  }
  return inside
}

function applyMiter(beams, slabIdx, end, cx, cz, width, m) {
  for (const { offset, delta, w } of stripSpec(width)) {
    const row = beams[slabIdx + offset]
    const px = Math.round(cx + m[0] * delta)
    const pz = Math.round(cz + m[1] * delta)
    const ex = Math.round(cx + m[0] * (delta + w / 2))
    const ez = Math.round(cz + m[1] * (delta + w / 2))
    if (end === 0) {
      row[1] = px; row[2] = pz; row[9] = ex; row[10] = ez
    } else {
      row[3] = px; row[4] = pz; row[11] = ex; row[12] = ez
    }
  }
}

for (const file of files) {
  const full = join(plansDir, file)
  const plan = JSON.parse(readFileSync(full, 'utf8'))
  const { colours, beams } = plan
  const asphalt = colours.indexOf('#47494a')
  const cement = colours.indexOf('#a09e97')
  const white = colours.indexOf('#e3e1d9')
  const yellow = colours.indexOf('#dba934')
  const girder = colours.indexOf('#414342')

  const slabs = beams
    .map((b, i) => ({ b, i }))
    .filter(({ b }) => b[0] === asphalt && b.length === 13 && b[7] > 10000)

  let miterCount = 0
  let maxGapBefore = 0
  const expected = [asphalt, cement, white, cement, yellow]
  for (let a = 0; a < slabs.length; a++) {
    for (let b = a + 1; b < slabs.length; b++) {
      const A = slabs[a], B = slabs[b]
      if (A.b[7] !== B.b[7] || Math.abs(A.b[5] - B.b[5]) >= 100) continue
      const okA = expected.every((c, k) => beams[A.i + k]?.[0] === c && beams[A.i + k].length === 13)
      const okB = expected.every((c, k) => beams[B.i + k]?.[0] === c && beams[B.i + k].length === 13)
      if (!okA || !okB) continue
      for (const endA of [0, 1]) {
        for (const endB of [0, 1]) {
          const cxA = endA ? A.b[3] : A.b[1], czA = endA ? A.b[4] : A.b[2]
          const cxB = endB ? B.b[3] : B.b[1], czB = endB ? B.b[4] : B.b[2]
          if (Math.hypot(cxA - cxB, czA - czB) >= 50) continue
          const exA = endA ? A.b[11] : A.b[9], ezA = endA ? A.b[12] : A.b[10]
          const exB = endB ? B.b[11] : B.b[9], ezB = endB ? B.b[12] : B.b[10]
          const half = A.b[7] / 2
          const nA = [(exA - cxA) / half, (ezA - czA) / half]
          const nB = [(exB - cxB) / half, (ezB - czB) / half]
          const dot = nA[0] * nB[0] + nA[1] * nB[1]
          const diff = Math.hypot(exA - exB, ezA - ezB)
          if (dot > 0.5 && diff > 2) {
            const m = [(nA[0] + nB[0]) / (1 + dot), (nA[1] + nB[1]) / (1 + dot)]
            applyMiter(beams, A.i, endA, cxA, czA, A.b[7], m)
            applyMiter(beams, B.i, endB, cxB, czB, B.b[7], m)
            miterCount++
            if (diff > maxGapBefore) maxGapBefore = diff
          }
        }
      }
    }
  }

  // Build updated list of surface slabs for fence clearance/footing checks.
  const surfaceSlabs = slabs
    .map(({ b }) => b)
    .filter(b => b[5] + b[8] / 2 < 160)

  const onSurfaceSlab = (x, z) => surfaceSlabs.some(s => pointInQuad(x, z, s))
  const isPost = (b) => b[0] === girder && b[7] === 75 && b[8] >= 1000 && b[8] <= 2000
  const isRail = (b) => b[0] === girder && ((b[7] === 60 && b[8] === 75) || (b[7] === 50 && b[8] === 60))

  // 2. Remove fence rails and posts crossing surface motorway carriageways (B16).
  let removedFence = 0
  const kept = beams.filter(b => {
    if (!isPost(b) && !isRail(b)) return true
    const mx = (b[1] + b[3]) / 2, mz = (b[2] + b[4]) / 2
    if (onSurfaceSlab(b[1], b[2]) || onSurfaceSlab(b[3], b[4]) || onSurfaceSlab(mx, mz)) {
      removedFence++
      return false
    }
    return true
  })
  if (removedFence) {
    beams.length = 0
    beams.push(...kept)
  }

  const slabTopAt = (cx, cz) => {
    let top = -Infinity
    for (const s of surfaceSlabs) {
      if (pointInQuad(cx, cz, s)) top = Math.max(top, s[5] + s[8] / 2)
    }
    return Number.isFinite(top) ? top : null
  }

  // 3. Add missing closing end posts on fence runs.
  const posts = beams.filter(isPost)
  const rails = beams.filter(b => b[0] === girder && b[7] === 60 && b[8] === 75)
  let addedPosts = 0
  for (const r of rails) {
    const ux = r[3], uz = r[4]
    const hasEnd = posts.some(p => Math.hypot((p[1] + p[3]) / 2 - ux, (p[2] + p[4]) / 2 - uz) < 120)
    if (hasEnd) continue
    const dx = r[3] - r[1], dz = r[4] - r[2]
    const len = Math.max(1e-3, Math.hypot(dx, dz))
    const nx = dz / len, nz = -dx / len
    const depth = 85
    const x1 = Math.round(ux - nx * depth / 2), z1 = Math.round(uz - nz * depth / 2)
    const x2 = Math.round(ux + nx * depth / 2), z2 = Math.round(uz + nz * depth / 2)
    const bottom = -220, top = 1580
    const post = [girder, x1, z1, x2, z2, Math.round((bottom + top) / 2), Math.round((bottom + top) / 2), 75, top - bottom]
    beams.push(post)
    posts.push(post)
    addedPosts++
  }

  // 4. Raise fence post footings resting on surface asphalt slabs so they sit flush on pavement.
  let raisedPosts = 0
  for (const p of posts) {
    const cx = (p[1] + p[3]) / 2, cz = (p[2] + p[4]) / 2
    const slabTop = slabTopAt(cx, cz)
    if (slabTop === null) continue
    const bottom = p[5] - p[8] / 2
    const top = p[5] + p[8] / 2
    if (bottom < slabTop && slabTop < top) {
      const h = Math.round(top - slabTop)
      const mid = Math.round((slabTop + top) / 2)
      p[5] = mid; p[6] = mid; p[8] = h
      raisedPosts++
    }
  }

  // 5. Add smooth graded retained approach ramps at every overpass/skew-bridge abutment (B15, B17, B19, B20, B22, B24, B25).
  const RAMP_LEN_MM = 104000
  const RAMP_STEPS = 8
  const Y_TOP = 7980, Y_BOT = -190, BASE_Y = -440
  const abutments = beams.filter(b => b[0] === cement && b[7] === 1800 && b[8] === 8270)
  const bridgeDecks = beams.filter(b => b[0] === asphalt && Math.abs(b[5] - 7980) < 50 && Math.abs(b[6] - 7980) < 50 && b[7] >= 10000)
  let addedRamps = 0
  for (const ab of abutments) {
    const cx = (ab[1] + ab[3]) / 2, cz = (ab[2] + ab[4]) / 2
    const adx = ab[3] - ab[1], adz = ab[4] - ab[2]
    const width = Math.hypot(adx, adz)
    if (width < 10000) continue
    const ux = adx / width, uz = adz / width
    const deck = bridgeDecks.find(d => {
      const d1 = Math.hypot(d[1] - cx, d[2] - cz)
      const d2 = Math.hypot(d[3] - cx, d[4] - cz)
      return Math.min(d1, d2) < 1000 && Math.abs(d[7] - width) < 500
    })
    if (!deck) continue
    const d1 = Math.hypot(deck[1] - cx, deck[2] - cz)
    const ex = d1 < 1000 ? deck[3] : deck[1]
    const ez = d1 < 1000 ? deck[4] : deck[2]
    const dl = Math.hypot(cx - ex, cz - ez)
    const ox = (cx - ex) / dl, oz = (cz - ez) / dl
    // Skip if a sloped ramp deck already starts at this abutment.
    const hasRamp = beams.some(b =>
      b[0] === asphalt && Math.abs(b[5] - b[6]) > 200 && Math.abs(b[7] - width) < 500 &&
      Math.hypot(b[1] - cx, b[2] - cz) < 1000
    )
    if (hasRamp) continue
    for (let i = 0; i < RAMP_STEPS; i++) {
      const t0 = i / RAMP_STEPS, t1 = (i + 1) / RAMP_STEPS
      const p0x = Math.round(cx + ox * RAMP_LEN_MM * t0), p0z = Math.round(cz + oz * RAMP_LEN_MM * t0)
      const p1x = Math.round(cx + ox * RAMP_LEN_MM * t1), p1z = Math.round(cz + oz * RAMP_LEN_MM * t1)
      const y0 = Math.round(Y_TOP + (Y_BOT - Y_TOP) * t0)
      const y1 = Math.round(Y_TOP + (Y_BOT - Y_TOP) * t1)
      const wInt = Math.round(width)
      // Deck slab
      beams.push([asphalt, p0x, p0z, p1x, p1z, y0, y1, wInt, 460])
      // Side curbs / parapets
      for (const sign of [-1, 1]) {
        const off = sign * (width / 2 - 600)
        beams.push([
          cement,
          Math.round(p0x + ux * off), Math.round(p0z + uz * off),
          Math.round(p1x + ux * off), Math.round(p1z + uz * off),
          y0 + 570, y1 + 570, 1200, 880,
        ])
      }
      // Solid concrete retained embankment down to BASE_Y
      const topMid = (y0 + y1) / 2 - 230
      const fillH = Math.round(topMid - BASE_Y)
      if (fillH > 50) {
        const fillMid = Math.round(BASE_Y + fillH / 2)
        beams.push([cement, p0x, p0z, p1x, p1z, fillMid, fillMid, Math.round(width - 160), fillH])
      }
    }
    addedRamps++
  }

  if (miterCount || removedFence || addedPosts || raisedPosts || addedRamps) {
    writeFileSync(full, JSON.stringify(plan) + '\n')
  }
  console.log(`${file}: mitered=${miterCount} (maxBefore=${Math.round(maxGapBefore)}mm) removedFence=${removedFence} addedPosts=${addedPosts} raisedPosts=${raisedPosts} addedRamps=${addedRamps}`)
}
