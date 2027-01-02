import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { WorldSpline } from '../../world/WorldSpline'
import { WorldStreamer } from '../../world/WorldStreamer'
import { northAtlanticBiomeWeights, ukScottishMoorlandWeight } from '../../world/northAtlanticTerrainShading'
import { TUNNELS as REYKJAVIK_HOFN_TUNNELS } from '../../generated/lines/reykjavik-hofn/profile'

describe('North Atlantic & UK first-landing polish invariants', () => {
  it('assigns Iceland volcanic and Faroe/Shetland moorland weights without touching Greenland, Davis, Hudson, or non-Arctic routes', () => {
    expect(northAtlanticBiomeWeights('reykjavik', 'reykjavik', 0)).toEqual({ iceland: 1, moorland: 0 })
    expect(northAtlanticBiomeWeights('hofn', 'hofn', 0)).toEqual({ iceland: 1, moorland: 0 })
    expect(northAtlanticBiomeWeights('torshavn', 'torshavn', 0)).toEqual({ iceland: 0, moorland: 1 })
    expect(northAtlanticBiomeWeights('lerwick', 'lerwick', 0)).toEqual({ iceland: 0, moorland: 1 })

    // Smooth cross-leg blend between Iceland and Faroes
    expect(northAtlanticBiomeWeights('hofn', 'torshavn', 0.5)).toEqual({ iceland: 0.5, moorland: 0.5 })
    expect(northAtlanticBiomeWeights('tasiilaq', 'reykjavik', 0)).toEqual({ iceland: 0, moorland: 0 })
    expect(northAtlanticBiomeWeights('tasiilaq', 'reykjavik', 1)).toEqual({ iceland: 1, moorland: 0 })
    expect(northAtlanticBiomeWeights('lerwick', 'thurso', 0.5)).toEqual({ iceland: 0, moorland: 0.5 })
    expect(northAtlanticBiomeWeights('lerwick', 'thurso', 1)).toEqual({ iceland: 0, moorland: 0 })

    // Greenland, Davis Strait, Hudson Strait, and non-Arctic routes remain strictly 0
    for (const id of [
      'sisimiut',
      'kangerlussuaq',
      'tasiilaq',
      'qikiqtarjuaq',
      'iqaluit',
      'kangiqsujuaq',
      'thurso',
      'boston-south',
      'zurich-hb'
    ]) {
      expect(northAtlanticBiomeWeights(id, id, 0)).toEqual({ iceland: 0, moorland: 0 })
    }

    // UK Scottish moorland branch applies strictly to Lerwick & Thurso without touching Iceland or Faroe
    expect(ukScottishMoorlandWeight('lerwick', 'lerwick', 0)).toBe(1)
    expect(ukScottishMoorlandWeight('thurso', 'thurso', 0)).toBe(1)
    expect(ukScottishMoorlandWeight('lerwick', 'thurso', 0.5)).toBe(1)
    expect(ukScottishMoorlandWeight('torshavn', 'lerwick', 0)).toBe(0)
    expect(ukScottishMoorlandWeight('torshavn', 'lerwick', 0.5)).toBe(0.5)
    for (const id of ['reykjavik', 'hofn', 'torshavn', 'tasiilaq', 'boston-south', 'zurich-hb']) {
      expect(ukScottishMoorlandWeight(id, id, 0)).toBe(0)
    }
  })

  it('builds shared WebGPU terrain material cleanly with North Atlantic shading wired in', () => {
    const spline = new WorldSpline(0)
    const ws = new WorldStreamer(spline, null)
    try {
      const diag = ws.getTerrainMaterialDiagnostics()
      expect(diag.terrainMat).toBeInstanceOf(THREE.MeshStandardNodeMaterial)
      expect(diag.terrainMat.colorNode).toBeTruthy()
      expect(diag.terrainMat.normalNode).toBeTruthy()
      expect(diag.terrainMat.roughnessNode).toBeTruthy()
    } finally {
      ws.dispose()
    }
  })

  it('keeps Reykjavik town corridor free of stale tunnel ridges and conical skyline spikes', () => {
    const overlapsTown = REYKJAVIK_HOFN_TUNNELS.some(([a, b]) => a < 2000 && b > 0)
    expect(overlapsTown).toBe(false)

    const reykjavikJson = JSON.parse(
      readFileSync(resolve(process.cwd(), 'public/stations/reykjavik.json'), 'utf8')
    )
    const skyline: number[] = reykjavikJson.skyline?.terrain ?? []
    expect(skyline.length).toBeGreaterThanOrEqual(72)
    const maxDeg = Math.max(...skyline)
    expect(maxDeg).toBeLessThanOrEqual(4.5)
    let maxStep = 0
    for (let i = 0; i < skyline.length; i++) {
      const next = skyline[(i + 1) % skyline.length]
      maxStep = Math.max(maxStep, Math.abs(next - skyline[i]))
    }
    expect(maxStep).toBeLessThanOrEqual(0.8)
  })

  it('removes the stray tilted concrete annex slab stub from Thurso kit roads', () => {
    const thursoJson = JSON.parse(
      readFileSync(resolve(process.cwd(), 'public/stations/thurso.json'), 'utf8')
    )
    const roads: Array<{ pts: number[] }> = thursoJson.roads ?? []
    const hasAnnexSlabStub = roads.some(
      (r) =>
        Array.isArray(r.pts) &&
        r.pts.length === 4 &&
        Math.abs(r.pts[0] - -33) <= 5 &&
        Math.abs(r.pts[1] - 180) <= 5 &&
        Math.abs(r.pts[2] - -289) <= 5 &&
        Math.abs(r.pts[3] - 88) <= 5
    )
    expect(hasAnnexSlabStub).toBe(false)
  })
})
