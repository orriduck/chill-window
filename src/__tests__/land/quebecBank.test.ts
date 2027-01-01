import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'
import { ConcentricTerrainSystem } from '../../world/ConcentricTerrainSystem'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { setStationKitTerrain, setStationKitTerrainSourceWater } from '../../world/stations/stationKits'

it('keeps the river bank at Québec while the train rides on, and does not build all of it again', () => {
  const stop = getStationStopS(getStationIndexById('quebec-city')), from = stop - 1_600
  const spline = new WorldSpline(from)
  spline.recenterOriginImmediate(from)
  const surface = new UnifiedWorldSurface(spline), rings = new ConcentricTerrainSystem(spline, surface, new THREE.MeshStandardMaterial())
  setStationKitTerrain('quebec-city', { cellM: 400, n: 15, h: new Int16Array(225) })
  setStationKitTerrainSourceWater('quebec-city', [[[-6000, -6000, 6000, -6000, 6000, 6000, -6000, 6000]]], 1_200)
  try {
    const ride = (s: number, move: () => void) => {
      const evaluate = surface.evaluateWorldSurface.bind(surface)
      let heights = 0
      surface.evaluateWorldSurface = ((x: number, z: number) => { heights++; return evaluate(x, z) }) as typeof surface.evaluateWorldSurface
      move()
      surface.evaluateWorldSurface = evaluate
      return { heights, centre: surface.getCacheBounds()!.centerS, s }
    }
    const at = (s: number) => spline.sampleLocal(s).worldPos
    const all = ride(from, () => rings.rebuildAround(from, at(from), from - 720, from + 1_200))
    const steps = Array.from({ length: 30 }, (_, i) => from + (i + 1) * 32).map((s) => ride(s, () => rings.update(s, at(s), s - 720, s + 1_200)))
    expect(steps.some((p) => p.centre !== all.centre)).toBe(true)
    expect(Math.max(...steps.map((p) => p.heights))).toBeLessThan(all.heights / 10)
  } finally {
    setStationKitTerrain('quebec-city', null)
  }
}, 60_000)
