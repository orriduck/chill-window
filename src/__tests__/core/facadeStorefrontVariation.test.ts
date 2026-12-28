import { uniform } from 'three/tsl'
import { describe, expect, it } from 'vitest'
import {
  INTERIOR_FACES,
  INTERIOR_SHOP_FIRST,
  INTERIOR_SHOP_VARIANTS,
  INTERIOR_UPPER_VARIANTS,
  INTERIOR_VARIANTS,
  createFacadeInteriorAtlas
} from '../../world/stations/facadeInteriorAtlas'
import {
  STOREFRONT_AWNING_PALETTE,
  STOREFRONT_FASCIA_PALETTE,
  STOREFRONT_FRAME_PALETTE,
  STOREFRONT_MULLION_PITCHES_M,
  createStationKitMaterials,
  pickStorefrontVariation
} from '../../world/stations/StationKitMaterials'

describe('Facade interior atlas & storefront variation', () => {
  it('generates 8 distinct procedural interior room variants with dedicated storefront slots', () => {
    expect(INTERIOR_VARIANTS).toBe(8)
    expect(INTERIOR_UPPER_VARIANTS).toBe(5)
    expect(INTERIOR_SHOP_FIRST).toBe(5)
    expect(INTERIOR_SHOP_VARIANTS).toBe(3)
    expect(INTERIOR_UPPER_VARIANTS + INTERIOR_SHOP_VARIANTS).toBe(INTERIOR_VARIANTS)

    const tex = createFacadeInteriorAtlas()
    try {
      const img = tex.image as { width: number; height: number; data: Uint8Array }
      expect(img.width).toBe(1024)
      expect(img.height).toBe(128 * INTERIOR_FACES)

      // Compute mean RGB signature for each variant's back wall (row 0) and ensure all 8 are distinct.
      const signatures: string[] = []
      for (let v = 0; v < INTERIOR_VARIANTS; v++) {
        let r = 0
        let g = 0
        let b = 0
        let count = 0
        for (let y = 0; y < 128; y += 2) {
          for (let x = 0; x < 128; x += 2) {
            const idx = (y * img.width + (v * 128 + x)) * 4
            r += img.data[idx]
            g += img.data[idx + 1]
            b += img.data[idx + 2]
            count++
          }
        }
        signatures.push(`${Math.round(r / count)},${Math.round(g / count)},${Math.round(b / count)}`)
      }
      expect(new Set(signatures).size).toBe(INTERIOR_VARIANTS)
    } finally {
      tex.dispose()
    }
  })

  it('varies storefront fascia, awnings, mullions, transoms, frames, and interiors across building seeds', () => {
    const fasciaColors = new Set<string>()
    const awningColors = new Set<string>()
    const frameColors = new Set<string>()
    const mullionPitches = new Set<number>()
    const shopInteriors = new Set<number>()
    let fasciaOn = 0
    let fasciaOff = 0
    let awningOn = 0
    let awningOff = 0
    let mullionsOn = 0
    let mullionsOff = 0
    let transomOn = 0
    let transomOff = 0

    for (let style = 0; style < 16; style++) {
      for (const wallH of [8, 10.5, 13, 16.5, 20, 24]) {
        for (let unitIdx = 0; unitIdx < 4; unitIdx++) {
          const v = pickStorefrontVariation(style, wallH, unitIdx)
          fasciaColors.add(v.fasciaColor)
          awningColors.add(v.awningColor)
          frameColors.add(v.frameColor)
          mullionPitches.add(v.mullionPitchM)
          shopInteriors.add(v.shopInteriorVariant)
          if (v.hasFascia) fasciaOn++
          else fasciaOff++
          if (v.hasAwning) awningOn++
          else awningOff++
          if (v.hasMullions) mullionsOn++
          else mullionsOff++
          if (v.hasTransom) transomOn++
          else transomOff++
        }
      }
    }

    expect(fasciaColors.size).toBe(STOREFRONT_FASCIA_PALETTE.length)
    expect(awningColors.size).toBe(STOREFRONT_AWNING_PALETTE.length)
    expect(frameColors.size).toBe(STOREFRONT_FRAME_PALETTE.length)
    expect(mullionPitches.size).toBe(STOREFRONT_MULLION_PITCHES_M.length)
    expect([...shopInteriors].sort((a, b) => a - b)).toEqual([5, 6, 7])
    expect(fasciaOn).toBeGreaterThan(0)
    expect(fasciaOff).toBeGreaterThan(0)
    expect(awningOn).toBeGreaterThan(0)
    expect(awningOff).toBeGreaterThan(0)
    expect(mullionsOn).toBeGreaterThan(0)
    expect(mullionsOff).toBeGreaterThan(0)
    expect(transomOn).toBeGreaterThan(0)
    expect(transomOff).toBeGreaterThan(0)

    // Neighboring buildings sharing the same style byte but different wallH should vary.
    const sameStyleSignatures = new Set(
      [8, 10.5, 13, 16.5, 20, 24].map((h) => {
        const v = pickStorefrontVariation(3, h, 0)
        return `${v.fasciaColor}|${v.awningColor}|${v.frameColor}|${v.mullionPitchM}|${v.shopInteriorVariant}`
      })
    )
    expect(sameStyleSignatures.size).toBeGreaterThanOrEqual(4)
  })

  it('builds StationKitMaterials TSL graph without error', () => {
    const prevDoc = (globalThis as Record<string, unknown>).document
    ;(globalThis as Record<string, unknown>).document = {
      createElement: () => ({
        width: 64,
        height: 64,
        getContext: () => new Proxy({}, { get: () => () => {} })
      })
    }
    try {
      const mats = createStationKitMaterials(uniform(1), uniform(0), uniform(0))
      expect(mats.facade.colorNode).toBeTruthy()
      expect(mats.facade.emissiveNode).toBeTruthy()
      mats.dispose()
    } finally {
      if (prevDoc === undefined) delete (globalThis as Record<string, unknown>).document
      else (globalThis as Record<string, unknown>).document = prevDoc
    }
  })
})
