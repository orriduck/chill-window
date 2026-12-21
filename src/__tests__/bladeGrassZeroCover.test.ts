import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three/webgpu'
import {
  BladeGrassField,
  countVisibleGrassInstances,
  hasBladeGrassCover,
  syncBladeGrassBuffersVisibility
} from '../world/BladeGrassField'

interface MockGrass {
  enabled: boolean
  updateCalls: number
  setEnabled: ReturnType<typeof vi.fn>
  update: ReturnType<typeof vi.fn>
  setGrassParams: ReturnType<typeof vi.fn>
  getStats: ReturnType<typeof vi.fn>
  dispose: ReturnType<typeof vi.fn>
}

function makeMockBuffer(name: string, coverShare: number) {
  const group = new THREE.Scene()
  group.name = name
  const tileGeom = new THREE.PlaneGeometry(1, 1)
  const tileMat = new THREE.MeshBasicNodeMaterial()
  const tile = new THREE.InstancedMesh(tileGeom, tileMat, 512)
  tile.count = 512
  group.add(tile)
  group.visible = true

  const grass: MockGrass = {
    enabled: true,
    updateCalls: 0,
    setEnabled: vi.fn((enabled: boolean) => {
      grass.enabled = enabled
    }),
    update: vi.fn(() => {
      grass.updateCalls++
    }),
    setGrassParams: vi.fn(),
    getStats: vi.fn(() => ({ visibleTiles: grass.enabled ? 93 : 0, blades: 456770 })),
    dispose: vi.fn()
  }

  return {
    grass,
    group,
    proxy: new THREE.Mesh(),
    canvas: null,
    ctx: null,
    mask: null,
    heightTexture: null,
    chain: Promise.resolve(),
    centerX: 0,
    centerZ: 0,
    coverShare
  }
}

function makeFieldHarness(cover0: number, cover1: number) {
  const camera = new THREE.PerspectiveCamera()
  camera.position.set(0, 2, 0)
  const ctx = {
    camera,
    spline: { originOffset: new THREE.Vector3(0, 0, 0) },
    surface: {}
  }
  const raw = Object.create(BladeGrassField.prototype) as Record<string, any>
  const b0 = makeMockBuffer('BladeGrassBuffer0', cover0)
  const b1 = makeMockBuffer('BladeGrassBuffer1', cover1)
  raw.root = new THREE.Group()
  raw.root.add(b0.group, b1.group)
  raw.ctx = ctx
  raw.buffers = [b0, b1]
  raw.active = 0
  raw.job = null
  raw.lost = false
  raw.clock = { elapsed: 0, delta: 0, getElapsed: () => 0, getDelta: () => 0 }
  raw.palette = { base: new THREE.Color(), tip: new THREE.Color(), variation: new THREE.Color(), heightScale: 1 }
  raw.lastPalette = { base: '', tip: '', variation: '', heightScale: -1 }
  raw.forward = new THREE.Vector3(0, 0, -1)
  raw.snowCover = 0
  raw.bakedSnow = 0
  raw.recenters = 0
  raw.timing = { rowMs: 0, rows: 0, maskMs: 0, refreshMs: 0 }
  raw.lastBake = { coverShare: cover0, minY: 0, maxY: 0, refY: 0, centerX: 0, centerZ: 0 }
  raw.setWorldOffset = vi.fn()
  raw.syncBufferVisibility()

  const season = { snowCover: 0, autumn: 0, steppe: 0, marsh: 0, season: null }
  return { field: raw as BladeGrassField, raw, b0, b1, season }
}

describe('BladeGrassField zero-cover visibility & buffer handoff', () => {
  it('treats only strictly positive finite coverShare as active', () => {
    expect(hasBladeGrassCover(0)).toBe(false)
    expect(hasBladeGrassCover(-0.1)).toBe(false)
    expect(hasBladeGrassCover(Number.NaN)).toBe(false)
    expect(hasBladeGrassCover(Number.POSITIVE_INFINITY)).toBe(false)
    expect(hasBladeGrassCover(0.0001)).toBe(true)
    expect(hasBladeGrassCover(0.75)).toBe(true)
  })

  it('hides and disables all buffers at coverShare === 0 even across repeated setViewVisible(true) calls', () => {
    const { field, b0, b1, season } = makeFieldHarness(0, 0)

    expect(b0.group.visible).toBe(false)
    expect(b0.grass.enabled).toBe(false)
    expect(b1.group.visible).toBe(false)
    expect(b1.grass.enabled).toBe(false)
    expect(field.getActiveInstanceCount()).toBe(0)
    expect(countVisibleGrassInstances(field.root, 0)).toBe(0)

    // Simulate Engine.syncNearGroundVisibility() calling setViewVisible(true) every frame
    for (let i = 0; i < 5; i++) {
      field.setViewVisible(true)
      field.update(i * 0.016, 0.016, new THREE.Vector3(0, 0, -1), season)
    }

    // root stays true so update() keeps rebaking as the train leaves the station,
    // while both child scene buffers stay hidden and disabled (0 draw calls / 0 grass updates).
    expect(field.root.visible).toBe(true)
    expect(b0.group.visible).toBe(false)
    expect(b0.grass.enabled).toBe(false)
    expect(b1.group.visible).toBe(false)
    expect(b1.grass.enabled).toBe(false)
    expect(b0.grass.updateCalls).toBe(0)
    expect(b1.grass.updateCalls).toBe(0)
    expect(field.getActiveInstanceCount()).toBe(0)
    expect(field.getStats()).toMatchObject({
      coverActive: false,
      activeBufferVisible: false
    })
  })

  it('handles full buffer swap lifecycle: 0 -> >0 -> >0 -> 0 -> 0 without stale visible tiles', () => {
    const { field, raw, b0, b1, season } = makeFieldHarness(0, 0.42)
    expect(b0.group.visible).toBe(false)
    expect(b1.group.visible).toBe(false)

    // 1. Transition 0 -> >0 (departing paved city into meadow)
    raw.job = { target: b1, phase: 'ready', shiftDelta: null }
    field.update(0.1, 0.016, new THREE.Vector3(0, 0, -1), season)
    expect(b0.group.visible).toBe(false)
    expect(b0.grass.enabled).toBe(false)
    expect(b1.group.visible).toBe(true)
    expect(b1.grass.enabled).toBe(true)
    expect(b1.grass.updateCalls).toBe(1)
    expect(raw.setWorldOffset).toHaveBeenCalledTimes(2) // once at update() entry, once on swapTo()
    expect(field.getActiveInstanceCount()).toBe(Math.round(512 * 0.42))
    expect(field.getStats()).toMatchObject({ coverActive: true, activeBufferVisible: true })

    // 2. Transition >0 -> >0 (meadow recenter swap back to b0)
    b0.coverShare = 0.65
    raw.job = { target: b0, phase: 'ready', shiftDelta: null }
    field.update(0.2, 0.016, new THREE.Vector3(0, 0, -1), season)
    expect(b1.group.visible).toBe(false)
    expect(b1.grass.enabled).toBe(false)
    expect(b0.group.visible).toBe(true)
    expect(b0.grass.enabled).toBe(true)
    expect(b0.grass.updateCalls).toBe(1)
    expect(field.getActiveInstanceCount()).toBe(Math.round(512 * 0.65))

    // 3. Transition >0 -> 0 (entering paved station or deep snow)
    const b1UpdatesBeforeZero = b1.grass.updateCalls
    b1.coverShare = 0
    raw.job = { target: b1, phase: 'ready', shiftDelta: null }
    field.update(0.3, 0.016, new THREE.Vector3(0, 0, -1), season)
    expect(b0.group.visible).toBe(false)
    expect(b0.grass.enabled).toBe(false)
    expect(b1.group.visible).toBe(false)
    expect(b1.grass.enabled).toBe(false)
    expect(b1.grass.updateCalls).toBe(b1UpdatesBeforeZero) // no new update on zero-cover buffer
    expect(field.getActiveInstanceCount()).toBe(0)
    expect(field.getStats()).toMatchObject({ coverActive: false, activeBufferVisible: false })

    // 4. Transition 0 -> 0 (staying inside paved station)
    const b0UpdatesBeforeZero = b0.grass.updateCalls
    b0.coverShare = 0
    raw.job = { target: b0, phase: 'ready', shiftDelta: null }
    field.update(0.4, 0.016, new THREE.Vector3(0, 0, -1), season)
    expect(b0.group.visible).toBe(false)
    expect(b0.grass.enabled).toBe(false)
    expect(b1.group.visible).toBe(false)
    expect(b1.grass.enabled).toBe(false)
    expect(b0.grass.updateCalls).toBe(b0UpdatesBeforeZero)
    expect(b1.grass.updateCalls).toBe(b1UpdatesBeforeZero)
  })

  it('hides and disables all buffers while lost and restores only if coverShare > 0', () => {
    const b0 = makeMockBuffer('A', 0.5)
    const b1 = makeMockBuffer('B', 0.5)

    expect(syncBladeGrassBuffersVisibility([b0, b1], 0, false)).toBe(true)
    expect(b0.group.visible).toBe(true)
    expect(b0.grass.enabled).toBe(true)
    expect(b1.group.visible).toBe(false)
    expect(b1.grass.enabled).toBe(false)

    // Lost hides and disables both buffers
    expect(syncBladeGrassBuffersVisibility([b0, b1], 0, true)).toBe(false)
    expect(b0.group.visible).toBe(false)
    expect(b0.grass.enabled).toBe(false)
    expect(b1.group.visible).toBe(false)
    expect(b1.grass.enabled).toBe(false)

    // Restoring with zero cover keeps both hidden
    b0.coverShare = 0
    expect(syncBladeGrassBuffersVisibility([b0, b1], 0, false)).toBe(false)
    expect(b0.group.visible).toBe(false)
    expect(b0.grass.enabled).toBe(false)
  })
})
