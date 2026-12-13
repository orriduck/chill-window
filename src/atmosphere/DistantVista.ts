import * as THREE from 'three/webgpu'
import {
  cameraPosition,
  color,
  exp,
  float,
  mix,
  normalWorld,
  positionWorld,
  pow,
  smoothstep
} from 'three/tsl'
import { tslFbm3 } from '../core/tslNoise'

export interface DistantVistaUniforms {
  uSunDir: THREE.UniformNode<'vec3', THREE.Vector3>
  uHorizonColor: THREE.UniformNode<'color', THREE.Color>
  uZenithColor: THREE.UniformNode<'color', THREE.Color>
  uFogValleyColor: THREE.UniformNode<'color', THREE.Color>
  uFogSunColor: THREE.UniformNode<'color', THREE.Color>
  uSunDiscColor: THREE.UniformNode<'color', THREE.Color>
  uMieG: THREE.UniformNode<'float', number>
  uDaylightFactor: THREE.UniformNode<'float', number>
  uGoldenFactor: THREE.UniformNode<'float', number>
  uNightFactor: THREE.UniformNode<'float', number>
  uWeatherMistFactor: THREE.UniformNode<'float', number>
  uSnowLineWeight: THREE.UniformNode<'float', number>
}

interface RidgeRingSpec {
  name: string
  radius: number
  radialWidth: number
  angularSegments: number
  radialBands: number
  baseHeight: number
  peakHeight: number
  seedOffset: number
  hazeStrength: number
  mistFalloff: number
  forestColorHex: string
  rockColorHex: string
  crestColorHex: string
  hazeTintHex: string
}

function sampleCircularRidge(angle: number, seed: number): number {
  const ca = Math.cos(angle)
  const sa = Math.sin(angle)

  const m1 = Math.sin(angle * 2.0 + seed * 1.1) * 0.5 + 0.5
  const m2 = Math.cos(angle * 3.0 - seed * 2.3) * 0.5 + 0.5
  const m3 = Math.sin(angle * 5.0 + seed * 0.7) * 0.5 + 0.5

  const r1 = 1.0 - Math.abs(Math.sin(angle * 7.0 + seed * 3.1 + ca * 0.9))
  const r2 = 1.0 - Math.abs(Math.cos(angle * 11.0 - seed * 1.9 + sa * 1.1))
  const r3 = 1.0 - Math.abs(Math.sin(angle * 17.0 + seed * 4.7 + (ca - sa) * 0.7))
  const r4 = 1.0 - Math.abs(Math.cos(angle * 25.0 - seed * 2.8))

  const massif = m1 * 0.36 + m2 * 0.38 + m3 * 0.26
  const ridged = r1 * r1 * 0.44 + r2 * r2 * 0.30 + r3 * r3 * 0.16 + r4 * 0.10
  const h = massif * 0.54 + ridged * 0.62 - 0.12

  return Math.max(0.04, h)
}

/**
 * 360° layered Nordic alpine mountain & fjord headland vista rings moving smoothly
 * with the floating origin so the horizon never terminates abruptly.
 */
export class DistantVista {
  public readonly group = new THREE.Group()
  private readonly rings: { mesh: THREE.Mesh; parallax: number }[] = []

  constructor(uniforms: DistantVistaUniforms) {
    this.group.name = 'DistantVista'

    const specs: (RidgeRingSpec & { parallax: number })[] = [
      {
        name: 'DistantVista_InnerFjordRidges',
        radius: 1750,
        radialWidth: 420,
        angularSegments: 160,
        radialBands: 6,
        parallax: 0.95,
        baseHeight: -42,
        peakHeight: 240,
        seedOffset: 1.4,
        hazeStrength: 0.36,
        mistFalloff: 0.015,
        forestColorHex: '#253d3b',
        rockColorHex: '#596675',
        crestColorHex: '#e2ebf4',
        hazeTintHex: '#6c8fae'
      },
      {
        name: 'DistantVista_MidAlpineMassif',
        radius: 2850,
        radialWidth: 620,
        angularSegments: 150,
        radialBands: 6,
        parallax: 0.98,
        baseHeight: -55,
        peakHeight: 440,
        seedOffset: 4.7,
        hazeStrength: 0.60,
        mistFalloff: 0.009,
        forestColorHex: '#2e4756',
        rockColorHex: '#627187',
        crestColorHex: '#e8eff7',
        hazeTintHex: '#7d9ebe'
      },
      {
        name: 'DistantVista_FarGlacierPeaks',
        radius: 4200,
        radialWidth: 820,
        angularSegments: 140,
        radialBands: 6,
        parallax: 1.0,
        baseHeight: -65,
        peakHeight: 680,
        seedOffset: 8.3,
        hazeStrength: 0.78,
        mistFalloff: 0.006,
        forestColorHex: '#3e5770',
        rockColorHex: '#70829d',
        crestColorHex: '#f1f5fa',
        hazeTintHex: '#8faac8'
      }
    ]

    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i]
      const geom = this.buildRidgeRingGeometry(spec)
      const mat = this.createVistaMaterial(spec, uniforms)
      const mesh = new THREE.Mesh(geom, mat)
      mesh.name = spec.name
      mesh.frustumCulled = false
      mesh.castShadow = false
      mesh.receiveShadow = false
      mesh.renderOrder = -40 + i
      this.rings.push({ mesh, parallax: spec.parallax })
      this.group.add(mesh)
    }
  }

  private buildRidgeRingGeometry(spec: RidgeRingSpec): THREE.BufferGeometry {
    const {
      radius,
      radialWidth,
      angularSegments,
      radialBands,
      baseHeight,
      peakHeight,
      seedOffset
    } = spec

    const cols = angularSegments + 1
    const rows = radialBands + 1
    const positions = new Float32Array(cols * rows * 3)
    const uvs = new Float32Array(cols * rows * 2)
    const indices: number[] = []

    const bandProfile = (t: number): number => {
      if (t <= 0.001 || t >= 0.999) return 0
      const peakT = 0.46
      const u = Math.max(0, Math.min(1, t < peakT ? t / peakT : (1.0 - t) / (1.0 - peakT)))
      const hermite = u * u * (3.0 - 2.0 * u)
      return Math.pow(hermite, 1.12)
    }

    let vIdx = 0
    let uvIdx = 0
    for (let r = 0; r < rows; r++) {
      const rt = r / radialBands
      const profile = bandProfile(rt)
      const bandRadiusOffset = (rt - 0.46) * radialWidth

      for (let a = 0; a < cols; a++) {
        const at = a / angularSegments
        const angle = at * Math.PI * 2
        const cosA = Math.cos(angle)
        const sinA = Math.sin(angle)

        const meander =
          Math.sin(angle * 4.0 + seedOffset) * radialWidth * 0.14 +
          Math.cos(angle * 9.0 - seedOffset * 1.5) * radialWidth * 0.06

        const ridgeRaw = sampleCircularRidge(angle, seedOffset)
        const spur =
          profile *
          (1.0 - profile) *
          4.0 *
          (Math.sin(angle * 19.0 + rt * 5.0 + seedOffset) * 0.12 +
            Math.cos(angle * 31.0 - rt * 4.0) * 0.06)

        const elev =
          baseHeight * (1.0 - profile) + ridgeRaw * peakHeight * Math.max(0, profile + spur)

        const rad = radius + bandRadiusOffset + meander
        positions[vIdx++] = cosA * rad
        positions[vIdx++] = elev
        positions[vIdx++] = sinA * rad

        uvs[uvIdx++] = at * 12.0
        uvs[uvIdx++] = rt
      }
    }

    for (let r = 0; r < radialBands; r++) {
      for (let a = 0; a < angularSegments; a++) {
        const i0 = r * cols + a
        const i1 = i0 + 1
        const i2 = i0 + cols
        const i3 = i2 + 1
        indices.push(i0, i1, i2, i1, i3, i2)
      }
    }

    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geom.setIndex(indices)
    geom.computeVertexNormals()

    const nAttr = geom.getAttribute('normal') as THREE.BufferAttribute
    for (let r = 0; r < rows; r++) {
      const iStart = r * cols
      const iEnd = r * cols + angularSegments
      const nx = nAttr.getX(iStart) + nAttr.getX(iEnd)
      const ny = nAttr.getY(iStart) + nAttr.getY(iEnd)
      const nz = nAttr.getZ(iStart) + nAttr.getZ(iEnd)
      const len = Math.hypot(nx, ny, nz) || 1
      nAttr.setXYZ(iStart, nx / len, ny / len, nz / len)
      nAttr.setXYZ(iEnd, nx / len, ny / len, nz / len)
    }
    nAttr.needsUpdate = true

    return geom
  }

  private createVistaMaterial(
    spec: RidgeRingSpec,
    uniforms: DistantVistaUniforms
  ): THREE.MeshBasicNodeMaterial {
    const mat = new THREE.MeshBasicNodeMaterial({
      side: THREE.FrontSide,
      depthWrite: true,
      depthTest: true,
      fog: false
    })

    const worldY = positionWorld.y
    const viewVec = positionWorld.sub(cameraPosition)
    const viewDist = viewVec.length().max(float(1.0))
    const viewDir = viewVec.div(viewDist)

    const elevNorm = worldY.div(float(Math.max(100, spec.peakHeight * 0.68))).clamp(0.0, 1.0)
    const macroNoise = tslFbm3(positionWorld.xz.mul(0.0014))
    const slopeRock = float(1.0).sub(smoothstep(float(0.54), float(0.88), normalWorld.y))

    const forestCol = color(spec.forestColorHex)
    const rockCol = color(spec.rockColorHex)
    const crestCol = color(spec.crestColorHex)

    let surfaceCol = mix(
      forestCol,
      rockCol,
      slopeRock.mul(0.75).add(elevNorm.mul(0.45)).clamp(0.0, 1.0)
    )
    const snowBias = mix(float(0.24), float(0.52), uniforms.uSnowLineWeight)
    const crestMask = smoothstep(
      float(0.72).sub(snowBias),
      float(0.95).sub(snowBias.mul(0.45)),
      elevNorm.add(macroNoise.mul(0.18))
    )
    surfaceCol = mix(surfaceCol, crestCol, crestMask.mul(0.86))

    const ndotl = normalWorld.dot(uniforms.uSunDir).clamp(0.0, 1.0)
    const wrapLight = normalWorld.dot(uniforms.uSunDir).mul(0.5).add(0.5).clamp(0.0, 1.0)

    const shadowFill = mix(
      mix(color('#253954'), uniforms.uZenithColor, float(0.42)),
      color('#0a1222'),
      uniforms.uNightFactor
    )
    const sunTint = mix(
      uniforms.uSunDiscColor,
      color('#ffb26e'),
      uniforms.uGoldenFactor.mul(0.68)
    )

    const litStrength = mix(float(0.14), float(1.08), uniforms.uDaylightFactor)
    const directTerm = sunTint.mul(ndotl.mul(0.88).add(wrapLight.mul(0.24))).mul(litStrength)
    const ambientTerm = shadowFill.mul(mix(float(0.36), float(0.64), uniforms.uDaylightFactor))
    let shaded = surfaceCol.mul(ambientTerm.add(directTerm))

    const sunCos = viewDir.dot(uniforms.uSunDir).clamp(-1.0, 1.0)
    const sunAlign = sunCos.clamp(0.0, 1.0)
    const mieG = uniforms.uMieG
    const mieG2 = mieG.mul(mieG)
    const mieNum = float(1.0).sub(mieG2)
    const mieDenom = pow(
      float(1.0).add(mieG2).sub(mieG.mul(2.0).mul(sunCos)).max(float(0.02)),
      float(1.5)
    )
    const mieRaw = mieNum.div(mieDenom)
    const miePeak = mieNum.div(pow(float(1.0).sub(mieG).max(float(0.02)), float(3.0)))
    const mieFloor = mieNum.div(pow(float(1.0).add(mieG), float(3.0)))
    const miePhase = mieRaw.sub(mieFloor).div(miePeak.sub(mieFloor).max(float(0.001))).clamp(0.0, 1.0)

    const rimMask = smoothstep(float(0.38), float(0.92), elevNorm)
      .mul(ndotl.mul(0.65).add(pow(sunAlign, float(4.0)).mul(0.55)))
      .mul(uniforms.uGoldenFactor.mul(0.72).add(uniforms.uDaylightFactor.mul(0.24)))
    shaded = shaded.add(uniforms.uSunDiscColor.mul(rimMask).mul(0.34))

    const aerialCool = mix(
      mix(color(spec.hazeTintHex), uniforms.uFogValleyColor, float(0.62)),
      uniforms.uHorizonColor,
      float(0.40)
    )
    const sunScatter = miePhase
      .mul(uniforms.uGoldenFactor.mul(0.68).add(uniforms.uDaylightFactor.mul(0.20)))
      .mul(float(1.0).sub(uniforms.uWeatherMistFactor.mul(0.50)))
      .clamp(0.0, 0.82)
    const aerialColor = mix(aerialCool, uniforms.uFogSunColor, sunScatter)

    const seaMist = exp(worldY.max(float(0.0)).mul(float(spec.mistFalloff)).negate())
    const weatherVeil = uniforms.uWeatherMistFactor.mul(0.34)
    const baseHaze = float(spec.hazeStrength).add(weatherVeil).clamp(0.0, 0.90)
    const combinedHaze = baseHaze.max(seaMist.mul(0.84)).clamp(0.0, 0.92)
    const horizonMix = seaMist.mul(0.72).add(weatherVeil).add(float(spec.hazeStrength * 0.18)).clamp(0.0, 0.88)
    const finalHazeColor = mix(aerialColor, uniforms.uHorizonColor, horizonMix)

    mat.colorNode = mix(shaded, finalHazeColor, combinedHaze)
    return mat
  }

  public update(focusPos: THREE.Vector3): void {
    for (const r of this.rings) {
      r.mesh.position.set(focusPos.x, focusPos.y * 0.15, focusPos.z)
    }
  }

  public dispose(): void {
    for (const r of this.rings) {
      r.mesh.geometry.dispose()
      ;(r.mesh.material as THREE.Material).dispose()
    }
  }
}
