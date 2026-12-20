import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import {
  ALL_VIEWPOINT_PROFILE_IDS,
  VIEWPOINT_FADE_TIMINGS,
  VIEWPOINT_PROFILES,
  diffWorldPlacementMetadata,
  getViewpointProfile,
  isCrossModeTransition,
  isIntraModeTransition,
  resolveCameraModeForProfile,
  resolveEffectiveFadeTimings,
  resolveViewpointProfileId,
  type ViewpointProfileId,
  type WorldPlacementMetadata
} from '../core/viewpointProfiles'
import { ViewpointFadeOverlay } from '../ui/ViewpointFadeOverlay'
import { RenderFoundation, computeAdaptiveCameraClip, computeZoomShadowPolicy } from '../engine/RenderFoundation'
import { TrainConsist } from '../train/TrainConsist'
import { WorldSpline } from '../world/WorldSpline'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { ForestLodSystem } from '../world/ForestLodSystem'
import { GroundCoverRing } from '../world/GroundCoverRing'
import { StationManager } from '../stations/StationBuilder'
import { setTerrainSessionSeed } from '../world/TerrainPatchField'

const ROOT = resolve(process.cwd())
const SKY = new THREE.Color('#c2dcf0')

function snapshotObjectTransform(
  id: string,
  kind: WorldPlacementMetadata['kind'],
  obj: THREE.Object3D,
  originOffset: THREE.Vector3,
  seed: number
): WorldPlacementMetadata {
  obj.updateMatrixWorld(true)
  const pos = new THREE.Vector3()
  const quat = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  obj.matrixWorld.decompose(pos, quat, scale)
  pos.add(originOffset)
  const euler = new THREE.Euler().setFromQuaternion(quat, 'XYZ')
  const box = new THREE.Box3().setFromObject(obj)
  const size = new THREE.Vector3()
  if (!box.isEmpty()) box.getSize(size)
  return {
    id,
    kind,
    position: [pos.x, pos.y, pos.z],
    rotation: [euler.x, euler.y, euler.z],
    scale: [scale.x, scale.y, scale.z],
    footprint: [size.x, size.z],
    seed
  }
}

function snapshotInstancedPlacements(
  root: THREE.Object3D,
  kind: WorldPlacementMetadata['kind'],
  originOffset: THREE.Vector3,
  seed: number
): WorldPlacementMetadata[] {
  root.updateMatrixWorld(true)
  const out: WorldPlacementMetadata[] = []
  const m = new THREE.Matrix4()
  const worldM = new THREE.Matrix4()
  const pos = new THREE.Vector3()
  const quat = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const euler = new THREE.Euler()

  root.traverse((obj) => {
    if (!(obj instanceof THREE.InstancedMesh) || obj.count <= 0) return
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox()
    const bb = obj.geometry.boundingBox
    const baseW = bb ? bb.max.x - bb.min.x : 1
    const baseD = bb ? bb.max.z - bb.min.z : 1
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, m)
      worldM.multiplyMatrices(obj.matrixWorld, m)
      worldM.decompose(pos, quat, scale)
      pos.add(originOffset)
      euler.setFromQuaternion(quat, 'XYZ')
      out.push({
        id: `${obj.name}#${i}`,
        kind,
        position: [pos.x, pos.y, pos.z],
        rotation: [euler.x, euler.y, euler.z],
        scale: [scale.x, scale.y, scale.z],
        footprint: [baseW * scale.x, baseD * scale.z],
        seed
      })
    }
  })

  return out.sort((a, b) => a.id.localeCompare(b.id))
}

describe('Cross-viewpoint fade transition & mode classification', () => {
  it('defines all three explicit viewpoint profiles with calm 180–250 ms fade timings and reduced-motion bypass', () => {
    expect(ALL_VIEWPOINT_PROFILE_IDS).toEqual(['window', 'exterior', 'platform'])
    expect(VIEWPOINT_FADE_TIMINGS.totalMs).toBeGreaterThanOrEqual(180)
    expect(VIEWPOINT_FADE_TIMINGS.totalMs).toBeLessThanOrEqual(250)
    expect(
      VIEWPOINT_FADE_TIMINGS.fadeOutMs + VIEWPOINT_FADE_TIMINGS.holdMs + VIEWPOINT_FADE_TIMINGS.fadeInMs
    ).toBe(VIEWPOINT_FADE_TIMINGS.totalMs)

    for (const id of ALL_VIEWPOINT_PROFILE_IDS) {
      const profile = getViewpointProfile(id)
      expect(profile).toBe(VIEWPOINT_PROFILES[id])
      expect(resolveEffectiveFadeTimings(profile, false).totalMs).toBe(VIEWPOINT_FADE_TIMINGS.totalMs)
      expect(resolveEffectiveFadeTimings(profile, true).totalMs).toBe(0)
    }

    expect(resolveViewpointProfileId('window')).toBe('window')
    expect(resolveViewpointProfileId('exterior')).toBe('exterior')
    expect(resolveViewpointProfileId('exterior', { isPlatformView: true })).toBe('platform')
    expect(resolveCameraModeForProfile('window')).toBe('window')
    expect(resolveCameraModeForProfile('exterior')).toBe('exterior')
    expect(resolveCameraModeForProfile('platform')).toBe('exterior')
  })

  it('triggers fade ONLY for cross-mode switches and keeps intra-mode seat/coach/look smooth', () => {
    // Cross-mode switches -> fade cut
    expect(isCrossModeTransition('window', 'exterior')).toBe(true)
    expect(isCrossModeTransition('exterior', 'window')).toBe(true)
    expect(isCrossModeTransition('exterior', 'platform')).toBe(true)
    expect(isCrossModeTransition('platform', 'exterior')).toBe(true)
    expect(isCrossModeTransition('window', 'platform')).toBe(true)
    expect(isCrossModeTransition('platform', 'window')).toBe(true)

    // Intra-mode switches (seat switch, coach switch, 360° look, exterior orbit) -> smooth glide, NO fade
    for (const id of ALL_VIEWPOINT_PROFILE_IDS) {
      expect(isCrossModeTransition(id, id)).toBe(false)
      expect(isIntraModeTransition(id, id)).toBe(true)
    }
  })

  it('renders opacity-only ViewpointFadeOverlay respecting prefers-reduced-motion in CSS', () => {
    const idleHtml = renderToStaticMarkup(
      React.createElement(ViewpointFadeOverlay, { active: false, profileId: 'window' })
    )
    expect(idleHtml).toContain('viewpoint-fade-veil')
    expect(idleHtml).toContain('data-viewpoint-fade="idle"')
    expect(idleHtml).toContain('data-viewpoint-profile="window"')
    expect(idleHtml).toContain(`transition-duration:${VIEWPOINT_FADE_TIMINGS.fadeInMs}ms`)

    const activeHtml = renderToStaticMarkup(
      React.createElement(ViewpointFadeOverlay, { active: true, profileId: 'exterior' })
    )
    expect(activeHtml).toContain('viewpoint-fade-veil active')
    expect(activeHtml).toContain('data-viewpoint-fade="active"')
    expect(activeHtml).toContain('data-viewpoint-profile="exterior"')
    expect(activeHtml).toContain(`transition-duration:${VIEWPOINT_FADE_TIMINGS.fadeOutMs}ms`)

    const overlaysCss = readFileSync(resolve(ROOT, 'src/styles/overlays.css'), 'utf8')
    expect(overlaysCss).toMatch(/\.viewpoint-fade-veil\s*\{[\s\S]*will-change:\s*opacity/)
    expect(overlaysCss).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.viewpoint-fade-veil/)
  })
})

describe('Per-viewpoint visibility & LOD/shadow profiles (zero disposal, permanent light pool)', () => {
  it('toggles exact interior vs exterior visibility flags across window, exterior, and platform without removing lights', () => {
    setTerrainSessionSeed(1337)
    const spline = new WorldSpline()
    const consist = new TrainConsist(null)
    const s = 4200
    spline.recenterOriginImmediate(s)

    const collectPointLightIds = () => {
      const ids: string[] = []
      consist.group.traverse((o) => {
        if (o instanceof THREE.PointLight) ids.push(o.uuid)
      })
      return ids.sort()
    }
    const baselineLights = collectPointLightIds()
    expect(baselineLights.length).toBeGreaterThan(0)

    const loco = consist.carriages[0]
    const rearLoco = consist.carriages[consist.carriages.length - 1]
    // Use sleeper carriage to verify that even when the hero sleeper shell stays mounted in exterior/platform,
    // its interior furniture, beds, props, curtains & lamps are strictly hidden!
    const sleeper = consist.getCarriageById('sleeper')
    const camPos = spline.sampleLocal(s).pos.clone().add(new THREE.Vector3(0, 2.2, 0))

    const runProfile = (profileId: ViewpointProfileId) => {
      const profile = getViewpointProfile(profileId)
      consist.update(spline, s, {
        dt: 0,
        elapsed: 1.0,
        speedMs: 0,
        accelerationMs2: 0,
        daylightFactor: 0.2,
        weather: 'clear',
        skyHorizon: SKY,
        cameraMode: resolveCameraModeForProfile(profileId),
        viewpointProfile: profile,
        cameraWorldPos: camPos,
        activeCarriage: 'sleeper',
        cabinLampsOn: true,
        stoveLit: true,
        curtainsClosed: false
      })
    }

    // 1. WINDOW profile: interior sharp, exterior-only bogies/roof/rear loco hidden
    runProfile('window')
    expect(sleeper.root.visible).toBe(true)
    expect(sleeper.interiorGroup?.visible).toBe(true)
    expect(sleeper.propsRoot?.visible).toBe(true)
    expect(sleeper.exteriorBogieNodes.length).toBeGreaterThan(0)
    expect(sleeper.exteriorBogieNodes.every((n) => !n.visible)).toBe(true)
    expect(loco.exteriorBogieNodes.every((n) => !n.visible)).toBe(true)
    expect(loco.exteriorRoofNodes.length).toBeGreaterThan(0)
    expect(loco.exteriorRoofNodes.every((n) => !n.visible)).toBe(true)
    expect(rearLoco.root.visible).toBe(false)
    expect(collectPointLightIds()).toEqual(baselineLights)

    // 2. EXTERIOR profile: unseen interior hidden, exterior shell + bogies + roof + rear loco visible
    runProfile('exterior')
    expect(sleeper.root.visible).toBe(true)
    expect(sleeper.interiorGroup?.visible).toBe(false)
    expect(sleeper.propsRoot?.visible).toBe(false)
    expect(sleeper.curtainPanels.every((c) => !c.mesh.visible)).toBe(true)
    expect(sleeper.interiorOnlyMeshes.every((m) => !m.visible)).toBe(true)
    expect(sleeper.exteriorBogieNodes.every((n) => n.visible)).toBe(true)
    expect(loco.exteriorBogieNodes.every((n) => n.visible)).toBe(true)
    expect(loco.exteriorRoofNodes.every((n) => n.visible)).toBe(true)
    expect(rearLoco.root.visible).toBe(true)
    expect(collectPointLightIds()).toEqual(baselineLights)

    // 3. PLATFORM profile: unseen interior hidden, exterior consist + bogies + roof visible
    runProfile('platform')
    expect(sleeper.root.visible).toBe(true)
    expect(sleeper.interiorGroup?.visible).toBe(false)
    expect(sleeper.propsRoot?.visible).toBe(false)
    expect(sleeper.exteriorBogieNodes.every((n) => n.visible)).toBe(true)
    expect(loco.exteriorRoofNodes.every((n) => n.visible)).toBe(true)
    expect(rearLoco.root.visible).toBe(true)
    expect(collectPointLightIds()).toEqual(baselineLights)

    // 4. Switch back to WINDOW: interior restored cleanly without recreating any meshes or lights
    runProfile('window')
    expect(sleeper.interiorGroup?.visible).toBe(true)
    expect(sleeper.propsRoot?.visible).toBe(true)
    expect(loco.exteriorRoofNodes.every((n) => !n.visible)).toBe(true)
    expect(collectPointLightIds()).toEqual(baselineLights)

    consist.dispose()
  })

  it('applies distinct clip planes, shadow splits, and read-only foliage LOD scale per viewpoint profile', () => {
    const rf = new RenderFoundation()
    const cam = new THREE.PerspectiveCamera(48, 16 / 10, 0.14, 9000)

    const winClip = computeAdaptiveCameraClip(2, 'window', getViewpointProfile('window'))
    const platClip = computeAdaptiveCameraClip(22, 'exterior', getViewpointProfile('platform'))
    const extClip = computeAdaptiveCameraClip(340, 'exterior', getViewpointProfile('exterior'))
    expect(winClip.near).toBe(0.09)
    expect(platClip.near).toBeGreaterThanOrEqual(0.1)
    expect(platClip.near).toBeLessThanOrEqual(0.35)
    expect(extClip.near).toBeGreaterThan(2.4)

    const winShadow = computeZoomShadowPolicy(2, 'window', getViewpointProfile('window'))
    const platShadow = computeZoomShadowPolicy(22, 'exterior', getViewpointProfile('platform'))
    const extShadow = computeZoomShadowPolicy(340, 'exterior', getViewpointProfile('exterior'))
    expect(winShadow.cascadeUpdateEvery).toEqual([1, 4, 8])
    expect(platShadow.cascadeUpdateEvery).toEqual([1, 2, 4])
    expect(platShadow.splitsM).toEqual([35, 110, 260])
    expect(extShadow.cascadeUpdateEvery).toEqual([1, 1, 2])
    expect(extShadow.maxFarM).toBe(420)

    rf.update({
      camera: cam,
      cameraDistanceM: 22,
      cameraMode: 'exterior',
      viewpointProfile: getViewpointProfile('platform')
    })
    expect(rf.getDiagnostics().viewpointProfileId).toBe('platform')
    expect(rf.uniforms.uFoliageLodScale.value).toBe(1.0)

    rf.update({
      camera: cam,
      cameraDistanceM: 340,
      cameraMode: 'exterior',
      viewpointProfile: getViewpointProfile('exterior')
    })
    expect(rf.getDiagnostics().viewpointProfileId).toBe('exterior')
    expect(rf.uniforms.uFoliageLodScale.value).toBe(1.15)
  })
})

describe('HARD INVARIANT — Single Source of Truth for World Placement Metadata across viewpoints', () => {
  it('produces 100% identical world position, rotation, scale, footprint, and deterministic seed across window, exterior, and platform', () => {
    const SEED = 20261220
    setTerrainSessionSeed(SEED)

    const spline = new WorldSpline()
    const surface = new UnifiedWorldSurface(spline)
    const forest = new ForestLodSystem(spline, null, surface)
    const cover = new GroundCoverRing(spline, null, surface)
    const stations = new StationManager(spline, null)
    const consist = new TrainConsist(null)

    const s = 6100
    spline.recenterOriginImmediate(s)
    surface.ensureCacheAround(s)
    const focus = spline.sampleLocal(s).pos
    forest.rebuildAround(s, focus)
    cover.rebuildAround(s, focus)
    stations.rebuildAround(s)

    const captureWorldMetadata = (profileId: ViewpointProfileId): WorldPlacementMetadata[] => {
      const profile = getViewpointProfile(profileId)
      const mode = resolveCameraModeForProfile(profileId)
      const camPos =
        profileId === 'window'
          ? focus.clone().add(new THREE.Vector3(0, 2.2, 0))
          : profileId === 'platform'
            ? focus.clone().add(new THREE.Vector3(4.4, 2.5, 14))
            : focus.clone().add(new THREE.Vector3(180, 240, -420))

      // Step every world & train subsystem under this viewpoint profile
      forest.update(s, 1.0, 0.25, focus, SKY, undefined, undefined, 0.85)
      cover.update(s, 1.0, 0.25, 0.1, focus)
      stations.update(s, 1.0, 0.85, 'cruising', 1, 0.1, 0.25, 14.0)
      consist.update(spline, s, {
        dt: 0,
        elapsed: 1.0,
        speedMs: 0,
        accelerationMs2: 0,
        daylightFactor: 0.85,
        weather: 'clear',
        skyHorizon: SKY,
        cameraMode: mode,
        viewpointProfile: profile,
        cameraWorldPos: camPos,
        activeCarriage: 'lounge',
        cabinLampsOn: true,
        stoveLit: true,
        curtainsClosed: false
      })

      const origin = spline.originOffset
      const records: WorldPlacementMetadata[] = []

      // Trees & near ground props
      records.push(...snapshotInstancedPlacements(forest.group, 'tree', origin, SEED))
      records.push(...snapshotInstancedPlacements(cover.group, 'prop', origin, SEED))

      // Station buildings & structures
      stations.group.children.forEach((child, idx) => {
        records.push(snapshotObjectTransform(`station:${child.name || idx}`, 'station', child, origin, SEED))
      })

      // All 16 consist car world poses (must never drift between viewpoints)
      for (let i = 0; i < consist.getCarCount(); i++) {
        const pose = consist.getCarWorldPose(i)
        const euler = new THREE.Euler().setFromQuaternion(pose.quaternion, 'XYZ')
        records.push({
          id: `consist:car-${i}`,
          kind: 'prop',
          position: [
            pose.position.x + origin.x,
            pose.position.y + origin.y,
            pose.position.z + origin.z
          ],
          rotation: [euler.x, euler.y, euler.z],
          scale: [1, 1, 1],
          footprint: [2.9, 18.4],
          seed: SEED
        })
      }

      return records
    }

    const windowMeta = captureWorldMetadata('window')
    const exteriorMeta = captureWorldMetadata('exterior')
    const platformMeta = captureWorldMetadata('platform')

    expect(windowMeta.length).toBeGreaterThan(200)
    expect(diffWorldPlacementMetadata(windowMeta, exteriorMeta)).toEqual([])
    expect(diffWorldPlacementMetadata(windowMeta, platformMeta)).toEqual([])
    expect(diffWorldPlacementMetadata(exteriorMeta, platformMeta)).toEqual([])

    // Verify diff detector catches any forbidden position / rotation / scale / footprint / seed mutation
    const mutatedPos = exteriorMeta.map((item, idx) =>
      idx === 0
        ? { ...item, position: [item.position[0] + 0.05, item.position[1], item.position[2]] as const }
        : item
    )
    expect(diffWorldPlacementMetadata(windowMeta, mutatedPos).some((d) => d.field === 'position')).toBe(true)

    const mutatedSeed = platformMeta.map((item, idx) =>
      idx === 0 ? { ...item, seed: item.seed + 1 } : item
    )
    expect(diffWorldPlacementMetadata(windowMeta, mutatedSeed).some((d) => d.field === 'seed')).toBe(true)

    forest.dispose()
    cover.dispose()
    stations.dispose()
    consist.dispose()
  }, 30_000)
})
