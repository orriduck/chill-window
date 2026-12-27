import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { TrainConsist } from '../../train/TrainConsist'
import { WorldSpline } from '../../world/WorldSpline'

describe('temporarily clear window glass in wet weather', () => {
  it('keeps rain and condensation uniforms at zero through wet weather and camera changes', () => {
    const consist = new TrainConsist(null)
    const spline = new WorldSpline(52_000)
    try {
      for (const weather of ['rain', 'mist', 'clear', 'snow'] as const) {
        for (const cameraMode of ['window', 'exterior'] as const) {
          for (const dt of [0, 1 / 45]) {
            consist.update(spline, 52_000, {
              dt,
              elapsed: 120,
              speedMs: 32,
              accelerationMs2: 0,
              daylightFactor: 0.1,
              wetness: 1,
              weather,
              skyHorizon: new THREE.Color('#c8d8e8'),
              cameraMode,
              cameraWorldPos: new THREE.Vector3(0, 2.2, 0),
              activeCarriage: 'lounge',
              cabinLampsOn: true,
              stoveLit: true,
              curtainsClosed: false
            })
            expect(consist.palette.shared.uRainGlass.value, `${weather}/${cameraMode}/${dt}: rain`).toBe(0)
            expect(consist.palette.shared.uWindowCondensation.value, `${weather}/${cameraMode}/${dt}: condensation`).toBe(0)
          }
        }
      }
    } finally {
      consist.dispose()
    }
  })
})
