#!/usr/bin/env node
/**
 * Passing-train shapes that the Giruno shell cannot stand in for: the CR220J Fuxing power car and coach, the Avelia
 * Liberty (NextGen Acela) power car and coach, and the TGV M (Avelia Horizon) power car and double-deck coach.
 * Pure Node (Blender is not needed): each body is lofted from a cross-section along the car, on a grid whose rings
 * and profile points sit exactly on every window, stripe and windscreen edge, so those edges stay straight.
 * Faces are split into the material names `bindGlbMaterials` already knows (ext_slate body, ext_swiss_red accent,
 * ext_slate_dark dark trim, glass in window_left/window_right nodes, headlamp_lens), so the passing livery buckets
 * and paint bands (PR 256) apply unchanged. Car frame as coach-lounge.glb: x across, y up from the rail, +z forward.
 *   node tools/asset-studio/build-passing-shapes.mjs
 * References: docs/landscape/train/refs/passing/<model>/refs.json
 */
import { statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, weld } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const OUT_DIR = join(ROOT, 'public/models/train')
const HALF_LEN = 9.48
const BOGIE_Z = 6.2

const MATERIALS = {
  ext_slate: [0.93, 0.95, 0.96],
  ext_swiss_red: [0.87, 0.0, 0.1],
  ext_slate_dark: [0.08, 0.09, 0.11],
  glass_window: [0.06, 0.08, 0.1],
  headlamp_lens: [0.96, 0.97, 1.0],
  ext_dark_steel: [0.12, 0.13, 0.15],
  ext_wheel_steel: [0.42, 0.44, 0.46],
  ext_rubber: [0.05, 0.05, 0.06]
}

/** Half cross-section from the bottom centre round to the roof centre: [x, y] points, given y features to hit. */
function halfProfile(s, yFeatures) {
  const pts = []
  const arc = (cx, cy, rx, ry, a0, a1, n) => {
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n
      pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)])
    }
  }
  pts.push([0, s.bottom])
  arc(s.halfW - s.lowR, s.bottom + s.lowR, s.lowR, s.lowR, -Math.PI / 2, 0, 5)
  const y0 = s.bottom + s.lowR
  const y1 = s.cant
  const ys = new Set([y0, y1])
  for (let y = y0; y < y1; y += 0.16) ys.add(y)
  for (const f of yFeatures) if (f > y0 && f < y1) ys.add(f)
  const side = [...ys].sort((a, b) => a - b)
  for (const y of side.slice(1)) pts.push([s.halfW - s.tumble * ((y - y0) / (y1 - y0)) ** 2, y])
  const topX = s.halfW - s.tumble
  arc(0, s.cant, topX, s.roof - s.cant, 0, Math.PI / 2, 14)
  const out = []
  for (const p of pts) {
    const last = out[out.length - 1]
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-4) out.push(p)
  }
  return out
}

/** Smooth nose: section scale and lift as a function of t = 0 (nose root) .. 1 (tip). */
function noseShape(t, nose) {
  const top = 1 - (1 - nose.tipHeight) * t ** nose.topPower
  const width = 1 - (1 - nose.tipWidth) * t ** nose.widthPower
  const lift = nose.tipLift * t ** 3
  return { top, width, lift }
}

class MeshBuilder {
  constructor() {
    this.pos = []
    this.nrm = []
    this.uv = []
    this.groups = new Map()
  }
  vertex(p, n, uv) {
    this.pos.push(...p)
    this.nrm.push(...n)
    this.uv.push(...uv)
    return this.pos.length / 3 - 1
  }
  tri(group, a, b, c) {
    if (!this.groups.has(group)) this.groups.set(group, [])
    this.groups.get(group).push(a, b, c)
  }
  box(group, cx, cy, cz, sx, sy, sz) {
    const h = [sx / 2, sy / 2, sz / 2]
    const faces = [
      [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
      [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
      [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
      [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
      [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
      [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]
    ]
    for (const [n, u, v] of faces) {
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) =>
        [0, 1, 2].map((i) => [cx, cy, cz][i] + (n[i] + u[i] * su + v[i] * sv) * h[i])
      )
      const ids = q.map((p, k) => this.vertex(p, n, [k & 1, k >> 1]))
      this.tri(group, ids[0], ids[1], ids[2])
      this.tri(group, ids[0], ids[2], ids[3])
    }
  }
  cylinderX(group, cx, cy, cz, r, len, seg = 16) {
    const ring = (x, nx) => {
      const ids = []
      for (let k = 0; k < seg; k++) {
        const a = (k / seg) * Math.PI * 2
        const n = nx === 0 ? [0, Math.cos(a), Math.sin(a)] : [nx, 0, 0]
        ids.push(this.vertex([x, cy + r * Math.cos(a), cz + r * Math.sin(a)], n, [k / seg, x]))
      }
      return ids
    }
    const a0 = ring(cx - len / 2, 0)
    const a1 = ring(cx + len / 2, 0)
    for (let k = 0; k < seg; k++) {
      const k1 = (k + 1) % seg
      this.tri(group, a0[k], a1[k], a1[k1])
      this.tri(group, a0[k], a1[k1], a0[k1])
    }
    for (const [x, nx, flip] of [[cx - len / 2, -1, true], [cx + len / 2, 1, false]]) {
      const cap = ring(x, nx)
      const c = this.vertex([x, cy, cz], [nx, 0, 0], [0.5, 0.5])
      for (let k = 0; k < seg; k++) {
        const k1 = (k + 1) % seg
        if (flip) this.tri(group, c, cap[k1], cap[k])
        else this.tri(group, c, cap[k], cap[k1])
      }
    }
  }
}

/**
 * Lofted body. `spec.region(x, y, z, t)` names the material of a face from its centroid in the unscaled frame
 * (t = nose parameter or -1 outside the nose). Windows go to their own groups so they land in window_* nodes.
 */
function loftBody(mb, spec) {
  const s = spec.section
  const prof = halfProfile(s, spec.yFeatures)
  const full = [...prof.map(([x, y]) => [-x, y]).reverse().slice(0, -1), ...prof.slice(1)]
  const perim = [0]
  for (let i = 1; i < full.length; i++) perim.push(perim[i - 1] + Math.hypot(full[i][0] - full[i - 1][0], full[i][1] - full[i - 1][1]))
  const zs = new Set([spec.z0, spec.z1])
  const zEnd = spec.nose ? spec.nose.z0 : spec.z1
  for (let z = spec.z0; z < zEnd; z += 0.25) zs.add(+z.toFixed(4))
  for (const f of spec.zFeatures) if (f > spec.z0 && f < spec.z1) zs.add(f)
  if (spec.nose) {
    zs.add(spec.nose.z0)
    for (let i = 1; i <= 36; i++) zs.add(spec.nose.z0 + (spec.z1 - spec.nose.z0) * (1 - (1 - i / 36) ** 1.6))
  }
  const rings = [...zs].sort((a, b) => a - b)
  const nr = rings.length
  const np = full.length
  const P = []
  const raw = []
  for (let r = 0; r < nr; r++) {
    const z = rings[r]
    const t = spec.nose && z > spec.nose.z0 ? (z - spec.nose.z0) / (spec.z1 - spec.nose.z0) : -1
    const sh = t >= 0 ? noseShape(t, spec.nose) : { top: 1, width: 1, lift: 0 }
    for (let k = 0; k < np; k++) {
      const [x, y] = full[k]
      const yy = s.bottom + sh.lift + (y - s.bottom) * sh.top
      P.push([x * sh.width, yy, z])
      raw.push([x, y, z, t])
    }
  }
  const N = P.map(() => [0, 0, 0])
  const idx = (r, k) => r * np + k
  const faces = []
  for (let r = 0; r < nr - 1; r++) {
    for (let k = 0; k < np - 1; k++) {
      const a = idx(r, k)
      const b = idx(r + 1, k)
      const c = idx(r + 1, k + 1)
      const d = idx(r, k + 1)
      faces.push([a, b, c, d])
      const e1 = P[b].map((v, i) => v - P[a][i])
      const e2 = P[d].map((v, i) => v - P[a][i])
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
      for (const v of [a, b, c, d]) for (let i = 0; i < 3; i++) N[v][i] += n[i]
    }
  }
  const base = mb.pos.length / 3
  for (let v = 0; v < P.length; v++) {
    const n = N[v]
    const l = Math.hypot(...n) || 1
    mb.vertex(P[v], [-n[0] / l, -n[1] / l, -n[2] / l], [raw[v][2] * 0.55, perim[v % np] * 0.55])
  }
  const lerp4 = (q, u, v) => q[0].map((_, i) => (1 - u) * (1 - v) * q[0][i] + (1 - u) * v * q[1][i] + u * v * q[2][i] + u * (1 - v) * q[3][i])
  const SUB = 4
  for (const [a, b, c, d] of faces) {
    const cen = [0, 1, 2, 3].map((i) => (raw[a][i] + raw[b][i] + raw[c][i] + raw[d][i]) / 4)
    const g = spec.region(cen[0], cen[1], cen[2], cen[3])
    const corners = [a, b, c, d].map((v) => spec.region(...raw[v]))
    if (cen[3] < 0 || corners.every((k) => k === g)) {
      mb.tri(g, base + a, base + c, base + b)
      mb.tri(g, base + a, base + d, base + c)
      continue
    }
    // Paint boundary crosses this nose quad: split it SUB x SUB on its own bilinear patch, then cut each cell
    // along the boundary (crossings found by bisection) so the paint edge runs smooth instead of stepping.
    const qP = [a, b, c, d].map((v) => P[v])
    const qR = [a, b, c, d].map((v) => raw[v])
    const qN = [a, b, c, d].map((v) => mb.nrm.slice((base + v) * 3, (base + v) * 3 + 3))
    const qU = [a, b, c, d].map((v) => mb.uv.slice((base + v) * 2, (base + v) * 2 + 2))
    const cls = (u, w) => spec.region(...lerp4(qR, u, w))
    const vert = (u, w) => {
      const n = lerp4(qN, u, w)
      const l = Math.hypot(...n) || 1
      return mb.vertex(lerp4(qP, u, w), n.map((x) => x / l), lerp4(qU, u, w))
    }
    const fan = (g, pts) => {
      const ids = pts.map(([u, w]) => vert(u, w))
      for (let k = 1; k < ids.length - 1; k++) mb.tri(g, ids[0], ids[k], ids[k + 1])
    }
    for (let i = 0; i < SUB; i++) {
      for (let j = 0; j < SUB; j++) {
        const cell = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, w]) => [u / SUB, w / SUB])
        const cc = cell.map(([u, w]) => cls(u, w))
        const kinds = [...new Set(cc)]
        const flips = cc.filter((k, e) => k !== cc[(e + 1) % 4]).length
        if (kinds.length === 1 || kinds.length > 2 || flips !== 2) {
          fan(cls((i + 0.5) / SUB, (j + 0.5) / SUB), cell)
          continue
        }
        const ring = []
        for (let e = 0; e < 4; e++) {
          const p0 = cell[e]
          const p1 = cell[(e + 1) % 4]
          ring.push({ p: p0, k: cc[e] })
          if (cc[e] === cc[(e + 1) % 4]) continue
          let lo = 0
          let hi = 1
          for (let it = 0; it < 10; it++) {
            const m = (lo + hi) / 2
            if (cls(p0[0] + (p1[0] - p0[0]) * m, p0[1] + (p1[1] - p0[1]) * m) === cc[e]) lo = m
            else hi = m
          }
          const m = (lo + hi) / 2
          ring.push({ p: [p0[0] + (p1[0] - p0[0]) * m, p0[1] + (p1[1] - p0[1]) * m], k: null })
        }
        const cuts = ring.map((r, n) => (r.k === null ? n : -1)).filter((n) => n >= 0)
        for (const [from, to] of [[cuts[0], cuts[1]], [cuts[1], cuts[0]]]) {
          const poly = []
          for (let n = from; ; n = (n + 1) % ring.length) {
            poly.push(ring[n])
            if (n === to) break
          }
          fan(poly[1].k, poly.map((r) => r.p))
        }
      }
    }
  }
  if (!spec.nose) {
    for (const [r, dir] of [[0, -1], [nr - 1, 1]]) {
      const c = mb.vertex([0, (s.bottom + s.roof) / 2, rings[r]], [0, 0, dir], [0, 0])
      for (let k = 0; k < np - 1; k++) {
        if (dir > 0) mb.tri('ext_slate_dark', c, base + idx(r, k), base + idx(r, k + 1))
        else mb.tri('ext_slate_dark', c, base + idx(r, k + 1), base + idx(r, k))
      }
    }
  } else {
    const r = 0
    const c = mb.vertex([0, (s.bottom + s.roof) / 2, rings[r]], [0, 0, -1], [0, 0])
    for (let k = 0; k < np - 1; k++) mb.tri('ext_slate_dark', c, base + idx(r, k + 1), base + idx(r, k))
    const tip = rings[nr - 1]
    const tipC = [0, 0, 0]
    for (let k = 0; k < np; k++) for (let i = 0; i < 2; i++) tipC[i] += P[idx(nr - 1, k)][i] / np
    const ct = mb.vertex([0, tipC[1], tip + 0.02], [0, 0, 1], [0, 0])
    for (let k = 0; k < np - 1; k++) mb.tri(spec.region(0, tipC[1], tip, 1), ct, base + idx(nr - 1, k), base + idx(nr - 1, k + 1))
  }
}

function bogies(mb, s) {
  for (const bz of [-BOGIE_Z, BOGIE_Z]) {
    mb.box('ext_dark_steel', 0, 0.62, bz, 2.1, 0.32, 3.1)
    for (const side of [-1, 1]) {
      mb.box('ext_dark_steel', side * 1.02, 0.55, bz, 0.12, 0.42, 3.0)
      mb.box('ext_dark_steel', side * 1.02, 0.86, bz, 0.22, 0.14, 0.9)
      for (const az of [-1.25, 1.25]) {
        mb.cylinderX('ext_wheel_steel', side * 0.75, 0.46, bz + az, 0.46, 0.14, 20)
        mb.box('ext_dark_steel', side * 1.02, 0.46, bz + az, 0.24, 0.26, 0.34)
      }
    }
    mb.cylinderX('ext_dark_steel', 0, 0.46, bz - 1.25, 0.09, 1.5, 10)
    mb.cylinderX('ext_dark_steel', 0, 0.46, bz + 1.25, 0.09, 1.5, 10)
  }
  mb.box('ext_dark_steel', 0, s.bottom - 0.08, 0, 2.4, 0.16, 2 * BOGIE_Z - 3.4)
}

function gangway(mb, z, h) {
  mb.box('ext_rubber', 0, 1.05 + h / 2, z, 2.5, h, 0.36)
}

function pantograph(mb, z, roof) {
  mb.box('ext_dark_steel', 0, roof + 0.08, z, 1.2, 0.12, 0.9)
  mb.box('ext_dark_steel', 0, roof + 0.45, z - 0.35, 0.08, 0.06, 1.4)
  mb.box('ext_dark_steel', 0, roof + 0.85, z + 0.25, 1.7, 0.05, 0.18)
  for (const sx of [-0.35, 0.35]) mb.box('ext_wheel_steel', sx, roof + 0.32, z, 0.05, 0.45, 0.05)
}

const inBand = (v, a, b) => v >= a && v <= b
const windowsAt = (z, list, w) => list.some((c) => Math.abs(z - c) <= w / 2)
const seq = (from, to, step) => {
  const out = []
  for (let z = from; z <= to + 1e-6; z += step) out.push(+z.toFixed(3))
  return out
}
const edges = (centres, w) => centres.flatMap((c) => [c - w / 2, c + w / 2])

/** Model shapes. Heights in metres above the rail, measured on the reference photos against a 1 435 mm gauge. */
const MODELS = {
  cr220j: (() => {
    const section = { bottom: 0.98, halfW: 1.62, lowR: 0.32, tumble: 0.14, cant: 3.05, roof: 3.95 }
    const win = { y0: 1.9, y1: 2.62 }
    const roofBand = { y0: 3.08, y1: 3.62 }
    const stripe = { y0: 1.7, y1: 1.8 }
    const coachWin = seq(-6.6, 6.6, 1.1).filter((z) => Math.abs(z) > 0.3)
    const coachRegion = (x, y, z) => {
      if (inBand(y, roofBand.y0, roofBand.y1)) return 'ext_swiss_red'
      if (inBand(y, stripe.y0, stripe.y1)) return 'ext_swiss_red'
      if (inBand(y, win.y0, win.y1) && Math.abs(z) < 7.6) return windowsAt(z, coachWin, 0.86) ? (x > 0 ? 'win_l' : 'win_r') : 'ext_slate_dark'
      if (y < 1.02) return 'ext_slate_dark'
      return 'ext_slate'
    }
    const nose = { z0: 6.4, tipHeight: 0.5, tipWidth: 0.74, topPower: 2.2, widthPower: 3.4, tipLift: 0.12 }
    const powerRegion = (x, y, z, t) => {
      if (t >= 0) {
        const capLow = 2.62 - 0.5 * t
        const sweep = roofBand.y0 + 0.2 - 1.0 * t
        if (y > capLow && y < sweep - 0.12 && t < 0.9) {
          if (t > 0.62 && inBand(y, capLow, capLow + 0.2) && Math.abs(x) > 0.5 && Math.abs(x) < 1.0) return 'headlamp_lens'
          return 'ext_slate_dark'
        }
        if (Math.abs(y - sweep) < 0.12 && t < 0.92) return 'ext_swiss_red'
        if (y > sweep && t < 0.9) return inBand(y, roofBand.y0, roofBand.y1 + 0.3 * t) ? 'ext_swiss_red' : 'ext_slate'
        if (y < 1.12 + 0.18 * t) return 'ext_slate_dark'
        return 'ext_slate'
      }
      if (inBand(y, roofBand.y0, roofBand.y1)) return 'ext_swiss_red'
      if (inBand(y, stripe.y0, stripe.y1) && z < 5.6) return 'ext_swiss_red'
      if (inBand(y, win.y0, win.y1) && z > -7.6) return 'ext_slate_dark'
      if (y < 1.02) return 'ext_slate_dark'
      return 'ext_slate'
    }
    return {
      power: { section, z0: -HALF_LEN + 0.1, z1: 9.84, nose, yFeatures: [win.y0, win.y1, roofBand.y0, roofBand.y1, stripe.y0, stripe.y1, 1.02], zFeatures: [5.6, -7.6], region: powerRegion, extras: (mb) => { pantograph(mb, -2.4, section.roof); gangway(mb, -HALF_LEN, 2.6) } },
      coach: { section, z0: -HALF_LEN + 0.12, z1: HALF_LEN - 0.12, yFeatures: [win.y0, win.y1, roofBand.y0, roofBand.y1, stripe.y0, stripe.y1, 1.02], zFeatures: [...edges(coachWin, 0.86), -7.6, 7.6], region: coachRegion, extras: (mb) => { gangway(mb, -HALF_LEN, 2.6); gangway(mb, HALF_LEN, 2.6) } }
    }
  })(),
  'avelia-liberty': (() => {
    const section = { bottom: 0.96, halfW: 1.58, lowR: 0.3, tumble: 0.16, cant: 3.0, roof: 3.86 }
    const win = { y0: 2.02, y1: 2.62 }
    const coachWin = seq(-6.9, 6.9, 1.15)
    const coachRegion = (x, y, z) => {
      if (inBand(y, win.y0, win.y1) && Math.abs(z) < 7.5 && windowsAt(z, coachWin, 0.78)) return x > 0 ? 'win_l' : 'win_r'
      if (y > 2.74) return 'ext_swiss_red'
      if (y < 1.0) return 'ext_slate_dark'
      return 'ext_slate'
    }
    const nose = { z0: 2.6, tipHeight: 0.34, tipWidth: 0.6, topPower: 1.5, widthPower: 2.8, tipLift: 0.2 }
    const powerRegion = (x, y, z, t) => {
      if (t >= 0) {
        const screenLow = 3.05 - 0.9 * t
        if (inBand(t, 0.3, 0.8) && y > screenLow && y < screenLow + 0.9) return 'ext_slate_dark'
        if (y > 3.25 - 0.75 * t && t < 0.82) return 'ext_swiss_red'
        if (t > 0.7 && inBand(y, 1.7, 1.86) && Math.abs(x) > 0.5 && Math.abs(x) < 1.0) return 'headlamp_lens'
        if (y < 1.12 + 0.2 * t) return 'ext_slate_dark'
        return 'ext_slate'
      }
      if (y > 3.0 + 0.004 * (z + 9)) return 'ext_swiss_red'
      if (y < 1.0) return 'ext_slate_dark'
      return 'ext_slate'
    }
    return {
      power: { section, z0: -HALF_LEN + 0.1, z1: 9.84, nose, yFeatures: [1.0, 1.7, 1.86, 3.0], zFeatures: [], region: powerRegion, extras: (mb) => { pantograph(mb, -3.0, section.roof); gangway(mb, -HALF_LEN, 2.55); for (let z = -7.8; z < 1.8; z += 0.36) mb.box('ext_slate_dark', 0, section.roof + 0.03, z, 1.6, 0.05, 0.16) } },
      coach: { section, z0: -HALF_LEN + 0.12, z1: HALF_LEN - 0.12, yFeatures: [win.y0, win.y1, 1.92, 1.0], zFeatures: [...edges(coachWin, 0.78), -7.5, 7.5], region: coachRegion, extras: (mb) => { gangway(mb, -HALF_LEN, 2.55); gangway(mb, HALF_LEN, 2.55) } }
    }
  })(),
  'tgv-m': (() => {
    const section = { bottom: 0.92, halfW: 1.5, lowR: 0.28, tumble: 0.2, cant: 3.55, roof: 4.28 }
    const lower = { y0: 1.08, y1: 1.62 }
    const upper = { y0: 2.86, y1: 3.4 }
    const coachWin = seq(-6.4, 6.4, 1.6)
    const coachRegion = (x, y, z) => {
      if (Math.abs(z) < 7.3 && windowsAt(z, coachWin, 1.18) && (inBand(y, lower.y0, lower.y1) || inBand(y, upper.y0, upper.y1))) return x > 0 ? 'win_l' : 'win_r'
      if (y < 0.98) return 'ext_slate_dark'
      return 'ext_slate'
    }
    const nose = { z0: 1.6, tipHeight: 0.3, tipWidth: 0.58, topPower: 1.35, widthPower: 2.7, tipLift: 0.2 }
    const powerRegion = (x, y, z, t) => {
      if (t >= 0) {
        if (t > 0.18 && t < 0.86 && y > 3.6 - 1.75 * t) return 'ext_slate_dark'
        if (t > 0.72 && inBand(y, 1.42, 1.56) && Math.abs(x) > 0.45 && Math.abs(x) < 0.95) return 'headlamp_lens'
        if (y < 1.05 + 0.3 * t) return 'ext_slate_dark'
        return 'ext_slate'
      }
      if (inBand(y, 2.5, 3.1) && inBand(z, -0.4, 0.6) && x !== 0) return 'ext_slate_dark'
      if (y < 0.98) return 'ext_slate_dark'
      return 'ext_slate'
    }
    return {
      power: { section, z0: -HALF_LEN + 0.1, z1: 9.84, nose, yFeatures: [0.98, 1.42, 1.56, 2.5, 3.1], zFeatures: [-0.4, 0.6], region: powerRegion, extras: (mb) => { pantograph(mb, -4.2, section.roof); gangway(mb, -HALF_LEN, 3.0); for (let z = -8.2; z < -1.0; z += 0.4) mb.box('ext_slate_dark', 0, section.roof + 0.02, z, 1.4, 0.04, 0.18) } },
      coach: { section, z0: -HALF_LEN + 0.12, z1: HALF_LEN - 0.12, yFeatures: [lower.y0, lower.y1, upper.y0, upper.y1, 0.98], zFeatures: [...edges(coachWin, 1.18), -7.3, 7.3], region: coachRegion, extras: (mb) => { gangway(mb, -HALF_LEN, 3.0); gangway(mb, HALF_LEN, 3.0) } }
    }
  })()
}

async function writeCar(io, file, spec) {
  const mb = new MeshBuilder()
  loftBody(mb, spec)
  bogies(mb, spec.section)
  spec.extras?.(mb)
  const doc = new Document()
  const buffer = doc.createBuffer()
  const scene = doc.createScene()
  const root = doc.createNode(file.replace(/\.glb$/, ''))
  scene.addChild(root)
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array(mb.pos)).setBuffer(buffer)
  const nrm = doc.createAccessor().setType('VEC3').setArray(new Float32Array(mb.nrm)).setBuffer(buffer)
  const uv = doc.createAccessor().setType('VEC2').setArray(new Float32Array(mb.uv)).setBuffer(buffer)
  const mats = new Map()
  const material = (name) => {
    if (!mats.has(name)) {
      const [r, g, b] = MATERIALS[name]
      mats.set(name, doc.createMaterial(name).setBaseColorFactor([r, g, b, 1]).setRoughnessFactor(name === 'glass_window' ? 0.1 : 0.4).setMetallicFactor(0))
    }
    return mats.get(name)
  }
  let tris = 0
  for (const [group, list] of mb.groups) {
    const matName = group === 'win_l' || group === 'win_r' ? 'glass_window' : group
    const prim = doc
      .createPrimitive()
      .setAttribute('POSITION', pos)
      .setAttribute('NORMAL', nrm)
      .setAttribute('TEXCOORD_0', uv)
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(list)).setBuffer(buffer))
      .setMaterial(material(matName))
    tris += list.length / 3
    const nodeName = group === 'win_l' ? 'window_left' : group === 'win_r' ? 'window_right' : `body_${group}`
    root.addChild(doc.createNode(nodeName).setMesh(doc.createMesh(nodeName).addPrimitive(prim)))
  }
  await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder }))
  const out = join(OUT_DIR, file)
  await io.write(out, doc)
  console.log(`  [passing-shape] ${file.padEnd(28)} ${tris} tris | ${(statSync(out).size / 1024).toFixed(0)} KB`)
}

export async function buildPassingShapes() {
  await MeshoptEncoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
  for (const [id, m] of Object.entries(MODELS)) {
    await writeCar(io, `passing-${id}-power.glb`, m.power)
    await writeCar(io, `passing-${id}-coach.glb`, m.coach)
  }
}

if (import.meta.url === `file://${resolve(process.argv[1] ?? '')}`) {
  await buildPassingShapes()
}
