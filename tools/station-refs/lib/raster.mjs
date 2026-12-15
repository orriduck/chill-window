import { deflateSync } from 'node:zlib'

/** Tiny indexed-colour raster: polygon fill (even-odd), thick polylines, PNG output. */
export class Raster {
  constructor(size, halfExtentM, palette) {
    this.size = size
    this.half = halfExtentM
    this.mpp = (2 * halfExtentM) / size
    this.px = new Uint8Array(size * size)
    this.palette = palette
  }

  toPx(e, n) {
    return [(e + this.half) / this.mpp, (this.half - n) / this.mpp]
  }

  fillRings(rings, c) {
    const edges = []
    let yMin = Infinity
    let yMax = -Infinity
    for (const ring of rings) {
      const pts = ring.map(([e, n]) => this.toPx(e, n))
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [x0, y0] = pts[j]
        const [x1, y1] = pts[i]
        if (y0 === y1) continue
        edges.push(y0 < y1 ? [x0, y0, x1, y1] : [x1, y1, x0, y0])
        yMin = Math.min(yMin, y0, y1)
        yMax = Math.max(yMax, y0, y1)
      }
    }
    if (!edges.length) return
    const s = this.size
    const r0 = Math.max(0, Math.floor(yMin))
    const r1 = Math.min(s - 1, Math.ceil(yMax))
    const xs = []
    for (let row = r0; row <= r1; row++) {
      const y = row + 0.5
      xs.length = 0
      for (const [x0, y0, x1, y1] of edges) {
        if (y >= y0 && y < y1) xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0))
      }
      xs.sort((a, b) => a - b)
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, Math.ceil(xs[k] - 0.5))
        const b = Math.min(s - 1, Math.floor(xs[k + 1] - 0.5))
        if (b >= a) this.px.fill(c, row * s + a, row * s + b + 1)
      }
    }
  }

  dot(x, y, r, c) {
    const s = this.size
    const ri = Math.ceil(r)
    for (let dy = -ri; dy <= ri; dy++) {
      for (let dx = -ri; dx <= ri; dx++) {
        if (dx * dx + dy * dy > r * r + 0.25) continue
        const xx = Math.round(x + dx)
        const yy = Math.round(y + dy)
        if (xx >= 0 && yy >= 0 && xx < s && yy < s) this.px[yy * s + xx] = c
      }
    }
  }

  strokeLine(pts, widthPx, c, dash = 0) {
    const r = Math.max(0.5, widthPx / 2)
    let walked = 0
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = this.toPx(...pts[i - 1])
      const [x1, y1] = this.toPx(...pts[i])
      const len = Math.hypot(x1 - x0, y1 - y0)
      const steps = Math.max(1, Math.ceil(len / Math.max(0.5, r * 0.7)))
      for (let k = 0; k <= steps; k++) {
        const d = walked + (len * k) / steps
        if (dash && Math.floor(d / dash) % 2 === 1) continue
        this.dot(x0 + ((x1 - x0) * k) / steps, y0 + ((y1 - y0) * k) / steps, r, c)
      }
      walked += len
    }
  }

  ringStroke(radiusM, widthPx, c, dash = 0) {
    const pts = []
    for (let i = 0; i <= 256; i++) {
      const a = (i / 256) * Math.PI * 2
      pts.push([Math.cos(a) * radiusM, Math.sin(a) * radiusM])
    }
    this.strokeLine(pts, widthPx, c, dash)
  }

  maskOutsideCircle(radiusM, c) {
    const s = this.size
    const rPx = radiusM / this.mpp
    const mid = s / 2
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        if (Math.hypot(x + 0.5 - mid, y + 0.5 - mid) > rPx) this.px[y * s + x] = c
      }
    }
  }

  /** Pixel share per colour index inside a circle. */
  histogramInCircle(radiusM) {
    const s = this.size
    const rPx = radiusM / this.mpp
    const mid = s / 2
    const counts = new Map()
    let total = 0
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        if (Math.hypot(x + 0.5 - mid, y + 0.5 - mid) > rPx) continue
        const c = this.px[y * s + x]
        counts.set(c, (counts.get(c) ?? 0) + 1)
        total++
      }
    }
    return { counts, total }
  }

  toPng() {
    const s = this.size
    const raw = Buffer.alloc(s * (s + 1))
    for (let y = 0; y < s; y++) {
      raw[y * (s + 1)] = 0
      raw.set(this.px.subarray(y * s, (y + 1) * s), y * (s + 1) + 1)
    }
    const plte = Buffer.alloc(this.palette.length * 3)
    this.palette.forEach((hex, i) => {
      const v = parseInt(hex.slice(1), 16)
      plte[i * 3] = (v >> 16) & 255
      plte[i * 3 + 1] = (v >> 8) & 255
      plte[i * 3 + 2] = v & 255
    })
    const ihdr = Buffer.alloc(13)
    ihdr.writeUInt32BE(s, 0)
    ihdr.writeUInt32BE(s, 4)
    ihdr[8] = 8
    ihdr[9] = 3
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', ihdr),
      chunk('PLTE', plte),
      chunk('IDAT', deflateSync(raw, { level: 9 })),
      chunk('IEND', Buffer.alloc(0))
    ])
  }
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
