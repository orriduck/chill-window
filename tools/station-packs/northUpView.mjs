import { makeFrame } from '../station-refs/lib/geo.mjs'

/**
 * Match a square satellite tile to a square debug-camera viewport.
 * Use the frame in docs/landscape/stations/osm/<id>.json. Network station
 * coordinates can be over a kilometre from the kit's surveyed origin.
 * Supply the world positions at the stop and 1 km to its track left, sampled
 * in the same world frame. Width is measured on the chosen ground plane.
 */
export function northUpView(frame, { centerLat, centerLon, widthM }, stop, leftKm, groundY, fov = 65) {
  const geo = makeFrame(...frame.origin, frame.travelBearingDeg)
  const [east, north] = geo.toEN(centerLat, centerLon)
  const dx = leftKm[0] - stop[0], dz = leftKm[2] - stop[2]
  const distance = Math.hypot(dx, dz)
  if (![east, north, widthM, distance, groundY, fov].every(Number.isFinite) ||
      distance <= 0 || widthM <= 0 || fov <= 0 || fov >= 180) throw new Error('Invalid satellite view')
  const lx = dx / distance, lz = dz / distance
  function world(n, y) {
    const [along, left] = geo.enToTrack(east, n)
    return [stop[0] + left * lx - along * lz, y, stop[2] + left * lz + along * lx]
  }
  // A tiny northerly tilt keeps the camera's up axis defined at the pole.
  return {
    position: world(north, groundY + widthM / (2 * Math.tan(fov * Math.PI / 360))),
    lookAt: world(north + 0.01, groundY),
    fov,
    follow: false
  }
}
