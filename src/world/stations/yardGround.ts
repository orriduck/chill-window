import * as THREE from 'three/webgpu'
import { float, mix, normalWorldGeometry, positionWorld, smoothstep, texture, uniform, vec3 } from 'three/tsl'
import { tslFbm3 } from '../../core/tslNoise'
import { worldXZ } from '../../core/worldAnchor'
import { YARD_MAP_CELL_M, YARD_MAP_N, YARD_VALUE_M } from './yardGroundMap'

type FloatNode = THREE.Node<'float'>
type Vec3Node = THREE.Node<'vec3'>

/** Slope of 19 to 11 degrees. */
const BANK_NORMAL_Y = [0.945, 0.982] as const
const SIZE_M = YARD_MAP_N * YARD_MAP_CELL_M

function mapTexture(data: Uint8Array<ArrayBuffer>, n: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat)
  tex.name = 'YardGround'
  tex.colorSpace = THREE.NoColorSpace
  tex.minFilter = tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  return tex
}

const none = mapTexture(new Uint8Array([0]), 1)
const uOrigin = uniform(new THREE.Vector2()), uShare = uniform(0)
const uvOf = positionWorld.xz.sub(uOrigin).div(SIZE_M).add(0.5)
const mapNode = texture(none, uvOf)

export const yardGroundTexture = (map: Uint8Array<ArrayBuffer>): THREE.DataTexture => mapTexture(map, YARD_MAP_N)

/** The railway ground that the terrain and the paving show. `x`, `z`: scene position of the kit. */
export function setYardGround(tex: THREE.Texture | null, x = 0, z = 0, share = 1): void {
  mapNode.value = tex ?? none
  uOrigin.value.set(x, z)
  uShare.value = tex ? share : 0
}

export function shiftYardGround(dx: number, dz: number): void {
  uOrigin.value.x -= dx
  uOrigin.value.y -= dz
}

/** 0 on the land, 1 on the railway ground. The edge is ragged, as weeds and dirt make it. `lineM`: metres inside the path beside a running line. `moreM`: extra width. */
export function yardGroundShare(lineM: FloatNode = float(-YARD_VALUE_M), moreM: FloatNode = float(0)): FloatNode {
  const edge = uvOf.sub(0.5).abs(), onMap = smoothstep(float(0.5), float(0.47), edge.x.max(edge.y)).mul(uShare)
  const inside = mix(float(-YARD_VALUE_M), mapNode.r.sub(0.5).mul(2 * YARD_VALUE_M).add(moreM), onMap).max(lineM)
  const ragged = tslFbm3(worldXZ().mul(0.16)).sub(0.5).mul(3.2).add(tslFbm3(worldXZ().mul(1.1)).sub(0.5).mul(1.4))
  // A bank between two tracks at different heights keeps its grass.
  const level = smoothstep(BANK_NORMAL_Y[0], BANK_NORMAL_Y[1], normalWorldGeometry.y)
  return level.mul(smoothstep(float(-0.9), float(0.9), inside.add(ragged)))
}

/** Crushed stone, ash and dust, with darker damp and lighter dry places. `grain`: brightness of the ground scan around 1. */
export function yardGroundColor(grain: Vec3Node | FloatNode): Vec3Node {
  const wide = tslFbm3(worldXZ().mul(0.045)), fine = tslFbm3(worldXZ().mul(0.7).add(7.3))
  const grit = mix(vec3(0.075, 0.066, 0.056), vec3(0.175, 0.16, 0.14), wide.mul(0.65).add(fine.mul(0.5)).clamp(0, 1))
  return grit.mul(grain) as unknown as Vec3Node
}
