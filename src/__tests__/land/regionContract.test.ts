import { describe, expect, it } from 'vitest'
import { ASSET_MANIFEST } from '../../core/Assets'
import { GLOBAL_LOOP_LENGTH_M, GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'
import { paletteDistinctnessViolations } from '../../world/regions/RegionPaletteDistance'
import { REGION_REGISTRY, REGION_SPECS } from '../../world/regions/RegionRegistry'
import {
  getRegionStationRuns,
  listRegionBorders,
  pickRegion,
  regionPlacementU,
  regionWeightOf,
  sampleRegionWeights
} from '../../world/regions/RegionSampler'
import {
  PALETTE_CHANNELS,
  REGION_IDS,
  type RegionId,
  type RegionSpec
} from '../../world/regions/RegionSpec'

const TREE_SPECIES = ['nordic-spruce', 'scots-pine', 'autumn-maple', 'silver-birch', 'tundra-pine', 'riparian-willow', 'weeping-willow', 'street-linden']

const PLAN_TABLE: Record<RegionId, string> = {
  alps: '1-4, 191',
  danube: '5-8',
  balkans: '9-15',
  anatolia: '16-22',
  caucasus: '23-28',
  'kazakh-steppe': '29-40',
  'hexi-desert': '41-51',
  'central-china': '52-60',
  jiangnan: '61-66',
  'north-china-plain': '67-75',
  manchuria: '76-84',
  'russian-far-east': '85-89',
  hokkaido: '90-93',
  'subarctic-wild': '94-116',
  'canadian-rockies': '117-119',
  'pacific-northwest': '120-125',
  'california-sierra': '126-134',
  'great-basin-rockies': '135-142',
  'great-plains': '143-149',
  'great-lakes': '150-158',
  'us-northeast': '159-163',
  maritimes: '164-173',
  'north-atlantic': '174-178',
  britain: '179-185',
  france: '186-190'
}

const SPEC_KEYS: (keyof RegionSpec)[] = [
  'id',
  'name',
  'wave',
  'art',
  'landformBias',
  'groundPalette',
  'fieldPattern',
  'treeMix',
  'buildingKit',
  'bridgeKit',
  'catenaryStyle',
  'crossingKit',
  'skylineCards',
  'weatherBias'
]

function allWeights(s: number, lateral = 0): Record<RegionId, number> {
  const w = sampleRegionWeights(s, lateral)
  return Object.fromEntries(REGION_IDS.map((id) => [id, regionWeightOf(w, id)])) as Record<RegionId, number>
}

describe('region contract: data', () => {
  it('maps every station to a known region, and every region to stations', () => {
    for (const st of GLOBAL_STATIONS) expect(REGION_IDS).toContain(st.region)
    const used = new Set(GLOBAL_STATIONS.map((s) => s.region))
    expect([...used].sort()).toEqual([...REGION_IDS].sort())
  })

  it('matches the station table in docs/LANDSCAPE_PLAN.md section 2.4', () => {
    const runs = getRegionStationRuns()
    for (const id of REGION_IDS) {
      expect(runs[id].map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(', '), id).toBe(PLAN_TABLE[id])
    }
  })

  it('gives every region a complete, valid spec', () => {
    expect(REGION_SPECS.map((s) => s.id)).toEqual([...REGION_IDS])
    const modelKeys = new Set(Object.keys(ASSET_MANIFEST))
    for (const spec of REGION_SPECS) {
      for (const key of SPEC_KEYS) expect(spec, `${spec.id}.${key}`).toHaveProperty(key)
      expect(REGION_REGISTRY[spec.id]).toBe(spec)
      for (const c of PALETTE_CHANNELS) expect(spec.groundPalette[c]).toMatch(/^#[0-9a-f]{6}$/i)
      for (const v of Object.values(spec.landformBias)) expect(Number.isFinite(v)).toBe(true)
      if (spec.treeMix) {
        const total = spec.treeMix.reduce((a, [, w]) => a + w, 0)
        expect(total).toBeCloseTo(1, 3)
        expect(spec.treeMix.length).toBeLessThanOrEqual(3)
        for (const [sp] of spec.treeMix) expect(TREE_SPECIES).toContain(sp)
      }
      if (spec.buildingKit) {
        for (const keys of Object.values(spec.buildingKit)) for (const k of keys) expect(modelKeys.has(k), `${spec.id}: ${k}`).toBe(true)
      }
      for (const card of spec.skylineCards) expect(GLOBAL_STATIONS.some((s) => s.id === card.stationId)).toBe(true)
    }
  })
})

describe('region contract: blending', () => {
  it('weights stay in [0, 1] and sum to 1', () => {
    let minWeight = Infinity
    let maxWeight = -Infinity
    let maxSumError = 0
    for (let s = 0; s < GLOBAL_LOOP_LENGTH_M; s += 7_919) {
      const w = allWeights(s, (s % 900) - 450)
      const vals = Object.values(w)
      for (const v of vals) {
        minWeight = Math.min(minWeight, v)
        maxWeight = Math.max(maxWeight, v)
      }
      maxSumError = Math.max(maxSumError, Math.abs(vals.reduce((a, b) => a + b, 0) - 1))
    }
    expect(minWeight).toBeGreaterThanOrEqual(0)
    expect(maxWeight).toBeLessThanOrEqual(1)
    expect(maxSumError).toBeLessThan(0.5e-9)
  })

  it('is continuous on soft borders and across stations', () => {
    const step = 25
    const maxJumpPerStep = 0.01
    for (const border of listRegionBorders().filter((b) => !b.hard)) {
      for (let s = border.startS - 500; s <= border.endS + 500; s += step) {
        const a = allWeights(s)
        const b = allWeights(s + step)
        for (const id of [border.from, border.to]) expect(Math.abs(a[id] - b[id])).toBeLessThan(maxJumpPerStep)
      }
    }
    for (const st of GLOBAL_STATIONS) {
      const a = allWeights(st.stationDistanceM - 0.5)
      const b = allWeights(st.stationDistanceM + 0.5)
      expect(a).toEqual(b)
    }
  })
})

describe('region contract: seeded discrete pick', () => {
  it('gives the same pick for the same seed and position', () => {
    const w = { a: 'central-china' as RegionId, b: 'jiangnan' as RegionId, weightB: 0.37, hard: false }
    for (let i = 0; i < 200; i++) {
      const x = i * 13.7 - 900
      const z = i * -7.3 + 41
      const u1 = regionPlacementU(20261213, x, z, 3)
      const u2 = regionPlacementU(20261213, x, z, 3)
      expect(u1).toBe(u2)
      expect(pickRegion(w, u1)).toBe(pickRegion(w, u2))
    }
  })
})

describe('region contract: palettes', () => {
  it('keeps the ground of an art region apart from its neighbours and from the Alps', () => {
    expect(paletteDistinctnessViolations(REGION_SPECS, listRegionBorders())).toEqual([])
  })
})
