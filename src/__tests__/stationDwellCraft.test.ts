import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { getStationDescriptor } from '../world/BiomeRegistry'
import { GLOBAL_STATION_COUNT, ISLAND_PLATFORM_TRACK2_LAT_M, getStationIndexById } from '../world/GlobalRailNetwork'
import {
  CANOPY_POOL_LIGHT_CONFIG,
  DWELL_PLATFORM_TOP_Y,
  PID_BOARD_HEIGHT_M,
  PID_BOARD_WIDTH_M,
  PID_MIN_SIGN_SEPARATION_M,
  PID_MIN_TRACK_CLEARANCE_M,
  RAIN_PUDDLE_CONFIG,
  TRACK_ENVELOPE_HALF_W,
  buildHangingPlatformPidBoard,
  computePlatformPidPlacement,
  evaluateCanopyPoolFalloff,
  evaluatePlatformPuddle,
  resolvePlatformPidSpec,
  stationWindowGlow
} from '../stations/StationDwellCraft'
import { StationManager } from '../stations/StationBuilder'
import { WorldSpline } from '../world/WorldSpline'

describe('Wave 3A Station Dwell Craft', () => {
  describe('wet-platform procedural rain puddles', () => {
    it('stays completely dry below wetness onset and forms crisp low-roughness puddles in rain', () => {
      const dry = evaluatePlatformPuddle(0.08, 0.9, 0.9, 1.0, 0.78)
      expect(dry.wetDrive).toBe(0)
      expect(dry.puddleMask).toBe(0)
      expect(dry.roughness).toBeGreaterThan(0.7)

      const wetPuddle = evaluatePlatformPuddle(0.92, 0.85, 0.82, 1.0, 0.78)
      expect(wetPuddle.wetDrive).toBe(1)
      expect(wetPuddle.puddleMask).toBeGreaterThan(0.95)
      expect(wetPuddle.roughness).toBeCloseTo(RAIN_PUDDLE_CONFIG.puddleRoughness, 3)
      expect(wetPuddle.colorScale).toBeLessThan(0.55)

      const wetDrySpot = evaluatePlatformPuddle(0.92, 0.18, 0.15, 1.0, 0.78)
      expect(wetDrySpot.puddleMask).toBe(0)
      expect(wetDrySpot.roughness).toBeGreaterThan(wetPuddle.roughness + 0.25)
      expect(wetDrySpot.colorScale).toBeGreaterThan(wetPuddle.colorScale)
    })

    it('suppresses puddles cleanly on vertical walls and plinth faces', () => {
      const wall = evaluatePlatformPuddle(0.95, 0.95, 0.95, 0.0, 0.8)
      expect(wall.puddleMask).toBe(0)
      const sloped = evaluatePlatformPuddle(0.95, 0.95, 0.95, 0.65, 0.8)
      expect(sloped.puddleMask).toBe(0)
    })
  })

  describe('hanging next-train departure PID boards', () => {
    it('resolves operator-authentic styles and real next-station destinations across corridors', () => {
      const zurich = resolvePlatformPidSpec(getStationDescriptor(getStationIndexById('zurich-hb')), 20.25)
      expect(zurich.footerLabel).toContain('SBB CFF FFS')
      expect(zurich.borderHex).toBeNull()
      expect(zurich.rows[0].destination).toBe(getStationDescriptor(2).name)
      expect(zurich.rows[0].timeLabel).toBe('20:18')

      const linz = resolvePlatformPidSpec(getStationDescriptor(getStationIndexById('linz-hbf')), 14.0)
      expect(linz.footerLabel).toContain('ÖBB')
      expect(linz.rows[0].service).toBe('RJX')

      const keleti = resolvePlatformPidSpec(getStationDescriptor(getStationIndexById('budapest-keleti')), 9.5)
      expect(keleti.accentHex).toBe('#f2c41a')
      expect(keleti.footerLabel).toContain('MÁV-START')

      const york = resolvePlatformPidSpec(getStationDescriptor(getStationIndexById('york')), 18.0)
      expect(york.bgHex).toBe('#111316')
      expect(york.footerLabel).toContain('LNER')

      const basel = resolvePlatformPidSpec(getStationDescriptor(getStationIndexById('basel-sbb')), 23.98)
      expect(basel.rows[0].timeLabel).toBe('00:02')
      expect(basel.rows[0].destination).toBe(getStationDescriptor((getStationIndexById('basel-sbb') % GLOBAL_STATION_COUNT) + 1).name)
    })

    it('clears Track 1/2 swept envelopes, stays above platform head height, and avoids existing signage sockets', () => {
      const halfW = PID_BOARD_WIDTH_M * 0.5
      for (const sideSign of [1, -1] as const) {
        const avoid = [
          { x: sideSign * 4.2, y: 3.8, z: 0.6 },
          { x: sideSign * 4.2, y: 3.9, z: 4.0 },
          { x: sideSign * 4.2, y: 3.9, z: 7.4 }
        ]
        const p = computePlatformPidPlacement({
          sideSign,
          canopyRefX: sideSign * 4.35,
          canopyRefY: 4.8,
          anchorZ: 0,
          terminusEndZ: 30.5,
          avoidSockets: avoid
        })
        const minAbsEdge = Math.min(Math.abs(p.x - halfW), Math.abs(p.x + halfW))
        expect(minAbsEdge).toBeGreaterThanOrEqual(TRACK_ENVELOPE_HALF_W + PID_MIN_TRACK_CLEARANCE_M - 1e-4)
        if (sideSign === -1) {
          expect(p.x - halfW).toBeGreaterThanOrEqual(-ISLAND_PLATFORM_TRACK2_LAT_M + TRACK_ENVELOPE_HALF_W + PID_MIN_TRACK_CLEARANCE_M - 1e-4)
        }
        const boardBottomY = p.y - PID_BOARD_HEIGHT_M * 0.5
        expect(boardBottomY - DWELL_PLATFORM_TOP_Y).toBeGreaterThanOrEqual(2.10)
        expect(p.rodTopY).toBeGreaterThan(p.y + PID_BOARD_HEIGHT_M * 0.5)
        expect(p.z).toBeLessThan(30.5 - 3.0)
        for (const s of avoid) {
          expect(Math.abs(p.z - s.z)).toBeGreaterThanOrEqual(PID_MIN_SIGN_SEPARATION_M)
        }
      }
    })

    it('builds strictly 2 draw calls, obeys emissive bloom cap, and disposes cleanly on eviction', () => {
      const desc = getStationDescriptor(getStationIndexById('zurich-hb'))
      const ironMat = new THREE.MeshStandardNodeMaterial({ color: '#2d343d', roughness: 0.46, metalness: 0.72 })
      const pid = buildHangingPlatformPidBoard(
        desc,
        { x: 4.35, y: 3.44, z: -5.8, rodTopY: 4.8 },
        ironMat,
        20.25,
        2.5
      )
      const meshes: THREE.Mesh[] = []
      pid.group.traverse((o) => {
        if (o instanceof THREE.Mesh) meshes.push(o)
      })
      expect(meshes).toHaveLength(2)
      expect(pid.screenMat.emissiveIntensity).toBeLessThanOrEqual(CANOPY_POOL_LIGHT_CONFIG.pidMaxEmissiveIntensity)

      const parent = new THREE.Group()
      parent.add(pid.group)
      let disposedGeoms = 0
      for (const m of meshes) {
        const orig = m.geometry.dispose.bind(m.geometry)
        m.geometry.dispose = () => {
          disposedGeoms++
          orig()
        }
      }
      pid.dispose()
      expect(pid.group.parent).toBeNull()
      expect(disposedGeoms).toBe(2)
      ironMat.dispose()
    })

    it('mounts and cleans up hero PID board cleanly inside StationManager.bindHeroStationGlb', () => {
      const spline = new WorldSpline()
      const sm = new StationManager(spline, null)
      const heroRoot = new THREE.Group()
      const heroDetail = new THREE.Group()
      heroDetail.name = 'hero_detail'
      heroRoot.add(heroDetail)

      const canopySock0 = new THREE.Object3D()
      canopySock0.name = 'socket_canopy_light_0'
      canopySock0.position.set(4.35, 4.6, -17.0)
      const canopySock1 = new THREE.Object3D()
      canopySock1.name = 'socket_canopy_light_1'
      canopySock1.position.set(4.35, 4.6, 10.0)
      const signSock = new THREE.Object3D()
      signSock.name = 'socket_sign_0'
      signSock.position.set(3.95, 3.85, 0.6)
      heroRoot.add(canopySock0, canopySock1, signSock)

      const cleanup = sm.bindHeroStationGlb('zurich-hb', heroRoot)
      const pidObj = heroDetail.getObjectByName('PlatformPidBoard_zurich-hb')
      expect(pidObj).toBeDefined()

      cleanup()
      expect(heroDetail.getObjectByName('PlatformPidBoard_zurich-hb')).toBeUndefined()
      sm.dispose()
    })
  })

  describe('warm canopy light pool calibration', () => {
    it('centers pool falloff directly beneath each luminaire and caps bulb emissive against bloom blowout', () => {
      const center = evaluateCanopyPoolFalloff(4.35, -17.0, 4.35, -17.0)
      const off1 = evaluateCanopyPoolFalloff(4.35, -17.0 + CANOPY_POOL_LIGHT_CONFIG.poolRadiusM, 4.35, -17.0)
      const far = evaluateCanopyPoolFalloff(4.35, -17.0 + 18.0, 4.35, -17.0)
      expect(center).toBeCloseTo(1.0, 4)
      expect(off1).toBeCloseTo(Math.exp(-0.5), 3)
      expect(far).toBeLessThan(0.01)
      expect(CANOPY_POOL_LIGHT_CONFIG.lampBulbMaxEmissive).toBeLessThan(2.5)
      expect(CANOPY_POOL_LIGHT_CONFIG.distanceM).toBeLessThanOrEqual(28)
      expect(CANOPY_POOL_LIGHT_CONFIG.decay).toBeGreaterThanOrEqual(1.6)
    })
  })

  it('keeps station windows dark at noon and unchanged from dusk to night', () => {
    expect(stationWindowGlow(1)).toBe(0)
    expect(stationWindowGlow(0.88)).toBe(0)
    expect(stationWindowGlow(0.7)).toBeCloseTo(0.6975, 4)
    expect(stationWindowGlow(0.4)).toBeCloseTo(1.11, 4)
    expect(stationWindowGlow(0)).toBeCloseTo(1.44, 4)
  })
})
