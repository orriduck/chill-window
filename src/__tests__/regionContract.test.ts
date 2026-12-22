import { describe, expect, it } from 'vitest'
import { ASSET_MANIFEST } from '../core/Assets'
import { GLOBAL_LEGS, GLOBAL_LOOP_LENGTH_M, GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import {
  MIN_PALETTE_DELTA_E,
  paletteDeltaE,
  paletteDistinctnessViolations
} from '../world/regions/RegionPaletteDistance'
import { REGION_REGISTRY, REGION_SPECS } from '../world/regions/RegionRegistry'
import {
  REGION_BLEND_BAND_M,
  STATION_REGION_HOLD_M,
  createPaletteTint,
  getRegionStationRuns,
  listRegionBorders,
  pickRegion,
  regionPlacementU,
  regionWeightOf,
  sampleRegionPaletteTint,
  sampleRegionWeights,
  sampleRegionWeightsOnLeg
} from '../world/regions/RegionSampler'
import {
  BASE_GROUND_PALETTE,
  PALETTE_CHANNELS,
  REGION_IDS,
  type RegionId,
  type RegionSpec
} from '../world/regions/RegionSpec'

const TREE_SPECIES = ['nordic-spruce', 'scots-pine', 'autumn-maple', 'silver-birch', 'tundra-pine', 'riparian-willow', 'weeping-willow', 'street-linden']

const PLAN_TABLE: Record<RegionId, string> = {
  alps: '1-4, 190',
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
  maritimes: '164-172',
  'north-atlantic': '173-177',
  britain: '178-184',
  france: '185-189'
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

  it('ships art only for the Jiangnan pilot; everywhere else keeps the current look', () => {
    expect(REGION_SPECS.filter((s) => s.art).map((s) => s.id)).toEqual(['jiangnan'])
    const tint = createPaletteTint()
    for (let s = 0; s < GLOBAL_LOOP_LENGTH_M; s += 50_000) {
      const w = sampleRegionWeights(s)
      if (regionWeightOf(w, 'jiangnan') > 0) continue
      sampleRegionPaletteTint(w, tint)
      for (const c of PALETTE_CHANNELS) expect(tint[c]).toEqual([1, 1, 1])
    }
    for (const spec of REGION_SPECS.filter((s) => !s.art)) {
      expect(spec.groundPalette).toEqual(BASE_GROUND_PALETTE)
      expect(spec.landformBias).toEqual({})
      expect(spec.plainFlatten).toBe(0)
      expect(spec.treeDensityScale).toBe(1)
      expect(spec.rockDensityScale).toBe(1)
      expect(spec.treeMix).toBeNull()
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

  it('holds 100 % of the station region within the hub radius', () => {
    for (const st of GLOBAL_STATIONS) {
      for (const d of [-STATION_REGION_HOLD_M + 1, -1000, 0, 1000, STATION_REGION_HOLD_M - 1]) {
        const s = (st.stationDistanceM + d + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M
        expect(allWeights(s)[st.region], `${st.id} @ ${d}`).toBe(1)
      }
    }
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

  it('uses a gradual band of at most 25 km, centred between stations', () => {
    const soft = listRegionBorders().filter((b) => !b.hard)
    expect(soft.length).toBeGreaterThan(10)
    for (const b of soft) {
      const leg = GLOBAL_LEGS[b.legIndex]
      expect(b.endS - b.startS).toBeLessThanOrEqual(REGION_BLEND_BAND_M + 1)
      expect(b.endS - b.startS).toBeGreaterThan(1000)
      expect(b.startS - leg.startS).toBeGreaterThanOrEqual(STATION_REGION_HOLD_M)
      expect(leg.endS - b.endS).toBeGreaterThanOrEqual(STATION_REGION_HOLD_M)
    }
  })

  it('switches sharply inside subsea tunnels', () => {
    const borders = listRegionBorders()
    const subseaBorders = borders.filter((b) => GLOBAL_LEGS[b.legIndex].legKind === 'subsea-tunnel')
    expect(subseaBorders.length).toBeGreaterThan(0)
    for (const b of borders) expect(b.hard).toBe(GLOBAL_LEGS[b.legIndex].legKind === 'subsea-tunnel')
    for (const b of subseaBorders) {
      const leg = GLOBAL_LEGS[b.legIndex]
      const [t0, t1] = leg.tunnelRangeInLeg!
      expect(b.startS - leg.startS).toBeGreaterThan(t0)
      expect(b.startS - leg.startS).toBeLessThan(t1)
      expect(sampleRegionWeightsOnLeg(leg, b.startS - leg.startS - 0.5).weightB).toBe(0)
      expect(sampleRegionWeightsOnLeg(leg, b.startS - leg.startS + 0.5).weightB).toBe(1)
    }
    const soya = borders.find((b) => b.from === 'russian-far-east' && b.to === 'hokkaido')
    expect(soya?.hard).toBe(true)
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

  it('splits placements in proportion to the weights', () => {
    const w = { a: 'central-china' as RegionId, b: 'jiangnan' as RegionId, weightB: 0.3, hard: false }
    let picksB = 0
    const n = 20_000
    for (let i = 0; i < n; i++) {
      const u = regionPlacementU(7, (i % 211) * 3.1, Math.floor(i / 211) * 2.7)
      expect(u).toBeGreaterThanOrEqual(0)
      expect(u).toBeLessThan(1)
      if (pickRegion(w, u) === 'jiangnan') picksB++
    }
    expect(picksB / n).toBeGreaterThan(0.28)
    expect(picksB / n).toBeLessThan(0.32)
  })
})

describe('region contract: palette distinctness (ΔE76)', () => {
  it('passes for the registry: art regions differ from neighbours and from alps', () => {
    expect(paletteDistinctnessViolations(REGION_SPECS, listRegionBorders())).toEqual([])
  })

  it('flags an art region that is too close to alps or a neighbour', () => {
    const near = { ...BASE_GROUND_PALETTE, grass: '#3d5432' }
    expect(paletteDeltaE(BASE_GROUND_PALETTE, near)).toBeLessThan(MIN_PALETTE_DELTA_E)
    const specs = REGION_SPECS.map((s) => (s.id === 'jiangnan' ? { ...s, art: true, groundPalette: near } : s))
    const violations = paletteDistinctnessViolations(specs, listRegionBorders())
    expect(violations.map((v) => `${v.region}~${v.other}`)).toEqual(['jiangnan~alps'])

    const twin = REGION_SPECS.map((s) =>
      s.id === 'jiangnan' || s.id === 'north-china-plain' ? { ...s, art: true, groundPalette: { ...BASE_GROUND_PALETTE, grass: '#7a9a3c' } } : s
    )
    expect(paletteDistinctnessViolations(twin, listRegionBorders()).map((v) => `${v.region}~${v.other}`)).toEqual([
      'jiangnan~north-china-plain'
    ])

    const far = { ...BASE_GROUND_PALETTE, grass: '#7a9a3c', soil: '#5a4a32' }
    expect(paletteDeltaE(BASE_GROUND_PALETTE, far)).toBeGreaterThan(MIN_PALETTE_DELTA_E)
    const ok = REGION_SPECS.map((s) => (s.id === 'jiangnan' ? { ...s, art: true, groundPalette: far } : s))
    expect(paletteDistinctnessViolations(ok, listRegionBorders())).toEqual([])
  })
})
