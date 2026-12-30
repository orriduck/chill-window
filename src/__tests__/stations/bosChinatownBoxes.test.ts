import { readFileSync } from 'node:fs'
import { MeshoptDecoder } from 'meshoptimizer'
import { describe, expect, it } from 'vitest'

async function decodeBostonRoadsNear() {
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
  return {
    pos: readAccessor(prim.attributes.POSITION).out,
    nrm: readAccessor(prim.attributes.NORMAL).out,
    span: readAccessor(prim.attributes._SPAN).out,
    idx: readAccessor(prim.indices).out,
    t: (node.translation || [0, 0, 0]) as number[],
    s: (node.scale || [1, 1, 1]) as number[]
  }
}

describe('Boston Chinatown Round 7 red-box fixes', () => {
  it('clears road#340 coplanar overlap with road#134 and flattens portal mouth[10] apron mound', async () => {
    const { pos, nrm, span, idx, t, s } = await decodeBostonRoadsNear()
    const roadTris: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; x2: number; y2: number; z2: number; minX: number; maxX: number; minZ: number; maxZ: number }[] = []
    let maxPortalLand = -Infinity

    for (let i = 0; i < idx.length; i += 3) {
      const i0 = idx[i], i1 = idx[i + 1], i2 = idx[i + 2]
      const x0 = pos[i0 * 3] * s[0] + t[0], y0 = pos[i0 * 3 + 1] * s[1] + t[1], z0 = pos[i0 * 3 + 2] * s[2] + t[2]
      const x1 = pos[i1 * 3] * s[0] + t[0], y1 = pos[i1 * 3 + 1] * s[1] + t[1], z1 = pos[i1 * 3 + 2] * s[2] + t[2]
      const x2 = pos[i2 * 3] * s[0] + t[0], y2 = pos[i2 * 3 + 1] * s[1] + t[1], z2 = pos[i2 * 3 + 2] * s[2] + t[2]
      const ny = (nrm[i0 * 3 + 1] + nrm[i1 * 3 + 1] + nrm[i2 * 3 + 1]) / 3
      if (ny < 0.5) continue
      const isRoad = Math.abs(span[i0 * 2]) + Math.abs(span[i0 * 2 + 1]) > 1e-4

      if (!isRoad && ny > 0.7) {
        const cx = (x0 + x1 + x2) / 3
        const cy = (y0 + y1 + y2) / 3
        const cz = (z0 + z1 + z2) / 3
        if (cx >= 67 && cx <= 74 && cz >= -248 && cz <= -223 && cy < -2) {
          if (cy > maxPortalLand) maxPortalLand = cy
        }
      } else if (isRoad) {
        const minX = Math.min(x0, x1, x2), maxX = Math.max(x0, x1, x2)
        const minZ = Math.min(z0, z1, z2), maxZ = Math.max(z0, z1, z2)
        if (maxX >= 55 && minX <= 85 && maxZ >= -380 && minZ <= -330) {
          roadTris.push({ x0, y0, z0, x1, y1, z1, x2, y2, z2, minX, maxX, minZ, maxZ })
        }
      }
    }

    // Box #2: gravel/slope mound beside tunnel portal mouth[10] stays flattened below -6.5 m.
    expect(maxPortalLand).toBeLessThanOrEqual(-6.5)

    // Box #4: zero coplanar road-vs-road overlaps along the foreground road#134 / dropped #340 bend.
    let overlaps = 0
    for (let x = 58; x <= 82; x += 2) {
      for (let z = -375; z <= -335; z += 2) {
        const ys: number[] = []
        for (const tr of roadTris) {
          if (x < tr.minX || x > tr.maxX || z < tr.minZ || z > tr.maxZ) continue
          const det = (tr.z1 - tr.z2) * (tr.x0 - tr.x2) + (tr.x2 - tr.x1) * (tr.z0 - tr.z2)
          if (Math.abs(det) < 1e-8) continue
          const u = ((tr.z1 - tr.z2) * (x - tr.x2) + (tr.x2 - tr.x1) * (z - tr.z2)) / det
          const v = ((tr.z2 - tr.z0) * (x - tr.x2) + (tr.x0 - tr.x2) * (z - tr.z2)) / det
          const w = 1 - u - v
          if (u >= -1e-6 && v >= -1e-6 && w >= -1e-6) ys.push(u * tr.y0 + v * tr.y1 + w * tr.y2)
        }
        ys.sort((a, b) => b - a)
        for (let i = 0; i < ys.length - 1; i++) {
          if (ys[i] - ys[i + 1] > 0.0001 && ys[i] - ys[i + 1] < 0.25) overlaps++
        }
      }
    }
    expect(overlaps).toBe(0)
  })
})
