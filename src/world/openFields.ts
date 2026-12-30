import { abs, color, dot, float, floor, fract, min, mix, mod, smoothstep, sin, vec2, vec3 } from 'three/tsl'
import { tslFbm3, tslFbm3Pair } from '../core/tslNoise'
import { WORLD_ANCHOR_PERIOD_M, worldXZ } from '../core/worldAnchor'
import { legScapeCover } from './legScape'
import { SEASON_UNIFORMS } from './SeasonUniforms'

type Node = any

/** Fields of a valley floor: long strips in rows. Ground, grass blades and tree rows read the same grid. */
const FIELD_LONG_M = 130
const FIELD_WIDE_M = 34
const COS = Math.cos(0.34)
const SIN = Math.sin(0.34)
const MEADOW_BELOW = 0.34
const MOWN_BELOW = 0.6
const ROOT_CROP_BELOW = 0.8
const ROW_SALT = 97
const TREE_ROW_SHARE = 0.2
const TREE_PITCH_M = 11
const TREE_GAP_SHARE = 0.3
export const FIELD_FROM_M = 16
export const FIELD_FULL_M = 26
const FIELD_END_M = 2_000
const MOWN_GRASS = 0.12
const CROP_GRASS = 0

const perm = (v: number) => ((34 * v + 1) * v) % 289
const mod289 = (v: number) => ((v % 289) + 289) % 289
/** Small whole numbers only, so the shader gets the same value in 32 bits. */
const cellHash = (i: number, j: number) => perm((perm(mod289(i)) + mod289(j)) % 289) / 289
const wrap = (v: number) => ((v % WORLD_ANCHOR_PERIOD_M) + WORLD_ANCHOR_PERIOD_M) % WORLD_ANCHOR_PERIOD_M
const ease = (a: number, b: number, v: number) => { const c = Math.min(1, Math.max(0, (v - a) / (b - a))); return c * c * (3 - 2 * c) }

/**
 * Share of fields at a point beside a measured line: not in forest, on a lake or on the bed. Below zero it is the open
 * ground of a village, or land without strip fields as on the coast of New England: plots of grass and no crops.
 */
export function openFieldShare(s: number, lateralM: number): number {
  const lat = Math.abs(lateralM)
  if (lat < FIELD_FROM_M || lat > FIELD_END_M) return 0
  const land = legScapeCover(s, lateralM)
  if (!land || land.lake) return 0
  const open = Math.max(-1, Math.min(1, 2 - 4 * land.built))
  return Math.max(0, 1 - 2 * land.forest) * (land.crops ? open : -Math.abs(open)) * ease(FIELD_FROM_M, FIELD_FULL_M, lat)
}

export type FieldKind = 'meadow' | 'mown' | 'root' | 'grain'

export function fieldKindAt(share: number, wx: number, wz: number): FieldKind {
  const x = wrap(wx), z = wrap(wz)
  const j = Math.floor((x * SIN + z * COS) / FIELD_WIDE_M), i = Math.floor((x * COS - z * SIN) / FIELD_LONG_M + cellHash(j, 3))
  const h = cellHash(i, j) * (share < 0 ? MOWN_BELOW : 1)
  return h < MEADOW_BELOW ? 'meadow' : h < MOWN_BELOW ? 'mown' : h < ROOT_CROP_BELOW ? 'root' : 'grain'
}

/** Grass blades that stand on a field, against a full meadow. */
export function fieldGrass(share: number, wx: number, wz: number): number {
  const kind = fieldKindAt(share, wx, wz)
  return 1 - Math.abs(share) * (kind === 'meadow' ? 0 : 1 - (kind === 'mown' ? MOWN_GRASS : CROP_GRASS))
}

/** Trees of the rows between fields within `reachM` of a world point, as x and z. */
export function fieldRowTrees(wx: number, wz: number, reachM: number): [number, number][] {
  const x = wrap(wx), z = wrap(wz), u = x * COS - z * SIN, v = x * SIN + z * COS, out: [number, number][] = []
  for (let j = Math.ceil((v - reachM) / FIELD_WIDE_M); j * FIELD_WIDE_M <= v + reachM; j++) {
    for (let k = Math.ceil((u - reachM) / TREE_PITCH_M); k * TREE_PITCH_M <= u + reachM; k++) {
      const pu = (k + (cellHash(k, j + ROW_SALT) - 0.5) * 0.5) * TREE_PITCH_M, pv = j * FIELD_WIDE_M
      if (cellHash(Math.floor(pu / FIELD_LONG_M), j + ROW_SALT) >= TREE_ROW_SHARE || cellHash(k + ROW_SALT, j) < TREE_GAP_SHARE) continue
      out.push([wx + (pu - u) * COS + (pv - v) * SIN, wz - (pu - u) * SIN + (pv - v) * COS])
    }
  }
  return out
}

const permNode = (v: Node): Node => mod(v.mul(34).add(1).mul(v), 289)
const hashNode = (i: Node, j: Node): Node => permNode(mod(permNode(mod(i, 289)).add(mod(j, 289)), 289)).div(289)

/**
 * `ground` with organic multi-scale meadow/pasture variation drawn on it.
 * - Non-crop open grass & village lawns (`share < 0`, e.g. New England) use purely organic domain-warped
 *   noise blending with zero rectangular grid borders and zero parallel mowed-stripe banding.
 * - Agricultural crop regions (`share > 0`) warp field boundaries with multi-scale noise and feather edges
 *   smoothly (no dark ruler-straight seam grooves or hard square-wave mowing bands).
 * Reuses the already-bound `SharedSeamlessTslNoiseLUT` (0 extra textures, flat `.toVar()` graph for iOS JSC).
 */
export function openFieldColor(ground: Node, share: Node, camDist: Node): Node {
  const raw = worldXZ().toVar()
  const p = raw.sub(floor(raw.div(WORLD_ANCHOR_PERIOD_M)).mul(WORLD_ANCHOR_PERIOD_M)).toVar()
  const warp = tslFbm3Pair(p.mul(0.0085)).mul(22.0).toVar()
  const warped = p.add(warp).toVar()
  const patchMacro = tslFbm3(warped.mul(0.011)).toVar()
  const patchMid = tslFbm3(warped.mul(0.032).add(vec2(19.7, 7.3))).toVar()
  const patchFine = tslFbm3(p.mul(0.095).add(vec2(43.1, 29.4))).toVar()
  const { uDormant, uRootLeaf, uGrainGreen, uGrainRipe, uStubble } = SEASON_UNIFORMS

  // Organic multi-scale meadow variation (shared by non-crop open ground and pasture plots; zero stripes or square seams).
  const lushMix = smoothstep(float(0.22), float(0.76), patchMacro.mul(0.60).add(patchMid.mul(0.40))).toVar()
  const warmSun = smoothstep(float(0.34), float(0.82), patchMid.mul(0.52).add(patchFine.mul(0.48))).toVar()
  const coolTone = mix(vec3(0.83, 0.93, 0.81), vec3(1.14, 1.10, 0.88), lushMix).toVar()
  const organicTint = mix(coolTone, mix(vec3(1.17, 1.09, 0.86), vec3(1.04, 1.03, 0.98), uDormant), warmSun.mul(0.48)).toVar()
  const organicMeadow = ground.mul(organicTint).mul(float(0.90).add(patchFine.mul(0.20))).toVar()

  // Crop regions (`share > 0`) use domain-warped coordinates with softly feathered borders and gentle drill rows.
  const near = (from: number, to: number) => float(1).sub(smoothstep(float(from), float(to), camDist))
  const along = warped.x.mul(COS).sub(warped.y.mul(SIN)).toVar()
  const across = warped.x.mul(SIN).add(warped.y.mul(COS)).toVar()
  const v = across.div(FIELD_WIDE_M).toVar()
  const j = floor(v).toVar()
  const u = along.div(FIELD_LONG_M).add(hashNode(j, float(3))).toVar()
  const i = floor(u).toVar()
  const h = hashNode(i, j).toVar()
  const tone = hashNode(i.add(11), j).toVar()
  const luma = dot(ground, vec3(0.33, 0.34, 0.33)).toVar()
  const detail = luma.div(0.075).clamp(0.55, 1.6).toVar()

  const pastureWave = sin(across.mul(Math.PI / 9).add(patchMid.mul(3.2))).mul(near(120, 420)).mul(0.035).toVar()
  const pasture = organicMeadow.mul(mix(float(0.92), float(1.08), tone)).mul(pastureWave.add(1)).toVar()
  const drill = sin(across.mul((2 * Math.PI) / 0.75)).mul(near(14, 48)).mul(0.09).add(1).toVar()
  const earth = color('#554a3b')
  const root = mix(earth, color('#3f5c24'), uRootLeaf)
  const grain = mix(mix(mix(earth, color('#5a7430'), uGrainGreen), color('#b09a54'), uGrainRipe), color('#a08a5a'), uStubble)
  const crop = mix(root, grain, h.greaterThan(ROOT_CROP_BELOW).select(1, 0)).mul(detail).mul(mix(float(0.9), float(1.1), tone)).mul(drill).toVar()

  const cropField = h.lessThan(MEADOW_BELOW).select(organicMeadow, h.lessThan(MOWN_BELOW).select(pasture, crop)).toVar()
  const edge = min(float(0.5).sub(abs(fract(u).sub(0.5))).mul(FIELD_LONG_M), float(0.5).sub(abs(fract(v).sub(0.5))).mul(FIELD_WIDE_M)).toVar()
  const edgeFeather = smoothstep(float(0.0), float(4.2), edge).toVar()
  const cropBlended = mix(organicMeadow, cropField, edgeFeather).toVar()

  return share.lessThan(0).select(organicMeadow, cropBlended)
}
