import sharp from 'sharp'
import { afterAll, expect, vi } from 'vitest'
import { Mesh, MeshStandardMaterial, type Object3D } from 'three/webgpu'

// GLTFLoader expects browser blob URLs. Decode the actual embedded bytes in Node.
vi.stubGlobal('self', globalThis)
vi.stubGlobal('createImageBitmap', async (blob: Blob) => {
  const { data, info } = await sharp(await blob.arrayBuffer()).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height }
})
afterAll(() => vi.unstubAllGlobals())

export function expectEmbeddedFinish(root: Object3D, part: string) {
  const mapped: MeshStandardMaterial[] = []
  root.getObjectByName(part)!.traverse(obj => {
    if (!(obj instanceof Mesh) || !obj.material.map) return
    expect(obj.geometry.getAttribute('uv').count).toBe(obj.geometry.getAttribute('position').count)
    mapped.push(obj.material)
  })
  expect(mapped.length, part).toBeGreaterThan(0)
  for (const mat of mapped) {
    for (const map of [mat.map, mat.normalMap, mat.roughnessMap]) {
      expect(map?.image, mat.name).toMatchObject({ width: expect.any(Number), height: expect.any(Number) })
    }
  }
}
