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

  // 5. Replace stepped midpoint-fill approach ramps with single continuous
  // sloped decks + curbs + exact trapezoidal fills (row[13] = baseY = -440),
  // resolve the B24/B25 ramp collision as a clean mitered T-junction, and
  // register every ramp footprint into westGround.json to clear trees (N02, B17, B24, B25).
  const RAMP_LEN_MM = 104000
  const Y_TOP = 7980, Y_BOT = -190, BASE_Y = -440
  const RAMP_TREE_PAD_M = 2.5
  const MAX_GRADE = 0.079

  // R11-measured ramp foot overrides keyed by tile + abutment center (100 mm tolerance)
  // so each ramp meets its real street/ground/Lansdowne elevation at <= 7.9% grade.
  const FOOT_Y_OVERRIDES = [
    { tile: 'r2-pike-3080', cx: -54762, cz: -18619, y1: -87 },   // B15 ramp 0 -> L14873 (9.678 m, +0.103 m)
    { tile: 'r2-pike-3080', cx: -16663, cz: 49150, y1: -962 },   // B15 ramp 3 -> L14180 (8.803 m, -0.772 m)
    { tile: 'r2-pike-3660', cx: -250131, cz: -13774, y1: -889 }, // B17 ramp 5 -> PooledCorridorTerrain (8.876 m, -0.699 m)
    { tile: 'r2-pike-3660', cx: 187524, cz: 42516, y1: -340 },   // B19 ramp 6 -> Lansdowne asphalt (9.425 m, -0.150 m)
    { tile: 'r2-pike-3660', cx: 231102, cz: -13537, y1: -340 },  // B19 ramp 7 -> Lansdowne asphalt (9.425 m, -0.150 m)
    { tile: 'r2-pike-4240', cx: -207966, cz: 16153, y1: -340 },  // B20 ramp 8 -> Lansdowne asphalt (9.425 m, -0.150 m)
    { tile: 'r2-pike-4240', cx: -66398, cz: -36378, y1: -340 },  // B20 ramp 9 -> Lansdowne asphalt (9.425 m, -0.150 m)
    { tile: 'r2-pike-4820', cx: -185048, cz: -90746, y1: -441 }, // B22 ramp 10 -> L3026 (9.327 m, -0.251 m)
  ]
  const tileKey = file.replace(/\.json$/, '')

  // Strip old PR #831 stepped ramp beams (4-beam groups: sloped asphalt h=460,
  // 2 curbs w=1200 h=880, flat midpoint fill w=deckW-160) AND any previous R4
  // continuous trapezoidal ramp beams (row.length === 14).
  let strippedRampBeams = 0
  const isCurb = (b) => b && b[0] === cement && b[7] === 1200 && b[8] === 880
  const isSlopedRampDeck = (b) => b && b[0] === asphalt && b[8] === 460 && b[7] >= 10000 && Math.abs(b[5] - b[6]) > 200
  const cleaned = []
  for (let i = 0; i < beams.length; i++) {
    const b = beams[i]
    if (isSlopedRampDeck(b)) {
      const fillW = Math.round(b[7] - 160)
      let j = i + 1
      while (j < beams.length && isCurb(beams[j])) j++
      if (j < beams.length && beams[j][0] === cement && Math.abs(beams[j][7] - fillW) <= 10 && (beams[j].length === 14 || beams[j][5] === beams[j][6])) {
        j++
      }
      strippedRampBeams += j - i
      i = j - 1
      continue
    }
    cleaned.push(b)
  }
  if (strippedRampBeams) {
    beams.length = 0
    beams.push(...cleaned)
  }

  const abutments = beams.filter(b => b[0] === cement && b[7] === 1800 && b[8] === 8270)
  const bridgeDecks = beams.filter(b => b[0] === asphalt && Math.abs(b[5] - 7980) < 50 && Math.abs(b[6] - 7980) < 50 && b[7] >= 10000)

  const rampSpecs = []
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
    // Ensure u = (-oz, ox) consistently points right of outward direction o.
    const uSign = (ux * (-oz) + uz * ox) >= 0 ? 1 : -1
    const ov = FOOT_Y_OVERRIDES.find(o => o.tile === tileKey && Math.hypot(cx - o.cx, cz - o.cz) < 100)
    const y1 = ov ? ov.y1 : Y_BOT
    const minLenForGrade = Math.ceil((Y_TOP - y1) / MAX_GRADE)
    const len = Math.max(RAMP_LEN_MM, minLenForGrade)
    rampSpecs.push({
      cx, cz, ox, oz, ux: ux * uSign, uz: uz * uSign,
      width, hw: width / 2, len,
      y0: Y_TOP, y1,
      plateau: null, // optional { endAlong, y } for a smooth 2-slope T-junction trunk
      endEdge: null, // optional mitered end [ex, ez] half-vector from p1
      curbLens: [-1, 1].map(() => null), // optional [leftLen, rightLen] for mitered T-junction branch
      curbOpenings: [], // [{ sign, from, to }] in mm along ramp
    })
  }

  // Detect any transverse ramp-to-ramp intersection within the same tile (e.g.
  // B24 r16 meeting B25 r14 in r2-pike-4820.json) and terminate the narrower
  // ramp cleanly as a mitered T-junction flush against the wider ramp's edge.
  for (let a = 0; a < rampSpecs.length; a++) {
    for (let b = a + 1; b < rampSpecs.length; b++) {
      const A = rampSpecs[a], B = rampSpecs[b]
      // Skip near-parallel side-by-side ramps (like B15 dual viaducts).
      const dot = Math.abs(A.ox * B.ox + A.oz * B.oz)
      if (dot > 0.85) continue
      const denom = A.ox * B.oz - A.oz * B.ox
      if (Math.abs(denom) < 1e-6) continue
      const dx = B.cx - A.cx, dz = B.cz - A.cz
      const tA = (dx * B.oz - dz * B.ox) / denom
      const tB = (dx * A.oz - dz * A.ox) / denom
      if (tA < 0 || tA > A.len || tB < 0 || tB > B.len) continue
      // Wider ramp is the trunk; narrower ramp joins it as a T-junction.
      const trunk = A.width >= B.width ? A : B
      const branch = trunk === A ? B : A
      // Find which side edge of trunk faces branch's abutment.
      const sideSign = ((branch.cx - trunk.cx) * trunk.ux + (branch.cz - trunk.cz) * trunk.uz) >= 0 ? 1 : -1
      const target = sideSign * trunk.hw
      const rate = branch.ox * trunk.ux + branch.oz * trunk.uz
      if (Math.abs(rate) < 1e-4) continue
      const hitAt = (latOff) => {
        const bx = branch.cx + branch.ux * latOff
        const bz = branch.cz + branch.uz * latOff
        const d0 = (bx - trunk.cx) * trunk.ux + (bz - trunk.cz) * trunk.uz
        const t = (target - d0) / rate
        const hx = bx + t * branch.ox, hz = bz + t * branch.oz
        const along = (hx - trunk.cx) * trunk.ox + (hz - trunk.cz) * trunk.oz
        return { t, hx, hz, along }
      }
      const left = hitAt(-branch.hw)
      const mid = hitAt(0)
      const right = hitAt(branch.hw)
      if (mid.t <= 0 || mid.t >= branch.len) continue
      // Meet trunk plateau edge flush (0 mm pullback) so zero hairline seam appears across the T-junction mouth (B24/B25).
      const pull = 0
      branch.len = Math.max(1000, mid.t - pull)
      branch.endEdge = [
        (right.hx - left.hx) / 2,
        (right.hz - left.hz) / 2,
      ]
      // Compute each curb's centerline intersection with the trunk edge line so a mitered
      // curb end seals flush against both trunk parapets with 0 mm gap and 0 mm overhang (R10).
      branch.curbLens = [
        Math.max(500, hitAt(-branch.hw + 600).t - pull),
        Math.max(500, hitAt(branch.hw - 600).t - pull),
      ]
      // Hold trunk at a level landing plateau across the entire T-junction
      // mouth so BOTH branch and trunk stay <= 8.0% grade and meet flush with
      // 0 mm wedge step across every station of the opening (B24/B25).
      const openLo = Math.max(0, Math.min(left.along, right.along))
      const openHi = Math.min(trunk.len, Math.max(left.along, right.along))
      const yMeet = Math.max(Y_BOT + 500, Math.round(trunk.y0 - 0.079 * branch.len))
      branch.y1 = yMeet
      const tailLen = Math.max(1000, Math.ceil((yMeet - Y_BOT) / 0.079))
      trunk.plateau = { startAlong: openLo, endAlong: openHi, y: yMeet }
      trunk.len = openHi + tailLen
      if (openHi > openLo) {
        trunk.curbOpenings.push({ sign: sideSign, from: openLo, to: openHi })
      }
    }
  }

  const groundRings = []
  let addedRamps = 0
  for (const r of rampSpecs) {
    const segs = r.plateau
      ? [
          [0, r.plateau.startAlong, r.y0, r.plateau.y],
          [r.plateau.startAlong, r.plateau.endAlong, r.plateau.y, r.plateau.y],
          [r.plateau.endAlong, r.len, r.plateau.y, r.y1],
        ]
      : [[0, r.len, r.y0, r.y1]]
    const deckYAt = (t) => {
      for (const [s0, s1, ya, yb] of segs) {
        if (t <= s1 || s1 === r.len) return ya + (yb - ya) * ((t - s0) / Math.max(1, s1 - s0))
      }
      return r.y1
    }
    const pushSeg = (colour, latOff, t0, t1, y0, y1, w, h, baseY, isBranchEnd) => {
      const p0x = Math.round(r.cx + r.ox * t0 + r.ux * latOff)
      const p0z = Math.round(r.cz + r.oz * t0 + r.uz * latOff)
      const p1x = Math.round(r.cx + r.ox * t1 + r.ux * latOff)
      const p1z = Math.round(r.cz + r.oz * t1 + r.uz * latOff)
      const hw = w / 2
      const ex0 = Math.round(p0x + r.ux * hw)
      const ez0 = Math.round(p0z + r.uz * hw)
      const miterScale = isBranchEnd ? (w / r.width) : 0
      const ex1 = miterScale ? Math.round(p1x + r.endEdge[0] * miterScale) : Math.round(p1x + r.ux * hw)
      const ez1 = miterScale ? Math.round(p1z + r.endEdge[1] * miterScale) : Math.round(p1z + r.uz * hw)
      const row = [colour, p0x, p0z, p1x, p1z, Math.round(y0), Math.round(y1), Math.round(w), Math.round(h), ex0, ez0, ex1, ez1]
      if (baseY !== undefined) row.push(baseY)
      beams.push(row)
    }
    for (const [s0, s1, ya, yb] of segs) {
      const isEnd = Boolean(r.endEdge && Math.abs(s1 - r.len) < 10)
      // 1. Continuous sloped asphalt deck
      pushSeg(asphalt, 0, s0, s1, ya, yb, r.width, 460, undefined, isEnd)
      // 2. Side curbs / parapets (with opening where a branch ramp joins & mitered flush ends on T-junction branches)
      for (const [idx, sign] of [-1, 1].entries()) {
        const off = sign * (r.hw - 600)
        const maxT = r.curbLens[idx] ?? s1
        const isMiteredCurbEnd = Boolean(r.endEdge && isEnd && r.curbLens[idx] !== null)
        const cEnd = isMiteredCurbEnd ? maxT : Math.min(s1, maxT)
        if (cEnd <= s0 + 50) continue
        let curbSegs = [[s0, cEnd]]
        for (const op of r.curbOpenings) {
          if (op.sign !== sign) continue
          curbSegs = curbSegs.flatMap(([lo, hi]) => {
            const out = []
            if (op.from > lo + 50) out.push([lo, Math.min(hi, op.from)])
            if (op.to < hi - 50) out.push([Math.max(lo, op.to), hi])
            return out
          })
        }
        for (const [lo, hi] of curbSegs) {
          const yHi = isMiteredCurbEnd && hi === cEnd ? r.y1 + 570 : deckYAt(hi) + 570
          pushSeg(cement, off, lo, hi, deckYAt(lo) + 570, yHi, 1200, 880, undefined, isMiteredCurbEnd && hi === cEnd)
        }
      }
      // 3. Continuous exact trapezoidal concrete fill (fillTop === deckBottom at every vertex)
      const segBaseY = Math.min(BASE_Y, Math.floor(Math.min(ya, yb) - 230 - 20))
      pushSeg(cement, 0, s0, s1, ya - 230, yb - 230, r.width - 160, 0, segBaseY, isEnd)
    }
    // 4. Buffered footprint quad (metres) for westGround.json tree exclusion
    const pad = RAMP_TREE_PAD_M * 1000
    const hwP = r.hw + pad
    const p0x = r.cx, p0z = r.cz
    const p1x = r.cx + r.ox * r.len, p1z = r.cz + r.oz * r.len
    const e1x = r.endEdge ? r.endEdge[0] * ((r.width + 2 * pad) / r.width) : r.ux * hwP
    const e1z = r.endEdge ? r.endEdge[1] * ((r.width + 2 * pad) / r.width) : r.uz * hwP
    const m = (v) => Math.round(v) / 1000
    groundRings.push([
      m(p0x - r.ux * hwP), m(p0z - r.uz * hwP),
      m(p0x + r.ux * hwP), m(p0z + r.uz * hwP),
      m(p1x + e1x), m(p1z + e1z),
      m(p1x - e1x), m(p1z - e1z),
    ])
    addedRamps++
  }

  if (miterCount || removedFence || addedPosts || raisedPosts || strippedRampBeams || addedRamps) {
    writeFileSync(full, JSON.stringify(plan) + '\n')
  }
  if (groundRings.length) {
    const wgPath = 'src/world/boston/portland/westGround.json'
    const wg = JSON.parse(readFileSync(wgPath, 'utf8'))
    const key = file.replace(/\.json$/, '')
    const base = (wg[key] ?? []).filter(ring => {
      if (ring.length !== 8) return true
      // Remove any previously injected ramp quad sharing the same abutment start edge (idempotent across length updates).
      return !groundRings.some(g => [0, 1, 2, 3].every(idx => Math.abs(g[idx] - ring[idx]) < 0.25))
    })
    wg[key] = [...base, ...groundRings]
    writeFileSync(wgPath, JSON.stringify(wg) + '\n')
  }
  console.log(`${file}: mitered=${miterCount} (maxBefore=${Math.round(maxGapBefore)}mm) removedFence=${removedFence} addedPosts=${addedPosts} raisedPosts=${raisedPosts} strippedRamps=${strippedRampBeams} addedRamps=${addedRamps} groundRings=${groundRings.length}`)
}

// Export compact single-source-of-truth ramp quad table for runtime exclusions
// (HighwayCobraPoles, west buildings, west duplicate local roads, Lansdowne flat roads).
const exported = []
for (const file of files) {
  const plan = JSON.parse(readFileSync(join(plansDir, file), 'utf8'))
  const asphalt = plan.colours.indexOf('#47494a')
  const d = Number(file.replace(/^r2-pike-(\d+)\.json$/, '$1'))
  for (const b of plan.beams) {
    if (b[0] !== asphalt || b[8] !== 460 || b[7] < 10000 || Math.abs(b[5] - b[6]) <= 200) continue
    const [, x0, z0, x1, z1, y0, y1, width, , ex0, ez0, ex1, ez1] = b
    const scale = width / (2 * Math.hypot(x1 - x0, z1 - z0))
    const nx = (z0 - z1) * scale, nz = (x1 - x0) * scale
    const ax = (ex0 ?? x0 + nx) - x0, az = (ez0 ?? z0 + nz) - z0
    const bx = (ex1 ?? x1 + nx) - x1, bz = (ez1 ?? z1 + nz) - z1
    const r = (v) => Math.round(v) / 1000
    exported.push({
      d,
      yFootMm: y1,
      quad: [
        r(x0 - ax), r(z0 - az),
        r(x0 + ax), r(z0 + az),
        r(x1 + bx), r(z1 + bz),
        r(x1 - bx), r(z1 - bz),
      ],
    })
  }
}
writeFileSync('src/world/boston/portland/pikeRampsData.json', JSON.stringify(exported) + '\n')
console.log(`pikeRampsData.json: ${exported.length} ramp quads`)
