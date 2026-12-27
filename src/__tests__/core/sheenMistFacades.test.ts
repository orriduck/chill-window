import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  VALLEY_MIST_STATION_FACTOR_CUTOFF,
  ValleyMistSystem,
  valleyMistTargetOpacity
} from '../../atmosphere/ValleyMist'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { WorldSpline } from '../../world/WorldSpline'
import {
  FACADE_WALL_MIN_H_M,
  GARDEN_COVER_MAX,
  GARDEN_COVER_MAX_NA,
  SURF_PLAIN,
  SURF_WALL,
  buildRingA,
  buildRingB,
  defaultGardenCoverForKit,
  groundClasses,
  isGraySkewedPalette,
  newAcc,
  type KitExclusion,
  type KitPlacement,
  type KitPlacer,
  type StationKitData
} from '../../world/stations/StationKitGeometry'
import {
  KIT_ONE_STOREY_MAX_WALL_M,
  KIT_ONE_STOREY_MIN_WALL_M,
  KIT_PAVING_DRY_ROUGH_MIN,
  KIT_PUDDLE_ROUGHNESS_FLOOR,
  KIT_PUDDLE_WETNESS_FULL,
  KIT_PUDDLE_WETNESS_ONSET,
  createStationKitMaterials
} from '../../world/stations/StationKitMaterials'

function drain(g: Generator<void, void, void>): void {
  while (!g.next().done) {
    // run to completion
  }
}

const flatPlacer: KitPlacer = {
  fx: 0,
  fz: 1,
  lx: 1,
  lz: 0,
  track: (x, z) => [z, x],
  ground: () => ({ low: 0, mid: 0, high: 0 }),
  line: (a) => ({ x: 0, z: a, lx: 1, lz: 0, y: 0 })
}

const emptyEx: KitExclusion = {
  trackMinLeft: -8,
  trackMaxLeft: 8,
  trackEndAlong: Infinity,
  boxes: [],
  rails: [],
  ballast: []
}

function makeAtmo() {
  return {
    sunDir: new THREE.Vector3(0.4, 0.7, 0.5).normalize(),
    sunColor: new THREE.Color('#fff2d6'),
    skyHorizon: new THREE.Color('#c8dff2'),
    skyZenith: new THREE.Color('#275ea8'),
    daylightFactor: 1
  }
}

function makeRectKit(id: string, pal: number[] | undefined, aRows: number[][], bRows: number[][]): StationKitData {
  return {
    v: 1,
    id,
    name: id,
    attribution: 'test',
    license: 'ODbL 1.0',
    travelBearingDeg: 90,
    platformSideInGame: 'right',
    tileM: 250,
    station: null,
    pal,
    canopies: [],
    a: aRows,
    b: bRows,
    c: [],
    d: [],
    roads: [],
    skyline: { far: [], outer: [], terrain: [] }
  }
}

describe('ValleyMist clear-weather & station gating', () => {
  it('sets target opacity strictly to 0 in clear weather even over marshes/river forests', () => {
    expect(valleyMistTargetOpacity('clear', 0, 0)).toBe(0)
    expect(valleyMistTargetOpacity('clear', 1, 1)).toBe(0)
    expect(valleyMistTargetOpacity('mist', 0, 0)).toBeGreaterThan(0.35)
    expect(valleyMistTargetOpacity('rain', 0, 0)).toBeGreaterThan(0.2)
    expect(valleyMistTargetOpacity('snow', 0, 0)).toBeGreaterThan(0.2)
    expect(VALLEY_MIST_STATION_FACTOR_CUTOFF).toBeLessThanOrEqual(0.05)
  })

  it('skips mist ribbons inside station zones (mccook & hastings-ne) and hides mesh in clear weather', () => {
    const spline = new WorldSpline(0)
    const mist = new ValleyMistSystem(spline)
    try {
      for (const stationId of ['mccook', 'hastings-ne']) {
        const stopS = getStationStopS(getStationIndexById(stationId))
        spline.rebaseToS(stopS)
        mist.rebuildAround(stopS)
        // Even in mist weather, no ribbon may spawn inside the station kit city / stationFactor > 0.05 zone.
        mist.update(stopS, 10, 'mist', makeAtmo())
        expect(mist.getDiagnostics().ribbonCount, `${stationId} station mist ribbons`).toBe(0)
        expect(mist.getDiagnostics().visible, `${stationId} station mist visible`).toBe(false)

        // In clear weather, opacity is strictly 0.
        mist.update(stopS, 11, 'clear', makeAtmo())
        expect(mist.getDiagnostics().opacity).toBe(0)
        expect(mist.getDiagnostics().visible).toBe(false)
      }

      // Open countryside well away from any station still spawns mist in mist weather, and hides in clear weather.
      const mcCookS = getStationStopS(getStationIndexById('mccook'))
      const openS = mcCookS + 15_000
      spline.rebaseToS(openS)
      mist.rebuildAround(openS)
      mist.update(openS, 12, 'mist', makeAtmo())
      expect(mist.getDiagnostics().ribbonCount).toBeGreaterThan(0)
      expect(mist.getDiagnostics().opacity).toBeGreaterThan(0.3)
      expect(mist.getDiagnostics().visible).toBe(true)

      mist.update(openS, 13, 'clear', makeAtmo())
      expect(mist.getDiagnostics().opacity).toBe(0)
      expect(mist.getDiagnostics().visible).toBe(false)
    } finally {
      mist.dispose()
    }
  })
})

describe('StationKitMaterials paving/puddle roughness floor & 1-storey facade parameters', () => {
  it('enforces dry paving roughness >= 0.84 and rain puddle onset 0.35..0.80 with >= 0.08 floor', () => {
    expect(KIT_PAVING_DRY_ROUGH_MIN).toBeGreaterThanOrEqual(0.84)
    expect(KIT_PUDDLE_WETNESS_ONSET).toBeGreaterThanOrEqual(0.35)
    expect(KIT_PUDDLE_WETNESS_FULL).toBeGreaterThanOrEqual(0.80)
    expect(KIT_PUDDLE_ROUGHNESS_FLOOR).toBeGreaterThanOrEqual(0.08)
    expect(KIT_ONE_STOREY_MIN_WALL_M).toBeLessThanOrEqual(2.0)
    expect(KIT_ONE_STOREY_MAX_WALL_M).toBeGreaterThanOrEqual(4.5)

    // Guard against regressions in the material source itself (dry pavingStain subtraction & grass surfaceMask).
    const src = readFileSync('src/world/stations/StationKitMaterials.ts', 'utf8')
    expect(src).not.toContain('pavingStain.mul(0.35)')
    expect(src).toContain('surfaceMask: float(1).sub(isGrassPad)')
    expect(src).toContain('smoothstep(float(KIT_PUDDLE_WETNESS_ONSET), float(KIT_PUDDLE_WETNESS_FULL), groundRainWet)')
    expect(src).toContain('mix(out, float(KIT_PUDDLE_ROUGHNESS_FLOOR), kitPuddleMask)')

    // Sanity-construct materials to ensure valid TSL graph construction.
    const prevDoc = (globalThis as Record<string, unknown>).document
    ;(globalThis as Record<string, unknown>).document = {
      createElement: () => ({
        width: 64,
        height: 64,
        getContext: () => new Proxy({}, { get: () => () => {} })
      })
    }
    try {
      const mats = createStationKitMaterials(uniform(1), uniform(0.1), uniform(0))
      expect(mats.road.roughnessNode).toBeTruthy()
      expect(mats.facade.colorNode).toBeTruthy()
      mats.dispose()
    } finally {
      if (prevDoc === undefined) delete (globalThis as Record<string, unknown>).document
      else (globalThis as Record<string, unknown>).document = prevDoc
    }
  })
})

describe('Residential gardenCover default & 1-storey Overture facade upgrades', () => {
  it('uses 0.24 default gardenCover for North American kits while preserving EU default (0.10) and explicit overrides', () => {
    expect(GARDEN_COVER_MAX).toBe(0.1)
    expect(GARDEN_COVER_MAX_NA).toBe(0.24)
    expect(defaultGardenCoverForKit({ id: 'mccook' })).toBe(0.24)
    expect(defaultGardenCoverForKit({ id: 'hastings-ne' })).toBe(0.24)
    expect(defaultGardenCoverForKit({ id: 'boston-south' })).toBe(0.1)
    expect(defaultGardenCoverForKit({ id: 'zurich-hb' })).toBe(0.1)
    expect(defaultGardenCoverForKit({ id: 'sargans', gardenCover: 0.3 })).toBe(0.3)
    expect(defaultGardenCoverForKit({ id: 'custom-us' }, 'USA')).toBe(0.24)
    expect(defaultGardenCoverForKit({ id: 'custom-eu' }, 'Austria')).toBe(0.1)

    // 16% 3x3 cell footprint coverage (typical post-Overture US residential block):
    // 16% of 9 * 40 * 40 = 2,304 m^2 -> e.g. one 48m x 48m footprint equivalent inside cell (2, 2).
    const resBlockRow = [37, 0, -1, 0, 0, 800, 800, 1280, 800, 1280, 1280, 800, 1280]
    const usKit = { id: 'mccook', green: [], a: [resBlockRow] }
    const euKit = { id: 'zurich-hb', green: [], a: [resBlockRow] }
    const usClass = groundClasses(usKit)
    const euClass = groundClasses(euKit)
    // Cell (2, 2) at a=100m, l=100m has 16% 3x3 cover: lawn (null) in US, paved in EU.
    expect(usClass(100, 100, 2, 2)).toBeNull()
    expect(euClass(100, 100, 2, 2)).not.toBeNull()

    // Dense downtown core (~31% 3x3 cover: 4,500 m^2) still receives PAVING / LOT_ASPHALT in US kits.
    const denseRow = [120, 0, -1, 0, 0, 800, 800, 1470, 800, 1470, 1470, 800, 1470]
    const usDense = groundClasses({ id: 'mccook', green: [], a: [denseRow] })
    expect(usDense(100, 100, 2, 2)).not.toBeNull()
  })

  it('assigns windowed facade surfaces (not SURF_PLAIN) to 1-storey >= 2.6 m buildings in Ring A & Ring B', () => {
    expect(FACADE_WALL_MIN_H_M).toBe(2.6)

    // Gray-skewed US palette (like hastings-ne)
    const grayPal = [0xd8d5d5, 200, 0xa6a6a2, 200, 0xbdbebd, 200, 0x787f7f, 200]
    expect(isGraySkewedPalette(grayPal)).toBe(true)
    const warmPal = [0xb4817e, 200, 0xd2b6af, 200, 0xc8928e, 200]
    expect(isGraySkewedPalette(warmPal)).toBe(false)

    // Build 20 untagged 1-storey (3.4 m) houses + 1 tiny shed (2.5 m) in Ring A & Ring B.
    const aRows: number[][] = []
    const bRows: number[][] = []
    // Index 0: 2.5 m shed (< 2.6 m -> must remain SURF_PLAIN)
    aRows.push([25, 0, -1, 0, 0, 300, 300, 380, 300, 380, 380, 300, 380])
    bRows.push([25, 30, 30, 38, 30, 38, 38, 30, 38])
    for (let k = 1; k <= 20; k++) {
      const a0 = 60 + k * 25
      const l0 = 60
      aRows.push([34, 0, -1, 0, 0, a0 * 10, l0 * 10, (a0 + 12) * 10, l0 * 10, (a0 + 12) * 10, (l0 + 9) * 10, a0 * 10, (l0 + 9) * 10])
      bRows.push([37, a0, l0 + 120, a0 + 12, l0 + 120, a0 + 12, l0 + 129, a0, l0 + 129])
    }

    const kit = makeRectKit('hastings-ne', grayPal, aRows, bRows)
    const accA = newAcc()
    const outA: KitPlacement[] = []
    drain(buildRingA(kit, flatPlacer, emptyEx, accA, outA, { stationBuilding: false, country: 'USA' }))

    let wallVertsA = 0
    let plainLowWallVertsA = 0
    let warmBrickTintVertsA = 0
    let minOneStoreyWallSpanA = Infinity
    for (let i = 0; i < accA.pos.length / 3; i++) {
      const ny = accA.nrm[i * 3 + 1]
      if (Math.abs(ny) > 0.1) continue
      const code = Math.round(accA.tint[i * 4 + 3] * 255)
      const surf = code & 3
      const spanH = accA.span[i * 2 + 1] - accA.span[i * 2]
      if (surf === SURF_WALL) {
        wallVertsA++
        if (spanH < minOneStoreyWallSpanA) minOneStoreyWallSpanA = spanH
        const r = accA.tint[i * 4], b = accA.tint[i * 4 + 2]
        if (r - b >= 0.06) warmBrickTintVertsA++
      } else if (surf === SURF_PLAIN) {
        plainLowWallVertsA++
      }
    }
    expect(wallVertsA).toBeGreaterThan(20 * 12)
    expect(plainLowWallVertsA).toBeGreaterThan(0) // the 2.5 m shed stays SURF_PLAIN
    expect(minOneStoreyWallSpanA).toBeGreaterThanOrEqual(2.19)
    expect(warmBrickTintVertsA).toBeGreaterThan(0) // gray-skewed US pal gets warm brick tint variation

    const bChunks = new Map<string, ReturnType<typeof newAcc>>()
    const outB: KitPlacement[] = []
    drain(buildRingB(kit, flatPlacer, emptyEx, 500, bChunks, outB, kit.b, 0, 'USA'))
    let wallVertsB = 0
    let warmBrickTintVertsB = 0
    let minOneStoreyWallSpanB = Infinity
    for (const acc of bChunks.values()) {
      for (let i = 0; i < acc.pos.length / 3; i++) {
        if (Math.abs(acc.nrm[i * 3 + 1]) > 0.1) continue
        const surf = Math.round(acc.tint[i * 4 + 3] * 255) & 3
        if (surf === SURF_WALL) {
          wallVertsB++
          const spanH = acc.span[i * 2 + 1] - acc.span[i * 2]
          if (spanH < minOneStoreyWallSpanB) minOneStoreyWallSpanB = spanH
          if (acc.tint[i * 4] - acc.tint[i * 4 + 2] >= 0.06) warmBrickTintVertsB++
        }
      }
    }
    expect(wallVertsB).toBeGreaterThan(20 * 12)
    expect(minOneStoreyWallSpanB).toBeGreaterThanOrEqual(2.19)
    expect(warmBrickTintVertsB).toBeGreaterThan(0)
  })
})
