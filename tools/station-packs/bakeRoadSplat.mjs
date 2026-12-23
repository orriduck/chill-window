// Offline Road Stage B2 baker: rasterizes 2–10.5 km corridor roads into a compact 4-bit grayscale SDF PNG
// (`roads.png`) in the station's track-local `(along, left)` frame, masking out live rail ballast & yard footprints
// so distant corridor roads conform 100% to Ring 1 / Ring 2 terrain with zero floating, clipping, or z-fighting.

import { deflateSync, inflateSync } from 'node:zlib'

/** Start rasterizing 25 m inside the 2 km 3D vector boundary so the splat tucks cleanly under opaque 3D ribbons. */
export const ROAD_SPLAT_INNER_RADIUS_M = 1_975
/** Strict zero-fill core inside the inner radius so splat edges never bleed near the 0–2 km seam. */
export const ROAD_SPLAT_CORE_ZERO_M = 1_965
/** Maximum texture dimension (pixels) along the corridor's longer axis (<= 16 MB RGBA8 GPU VRAM). */
export const ROAD_SPLAT_MAX_DIM = 2_048
/** Minimum texture dimension (pixels) along the shorter axis. */
export const ROAD_SPLAT_MIN_DIM = 256
/** Padding (metres) around the clipped corridor road bounding box so UV clamping never smears an edge road. */
export const ROAD_SPLAT_BBOX_PAD_M = 32
/** Highest OSM road class included in the outer corridor splat (0..7 = motorway..service; omits sub-pixel paths). */
export const ROAD_SPLAT_MAX_CLS = 7
/** Interior SDF saturation depth (metres inside road edge -> reaches 1.0 on wide motorways/arterials). */
export const ROAD_SPLAT_INSIDE_M = 8.0
/** Extra clearance (metres) around kit.rails outside 1960 m to keep parallel yard spurs clear of splat asphalt. */
const KIT_RAIL_MASK_HALF_M = 4.5

/** Fallback road half-widths (metres) for legacy v1 rows without an explicit half-width column. */
const DEFAULT_HALF_WIDTH_M = [10, 8, 6.5, 5.2, 4.2, 3.5, 3.2, 2.2, 2.5, 1.5, 1.2]

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

const CRC_TABLE = new Uint32Array(256)
for (let n = 0; n < 256; n++) {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  CRC_TABLE[n] = c >>> 0
}

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

/**
 * Deterministic pure-Node 4-bit grayscale PNG encoder (`colorType = 0`, `bitDepth = 4`, filter `None`).
 * Browser `createImageBitmap()` expands each 4-bit nibble `[0..15]` linearly to `[0, 17, ..., 255]`,
 * and `None` filtering avoids nibble-boundary carry entropy so sparse corridor SDFs compress to ~20–55 KB.
 */
export function encodeGray4Png(w, h, data4) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    throw new Error(`invalid PNG dimensions ${w}x${h}`)
  }
  if (data4.length !== w * h) {
    throw new Error(`data4 length ${data4.length} !== ${w * h}`)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 4 // 4-bit depth
  ihdr[9] = 0 // grayscale
  const rowBytes = Math.ceil(w / 2)
  const raw = Buffer.alloc((rowBytes + 1) * h)
  for (let y = 0; y < h; y++) {
    const dstOff = y * (rowBytes + 1)
    raw[dstOff] = 0 // None filter
    const rowBase = y * w
    for (let x = 0; x < rowBytes; x++) {
      const p0 = data4[rowBase + x * 2] & 0x0f
      const p1 = x * 2 + 1 < w ? data4[rowBase + x * 2 + 1] & 0x0f : 0
      raw[dstOff + 1 + x] = (p0 << 4) | p1
    }
  }
  const idat = deflateSync(raw, { level: 9 })
  return Buffer.concat([PNG_SIG, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))])
}

/** Minimal 4-bit grayscale PNG decoder (filter None) for deterministic verification and unit tests. */
export function decodeGray4Png(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('not a valid PNG')
  }
  let off = 8
  let w = 0
  let h = 0
  let bitDepth = 0
  let colorType = 0
  const idatParts = []
  while (off + 12 <= buf.length) {
    const len = buf.readUInt32BE(off)
    const type = buf.toString('ascii', off + 4, off + 8)
    const payload = buf.subarray(off + 8, off + 8 + len)
    off += 12 + len
    if (type === 'IHDR') {
      w = payload.readUInt32BE(0)
      h = payload.readUInt32BE(4)
      bitDepth = payload[8]
      colorType = payload[9]
    } else if (type === 'IDAT') {
      idatParts.push(payload)
    } else if (type === 'IEND') {
      break
    }
  }
  if (bitDepth !== 4 || colorType !== 0) {
    throw new Error(`expected 4-bit grayscale PNG, got depth=${bitDepth} colorType=${colorType}`)
  }
  const raw = inflateSync(Buffer.concat(idatParts))
  const rowBytes = Math.ceil(w / 2)
  const data = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    const srcOff = y * (rowBytes + 1)
    if (raw[srcOff] !== 0) throw new Error(`unsupported PNG filter ${raw[srcOff]} on row ${y}`)
    const rowBase = y * w
    for (let x = 0; x < rowBytes; x++) {
      const byte = raw[srcOff + 1 + x]
      data[rowBase + x * 2] = (byte >> 4) & 0x0f
      if (x * 2 + 1 < w) data[rowBase + x * 2 + 1] = byte & 0x0f
    }
  }
  return { w, h, data }
}

/** Decodes v1/v2 kit road header fields identically to `StationKitGeometry.decodeKitRoad`. */
function decodeRoadHeader(row) {
  const cls = row[0] ?? 5
  const isV2 = row.length % 2 === 1
  if (!isV2) {
    return { cls, layer: 0, halfWidthM: DEFAULT_HALF_WIDTH_M[cls] ?? 3.5, coordOffset: 2 }
  }
  const flags = row[1] ?? 0
  const encLayer = (flags >> 2) & 7
  const layer = encLayer >= 4 ? encLayer - 8 : encLayer
  const halfWidthM = Math.max(0.8, (row[2] ?? 35) / 10)
  return { cls, layer, halfWidthM, coordOffset: 3 }
}

/** Clips a polyline to sub-polylines lying at or beyond `minRadiusM` from the station origin. */
function clipOutsideRadius(pts, minRadiusM) {
  if (pts.length < 2) return []
  const r2 = minRadiusM * minRadiusM
  let anyOut = false
  let anyIn = false
  for (const [a, l] of pts) {
    if (a * a + l * l > r2) anyOut = true
    else anyIn = true
  }
  if (!anyOut) return []
  if (!anyIn) return [pts]

  const out = []
  let cur = []
  const circleCross = (p0, p1) => {
    const dx = p1[0] - p0[0]
    const dy = p1[1] - p0[1]
    const a = dx * dx + dy * dy
    if (a < 1e-9) return []
    const b = 2 * (p0[0] * dx + p0[1] * dy)
    const c = p0[0] * p0[0] + p0[1] * p0[1] - r2
    const disc = b * b - 4 * a * c
    if (disc < 0) return []
    const s = Math.sqrt(disc)
    const ts = []
    for (const t of [(-b - s) / (2 * a), (-b + s) / (2 * a)]) {
      if (t > 1e-5 && t < 1 - 1e-5) ts.push(t)
    }
    ts.sort((u, v) => u - v)
    return ts
  }

  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = pts[i]
    const p1 = pts[i + 1]
    const ts = [0, ...circleCross(p0, p1), 1]
    for (let k = 0; k + 1 < ts.length; k++) {
      const tm = (ts[k] + ts[k + 1]) * 0.5
      const mx = p0[0] + (p1[0] - p0[0]) * tm
      const my = p0[1] + (p1[1] - p0[1]) * tm
      if (mx * mx + my * my >= r2) {
        const q0 = [p0[0] + (p1[0] - p0[0]) * ts[k], p0[1] + (p1[1] - p0[1]) * ts[k]]
        const q1 = [p0[0] + (p1[0] - p0[0]) * ts[k + 1], p0[1] + (p1[1] - p0[1]) * ts[k + 1]]
        if (!cur.length) cur.push(q0)
        else {
          const prev = cur[cur.length - 1]
          if (Math.hypot(q0[0] - prev[0], q0[1] - prev[1]) > 0.05) cur.push(q0)
        }
        cur.push(q1)
      } else if (cur.length >= 2) {
        out.push(cur)
        cur = []
      } else {
        cur = []
      }
    }
  }
  if (cur.length >= 2) out.push(cur)
  return out
}

const STRIP_STEP_M = 15

/** The parts of a road that the open line does not draw as a model. */
function outsideStrip(poly, modelled, { fx, fz, lx, lz }) {
  const out = []
  let run = []
  const close = () => { if (run.length > 1) out.push(run); run = [] }
  poly.forEach(([a, l], i) => {
    const [b, m] = poly[i + 1] ?? [a, l], n = i + 1 < poly.length ? Math.max(1, Math.ceil(Math.hypot(b - a, m - l) / STRIP_STEP_M)) : 1
    for (let k = 0; k < n; k++) {
      const p = [a + ((b - a) * k) / n, l + ((m - l) * k) / n]
      if (modelled(fx * p[0] + lx * p[1], fz * p[0] + lz * p[1])) close()
      else run.push(p)
    }
  })
  close()
  return out
}

/** A road that runs beside the track is cut by the rail mask: what is left of it in pieces shorter than this goes too. */
const ROAD_PATCH_MIN_M = 150
const ROAD_EDGE_V4 = 8

/** `joined(x, y)` keeps the short piece that goes on as a road of the kit. */
function dropPatches(data4, w, h, minPx, joined) {
  const seen = new Uint8Array(w * h)
  for (let start = 0; start < data4.length; start++) {
    if (data4[start] < ROAD_EDGE_V4 || seen[start]) continue
    const patch = [start]
    seen[start] = 1
    let x0 = w, x1 = 0, y0 = h, y1 = 0
    for (let k = 0; k < patch.length; k++) {
      const x = patch[k] % w, y = (patch[k] - x) / w
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy, n = ny * w + nx
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || data4[n] < ROAD_EDGE_V4 || seen[n]) continue
          seen[n] = 1
          patch.push(n)
        }
    }
    if (Math.hypot(x1 - x0, y1 - y0) >= minPx || patch.some((i) => joined(i % w, Math.floor(i / w)))) continue
    for (const i of patch)
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const x = (i % w) + dx, y = Math.floor(i / w) + dy
          if (x >= 0 && y >= 0 && x < w && y < h && !seen[y * w + x]) data4[y * w + x] = 0
        }
    for (const i of patch) data4[i] = 0
  }
}

/**
 * Rasterizes `2–10.5 km` corridor roads from `kit.roads` into a compact 4-bit grayscale SDF PNG (`roads.png`).
 * `modelled(x, z)` leaves out the roads that the open line draws as models.
 * Returns `null` when the station has no corridor reach (`kit.rM <= 2000`) or zero qualifying outer road segments.
 *
 * SDF nibble convention (`val ∈ [0..15]`, normalized to `[0..1]` on GPU):
 * - `0`: outside corridor road / masked rail ballast
 * - `1..7`: road verge / compacted embankment shoulder (`0 < sd < shoulderM`)
 * - `~7.5` (`0.50` in shader): exact asphalt carriageway edge (`sd = 0`)
 * - `8..15`: inside carriageway (`sd <= 0`; wide motorways/arterials reach `15`)
 */
export function bakeRoadSplat({ kit, placer, ex, modelled = null, maxDim = ROAD_SPLAT_MAX_DIM }) {
  const reachM = kit?.rM ?? 0
  if (reachM <= 2_000 || !Array.isArray(kit?.roads) || kit.roads.length === 0) return null

  const segs = []
  let minA = Infinity
  let maxA = -Infinity
  let minL = Infinity
  let maxL = -Infinity

  for (const row of kit.roads) {
    const dec = decodeRoadHeader(row)
    if (dec.cls > ROAD_SPLAT_MAX_CLS || dec.layer < 0) continue
    const pts = []
    for (let i = dec.coordOffset; i + 1 < row.length; i += 2) {
      pts.push([row[i] / 10, row[i + 1] / 10])
    }
    const clipped = clipOutsideRadius(pts, ROAD_SPLAT_INNER_RADIUS_M).flatMap((poly) => (modelled ? outsideStrip(poly, modelled, placer) : [poly]))
    for (const poly of clipped) {
      for (let i = 0; i + 1 < poly.length; i++) {
        const [a0, l0] = poly[i]
        const [a1, l1] = poly[i + 1]
        if (Math.hypot(a1 - a0, l1 - l0) < 0.05) continue
        segs.push([a0, l0, a1, l1, dec.halfWidthM])
        if (a0 < minA) minA = a0
        if (a0 > maxA) maxA = a0
        if (a1 < minA) minA = a1
        if (a1 > maxA) maxA = a1
        if (l0 < minL) minL = l0
        if (l0 > maxL) maxL = l0
        if (l1 < minL) minL = l1
        if (l1 > maxL) maxL = l1
      }
    }
  }

  if (segs.length === 0) return null

  minA = Math.floor(minA - ROAD_SPLAT_BBOX_PAD_M)
  maxA = Math.ceil(maxA + ROAD_SPLAT_BBOX_PAD_M)
  minL = Math.floor(minL - ROAD_SPLAT_BBOX_PAD_M)
  maxL = Math.ceil(maxL + ROAD_SPLAT_BBOX_PAD_M)
  const spanA = Math.max(64, maxA - minA)
  const spanL = Math.max(64, maxL - minL)

  let w
  let h
  if (spanA >= spanL) {
    w = maxDim
    h = Math.max(ROAD_SPLAT_MIN_DIM, Math.min(maxDim, Math.round((maxDim * (spanL / spanA)) / 64) * 64))
  } else {
    h = maxDim
    w = Math.max(ROAD_SPLAT_MIN_DIM, Math.min(maxDim, Math.round((maxDim * (spanA / spanL)) / 64) * 64))
  }

  const mPerPxA = spanA / w
  const mPerPxL = spanL / h
  const pxScale = Math.max(mPerPxA, mPerPxL)
  const shoulderM = Math.max(6.0, pxScale * 1.05)
  const coreZeroR2 = ROAD_SPLAT_CORE_ZERO_M * ROAD_SPLAT_CORE_ZERO_M
  const data4 = new Uint8Array(w * h)

  for (const [a0, l0, a1, l1, half] of segs) {
    const effHalf = Math.max(half, pxScale * 0.45)
    const rMax = effHalf + shoulderM
    const x0 = Math.max(0, Math.floor((Math.min(a0, a1) - rMax - minA) / mPerPxA))
    const x1 = Math.min(w - 1, Math.ceil((Math.max(a0, a1) + rMax - minA) / mPerPxA))
    const y0 = Math.max(0, Math.floor((Math.min(l0, l1) - rMax - minL) / mPerPxL))
    const y1 = Math.min(h - 1, Math.ceil((Math.max(l0, l1) + rMax - minL) / mPerPxL))
    const da = a1 - a0
    const dl = l1 - l0
    const len2 = da * da + dl * dl
    const invLen2 = len2 > 1e-6 ? 1 / len2 : 0

    for (let py = y0; py <= y1; py++) {
      const l = minL + (py + 0.5) * mPerPxL
      const rowBase = py * w
      for (let px = x0; px <= x1; px++) {
        const a = minA + (px + 0.5) * mPerPxA
        if (a * a + l * l < coreZeroR2) continue
        let t = invLen2 > 0 ? ((a - a0) * da + (l - l0) * dl) * invLen2 : 0
        if (t < 0) t = 0
        else if (t > 1) t = 1
        const d = Math.hypot(a - (a0 + da * t), l - (l0 + dl * t))
        if (d >= rMax) continue
        const sd = d - effHalf
        const f01 = sd <= 0 ? 0.5 + 0.5 * Math.min(1, -sd / ROAD_SPLAT_INSIDE_M) : 0.5 * (1 - sd / shoulderM)
        const v4 = Math.max(0, Math.min(15, Math.round(f01 * 15)))
        const idx = rowBase + px
        if (v4 > data4[idx]) data4[idx] = v4
      }
    }
  }

  // Mask out live rail ballast and station yard footprints so corridor splat asphalt never crosses active tracks.
  let maskedPixels = 0
  const ballast = ex?.ballast ?? []
  const ballastPad = Math.max(2.0, pxScale * 0.65)
  if (placer && ballast.length > 0) {
    const { fx, fz, lx, lz } = placer
    for (let py = 0; py < h; py++) {
      const l = minL + (py + 0.5) * mPerPxL
      const rowBase = py * w
      for (let px = 0; px < w; px++) {
        const idx = rowBase + px
        if (data4[idx] === 0) continue
        const a = minA + (px + 0.5) * mPerPxA
        const x = fx * a + lx * l
        const z = fz * a + lz * l
        const [trackAlong, trackLeft] = placer.track(x, z)
        for (let bi = 0; bi < ballast.length; bi++) {
          const b = ballast[bi]
          if (
            trackAlong >= b.along0 - ballastPad &&
            trackAlong <= b.along1 + ballastPad &&
            trackLeft >= b.left0 - ballastPad &&
            trackLeft <= b.left1 + ballastPad
          ) {
            data4[idx] = 0
            maskedPixels++
            break
          }
        }
      }
    }
  }

  // Also clear any OSM yard/siding rail ways (`kit.rails`) that extend past 1.96 km (e.g. long station throats).
  if (Array.isArray(kit.rails) && kit.rails.length > 0) {
    const railMaskR = KIT_RAIL_MASK_HALF_M + pxScale * 0.5
    for (const r of kit.rails) {
      for (let i = 1; i + 3 < r.length; i += 2) {
        const a0 = r[i] / 10
        const l0 = r[i + 1] / 10
        const a1 = r[i + 2] / 10
        const l1 = r[i + 3] / 10
        if (a0 * a0 + l0 * l0 < coreZeroR2 && a1 * a1 + l1 * l1 < coreZeroR2) continue
        const x0 = Math.max(0, Math.floor((Math.min(a0, a1) - railMaskR - minA) / mPerPxA))
        const x1 = Math.min(w - 1, Math.ceil((Math.max(a0, a1) + railMaskR - minA) / mPerPxA))
        const y0 = Math.max(0, Math.floor((Math.min(l0, l1) - railMaskR - minL) / mPerPxL))
        const y1 = Math.min(h - 1, Math.ceil((Math.max(l0, l1) + railMaskR - minL) / mPerPxL))
        const da = a1 - a0
        const dl = l1 - l0
        const len2 = da * da + dl * dl
        const invLen2 = len2 > 1e-6 ? 1 / len2 : 0
        for (let py = y0; py <= y1; py++) {
          const l = minL + (py + 0.5) * mPerPxL
          const rowBase = py * w
          for (let px = x0; px <= x1; px++) {
            const idx = rowBase + px
            if (data4[idx] === 0) continue
            const a = minA + (px + 0.5) * mPerPxA
            let t = invLen2 > 0 ? ((a - a0) * da + (l - l0) * dl) * invLen2 : 0
            if (t < 0) t = 0
            else if (t > 1) t = 1
            if (Math.hypot(a - (a0 + da * t), l - (l0 + dl * t)) <= railMaskR) {
              data4[idx] = 0
              maskedPixels++
            }
          }
        }
      }
    }
  }

  if (maskedPixels > 0) dropPatches(data4, w, h, ROAD_PATCH_MIN_M / pxScale, (x, y) => Math.hypot(minA + (x + 0.5) * mPerPxA, minL + (y + 0.5) * mPerPxL) < ROAD_SPLAT_INNER_RADIUS_M + 2 * pxScale)

  let nonzero = 0
  for (let i = 0; i < data4.length; i++) if (data4[i] > 0) nonzero++
  if (nonzero === 0) return null

  const png = encodeGray4Png(w, h, data4)
  return {
    png,
    meta: { w, h, minA, maxA, minL, maxL },
    stats: { segments: segs.length, nonzeroPixels: nonzero, maskedPixels, mPerPx: Math.round(pxScale * 100) / 100 }
  }
}
