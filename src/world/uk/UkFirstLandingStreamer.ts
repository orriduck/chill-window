import * as THREE from 'three/webgpu'
import { ASSET_MANIFEST, type AssetRegistry, type ModelKey } from '../../core/Assets'
import type { WorldSpline } from '../WorldSpline'
import {
  DOUBLE_TRACK_CENTER_LAT_M,
  GLOBAL_LOOP_LENGTH_M,
  getStationIndexById,
  getStationStopS
} from '../GlobalRailNetwork'
import { STATION_CENTRE } from '../polar/davisDesign'
import { LERWICK_BORDER_ATLAS_SPEC, LERWICK_FLAG_SPECS } from './lerwickBorderSpec'

const REACH_M = 5_000
const PLACE_M = 2_200
const THURSO_ORIGIN_OFFSET_M = 34.5
const UP = new THREE.Vector3(0, 1, 0)

function wrapDelta(s: number, targetS: number): number {
  const d = s - targetS
  return d - Math.round(d / GLOBAL_LOOP_LENGTH_M) * GLOBAL_LOOP_LENGTH_M
}

function paintFlagCanvas(kind: 'faroe-merkid' | 'uk-paired'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const ctx = c.getContext('2d')
  if (!ctx) return null
  if (kind === 'faroe-merkid') {
    const pal = LERWICK_FLAG_SPECS['faroe-merkid'].paletteHex
    ctx.fillStyle = pal.fieldWhite
    ctx.fillRect(0, 0, 512, 256)
    // Nordic cross (outer blue, inner red)
    ctx.fillStyle = pal.outerCrossNordicBlue
    ctx.fillRect(0, 96, 512, 64)
    ctx.fillRect(140, 0, 64, 256)
    ctx.fillStyle = pal.innerCrossNordicRed
    ctx.fillRect(0, 112, 512, 32)
    ctx.fillRect(156, 0, 32, 256)
  } else {
    const uk = LERWICK_FLAG_SPECS['uk-union-flag'].paletteHex
    const sc = LERWICK_FLAG_SPECS['scottish-saltire'].paletteHex
    // Left half: Union Flag; Right half: Scottish Saltire
    ctx.fillStyle = uk.fieldNavy
    ctx.fillRect(0, 0, 256, 256)
    ctx.strokeStyle = uk.fimbriationWhite
    ctx.lineWidth = 36
    ctx.beginPath()
    ctx.moveTo(0, 0); ctx.lineTo(256, 256)
    ctx.moveTo(256, 0); ctx.lineTo(0, 256)
    ctx.stroke()
    ctx.strokeStyle = uk.crossAndSaltireRed
    ctx.lineWidth = 14
    ctx.beginPath()
    ctx.moveTo(0, 0); ctx.lineTo(256, 256)
    ctx.moveTo(256, 0); ctx.lineTo(0, 256)
    ctx.stroke()
    ctx.fillStyle = uk.fimbriationWhite
    ctx.fillRect(0, 100, 256, 56)
    ctx.fillRect(100, 0, 56, 256)
    ctx.fillStyle = uk.crossAndSaltireRed
    ctx.fillRect(0, 112, 256, 32)
    ctx.fillRect(112, 0, 32, 256)

    // Right half: Scottish Saltire
    ctx.fillStyle = sc.fieldAzure
    ctx.fillRect(256, 0, 256, 256)
    ctx.strokeStyle = sc.saltireWhite
    ctx.lineWidth = 38
    ctx.beginPath()
    ctx.moveTo(256, 0); ctx.lineTo(512, 256)
    ctx.moveTo(512, 0); ctx.lineTo(256, 256)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = false
  tex.needsUpdate = true
  return tex
}

function paintPlaqueCanvas(replacesPart: 'BorderNames' | 'CustomsGantry'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const cell = LERWICK_BORDER_ATLAS_SPEC.cells.find((item) => item.replacesPart === replacesPart)
  if (!cell) return null
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 256
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = cell.backgroundHex
  ctx.fillRect(0, 0, 1024, 256)
  ctx.fillStyle = cell.accentHex
  ctx.fillRect(0, 0, 1024, 18)
  ctx.fillRect(0, 238, 1024, 18)
  ctx.strokeStyle = cell.borderHex
  ctx.lineWidth = 6
  ctx.strokeRect(10, 26, 1004, 204)
  ctx.fillStyle = cell.textHex
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '700 44px "Helvetica Neue", Helvetica, Arial, sans-serif'
  ctx.fillText(cell.primaryText, 512, 106, 960)
  ctx.font = '600 24px "Helvetica Neue", Helvetica, Arial, sans-serif'
  ctx.fillStyle = '#D8E4F0'
  ctx.fillText(cell.secondaryText, 512, 172, 960)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = false
  tex.needsUpdate = true
  return tex
}

const url = (key: ModelKey) => ASSET_MANIFEST[key].url

/**
 * On-demand streamer for UK First Landing stations (`lerwick` customs checkpoint & `thurso` stone hero).
 * Reuses `polar-checkpoint.glb` + `polar-perimeter.glb` read-only with runtime FO <-> UK overlays,
 * and mounts `thurso_station_hero.glb` cleanly at ground level with zero shared GLB mutations.
 */
export class UkFirstLandingStreamer {
  readonly group = new THREE.Group()
  private readonly lerwickStopS = getStationStopS(getStationIndexById('lerwick'))
  private readonly thursoStopS = getStationStopS(getStationIndexById('thurso'))
  private readonly wanted = new Set<ModelKey>()
  private readonly ownedTextures: THREE.Texture[] = []
  private readonly ownedMaterials: THREE.Material[] = []
  private lerwickNode: THREE.Group | null = null
  private thursoNode: THREE.Group | null = null
  private rebase = -1
  private lastS = NaN
  private readonly origin = new THREE.Vector3()

  constructor(private readonly assets: AssetRegistry) {
    this.group.name = 'UkFirstLanding'
  }

  private request(key: ModelKey): void {
    if (this.wanted.has(key)) return
    this.wanted.add(key)
    void this.assets.loadRegionAsset(url(key)).then(() => {
      if (!this.wanted.has(key)) this.assets.releaseRegionAsset(url(key))
      this.lastS = NaN
    }).catch((err) => console.warn('UK First Landing asset unavailable', key, err))
  }

  private fitMatrix(line: WorldSpline, startS: number, endS: number, size: number, lateralOffset: number, flip180 = false): THREE.Matrix4 {
    const p0 = line.sampleLocal(startS)
    const p1 = line.sampleLocal(endS)
    const first = p0.pos.clone().addScaledVector(p0.flatRight, lateralOffset)
    const last = p1.pos.clone().addScaledVector(p1.flatRight, lateralOffset)
    const z = first.clone().sub(last).divideScalar(flip180 ? size : -size)
    const x = UP.clone().cross(z).normalize()
    return new THREE.Matrix4().makeBasis(x, UP, z).setPosition(first.lerp(last, 0.5))
  }

  private buildLerwick(): THREE.Group | null {
    const cpTemplate = this.assets.getRegionTemplate(url('polar-checkpoint'))
    if (!cpTemplate) return null
    const root = new THREE.Group()
    root.name = 'LerwickCustomsCheckpoint'
    const cp = cpTemplate.clone(true)

    const foTex = paintFlagCanvas('faroe-merkid')
    const ukTex = paintFlagCanvas('uk-paired')
    const namesTex = paintPlaqueCanvas('BorderNames')
    const gantryTex = paintPlaqueCanvas('CustomsGantry')
    for (const t of [foTex, ukTex, namesTex, gantryTex]) {
      if (t) this.ownedTextures.push(t)
    }

    const makeOverlayMat = (tex: THREE.CanvasTexture | null, emissiveMax: number): THREE.MeshStandardNodeMaterial | null => {
      if (!tex) return null
      const mat = new THREE.MeshStandardNodeMaterial({
        color: '#ffffff',
        map: tex,
        emissive: '#ffffff',
        emissiveMap: tex,
        emissiveIntensity: Math.min(0.42, emissiveMax),
        roughness: 0.34,
        metalness: 0.08
      })
      this.ownedMaterials.push(mat)
      return mat
    }

    const swaps: Record<string, THREE.MeshStandardNodeMaterial | null> = {
      CanadaFlag: makeOverlayMat(foTex, 0.36),
      GreenlandFlag: makeOverlayMat(ukTex, 0.36),
      BorderNames: makeOverlayMat(namesTex, 0.42),
      CustomsGantry: makeOverlayMat(gantryTex, 0.44)
    }

    cp.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      obj.receiveShadow = true
      const swap = swaps[obj.name]
      if (swap) obj.material = swap
    })
    root.add(cp)

    const perimTemplate = this.assets.getRegionTemplate(url('polar-perimeter'))
    if (perimTemplate) {
      for (const endSign of [-1, 1] as const) {
        for (let k = 0; k < 4; k++) {
          const panel = perimTemplate.clone(true)
          panel.position.z = endSign * (108 + k * 12)
          panel.traverse((o) => { if (o instanceof THREE.Mesh) o.receiveShadow = true })
          root.add(panel)
        }
      }
    }
    this.group.add(root)
    return root
  }

  private buildThurso(): THREE.Group | null {
    const heroTemplate = this.assets.getRegionTemplate(url('thurso-station-hero'))
    if (!heroTemplate) return null
    const root = new THREE.Group()
    root.name = 'ThursoGroundHero'
    const hero = heroTemplate.clone(true)
    hero.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      obj.receiveShadow = true
      obj.castShadow = true
    })
    root.add(hero)
    this.group.add(root)
    return root
  }

  update(line: WorldSpline, s: number): void {
    const dLerwick = wrapDelta(s, this.lerwickStopS)
    const dThurso = wrapDelta(s, this.thursoStopS)
    const nearLerwick = Math.abs(dLerwick) <= REACH_M
    const nearThurso = Math.abs(dThurso) <= REACH_M

    if (!nearLerwick && !nearThurso) {
      if (this.wanted.size) this.dispose()
      return
    }

    if (nearLerwick) {
      this.request('polar-checkpoint')
      this.request('polar-perimeter')
    }
    if (nearThurso) {
      this.request('thurso-station-hero')
    }

    this.group.position.subVectors(this.origin, line.originOffset)
    if (Math.abs(s - this.lastS) < 48 && this.rebase === line.getRebaseVersion()) return
    this.lastS = s
    this.rebase = line.getRebaseVersion()

    const lerwickBaseS = s - dLerwick
    if (Math.abs(dLerwick) <= PLACE_M) {
      this.lerwickNode ??= this.buildLerwick()
      if (this.lerwickNode) {
        const mid = lerwickBaseS + STATION_CENTRE
        const mat = this.fitMatrix(line, mid - 102, mid + 102, 204, DOUBLE_TRACK_CENTER_LAT_M, true)
        this.lerwickNode.matrixAutoUpdate = false
        this.lerwickNode.matrix.copy(mat)
        this.lerwickNode.visible = true
      }
    } else if (this.lerwickNode) {
      this.lerwickNode.visible = false
    }

    const thursoBaseS = s - dThurso
    if (Math.abs(dThurso) <= PLACE_M) {
      this.thursoNode ??= this.buildThurso()
      if (this.thursoNode) {
        // Rotate 180 deg around Y at stopS + 23 m so buffer stops sit +2.7 m ahead of Car 01 nose,
        // the 170.4 m Platform 1 + timber canopy sit alongside the entire parked consist on +X (left),
        // and the Caithness stone headhouse stands clear ahead of the buffers.
        const originS = thursoBaseS + THURSO_ORIGIN_OFFSET_M
        const p0 = line.sampleLocal(originS)
        const p1 = line.sampleLocal(originS - 20)
        const z = p1.pos.clone().sub(p0.pos).normalize()
        const x = UP.clone().cross(z).normalize()
        const mat = new THREE.Matrix4().makeBasis(x, UP, z).setPosition(p0.pos)
        this.thursoNode.matrixAutoUpdate = false
        this.thursoNode.matrix.copy(mat)
        this.thursoNode.visible = true
      }
    } else if (this.thursoNode) {
      this.thursoNode.visible = false
    }

    this.origin.copy(line.originOffset)
    this.group.position.set(0, 0, 0)
  }

  dispose(): void {
    this.group.clear()
    this.lerwickNode = null
    this.thursoNode = null
    for (const m of this.ownedMaterials) m.dispose()
    this.ownedMaterials.length = 0
    for (const t of this.ownedTextures) t.dispose()
    this.ownedTextures.length = 0
    for (const key of this.wanted) this.assets.releaseRegionAsset(url(key))
    this.wanted.clear()
    this.lastS = NaN
  }
}
