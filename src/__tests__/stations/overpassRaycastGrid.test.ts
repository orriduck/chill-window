import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import {
  OVERPASS_RAY_LENGTH_Y,
  OVERPASS_RAY_START_OFFSET_Y,
  OverpassSpatialGrid,
  getOverpassSpatialGrid
} from '../../world/stations/overpassGrid'

function makeMixedRoadGeometry(): THREE.BufferGeometry {
  // Include:
  // 1) CCW elevated sloped overpass quad (2 triangles)
  // 2) CW flipped-winding elevated quad (2 triangles)
  // 3) Ground-level road quad (below railY + 2.5, should miss)
  // 4) High bridge quad (above railY + 14.0, should miss)
  // 5) Degenerate vertical triangle (zero XZ area, should be skipped)
  // 6) Degenerate collinear triangle (zero area, should be skipped)
  const positions = new Float32Array([
    // 1) CCW sloped overpass: x in [10, 30], z in [-6, 6], y rises from 6 to 10 across x
    10, 6, -6,
    30, 10, -6,
    30, 10, 6,
    10, 6, -6,
    30, 10, 6,
    10, 6, 6,

    // 2) CW flipped-winding overpass: x in [-30, -10], z in [-5, 5], y = 7.5..9.5
    -30, 7.5, -5,
    -10, 9.5, 5,
    -10, 9.5, -5,
    -30, 7.5, -5,
    -30, 7.5, 5,
    -10, 9.5, 5,

    // 3) Ground road: x in [50, 70], z in [-6, 6], y = 0.2
    50, 0.2, -6,
    70, 0.2, 6,
    70, 0.2, -6,
    50, 0.2, -6,
    50, 0.2, 6,
    70, 0.2, 6,

    // 4) Too-high deck: x in [90, 110], z in [-6, 6], y = 20.0
    90, 20.0, -6,
    110, 20.0, 6,
    110, 20.0, -6,
    90, 20.0, -6,
    90, 20.0, 6,
    110, 20.0, 6,

    // 5) Vertical triangle (zero XZ area)
    0, 4, 0,
    0, 10, 0,
    0, 7, 5,

    // 6) Collinear triangle
    1, 8, 1,
    2, 8, 2,
    3, 8, 3
  ])
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  return geo
}

function makeLargeGridRoadGeometry(nx: number, nz: number, cellM: number, yBase: number): THREE.BufferGeometry {
  const positions: number[] = []
  const indices: number[] = []
  for (let iz = 0; iz <= nz; iz++) {
    for (let ix = 0; ix <= nx; ix++) {
      const x = (ix - nx * 0.5) * cellM
      const z = (iz - nz * 0.5) * cellM
      const y = yBase + Math.sin(ix * 0.1) * 1.5 + Math.cos(iz * 0.1) * 1.0
      positions.push(x, y, z)
    }
  }
  const stride = nx + 1
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * stride + ix
      const b = a + 1
      const c = a + stride
      const d = c + 1
      indices.push(a, c, b, b, c, d)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  return geo
}

describe('OverpassSpatialGrid', () => {
  it('matches THREE.Raycaster (DoubleSide) for hits, misses, both windings, edges, and interpolated Y', () => {
    const geo = makeMixedRoadGeometry()
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(geo, mat)
    // Apply a non-trivial affine transform (translation + Y rotation + slight scale)
    mesh.position.set(12.5, -1.25, 3.75)
    mesh.rotation.set(0, 0.37, 0)
    mesh.scale.set(1.1, 1.0, 0.95)
    mesh.updateMatrixWorld(true)

    const grid = new OverpassSpatialGrid(geo, mesh.matrixWorld, 16)
    expect(grid.triangleCount).toBe(8) // 2 degenerate triangles skipped

    const raycaster = new THREE.Raycaster()
    const dir = new THREE.Vector3(0, 1, 0)
    const origin = new THREE.Vector3()
    const railY = 0
    const minY = railY + OVERPASS_RAY_START_OFFSET_Y
    const maxY = minY + OVERPASS_RAY_LENGTH_Y
    raycaster.near = 0
    raycaster.far = OVERPASS_RAY_LENGTH_Y

    const localPoints: [number, number][] = [
      // Inside CCW sloped overpass
      [15, 0], [20, 0], [25, 4], [10.01, -5.99], [29.99, 5.99],
      // Inside CW flipped-winding overpass
      [-20, 0], [-15, -3], [-25, 3], [-29.99, -4.99], [-10.01, 4.99],
      // Diagonal seam edges inside both quads
      [20, 0], [-20, 0], [18, -1.2], [-22, -1],
      // Ground road (below minY -> miss)
      [60, 0], [55, 2],
      // Too-high bridge (above maxY -> miss)
      [100, 0], [105, -2],
      // Vertical triangle location & empty space -> miss
      [0, 2], [0, 0], [40, 0], [-40, 0], [20, 20], [-20, -20]
    ]

    const tmp = new THREE.Vector3()
    for (const [lx, lz] of localPoints) {
      tmp.set(lx, 0, lz).applyMatrix4(mesh.matrixWorld)
      origin.set(tmp.x, minY, tmp.z)
      raycaster.set(origin, dir)
      const rcHits = raycaster.intersectObject(mesh, false)
      const expectedHit = rcHits.length > 0
      const expectedY = expectedHit ? rcHits[0].point.y : null

      expect(grid.hitVertical(tmp.x, tmp.z, minY, maxY), `hit mismatch at local (${lx},${lz})`).toBe(expectedHit)
      const actualY = grid.intersectVertical(tmp.x, tmp.z, minY, maxY)
      if (expectedY === null) {
        expect(actualY).toBeNull()
      } else {
        expect(actualY).not.toBeNull()
        expect(actualY!).toBeCloseTo(expectedY, 4)
      }
    }

    // Reusing getOverpassSpatialGrid returns the cached instance when matrixWorld is unchanged
    const g1 = getOverpassSpatialGrid(mesh)
    const g2 = getOverpassSpatialGrid(mesh)
    expect(g2).toBe(g1)

    // Changing matrixWorld invalidates cache cleanly
    mesh.position.x += 5
    mesh.updateMatrixWorld(true)
    const g3 = getOverpassSpatialGrid(mesh)
    expect(g3).not.toBe(g1)

    geo.dispose()
    mat.dispose()
  })

  it('answers 5,000 queries over 10,000 triangles in milliseconds', () => {
    const geo = makeLargeGridRoadGeometry(100, 50, 4, 7.0) // 10,000 triangles
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.updateMatrixWorld(true)

    const tBuild0 = performance.now()
    const grid = new OverpassSpatialGrid(geo, mesh.matrixWorld, 16)
    const buildMs = performance.now() - tBuild0
    expect(grid.triangleCount).toBe(10_000)

    let hits = 0
    const tQuery0 = performance.now()
    for (let i = 0; i < 5_000; i++) {
      const px = ((i * 73) % 440) - 220
      const pz = ((i * 131) % 240) - 120
      if (grid.hitVertical(px, pz, 2.5, 14.0)) hits++
    }
    const queryMs = performance.now() - tQuery0
    expect(hits).toBeGreaterThan(2_000)
    expect(buildMs).toBeLessThan(250)
    expect(queryMs).toBeLessThan(50)

    geo.dispose()
    mat.dispose()
  })
})
