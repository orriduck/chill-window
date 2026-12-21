import { expect, it } from 'vitest'
import { shiftLateral, type KitTrackPlacer } from '../world/stations/kitTrackGraph'

it.each([0, Math.PI / 3, -Math.PI / 2])('projects onto the local branch normal at angle %f without sliding along it', (angle) => {
  const nx = Math.cos(angle), nz = Math.sin(angle)
  // On a reversing departure, the first coordinate can still be the station-axis
  // projection even though the lateral coordinate follows the curved branch.
  const placer: KitTrackPlacer = {
    fx: 0, fz: 1, lx: 1, lz: 0,
    track: (x, z) => [z, nx * x + nz * z],
    ground: () => ({ low: 0, mid: 0, high: 0 }),
    line: (along) => ({ x: 0, z: along, lx: 1, lz: 0 })
  }
  const x = 8 * nx - 20 * nz, z = 8 * nz + 20 * nx
  const [a, b] = shiftLateral(placer, x, z, z, 0)
  expect(placer.track(a, b)[1]).toBeCloseTo(0, 8)
  expect(b * nx - a * nz).toBeCloseTo(20, 8)
})
