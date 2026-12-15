import { PALETTE_CHANNELS, type GroundPalette, type RegionSpec } from './RegionSpec'

export const MIN_PALETTE_DELTA_E = 12

function hexToLab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  const lin = (c: number) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  }
  const r = lin((n >> 16) & 255)
  const g = lin((n >> 8) & 255)
  const b = lin(n & 255)
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116)
  const fx = f(x)
  const fy = f(y)
  const fz = f(z)
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

/** CIE76 ΔE between two sRGB hex colours. */
export function deltaE76(hexA: string, hexB: string): number {
  const a = hexToLab(hexA)
  const b = hexToLab(hexB)
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

/** Largest per-channel ΔE: a palette reads as different when at least one channel clearly differs. */
export function paletteDeltaE(a: GroundPalette, b: GroundPalette): number {
  return Math.max(...PALETTE_CHANNELS.map((c) => deltaE76(a[c], b[c])))
}

export interface PaletteViolation {
  region: string
  other: string
  deltaE: number
}

/** Plan 4.1 check 1b: art regions must differ by ΔE >= 12 from `alps` and from neighbouring art regions. */
export function paletteDistinctnessViolations(
  specs: readonly RegionSpec[],
  borders: readonly { from: string; to: string }[]
): PaletteViolation[] {
  const byId = new Map(specs.map((s) => [s.id as string, s]))
  const alps = byId.get('alps')
  const out: PaletteViolation[] = []
  const seen = new Set<string>()
  const check = (a: RegionSpec, b: RegionSpec) => {
    const key = [a.id, b.id].sort().join('~')
    if (seen.has(key)) return
    seen.add(key)
    const d = paletteDeltaE(a.groundPalette, b.groundPalette)
    if (d < MIN_PALETTE_DELTA_E) out.push({ region: a.id, other: b.id, deltaE: Math.round(d * 10) / 10 })
  }
  for (const s of specs) if (s.art && alps && s.id !== 'alps') check(s, alps)
  for (const { from, to } of borders) {
    const a = byId.get(from)
    const b = byId.get(to)
    if (a?.art && b?.art) check(a, b)
  }
  return out
}
