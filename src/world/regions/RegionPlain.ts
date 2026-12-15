import { sampleRegionScalar, sampleRegionWeights } from './RegionSampler'
import { townCanalMask } from './WaterTownLayout'

/** Height of a flattened plain (metres above the y = 0 water line). */
export const PLAIN_BASE_Y = 2.3

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/** Floor of carved lakes and fish ponds (the water plane sits at y = 0). */
export const PLAIN_WATER_FLOOR_Y = -0.8

function fract(v: number): number {
  return v - Math.floor(v)
}

function cellHash(ix: number, iz: number): number {
  return fract(Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453)
}

const POND_ROT = 0.41
const POND_CELL_X_M = 72
const POND_CELL_Z_M = 48
const POND_SHARE = 0.07

/** 1 where the plain holds open water: large lakes beyond ~400 m and rectangular fish ponds beyond ~200 m. */
export function plainWaterMask(wx: number, wz: number, absLat: number, s = 0, lateralM = 0): number {
  const l =
    0.5 * Math.sin(wx * 0.00071 + 1.3) * Math.cos(wz * 0.00063 - 0.4) +
    0.3 * Math.sin(wx * 0.0017 - wz * 0.0013 + 2.1) +
    0.2 * Math.cos(wx * 0.0029 + wz * 0.0023)
  const lake = smoothstep(0.5, 0.56, l) * smoothstep(300, 460, absLat)
  const c = Math.cos(POND_ROT)
  const sn = Math.sin(POND_ROT)
  const px = (wx * c - wz * sn) / POND_CELL_X_M
  const pz = (wx * sn + wz * c) / POND_CELL_Z_M
  const ix = Math.floor(px)
  const iz = Math.floor(pz)
  let pond = 0
  if (cellHash(ix, iz) < POND_SHARE) {
    const ex = Math.min(px - ix, 1 - (px - ix)) * POND_CELL_X_M
    const ez = Math.min(pz - iz, 1 - (pz - iz)) * POND_CELL_Z_M
    pond = smoothstep(4, 8, Math.min(ex, ez)) * smoothstep(170, 230, absLat)
  }
  const canal = townCanalMask(s, lateralM) * smoothstep(34, 48, absLat)
  return Math.max(lake, pond, canal)
}

function plainY(wx: number, wz: number, s: number, lateralM: number): number {
  const land = PLAIN_BASE_Y + Math.sin(wx * 0.0113 + 0.7) * Math.cos(wz * 0.0091 - 0.4) * 0.35
  return land + (PLAIN_WATER_FLOOR_Y - land) * plainWaterMask(wx, wz, Math.abs(lateralM), s, lateralM)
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
  return y + (plainY(wx, wz, s, lateralM) - y) * k
}

/** Corridor terrain: keep the track bed and its embankment, settle the land beyond ~16 m. */
export function applyRegionPlainCorridor(y: number, s: number, lateralM: number): number {
  const f = regionPlainFlatten(s, lateralM)
  if (f <= 0) return y
  const k = f * smoothstep(16, 42, Math.abs(lateralM))
  const canal = townCanalMask(s, lateralM) * smoothstep(34, 48, Math.abs(lateralM))
  return y + (PLAIN_BASE_Y + (PLAIN_WATER_FLOOR_Y - PLAIN_BASE_Y) * canal - y) * k
}
