import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'
import { GLOBAL_STATIONS, getStationStopS } from '../world/GlobalRailNetwork'
import { WorldSpline, evaluateTrack2LateralOffset } from '../world/WorldSpline'
import { TracksideSignals, signalSitesInRange } from '../world/trackside/TracksideSignals'
import { LAMP_COLORS, SIGNAL_FAMILIES, signalFamilyForCountry } from '../world/trackside/signalStyles'

it.each(SIGNAL_FAMILIES)('keeps %s lenses visible on approach and hidden behind the head', (family) => {
  const station = GLOBAL_STATIONS.find(st => signalFamilyForCountry(st.country) === family && !st.reversal)!
  const stop = getStationStopS(station.stationNumber)
  const spline = new WorldSpline(stop)
  const signals = new TracksideSignals()
  const pool = new THREE.Group()
  pool.add(signals.group)
  const lamps = signals.group.getObjectByName('TracksideSignalLamps') as THREE.InstancedMesh
  const body = signals.group.getObjectByName('TracksideSignals_' + family) as THREE.InstancedMesh
  try {
    const sites = signalSitesInRange(stop - 750, stop + 750)
    expect(sites).toHaveLength(4)
    for (const { s, track, role } of sites) {
      // Isolate one head, then move the shared prop pool as WorldStreamer does on an origin shift.
      signals.rebuild(s - 1, s + 1, {
        sampleLocal: at => spline.sampleLocal(at),
        track2LateralM: evaluateTrack2LateralOffset,
        skip: () => false
      })
      pool.position.copy(spline.recenterOriginImmediate(s + 450)).negate()
      pool.updateMatrixWorld()
      const site = spline.sampleLocal(s)
      const lateral = track === 1 ? -3.1 : evaluateTrack2LateralOffset(s) + 3.1
      const pole = site.pos.clone().addScaledVector(site.flatRight, lateral)
      const dir = track === 1 ? 1 : -1
      for (const distance of [30, 6, -30]) {
        const trainS = s - dir * distance
        signals.updateLiveState({
          trainS, speedKmh: 50, phase: trainS < stop ? 'braking' : 'departing',
          nextStationDistanceM: trainS < stop ? stop - trainS : 10000, daylightFactor: 0.6
        })
        expect(body.visible && lamps.visible).toBe(true)
        expect(lamps.count).toBe(1)
        const expected = track === 2 || distance < 0 ? 'stop' : role === 'home' ? 'caution' : 'clear'
        const color = new THREE.Color()
        lamps.getColorAt(0, color)
        expect(color.getHex()).toBe(LAMP_COLORS[expected].getHex())

        const matrix = new THREE.Matrix4()
        lamps.getMatrixAt(0, matrix)
        matrix.premultiply(lamps.matrixWorld)
        const lens = new THREE.Vector3().setFromMatrixPosition(matrix)
        expect(Math.hypot(lens.x - pole.x, lens.z - pole.z)).toBeLessThan(0.4)
        const eye = spline.sampleLocal(trainS).pos
        eye.y += 2.2
        // Raycaster caches bounds across instance changes. Rendering has frustum culling disabled.
        body.computeBoundingSphere()
        lamps.computeBoundingSphere()
        // The back half of the lens must reach its socket, even after a shift and aspect change.
        const intoHead = site.tangent.clone().setY(0).normalize().multiplyScalar(dir)
        const socket = new THREE.Raycaster(lens, intoHead).intersectObject(body)[0]
        expect(socket?.distance).toBeLessThan(0.03)
        // At 30 m also check the top and bottom of the glass for masts piercing the face.
        for (const y of distance === 30 ? [-0.9, 0, 0.9] : [0]) {
          const target = new THREE.Vector3(0, y, 0).applyMatrix4(matrix)
          const ray = new THREE.Raycaster(eye, target.sub(eye).normalize())
          const hit = ray.intersectObjects([body, lamps])[0]
          const label = [family, track, role, distance, y].join(' ')
          expect.soft(hit?.object.name, label).toBe(distance > 0 ? lamps.name : body.name)
        }
      }
    }
  } finally {
    signals.dispose()
  }
})
