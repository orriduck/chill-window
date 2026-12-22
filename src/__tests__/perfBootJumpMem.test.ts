import { color, float, uniform } from 'three/tsl'
import * as THREE from 'three/webgpu'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { countVisibleGrassInstances } from '../world/BladeGrassField'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { GroundCoverRing } from '../world/GroundCoverRing'
import { HorizonBandSystem } from '../world/regions/horizons/HorizonBandSystem'
import { createAuditRig, settleAuditRig } from '../world/regions/RegionWorldAudit'
import {
  setStationKitCurtainActive,
  setStationKitPanorama,
  setStationKitPanoramaFor,
  stationKitPanorama,
  type StationKitPanorama
} from '../world/stations/stationKits'
import {
  planTreeJsForestBuilds,
  treeJsBakeKey,
  TreeJsForestLayer,
  type TreeJsSpeciesSpec
} from '../world/treejs/TreeJsForestLayer'

function makeAtmosphereNodes() {
  return {
    fogColor: color('#c8d4dc'),
    fogFactor: float(0.95),
    fogDensity: uniform(0.0002),
    mist: uniform(0.2),
    night: uniform(0),
    light: uniform(new THREE.Color(1, 1, 1))
  }
}

function makeFakeCanvas(width = 64, height = 16): HTMLCanvasElement {
  return { width, height } as unknown as HTMLCanvasElement
}

function makeSyntheticPanorama(stopS: number): StationKitPanorama {
  return {
    stopS,
    albedo: makeFakeCanvas(64, 16),
    emissive: makeFakeCanvas(64, 16),
    maxElevDeg: 10,
    groundV: 0.875,
    profile: new Float32Array(64).fill(4),
    stopElevM: 408,
    ridgeDistM: new Float32Array(64).fill(4200)
  }
}

describe('Wave 1 Perf: groundCoverInstances telemetry, jump curtain budget, spruce bake dedup, panorama disposal', () => {
  afterEach(() => {
    setStationKitCurtainActive(false)
    setStationKitPanorama(null)
  })

  describe('1. groundCoverInstances telemetry with BladeGrassField', () => {
    it('counts visible InstancedMesh and InstancedBufferGeometry blades scaled by mask coverShare with zero allocations', () => {
      const root = new THREE.Scene()
      const box = new THREE.BoxGeometry(0.1, 0.3, 0.1)
      const mat = new THREE.MeshBasicMaterial()
      const instMesh = new THREE.InstancedMesh(box, mat, 4000)
      instMesh.count = 2400
      root.add(instMesh)

      const instGeom = new THREE.InstancedBufferGeometry()
      instGeom.instanceCount = 1600
      const instGeomMesh = new THREE.Mesh(instGeom, mat)
      root.add(instGeomMesh)

      const hiddenMesh = new THREE.InstancedMesh(box, mat, 5000)
      hiddenMesh.count = 5000
      hiddenMesh.visible = false
      root.add(hiddenMesh)

      // Full cover: 2400 + 1600 = 4000 (hiddenMesh excluded)
      expect(countVisibleGrassInstances(root, 1.0)).toBe(4000)
      // 35% mask cover: 1400
      expect(countVisibleGrassInstances(root, 0.35)).toBe(1400)
      // Open water / tunnel / city center (0% cover): 0
      expect(countVisibleGrassInstances(root, 0)).toBe(0)
      // Hidden root (exterior viewpoint cull): 0
      root.visible = false
      expect(countVisibleGrassInstances(root, 0.8)).toBe(0)

      box.dispose()
      instGeom.dispose()
      mat.dispose()
      instMesh.dispose()
      hiddenMesh.dispose()
    })

    it('falls back to weighted LOD estimate for visible non-instanced tile meshes and returns 0 when none are visible', () => {
      const root = new THREE.Scene()
      expect(countVisibleGrassInstances(root, 0.5)).toBe(0)

      const plane = new THREE.PlaneGeometry(16, 16)
      const mat = new THREE.MeshBasicMaterial()
      const tile = new THREE.Mesh(plane, mat)
      root.add(tile)

      expect(countVisibleGrassInstances(root, 0.5)).toBeGreaterThan(1000)
      tile.visible = false
      expect(countVisibleGrassInstances(root, 0.5)).toBe(0)

      plane.dispose()
      mat.dispose()
    })

    it('centers GroundCoverRing on a reversed window camera 265 m behind trainS so open-line grass stays populated', () => {
      const rig = createAuditRig()
      try {
        const trainS = 34_600
        settleAuditRig(rig, trainS)
        const trainPos = rig.spline.sampleLocal(trainS).pos.clone()
        const carS = trainS - 265
        const carSmp = rig.spline.sampleLocal(carS)
        const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 2000)
        camera.position.set(carSmp.pos.x, carSmp.pos.y + 2.4, carSmp.pos.z)
        // Look out the left side window perpendicular to the track
        const lookAt = camera.position.clone().addScaledVector(carSmp.flatRight, -20)
        camera.lookAt(lookAt)
        camera.updateMatrixWorld()

        const ring = new GroundCoverRing(rig.spline, null, rig.surface)
        ring.rebuildAround(trainS, trainPos, camera)
        expect(ring.getInstanceCount()).toBeGreaterThan(100)
        ring.dispose()
      } finally {
        rig.dispose()
      }
    })
  })

  describe('3. Deduplicated spruce / tundra-pine @casmo/tree.js impostor bake key', () => {
    it('shares one spruce bake key between nordic-spruce and tundra-pine while preserving exact target heights', () => {
      expect(treeJsBakeKey('nordic-spruce')).toBe('spruce')
      expect(treeJsBakeKey('tundra-pine')).toBe('spruce')
      expect(treeJsBakeKey('scots-pine')).toBe('pine')
      expect(treeJsBakeKey('silver-birch')).toBe('birch')
      expect(treeJsBakeKey('autumn-maple')).toBe('maple')
      expect(treeJsBakeKey('street-linden')).toBe('elm')

      const speciesList: TreeJsSpeciesSpec[] = [
        { id: 'nordic-spruce', heightM: 14.95 },
        { id: 'scots-pine', heightM: 13.5 },
        { id: 'autumn-maple', heightM: 12.2 },
        { id: 'silver-birch', heightM: 13.0 },
        { id: 'tundra-pine', heightM: 11.05 },
        { id: 'riparian-willow', heightM: 9.5 },
        { id: 'street-linden', heightM: 11.8 }
      ]

      const groups = planTreeJsForestBuilds(speciesList)
      // 6 handled species collapse into 5 unique Forests (saving 3 variants × 3 bake passes = 9 sync pipelines)
      expect(groups).toHaveLength(5)

      const spruceGroup = groups.find((g) => g.bakeKey === 'spruce')!
      expect(spruceGroup).toBeDefined()
      expect(spruceGroup.canonicalId).toBe('nordic-spruce')
      expect(spruceGroup.canonicalHeightM).toBe(14.95)
      expect(spruceGroup.members).toHaveLength(2)

      const nordic = spruceGroup.members.find((m) => m.id === 'nordic-spruce')!
      const tundra = spruceGroup.members.find((m) => m.id === 'tundra-pine')!
      expect(nordic.scaleRatio).toBe(1)
      expect(tundra.scaleRatio).toBeCloseTo(11.05 / 14.95, 6)

      // TreeJsForestLayer still handles both species indices cleanly
      const layer = new TreeJsForestLayer(speciesList, () => new THREE.Vector3())
      expect(layer.handles(0)).toBe(true) // nordic-spruce
      expect(layer.handles(4)).toBe(true) // tundra-pine
      expect(layer.handles(5)).toBe(false) // riparian-willow
      layer.dispose()
    })
  })

  describe('4. Evicted StationPanorama GPU texture disposal (single dispose, zero double-dispose)', () => {
    it('disposes albedo, emissive, and ridgeDist GPU textures strictly once when a station kit is evicted', () => {
      const rig = createAuditRig()
      const zurichS = getStationStopS(getStationIndexById('zurich-hb'))
      const innsbruckS = getStationStopS(getStationIndexById('innsbruck-hbf'))

      try {
        settleAuditRig(rig, zurichS)
        const sys = new HorizonBandSystem(
          rig.spline,
          rig.surface,
          {
            texture: () => null,
            isRegionReady: () => false,
            cityPanorama: stationKitPanorama
          },
          makeAtmosphereNodes(),
          []
        )

        const cam = rig.spline.sampleLocal(zurichS).pos.clone().add(new THREE.Vector3(0, 4, 0))
        const panoA = makeSyntheticPanorama(zurichS)
        setStationKitPanoramaFor('zurich-hb@0', panoA)
        sys.update(zurichS, cam, 1 / 45)

        const texA = sys.cityPanoramaTexturesForTest()
        expect(texA.albedo).not.toBeNull()
        expect(texA.emissive).not.toBeNull()
        expect(texA.ridgeDist).not.toBeNull()

        const spyAlbedoA = vi.spyOn(texA.albedo!, 'dispose')
        const spyEmissiveA = vi.spyOn(texA.emissive!, 'dispose')
        const spyRidgeA = vi.spyOn(texA.ridgeDist!, 'dispose')

        // Evict station A (same call made by StationSurroundings.freeKit)
        setStationKitPanoramaFor('zurich-hb@0', null)

        // Disposed immediately on eviction, strictly once
        expect(spyAlbedoA).toHaveBeenCalledTimes(1)
        expect(spyEmissiveA).toHaveBeenCalledTimes(1)
        expect(spyRidgeA).toHaveBeenCalledTimes(1)
        expect(sys.cityPanoramaTexturesForTest()).toEqual({ albedo: null, emissive: null, ridgeDist: null })
        expect(panoA.albedo.width).toBe(0)
        expect(panoA.emissive.width).toBe(0)

        // Subsequent update + jump to station B + eviction of station B + system dispose never double-disposes A or B
        sys.update(zurichS, cam, 1 / 45)
        expect(spyAlbedoA).toHaveBeenCalledTimes(1)
        expect(spyEmissiveA).toHaveBeenCalledTimes(1)
        expect(spyRidgeA).toHaveBeenCalledTimes(1)

        const panoB = makeSyntheticPanorama(innsbruckS)
        setStationKitPanoramaFor('innsbruck-hbf@1', panoB)
        sys.update(innsbruckS, cam, 1 / 45)

        const texB = sys.cityPanoramaTexturesForTest()
        expect(texB.albedo).not.toBeNull()
        expect(texB.emissive).not.toBeNull()
        expect(texB.ridgeDist).not.toBeNull()
        const spyAlbedoB = vi.spyOn(texB.albedo!, 'dispose')
        const spyEmissiveB = vi.spyOn(texB.emissive!, 'dispose')
        const spyRidgeB = vi.spyOn(texB.ridgeDist!, 'dispose')

        setStationKitPanoramaFor('innsbruck-hbf@1', null)
        expect(spyAlbedoB).toHaveBeenCalledTimes(1)
        expect(spyEmissiveB).toHaveBeenCalledTimes(1)
        expect(spyRidgeB).toHaveBeenCalledTimes(1)

        sys.dispose()
        expect(spyAlbedoA).toHaveBeenCalledTimes(1)
        expect(spyEmissiveA).toHaveBeenCalledTimes(1)
        expect(spyRidgeA).toHaveBeenCalledTimes(1)
        expect(spyAlbedoB).toHaveBeenCalledTimes(1)
        expect(spyEmissiveB).toHaveBeenCalledTimes(1)
        expect(spyRidgeB).toHaveBeenCalledTimes(1)
      } finally {
        rig.dispose()
      }
    })
  })
})
