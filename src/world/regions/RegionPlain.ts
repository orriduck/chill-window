import { sampleRegionScalar, sampleRegionWeights } from './RegionSampler'

/** Height of a flattened plain (metres above the y = 0 water line). */
export const PLAIN_BASE_Y = 2.3

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function plainY(wx: number, wz: number): number {
  return PLAIN_BASE_Y + Math.sin(wx * 0.0113 + 0.7) * Math.cos(wz * 0.0091 - 0.4) * 0.35
}

/** Region flatten amount at `(s, lateral)`; 0 outside regions that set `plainFlatten`. Lateral is clamped like the landform weights. */
export function regionPlainFlatten(s: number, lateralM: number): number {
  return sampleRegionScalar(sampleRegionWeights(s, Math.max(-220, Math.min(220, lateralM))), 'plainFlatten')
}

/** Macro (far) terrain: settle toward the plain, keeping a low hill line beyond ~3 km. */
export function applyRegionPlainMacro(y: number, s: number, lateralM: number, wx: number, wz: number): number {
  const f = regionPlainFlatten(s, lateralM)
  if (f <= 0) return y
  const k = f * (1 - 0.7 * smoothstep(2600, 4800, Math.abs(lateralM)))
  return y + (plainY(wx, wz) - y) * k
}

/** Corridor terrain: keep the track bed and its embankment, settle the land beyond ~16 m. */
export function applyRegionPlainCorridor(y: number, s: number, lateralM: number): number {
  const f = regionPlainFlatten(s, lateralM)
  if (f <= 0) return y
  const k = f * smoothstep(16, 42, Math.abs(lateralM))
  return y + (PLAIN_BASE_Y - y) * k
}
