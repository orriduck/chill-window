import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import {
  ALL_MODEL_KEYS,
  ASSET_MANIFEST,
  SharedTextureCache
} from '../core/Assets'
import { APP_VERSION, APP_VERSION_TAG, withAssetVersion } from '../core/assetVersion'
import { PBR_FAMILY_IDS } from '../core/pbrLibrary'
import {
  WINDOW_MAX_PITCH_RAD,
  WINDOW_MIN_PITCH_RAD,
  computeShortestRecenterYaw
} from '../camera/CameraRig'
import {
  CARRIAGE_PROP_PLACEMENTS,
  auditAllCarriagePropBounds
} from '../train/cabinProps'
import { TrainConsist } from '../train/TrainConsist'
import { INITIAL_TRAIN_STATE } from '../store/trainStore'

const ROOT = resolve(process.cwd())

describe('v2.1.0+ Interior, Camera 360°, Cache-Busting & Icon-First UX Contracts', () => {
  it('syncs APP_VERSION with package.json and appends per-file ?h=<8-char-sha256> to every GLB and WebP texture URL', async () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as { version: string }
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/)
    expect(APP_VERSION).toBe(pkg.version)
    expect(APP_VERSION_TAG).toBe(`v${pkg.version}`)

    // Every single GLB in ASSET_MANIFEST carries ?h=<8-char-sha256>
    for (const key of ALL_MODEL_KEYS) {
      expect(ASSET_MANIFEST[key].url).toMatch(/\.glb\?h=[0-9a-f]{8}$/)
    }

    // SharedTextureCache automatically appends ?h=<8-char-sha256> to known /textures/* requests
    // (and falls back to ?v=<pkg.version> only for unknown dynamic paths)
    const requestedUrls: string[] = []
    const cache = new SharedTextureCache(async (url) => {
      requestedUrls.push(url)
      return new THREE.Texture()
    })
    for (const id of PBR_FAMILY_IDS) {
      await cache.getOrLoad(withAssetVersion(`/textures/pbr/${id}_albedo.webp`))
    }
    await cache.getOrLoad('/textures/foliage/foliage_conifer_albedo.webp')

    expect(requestedUrls).toHaveLength(PBR_FAMILY_IDS.length + 1)
    for (const u of requestedUrls) {
      expect(u).toMatch(/\.webp\?h=[0-9a-f]{8}$/)
    }
    // Unknown dynamic path falls back cleanly to ?v=<pkg.version>
    expect(withAssetVersion('/textures/foliage/unknown_dynamic.webp')).toBe(
      `/textures/foliage/unknown_dynamic.webp?v=${pkg.version}`
    )
    // Idempotency check
    const hashedLounge = withAssetVersion('/models/train/coach-lounge.glb')
    expect(withAssetVersion(hashedLounge)).toBe(hashedLounge)
    cache.dispose()
  })

  it('grounds EVERY prop & tea service flush inside its host table/bed/shelf bounds across all 4 carriages with zero duplicates', () => {
    const violations = auditAllCarriagePropBounds()
    expect(violations).toEqual([])

    // Strictly ONE Travel Journal (`sketchbook`) per carriage across all 4 selectable carriages
    for (const role of ['lounge', 'sleeper', 'deluxe', 'bistro'] as const) {
      const journals = CARRIAGE_PROP_PLACEMENTS[role].filter((p) => p.id === 'sketchbook')
      expect(journals, `${role} must mount strictly 1 Travel Journal`).toHaveLength(1)
    }

    // Verify Car 04 & Car 05 privacy curtains slide strictly along corridor-parallel Z axis (never perpendicular across beds)
    const consist = new TrainConsist()
    const sleeper = consist.getCarriageById('sleeper')
    const deluxe = consist.getCarriageById('deluxe')
    expect(sleeper.berthCurtainPanels.length).toBeGreaterThan(0)
    expect(deluxe.berthCurtainPanels.length).toBeGreaterThan(0)
    for (const bc of [...sleeper.berthCurtainPanels, ...deluxe.berthCurtainPanels]) {
      expect(bc.slideAxis).toBe('z')
      expect(bc.openScaleZ).toBeLessThan(0.2)
      expect(bc.closedScaleZ).toBeGreaterThan(0.9)
    }
    // Verify Car 04 privacy curtain sits on corridor glass rail (`x = +0.475`), completely clear of the bed center (`x = -0.44`)
    expect(sleeper.berthCurtainPanels[0].mesh.position.x).toBeGreaterThan(0.45)
    // Verify Car 05 privacy curtain sits on corridor door rail (`x = -0.52`), leaving bed <-> armchair sightline 100% open
    expect(deluxe.berthCurtainPanels[0].mesh.position.x).toBeLessThan(-0.48)
    consist.dispose()
  })

  it('supports unrestricted 360° interior yaw with comfortable pitch bounds and shortest-path recenter', () => {
    expect(THREE.MathUtils.radToDeg(WINDOW_MIN_PITCH_RAD)).toBeCloseTo(-55, 2)
    expect(THREE.MathUtils.radToDeg(WINDOW_MAX_PITCH_RAD)).toBeCloseTo(60, 2)

    // +350° recenter must rotate +10° forward to +360° (NOT -350° backward!)
    const from350 = THREE.MathUtils.degToRad(350)
    const targetFrom350 = computeShortestRecenterYaw(from350)
    expect(THREE.MathUtils.radToDeg(targetFrom350 - from350)).toBeCloseTo(10, 3)
    expect(Math.sin(targetFrom350)).toBeCloseTo(0, 5)
    expect(Math.cos(targetFrom350)).toBeCloseTo(1, 5)

    // -350° recenter must rotate -10° to -360°
    const fromNeg350 = THREE.MathUtils.degToRad(-350)
    const targetFromNeg350 = computeShortestRecenterYaw(fromNeg350)
    expect(THREE.MathUtils.radToDeg(targetFromNeg350 - fromNeg350)).toBeCloseTo(-10, 3)

    // +170° recenter rotates -170° to 0°
    const from170 = THREE.MathUtils.degToRad(170)
    expect(THREE.MathUtils.radToDeg(computeShortestRecenterYaw(from170) - from170)).toBeCloseTo(-170, 3)

    // +550° (1.53 turns) rotates +170° to +720° (shortest path <= 180°!)
    const from550 = THREE.MathUtils.degToRad(550)
    const delta550 = THREE.MathUtils.radToDeg(computeShortestRecenterYaw(from550) - from550)
    expect(Math.abs(delta550)).toBeLessThanOrEqual(180.001)
    expect(delta550).toBeCloseTo(170, 3)
  })

  it('removes multi-theme switching from store state (single canonical interior style only)', () => {
    expect('cabinTheme' in INITIAL_TRAIN_STATE).toBe(false)
    expect(INITIAL_TRAIN_STATE.cameraPannedAway).toBe(false)
  })
})
