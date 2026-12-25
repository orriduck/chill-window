import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { TrainConsist } from '../../train/TrainConsist'
import { isExteriorShadowHullKey } from '../../train/TrainMaterials'
import { WorldSpline } from '../../world/WorldSpline'
import {
  SPILL_COACH_COUNT,
  evaluateTrainWindowSpillJS,
  syncTrainWindowSpillCoaches,
  uCoachPoses,
  uCoachSpillReady,
  type CoachSpillPose
} from '../../world/trainWindowSpill'
import { CSM_SHADOW_ONLY_LAYER } from '../../atmosphere/RailCSMShadowNode'

describe('seated WINDOW view train shadow & ground light invariants', () => {
  it('casts shadows from all opaque exterior hull materials, not only the dark roof strip', () => {
    for (const key of [
      'ext_slate',
      'ext_slate_dark',
      'ext_swiss_white',
      'ext_swiss_red',
      'ext_champagne',
      'ext_ivory',
      'ext_dark_steel',
      'ext_rubber',
      'liv_body_blue',
      'liv_stripe_red'
    ]) {
      expect(isExteriorShadowHullKey(key), `${key} must cast shadows`).toBe(true)
    }
    for (const key of ['glass_window', 'glass_skylight', 'driver_glass', 'cab_night_glass', 'theme_wainscot', 'cove_led_warm']) {
      expect(isExteriorShadowHullKey(key), `${key} must not cast shadows`).toBe(false)
    }
  })

  it('keeps adjacent off-frustum coaches and power cars shadow-casting in WINDOW view', () => {
    const spline = new WorldSpline(52_000)
    const consist = new TrainConsist(null)
    const cam = new THREE.PerspectiveCamera(48, 16 / 10, 0.1, 4000)

    // Initial tick to articulate car poses at s = 52_000
    const pose0 = spline.sampleLocal(52_000)
    cam.position.copy(pose0.pos).add(new THREE.Vector3(0, 2.2, 0))
    cam.lookAt(pose0.pos.clone().add(pose0.flatLeft.clone().multiplyScalar(40)))
    cam.updateMatrixWorld()

    consist.update(spline, 52_000, {
      dt: 1 / 45,
      elapsed: 1,
      speedMs: 40,
      accelerationMs2: 0,
      daylightFactor: 0.9,
      weather: 'clear',
      skyHorizon: new THREE.Color('#c8d8e8'),
      cameraMode: 'window',
      cameraWorldPos: cam.position,
      camera: cam,
      activeCarriage: 'lounge',
      cabinLampsOn: true,
      stoveLit: false,
      curtainsClosed: false
    })

    // Place camera inside the active lounge car looking perpendicular out the side window
    // so adjacent coaches ahead & behind lie strictly outside the main camera frustum.
    const activePose = consist.getActiveCarriageWorldPose('lounge', 0)
    cam.position.copy(activePose.eye)
    cam.lookAt(activePose.look)
    cam.updateMatrixWorld()

    consist.update(spline, 52_000, {
      dt: 1 / 45,
      elapsed: 1.02,
      speedMs: 40,
      accelerationMs2: 0,
      daylightFactor: 0.9,
      weather: 'clear',
      skyHorizon: new THREE.Color('#c8d8e8'),
      cameraMode: 'window',
      cameraWorldPos: cam.position,
      camera: cam,
      activeCarriage: 'lounge',
      cabinLampsOn: true,
      stoveLit: false,
      curtainsClosed: false
    })

    // Adjacent coaches within shadow reach must stay mounted in the instanced pool even when out of the side frustum
    const metrics = consist.getConsistMetrics()
    expect(metrics.lod0CoachCount).toBeGreaterThanOrEqual(5)

    // Power cars within shadow reach must remain visible on the shadow-only layer when not in main view
    const rearLoco = consist.carriages[consist.carriages.length - 1]
    expect(rearLoco.root.visible).toBe(true)
    expect(rearLoco.root.layers.isEnabled(CSM_SHADOW_ONLY_LAYER)).toBe(true)

    // Per-coach spill poses must be synced directly from the live articulated consist
    expect(uCoachSpillReady.value).toBe(1)
    expect(uCoachPoses.length).toBe(SPILL_COACH_COUNT)
  })

  it('projects uniform, curve- and grade-aligned night window light across all 8 coaches', () => {
    // Build an 8-coach consist on a tight R = 350 m curve with a 2.5% grade (3.8 m height change across the consist!)
    const R = 350
    const pitch = 22
    const grade = 0.025
    const poses: CoachSpillPose[] = Array.from({ length: SPILL_COACH_COUNT }, (_, i) => {
      const arc = -i * pitch
      const theta = arc / R
      const x = R * (1 - Math.cos(theta))
      const z = R * Math.sin(theta)
      const y = arc * grade
      // Forward tangent along +arc
      const fx = Math.sin(theta)
      const fz = Math.cos(theta)
      return { x, y, z, forwardX: fx, forwardZ: fz }
    })

    syncTrainWindowSpillCoaches(poses)
    expect(uCoachSpillReady.value).toBe(1)

    // Sample the ground 2.4 m laterally beside the center window of every coach (Car 1 through Car 8)
    const strengths: number[] = []
    for (let i = 0; i < poses.length; i++) {
      const p = poses[i]
      // Right-hand perpendicular to (fx, fz) is (fz, -fx)
      const gx = p.x + p.forwardZ * 2.4
      const gz = p.z - p.forwardX * 2.4
      const gy = p.y
      const res = evaluateTrainWindowSpillJS(gx, gy, gz, poses, 8.0)
      expect(res.coachIndex).toBe(i)
      expect(res.latDist).toBeCloseTo(2.4, 2)
      expect(Math.abs(res.carLocal)).toBeLessThan(0.05)
      strengths.push(res.strength)
    }

    // Every coach from Car 1 to Car 8 must cast identical full-strength ground light (never shrinking toward the rear!)
    for (let i = 1; i < strengths.length; i++) {
      expect(strengths[i]).toBeGreaterThan(0.7)
      expect(Math.abs(strengths[i] - strengths[0])).toBeLessThan(0.005)
    }
  })
})
