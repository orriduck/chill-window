import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Box3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { LANDMARKS } from '../../generated/lines/saint-georges-qc-quebec-city/landmarks'

describe('Pont Pierre-Laporte suspension bridge landmark', () => {
  it('registers pont-pierre-laporte over parallel highway bridges 2474/2475 without touching pont-de-quebec', () => {
    const laporte = LANDMARKS.find((lm) => lm.id === 'pont-pierre-laporte')
    const quebec = LANDMARKS.find((lm) => lm.id === 'pont-de-quebec')

    expect(laporte).toBeDefined()
    expect(quebec).toBeDefined()

    // Pont Pierre-Laporte sits parallel to Pont de Québec (~192 m left of the railway) and suppresses generic piers.
    expect(laporte!.anchor).toBe('rail')
    expect(laporte!.followTrack).toBeUndefined()
    expect(laporte!.excludePiers).toBe(true)
    expect(laporte!.pastM).toBe(95021)
    expect(laporte!.lateralM).toBe(-192)
    expect(laporte!.yawDeg).toBe(0)

    // Verify exclusion box covers both parallel A-73 carriageways (2474 @ -198.5 m, 2475 @ -185.5 m, 94461..95581 m).
    const laporteAlongMin = laporte!.pastM - laporte!.excludeAlongHalfM
    const laporteAlongMax = laporte!.pastM + laporte!.excludeAlongHalfM
    const laporteSideMin = laporte!.lateralM - laporte!.excludeSideHalfM
    const laporteSideMax = laporte!.lateralM + laporte!.excludeSideHalfM

    expect(laporteAlongMin).toBeLessThanOrEqual(94461)
    expect(laporteAlongMax).toBeGreaterThanOrEqual(95581)
    expect(laporteSideMin).toBeLessThanOrEqual(-204.25)
    expect(laporteSideMax).toBeGreaterThanOrEqual(-179.75)

    // Pont de Québec (rail bridge) remains untouched and far clear of the highway exclusion zone.
    expect(quebec!.pastM).toBe(95021)
    expect(quebec!.lateralM).toBe(0)
    expect(quebec!.anchor).toBe('rail')
    expect(quebec!.followTrack).toBe(true)
    expect(quebec!.excludeAlongHalfM).toBe(495)
    expect(quebec!.excludeSideHalfM).toBe(18)
    expect(quebec!.lateralM - quebec!.excludeSideHalfM - laporteSideMax).toBeGreaterThan(150)
  })

  it('loads pont-pierre-laporte.glb with full 668 m main span, tall towers, and grounded pier bases', async () => {
    const bytes = readFileSync('src/generated/lines/saint-georges-qc-quebec-city/landmarks/pont-pierre-laporte.glb')
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
    scene.updateMatrixWorld(true)

    const bounds = new Box3().setFromObject(scene)
    // Length covers full 668 m main span + side spans & shore anchorages (~1164 m).
    expect(bounds.min.z).toBeLessThanOrEqual(-558)
    expect(bounds.max.z).toBeGreaterThanOrEqual(558)
    // Towers rise ~65 m above railhead (~116 m above river) and pier bases plunge to y = -70 m.
    expect(bounds.max.y).toBeGreaterThanOrEqual(64)
    expect(bounds.min.y).toBeLessThanOrEqual(-69.5)
    // Width frames both twin A-73 carriageways (~24.5 m deck outer width).
    expect(bounds.min.x).toBeLessThanOrEqual(-13)
    expect(bounds.max.x).toBeGreaterThanOrEqual(13)
  })
})
