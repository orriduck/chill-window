import pikeRampsData from './pikeRampsData.json'
import { portlandGeometry as alignment } from './geometry'

const AZIMUTH = 20.321733 * Math.PI / 180
const COS_A = Math.cos(AZIMUTH)
const SIN_A = Math.sin(AZIMUTH)

export interface PikeRampWorldQuad {
  d: number
  yFootMm: number
  /** A deck over the cut or a slab that joins one to its street. */
  deck: boolean
  /** World-space XZ corners: [x0,z0, x1,z1, x2,z2, x3,z3]. */
  poly: readonly [number, number, number, number, number, number, number, number]
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

let cachedQuads: PikeRampWorldQuad[] | null = null

/** World-space XZ footprints of every baked sloped r2-pike-* approach ramp. */
export function pikeRampWorldQuads(): readonly PikeRampWorldQuad[] {
  if (cachedQuads) return cachedQuads
  const origins = new Map<number, { x: number; z: number }>()
  cachedQuads = (pikeRampsData as { d: number; yFootMm: number; quad: number[]; deck?: boolean }[]).map(({ d, yFootMm, quad, deck = false }) => {
    let o = origins.get(d)
    if (!o) {
      const p = alignment.position('west', d)
      o = { x: p.x, z: p.z }
      origins.set(d, o)
    }
    const poly = [0, 0, 0, 0, 0, 0, 0, 0] as [number, number, number, number, number, number, number, number]
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
    for (let i = 0; i < 4; i++) {
      const lx = quad[2 * i], lz = quad[2 * i + 1]
      const wx = o.x + lx * COS_A + lz * SIN_A
      const wz = o.z - lx * SIN_A + lz * COS_A
      poly[2 * i] = wx
      poly[2 * i + 1] = wz
      if (wx < minX) minX = wx
      if (wx > maxX) maxX = wx
      if (wz < minZ) minZ = wz
      if (wz > maxZ) maxZ = wz
    }
    return { d, yFootMm, deck, poly, minX, maxX, minZ, maxZ }
  })
  return cachedQuads
}

function pointInPoly(px: number, pz: number, poly: readonly number[]): boolean {
  let inside = false
  for (let i = 0, j = 3; i < 4; j = i++) {
    const xi = poly[2 * i], zi = poly[2 * i + 1]
    const xj = poly[2 * j], zj = poly[2 * j + 1]
    if (((zi > pz) !== (zj > pz)) && (px < (xj - xi) * (pz - zi) / (zj - zi) + xi)) inside = !inside
  }
  return inside
}

function distPointToSegSq(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az
  const len2 = dx * dx + dz * dz
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2)) : 0
  const ex = ax + dx * t - px, ez = az + dz * t - pz
  return ex * ex + ez * ez
}

function pointInQuadWithPad(px: number, pz: number, q: PikeRampWorldQuad, padM: number): boolean {
  if (px < q.minX - padM || px > q.maxX + padM || pz < q.minZ - padM || pz > q.maxZ + padM) return false
  if (pointInPoly(px, pz, q.poly)) return true
  if (padM <= 0) return false
  const pad2 = padM * padM
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    if (distPointToSegSq(px, pz, q.poly[2 * i], q.poly[2 * i + 1], q.poly[2 * j], q.poly[2 * j + 1]) <= pad2) return true
  }
  return false
}

/** True when a world XZ point falls inside any baked Pike ramp footprint expanded by `padM`. */
export function pointInPikeRamp(wx: number, wz: number, padM = 0): boolean {
  const quads = pikeRampWorldQuads()
  for (let i = 0; i < quads.length; i++) {
    if (pointInQuadWithPad(wx, wz, quads[i], padM)) return true
  }
  return false
}

function segsIntersect(
  ax: number, az: number, bx: number, bz: number,
  cx: number, cz: number, dx: number, dz: number
): boolean {
  const rx = bx - ax, rz = bz - az
  const sx = dx - cx, sz = dz - cz
  const denom = rx * sz - rz * sx
  if (Math.abs(denom) < 1e-9) return false
  const qpx = cx - ax, qpz = cz - az
  const t = (qpx * sz - qpz * sx) / denom
  const u = (qpx * rz - qpz * rx) / denom
  return t >= 0 && t <= 1 && u >= 0 && u <= 1
}

/** True when a world XZ segment crosses or enters any Pike ramp footprint expanded by `padM`. */
export function segmentHitsPikeRamp(ax: number, az: number, bx: number, bz: number, padM = 0): boolean {
  const sMinX = Math.min(ax, bx) - padM, sMaxX = Math.max(ax, bx) + padM
  const sMinZ = Math.min(az, bz) - padM, sMaxZ = Math.max(az, bz) + padM
  const quads = pikeRampWorldQuads()
  for (let i = 0; i < quads.length; i++) {
    const q = quads[i]
    if (sMaxX < q.minX || sMinX > q.maxX || sMaxZ < q.minZ || sMinZ > q.maxZ) continue
    if (pointInQuadWithPad(ax, az, q, padM) || pointInQuadWithPad(bx, bz, q, padM)) return true
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4
      if (segsIntersect(ax, az, bx, bz, q.poly[2 * k], q.poly[2 * k + 1], q.poly[2 * m], q.poly[2 * m + 1])) return true
    }
  }
  return false
}

/** True when a rotated world XZ rectangle (house footprint) overlaps any Pike ramp footprint expanded by `padM`. */
export function boxHitsPikeRamp(
  cx: number, cz: number,
  ux: number, uz: number,
  halfLen: number, halfWid: number,
  padM = 0
): boolean {
  const reach = Math.hypot(halfLen, halfWid) + padM
  const quads = pikeRampWorldQuads()
  const corners: [number, number][] = [
    [cx - ux * halfLen + uz * halfWid, cz - uz * halfLen - ux * halfWid],
    [cx + ux * halfLen + uz * halfWid, cz + uz * halfLen - ux * halfWid],
    [cx + ux * halfLen - uz * halfWid, cz + uz * halfLen + ux * halfWid],
    [cx - ux * halfLen - uz * halfWid, cz - uz * halfLen + ux * halfWid],
  ]
  for (let i = 0; i < quads.length; i++) {
    const q = quads[i]
    if (cx + reach < q.minX || cx - reach > q.maxX || cz + reach < q.minZ || cz - reach > q.maxZ) continue
    if (pointInQuadWithPad(cx, cz, q, padM)) return true
    for (let k = 0; k < 4; k++) {
      if (pointInQuadWithPad(corners[k][0], corners[k][1], q, padM)) return true
    }
    for (let k = 0; k < 4; k++) {
      const a = corners[k], b = corners[(k + 1) % 4]
      for (let e = 0; e < 4; e++) {
        const f = (e + 1) % 4
        if (segsIntersect(a[0], a[1], b[0], b[1], q.poly[2 * e], q.poly[2 * e + 1], q.poly[2 * f], q.poly[2 * f + 1])) return true
      }
    }
    // Check if any ramp corner lies strictly inside the house OBB.
    for (let e = 0; e < 4; e++) {
      const dx = q.poly[2 * e] - cx, dz = q.poly[2 * e + 1] - cz
      const along = Math.abs(dx * ux + dz * uz)
      const across = Math.abs(-dx * uz + dz * ux)
      if (along <= halfLen + padM && across <= halfWid + padM) return true
    }
  }
  return false
}
