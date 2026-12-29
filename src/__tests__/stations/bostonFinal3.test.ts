import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { Mesh, type Object3D } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { SOUTH_S } from '../../world/boston/BostonService'
import { southBayCut } from '../../world/boston/SouthBayCut'
import { PortlandRoute, portlandStationSites } from '../../world/boston/portland/route'
import { stationRail } from '../../world/boston/portland/StationScenes'
import { stationSteps, type StationPlan } from '../../world/boston/portland/stationPlan'
import { CROSSINGS } from '../../world/boston/portland/towns/northCrossings'
import { registerPortlandCrossings } from '../../world/crossings'
import type { RoadLevels } from '../../world/stations/roadLevels'

const plans = new URL('../../world/boston/portland/stationPlans/', import.meta.url)

describe('Boston → Portland final 3 P2 fixes (Item #194)', () => {
  it('breaks the Portland fence at 9.5 km level crossing 9 even when stationFactor is 0', () => {
    registerPortlandCrossings('north', CROSSINGS, (m) => m + 8_000)

    const route = new PortlandRoute()
    route.leg = 'north'
    // Crossing 9 is at Town past=6234 (north s = -1766 m relative to SOUTH_S).
    const crossingS = SOUTH_S - 1766
    route.distance = SOUTH_S - crossingS

    // Outside any station pad so stationFactor === 0.
    expect(route.stationFactor(crossingS)).toBe(0)
    expect(route.crossingBreaksFence(crossingS)).toBe(true)
    expect(route.stationFence(crossingS, 1)).toBe(false)
    // Well clear of crossing 9 (100 m north along the line).
    const clearS = crossingS + 100
    expect(route.crossingBreaksFence(clearS)).toBe(false)
  })

  it('lowers SouthBayCut ground spike vertices 17027 and 16998 and removes them from boston-district.glb', async () => {
    const raw = JSON.parse(gunzipSync(readFileSync('tools/station-refs/levels/boston-south.out.json.gz')).toString()) as RoadLevels
    const cut = southBayCut(raw)
    expect(cut.ground.v[17027 * 3 + 2]).toBeLessThanOrEqual(-0.36)
    expect(cut.ground.v[16998 * 3 + 2]).toBeLessThanOrEqual(-0.36)

    const bytes = Uint8Array.from(readFileSync('src/world/boston/boston-district.glb'))
    const scene = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '')).scene as unknown as Object3D
    scene.updateMatrixWorld(true)
    const spikes: string[] = []
    scene.traverse((node) => {
      if (!(node instanceof Mesh) || node.name !== 'StationKit_boston-south_roads_outer') return
      const pos = node.geometry.getAttribute('position')
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
        if ((Math.hypot(x - 1047.02, z + 693.99) < 0.5 || Math.hypot(x - 1049.97, z + 695.02) < 0.5) && y > 0.5) {
          spikes.push(`(${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`)
        }
      }
    })
    expect(spikes).toEqual([])
  })

  it('adds vertical end posts to Lansdowne high-platform rails and seals the 9 cm path ground gap with a skirt', () => {
    const site = portlandStationSites.find((s) => s.pack === 'r2-lansdowne')!
    const plan = JSON.parse(readFileSync(new URL('r2-lansdowne.json', plans), 'utf8')) as StationPlan
    const { rows, first } = stationRail(site)
    // Simulate recomputed terrain sitting 9 cm below the path ribbon (GROUND = -0.2, path = -0.13, terrain = -0.22).
    const groundAt = () => -0.22
    const steps = stationSteps('r2-lansdowne', plan, rows, first, 0, undefined, groundAt)
    let station: ReturnType<typeof steps.next>['value']
    for (;;) {
      const next = steps.next()
      if (next.done) { station = next.value; break }
    }

    let paintMesh: Mesh | undefined
    for (const child of station.children) {
      if ((child as Mesh).name.includes('paint')) { paintMesh = child as Mesh; break }
    }
    expect(paintMesh).toBeDefined()
    const pos = paintMesh!.geometry.getAttribute('position')

    // 1. Check vertical posts exist for high-platform outer double rails (spanning deck top ~0.96 up to ~2.035).
    let postVertsTop = 0
    // 2. Check path edge skirt extends below the recomputed terrain (-0.22) down to ~-0.37.
    let pathSkirtVertsBelowGround = 0
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      if (y > 2.02 && y < 2.05) postVertsTop++
      if (y < -0.35 && y > -0.4) pathSkirtVertsBelowGround++
    }
    expect(postVertsTop).toBeGreaterThan(0)
    expect(pathSkirtVertsBelowGround).toBeGreaterThan(0)

    for (const child of station.children as Mesh[]) child.geometry.dispose()
  })
})
