import { describe, expect, it } from 'vitest'
// @ts-expect-error plain .mjs module without types
import { causeClasses, classColours, classShares, judgedCauses, meanShares, rankByFrameShare, readFrameClasses } from '../../scripts/lib/frameShare.mjs'
// @ts-expect-error plain .mjs module without types
import { combineScores, DIMENSIONS } from '../../scripts/lib/landscapeScore.mjs'
import { FRAME_CLASSES, classifyMesh } from '../core/frameClasses'

const CLASSES = [
  { id: 'sky', rgb: [0, 0, 255] },
  { id: 'trees', rgb: [0, 128, 0] },
  { id: 'roads', rgb: [0, 0, 0] }
]

/** A 4 × 4 mask: top half sky, one row trees, the last row three road pixels and one edge blend. */
function mask(): { w: number; h: number; data: Uint8ClampedArray } {
  const rows = [
    ['sky', 'sky', 'sky', 'sky'],
    ['sky', 'sky', 'sky', 'sky'],
    ['trees', 'trees', 'trees', 'trees'],
    ['roads', 'roads', 'roads', 'blend']
  ]
  const data = new Uint8ClampedArray(64)
  rows.flat().forEach((id, p) => {
    const rgb = id === 'blend' ? [0, 64, 128] : CLASSES.find((c) => c.id === id)!.rgb
    data.set([...rgb, 255], p * 4)
  })
  return { w: 4, h: 4, data }
}

describe('frame share', () => {
  it('counts each class over the classified pixels and drops edge blends', () => {
    const s = classShares(mask(), CLASSES)
    expect(s).toEqual({ sky: 0.533, trees: 0.267, roads: 0.2 })
  })

  it('snaps a near colour to its class', () => {
    const m = mask()
    m.data.set([10, 120, 12, 255], 0)
    expect(classShares(m, CLASSES).trees).toBe(0.333)
  })

  it('reads the class colours from the engine source', () => {
    const read = readFrameClasses()
    expect(read.map((c: { id: string }) => c.id)).toEqual(FRAME_CLASSES.map((c) => c.id))
    expect(read.find((c: { id: string }) => c.id === 'sky').rgb).toEqual([0, 0, 255])
  })

  it('averages shots', () => {
    expect(meanShares([{ sky: 0.5, trees: 0.5 }, { sky: 0.3, trees: 0.7 }])).toEqual({ sky: 0.4, trees: 0.6 })
  })

  it('maps causes to classes', () => {
    expect(causeClasses('road widths within 500 m 25 % off', 'roads')).toEqual(['roads'])
    expect(causeClasses('p99 frame 40 ms', 'performance')).toEqual(['frame'])
    expect(causeClasses('the glass has no reflection', 'judged', 'train')).toEqual(['glass'])
    expect(causeClasses('flat-walled boxes with painted windows', 'judged', 'landscape')).toEqual(['buildings'])
    expect(causeClasses('only 4 colour bins hold ≥ 1 % of the buildings in view', 'richness')).toEqual(['buildings'])
  })

  it('ranks by share × gap, so a small gap on a big area beats a big gap on a small one', () => {
    const ranked = rankByFrameShare(
      [
        { dimension: 'roads', cause: 'signals missing', lost: 3, size: 1 },
        { dimension: 'detail', cause: 'flat tree crowns', lost: 1, size: 0.5 }
      ],
      { seat: { roads: 0.01, trees: 0.2 }, route: { roads: 0.02, trees: 0.3 } }
    )
    expect(ranked.map((c: { dimension: string }) => c.dimension)).toEqual(['detail', 'roads'])
    expect(ranked[0]).toMatchObject({ classes: ['trees'], seatShare: 0.2, routeShare: 0.3, rank: 0.3 })
    expect(ranked[1]).toMatchObject({ seatShare: 0.01, routeShare: 0.02, rank: 0.06 })
  })

  it('turns judge notes into one cause per class for judged dimensions with no measured cause', () => {
    const dims = [{ id: 'material', score: 2, judged: 2, caps: [] }]
    const notes = ['judge-1 seat-day: the glass has no reflection, the kettle looks like plastic', 'judge-2 window: glass has no tint', 'judge-1 ext-side: window glass is a milky grey smudge']
    const causes = judgedCauses(notes, dims, 3, 'train')
    const glass = causes.find((c: { classes: string[] }) => c.classes[0] === 'glass')
    expect(glass).toMatchObject({ dimension: 'material', lost: 1, size: 2 })
    expect(causes.find((c: { classes: string[] }) => c.classes[0] === 'table-props').size).toBe(1)
    expect(causes.find((c: { classes: string[] }) => c.classes[0] === 'train-exterior').size).toBe(1)
  })

  it('combineScores ranks causes when the evidence carries a frame share', () => {
    const scorers = Object.fromEntries(DIMENSIONS.map((d: { id: string }) => [d.id, () => ({ measured: 3, caps: [] })]))
    scorers.detail = () => ({ measured: 3, caps: [{ level: 1, cause: 'facades sample no texture', size: 1 }] })
    scorers.material = () => ({ measured: 3, caps: [{ level: 2, cause: 'tree crowns plastic', size: 0.2 }] })
    const ev = { frameShare: { seat: { buildings: 0.02, trees: 0.3 }, route: { buildings: 0.05, trees: 0.4 }, version: 'x' } }
    const card = combineScores(ev, DIMENSIONS, scorers)
    expect(card.topCauses[0].dimension).toBe('material')
    expect(card.topCauses[0].rank).toBe(0.4)
    expect(card.topCauses[1].rank).toBe(0.1)
    expect(combineScores({}, DIMENSIONS, scorers).topCauses[0].dimension).toBe('detail')
  })

  it('classifies meshes by root and name', () => {
    expect(classifyMesh('cabin', 'LoungeInterior/LoungeStaticFurniture/Merged_ArmchairRoot_theme_upholstery_primary')).toBe('seats')
    expect(classifyMesh('cabin', 'Car_1_PanoramaLounge/LoungeInterior/InteractiveTeaService')).toBe('table-props')
    expect(classifyMesh('cabin', 'LoungeInterior/WindowSurrounds/window_gasket')).toBe('window-frame')
    expect(classifyMesh('cabin', 'CoachRoot/wall_left/wall_left_ext_slate_dark ext_slate_dark')).toBe('cabin-shell')
    expect(classifyMesh('terrain', 'WorldStreamer/GroundCoverRing/TracksideHeatherShrubs')).toBe('trees')
    expect(classifyMesh('terrain', 'WorldStreamer/HorizonBands/HorizonBand_city-ring')).toBe('far-terrain')
    expect(classifyMesh('terrain', 'StationSurroundings/StationKit_zurich-hb/StationKit_zurich-hb_A StationKitFacade')).toBe('buildings')
    expect(classifyMesh('terrain', 'WorldStreamer/JiangnanWaterTowns/WaterTown_canals')).toBe('water')
    expect(classifyMesh('terrain', 'WorldStreamer/PooledRailRibbon/PooledBallast')).toBe('track')
    expect(classifyMesh('terrain', 'WorldStreamer/ConcentricTerrainSystem/TerrainRing1_MidField')).toBe('near-ground')
  })

  it('gives the share and mean render colour per mask class, skipping edge blends', () => {
    const mask = { w: 4, h: 1, data: new Uint8ClampedArray([0, 0, 255, 255, 0, 0, 250, 255, 0, 128, 0, 255, 120, 60, 60, 255]) }
    const img = { w: 4, h: 1, data: new Uint8ClampedArray([100, 150, 200, 255, 120, 170, 220, 255, 30, 90, 20, 255, 9, 9, 9, 255]) }
    expect(classColours(img, mask, CLASSES)).toEqual({ sky: { share: 0.667, rgb: [110, 160, 210] }, trees: { share: 0.333, rgb: [30, 90, 20] } })
  })
})
