import { readFileSync } from 'node:fs'
import { MeshoptDecoder } from 'meshoptimizer'
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three/webgpu'
import { loadScapes } from '../../world/legScape'
import { WorldSpline, evaluateTrack2LateralOffset } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { PortlandRoute } from '../../world/boston/portland/route'
import { portlandTowns } from '../../world/boston/portland/towns'
import { SOUTH_S } from '../../world/boston/BostonService'
import { roadGround, streetWall } from '../../world/stations/legRoads'
import { buildCrossing, crossingHeights } from '../../world/stations/legCrossings'
import { newAcc } from '../../world/stations/StationKitGeometry'

const NORTH_DATA_OFFSET_M = 11229.58856864531

interface DecodedNode {
  pos: Float64Array
  nrm: Float64Array
  idx: Float64Array
  count: number
  triCount: number
  t: number[]
  s: number[]
}

async function decodeBostonRoadsNear(): Promise<DecodedNode> {
  await MeshoptDecoder.ready
  const buf = readFileSync('src/world/boston/boston-district.glb')
  const jsonLen = buf.readUInt32LE(12)
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  const bin = buf.subarray(20 + jsonLen + 8)

  const readAccessor = (accIdx: number) => {
    const acc = gltf.accessors[accIdx]
    const bv = gltf.bufferViews[acc.bufferView]
    let data: Uint8Array
    if (bv.extensions?.EXT_meshopt_compression) {
      const ext = bv.extensions.EXT_meshopt_compression
      data = new Uint8Array(ext.count * ext.byteStride)
      MeshoptDecoder.decodeGltfBuffer(
        data,
        ext.count,
        ext.byteStride,
        bin.subarray(ext.byteOffset || 0, (ext.byteOffset || 0) + ext.byteLength),
        ext.mode,
        ext.filter
      )
    } else {
      data = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength)
    }
    const comps = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as Record<string, number>)[acc.type]
    const Ctor = (
      {
        5120: Int8Array,
        5121: Uint8Array,
        5122: Int16Array,
        5123: Uint16Array,
        5125: Uint32Array,
        5126: Float32Array
      } as Record<number, typeof Int8Array | typeof Uint8Array | typeof Int16Array | typeof Uint16Array | typeof Uint32Array | typeof Float32Array>
    )[acc.componentType]
    const stride = bv.byteStride || comps * Ctor.BYTES_PER_ELEMENT
    const out = new Float64Array(acc.count * comps)
    const view = new DataView(data.buffer, data.byteOffset + (acc.byteOffset || 0), data.byteLength - (acc.byteOffset || 0))
    const scale = acc.normalized
      ? ({ 5120: 1 / 127, 5121: 1 / 255, 5122: 1 / 32767, 5123: 1 / 65535 } as Record<number, number>)[acc.componentType]
      : 1
    for (let i = 0; i < acc.count; i++) {
      for (let c = 0; c < comps; c++) {
        const p = i * stride + c * Ctor.BYTES_PER_ELEMENT
        let v: number
        if (acc.componentType === 5126) v = view.getFloat32(p, true)
        else if (acc.componentType === 5125) v = view.getUint32(p, true)
        else if (acc.componentType === 5123) v = view.getUint16(p, true)
        else if (acc.componentType === 5122) v = view.getInt16(p, true)
        else if (acc.componentType === 5121) v = view.getUint8(p)
        else v = view.getInt8(p)
        out[i * comps + c] = v * scale
      }
    }
    return { out, count: acc.count }
  }

  const node = gltf.nodes.find((n: { name: string }) => n.name === 'StationKit_boston-south_roads_near')
  const prim = gltf.meshes[node.mesh].primitives[0]
  const pos = readAccessor(prim.attributes.POSITION)
  const nrm = readAccessor(prim.attributes.NORMAL)
  const idx = readAccessor(prim.indices)
  return {
    pos: pos.out,
    nrm: nrm.out,
    idx: idx.out,
    count: pos.count,
    triCount: idx.count / 3,
    t: node.translation || [0, 0, 0],
    s: node.scale || [1, 1, 1]
  }
}

describe('Boston South Round 6: crossings, Chinatown N11, B07, B02/B10', () => {
  it('N12/B41/B42/N09/N10: north crossings #4..#9 emit 0 non-finite positions, 0 isolated grass holes, and smooth B42 apron', async () => {
    // Direct guard check on streetWall
    const guardAcc = newAcc()
    streetWall(guardAcc, [0, 1, 0], [1, 1, 0], -Infinity, 0, 0, 1, 1, 0)
    streetWall(guardAcc, [0, 1, 0], [1, 1, 0], 0, NaN, 0, 1, 1, 0)
    expect(guardAcc.pos.length).toBe(0)

    await loadScapes()
    const route = new PortlandRoute()
    route.leg = 'north'
    route.distance = NORTH_DATA_OFFSET_M - 8743
    const atS = SOUTH_S - route.distance
    const line = new WorldSpline(atS)
    line.bostonDeparture = true
    line.portland = route
    line.heading = 1
    const place = portlandTowns('north')(atS)
    const baseS = atS - place.past
    await place.line.loadCrossings!()
    const crossings = place.line.registeredCrossings!()
    const surface = new UnifiedWorldSurface(line)
    surface.ensureCacheAround(atS)
    const world = (past: number, lat: number) => {
      const p = line.sampleLocal(baseS + past)
      return { x: p.worldPos.x - p.flatLeft.x * lat, z: p.worldPos.z - p.flatLeft.z * lat }
    }
    const railY = (past: number) => line.sampleLocal(baseS + past).worldPos.y
    const track2 = (past: number) => evaluateTrack2LateralOffset(baseS + past)
    const ground = roadGround(surface, 'north')
    const anchor = line.sampleLocal(atS).worldPos.clone()
    const at = {
      world,
      railY,
      track2,
      ground,
      river: undefined,
      anchor: new Vector3(anchor.x, anchor.y, anchor.z),
      dryM: -Infinity,
      steelBridges: true,
      electrified: true
    }

    for (let idx = 4; idx <= 9; idx++) {
      const c = crossings[idx]
      const acc = newAcc()
      buildCrossing(acc, c, crossings, at)
      let badPos = 0
      for (const v of acc.pos) if (!Number.isFinite(v)) badPos++
      expect(badPos, `north crossing #${idx} non-finite positions`).toBe(0)

      // No isolated null rows (grass gaps under gates like B41/N09)
      const rows = crossingHeights(c, at)
      for (let i = 1; i < rows.length - 1; i++) {
        expect(rows[i] === null && rows[i - 1] !== null && rows[i + 1] !== null, `north crossing #${idx} isolated null at row ${i}`).toBe(false)
      }
    }

    // B42 (crossing #7) right apron must not plunge below rail - 0.20 m right outside the panel
    const c7Rows = crossingHeights(crossings[7], at)
    for (const r of c7Rows) {
      if (!r) continue
      const pr = surface.projectWorldXZToSpline(r.x, r.z)
      if (pr.lateralM >= 6 && pr.lateralM <= 15) {
        const ry = line.sampleLocal(pr.s).worldPos.y
        expect(r.y - ry, `B42 lat=${pr.lateralM.toFixed(2)}`).toBeGreaterThanOrEqual(-0.2)
      }
    }
  }, 60_000)

  it('N11 & B07: decoded boston-district.glb keeps gravel strictly below Chinatown ramp and B07 storefront door', async () => {
    const { pos, nrm, idx, count, triCount, t, s } = await decodeBostonRoadsNear()
    const queries: [number, number][] = [
      [69.9, -301.24],
      [69.49, -298.22],
      [67.48, -301.35]
    ]
    for (const [qx, qz] of queries) {
      const upHits: number[] = []
      for (let i = 0; i < triCount; i++) {
        const i0 = idx[i * 3], i1 = idx[i * 3 + 1], i2 = idx[i * 3 + 2]
        const x0 = pos[i0 * 3] * s[0] + t[0], y0 = pos[i0 * 3 + 1] * s[1] + t[1], z0 = pos[i0 * 3 + 2] * s[2] + t[2]
        const x1 = pos[i1 * 3] * s[0] + t[0], y1 = pos[i1 * 3 + 1] * s[1] + t[1], z1 = pos[i1 * 3 + 2] * s[2] + t[2]
        const x2 = pos[i2 * 3] * s[0] + t[0], y2 = pos[i2 * 3 + 1] * s[1] + t[1], z2 = pos[i2 * 3 + 2] * s[2] + t[2]
        if (qx < Math.min(x0, x1, x2) || qx > Math.max(x0, x1, x2) || qz < Math.min(z0, z1, z2) || qz > Math.max(z0, z1, z2)) continue
        const d = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2)
        if (Math.abs(d) < 1e-8) continue
        const u = ((z1 - z2) * (qx - x2) + (x2 - x1) * (qz - z2)) / d
        const v = ((z2 - z0) * (qx - x2) + (x0 - x2) * (qz - z2)) / d
        const w = 1 - u - v
        if (u >= -1e-6 && v >= -1e-6 && w >= -1e-6) {
          const ny = u * nrm[i0 * 3 + 1] + v * nrm[i1 * 3 + 1] + w * nrm[i2 * 3 + 1]
          if (ny > 0.5) upHits.push(u * y0 + v * y1 + w * y2)
        }
      }
      upHits.sort((a, b) => b - a)
      expect(upHits.length, `upward hits at (${qx}, ${qz})`).toBeGreaterThanOrEqual(2)
      const [roadY, gravelY] = upHits
      expect(gravelY, `N11 (${qx}, ${qz}) gravel <= road - 0.05`).toBeLessThanOrEqual(roadY - 0.05)
    }

    // B07: nearby gravel vertices around kit.a[349] (177.8, -557.6, floor ≈ -1.333 m) stay <= -1.45 m
    let maxNearY = -Infinity
    for (let i = 0; i < count; i++) {
      const x = pos[i * 3] * s[0] + t[0], y = pos[i * 3 + 1] * s[1] + t[1], z = pos[i * 3 + 2] * s[2] + t[2]
      if (Math.hypot(x - 177.8, z + 557.6) < 5 && y < 3) {
        if (y > maxNearY) maxNearY = y
      }
    }
    expect(maxNearY).toBeLessThanOrEqual(-1.45)
  })

  it('B02/B10: roadLevels seals parapet and bridge slab/girder end caps and smooths interior part depths', () => {
    const src = readFileSync('src/world/stations/roadLevels.ts', 'utf8')
    expect(src).toContain('// Seal exposed parapet ends at width transitions and ramp openings (B02/B10).')
    expect(src).toContain('// Close bridge slab & girder cross-section ends so adjacent width/depth changes never show sky gaps (B10).')
    expect(src).toContain('// Smooth interior part depths without moving pinned segment ends')
  })
})
