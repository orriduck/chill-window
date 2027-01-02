import * as THREE from 'three/webgpu'
import { ASSET_MANIFEST, type AssetRegistry, type ModelKey } from '../../core/Assets'
import type { ExternalHeroPoolRegistration } from '../../stations/StationBuilder'
import type { WorldSpline } from '../WorldSpline'
import {
  GLOBAL_LOOP_LENGTH_M,
  getStationIndexById,
  getStationStopS
} from '../GlobalRailNetwork'

const REACH_M = 5_000
const PLACE_M = 2_200
const UP = new THREE.Vector3(0, 1, 0)

export interface NorthAtlanticStationSpec {
  readonly stationId: 'reykjavik' | 'hofn' | 'torshavn'
  readonly modelKey: ModelKey
  /**
   * Longitudinal offset (m) from `stopS` where the hero GLB origin `(0, 0, 0)` on Track 1 railhead sits.
   * Aligned so all 8 passenger coaches (`[-169.6, -18.9] m`) dock cleanly along Platform 1 and the
   * 1st-class `lounge` window seat (`along = -75.4 m` on odd-reversal North Atlantic stops) frames the
   * heated glazed waiting hall and primary station enamel sign squarely.
   */
  readonly originOffsetM: number
  /** Canonical platform side (+1 left / +X, -1 right / -X), matching `getStationPlatformSide`. */
  readonly platformSide: 1 | -1
  readonly glowDayScale: number
  readonly glowNightScale: number
  readonly signDayEmissive: number
  readonly signNightEmissive: number
}

export const NORTH_ATLANTIC_STATION_SPECS: readonly NorthAtlanticStationSpec[] = [
  {
    stationId: 'reykjavik',
    modelKey: 'reykjavik-station-hero',
    originOffsetM: -84.0,
    platformSide: 1,
    glowDayScale: 0.55,
    glowNightScale: 2.2,
    signDayEmissive: 0.24,
    signNightEmissive: 0.78
  },
  {
    stationId: 'hofn',
    modelKey: 'hofn-station-halt',
    originOffsetM: -78.0,
    platformSide: -1,
    glowDayScale: 0.55,
    glowNightScale: 2.2,
    signDayEmissive: 0.24,
    signNightEmissive: 0.78
  },
  {
    stationId: 'torshavn',
    modelKey: 'torshavn-station-hero',
    originOffsetM: -82.0,
    platformSide: 1,
    glowDayScale: 0.65,
    glowNightScale: 2.6,
    signDayEmissive: 0.24,
    signNightEmissive: 0.78
  }
] as const

interface MountedHeroState {
  readonly spec: NorthAtlanticStationSpec
  readonly stationIndex: number
  readonly stopS: number
  node: THREE.Group | null
  canopyLights: THREE.Vector3[]
  travelers: { localX: number; localZ: number; baseYaw: number; coatPaletteIdx: number }[]
  glowMats: { mat: THREE.MeshStandardMaterial; baseIntensity: number }[]
  signMats: THREE.MeshStandardMaterial[]
  poolRegistered: boolean
}

function wrapDelta(s: number, targetS: number): number {
  const d = s - targetS
  return d - Math.round(d / GLOBAL_LOOP_LENGTH_M) * GLOBAL_LOOP_LENGTH_M
}

const url = (key: ModelKey) => ASSET_MANIFEST[key].url

/**
 * On-demand regional streamer for the three bespoke Blender 5.3 North Atlantic station heroes:
 * `reykjavik_station_hero.glb`, `hofn_station_halt.glb`, and `torshavn_station_hero.glb`.
 *
 * Keeps all three GLBs lazily streamed outside the boot bundle, aligns them directly to the
 * canonical Track 1 railhead basis `(+X left, +Y up, +Z forward)`, modulates warm interior glow &
 * backlit signage across daylight -> twilight without mutating cached templates, and wires their
 * `socket_canopy_light_0..1` + `socket_traveler_0..3` sockets into `StationManager`'s permanent
 * 2-PointLight canopy pool and 4-traveler pool (zero runtime lights added).
 */
export class NorthAtlanticStationStreamer {
  readonly group = new THREE.Group()
  private readonly stations: MountedHeroState[]
  private readonly wanted = new Set<ModelKey>()
  private readonly failed = new Set<ModelKey>()
  private readonly ownedMaterials: THREE.Material[] = []
  private onPoolSet: ((entry: ExternalHeroPoolRegistration) => void) | null = null
  private onPoolClear: ((stationId: string) => void) | null = null
  private rebase = -1
  private lastS = NaN
  private lastDusk = -1
  private readonly origin = new THREE.Vector3()
  private readonly tmpFwd = new THREE.Vector3()
  private readonly tmpLeft = new THREE.Vector3()
  private readonly tmpMat = new THREE.Matrix4()
  private readonly tmpQuat = new THREE.Quaternion()

  constructor(private readonly assets: AssetRegistry) {
    this.group.name = 'NorthAtlanticStations'
    this.stations = NORTH_ATLANTIC_STATION_SPECS.map((spec) => {
      const stationIndex = getStationIndexById(spec.stationId)
      return {
        spec,
        stationIndex,
        stopS: getStationStopS(stationIndex),
        node: null,
        canopyLights: [],
        travelers: [],
        glowMats: [],
        signMats: [],
        poolRegistered: false
      }
    })
  }

  setPoolCallbacks(
    onSet: (entry: ExternalHeroPoolRegistration) => void,
    onClear: (stationId: string) => void
  ): void {
    this.onPoolSet = onSet
    this.onPoolClear = onClear
    // Force re-registration on next update if a hero is already mounted.
    this.lastS = NaN
  }

  /** True when the train is within mounting range of a North Atlantic hero whose GLB is still fetching or unmounted. */
  isLoadingNear(s: number): boolean {
    for (const st of this.stations) {
      if (Math.abs(wrapDelta(s, st.stopS)) <= PLACE_M) {
        if (!this.failed.has(st.spec.modelKey) && (!this.assets.getRegionTemplate(url(st.spec.modelKey)) || !st.node)) {
          return true
        }
      }
    }
    return false
  }

  private request(key: ModelKey): void {
    if (this.wanted.has(key) || this.failed.has(key)) return
    this.wanted.add(key)
    void this.assets.loadRegionAsset(url(key)).then(() => {
      if (!this.wanted.has(key)) this.assets.releaseRegionAsset(url(key))
      this.lastS = NaN
    }).catch((err) => {
      this.failed.add(key)
      console.warn('North Atlantic station hero unavailable', key, err)
    })
  }

  private buildHero(st: MountedHeroState): THREE.Group | null {
    const template = this.assets.getRegionTemplate(url(st.spec.modelKey))
    if (!template) return null

    const root = new THREE.Group()
    root.name = `NorthAtlanticHero_${st.spec.stationId}`
    const hero = template.clone(true)
    hero.updateMatrixWorld(true)

    const canopyLights: THREE.Vector3[] = []
    const travelers: { localX: number; localZ: number; baseYaw: number; coatPaletteIdx: number }[] = []
    const glowMats: { mat: THREE.MeshStandardMaterial; baseIntensity: number }[] = []
    const signMats: THREE.MeshStandardMaterial[] = []
    const clonedMatMap = new Map<THREE.Material, THREE.Material>()
    const tmpPos = new THREE.Vector3()

    const baseFacing = st.spec.platformSide > 0 ? -Math.PI * 0.5 : Math.PI * 0.5

    hero.traverse((obj) => {
      if (/^socket_canopy_light_/i.test(obj.name) && canopyLights.length < 2) {
        obj.getWorldPosition(tmpPos)
        canopyLights.push(tmpPos.clone())
        return
      }
      if (/^socket_traveler_/i.test(obj.name) && travelers.length < 4) {
        obj.getWorldPosition(tmpPos)
        const idx = travelers.length
        const yawJitter = ((idx % 2 === 0 ? 1 : -1) * 0.14) + (idx - 1.5) * 0.05
        travelers.push({
          localX: tmpPos.x,
          localZ: tmpPos.z,
          baseYaw: baseFacing + yawJitter,
          coatPaletteIdx: (st.stationIndex + idx * 2) % 6
        })
        return
      }

      if (!(obj instanceof THREE.Mesh)) return
      const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material
      if (!srcMat) return

      const name = obj.name
      const matName = srcMat.name || ''
      const isGlass =
        Boolean((srcMat as THREE.MeshStandardMaterial).transparent) ||
        /glaz|glass/i.test(name) ||
        /glaz|glass/i.test(matName)
      const isGlow = /glow/i.test(name) || /glow/i.test(matName)
      const isSign = /sign/i.test(name) || /sign/i.test(matName)

      if (isGlass) {
        obj.castShadow = false
        obj.receiveShadow = false
        let mat = clonedMatMap.get(srcMat)
        if (!mat) {
          const cloned = srcMat.clone()
          cloned.depthWrite = false
          clonedMatMap.set(srcMat, cloned)
          this.ownedMaterials.push(cloned)
          mat = cloned
        }
        obj.material = mat
        return
      }

      if (isGlow && srcMat instanceof THREE.MeshStandardMaterial) {
        obj.castShadow = false
        obj.receiveShadow = false
        let mat = clonedMatMap.get(srcMat) as THREE.MeshStandardMaterial | undefined
        if (!mat) {
          mat = srcMat.clone()
          clonedMatMap.set(srcMat, mat)
          this.ownedMaterials.push(mat)
          glowMats.push({ mat, baseIntensity: Math.max(0.5, mat.emissiveIntensity || 1.0) })
        }
        obj.material = mat
        return
      }

      if (isSign && srcMat instanceof THREE.MeshStandardMaterial) {
        obj.castShadow = false
        obj.receiveShadow = true
        let mat = clonedMatMap.get(srcMat) as THREE.MeshStandardMaterial | undefined
        if (!mat) {
          mat = srcMat.clone()
          clonedMatMap.set(srcMat, mat)
          this.ownedMaterials.push(mat)
          signMats.push(mat)
        }
        obj.material = mat
        return
      }

      obj.castShadow = true
      obj.receiveShadow = true
    })

    st.canopyLights = canopyLights
    st.travelers = travelers
    st.glowMats = glowMats
    st.signMats = signMats

    root.add(hero)
    this.group.add(root)
    return root
  }

  private applyLighting(daylightFactor: number): void {
    const dusk = THREE.MathUtils.clamp((0.68 - daylightFactor) / 0.56, 0, 1)
    if (Math.abs(dusk - this.lastDusk) < 0.015) return
    this.lastDusk = dusk

    for (const st of this.stations) {
      if (!st.node) continue
      const glowScale = THREE.MathUtils.lerp(st.spec.glowDayScale, st.spec.glowNightScale, dusk)
      for (const entry of st.glowMats) {
        entry.mat.emissiveIntensity = entry.baseIntensity * glowScale
      }
      const signEmissive = THREE.MathUtils.lerp(st.spec.signDayEmissive, st.spec.signNightEmissive, dusk)
      for (const mat of st.signMats) {
        mat.emissiveIntensity = signEmissive
      }
    }
  }

  update(line: WorldSpline, s: number, daylightFactor = 0.85): void {
    let anyNear = false
    for (const st of this.stations) {
      const d = wrapDelta(s, st.stopS)
      if (Math.abs(d) <= REACH_M) {
        anyNear = true
        this.request(st.spec.modelKey)
      }
    }

    if (!anyNear) {
      if (this.wanted.size > 0) this.dispose()
      return
    }

    this.group.position.subVectors(this.origin, line.originOffset)

    const needsRebase = this.rebase !== line.getRebaseVersion()
    const needsPlacement = !Number.isFinite(this.lastS) || Math.abs(s - this.lastS) >= 48 || needsRebase

    if (needsPlacement) {
      this.lastS = s
      this.rebase = line.getRebaseVersion()
      this.origin.copy(line.originOffset)
      this.group.position.set(0, 0, 0)

      for (const st of this.stations) {
        const d = wrapDelta(s, st.stopS)
        const baseS = s - d
        if (Math.abs(d) <= PLACE_M) {
          if (!st.node) {
            st.node = this.buildHero(st)
            this.lastDusk = -1
          }
          if (st.node) {
            const originS = baseS + st.spec.originOffsetM
            const smp = line.sampleLocal(originS)
            this.tmpFwd.set(smp.tangent.x, 0, smp.tangent.z).normalize()
            this.tmpLeft.crossVectors(UP, this.tmpFwd).normalize()
            this.tmpMat.makeBasis(this.tmpLeft, UP, this.tmpFwd).setPosition(smp.pos)
            st.node.matrixAutoUpdate = false
            st.node.matrix.copy(this.tmpMat)
            st.node.visible = true

            if (this.onPoolSet && (st.canopyLights.length > 0 || st.travelers.length > 0)) {
              this.tmpQuat.setFromRotationMatrix(this.tmpMat)
              this.onPoolSet({
                stationId: st.spec.stationId,
                stationIndex: st.stationIndex,
                stopS: baseS,
                worldAnchor: smp.pos.clone(),
                basisQuat: this.tmpQuat.clone(),
                canopyLights: st.canopyLights,
                travelers: st.travelers
              })
              st.poolRegistered = true
            }
          }
        } else {
          if (st.node) st.node.visible = false
          if (st.poolRegistered) {
            this.onPoolClear?.(st.spec.stationId)
            st.poolRegistered = false
          }
        }
      }
    }

    this.applyLighting(daylightFactor)
  }

  dispose(): void {
    for (const st of this.stations) {
      if (st.poolRegistered) {
        this.onPoolClear?.(st.spec.stationId)
        st.poolRegistered = false
      }
      st.node = null
      st.canopyLights = []
      st.travelers = []
      st.glowMats = []
      st.signMats = []
    }
    this.group.clear()
    for (const mat of this.ownedMaterials) mat.dispose()
    this.ownedMaterials.length = 0
    for (const key of this.wanted) this.assets.releaseRegionAsset(url(key))
    this.wanted.clear()
    this.failed.clear()
    this.lastS = NaN
    this.lastDusk = -1
  }
}
