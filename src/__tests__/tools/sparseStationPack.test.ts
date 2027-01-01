import { expect, it } from 'vitest'
// @ts-expect-error Node build tool
import { inspectPackGlb } from '../../../scripts/ci/check-packs.mjs'

it('accepts an empty mapped near ring with a separate hero while still requiring compressed ground geometry', () => {
  const glb = (compressed: boolean) => {
    const json = Buffer.from(JSON.stringify({
      extensionsUsed: compressed ? ['EXT_meshopt_compression'] : [],
      extensionsRequired: compressed ? ['EXT_meshopt_compression'] : [],
      nodes: [{ mesh: 0, extras: { ring: 'roads' } }, { mesh: 1, extras: { ring: 'C' } }]
    }))
    const out = Buffer.alloc(20 + json.length)
    out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8)
    out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20)
    return out
  }
  expect(inspectPackGlb(glb(true), { nearRingEmpty: true }).ok).toBe(true)
  expect(inspectPackGlb(glb(true)).ok).toBe(false)
  expect(inspectPackGlb(glb(false), { nearRingEmpty: true }).ok).toBe(false)
})
