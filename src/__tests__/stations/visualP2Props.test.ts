import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import {
  SURF_PLAIN,
  SURF_ROOF,
  accToGeometry,
  extractBakedFlatRoofProps,
  extractParkingLotCars,
  newAcc,
  newRooftopProps,
  pushVert,
  rgb,
  upTri,
  type KitExclusion,
  type KitPlacer
} from '../../world/stations/StationKitGeometry'
import { createRooftopPropGeometries, createStreetPropGeometries } from '../../world/stations/streetPropGeometry'

const flatPlacer: KitPlacer = {
  fx: 1,
  fz: 0,
  lx: 0,
  lz: 1,
  track: (x, z) => [x, z],
  ground: () => ({ low: 0, mid: 0, high: 0 }),
  line: (a) => ({ x: a, z: 0, lx: 0, lz: 1, y: 0 })
}

const emptyEx: KitExclusion = {
  trackMinLeft: -8,
  trackMaxLeft: 8,
  trackEndAlong: 1000,
  boxes: [],
  rails: [],
  ballast: []
}

describe('Visual P2 upgraded vehicles, rooftop mechanicals, and commuter lot cars', () => {
  it('builds low-poly grounded sedan, SUV, and box-truck silhouettes with dusk taillight markers', () => {
    const geos = createStreetPropGeometries()
    try {
      for (const [name, g, minLen, maxTris] of [
        ['car', geos.car, 4.2, 650],
        ['suv', geos.suv, 4.4, 700],
        ['truck', geos.truck, 5.8, 700]
      ] as const) {
        g.computeBoundingBox()
        const bb = g.boundingBox!
        expect(bb.min.y, `${name} grounded`).toBeGreaterThanOrEqual(-0.02)
        expect(bb.min.y, `${name} touches kerb`).toBeLessThanOrEqual(0.05)
        expect(bb.max.z - bb.min.z, `${name} length`).toBeGreaterThan(minLen)
        const tris = (g.index ? g.index.count : g.getAttribute('position').count) / 3
        expect(tris, `${name} low-poly budget`).toBeLessThan(maxTris)

        const col = g.getAttribute('color')
        expect(col, `${name} vertex colors`).toBeTruthy()
        let tailVerts = 0
        let headVerts = 0
        for (let i = 0; i < col.count; i++) {
          const r = col.getX(i), gr = col.getY(i), b = col.getZ(i)
          if (r > 0.85 && gr < 0.22 && b < 0.22) tailVerts++
          if (r > 0.90 && gr > 0.84 && b < 0.78) headVerts++
        }
        expect(tailVerts, `${name} taillights`).toBeGreaterThan(0)
        expect(headVerts, `${name} headlights`).toBeGreaterThan(0)
      }
    } finally {
      for (const g of Object.values(geos)) g.dispose()
    }
  })

  it('builds grounded low-poly rooftop HVAC, penthouse, and water-tower geometries', () => {
    const geos = createRooftopPropGeometries()
    try {
      for (const [name, g, minH, maxTris] of [
        ['hvac', geos.hvac, 1.1, 200],
        ['penthouse', geos.penthouse, 3.0, 200],
        ['waterTower', geos.waterTower, 7.0, 450]
      ] as const) {
        g.computeBoundingBox()
        const bb = g.boundingBox!
        expect(bb.min.y, `${name} roof tuck`).toBeLessThanOrEqual(0.0)
        expect(bb.min.y, `${name} not sunk too deep`).toBeGreaterThan(-0.35)
        expect(bb.max.y, `${name} height`).toBeGreaterThan(minH)
        const tris = (g.index ? g.index.count : g.getAttribute('position').count) / 3
        expect(tris, `${name} low-poly`).toBeLessThan(maxTris)
      }
    } finally {
      for (const g of Object.values(geos)) g.dispose()
    }
  })

  it('extracts grounded rooftop mechanicals strictly inside baked flat roofs (and US water towers only in North America)', () => {
    const acc = newAcc()
    const roofC = rgb(0x888682)
    // Create 20 flat 30m x 20m warehouse/mid-rise roofs at y = 18m
    for (let k = 0; k < 20; k++) {
      const x0 = 50 + (k % 5) * 45
      const z0 = 50 + Math.floor(k / 5) * 35
      const base = acc.pos.length / 3
      pushVert(acc, x0, 18, z0, 0, 1, 0, roofC, SURF_ROOF)
      pushVert(acc, x0 + 30, 18, z0, 0, 1, 0, roofC, SURF_ROOF)
      pushVert(acc, x0 + 30, 18, z0 + 20, 0, 1, 0, roofC, SURF_ROOF)
      pushVert(acc, x0, 18, z0 + 20, 0, 1, 0, roofC, SURF_ROOF)
      upTri(acc, base, base + 1, base + 2)
      upTri(acc, base, base + 2, base + 3)
    }
    const geom = accToGeometry(acc)
    const mesh = new THREE.Mesh(geom)
    const usOut = newRooftopProps()
    const euOut = newRooftopProps()
    extractBakedFlatRoofProps(mesh, new THREE.Matrix4(), flatPlacer, 'USA', usOut)
    extractBakedFlatRoofProps(mesh, new THREE.Matrix4(), flatPlacer, 'Switzerland', euOut)
    geom.dispose()

    expect(usOut.hvac.length / 7).toBeGreaterThan(15)
    expect(usOut.penthouses.length / 7).toBeGreaterThan(5)
    expect(usOut.waterTowers.length / 7).toBeGreaterThan(0)
    expect(euOut.waterTowers.length).toBe(0)
    // Every prop sits exactly at y = 18 m
    for (let i = 0; i < usOut.hvac.length; i += 7) expect(usOut.hvac[i + 1]).toBeCloseTo(18, 2)
    for (let i = 0; i < usOut.penthouses.length; i += 7) expect(usOut.penthouses[i + 1]).toBeCloseTo(18, 2)
    for (let i = 0; i < usOut.waterTowers.length; i += 7) expect(usOut.waterTowers[i + 1]).toBeCloseTo(18, 2)
  })

  it('places commuter parked cars inside LOT_ASPHALT bays while staying strictly clear of roads, buildings, tracks, and water', () => {
    const roadAcc = newAcc()
    const lotC = rgb(0x4c4d4f)
    // 100 m x 80 m commuter lot at x in [30, 130], z in [30, 110], y = 0.05
    const b0 = roadAcc.pos.length / 3
    pushVert(roadAcc, 30, 0.05, 30, 0, 1, 0, lotC, SURF_PLAIN)
    pushVert(roadAcc, 130, 0.05, 30, 0, 1, 0, lotC, SURF_PLAIN)
    pushVert(roadAcc, 130, 0.05, 110, 0, 1, 0, lotC, SURF_PLAIN)
    pushVert(roadAcc, 30, 0.05, 110, 0, 1, 0, lotC, SURF_PLAIN)
    upTri(roadAcc, b0, b0 + 1, b0 + 2)
    upTri(roadAcc, b0, b0 + 2, b0 + 3)

    // Cut a service road ribbon right down the middle: x in [76, 84], z in [30, 110] with roadCode = 13
    const stC = rgb(0x222222)
    const b1 = roadAcc.pos.length / 3
    pushVert(roadAcc, 76, 0.08, 30, 0, 1, 0, stC, 13)
    pushVert(roadAcc, 84, 0.08, 30, 0, 1, 0, stC, 13)
    pushVert(roadAcc, 84, 0.08, 110, 0, 1, 0, stC, 13)
    pushVert(roadAcc, 76, 0.08, 110, 0, 1, 0, stC, 13)
    upTri(roadAcc, b1, b1 + 1, b1 + 2)
    upTri(roadAcc, b1, b1 + 2, b1 + 3)

    const roadGeom = accToGeometry(roadAcc)
    const roadMesh = new THREE.Mesh(roadGeom)

    // Place a building footprint inside [40, 56] x [50, 70]
    const bldAcc = newAcc()
    const bb = bldAcc.pos.length / 3
    pushVert(bldAcc, 40, 10, 50, 0, 1, 0, rgb(0x888888), SURF_ROOF)
    pushVert(bldAcc, 56, 10, 50, 0, 1, 0, rgb(0x888888), SURF_ROOF)
    pushVert(bldAcc, 56, 10, 70, 0, 1, 0, rgb(0x888888), SURF_ROOF)
    pushVert(bldAcc, 40, 10, 70, 0, 1, 0, rgb(0x888888), SURF_ROOF)
    upTri(bldAcc, bb, bb + 1, bb + 2)
    upTri(bldAcc, bb, bb + 2, bb + 3)
    const bldGeom = accToGeometry(bldAcc)
    const bldMesh = new THREE.Mesh(bldGeom)

    // Water pond in x in [105, 130], z in [80, 110]
    const inWater = (x: number, z: number) => x >= 105 && x <= 130 && z >= 80 && z <= 110
    // OSM rail siding running along z = 42 from x = 30..130
    const railPolylines = [[[30, 42], [130, 42]] as [number, number][]]

    const res = extractParkingLotCars({
      roadMeshes: [{ mesh: roadMesh, matrix: new THREE.Matrix4() }],
      buildingMeshes: [{ mesh: bldMesh, matrix: new THREE.Matrix4() }],
      ringBPlacements: [],
      waters: [inWater],
      existingPropPositions: [],
      railPolylines,
      placer: flatPlacer,
      ex: emptyEx,
      worldAnchorBaseX: 0,
      worldAnchorBaseZ: 0
    })
    roadGeom.dispose()
    bldGeom.dispose()

    const all = [...res.cars, ...res.suvs, ...res.trucks]
    expect(all.length / 4).toBeGreaterThan(15)
    for (let i = 0; i < all.length; i += 4) {
      const x = all[i], y = all[i + 1], z = all[i + 2]
      expect(y).toBeCloseTo(0.065, 2)
      // Strictly inside lot bounds
      expect(x).toBeGreaterThan(30.5)
      expect(x).toBeLessThan(129.5)
      expect(z).toBeGreaterThan(30.5)
      expect(z).toBeLessThan(109.5)
      // Strictly clear of service road [76..84]
      expect(x > 74.5 && x < 85.5).toBe(false)
      // Strictly clear of building [40..56] x [50..70]
      expect(x > 38.5 && x < 57.5 && z > 48.5 && z < 71.5).toBe(false)
      // Strictly clear of water pond
      expect(inWater(x, z)).toBe(false)
      // Strictly clear of OSM rail siding at z = 42 (>= 6.5 m)
      expect(Math.abs(z - 42)).toBeGreaterThan(6.5)
    }
  })
})
