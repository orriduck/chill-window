import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import {
  BLADE_GRASS_CONFIG,
  computeFarGrassTaper,
  nearGrassPalette
} from '../world/BladeGrassField'
import {
  GROUND_COVER_CONFIG,
  GroundCoverRing,
  buildGrassTuftGeometry,
  buildShrubClumpGeometry
} from '../world/GroundCoverRing'
import { TREEJS_LOD_CONFIG } from '../world/treejs/TreeJsForestLayer'
import { WorldSpline } from '../world/WorldSpline'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { setTerrainSessionSeed } from '../world/TerrainPatchField'

function countTris(g: THREE.BufferGeometry): number {
  const idx = g.getIndex()
  const pos = g.getAttribute('position')
  return Math.round((idx ? idx.count : pos ? pos.count : 0) / 3)
}

describe('Wave 2D Perf: Initial JS lazy chunk boundaries, 240 m grass continuity & window triangle budget', () => {
  describe('1. Initial JS lazy chunk boundaries in Engine.ts', () => {
    it('loads WorldStreamer, CameraRig, BloomNode, and FXAANode via lazy dynamic import() instead of static entry imports', () => {
      const engineSrc = readFileSync(resolve('src/core/Engine.ts'), 'utf8')

      // Must NOT statically value-import heavy non-boot rendering/world modules
      expect(engineSrc).not.toMatch(/^\s*import\s+\{[^}]*\bWorldStreamer\b[^}]*\}\s+from\s+['"]\.\.\/world\/WorldStreamer['"]/m)
      expect(engineSrc).not.toMatch(/^\s*import\s+\{[^}]*\bCameraRig\b[^}]*\}\s+from\s+['"]\.\.\/camera\/CameraRig['"]/m)
      expect(engineSrc).not.toMatch(/^\s*import\s+\{[^}]*\bbloom\b[^}]*\}\s+from\s+['"]three\/addons\/tsl\/display\/BloomNode\.js['"]/m)
      expect(engineSrc).not.toMatch(/^\s*import\s+\{[^}]*\bfxaa\b[^}]*\}\s+from\s+['"]three\/addons\/tsl\/display\/FXAANode\.js['"]/m)

      // Must kick off parallel lazy imports inside Engine.init()
      expect(engineSrc).toMatch(/import\(\s*['"]\.\.\/world\/WorldStreamer['"]\s*\)/)
      expect(engineSrc).toMatch(/import\(\s*['"]\.\.\/camera\/CameraRig['"]\s*\)/)
      expect(engineSrc).toMatch(/import\(\s*['"]three\/addons\/tsl\/display\/BloomNode\.js['"]\s*\)/)
      expect(engineSrc).toMatch(/import\(\s*['"]three\/addons\/tsl\/display\/FXAANode\.js['"]\s*\)/)
    })
  })

  describe('2. BladeGrassField 240 m continuity, +72 m forward bias, exponential far taper & terrain PBR color match', () => {
    it('expands visual reach to 220–260 m with +60..+80 m forward heading bias and no increase in total blade budget', () => {
      expect(BLADE_GRASS_CONFIG.maxDistanceM).toBeGreaterThanOrEqual(220)
      expect(BLADE_GRASS_CONFIG.maxDistanceM).toBeLessThanOrEqual(260)
      expect(BLADE_GRASS_CONFIG.leadM).toBeGreaterThanOrEqual(60)
      expect(BLADE_GRASS_CONFIG.leadM).toBeLessThanOrEqual(80)
      expect(BLADE_GRASS_CONFIG.farTaperStartM).toBe(180)
      expect(BLADE_GRASS_CONFIG.farTaperEndM).toBe(240)
      expect(BLADE_GRASS_CONFIG.nominalVisibleBlades).toBeLessThanOrEqual(39_700)
      // Preserve full near-window blade detail & density (zero near-object quality cut)
      expect(BLADE_GRASS_CONFIG.lod.high.detail).toBe(4)
      expect(BLADE_GRASS_CONFIG.lod.high.density).toBe(9)
      // World-grid snap invariant stays intact
      const cell = BLADE_GRASS_CONFIG.fieldSizeM / (BLADE_GRASS_CONFIG.gridVerts - 1)
      expect(BLADE_GRASS_CONFIG.centerSnapM % BLADE_GRASS_CONFIG.tileSizeM).toBe(0)
      expect(Math.abs(BLADE_GRASS_CONFIG.centerSnapM / cell - Math.round(BLADE_GRASS_CONFIG.centerSnapM / cell))).toBeLessThan(1e-9)
    })

    it('exponentially tapers far grass smoothly to 0 across 180–240 m and trims behind-camera blind spot', () => {
      // Full near-window lushness out to 180 m ahead
      expect(computeFarGrassTaper(12, 10)).toBe(1)
      expect(computeFarGrassTaper(96, 80)).toBe(1)
      expect(computeFarGrassTaper(180, 160)).toBe(1)

      // Smooth strictly decreasing exponential taper across 180..240 m
      const t195 = computeFarGrassTaper(195, 190)
      const t210 = computeFarGrassTaper(210, 205)
      const t225 = computeFarGrassTaper(225, 220)
      const t240 = computeFarGrassTaper(240, 235)
      expect(t195).toBeLessThan(1)
      expect(t195).toBeGreaterThan(t210)
      expect(t210).toBeGreaterThan(t225)
      expect(t225).toBeGreaterThan(0)
      expect(t240).toBe(0)
      expect(computeFarGrassTaper(260, 250)).toBe(0)

      // Behind-camera blind spot smoothly trimmed to 0 beyond behindCullEndM
      expect(computeFarGrassTaper(40, -40)).toBe(1)
      const behindMid = computeFarGrassTaper(74, -74)
      expect(behindMid).toBeGreaterThan(0)
      expect(behindMid).toBeLessThan(1)
      expect(computeFarGrassTaper(100, -100)).toBe(0)
    })

    it('matches grass base/tip/variation palette closely to WorldStreamer terrain PBR meadow greens', () => {
      const pal = nearGrassPalette(
        { snowCover: 0, autumn: 0, steppe: 0, marsh: 0, season: null },
        { base: new THREE.Color(), tip: new THREE.Color(), variation: new THREE.Color(), heightScale: 1 }
      )
      expect(`#${pal.base.getHexString()}`).toBe('#25391f')
      expect(`#${pal.tip.getHexString()}`).toBe('#4d6535')
      expect(`#${pal.variation.getHexString()}`).toBe('#62723f')
    })
  })

  describe('3. GroundCoverRing 2-tier geometry, 240 m reach, per-instance frustum culling & zero placement drift', () => {
    it('preserves full near grass (50 tris) and shrub (80 tris) fidelity while cutting far-tier grass (4 tris) and expanding reach to 240 m', () => {
      const nearGeom = buildGrassTuftGeometry(GROUND_COVER_CONFIG.nearBladeCount, GROUND_COVER_CONFIG.nearBladeSegments)
      const farGeom = buildGrassTuftGeometry(GROUND_COVER_CONFIG.farBladeCount, GROUND_COVER_CONFIG.farBladeSegments)
      const shrubGeom = buildShrubClumpGeometry()
      try {
        expect(countTris(nearGeom)).toBe(50)
        expect(countTris(farGeom)).toBe(4)
        expect(countTris(shrubGeom)).toBe(80)
        expect(GROUND_COVER_CONFIG.maxDistanceM).toBeGreaterThanOrEqual(220)
        expect(GROUND_COVER_CONFIG.maxDistanceM).toBeLessThanOrEqual(260)
        expect(GROUND_COVER_CONFIG.forwardLeadM).toBeGreaterThanOrEqual(60)
        expect(GROUND_COVER_CONFIG.forwardLeadM).toBeLessThanOrEqual(80)
        expect(GROUND_COVER_CONFIG.farTaperStartM).toBe(180)
        expect(GROUND_COVER_CONFIG.farTaperEndM).toBe(240)
      } finally {
        nearGeom.dispose()
        farGeom.dispose()
        shrubGeom.dispose()
      }
    })

    it('culls unseen opposite-side/behind-camera tufts while preserving exact world placement metadata', () => {
      setTerrainSessionSeed(20261213)
      const s = 12_648_365 // Jiangnan open-line meadow
      const spline = new WorldSpline(s)
      spline.recenterOriginImmediate(s)
      const surface = new UnifiedWorldSurface(spline)
      const ring = new GroundCoverRing(spline, null, surface)

      try {
        const smp = spline.sampleLocal(s)
        // 1. Unculled baseline (no camera)
        ring.rebuildAround(s, smp.pos)
        const unculledCount = ring.getInstanceCount()
        expect(unculledCount).toBeGreaterThan(2000)

        // Snapshot exact world placements of near & far grass without camera culling
        const readPositions = (meshName: string) => {
          const im = ring.group.getObjectByName(meshName) as THREE.InstancedMesh
          const arr = im.instanceMatrix.array as Float32Array
          const out = new Set<string>()
          for (let i = 0; i < im.count; i++) {
            const o = i * 16
            const wx = Math.round((arr[o + 12] + spline.originOffset.x) * 100)
            const wy = Math.round(arr[o + 13] * 100)
            const wz = Math.round((arr[o + 14] + spline.originOffset.z) * 100)
            out.add(`${wx}:${wy}:${wz}`)
          }
          return out
        }
        const allNear = readPositions('NearFieldGrassTufts')
        const allFar = readPositions('NearFieldGrassTuftsFar')
        expect(allNear.size).toBeGreaterThan(500)
        expect(allFar.size).toBeGreaterThan(500)

        // 2. Side-window camera looking strictly left: must cull opposite side & behind-camera tufts
        const cam = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 4000)
        cam.position.copy(smp.pos).addScaledVector(smp.up, 2.1)
        cam.lookAt(cam.position.clone().addScaledVector(smp.flatRight, -120).addScaledVector(smp.tangent, 25))
        cam.updateMatrixWorld(true)

        ring.update(s, 1.0, 0, 0, smp.pos, cam)
        const culledCount = ring.getInstanceCount()
        expect(culledCount).toBeGreaterThan(500)
        expect(culledCount).toBeLessThan(unculledCount * 0.65)

        // Every visible tuft in window camera MUST match an exact placement from the unculled set (zero placement drift!)
        const visNear = readPositions('NearFieldGrassTufts')
        const visFar = readPositions('NearFieldGrassTuftsFar')
        expect(visNear.size).toBeGreaterThan(100)
        expect(visFar.size).toBeGreaterThan(100)
        for (const key of visNear) expect(allNear.has(key)).toBe(true)
        for (const key of visFar) expect(allFar.has(key)).toBe(true)
      } finally {
        ring.dispose()
      }
    })
  })

  describe('4. TreeJsForestLayer near-object LOD preservation contract', () => {
    it('keeps Full->Light and Light->Impostor cutoffs intact across all viewpoints without lowering near tree detail', () => {
      expect(TREEJS_LOD_CONFIG.lightM).toBeGreaterThanOrEqual(40)
      expect(TREEJS_LOD_CONFIG.impostorM).toBeGreaterThanOrEqual(120)
      expect(TREEJS_LOD_CONFIG.maxDistanceM).toBeGreaterThanOrEqual(900)
    })
  })
})
