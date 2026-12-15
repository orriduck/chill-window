import * as THREE from 'three/webgpu'

type V3 = [number, number, number]

interface Acc {
  positions: number[]
  normals: number[]
  uvs: number[]
  indices: number[]
}

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function norm(x: number, y: number, z: number): V3 {
  const l = Math.hypot(x, y, z)
  return l > 1e-6 ? [x / l, y / l, z / l] : [0, 1, 0]
}

function toGeometry(acc: Acc): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uvs, 2))
  g.setIndex(acc.indices)
  return g
}

function crownNormal(p: V3, face: V3, crown: V3, faceWeight: number): V3 {
  const d = norm(p[0] - crown[0], (p[1] - crown[1]) * 0.7 + 1.2, p[2] - crown[2])
  return norm(face[0] * faceWeight + d[0], face[1] * faceWeight + d[1], face[2] * faceWeight + d[2])
}

/**
 * One hanging willow strand: a narrow ribbon that leaves the crown edge, arcs outward a little and
 * falls almost straight down. V tiles along the length so the leaf texture keeps its scale.
 */
function pushStrand(
  acc: Acc,
  top: V3,
  azimuth: number,
  length: number,
  outward: number,
  widthTop: number,
  widthBottom: number,
  crown: V3,
  rows: number,
  uSpan = 2,
  uOffset = 0
): void {
  const ox = Math.cos(azimuth)
  const oz = Math.sin(azimuth)
  const rx = -oz
  const rz = ox
  const face: V3 = [ox, 0.15, oz]
  const base = acc.positions.length / 3
  for (let i = 0; i <= rows; i++) {
    const t = i / rows
    const out = outward * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5)
    const cx = top[0] + ox * out
    const cy = top[1] + 0.25 * outward * Math.sin(t * Math.PI) - t * length
    const cz = top[2] + oz * out
    const hw = (widthTop + (widthBottom - widthTop) * t) * 0.5
    const v = 1 - t
    for (const side of [-1, 1]) {
      const p: V3 = [cx + rx * hw * side, cy, cz + rz * hw * side]
      acc.positions.push(p[0], p[1], p[2])
      const n = crownNormal(p, face, crown, 0.6)
      acc.normals.push(n[0], n[1], n[2])
      acc.uvs.push(uOffset + (side < 0 ? 0 : uSpan), v)
    }
  }
  for (let i = 0; i < rows; i++) {
    const a = base + i * 2
    acc.indices.push(a, a + 1, a + 3, a, a + 3, a + 2)
  }
}

function pushTube(acc: Acc, pts: V3[], radii: number[], segs: number): void {
  const rings: number[][] = []
  let prevRight: V3 | null = null
  let len = 0
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    if (i > 0) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2])
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const tg = norm(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    let right: V3
    if (!prevRight) {
      const ref: V3 = Math.abs(tg[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
      right = norm(tg[1] * ref[2] - tg[2] * ref[1], tg[2] * ref[0] - tg[0] * ref[2], tg[0] * ref[1] - tg[1] * ref[0])
    } else {
      const d = prevRight[0] * tg[0] + prevRight[1] * tg[1] + prevRight[2] * tg[2]
      right = norm(prevRight[0] - tg[0] * d, prevRight[1] - tg[1] * d, prevRight[2] - tg[2] * d)
    }
    prevRight = right
    const fwd = norm(right[1] * tg[2] - right[2] * tg[1], right[2] * tg[0] - right[0] * tg[2], right[0] * tg[1] - right[1] * tg[0])
    const ring: number[] = []
    for (let s = 0; s <= segs; s++) {
      const ang = (s / segs) * Math.PI * 2
      const n = norm(
        right[0] * Math.cos(ang) + fwd[0] * Math.sin(ang),
        right[1] * Math.cos(ang) + fwd[1] * Math.sin(ang),
        right[2] * Math.cos(ang) + fwd[2] * Math.sin(ang)
      )
      ring.push(acc.positions.length / 3)
      acc.positions.push(p[0] + n[0] * radii[i], p[1] + n[1] * radii[i], p[2] + n[2] * radii[i])
      acc.normals.push(n[0], n[1], n[2])
      acc.uvs.push(s / segs, len * 0.55)
    }
    rings.push(ring)
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let s = 0; s < segs; s++) {
      const a = rings[i][s]
      const b = rings[i][s + 1]
      const c = rings[i + 1][s + 1]
      const d = rings[i + 1][s]
      acc.indices.push(a, b, c, a, c, d)
    }
  }
}

export interface WeepingWillowShape {
  heightM: number
  radiusM: number
}

/** Near-tier weeping willow (Salix babylonica): short leaning trunk, hidden arching limbs, a soft dome and a curtain of hanging strands. */
export function buildWeepingWillowNear(shape: WeepingWillowShape, seed = 7707): { trunk: THREE.BufferGeometry; canopy: THREE.BufferGeometry } {
  const rand = rng(seed)
  const h = shape.heightM
  const r = shape.radiusM
  const crown: V3 = [0, h * 0.62, 0]
  const trunk: Acc = { positions: [], normals: [], uvs: [], indices: [] }
  const canopy: Acc = { positions: [], normals: [], uvs: [], indices: [] }

  const lean: V3 = [(rand() - 0.5) * 0.9, 0, (rand() - 0.5) * 0.9]
  const forkY = h * 0.3
  const tPts: V3[] = []
  const tRad: number[] = []
  for (let i = 0; i <= 5; i++) {
    const t = i / 5
    tPts.push([lean[0] * t * t, -0.4 + t * (forkY + 0.4), lean[2] * t * t])
    tRad.push(0.34 * (1 - t * 0.3) * (i === 0 ? 1.45 : 1))
  }
  pushTube(trunk, tPts, tRad, 7)
  const fork = tPts[tPts.length - 1]

  const limbs = 6
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + (rand() - 0.5) * 0.5
    const reach = r * (0.5 + rand() * 0.14)
    const peak = h * (0.74 + rand() * 0.06)
    const pts: V3[] = []
    for (let k = 0; k <= 6; k++) {
      const t = k / 6
      const rad = reach * Math.sin(t * Math.PI * 0.5)
      const rise = Math.sin(Math.min(1, t * 1.45) * Math.PI * 0.5)
      const droop = Math.max(0, t - 0.7) * h * 0.32
      pts.push([fork[0] + Math.cos(a) * rad, fork[1] + (peak - fork[1]) * rise - droop, fork[2] + Math.sin(a) * rad])
    }
    pushTube(trunk, pts, [0.19, 0.15, 0.11, 0.08, 0.055, 0.035, 0.02], 5)
  }

  const domes = 13
  for (let i = 0; i < domes; i++) {
    const a = (i / domes) * Math.PI * 2 + (rand() - 0.5) * 0.45
    const rad = r * (0.06 + rand() * 0.2)
    const topY = h * (0.84 + rand() * 0.13)
    pushStrand(
      canopy,
      [Math.cos(a) * rad + fork[0] * 0.5, topY, Math.sin(a) * rad + fork[2] * 0.5],
      a,
      h * (0.26 + rand() * 0.14),
      r * (0.5 + rand() * 0.16),
      0.6 + rand() * 0.3,
      1.8 + rand() * 0.6,
      crown,
      5,
      1.6,
      rand() * 4
    )
  }

  const strands = 60
  for (let i = 0; i < strands; i++) {
    const a = (i / strands) * Math.PI * 2 + (rand() - 0.5) * 0.14
    const ring = i % 3
    const rad = r * (ring === 0 ? 0.8 : ring === 1 ? 0.62 : 0.42) * (0.88 + rand() * 0.24)
    const topY = h * (ring === 0 ? 0.72 : ring === 1 ? 0.82 : 0.88) + (rand() - 0.5) * 0.6
    const hem = ring === 0 ? 0.08 + 0.34 * Math.pow(rand(), 1.6) : ring === 1 ? 0.26 + 0.3 * rand() : 0.42 + 0.22 * rand()
    const bottomY = h * hem
    pushStrand(
      canopy,
      [Math.cos(a) * rad + fork[0] * 0.4, topY, Math.sin(a) * rad + fork[2] * 0.4],
      a,
      topY - bottomY,
      r * (0.12 + rand() * 0.1),
      0.95 + rand() * 0.4,
      0.4 + rand() * 0.25,
      crown,
      5,
      1.2,
      rand() * 4
    )
  }
  return { trunk: toGeometry(trunk), canopy: toGeometry(canopy) }
}

/** Mid-tier willow: a dome plus a ring of wide curtain cards, no limbs. */
export function buildWeepingWillowMid(shape: WeepingWillowShape, seed = 7717): THREE.BufferGeometry {
  const rand = rng(seed)
  const h = shape.heightM
  const r = shape.radiusM
  const crown: V3 = [0, h * 0.62, 0]
  const acc: Acc = { positions: [], normals: [], uvs: [], indices: [] }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (rand() - 0.5) * 0.3
    pushStrand(acc, [Math.cos(a) * r * 0.1, h * (0.9 + rand() * 0.06), Math.sin(a) * r * 0.1], a, h * 0.34, r * 0.6, r * 0.22, r * 0.8, crown, 3, 2, rand() * 4)
  }
  const n = 12
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.2
    const rad = r * (i % 2 === 0 ? 0.72 : 0.5)
    const topY = h * (i % 2 === 0 ? 0.76 : 0.86)
    const bottomY = h * (i % 2 === 0 ? 0.1 + 0.3 * Math.pow(rand(), 1.5) : 0.3 + 0.25 * rand())
    pushStrand(acc, [Math.cos(a) * rad, topY, Math.sin(a) * rad], a, topY - bottomY, r * 0.2, r * 0.75, r * 0.32, crown, 2, 3, rand() * 4)
  }
  return toGeometry(acc)
}

/**
 * Willow leaf map: thin hanging twigs, each with small narrow leaves, ending at uneven heights so the
 * curtain has a ragged hem. Tiles in U; V runs from the strand top (1) to its tip (0). White-ish so the
 * canopy material tints it. `null` outside the browser.
 */
export function buildWeepingWillowLeafTexture(width = 256, height = 512): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const rand = rng(90210)
  ctx.clearRect(0, 0, width, height)
  ctx.lineCap = 'round'
  const twigs = 24
  let x = rand() * width
  for (let i = 0; i < twigs; i++) {
    x += (width / twigs) * (0.25 + rand() * 1.5)
    const x0 = x % width
    const startY = rand() < 0.5 ? rand() * height * 0.22 : -4
    const endY = height * (0.45 + 0.55 * Math.pow(rand(), 0.7))
    const sway = (rand() - 0.5) * width * 0.06
    const phase = rand() * Math.PI * 2
    const xAt = (y: number): number => x0 + sway * ((y - startY) / height) + Math.sin(phase + y * 0.018) * 2.2
    for (const wrap of [-width, 0, width]) {
      const stemLuma = 150 + Math.floor(rand() * 30)
      ctx.strokeStyle = `rgb(${stemLuma}, ${Math.floor(stemLuma * 0.94)}, ${Math.floor(stemLuma * 0.7)})`
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.moveTo(xAt(startY) + wrap, startY)
      for (let y = startY; y <= endY; y += 8) ctx.lineTo(xAt(y) + wrap, y)
      ctx.stroke()
      let side = rand() < 0.5 ? -1 : 1
      for (let y = startY + 4; y < endY; y += 4.5 + rand() * 3) {
        const tipFade = 1 - Math.max(0, (y - (endY - 40)) / 40) * 0.55
        const len = (8 + rand() * 7) * tipFade
        const w = 1.5 + rand() * 0.9
        const ang = side * (0.32 + rand() * 0.35)
        const luma = 200 + Math.floor(rand() * 55)
        ctx.fillStyle = `rgb(${luma}, ${luma}, ${Math.floor(luma * 0.8)})`
        ctx.save()
        ctx.translate(xAt(y) + wrap, y)
        ctx.rotate(ang)
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.quadraticCurveTo(w, len * 0.45, 0, len)
        ctx.quadraticCurveTo(-w, len * 0.45, 0, 0)
        ctx.fill()
        ctx.restore()
        side = -side
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}
