import * as THREE from 'three/webgpu'
import {
  abs,
  cameraPosition,
  color,
  dot,
  float,
  mix,
  positionWorld,
  pow,
  smoothstep,
  uniform,
  uv,
  vec2
} from 'three/tsl'
import { tslFbm3 } from '../core/tslNoise'
import { disposeObject3D } from '../core/disposeUtils'
import type { WeatherPreset } from '../store/trainStore'
import { sceneryFloor } from '../world/GlobalRailNetwork'
import { insideStationKitCity, type StopWorldPos } from '../world/stations/stationKits'
import { sampleLandformWeights } from '../world/TerrainPatchField'
import { WorldSpline, sampleCorridorTerrainHeight } from '../world/WorldSpline'
import { worldXZ } from '../core/worldAnchor'
import { easeToward } from './atmosphereOptics'

const MAX_MIST_RIBBONS = 24
const MIST_STEP_M = 140
export const VALLEY_MIST_STATION_FACTOR_CUTOFF = 0.05

/** Target mist ribbon opacity: strictly 0 in clear weather so no mist sheet appears on clear days. */
export function valleyMistTargetOpacity(weather: WeatherPreset, marsh: number, riverForest: number): number {
  if (weather === 'clear') return 0
  const weatherBoost = weather === 'mist' ? 0.42 : weather === 'snow' ? 0.24 : 0.28
  const marshMistBoost = marsh * 0.16 + riverForest * 0.08
  return Math.min(0.46, weatherBoost + marshMistBoost)
}

/**
 * Overland-Grade Ground-Hugging Volumetric Valley & Fjord Mist Ribbon System (`ValleyMistSystem`):
 * Drifting multi-layer TSL mist strata hovering smoothly across fjord coves, autumn river valleys,
 * and snowy glacial hollows with fBM-warped radial edge fade, view-grazing fade, near-camera dissolve,
 * and Rayleigh/Mie forward sun scattering — batched into ONE single-draw-call `InstancedMesh`!
 */
export class ValleyMistSystem {
  public readonly group = new THREE.Group()

  private readonly spline: WorldSpline
  private readonly geom: THREE.PlaneGeometry
  private readonly mat: THREE.MeshBasicNodeMaterial
  private readonly mesh: THREE.InstancedMesh

  private readonly uTime = uniform(0.0)
  private readonly uMistOpacity = uniform(0.0)
  private readonly uSunDir = uniform(new THREE.Vector3(0.5, 0.3, 0.6))
  private readonly uSunColor = uniform(new THREE.Color('#ffebc2'))
  private readonly uSkyHorizon = uniform(new THREE.Color('#c2dcf0'))
  private readonly uSkyZenith = uniform(new THREE.Color('#1f59a4'))
  private readonly uDaylight = uniform(0.8)

  private lastMistStep = Number.NaN
  private stopWorldPosVersion = -1
  private stopWorldPosFn?: StopWorldPos

  private getStopWorldPos(): StopWorldPos {
    const v = this.spline.getRebaseVersion()
    if (!this.stopWorldPosFn || v !== this.stopWorldPosVersion) {
      this.stopWorldPosVersion = v
      this.stopWorldPosFn = (stopS) => {
        const { worldPos } = this.spline.sampleLocal(stopS)
        return { x: worldPos.x, y: worldPos.y, z: worldPos.z }
      }
    }
    return this.stopWorldPosFn
  }

  public getDiagnostics(): { opacity: number; ribbonCount: number; visible: boolean } {
    return {
      opacity: this.uMistOpacity.value,
      ribbonCount: this.mesh.count,
      visible: this.mesh.visible
    }
  }

  constructor(spline: WorldSpline) {
    this.spline = spline
    this.group.name = 'ValleyMistSystem'

    this.geom = new THREE.PlaneGeometry(1, 1, 1, 1)
    this.geom.rotateX(-Math.PI / 2)

    this.mat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true
    })

    // Multi-scale drifting fBM wisps + warped radial edge fade (zero hard quad edges!)
    const driftA = tslFbm3(
      worldXZ().mul(0.011).add(vec2(this.uTime.mul(0.018), this.uTime.mul(-0.012)))
    )
    const driftB = tslFbm3(
      worldXZ().mul(0.024).add(vec2(this.uTime.mul(-0.014), this.uTime.mul(0.016)))
    )
    const wisp = driftA.mul(0.64).add(driftB.mul(0.36))

    const cUv = uv().sub(0.5).mul(2.0)
    const warpedDist = cUv.length().add(driftA.sub(0.5).mul(0.45))
    const radialFade = float(1.0).sub(smoothstep(float(0.15), float(0.95), warpedDist))

    // Grazing-angle fade & near-camera dissolve so ribbons never show flat edges or wash out the lens
    const viewVec = positionWorld.sub(cameraPosition)
    const camDist = viewVec.length().max(float(0.001))
    const viewDir = viewVec.div(camDist)
    const grazingFade = smoothstep(float(0.03), float(0.24), abs(viewDir.y))
    const nearCamFade = smoothstep(float(14.0), float(46.0), camDist)

    // Luminous silver-amber wetland & alpine mist scattering (crisp silver-blue shadows + golden sun forward glow, ZERO muddy brown!)
    const sunAlign = dot(viewDir, this.uSunDir).clamp(0.0, 1.0)
    const mieForward = pow(sunAlign, float(3.6)).mul(this.uDaylight.mul(0.50).add(0.22)).clamp(0.0, 0.78)
    const coolBase = mix(
      mix(color('#253b54'), this.uSkyZenith, float(0.32)),
      mix(color('#c6d9e8'), this.uSkyHorizon, float(0.45)),
      this.uDaylight
    )
    const warmSun = mix(color('#f2e4cc'), this.uSunColor, float(0.58))

    this.mat.colorNode = mix(coolBase, warmSun, mieForward)
    this.mat.opacityNode = radialFade
      .mul(smoothstep(float(0.28), float(0.84), wisp))
      .mul(grazingFade)
      .mul(nearCamFade)
      .mul(this.uMistOpacity)
      .clamp(0.0, 0.38)

    this.mesh = new THREE.InstancedMesh(this.geom, this.mat, MAX_MIST_RIBBONS)
    this.mesh.name = 'ValleyMistRibbons'
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.castShadow = false
    this.mesh.receiveShadow = false
    this.group.add(this.mesh)
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    this.group.position.sub(delta)
  }

  public rebuildAround(trainS: number): void {
    this.group.position.set(0, 0, 0)
    this.lastMistStep = Number.NaN
    this.populateMist(trainS)
  }

  public update(
    trainS: number,
    elapsed: number,
    weather: WeatherPreset,
    atmosphereInfo: {
      sunDir: THREE.Vector3
      sunColor: THREE.Color
      skyHorizon: THREE.Color
      skyZenith: THREE.Color
      daylightFactor: number
    },
    easeDt?: number
  ): void {
    this.uTime.value = elapsed
    this.uSunDir.value.copy(atmosphereInfo.sunDir)
    this.uSunColor.value.copy(atmosphereInfo.sunColor)
    this.uSkyHorizon.value.copy(atmosphereInfo.skyHorizon)
    this.uSkyZenith.value.copy(atmosphereInfo.skyZenith)
    this.uDaylight.value = atmosphereInfo.daylightFactor

    const lwNow = sampleLandformWeights(trainS, -40)
    const target = valleyMistTargetOpacity(weather, lwNow.marsh, lwNow.riverForest)
    this.uMistOpacity.value = easeDt === undefined ? target : easeToward(this.uMistOpacity.value, target, easeDt)

    const stepIdx = sceneryFloor(trainS, MIST_STEP_M)
    if (stepIdx !== this.lastMistStep) {
      this.populateMist(trainS)
    }
    this.mesh.visible = this.mesh.count > 0 && this.uMistOpacity.value > 0.001
  }

  private populateMist(trainS: number): void {
    this.group.position.set(0, 0, 0)
    const centerS = sceneryFloor(trainS, MIST_STEP_M)
    this.lastMistStep = centerS
    const stopPos = this.getStopWorldPos()

    const dummy = new THREE.Object3D()
    let count = 0

    for (let st = -2; st <= 5 && count < MAX_MIST_RIBBONS; st++) {
      const s = centerS + st * MIST_STEP_M + 60
      const smp = this.spline.sampleLocal(s)
      if (smp.stationFactor > VALLEY_MIST_STATION_FACTOR_CUTOFF) continue
      if (insideStationKitCity(s, smp.worldPos.x, smp.worldPos.z, stopPos)) continue

      const lw = sampleLandformWeights(s, -40)
      const isWetBasin = lw.marsh + lw.riverForest + lw.coast > 0.28

      // Place 2-3 layered mist strata over wetland marshes, riparian rivers, fjord coves, and low alpine hollows!
      const layers: [number, number, number, number, number][] =
        lw.marsh > 0.24
          ? [
              [-32, 1.4, 185, 240, 0.12],
              [28, 2.2, 170, 225, -0.18],
              [-14, 3.8, 200, 255, 0.26]
            ]
          : isWetBasin
            ? [
                [34, 2.4, 165, 220, 0.14],
                [-36, 4.8, 175, 240, -0.22],
                [12, 7.6, 195, 260, 0.35]
              ]
            : [
                [65, 3.2, 155, 210, 0.28],
                [-62, 5.4, 165, 225, -0.32]
              ]

      for (const [lat, hOff, width, depth, rot] of layers) {
        if (count >= MAX_MIST_RIBBONS) break
        const worldX = smp.worldPos.x + smp.flatRight.x * lat
        const worldZ = smp.worldPos.z + smp.flatRight.z * lat
        if (insideStationKitCity(s, worldX, worldZ, stopPos)) continue
        const groundY = sampleCorridorTerrainHeight(
          s,
          lat,
          smp.elevation,
          smp.viaductFactor,
          smp.stationFactor,
          smp.fjordWeight,
          smp.tunnelFactor,
          smp.frozenLake
        )
        const baseY = isWetBasin ? Math.max(0.3, groundY) : groundY
        const wx = smp.pos.x + smp.flatRight.x * lat
        const wz = smp.pos.z + smp.flatRight.z * lat

        dummy.position.set(wx, baseY + hOff, wz)
        dummy.rotation.set(0, Math.atan2(smp.tangent.x, smp.tangent.z) + rot, 0)
        dummy.scale.set(width, 1, depth)
        dummy.updateMatrix()
        this.mesh.setMatrixAt(count++, dummy.matrix)
      }
    }

    this.mesh.count = count
    this.mesh.visible = count > 0 && this.uMistOpacity.value > 0.001
    if (count > 0) this.mesh.instanceMatrix.needsUpdate = true
  }

  public dispose(): void {
    this.geom.dispose()
    this.mat.dispose()
    disposeObject3D(this.group)
  }
}
