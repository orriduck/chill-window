import { abs, color, dot, float, floor, fract, min, mix, mod, smoothstep, sin, vec3 } from 'three/tsl'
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
const FIELD_FROM_M = 14
const FIELD_FULL_M = 22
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

/** `ground` with the fields drawn on it, by the share of openFieldShare. The detail of the ground scan stays. */
export function openFieldColor(ground: Node, share: Node, camDist: Node): Node {
  const raw = worldXZ(), p = raw.sub(floor(raw.div(WORLD_ANCHOR_PERIOD_M)).mul(WORLD_ANCHOR_PERIOD_M))
  const along = p.x.mul(COS).sub(p.y.mul(SIN)), across = p.x.mul(SIN).add(p.y.mul(COS))
  const v = across.div(FIELD_WIDE_M), j = floor(v), u = along.div(FIELD_LONG_M).add(hashNode(j, float(3))), i = floor(u)
  const h = hashNode(i, j).mul(share.lessThan(0).select(MOWN_BELOW, 1)), tone = hashNode(i.add(11), j)
  const luma = dot(ground, vec3(0.33, 0.34, 0.33))
  const detail = luma.div(0.075).clamp(0.55, 1.6)
  const near = (from: number, to: number) => float(1).sub(smoothstep(float(from), float(to), camDist))

  const meadow = ground.mul(mix(float(0.7), float(1.12), tone))
  const swath = smoothstep(float(-0.3), float(0.3), sin(across.mul(Math.PI / 3))).sub(0.5).mul(near(160, 520)).mul(0.34)
  const { uDormant, uRootLeaf, uGrainGreen, uGrainRipe, uStubble } = SEASON_UNIFORMS
  const mown = ground.mul(mix(vec3(1.7, 1.5, 0.95), vec3(1.12, 1.12, 1.05), uDormant)).mul(mix(float(1), float(1.18), tone)).mul(swath.add(1))
  const drill = sin(across.mul((2 * Math.PI) / 0.75)).mul(near(18, 60)).mul(0.16).add(1)
  const earth = color('#554a3b')
  const root = mix(earth, color('#3f5c24'), uRootLeaf)
  const grain = mix(mix(mix(earth, color('#5a7430'), uGrainGreen), color('#b09a54'), uGrainRipe), color('#a08a5a'), uStubble)
  const crop = mix(root, grain, h.greaterThan(ROOT_CROP_BELOW).select(1, 0)).mul(detail).mul(mix(float(0.9), float(1.1), tone)).mul(drill)

  const field = h.lessThan(MEADOW_BELOW).select(meadow, h.lessThan(MOWN_BELOW).select(mown, crop))
  const edge = min(float(0.5).sub(abs(fract(u).sub(0.5))).mul(FIELD_LONG_M), float(0.5).sub(abs(fract(v).sub(0.5))).mul(FIELD_WIDE_M))
  return mix(ground.mul(0.72), field, smoothstep(float(0.4), float(1.3), edge).max(near(200, 700).oneMinus()))
}
