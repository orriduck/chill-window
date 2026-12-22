import { readFileSync } from 'node:fs'
import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { WorldSpline } from '../world/WorldSpline'
import { WorldStreamer } from '../world/WorldStreamer'
import { decodeStationKitTerrain, setStationKitTerrain, stationKitTerrain } from '../world/stations/stationKits'

const paris = 'paris-gare-de-lyon'
const zurich = 'zurich-hb'
const grid = (id: string) => decodeStationKitTerrain(JSON.parse(readFileSync(`public/stations/${id}.terrain.json`, 'utf8')))

it.each([
  { offset: 19_000, rebuilds: 1 }, // The folded departure still runs through the disk.
  { offset: -36_000, rebuilds: 0 } // Inside the projection search, outside the active square.
])('handles late Paris terrain after a jump or background resume at offset $offset', ({ offset, rebuilds }) => {
  const previous = stationKitTerrain(paris)
  const remote = stationKitTerrain(zurich)
  const stop = getStationStopS(getStationIndexById(paris))
  const s = stop + offset
  const spline = new WorldSpline()
  const world = new WorldStreamer(spline, null)
  try {
    setStationKitTerrain(paris, null)
    spline.rebaseToS(s)
    spline.recenterOriginImmediate(s)
    const focusPos = spline.sampleLocal(s).pos
    const sky = {
      sunDir: new THREE.Vector3(0, 1, 0), skyHorizon: new THREE.Color(),
      skyZenith: new THREE.Color(), sunColor: new THREE.Color(), daylightFactor: 1, focusPos
    }
    world.rebuildAround(s)
    const rings = world.concentricTerrain.getStats()
    const initial = rings.ring2Rebuilds
    const p = spline.sampleWorldPosition(stop)
    const distance = Math.hypot(p.x - rings.ring2CenterWX, p.z - rings.ring2CenterWZ)
    if (rebuilds) expect(distance).toBeLessThan(10_000)
    else expect(distance).toBeGreaterThan(11_500 + Math.SQRT2 * rings.ring2CoverageRadiusM)
    setStationKitTerrain(zurich, grid(zurich))
    world.update(s, 1, sky)
    expect(world.concentricTerrain.getStats().ring2Rebuilds).toBe(initial)

    setStationKitTerrain(paris, grid(paris))
    // A second completion in the same frame must not hide Paris.
    setStationKitTerrain(zurich, null)
    world.update(s, 2, sky)
    const audit = world.auditGroundContact()
    expect(audit.checkedTrees).toBeGreaterThan(0)
    expect(audit.floatingTreeCount).toBe(0)
    expect(audit.outOfTerrainBoundsTrees).toBe(0)
    expect(world.concentricTerrain.getStats().ring2Rebuilds).toBe(initial + rebuilds)
    world.update(s, 3, sky)
    expect(world.concentricTerrain.getStats().ring2Rebuilds).toBe(initial + rebuilds)
  } finally {
    world.dispose()
    setStationKitTerrain(paris, previous)
    setStationKitTerrain(zurich, remote)
  }
}, 20_000)
