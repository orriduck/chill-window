#!/usr/bin/env node
/**
 * Chill Window 2.0 — Deterministic Offline Multi-Species Tree GLB Baker (`bake-trees.mjs`)
 *
 * Generates 5 realistic 2-mesh (`trunk` + `canopy`) tree species GLBs under `public/models/trees/`:
 *   - nordic-spruce.glb  (Alpine Norway Spruce)
 *   - scots-pine.glb     (Coastal Fjord Scots Pine)
 *   - autumn-maple.glb   (Karelia Crimson & Amber Maple)
 *   - silver-birch.glb   (Nordic Silver Birch)
 *   - tundra-pine.glb    (Subarctic Wind-Sculpted Pine)
 *
 * Each GLB references shared external KTX2 PBR foliage & bark textures (`../../textures/foliage/*.ktx2`)
 * and is Meshopt-compressed with zero duplicated image bytes.
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions'
import { dedup, meshopt, prune } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { injectExternalImageUrisIntoGlb } from './optimize-assets.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '../..')
const OUT_DIR = resolve(ROOT, 'public/models/trees')
const FOLIAGE_TEX_DIR = resolve(ROOT, 'public/textures/foliage')

function seededRand(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const vAdd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const vSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const vScale = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
const vLen = (a) => Math.hypot(a[0], a[1], a[2])
const vNorm = (a) => {
  const l = vLen(a)
  return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0]
}
const vCross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]
const vLerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

class MeshBuilder {
  constructor() {
    this.positions = []
    this.normals = []
    this.uvs = []
    this.indices = []
  }

  addVertex(p, n, uv) {
    const idx = this.positions.length / 3
    this.positions.push(p[0], p[1], p[2])
    this.normals.push(n[0], n[1], n[2])
    this.uvs.push(uv[0], uv[1])
    return idx
  }

  addTri(a, b, c) {
    this.indices.push(a, b, c)
  }

  addTube(points, radii, radialSegs = 6, vTileScale = 0.65) {
    const nPts = points.length
    if (nPts < 2) return
    const rings = []
    let prevRight = null
    let accLen = 0
    for (let i = 0; i < nPts; i++) {
      const p = points[i]
      if (i > 0) accLen += vLen(vSub(p, points[i - 1]))
      const tang =
        i === 0
          ? vNorm(vSub(points[1], points[0]))
          : i === nPts - 1
            ? vNorm(vSub(points[i], points[i - 1]))
            : vNorm(vSub(points[i + 1], points[i - 1]))

      let right
      if (!prevRight) {
        const ref = Math.abs(tang[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
        right = vNorm(vCross(tang, ref))
      } else {
        const dot = prevRight[0] * tang[0] + prevRight[1] * tang[1] + prevRight[2] * tang[2]
        right = vNorm([
          prevRight[0] - tang[0] * dot,
          prevRight[1] - tang[1] * dot,
          prevRight[2] - tang[2] * dot
        ])
      }
      const fwd = vNorm(vCross(right, tang))
      prevRight = right

      const r = radii[i]
      const ring = []
      const vCoord = accLen * vTileScale
      for (let s = 0; s <= radialSegs; s++) {
        const ang = (s / radialSegs) * Math.PI * 2
        const ca = Math.cos(ang)
        const sa = Math.sin(ang)
        const n = vNorm([
          right[0] * ca + fwd[0] * sa,
          right[1] * ca + fwd[1] * sa,
          right[2] * ca + fwd[2] * sa
        ])
        ring.push(this.addVertex([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, [s / radialSegs, vCoord]))
      }
      rings.push(ring)
    }

    for (let i = 0; i < nPts - 1; i++) {
      for (let s = 0; s < radialSegs; s++) {
        const a = rings[i][s]
        const b = rings[i][s + 1]
        const c = rings[i + 1][s + 1]
        const d = rings[i + 1][s]
        this.addTri(a, b, c)
        this.addTri(a, c, d)
      }
    }
  }

  addFrondCard(origin, dir, upHint, width, length, archDroop, cupDepth, crownCenter) {
    const fwd = vNorm(dir)
    let right = vCross(fwd, upHint)
    if (vLen(right) < 1e-4) right = vCross(fwd, [1, 0, 0])
    right = vNorm(right)
    const up = vNorm(vCross(right, fwd))

    const grid = []
    for (let row = 0; row <= 2; row++) {
      const t = row / 2
      const vCoord = 1.0 - t
      const droop = -archDroop * t * t + archDroop * 0.25 * t
      const rRow = []
      for (let col = 0; col <= 2; col++) {
        const uCoord = col / 2
        const sx = (uCoord - 0.5) * width
        const cup = -Math.abs(uCoord - 0.5) * 2.0 * cupDepth
        const pos = [
          origin[0] + fwd[0] * (t * length) + right[0] * sx + up[0] * (droop + cup),
          origin[1] + fwd[1] * (t * length) + right[1] * sx + up[1] * (droop + cup),
          origin[2] + fwd[2] * (t * length) + right[2] * sx + up[2] * (droop + cup)
        ]
        const dome = vNorm([
          pos[0] - crownCenter[0],
          (pos[1] - crownCenter[1]) * 0.85 + 2.2,
          pos[2] - crownCenter[2]
        ])
        const n = vNorm(vLerp(up, dome, 0.74))
        rRow.push(this.addVertex(pos, n, [uCoord, vCoord]))
      }
      grid.push(rRow)
    }

    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        const a = grid[r][c]
        const b = grid[r][c + 1]
        const d = grid[r + 1][c]
        const e = grid[r + 1][c + 1]
        this.addTri(a, b, e)
        this.addTri(a, e, d)
      }
    }
  }
}

function buildConiferSpecies(config) {
  const { seed, height, trunkBaseR, crownStartFrac, baseRadius, tiers, boughsPerTier, droopFactor, taperPow, umbrellaPine } = config
  const rand = seededRand(seed)
  const trunk = new MeshBuilder()
  const canopy = new MeshBuilder()
  const crownCenter = [0, height * (umbrellaPine ? 0.68 : 0.52), 0]

  const leanX = (rand() - 0.5) * (umbrellaPine ? 0.65 : 0.34)
  const leanZ = (rand() - 0.5) * (umbrellaPine ? 0.65 : 0.34)
  const trunkPts = []
  const trunkRad = []
  const segs = 9
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const y = -0.40 + t * (height + 0.1)
    const bend = Math.sin(t * Math.PI) * (umbrellaPine ? 0.34 : 0.16)
    trunkPts.push([leanX * t + bend * (rand() - 0.5) * 0.3, y, leanZ * t])
    const flare = i === 0 ? 1.52 : i === 1 ? 1.14 : 1.0
    trunkRad.push(Math.max(0.032, trunkBaseR * Math.pow(1.0 - t * 0.88, 0.88) * flare))
  }
  trunk.addTube(trunkPts, trunkRad, 6, 0.55)

  const sampleTrunk = (frac) => {
    const f = Math.max(0, Math.min(1, frac)) * segs
    const i0 = Math.min(segs - 1, Math.floor(f))
    return vLerp(trunkPts[i0], trunkPts[i0 + 1], f - i0)
  }

  for (let ti = 0; ti < tiers; ti++) {
    const tt = ti / Math.max(1, tiers - 1)
    const hFrac = crownStartFrac + tt * (0.93 - crownStartFrac)
    const origin = sampleTrunk(hFrac)
    const envR = umbrellaPine
      ? baseRadius * (0.76 + 0.34 * Math.sin(tt * Math.PI * 0.85))
      : baseRadius * Math.pow(1.0 - tt * 0.84, taperPow)
    const count = Math.max(5, Math.round(boughsPerTier * (1.0 - tt * 0.28)))
    const baseAngle = ti * 2.39996 + rand() * 0.32

    for (let bi = 0; bi < count; bi++) {
      const ang = baseAngle + (bi / count) * Math.PI * 2 + (rand() - 0.5) * 0.28
      const ca = Math.cos(ang)
      const sa = Math.sin(ang)
      const bLen = envR * (0.86 + rand() * 0.28)
      const slopeDrop = umbrellaPine
        ? (0.14 - tt * 0.10) * bLen
        : -(droopFactor + 0.50 * (1.0 - tt * 0.55)) * bLen

      const p0 = origin
      const p1 = [origin[0] + ca * bLen * 0.55, origin[1] + slopeDrop * 0.52, origin[2] + sa * bLen * 0.55]
      const p2 = [origin[0] + ca * bLen, origin[1] + slopeDrop, origin[2] + sa * bLen]

      if ((umbrellaPine || tt < 0.58) && bi % 2 === 0) {
        const br0 = Math.max(0.028, trunkBaseR * (0.28 - tt * 0.14))
        trunk.addTube([p0, p1, p2], [br0, br0 * 0.54, br0 * 0.22], 4, 0.8)
      }

      const boughDir = vNorm(vSub(p2, p0))
      const frondW = Math.max(1.45, bLen * (1.16 + (1 - tt) * 0.16))
      const frondL = Math.max(1.65, bLen * 1.24)
      const startPt = [origin[0] + ca * 0.08, origin[1] + 0.20, origin[2] + sa * 0.08]
      const tiltRoll = (rand() - 0.5) * 0.34
      const upA = vNorm([Math.sin(tiltRoll) * -sa, Math.cos(tiltRoll), Math.sin(tiltRoll) * ca])
      canopy.addFrondCard(startPt, boughDir, upA, frondW, frondL, bLen * 0.20, frondW * 0.22, crownCenter)

      if (bi % 2 === 0 && bLen > 0.72) {
        const sideSign = (ti + bi) % 2 === 0 ? 1 : -1
        const upB = vNorm([-sa * 0.86 * sideSign, 0.50, ca * 0.86 * sideSign])
        const midPt = [origin[0] + ca * bLen * 0.18, origin[1] + 0.12, origin[2] + sa * bLen * 0.18]
        canopy.addFrondCard(
          midPt,
          vNorm([boughDir[0], boughDir[1] + 0.18, boughDir[2]]),
          upB,
          frondW * 0.88,
          frondL * 0.92,
          bLen * 0.12,
          frondW * 0.12,
          crownCenter
        )
      }
    }
  }

  const apexBase = sampleTrunk(0.84)
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.25
    canopy.addFrondCard(
      apexBase,
      [Math.cos(a) * (umbrellaPine ? 0.35 : 0.14), 1.0, Math.sin(a) * (umbrellaPine ? 0.35 : 0.14)],
      [-Math.sin(a), 0.18, Math.cos(a)],
      umbrellaPine ? 2.4 : 1.78,
      height * 0.24,
      0.08,
      0.16,
      crownCenter
    )
  }

  return { trunk, canopy }
}

function buildBroadleafSpecies(config) {
  const { seed, height, trunkBaseR, forkHeightFrac, primaryLimbs, crownSpread, crownVerticalSpan, leafCardScale, slenderBirch } = config
  const rand = seededRand(seed)
  const trunk = new MeshBuilder()
  const canopy = new MeshBuilder()
  const crownCenter = [0, height * 0.66, 0]

  const curveX = (rand() - 0.5) * (slenderBirch ? 0.64 : 0.42)
  const curveZ = (rand() - 0.5) * (slenderBirch ? 0.64 : 0.42)
  const forkY = height * forkHeightFrac
  const trunkPts = []
  const trunkRad = []
  const tSegs = 6
  for (let i = 0; i <= tSegs; i++) {
    const t = i / tSegs
    trunkPts.push([curveX * t * t, -0.40 + t * (forkY + 0.55), curveZ * t * t])
    const flare = i === 0 ? 1.48 : i === 1 ? 1.12 : 1.0
    trunkRad.push(trunkBaseR * (1.0 - t * 0.34) * flare)
  }
  trunk.addTube(trunkPts, trunkRad, 6, 0.5)

  const forkOrigin = trunkPts[trunkPts.length - 1]
  const forkR = trunkRad[trunkRad.length - 1]
  const clusterAnchors = []

  const leaderTop = [forkOrigin[0] + (rand() - 0.5) * 0.85, height * 0.90, forkOrigin[2] + (rand() - 0.5) * 0.85]
  const leaderMid = vLerp(forkOrigin, leaderTop, 0.52)
  trunk.addTube([forkOrigin, leaderMid, leaderTop], [forkR * 0.72, forkR * 0.44, forkR * 0.16], 5, 0.65)
  clusterAnchors.push({ pos: leaderTop, dir: [0, 1, 0], size: 1.08 })
  clusterAnchors.push({ pos: vLerp(leaderMid, leaderTop, 0.45), dir: [0.3, 0.9, 0.2], size: 0.96 })

  for (let i = 0; i < primaryLimbs; i++) {
    const ang = (i / primaryLimbs) * Math.PI * 2 + (rand() - 0.5) * 0.45
    const ca = Math.cos(ang)
    const sa = Math.sin(ang)
    const p0 = vLerp(trunkPts[Math.max(1, tSegs - 2)], forkOrigin, 0.62 + (i % 3) * 0.16)
    const reach = crownSpread * (0.76 + rand() * 0.34)
    const rise = crownVerticalSpan * (0.58 + rand() * 0.38)
    const p1 = [p0[0] + ca * reach * 0.54, p0[1] + rise * (slenderBirch ? 0.66 : 0.56), p0[2] + sa * reach * 0.54]
    const p2 = [p0[0] + ca * reach, p0[1] + rise * (slenderBirch ? 1.02 : 0.92), p0[2] + sa * reach]
    const limbR = forkR * (0.62 + rand() * 0.14)
    trunk.addTube([p0, p1, p2], [limbR, limbR * 0.58, limbR * 0.22], 5, 0.7)

    const outDir = vNorm(vSub(p2, p1))
    clusterAnchors.push({ pos: p2, dir: outDir, size: 1.04 })
    clusterAnchors.push({ pos: vLerp(p1, p2, 0.48), dir: vNorm([outDir[0], outDir[1] + 0.35, outDir[2]]), size: 0.92 })

    for (const side of [-1, 1]) {
      const subAng = ang + side * (0.48 + rand() * 0.34)
      const subStart = vLerp(p1, p2, 0.38 + rand() * 0.35)
      const subLen = reach * (0.42 + rand() * 0.24)
      const subEnd = [
        subStart[0] + Math.cos(subAng) * subLen,
        subStart[1] + subLen * (0.28 + rand() * 0.46) - (side < 0 ? 0.22 : 0),
        subStart[2] + Math.sin(subAng) * subLen
      ]
      trunk.addTube([subStart, subEnd], [limbR * 0.40, limbR * 0.14], 4, 0.8)
      clusterAnchors.push({ pos: subEnd, dir: vNorm(vSub(subEnd, subStart)), size: 0.92 + rand() * 0.22 })
    }
  }

  clusterAnchors.push({ pos: vLerp(forkOrigin, leaderMid, 0.65), dir: [0, 0.85, 0.2], size: 1.12 })
  for (const anchor of clusterAnchors) {
    const cardsInCluster = slenderBirch ? 4 : 5
    for (let c = 0; c < cardsInCluster; c++) {
      const phi = (c / cardsInCluster) * Math.PI * 2 + rand() * 0.7
      const elev = -0.22 + (c / cardsInCluster) * 0.82 + (rand() - 0.5) * 0.25
      const dir = vNorm([
        anchor.dir[0] * 0.38 + Math.cos(phi) * Math.cos(elev) * 0.86,
        Math.max(-0.22, anchor.dir[1] * 0.32 + Math.sin(elev) * 0.86 + 0.18),
        anchor.dir[2] * 0.38 + Math.sin(phi) * Math.cos(elev) * 0.86
      ])
      const upHint = vNorm([Math.cos(phi + 1.1) * 0.58, 0.74 + (rand() - 0.5) * 0.24, Math.sin(phi + 1.1) * 0.58])
      const cardOrigin = vAdd(anchor.pos, vScale(dir, -0.55 * leafCardScale))
      const w = (2.45 + rand() * 0.72) * leafCardScale * anchor.size
      const l = (2.55 + rand() * 0.72) * leafCardScale * anchor.size
      canopy.addFrondCard(cardOrigin, dir, upHint, w, l, 0.24 * leafCardScale, 0.24 * leafCardScale, crownCenter)
    }
  }

  return { trunk, canopy }
}

function buildWillowSpecies(config) {
  const { seed, height, trunkBaseR, primaryLimbs, crownSpread } = config
  const rand = seededRand(seed)
  const trunk = new MeshBuilder()
  const canopy = new MeshBuilder()
  const crownCenter = [0, height * 0.56, 0]

  // Gnarled leaning riparian willow trunk forking low above the riverbank
  const leanX = (rand() - 0.5) * 0.95
  const leanZ = (rand() - 0.5) * 0.95
  const forkY = height * 0.28
  const trunkPts = []
  const trunkRad = []
  for (let i = 0; i <= 6; i++) {
    const t = i / 6
    trunkPts.push([leanX * t * t, -0.45 + t * (forkY + 0.55), leanZ * t * t])
    const flare = i === 0 ? 1.55 : i === 1 ? 1.18 : 1.0
    trunkRad.push(trunkBaseR * (1.0 - t * 0.28) * flare)
  }
  trunk.addTube(trunkPts, trunkRad, 6, 0.55)

  const forkOrigin = trunkPts[trunkPts.length - 1]
  const forkR = trunkRad[trunkRad.length - 1]

  // Arching primary weeping limbs + cascading downward willow leaf curtains!
  for (let i = 0; i < primaryLimbs; i++) {
    const ang = (i / primaryLimbs) * Math.PI * 2 + (rand() - 0.5) * 0.35
    const ca = Math.cos(ang)
    const sa = Math.sin(ang)
    const reach = crownSpread * (0.82 + rand() * 0.34)
    const peakY = height * (0.68 + rand() * 0.22)
    const p0 = vLerp(trunkPts[4], forkOrigin, 0.72)
    const p1 = [p0[0] + ca * reach * 0.48, peakY, p0[2] + sa * reach * 0.48]
    const p2 = [p0[0] + ca * reach * 0.96, peakY - 0.85, p0[2] + sa * reach * 0.96]
    const limbR = forkR * (0.58 + rand() * 0.14)
    trunk.addTube([p0, p1, p2], [limbR, limbR * 0.54, limbR * 0.18], 5, 0.65)

    // Hang 3 cascading drooping weeping-willow foliage curtain sprays from each arching limb!
    for (const frac of [0.50, 0.78, 1.0]) {
      const anchor = frac < 0.65 ? vLerp(p0, p1, 0.75) : vLerp(p1, p2, (frac - 0.5) * 2.0)
      for (let d = 0; d < 2; d++) {
        const subAng = ang + (d === 0 ? -0.42 : 0.42) + (rand() - 0.5) * 0.25
        const drapeDir = vNorm([Math.cos(subAng) * 0.34, -0.92, Math.sin(subAng) * 0.34])
        const upHint = vNorm([Math.cos(subAng + 1.57), 0.18, Math.sin(subAng + 1.57)])
        const w = 1.95 + rand() * 0.65
        const l = 3.45 + rand() * 1.15
        canopy.addFrondCard(
          [anchor[0], anchor[1] + 0.35, anchor[2]],
          drapeDir,
          upHint,
          w,
          l,
          0.32,
          0.18,
          crownCenter
        )
      }
    }
  }

  // Lush rounded willow dome crown cap filling top silhouette smoothly
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    const dir = vNorm([Math.cos(a) * 0.82, 0.34, Math.sin(a) * 0.82])
    canopy.addFrondCard(
      [forkOrigin[0], height * 0.76, forkOrigin[2]],
      dir,
      [0, 1, 0],
      2.85,
      3.10,
      0.95,
      0.26,
      crownCenter
    )
  }

  return { trunk, canopy }
}

const SPECIES_SPECS = [
  {
    id: 'nordic-spruce',
    foliagePrefix: 'foliage_conifer',
    barkPrefix: 'bark_conifer',
    build: () =>
      buildConiferSpecies({
        seed: 1101,
        height: 13.4,
        trunkBaseR: 0.28,
        crownStartFrac: 0.12,
        baseRadius: 3.05,
        tiers: 13,
        boughsPerTier: 7,
        droopFactor: 0.34,
        taperPow: 0.92,
        umbrellaPine: false
      })
  },
  {
    id: 'scots-pine',
    foliagePrefix: 'foliage_conifer',
    barkPrefix: 'bark_conifer',
    build: () =>
      buildConiferSpecies({
        seed: 1502,
        height: 12.2,
        trunkBaseR: 0.30,
        crownStartFrac: 0.42,
        baseRadius: 3.15,
        tiers: 8,
        boughsPerTier: 6,
        droopFactor: 0.12,
        taperPow: 0.75,
        umbrellaPine: true
      })
  },
  {
    id: 'autumn-maple',
    foliagePrefix: 'foliage_maple',
    barkPrefix: 'bark_maple',
    build: () =>
      buildBroadleafSpecies({
        seed: 2203,
        height: 11.8,
        trunkBaseR: 0.32,
        forkHeightFrac: 0.34,
        primaryLimbs: 6,
        crownSpread: 3.45,
        crownVerticalSpan: 5.4,
        leafCardScale: 1.06,
        slenderBirch: false
      })
  },
  {
    id: 'silver-birch',
    foliagePrefix: 'foliage_birch',
    barkPrefix: 'bark_birch',
    build: () =>
      buildBroadleafSpecies({
        seed: 3304,
        height: 11.4,
        trunkBaseR: 0.21,
        forkHeightFrac: 0.38,
        primaryLimbs: 5,
        crownSpread: 2.85,
        crownVerticalSpan: 5.2,
        leafCardScale: 0.96,
        slenderBirch: true
      })
  },
  {
    id: 'tundra-pine',
    foliagePrefix: 'foliage_conifer',
    barkPrefix: 'bark_conifer',
    build: () =>
      buildConiferSpecies({
        seed: 4405,
        height: 9.8,
        trunkBaseR: 0.25,
        crownStartFrac: 0.16,
        baseRadius: 2.55,
        tiers: 10,
        boughsPerTier: 6,
        droopFactor: 0.28,
        taperPow: 0.98,
        umbrellaPine: false
      })
  },
  {
    id: 'riparian-willow',
    foliagePrefix: 'foliage_birch',
    barkPrefix: 'bark_maple',
    build: () =>
      buildWillowSpecies({
        seed: 5506,
        height: 11.2,
        trunkBaseR: 0.36,
        primaryLimbs: 7,
        crownSpread: 4.15
      })
  }
]

async function exportTreeGlb(spec, io) {
  const { trunk, canopy } = spec.build()
  const doc = new Document()
  const buf = doc.createBuffer('tree_buf')
  doc.createExtension(KHRTextureBasisu).setRequired(false)

  const makeExtTex = (filename) => {
    const diskPath = join(FOLIAGE_TEX_DIR, filename)
    if (!existsSync(diskPath)) {
      throw new Error(`Missing foliage texture ${diskPath}`)
    }
    return doc
      .createTexture(filename.replace(/\.ktx2$/, ''))
      .setMimeType('image/ktx2')
      .setExtras({ externalUri: `../../textures/foliage/${filename}` })
  }

  const barkMat = doc
    .createMaterial(`${spec.id}_bark`)
    .setBaseColorTexture(makeExtTex(`${spec.barkPrefix}_albedo.ktx2`))
    .setNormalTexture(makeExtTex(`${spec.barkPrefix}_normal.ktx2`))
    .setRoughnessFactor(0.90)
    .setMetallicFactor(0.02)

  const canopyMat = doc
    .createMaterial(`${spec.id}_canopy`)
    .setBaseColorTexture(makeExtTex(`${spec.foliagePrefix}_albedo.ktx2`))
    .setNormalTexture(makeExtTex(`${spec.foliagePrefix}_normal.ktx2`))
    .setMetallicRoughnessTexture(makeExtTex(`${spec.foliagePrefix}_roughness.ktx2`))
    .setRoughnessFactor(0.76)
    .setMetallicFactor(0.0)
    .setDoubleSided(true)
    .setAlphaMode('MASK')
    .setAlphaCutoff(0.40)

  const makeMesh = (name, builder, material) => {
    const prim = doc
      .createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(builder.positions)).setBuffer(buf))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(builder.normals)).setBuffer(buf))
      .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(builder.uvs)).setBuffer(buf))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(builder.indices)).setBuffer(buf))
      .setMaterial(material)
    return doc.createMesh(name).addPrimitive(prim)
  }

  const scene = doc.createScene(spec.id)
  scene.addChild(doc.createNode('trunk').setMesh(makeMesh('trunk', trunk, barkMat)))
  scene.addChild(doc.createNode('canopy').setMesh(makeMesh('canopy', canopy, canopyMat)))

  await doc.transform(
    dedup({ textures: false }),
    prune({ keepLeaves: true, keepAttributes: true, keepExtras: true }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' })
  )

  const rawGlb = await io.writeBinary(doc)
  const finalGlb = injectExternalImageUrisIntoGlb(rawGlb)
  writeFileSync(join(OUT_DIR, `${spec.id}.glb`), finalGlb)

  return {
    id: spec.id,
    bytes: finalGlb.byteLength,
    trunkTris: Math.floor(trunk.indices.length / 3),
    canopyTris: Math.floor(canopy.indices.length / 3)
  }
}

async function main() {
  await MeshoptDecoder.ready
  await MeshoptEncoder.ready
  mkdirSync(OUT_DIR, { recursive: true })

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'meshopt.encoder': MeshoptEncoder
    })

  let totalBytes = 0
  console.log('Baking 5 multi-species 2-mesh tree GLBs (Meshopt + external WebP foliage PBR)...')
  for (const spec of SPECIES_SPECS) {
    const res = await exportTreeGlb(spec, io)
    totalBytes += res.bytes
    console.log(
      `  [tree] ${(res.id + '.glb').padEnd(22)} ${(res.bytes / 1024).toFixed(1).padStart(6)} KB | trunk=${String(res.trunkTris).padStart(4)} tris, canopy=${String(res.canopyTris).padStart(4)} tris`
    )
  }
  console.log(`\nBaked 5 tree GLBs total: ${(totalBytes / 1024).toFixed(1)} KB`)
}

main().catch((err) => {
  console.error('[bake-trees ERROR]', err)
  process.exit(1)
})
