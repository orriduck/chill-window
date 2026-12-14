import * as THREE from 'three/webgpu'
import {
  abs,
  cameraPosition,
  color,
  cos,
  exp,
  float,
  mix,
  positionWorld,
  pow,
  reflect,
  sin,
  smoothstep,
  vec2,
  vec3
} from 'three/tsl'
import { tslFbm3, tslRidgedFbm2 } from '../core/tslNoise'

export interface WaterOpticsUniforms {
  uTime: THREE.UniformNode<'float', number>
  uSunDir: THREE.UniformNode<'vec3', THREE.Vector3>
  uSkyHorizon: THREE.UniformNode<'color', THREE.Color>
  uSkyZenith: THREE.UniformNode<'color', THREE.Color>
  uSunColor: THREE.UniformNode<'color', THREE.Color>
  uDaylight: THREE.UniformNode<'float', number>
  uFrozenLake: THREE.UniformNode<'float', number>
  uAuroraVisibility: THREE.UniformNode<'float', number>
  uMarshWater: THREE.UniformNode<'float', number>
  uBridgeCenter?: THREE.UniformNode<'vec3', THREE.Vector3>
  uBridgeForward?: THREE.UniformNode<'vec3', THREE.Vector3>
  uBridgeShadowActive?: THREE.UniformNode<'float', number>
}

/**
 * Cinema-grade WebGPU/TSL Fjord, River & Frozen Arctic Mirror Lake Water Material:
 * - Dual-scrolling multi-octave TSL normal perturbation (capillary ripples + gentle fjord swells)
 * - Crisp dual-lobe GGX sun & moonlight specular sunpath
 * - Analytical Schlick Fresnel reflections mirroring live zenith/horizon sky, golden clouds & northern aurora
 * - Beer-Lambert coastal spectral absorption + subtle icy shoreline/pressure-ridge detail
 */
export function createCinematicWaterMaterial(
  u: WaterOpticsUniforms
): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: false,
    depthWrite: true,
    fog: true
  })

  const wPos = positionWorld
  const t = u.uTime
  const liquidMask = float(1.0).sub(u.uFrozenLake)

  // 1. Multi-octave dual-scrolling wave height & analytical normal perturbation
  //    (Low-freq fjord swells + mid chop + crisp dual-scrolling capillary ripples)
  const swellUvA = wPos.xz.mul(0.036).add(vec2(t.mul(0.055), t.mul(0.032)))
  const swellUvB = wPos.xz.mul(0.078).add(vec2(t.mul(-0.048), t.mul(0.068)))
  const capUvA = wPos.xz.mul(0.32).add(vec2(t.mul(0.24), t.mul(-0.18)))
  const capUvB = wPos.xz.mul(0.58).add(vec2(t.mul(-0.21), t.mul(0.29)))

  const swA = tslFbm3(swellUvA)
  const swB = tslFbm3(swellUvB)
  const capA = tslFbm3(capUvA)
  const capB = tslFbm3(capUvB)

  // Analytical directional capillary derivatives for crisp glittering micro-facets!
  const ph1 = wPos.x.mul(0.42).add(wPos.z.mul(0.28)).add(t.mul(2.1))
  const ph2 = wPos.x.mul(-0.31).add(wPos.z.mul(0.52)).sub(t.mul(1.75))
  const ph3 = wPos.x.mul(0.88).sub(wPos.z.mul(0.64)).add(t.mul(3.1))
  const ph4 = wPos.x.mul(-0.74).sub(wPos.z.mul(0.92)).sub(t.mul(2.6))

  const viewVec = cameraPosition.sub(wPos)
  const camDist = viewVec.length()
  const viewDir = viewVec.div(camDist.max(float(0.001)))
  // Distance-aware micro-ripple attenuation prevents far-field aliasing while keeping crisp sparkles!
  const detailFade = float(1.0).sub(smoothstep(float(120.0), float(750.0), camDist)).mul(0.75).add(0.25)

  const calmFactor = float(1.0).sub(u.uMarshWater.mul(0.58))
  const swellAmp = mix(float(0.22), float(0.025), u.uFrozenLake).mul(calmFactor)
  const capAmp = float(0.14).mul(liquidMask).mul(detailFade).mul(calmFactor)

  const nx = swA
    .sub(0.5)
    .mul(swellAmp)
    .add(capA.sub(0.5).mul(capAmp))
    .add(
      cos(ph1)
        .mul(0.036)
        .add(cos(ph2).mul(-0.028))
        .add(cos(ph3).mul(0.024).mul(detailFade))
        .add(cos(ph4).mul(-0.020).mul(detailFade))
        .mul(liquidMask)
    )

  const nz = swB
    .sub(0.5)
    .mul(swellAmp)
    .add(capB.sub(0.5).mul(capAmp))
    .add(
      cos(ph1)
        .mul(0.024)
        .add(cos(ph2).mul(0.042))
        .add(cos(ph3).mul(-0.018).mul(detailFade))
        .add(cos(ph4).mul(-0.026).mul(detailFade))
        .mul(liquidMask)
    )

  const waterNormal = vec3(nx, float(1.0), nz).normalize()

  // 2. Analytical Schlick Fresnel (F0 = 0.02 for water, boosted subtly on glazed glacial ice)
  const ndotv = waterNormal.dot(viewDir).clamp(0.0, 1.0)
  const schlick = float(0.02).add(float(0.98).mul(pow(float(1.0).sub(ndotv), float(5.0))))
  const fresnel = mix(schlick.clamp(0.04, 0.96), schlick.mul(0.72).add(0.18).clamp(0.18, 0.92), u.uFrozenLake)

  // 3. Spectral Beer-Lambert Fjord / River Water Volume Absorption
  const waveHeight = swA.mul(0.55).add(swB.mul(0.45))
  const estDepth = float(1.8).add(waveHeight.mul(5.2))
  const transR = exp(estDepth.mul(-0.68))
  const transG = exp(estDepth.mul(-0.25))
  const transB = exp(estDepth.mul(-0.14))
  const shallowBed = color('#3f615d')
  const deepVol = color('#081e2f')
  const fjordBody = vec3(
    mix(deepVol.r, shallowBed.r, transR),
    mix(deepVol.g, shallowBed.g, transG),
    mix(deepVol.b, shallowBed.b, transB)
  ).mul(mix(float(0.24), float(1.06), u.uDaylight))

  // Subtle shoreline / wave-crest white foam glints on open fjord water (suppressed in calm peat marshes)
  const crestFoam = smoothstep(float(0.70), float(0.88), capA.mul(0.55).add(swB.mul(0.45)))
    .mul(liquidMask)
    .mul(float(1.0).sub(u.uMarshWater.mul(0.92)))
    .mul(detailFade)
    .mul(0.16)
  const fjordWithFoam = mix(fjordBody, mix(color('#d8e6f0'), u.uSkyHorizon, float(0.4)), crestFoam)

  // Standing wetland peat-marsh bog water: deep reflective tannin-amber / olive-charcoal dark mirror pools!
  const marshBogTint = mix(color('#131914'), color('#2c2a1b'), swA.mul(0.65).add(capB.mul(0.35)))
    .mul(mix(float(0.26), float(0.95), u.uDaylight))
  const liquidBody = mix(fjordWithFoam, marshBogTint, u.uMarshWater.mul(0.88))

  // Fractured Arctic sea-ice floe field: crisp multi-octave polygonal pressure ridges + dark sapphire open leads + wind-swept snow drift striations!
  const floeWarp = tslFbm3(wPos.xz.mul(0.015).add(vec2(1.9, -3.4)))
  const floeUv = wPos.xz.add(vec2(floeWarp.sub(0.5).mul(16.0), floeWarp.sub(0.5).mul(-12.0)))
  const ridgeMacro = tslRidgedFbm2(floeUv.mul(0.022))
  const ridgeMid = tslRidgedFbm2(floeUv.mul(0.068).add(vec2(5.1, -2.3)))
  const ridgeFine = tslRidgedFbm2(wPos.xz.mul(0.18).add(vec2(-3.7, 6.2)))
  // Crisp dark sapphire open-water lead seams between fractured angular floe plates
  const leadSeam = float(1.0).sub(smoothstep(float(0.06), float(0.19), float(1.0).sub(ridgeMacro)))
  const pressureRidge = smoothstep(float(0.74), float(0.93), ridgeMid.mul(0.68).add(ridgeFine.mul(0.32)))
  // Anisotropic wind-swept snow sastrugi streaks across floe interiors (zero blobby cow spots!)
  const driftUv = vec2(wPos.x.mul(0.055).add(wPos.z.mul(0.018)), wPos.z.mul(0.095).sub(wPos.x.mul(0.024)))
  const snowDriftMask = smoothstep(float(0.42), float(0.78), tslFbm3(driftUv))
    .mul(float(1.0).sub(leadSeam.mul(0.92)))
    .mul(0.72)
  const leadWaterCol = color('#0c1f33')
  const plateIceCol = mix(color('#2a4864'), color('#84a9c7'), ridgeMid.mul(0.62))
  const fracturedPlate = mix(plateIceCol, leadWaterCol, leadSeam.mul(0.82))
  const ridgeFrost = mix(fracturedPlate, color('#d8e7f4'), snowDriftMask)
  const frozenIce = mix(ridgeFrost, color('#eef5fc'), pressureRidge.mul(0.78))
    .mul(mix(float(0.38), float(1.04), u.uDaylight))

  const waterBody = mix(liquidBody, frozenIce, u.uFrozenLake)

  // 4. Analytical Sky, Golden-Hour Cloud Band & Shimmering Northern Aurora Reflections!
  const reflDir = reflect(viewDir.negate(), waterNormal).normalize()
  const reflElev = reflDir.y.clamp(0.0, 1.0)
  let skyReflect = mix(u.uSkyHorizon, u.uSkyZenith, pow(reflElev, float(0.62)))

  // Reflected sunlit golden cloud bands dancing softly across the ripples
  const reflCloudUv = reflDir.xz.div(reflElev.add(0.22)).mul(0.85).add(vec2(t.mul(0.012), float(0.0)))
  const reflCloud = smoothstep(float(0.46), float(0.78), tslFbm3(reflCloudUv))
    .mul(smoothstep(float(0.02), float(0.28), reflElev))
    .mul(u.uDaylight)
  const cloudTint = mix(u.uSkyHorizon, u.uSunColor, float(0.55))
  skyReflect = mix(skyReflect, cloudTint, reflCloud.mul(0.36))

  // Reflected shimmering Emerald/Cyan/Violet Northern Aurora curtains onto Arctic water & glacial ice!
  const tAur = t.mul(0.28)
  const aurWave = sin(reflDir.x.mul(3.6).add(reflDir.z.mul(2.4)).add(tAur))
    .mul(0.08)
    .add(cos(reflDir.x.mul(6.2).sub(reflDir.z.mul(4.5)).sub(tAur.mul(0.7))).mul(0.04))
  const aurBand = exp(reflElev.sub(float(0.16).add(aurWave)).abs().mul(-7.5))
    .mul(sin(reflDir.x.mul(16.0).add(reflDir.z.mul(12.0)).add(tAur.mul(1.6))).mul(0.30).add(0.70))
  const aurCol = mix(
    mix(color('#2ef5a8'), color('#26d6e6'), smoothstep(float(0.04), float(0.18), reflElev)),
    color('#9c5cf6'),
    smoothstep(float(0.16), float(0.38), reflElev)
  )
  const auroraRefl = aurCol.mul(aurBand).mul(u.uAuroraVisibility).mul(mix(float(1.15), float(0.95), snowDriftMask))
  skyReflect = skyReflect.add(auroraRefl)

  // 5. Crisp Dual-Lobe GGX Sun & Moon Specular Sunpath
  //    GGX D(NdotH, alpha) = alpha^2 / (pi * (NdotH^2 * (alpha^2 - 1) + 1)^2)
  const ggxLobe = (ndoth: ReturnType<typeof waterNormal.dot>, alpha: number) => {
    const a2 = float(alpha * alpha)
    const denom = ndoth.mul(ndoth).mul(a2.sub(1.0)).add(1.0)
    return a2.div(denom.mul(denom).mul(Math.PI).max(float(0.0005)))
  }

  const sunHalf = u.uSunDir.add(viewDir).normalize()
  const sunNdotH = waterNormal.dot(sunHalf).clamp(0.0, 1.0)
  // Crisp glittering capillary sunpath + broad warm swell sheen (tamed on snow-drifted ice patches!)
  const iceGlintDamp = float(1.0).sub(snowDriftMask.mul(u.uFrozenLake).mul(0.75))
  const ggxSharp = ggxLobe(sunNdotH, 0.048).mul(0.095)
  const ggxBroad = ggxLobe(sunNdotH, 0.21).mul(0.28)
  const sunSpec = u.uSunColor
    .mul(ggxSharp.add(ggxBroad))
    .mul(mix(float(0.08), float(1.0), u.uDaylight))
    .mul(iceGlintDamp)
    .clamp(0.0, 3.2)

  // Cool silver moonlight specular sheen at night (aligned with Atmosphere's moon vector)
  const moonDir = vec3(-0.35, 0.65, -0.45).normalize()
  const moonHalf = moonDir.add(viewDir).normalize()
  const moonNdotH = waterNormal.dot(moonHalf).clamp(0.0, 1.0)
  const nightMask = float(1.0).sub(u.uDaylight).clamp(0.0, 1.0)
  const moonSpec = color('#a8ccf5')
    .mul(ggxLobe(moonNdotH, 0.085).mul(0.055).add(ggxLobe(moonNdotH, 0.28).mul(0.14)))
    .mul(nightMask)
    .mul(iceGlintDamp)
    .clamp(0.0, 1.4)

  const reflBlend = mix(fresnel, fresnel.mul(float(1.0).sub(snowDriftMask.mul(0.68))), u.uFrozenLake)
  let finalWater = mix(waterBody, skyReflect, reflBlend).add(sunSpec).add(moonSpec)

  // Analytical soft bridge-deck shadow darkening band cast onto water & sea ice beneath active viaducts/bridges!
  if (u.uBridgeCenter && u.uBridgeForward && u.uBridgeShadowActive) {
    const sunY = u.uSunDir.y.max(float(0.24))
    const deckH = u.uBridgeCenter.y.clamp(float(3.0), float(28.0))
    const shadowShiftX = u.uSunDir.x.negate().div(sunY).mul(deckH).clamp(float(-26.0), float(26.0))
    const shadowShiftZ = u.uSunDir.z.negate().div(sunY).mul(deckH).clamp(float(-26.0), float(26.0))
    const relX = wPos.x.sub(u.uBridgeCenter.x.add(shadowShiftX))
    const relZ = wPos.z.sub(u.uBridgeCenter.z.add(shadowShiftZ))
    const along = relX.mul(u.uBridgeForward.x).add(relZ.mul(u.uBridgeForward.z))
    const rightX = u.uBridgeForward.z.negate()
    const rightZ = u.uBridgeForward.x
    const perp = abs(relX.mul(rightX).add(relZ.mul(rightZ)))
    const deckBand = float(1.0).sub(smoothstep(float(3.4), float(10.5), perp))
    const spanFade = float(1.0).sub(smoothstep(float(140.0), float(280.0), abs(along)))
    const bridgeShadowMask = deckBand.mul(spanFade).mul(u.uBridgeShadowActive).mul(mix(float(0.25), float(0.56), u.uDaylight))
    finalWater = finalWater.mul(float(1.0).sub(bridgeShadowMask))
  }

  mat.colorNode = finalWater

  return mat
}
