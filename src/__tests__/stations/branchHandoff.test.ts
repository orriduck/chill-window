import { Group } from 'three/webgpu'
import { describe, expect, it, vi } from 'vitest'
import { StationManager } from '../../stations/StationBuilder'
import { BRUNSWICK, BRUNSWICK_S, SOUTH_S } from '../../world/boston/BostonService'
import { portlandGeometry as rail } from '../../world/boston/portland/geometry'
import { PortlandRoute } from '../../world/boston/portland/route'
import { PortlandStationScenes, branchHandoffForStation } from '../../world/boston/portland/StationScenes'
import { WorldSpline } from '../../world/WorldSpline'

describe('branch handoff between regular station and Portland branch hero', () => {
  it('maps open Portland branch stops to their corresponding station packs', () => {
    expect(branchHandoffForStation('brunswick')?.packId).toBe('r2-brunswick')
    expect(branchHandoffForStation('freeport')?.packId).toBe('r2-freeport')
    expect(branchHandoffForStation('portland-me')?.packId).toBe('r2-portland-transportation-center')
    expect(branchHandoffForStation('zurich-hb')).toBeNull()
  })

  it('preloads the incoming branch hero before arrival and mounts it synchronously on join', async () => {
    const spline = new WorldSpline(BRUNSWICK_S + 200)
    const parent = new Group()
    const scenes = new PortlandStationScenes()
    const bind = () => () => {}

    try {
      // Approaching Brunswick on the regular line: preload starts, nothing mounted yet.
      scenes.update(parent, spline, bind, BRUNSWICK_S + 200)
      expect(parent.getObjectByName('StationHero_r2-brunswick')).toBeUndefined()
      expect(scenes.isStationReady('r2-brunswick')).toBe(false)

      // Allow the preloaded station plan to finish building in the background.
      await vi.waitFor(() => {
        const preloaded = (scenes as unknown as { preloaded: Map<string, { prepared?: unknown }> }).preloaded
        expect(preloaded.get('r2-brunswick')?.prepared).toBeDefined()
      }, { timeout: 5000 })

      // Branch join tick: switch onto PortlandRoute at Brunswick (rebaseVersion increments).
      const route = new PortlandRoute()
      route.leg = 'west'
      route.distance = rail.brunswick - 12
      spline.bostonDeparture = true
      spline.portland = route
      spline.rebaseToS(SOUTH_S - route.distance)

      // Must mount synchronously in this very update() call (zero blank frame).
      scenes.update(parent, spline, bind, SOUTH_S - route.distance)
      expect(scenes.isStationReady('r2-brunswick')).toBe(true)
      expect(parent.getObjectByName('StationHero_r2-brunswick')).toBeDefined()
    } finally {
      scenes.dispose()
    }
  })

  it('keeps the outgoing regular station visible after branch join until the incoming hero is ready', () => {
    const spline = new WorldSpline(BRUNSWICK_S)
    const manager = new StationManager(spline, null, null)
    let heroReady = false
    manager.setBranchStationReadyCheck((packId) => packId === 'r2-brunswick' && heroReady)

    try {
      manager.rebuildAround(BRUNSWICK_S)
      const outgoing = manager.group.getObjectByName(`Station_${BRUNSWICK}_Brunswick`)
      expect(outgoing).toBeDefined()

      // Simulate joining the Freeport branch at Brunswick (~13.6 km s-coordinate jump).
      const route = new PortlandRoute()
      route.leg = 'west'
      route.distance = rail.brunswick - 12
      const joinS = SOUTH_S - route.distance
      spline.bostonDeparture = true
      spline.portland = route
      spline.rebaseToS(joinS)

      // Hero not mounted yet -> outgoing station MUST remain mounted and visible.
      manager.update(joinS, 1, 1, 'dwelling', BRUNSWICK)
      const held = manager.group.getObjectByName(`Station_${BRUNSWICK}_Brunswick`)
      expect(held).toBeDefined()
      expect(held?.visible).toBe(true)

      // Once incoming hero reports ready -> outgoing station is immediately removed.
      heroReady = true
      manager.update(joinS, 1.1, 1, 'dwelling', BRUNSWICK)
      expect(manager.group.getObjectByName(`Station_${BRUNSWICK}_Brunswick`)).toBeUndefined()
    } finally {
      manager.dispose()
    }
  })
})
