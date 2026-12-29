import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import { BRIDGES as SYR_ALB_BRIDGES } from '../../generated/lines/syracuse-albany/profile'
import { LANDMARKS as SYR_ALB_LANDMARKS } from '../../generated/lines/syracuse-albany/landmarks'
import { subtractBridgeIntervals } from '../../world/stations/legCrossings'
import { measuredLineWaterKind } from '../../world/water/waterMaterial'

async function loadGlb(path: string): Promise<THREE.Group> {
  const buf = readFileSync(path)
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.parseAsync(ab, '')
  gltf.scene.updateMatrixWorld(true)
  return gltf.scene
}

describe('Hudson River / Albany-Rensselaer void & bridge regressions', () => {
  it('resolves syracuse-albany as a river corridor in measuredLineWaterKind', () => {
    expect(measuredLineWaterKind({ id: 'syracuse-albany' })).toBe('river')
    expect(measuredLineWaterKind({ id: 'albany-poughkeepsie' })).toBe('river')
    expect(measuredLineWaterKind({ id: 'poughkeepsie-penn' })).toBe('river')
  })

  it('livingston-avenue-bridge.glb has no wide protruding cross-block fender pier and plunges to -22 m', async () => {
    const scene = await loadGlb('src/generated/lines/syracuse-albany/landmarks/livingston-avenue-bridge.glb')
    const box = new THREE.Box3().setFromObject(scene)
    const widthX = box.max.x - box.min.x
    // Previously the timber fender pier stuck +-34 m sideways (68 m wide!).
    // Grounded pivot collar keeps total bridge width under 22 m.
    expect(widthX).toBeLessThan(22)
    expect(box.min.y).toBeLessThanOrEqual(-20)
    // Deck spans ~280 m (z in [-140, +140]).
    expect(box.max.z - box.min.z).toBeGreaterThanOrEqual(278)
  })

  it('no bridge landmark Blender script across the network defines a protruding +-20m+ X-axis fender slab', () => {
    const dir = 'tools/asset-studio/blender/landmarks'
    const files = readdirSync(dir).filter((f) => f.endsWith('.py')).sort()
    expect(files.length).toBeGreaterThan(0)
    const offending: string[] = []
    for (const f of files) {
      const text = readFileSync(join(dir, f), 'utf8')
      for (const [i, line] of text.split('\n').entries()) {
        if (/box\(bm_deck,\s*xm\s*-\s*[2-9]\d/.test(line)) {
          offending.push(`${f}:${i + 1}: ${line.trim()}`)
        }
      }
    }
    expect(offending).toEqual([])
  })

  it('preserves the uncovered Albany-side bridge approach outside livingston-avenue-bridge', () => {
    const lm = SYR_ALB_LANDMARKS.find((l) => l.id === 'livingston-avenue-bridge')!
    expect(lm).toBeDefined()
    const hudsonSpan = SYR_ALB_BRIDGES[SYR_ALB_BRIDGES.length - 1]
    expect(hudsonSpan).toEqual([238434, 238829])
    const segs = subtractBridgeIntervals(hudsonSpan[0], hudsonSpan[1], [
      [lm.pastM - lm.excludeAlongHalfM, lm.pastM + lm.excludeAlongHalfM]
    ])
    expect(segs).toHaveLength(1)
    expect(segs[0].a).toBe(238717)
    expect(segs[0].b).toBe(238829)
    expect(segs[0].padA).toBe(0)
  })
})
