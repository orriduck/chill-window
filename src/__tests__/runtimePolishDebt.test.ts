import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { AssetRegistry } from '../core/Assets'
import { mountWarmupProxies } from '../core/bootPipelineWarmup'
import { TRAIN_MODEL_REGISTRY } from '../rolling-stock/TrainModelRegistry'
import { TrainMaterialPalette } from '../train/TrainMaterials'
import {
  PAINT_LIFT_ATTRIBUTE,
  createPassingLiveryMaterials,
  disposePassingLiveryMaterials,
  ensurePaintLiftAttribute
} from '../train-exterior/PassingTrainLivery'
import { ForestLodSystem } from '../world/ForestLodSystem'
import { GLOBAL_STATIONS, GLOBAL_STATION_COUNT } from '../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { WorldSpline } from '../world/WorldSpline'
import { TREEJS_LOD_CONFIG, type TreeJsForestLayer } from '../world/treejs/TreeJsForestLayer'
import { RouteAtlasModal, pickAtlasStationAt } from '../ui/RouteAtlasModal'
import {
  NATURAL_EARTH_LAND_COMBINED_PATH,
  NATURAL_EARTH_LAND_PATHS,
  WORLD_RENDERED_LEGS,
  WORLD_STATIC_LEG_PATHS,
  WORLD_STATION_POINTS,
  projectLonLat
} from '../ui/worldMapData'

const ROOT = resolve(process.cwd())

describe('Runtime polish debt regressions', () => {
  describe('1. _paintlift AttributeNode contract & warmup proxies', () => {
    it('declares _paintlift as a required vertex attribute on body/accent and attaches it in mountWarmupProxies', () => {
      const palette = new TrainMaterialPalette()
      const mats = createPassingLiveryMaterials(palette, TRAIN_MODEL_REGISTRY['sncf-tgv-m'])
      const scene = new THREE.Scene()
      const assets = new AssetRegistry()

      try {
        expect((mats.body.userData as { requiredAttributes?: Record<string, number> }).requiredAttributes).toEqual({
          [PAINT_LIFT_ATTRIBUTE]: 1
        })
        expect((mats.accent.userData as { requiredAttributes?: Record<string, number> }).requiredAttributes).toEqual({
          [PAINT_LIFT_ATTRIBUTE]: 1
        })
        expect((mats.dark.userData as { requiredAttributes?: Record<string, number> }).requiredAttributes).toBeUndefined()
        expect((mats.headlamp.userData as { requiredAttributes?: Record<string, number> }).requiredAttributes).toBeUndefined()
        expect((mats.windows.userData as { requiredAttributes?: Record<string, number> }).requiredAttributes).toBeUndefined()

        const unmount = mountWarmupProxies(
          scene,
          new THREE.Vector3(),
          [mats.body, mats.accent, mats.dark, mats.headlamp, mats.windows],
          assets
        )
        const proxyGroup = scene.getObjectByName('DeferredMaterialWarmupProxies')
        expect(proxyGroup).toBeDefined()

        const proxyMeshes: THREE.Mesh[] = []
        proxyGroup!.traverse((o) => {
          if (o instanceof THREE.Mesh) proxyMeshes.push(o)
        })
        const bodyMesh = proxyMeshes.find((m) => m.material === mats.body)!
        const accentMesh = proxyMeshes.find((m) => m.material === mats.accent)!
        const darkMesh = proxyMeshes.find((m) => m.material === mats.dark)!

        expect(bodyMesh).toBeDefined()
        expect(accentMesh).toBeDefined()
        expect(darkMesh).toBeDefined()

        const bodyLift = bodyMesh.geometry.getAttribute(PAINT_LIFT_ATTRIBUTE)
        expect(bodyLift).toBeDefined()
        expect(bodyLift.itemSize).toBe(1)
        expect(bodyLift.count).toBe(bodyMesh.geometry.getAttribute('position').count)
        expect(accentMesh.geometry).toBe(bodyMesh.geometry)
        expect(darkMesh.geometry.getAttribute(PAINT_LIFT_ATTRIBUTE)).toBeUndefined()

        unmount()
        expect(scene.getObjectByName('DeferredMaterialWarmupProxies')).toBeUndefined()
      } finally {
        disposePassingLiveryMaterials(mats)
        assets.dispose()
      }
    })

    it('ensurePaintLiftAttribute zero-fills missing _paintlift while preserving authored swoosh values', () => {
      const plain = new THREE.BoxGeometry(1, 1, 1)
      ensurePaintLiftAttribute(plain)
      const attr = plain.getAttribute(PAINT_LIFT_ATTRIBUTE)
      expect(attr).toBeDefined()
      expect(attr.itemSize).toBe(1)
      expect(attr.count).toBe(plain.getAttribute('position').count)
      expect(Array.from(attr.array).every((v) => v === 0)).toBe(true)

      const authored = new THREE.BufferGeometry()
      authored.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1], 3))
      authored.setAttribute(PAINT_LIFT_ATTRIBUTE, new THREE.Float32BufferAttribute([0.25, 0.75], 1))
      ensurePaintLiftAttribute(authored)
      expect(Array.from(authored.getAttribute(PAINT_LIFT_ATTRIBUTE).array)).toEqual([0.25, 0.75])

      plain.dispose()
      authored.dispose()
    })
  })

  describe('2. ForestLodSystem live stats with TreeJsForestLayer active', () => {
    it('reports accurate non-zero near/mid/far/shadowCasting counts when tree.js handles standard species', () => {
      const spline = new WorldSpline()
      spline.recenterOriginImmediate(12_000)
      const surface = new UnifiedWorldSurface(spline)
      const forest = new ForestLodSystem(spline, null, surface)

      // Stub a TreeJsForestLayer handling the exact 6 standard species (indices 0..4, 6; leaving willows on InstancedMesh)
      const handledIndices = new Set([0, 1, 2, 3, 4, 6])
      const stubTreeJs = {
        group: new THREE.Group(),
        lodConfig: TREEJS_LOD_CONFIG,
        ready: true,
        handles: (spIdx: number) => handledIndices.has(spIdx),
        setSlice: () => {},
        dropSlice: () => {},
        clear: () => {},
        syncOrigin: () => false,
        geometries: () => null,
        update: () => {},
        prepareDetailLevelsForWarmup: async () => {},
        treeCount: () => 0,
        dispose: () => {}
      } as unknown as TreeJsForestLayer

      try {
        forest.attachTreeJsForTest(stubTreeJs)
        const smp = spline.sampleLocal(12_000)
        forest.rebuildAround(12_000, smp.pos)

        const stats = forest.getStats()
        const audit = forest.auditGroundContact()
        const totalStats = stats.near + stats.mid + stats.far

        expect(audit.checkedTrees).toBeGreaterThan(250)
        expect(totalStats).toBeGreaterThan(250)
        // Unculled 3D-distance tree.js stats track horizontal 2D audit count closely (only outer-rim hillside delta).
        expect(Math.abs(totalStats - audit.checkedTrees)).toBeLessThanOrEqual(
          Math.max(10, Math.ceil(audit.checkedTrees * 0.02))
        )
        expect(stats.near).toBeGreaterThan(0)
        expect(stats.mid).toBeGreaterThan(0)
        expect(stats.far).toBeGreaterThan(0)
        expect(stats.shadowCasting).toBeGreaterThan(0)
        expect(stats.shadowCasting).toBeLessThanOrEqual(stats.near)
      } finally {
        forest.dispose()
      }
    })
  })

  describe('3. Route Atlas SVG/DOM reduction, precomputed geometry & lazy prefetch isolation', () => {
    it('merges 120 land paths into 1 and 190 static legs into 3 while preserving full map geometry and station picking', () => {
      expect(NATURAL_EARTH_LAND_COMBINED_PATH).toBe(NATURAL_EARTH_LAND_PATHS.join(' '))
      expect(WORLD_STATIC_LEG_PATHS['real-osm'].length).toBeGreaterThan(100)
      expect(WORLD_STATIC_LEG_PATHS['subsea-tunnel'].length).toBeGreaterThan(20)
      expect(WORLD_STATIC_LEG_PATHS['wilderness-overland'].length).toBeGreaterThan(20)

      const totalLegSegments = WORLD_RENDERED_LEGS.reduce((n, l) => n + l.svgPaths.length, 0)
      const combinedMCount = (
        WORLD_STATIC_LEG_PATHS['real-osm'] +
        WORLD_STATIC_LEG_PATHS['subsea-tunnel'] +
        WORLD_STATIC_LEG_PATHS['wilderness-overland']
      ).match(/M/g)?.length
      expect(combinedMCount).toBe(totalLegSegments)

      expect(WORLD_STATION_POINTS).toHaveLength(GLOBAL_STATION_COUNT)
      for (const st of GLOBAL_STATIONS) {
        const expected = projectLonLat(st.lonDeg, st.latDeg)
        expect(WORLD_STATION_POINTS[st.index]).toEqual(expected)
      }
      const zurich = GLOBAL_STATIONS[0]
      const zPt = WORLD_STATION_POINTS[zurich.index]
      expect(pickAtlasStationAt(zPt.x, zPt.y)).toBe(zurich.index)
    })

    it('renders consolidated SVG paths, memoized subtrees, delegated station indices, and idle-prefetches RouteAtlasModal cleanly', () => {
      const html = renderToStaticMarkup(React.createElement(RouteAtlasModal, { onClose: () => {} }))

      const landPaths = html.match(/class="atlas-land-poly"/g) ?? []
      expect(landPaths).toHaveLength(1)

      const staticLegLayer = html.match(/<g class="atlas-legs-layer">[\s\S]*?<\/g>/)?.[0] ?? ''
      const staticLegPaths = staticLegLayer.match(/<path /g) ?? []
      expect(staticLegPaths).toHaveLength(3)

      const timetableRows = html.match(/data-station-row="/g) ?? []
      expect(timetableRows).toHaveLength(GLOBAL_STATION_COUNT)

      const delegatedIndices = html.match(/data-station-index="/g) ?? []
      expect(delegatedIndices.length).toBe(GLOBAL_STATION_COUNT * 2)

      const appSrc = readFileSync(resolve(ROOT, 'src/ui/App.tsx'), 'utf8')
      expect(appSrc).toContain('loadRouteAtlasModal')
      expect(appSrc).not.toMatch(/worldMapData/)
    })
  })
})
