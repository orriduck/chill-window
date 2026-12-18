import * as THREE from 'three/webgpu'
import {
  color,
  cos,
  float,
  mix,
  normalWorld,
  positionGeometry,
  positionLocal,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  vec3
} from 'three/tsl'
import { tslFbm3, tslNoise2D } from '../core/tslNoise'
import { getProceduralTextureLibrary } from '../core/proceduralPbr'
import { worldXZ } from '../core/worldAnchor'

export type TreeSpeciesId =
  | 'nordic-spruce'
  | 'scots-pine'
  | 'autumn-maple'
  | 'silver-birch'
  | 'tundra-pine'
  | 'riparian-willow'
  | 'weeping-willow'
  | 'street-linden'

export interface TreeArchetype {
  species: TreeSpeciesId
  trunkGeom: THREE.BufferGeometry
  canopyGeom: THREE.BufferGeometry
  trunkMat: THREE.MeshStandardNodeMaterial
  canopyMat: THREE.MeshStandardNodeMaterial
}

type Vec3Tuple = [number, number, number]

function seededRand(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function vSub(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
function vLen(a: Vec3Tuple): number {
  return Math.hypot(a[0], a[1], a[2])
}
function vNorm(a: Vec3Tuple): Vec3Tuple {
  const l = vLen(a)
  return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0]
}
function vCross(a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
function vLerp(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

/**
 * Lightweight Overland-style procedural tree mesh builder (swept organic bark tubes +
 * 3D-cupped, arched foliage spray frond cards with outward-domed sculptural crown normals).
 */
class OrganicTreeBuilder {
  private positions: number[] = []
  private normals: number[] = []
  private uvs: number[] = []
  private indices: number[] = []

  private addVertex(p: Vec3Tuple, n: Vec3Tuple, uvCoord: [number, number]): number {
    const idx = this.positions.length / 3
    this.positions.push(p[0], p[1], p[2])
    this.normals.push(n[0], n[1], n[2])
    this.uvs.push(uvCoord[0], uvCoord[1])
    return idx
  }

  public addTube(points: Vec3Tuple[], radii: number[], radialSegs = 6, vTileScale = 0.6): void {
    const nPts = points.length
    if (nPts < 2) return
    const rings: number[][] = []
    let prevRight: Vec3Tuple | null = null
    let accLen = 0

    for (let i = 0; i < nPts; i++) {
      const p = points[i]
      if (i > 0) accLen += vLen(vSub(p, points[i - 1]))
      const tang =
        i === 0
          ? vNorm(vSub(points[1], points[0]))
          : i === nPts - 1
            ? vNorm(vSub(points[i], points[i - 1]))
            : vNorm(vSub(points[i + 1], points[i - 1]))

      let right: Vec3Tuple
      if (!prevRight) {
        const ref: Vec3Tuple = Math.abs(tang[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
        right = vNorm(vCross(tang, ref))
      } else {
        const dot = prevRight[0] * tang[0] + prevRight[1] * tang[1] + prevRight[2] * tang[2]
        right = vNorm([
          prevRight[0] - tang[0] * dot,
          prevRight[1] - tang[1] * dot,
          prevRight[2] - tang[2] * dot
        ])
      }
      const fwd = vNorm(vCross(right, tang))
      prevRight = right

      const r = radii[i]
      const ring: number[] = []
      const vCoord = accLen * vTileScale
      for (let s = 0; s <= radialSegs; s++) {
        const ang = (s / radialSegs) * Math.PI * 2
        const ca = Math.cos(ang)
        const sa = Math.sin(ang)
        const n = vNorm([
          right[0] * ca + fwd[0] * sa,
          right[1] * ca + fwd[1] * sa,
          right[2] * ca + fwd[2] * sa
        ])
        const pos: Vec3Tuple = [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r]
        ring.push(this.addVertex(pos, n, [s / radialSegs, vCoord]))
      }
      rings.push(ring)
    }

    for (let i = 0; i < nPts - 1; i++) {
      const r0 = rings[i]
      const r1 = rings[i + 1]
      for (let s = 0; s < radialSegs; s++) {
        const a = r0[s]
        const b = r0[s + 1]
        const c = r1[s + 1]
        const d = r1[s]
        this.indices.push(a, b, c, a, c, d)
      }
    }
  }

  public addFrondCard(
    origin: Vec3Tuple,
    dir: Vec3Tuple,
    upHint: Vec3Tuple,
    width: number,
    length: number,
    archDroop: number,
    cupDepth: number,
    crownCenter: Vec3Tuple
  ): void {
    const fwd = vNorm(dir)
    let right = vCross(fwd, upHint)
    if (vLen(right) < 1e-4) right = vCross(fwd, [1, 0, 0])
    right = vNorm(right)
    const up = vNorm(vCross(right, fwd))

    const grid: number[][] = []
    for (let row = 0; row <= 2; row++) {
      const t = row / 2
      const vCoord = 1.0 - t
      const droop = -archDroop * t * t + archDroop * 0.25 * t
      const rRow: number[] = []
      for (let col = 0; col <= 2; col++) {
        const uCoord = col / 2
        const sx = (uCoord - 0.5) * width
        const cup = -Math.abs(uCoord - 0.5) * 2.0 * cupDepth
        const pos: Vec3Tuple = [
          origin[0] + fwd[0] * (t * length) + right[0] * sx + up[0] * (droop + cup),
          origin[1] + fwd[1] * (t * length) + right[1] * sx + up[1] * (droop + cup),
          origin[2] + fwd[2] * (t * length) + right[2] * sx + up[2] * (droop + cup)
        ]
        // Domed outward-upward crown normal so alpha-cutout sprays shade like full sculptural volumes
        const dome = vNorm([
          pos[0] - crownCenter[0],
          (pos[1] - crownCenter[1]) * 0.85 + 2.2,
          pos[2] - crownCenter[2]
        ])
        const n = vNorm(vLerp(up, dome, 0.72))
        rRow.push(this.addVertex(pos, n, [uCoord, vCoord]))
      }
      grid.push(rRow)
    }

    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        const a = grid[r][c]
        const b = grid[r][c + 1]
        const d = grid[r + 1][c]
        const e = grid[r + 1][c + 1]
        this.indices.push(a, b, e, a, e, d)
      }
    }
  }

  public toGeometry(): THREE.BufferGeometry {
    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    geom.setIndex(this.indices)
    geom.computeBoundingSphere()
    return geom
  }
}

function buildConiferGeometry(config: {
  seed: number
  height: number
  trunkBaseR: number
  crownStartFrac: number
  baseRadius: number
  tiers: number
  boughsPerTier: number
  droopFactor: number
  asymmetry: number
}): { trunkGeom: THREE.BufferGeometry; canopyGeom: THREE.BufferGeometry } {
  const rand = seededRand(config.seed)
  const trunk = new OrganicTreeBuilder()
  const canopy = new OrganicTreeBuilder()
  const crownCenter: Vec3Tuple = [0, config.height * 0.56, 0]

  const leanX = (rand() - 0.5) * (0.35 + config.asymmetry * 0.6)
  const leanZ = (rand() - 0.5) * (0.35 + config.asymmetry * 0.6)
  const segs = 8
  const pts: Vec3Tuple[] = []
  const rads: number[] = []
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const y = -0.55 + t * (config.height + 0.45)
    const bend = Math.sin(t * Math.PI) * (0.14 + config.asymmetry * 0.25)
    pts.push([leanX * t + bend * (rand() - 0.5) * 0.4, y, leanZ * t])
    const flare = i === 0 ? 1.5 : i === 1 ? 1.15 : 1.0
    rads.push(Math.max(0.035, config.trunkBaseR * Math.pow(1 - t * 0.88, 0.88) * flare))
  }
  trunk.addTube(pts, rads, 6, 0.5)

  const sampleTrunk = (frac: number): Vec3Tuple => {
    const f = Math.max(0, Math.min(1, frac)) * segs
    const i0 = Math.min(segs - 1, Math.floor(f))
    return vLerp(pts[i0], pts[i0 + 1], f - i0)
  }

  for (let ti = 0; ti < config.tiers; ti++) {
    const tt = ti / Math.max(1, config.tiers - 1)
    const hFrac = config.crownStartFrac + tt * (0.94 - config.crownStartFrac)
    const origin = sampleTrunk(hFrac)
    const envR = config.baseRadius * Math.pow(1.0 - tt * 0.84, 0.78)
    const count = Math.max(4, Math.round(config.boughsPerTier * (1.0 - tt * 0.34)))
    const baseAngle = ti * 2.39996 + rand() * 0.36

    for (let bi = 0; bi < count; bi++) {
      const ang = baseAngle + (bi / count) * Math.PI * 2 + (rand() - 0.5) * 0.42
      const windBias = 1.0 + config.asymmetry * 0.35 * Math.cos(ang)
      const len = envR * (0.82 + rand() * 0.38) * windBias
      const pitch = -0.22 * (1 - tt) + 0.28 * tt + (rand() - 0.5) * 0.16
      const dir: Vec3Tuple = [Math.cos(ang), pitch, Math.sin(ang)]
      const width = len * (0.94 + rand() * 0.24)
      const droop = len * config.droopFactor * (1.05 - tt * 0.55)
      canopy.addFrondCard(origin, dir, [0, 1, 0], width, len, droop, width * 0.14, crownCenter)

      // Cross-angled fullness fronds so conifers read lush & deep from every camera angle
      if (tt < 0.80 && bi % 2 === 0) {
        const upTilt: Vec3Tuple = [Math.cos(ang + 0.18), pitch + 0.20, Math.sin(ang + 0.18)]
        canopy.addFrondCard(
          [origin[0], origin[1] + 0.18, origin[2]],
          upTilt,
          [Math.sin(ang) * 0.35, 1, -Math.cos(ang) * 0.35],
          width * 0.92,
          len * 0.88,
          droop * 0.55,
          width * 0.12,
          crownCenter
        )
      }
    }
  }

  // Tapered natural conifer leader spire (angled cleanly upward to a fine apex point — zero inverted cup!)
  const apex = sampleTrunk(0.92)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3
    canopy.addFrondCard(
      apex,
      [Math.cos(a) * 0.08, 1.0, Math.sin(a) * 0.08],
      [Math.cos(a + 1.57), 0, Math.sin(a + 1.57)],
      0.56,
      1.18,
      0.0,
      0.04,
      crownCenter
    )
  }

  return { trunkGeom: trunk.toGeometry(), canopyGeom: canopy.toGeometry() }
}

function buildBroadleafGeometry(config: {
  seed: number
  height: number
  trunkBaseR: number
  crownRadius: number
  branches: number
  twinStem: boolean
}): { trunkGeom: THREE.BufferGeometry; canopyGeom: THREE.BufferGeometry } {
  const rand = seededRand(config.seed)
  const trunk = new OrganicTreeBuilder()
  const canopy = new OrganicTreeBuilder()
  const crownCenter: Vec3Tuple = [0, config.height * 0.66, 0]

  const stemCount = config.twinStem ? 2 : 1
  const branchTips: Vec3Tuple[] = []

  for (let st = 0; st < stemCount; st++) {
    const stSpread = stemCount > 1 ? (st === 0 ? -0.18 : 0.18) : 0
    const leanX = stSpread + (rand() - 0.5) * 0.32
    const leanZ = (rand() - 0.5) * 0.32
    const pts: Vec3Tuple[] = []
    const rads: number[] = []
    const forkH = config.height * (0.44 + rand() * 0.10)
    for (let i = 0; i <= 5; i++) {
      const t = i / 5
      pts.push([leanX * t * 2.0, -0.5 + t * (forkH + 0.5), leanZ * t * 2.0])
      const flare = i === 0 ? 1.45 : 1.0
      rads.push(config.trunkBaseR * (stemCount > 1 ? 0.72 : 1.0) * (1 - t * 0.42) * flare)
    }
    trunk.addTube(pts, rads, 6, 0.5)
    const forkTop = pts[pts.length - 1]

    // Organic diverging main limbs
    const limbCount = Math.max(3, Math.round(config.branches / stemCount))
    for (let b = 0; b < limbCount; b++) {
      const ang = (b / limbCount) * Math.PI * 2 + st * 1.1 + (rand() - 0.5) * 0.5
      const reach = config.crownRadius * (0.58 + rand() * 0.42)
      const tipY = config.height * (0.68 + rand() * 0.30)
      const mid: Vec3Tuple = [
        forkTop[0] + Math.cos(ang) * reach * 0.52,
        forkTop[1] + (tipY - forkTop[1]) * 0.58,
        forkTop[2] + Math.sin(ang) * reach * 0.52
      ]
      const tip: Vec3Tuple = [
        forkTop[0] + Math.cos(ang) * reach,
        tipY,
        forkTop[2] + Math.sin(ang) * reach
      ]
      trunk.addTube(
        [forkTop, mid, tip],
        [rads[rads.length - 1] * 0.62, rads[rads.length - 1] * 0.38, 0.03],
        5,
        0.4
      )
      branchTips.push(mid, tip)
    }
  }

  // Sculpted 3D clusters of cupped leafy fronds around every limb tip + full central crown dome
  branchTips.push([0, config.height * 0.76, 0], [0, config.height * 0.88, 0])
  for (let i = 0; i < branchTips.length; i++) {
    const center = branchTips[i]
    const cardsPerCluster = 6
    for (let k = 0; k < cardsPerCluster; k++) {
      const a = (k / cardsPerCluster) * Math.PI * 2 + i * 1.37 + rand() * 0.5
      const elev = (rand() - 0.22) * 0.85
      const dir: Vec3Tuple = [Math.cos(a), elev, Math.sin(a)]
      const size = config.crownRadius * (0.86 + rand() * 0.38)
      canopy.addFrondCard(
        [
          center[0] - dir[0] * size * 0.25,
          center[1] - dir[1] * size * 0.15,
          center[2] - dir[2] * size * 0.25
        ],
        dir,
        [0, 1, 0],
        size * 1.24,
        size * 1.18,
        size * 0.16,
        size * 0.20,
        crownCenter
      )
    }
  }

  return { trunkGeom: trunk.toGeometry(), canopyGeom: canopy.toGeometry() }
}

/**
 * Complete organic 5-species tree library with TSL wind sway, snow-draped alpine caps,
 * autumn maple crimson/amber/gold grove color variation, silver birch bark & root AO.
 */
export class FoliageLibrary {
  public readonly uWindTime = uniform(0.0)
  public readonly uSnowCap = uniform(0.85)
  public readonly archetypes: Record<TreeSpeciesId, TreeArchetype>

  constructor() {
    const pbr = getProceduralTextureLibrary()

    const makeBarkMat = (kind: 'conifer' | 'birch', tintHex: string) => {
      const mat = new THREE.MeshStandardNodeMaterial({
        roughness: 0.90,
        metalness: 0.02
      })
      const barkSet = pbr ? (kind === 'birch' ? pbr.barkBirch : pbr.barkConifer) : null
      if (barkSet) {
        mat.normalMap = barkSet.normal
        mat.normalScale = new THREE.Vector2(0.8, 0.8)
        mat.roughnessMap = barkSet.roughness
      }
      const rootAo = mix(float(0.54), float(1.0), smoothstep(float(0.0), float(2.2), positionGeometry.y))
      if (barkSet) {
        mat.colorNode = texture(barkSet.albedo, uv()).rgb.mul(color(tintHex)).mul(rootAo)
      } else {
        mat.colorNode = color(tintHex).mul(rootAo)
      }
      return mat
    }

    const makeLeafMat = (params: {
      species: TreeSpeciesId
      baseHex: string
      tipHex: string
      altHex?: string
      snowWeight: number
      leafTex: THREE.CanvasTexture | null
      windAmp: number
    }) => {
      const mat = new THREE.MeshStandardNodeMaterial({
        side: THREE.DoubleSide,
        roughness: 0.78,
        metalness: 0.02,
        alphaTest: 0.34
      })

      const canopyAO = mix(float(0.62), float(1.08), smoothstep(float(1.2), float(9.5), positionGeometry.y))
      const groveNoise = tslNoise2D(worldXZ().mul(0.032))
      const snowNoise = tslFbm3(worldXZ().mul(0.24))
      const tipGrad = float(1.0).sub(uv().y)

      let leafColor: any = mix(color(params.baseHex), color(params.tipHex), tipGrad.mul(0.55).add(groveNoise.mul(0.45)))
      if (params.altHex) {
        // Rich crimson -> amber -> golden autumn grove variation across individual trees!
        const altMix = smoothstep(float(0.32), float(0.76), groveNoise)
        leafColor = mix(leafColor, color(params.altHex), altMix.mul(0.82))
      }

      if (params.leafTex) {
        const texSample = texture(params.leafTex, uv())
        mat.opacityNode = texSample.a
        leafColor = leafColor.mul(texSample.rgb)
      }

      // Organic snow-draped upper boughs (driven by world-normal Y + biome snow cover!)
      const snowCapMask = smoothstep(float(0.32), float(0.76), normalWorld.y)
        .mul(smoothstep(float(0.18), float(0.64), snowNoise.add(0.25)))
        .mul(this.uSnowCap)
        .mul(float(params.snowWeight))
        .clamp(0.0, 0.90)

      mat.colorNode = mix(leafColor.mul(canopyAO), color('#e8f0f7'), snowCapMask)

      // Subtle organic TSL wind sway anchored cleanly at trunk base
      const heightW = smoothstep(float(1.4), float(10.5), positionGeometry.y)
      const swayX = sin(this.uWindTime.mul(1.55).add(worldXZ().x.mul(0.14)).add(worldXZ().y.mul(0.11)))
        .mul(float(params.windAmp))
        .mul(heightW)
      const swayZ = cos(this.uWindTime.mul(1.25).add(worldXZ().y.mul(0.16)))
        .mul(float(params.windAmp * 0.72))
        .mul(heightW)
      mat.positionNode = positionLocal.add(vec3(swayX, float(0.0), swayZ))

      return mat
    }

    const spruce = buildConiferGeometry({
      seed: 101,
      height: 11.4,
      trunkBaseR: 0.24,
      crownStartFrac: 0.13,
      baseRadius: 2.95,
      tiers: 10,
      boughsPerTier: 7,
      droopFactor: 0.24,
      asymmetry: 0.16
    })

    const scots = buildConiferGeometry({
      seed: 202,
      height: 10.6,
      trunkBaseR: 0.26,
      crownStartFrac: 0.44,
      baseRadius: 3.1,
      tiers: 5,
      boughsPerTier: 6,
      droopFactor: 0.12,
      asymmetry: 0.65
    })

    const maple = buildBroadleafGeometry({
      seed: 303,
      height: 9.8,
      trunkBaseR: 0.28,
      crownRadius: 3.35,
      branches: 6,
      twinStem: false
    })

    const birch = buildBroadleafGeometry({
      seed: 404,
      height: 9.2,
      trunkBaseR: 0.17,
      crownRadius: 2.55,
      branches: 6,
      twinStem: true
    })

    const tundra = buildConiferGeometry({
      seed: 505,
      height: 6.2,
      trunkBaseR: 0.18,
      crownStartFrac: 0.12,
      baseRadius: 2.25,
      tiers: 5,
      boughsPerTier: 6,
      droopFactor: 0.28,
      asymmetry: 0.52
    })

    this.archetypes = {
      'nordic-spruce': {
        species: 'nordic-spruce',
        ...spruce,
        trunkMat: makeBarkMat('conifer', '#b59c87'),
        canopyMat: makeLeafMat({
          species: 'nordic-spruce',
          baseHex: '#2e5946',
          tipHex: '#46745d',
          snowWeight: 0.92,
          leafTex: pbr?.foliageSpruce ?? null,
          windAmp: 0.14
        })
      },
      'scots-pine': {
        species: 'scots-pine',
        ...scots,
        trunkMat: makeBarkMat('conifer', '#c99372'),
        canopyMat: makeLeafMat({
          species: 'scots-pine',
          baseHex: '#2b5542',
          tipHex: '#4c7559',
          snowWeight: 0.35,
          leafTex: pbr?.foliageSpruce ?? null,
          windAmp: 0.18
        })
      },
      'autumn-maple': {
        species: 'autumn-maple',
        ...maple,
        trunkMat: makeBarkMat('conifer', '#a89684'),
        canopyMat: makeLeafMat({
          species: 'autumn-maple',
          baseHex: '#bf2e1f',
          tipHex: '#ed7d24',
          altHex: '#f5c238',
          snowWeight: 0.0,
          leafTex: pbr?.foliageMaple ?? null,
          windAmp: 0.22
        })
      },
      'silver-birch': {
        species: 'silver-birch',
        ...birch,
        trunkMat: makeBarkMat('birch', '#ffffff'),
        canopyMat: makeLeafMat({
          species: 'silver-birch',
          baseHex: '#a89c46',
          tipHex: '#e2cb62',
          altHex: '#82a05e',
          snowWeight: 0.45,
          leafTex: pbr?.foliageBirch ?? null,
          windAmp: 0.24
        })
      },
      'tundra-pine': {
        species: 'tundra-pine',
        ...tundra,
        trunkMat: makeBarkMat('conifer', '#9c8c7e'),
        canopyMat: makeLeafMat({
          species: 'tundra-pine',
          baseHex: '#2d4c43',
          tipHex: '#4a6b5f',
          snowWeight: 0.95,
          leafTex: pbr?.foliageSpruce ?? null,
          windAmp: 0.12
        })
      },
      'riparian-willow': {
        species: 'riparian-willow',
        ...birch,
        trunkMat: makeBarkMat('conifer', '#786858'),
        canopyMat: makeLeafMat({
          species: 'riparian-willow',
          baseHex: '#2c4a26',
          tipHex: '#567c3c',
          altHex: '#3e6231',
          snowWeight: 0.08,
          leafTex: pbr?.foliageBirch ?? null,
          windAmp: 0.28
        })
      },
      'street-linden': {
        species: 'street-linden',
        ...birch,
        trunkMat: makeBarkMat('conifer', '#6a5c4c'),
        canopyMat: makeLeafMat({
          species: 'street-linden',
          baseHex: '#34502a',
          tipHex: '#6a9446',
          altHex: '#4e7a38',
          snowWeight: 0.05,
          leafTex: pbr?.foliageBirch ?? null,
          windAmp: 0.22
        })
      },
      'weeping-willow': {
        species: 'weeping-willow',
        ...birch,
        trunkMat: makeBarkMat('conifer', '#6e6252'),
        canopyMat: makeLeafMat({
          species: 'weeping-willow',
          baseHex: '#4f6b22',
          tipHex: '#9bb24a',
          altHex: '#7a9436',
          snowWeight: 0.04,
          leafTex: pbr?.foliageBirch ?? null,
          windAmp: 0.34
        })
      }
    }
  }

  public update(elapsed: number, snowCover: number): void {
    this.uWindTime.value = elapsed
    this.uSnowCap.value = snowCover
  }

  public dispose(): void {
    for (const arch of Object.values(this.archetypes)) {
      arch.trunkGeom.dispose()
      arch.canopyGeom.dispose()
      arch.trunkMat.dispose()
      arch.canopyMat.dispose()
    }
  }
}
