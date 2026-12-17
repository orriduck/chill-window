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

/** Piecewise-linear lookup in a sorted [[u, v], ...] table, clamped at both ends. */
const smoothstep01 = (t) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c) }

function lerpTable(tab, u) {
  if (u <= tab[0][0]) return tab[0][1]
  for (let i = 1; i < tab.length; i++) {
    if (u <= tab[i][0]) {
      const [u0, v0] = tab[i - 1]
      const [u1, v1] = tab[i]
      return v0 + ((v1 - v0) * (u - u0)) / (u1 - u0)
    }
  }
  return tab[tab.length - 1][1]
}

/**
 * Nose section at distance u back from the tip: side outline from the traced top and bottom tables (metres above the
 * rail, docs/landscape/train/refs/passing/<model>/outlines.json), plan half-width from a superellipse.
 */
function noseShape(u, nose, s) {
  const top = lerpTable(nose.top, u)
  const bot = lerpTable(nose.bot, u)
  const k = Math.min(1, u / nose.planLen)
  const width = Math.max(nose.tipWidth, (1 - (1 - k) ** nose.planPower) ** (1 / nose.planPower))
  return { scaleY: (top - bot) / (s.roof - s.bottom), bot, width }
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
  const noseLen = spec.nose ? spec.nose.top[spec.nose.top.length - 1][0] : 0
  const zEnd = spec.z1 - noseLen
  for (let z = spec.z0; z < zEnd; z += 0.25) zs.add(+z.toFixed(4))
  for (const f of spec.zFeatures) if (f > spec.z0 && f < spec.z1) zs.add(f)
  if (spec.nose) {
    zs.add(zEnd)
    const N = 64
    for (let i = 0; i < N; i++) zs.add(+(spec.z1 - noseLen * (i / N) ** 1.8).toFixed(5))
    for (const u of spec.nose.uFeatures ?? []) if (u > 0 && u < noseLen) zs.add(+(spec.z1 - u).toFixed(5))
  }
  const rings = [...zs].sort((a, b) => a - b)
  const nr = rings.length
  const np = full.length
  const P = []
  const raw = []
  for (let r = 0; r < nr; r++) {
    const z = rings[r]
    const u = spec.nose && z > zEnd ? spec.z1 - z : -1
    const sh = u >= 0 ? noseShape(u, spec.nose, s) : { scaleY: 1, bot: s.bottom, width: 1 }
    for (let k = 0; k < np; k++) {
      const [x, y] = full[k]
      const q = [x * sh.width, sh.bot + (y - s.bottom) * sh.scaleY, z]
      P.push(q)
      raw.push([q[0], q[1], z, u])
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
    for (let k = 0; k < np - 1; k++) mb.tri(spec.region(0, tipC[1], tip, 0), ct, base + idx(nr - 1, k), base + idx(nr - 1, k + 1))
  }
}

function bogies(mb, spec) {
  const s = spec.section
  const list = spec.bogies ?? [{ z: -BOGIE_Z }, { z: BOGIE_Z }]
  for (const { z: bz, axles = 2, spacing = 2.5, r = 0.46 } of list) {
    const span = spacing * (axles - 1)
    mb.box('ext_dark_steel', 0, 0.62, bz, 2.1, 0.32, span + 0.6)
    for (const side of [-1, 1]) {
      mb.box('ext_dark_steel', side * 1.02, r + 0.09, bz, 0.12, 0.42, span + 0.5)
      mb.box('ext_dark_steel', side * 1.02, 0.86, bz, 0.22, 0.14, 0.9)
      for (let a = 0; a < axles; a++) {
        const az = -span / 2 + a * spacing
        mb.cylinderX('ext_wheel_steel', side * 0.75, r, bz + az, r, 0.14, 20)
        mb.box('ext_dark_steel', side * 1.02, r, bz + az, 0.24, 0.26, 0.34)
      }
    }
    for (let a = 0; a < axles; a++) mb.cylinderX('ext_dark_steel', 0, r, bz - span / 2 + a * spacing, 0.09, 1.5, 10)
    if (spec.underframe) mb.box('ext_dark_steel', 0, (r + 0.3 + s.bottom + 0.02) / 2, bz, 2.3, s.bottom + 0.02 - r - 0.3, span + 0.4)
  }
  const zs = list.map((b) => b.z).sort((a, b) => a - b)
  const gap = zs[zs.length - 1] - zs[0] - 3.6
  if (gap > 0.5) {
    mb.box('ext_dark_steel', 0, s.bottom - 0.08, (zs[0] + zs[zs.length - 1]) / 2, 2.4, 0.16, gap + 1.6)
    if (spec.underframe) mb.box('ext_dark_steel', 0, (spec.underframe + s.bottom) / 2, (zs[0] + zs[zs.length - 1]) / 2, 2.5, s.bottom - spec.underframe, gap)
  }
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

/** Body half-width at height y (the straight side of halfProfile, before the roof arc). */
function sideX(s, y) {
  const y0 = s.bottom + s.lowR
  return s.halfW - s.tumble * Math.max(0, Math.min(1, (y - y0) / (s.cant - y0))) ** 2
}

/** Flat paint/seam shapes laid on both body sides: build(side) returns convex [z, y] polygons for that side. */
function sideDecal(mb, group, s, build, lift = 0.012) {
  for (const side of [-1, 1]) {
    for (const poly of build(side)) {
      const ids = poly.map(([z, y]) => mb.vertex([side * (sideX(s, y) + lift), y, z], [side, 0, 0], [z * 0.55, y * 0.55]))
      for (let k = 1; k < ids.length - 1; k++) {
        if (side > 0) mb.tri(group, ids[0], ids[k], ids[k + 1])
        else mb.tri(group, ids[0], ids[k + 1], ids[k])
      }
    }
  }
}

const rect = (z0, z1, y0, y1) => [[z0, y0], [z1, y0], [z1, y1], [z0, y1]]
const frame = (z0, z1, y0, y1, w) => [rect(z0, z1, y0, y0 + w), rect(z0, z1, y1 - w, y1), rect(z0, z0 + w, y0, y1), rect(z1 - w, z1, y0, y1)]

function arcBand(cz, cy, r0, r1, a0, a1, seg) {
  const out = []
  for (let i = 0; i < seg; i++) {
    const p = a0 + ((a1 - a0) * i) / seg
    const q = a0 + ((a1 - a0) * (i + 1)) / seg
    out.push([[cz + r0 * Math.cos(p), cy + r0 * Math.sin(p)], [cz + r1 * Math.cos(p), cy + r1 * Math.sin(p)], [cz + r1 * Math.cos(q), cy + r1 * Math.sin(q)], [cz + r0 * Math.cos(q), cy + r0 * Math.sin(q)]])
  }
  return out
}

/** Door outline: four thin strips round the leaf. */
const doorSeam = (zc, w, y0, y1, t = 0.025) => [rect(zc - w / 2 - t, zc - w / 2, y0, y1), rect(zc + w / 2, zc + w / 2 + t, y0, y1), rect(zc - w / 2, zc + w / 2, y0 - t, y0), rect(zc - w / 2, zc + w / 2, y1, y1 + t)]

/**
 * "inOui" wordmark (SNCF INOUI livery) in strokes, centred at zc with its baseline at y0; k scales the 1.87 m layout.
 * Reads left to right from either side of the car.
 */
function inouiShapes(side, zc, y0, k) {
  const xh = 0.5
  const w = 0.11
  const local = [
    rect(0, w, 0, xh), rect(0, w, xh + 0.08, xh + 0.19),
    rect(0.2, 0.2 + w, 0, xh), ...arcBand(0.41, xh - 0.21, 0.1, 0.21, 0, Math.PI, 10), rect(0.51, 0.62, 0, xh - 0.21),
    ...arcBand(0.88, 0.27, 0.19, 0.31, 0, 2 * Math.PI, 28),
    rect(1.25, 1.36, 0.21, xh), ...arcBand(1.46, 0.21, 0.1, 0.21, Math.PI, 2 * Math.PI, 10), rect(1.56, 1.67, 0, xh),
    rect(1.76, 1.87, 0, xh), rect(1.76, 1.87, xh + 0.08, xh + 0.19)
  ]
  const half = 0.935
  return local.map((poly) => poly.map(([a, b]) => [side > 0 ? zc + (half - a) * k : zc + (a - half) * k, y0 + b * k]))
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
    const nose = {
      top: [[0, 1.37], [0.03, 1.47], [0.11, 1.6], [0.27, 1.76], [0.46, 1.95], [0.72, 2.17], [0.98, 2.41], [1.3, 2.66], [1.62, 2.88], [1.94, 3.08], [2.26, 3.25], [2.59, 3.42], [2.91, 3.56], [3.23, 3.67], [3.55, 3.76], [3.87, 3.85], [4.19, 3.9], [4.77, 3.95]],
      bot: [[0, 1.11], [0.03, 0.79], [0.08, 0.37], [0.21, 0.28], [1.62, 0.26], [3.6, 0.3], [3.9, 0.98]],
      planLen: 1.6,
      planPower: 3,
      tipWidth: 0.05
    }
    const blueLo = [[0.2, 1.8], [1, 2.35], [2, 2.85], [3, 3.05], [4.6, 3.08]]
    const blueHi = [[0.2, 1.94], [1, 2.56], [2, 3.06], [3, 3.36], [4, 3.55], [4.77, 3.62]]
    const greyLo = [[0, 1.42], [0.8, 1.7], [2, 1.88], [3, 1.9]]
    const greyHi = [[0, 9], [1.9, 3.0], [3.2, 2.75], [4.77, 2.62]]
    const powerRegion = (x, y, z, u) => {
      if (u >= 0) {
        const lo = lerpTable(greyLo, u)
        const bl = lerpTable(blueLo, u)
        if (u > 0.15 && y >= bl && y <= lerpTable(blueHi, u)) return 'ext_swiss_red'
        if (y >= lo && y < Math.min(bl, lerpTable(greyHi, u))) {
          if (u < 0.5 && y < lo + 0.16 && Math.abs(x) > 0.45 && Math.abs(x) < 1.1) return 'headlamp_lens'
          return 'ext_slate_dark'
        }
        if (u > 2.2 && inBand(y, stripe.y0, stripe.y1)) return 'ext_swiss_red'
        if (y < 0.75) return 'ext_slate_dark'
        return 'ext_slate'
      }
      if (inBand(y, roofBand.y0, roofBand.y1)) return 'ext_swiss_red'
      if (inBand(y, stripe.y0, stripe.y1)) return 'ext_swiss_red'
      if (inBand(y, win.y0, win.y1) && z > -7.6) return 'ext_slate_dark'
      if (y < 1.02) return 'ext_slate_dark'
      return 'ext_slate'
    }
    return {
      power: { section, z0: -HALF_LEN + 0.1, z1: 9.84, nose, bogies: [{ z: 3.54, axles: 3, spacing: 1.85, r: 0.625 }, { z: -5.6, axles: 3, spacing: 1.85, r: 0.625 }], underframe: 0.42, yFeatures: [win.y0, win.y1, roofBand.y0, roofBand.y1, stripe.y0, stripe.y1, 1.02, 0.75], zFeatures: [-7.6], region: powerRegion, extras: (mb) => { pantograph(mb, 2.9, section.roof); gangway(mb, -HALF_LEN, 2.6); sideDecal(mb, 'ext_slate_dark', section, () => doorSeam(2.19, 0.86, 1.18, 3.28)); sideDecal(mb, 'ext_dark_steel', section, () => [rect(1.62, 1.66, 1.3, 3.0), rect(2.72, 2.76, 1.3, 3.0)], 0.03); sideDecal(mb, 'ext_slate', section, () => [...frame(5.27, 5.99, 2.06, 2.56, 0.06), ...frame(6.05, 6.5, 2.1, 2.5, 0.06)], 0.035) } },
      coach: { section, z0: -HALF_LEN + 0.12, z1: HALF_LEN - 0.12, yFeatures: [win.y0, win.y1, roofBand.y0, roofBand.y1, stripe.y0, stripe.y1, 1.02], zFeatures: [...edges(coachWin, 0.86), -7.6, 7.6], region: coachRegion, extras: (mb) => { gangway(mb, -HALF_LEN, 2.6); gangway(mb, HALF_LEN, 2.6); sideDecal(mb, 'ext_slate_dark', section, () => [...doorSeam(-8.3, 0.86, 1.12, 3.2), ...doorSeam(8.3, 0.86, 1.12, 3.2)]) } }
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
    const nose = {
      top: [[0, 1.89], [0.05, 1.98], [0.16, 2.09], [0.34, 2.21], [0.51, 2.32], [0.69, 2.42], [0.87, 2.51], [1.05, 2.6], [1.22, 2.71], [1.4, 2.83], [1.58, 2.94], [1.75, 3.03], [1.93, 3.13], [2.11, 3.26], [2.29, 3.38], [2.46, 3.47], [2.64, 3.54], [2.99, 3.6], [3.39, 3.79], [4.17, 3.86]],
      bot: [[0, 1.89], [0.02, 1.72], [0.09, 1.63], [0.19, 1.57], [0.35, 1.2], [0.5, 0.45], [2.2, 0.45], [2.6, 0.96]],
      planLen: 2.6,
      planPower: 2.4,
      tipWidth: 0.05
    }
    const blueLo = [[0.45, 2.36], [1.2, 2.88], [2.4, 3.22], [3.2, 3.08], [4.17, 3.0]]
    const screenLo = [[0.45, 2.24], [1.2, 2.5], [2.3, 2.98]]
    const powerRegion = (x, y, z, u) => {
      if (u >= 0) {
        const bl = lerpTable(blueLo, u)
        if (u > 0.4 && y > bl) return 'ext_swiss_red'
        if (inBand(u, 0.5, 2.3) && y > lerpTable(screenLo, u) && Math.abs(x) < 1.3) return 'ext_slate_dark'
        if (inBand(u, 0.3, 0.85) && inBand(y, 2.02, 2.22) && inBand(Math.abs(x), 0.55, 1.2)) return 'headlamp_lens'
        if (y < 1.5 && u > 0.25) return 'ext_slate_dark'
        return 'ext_slate'
      }
      if (y > 3.0) return 'ext_swiss_red'
      if (y < 1.0) return 'ext_slate_dark'
      return 'ext_slate'
    }
    return {
      power: { section, z0: -HALF_LEN + 0.1, z1: 9.84, nose, bogies: [{ z: 6.94, spacing: 3 }, { z: -6.5, spacing: 3 }], underframe: 0.5, yFeatures: [1.0, 1.5, 3.0], zFeatures: [], region: powerRegion, extras: (mb) => { pantograph(mb, -3.0, section.roof); gangway(mb, -HALF_LEN, 2.55); for (let z = -7.8; z < 1.8; z += 0.36) mb.box('ext_slate_dark', 0, section.roof + 0.03, z, 1.6, 0.05, 0.16) } },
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
    const nose = {
      top: [[0, 1.37], [0.02, 1.45], [0.07, 1.57], [0.2, 1.78], [0.36, 1.98], [0.61, 2.25], [1.02, 2.6], [1.43, 2.94], [1.84, 3.26], [2.25, 3.54], [2.66, 3.79], [3.07, 3.99], [3.48, 4.16], [3.89, 4.28]],
      bot: [[0, 1.21], [0.02, 1.21], [0.07, 1.0], [0.2, 0.88], [0.44, 0.81], [1.43, 0.71], [2.6, 0.63], [3.0, 0.92]],
      planLen: 2.6,
      planPower: 2.2,
      tipWidth: 0.05
    }
    const blackLo = [[0, 1.5], [0.5, 1.58], [1.2, 1.66], [2, 1.82], [2.9, 2.2], [3.45, 2.8], [3.8, 3.98], [3.89, 4.3]]
    const cabWindow = (y, u) => inBand(u, 3.75, 4.57) && inBand(y, 2.56, 3.27)
    const powerRegion = (x, y, z, u) => {
      if (u >= 0) {
        if (inBand(u, 0.25, 0.8) && inBand(y, 1.72, 1.9) && inBand(Math.abs(x), 0.5, 1.0)) return 'headlamp_lens'
        if (y > lerpTable(blackLo, u) || cabWindow(y, u)) return 'ext_slate_dark'
        return 'ext_slate'
      }
      if (cabWindow(y, 9.84 - z) && x !== 0) return 'ext_slate_dark'
      if (y < 0.98) return 'ext_slate_dark'
      return 'ext_slate'
    }
    return {
      power: { section, z0: -HALF_LEN + 0.1, z1: 9.84, nose, bogies: [{ z: 6.94, spacing: 3 }, { z: -6.5, spacing: 3 }], underframe: 0.5, yFeatures: [0.98, 2.56, 3.27], zFeatures: [5.27], paintLift: (x, y, z) => 0.62 * smoothstep01((z - 1.2) / 6.6), region: powerRegion, extras: (mb) => { pantograph(mb, -4.2, section.roof); gangway(mb, -HALF_LEN, 3.0); for (let z = -2.0; z < 4.6; z += 0.4) mb.box('ext_slate_dark', 0, section.roof + 0.02, z, 1.4, 0.04, 0.18); sideDecal(mb, 'ext_swiss_red', section, (side) => inouiShapes(side, 3.49, 2.05, 0.72)) } },
      coach: { section, z0: -HALF_LEN + 0.12, z1: HALF_LEN - 0.12, yFeatures: [lower.y0, lower.y1, upper.y0, upper.y1, 0.98], zFeatures: [...edges(coachWin, 1.18), -7.3, 7.3], region: coachRegion, extras: (mb) => { gangway(mb, -HALF_LEN, 3.0); gangway(mb, HALF_LEN, 3.0) } }
    }
  })()
}

export function buildCarMesh(spec) {
  const mb = new MeshBuilder()
  loftBody(mb, spec)
  bogies(mb, spec)
  spec.extras?.(mb)
  return mb
}

/** Power-car meshes for the silhouette fit (tools/asset-studio/passing-fit.mjs). */
export function buildPowerMeshes() {
  return Object.fromEntries(Object.entries(MODELS).map(([id, m]) => [id, buildCarMesh(m.power)]))
}

async function writeCar(io, file, spec) {
  const mb = buildCarMesh(spec)
  const doc = new Document()
  const buffer = doc.createBuffer()
  const scene = doc.createScene()
  const root = doc.createNode(file.replace(/\.glb$/, ''))
  scene.addChild(root)
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array(mb.pos)).setBuffer(buffer)
  const nrm = doc.createAccessor().setType('VEC3').setArray(new Float32Array(mb.nrm)).setBuffer(buffer)
  const uv = doc.createAccessor().setType('VEC2').setArray(new Float32Array(mb.uv)).setBuffer(buffer)
  const lift = spec.paintLift
    ? doc.createAccessor().setType('SCALAR').setArray(Float32Array.from({ length: mb.pos.length / 3 }, (_, i) => spec.paintLift(mb.pos[3 * i], mb.pos[3 * i + 1], mb.pos[3 * i + 2]))).setBuffer(buffer)
    : null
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
    if (lift) prim.setAttribute('_PAINTLIFT', lift)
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
