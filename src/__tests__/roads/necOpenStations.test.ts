import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error The offline pack builder is JavaScript.
import { loadStationRoadGraph } from '../../../tools/station-packs/bakeGlb.mjs'
// @ts-expect-error The offline pack builder is JavaScript.
import { applyNecKitFixes, dedupeSameDirCrossings, necExtraPierClearBoxes } from '../../../tools/station-packs/necFixes.mjs'

function loadKit(id: string) {
  return JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
}

function garageBounds(kit: { a: number[][] }, targetA: number, targetL: number, minHM: number) {
  for (const row of kit.a) {
    if (!row || row.length < 11 || row[0] / 10 < minHM) continue
    let sa = 0, sl = 0, l0 = Infinity, l1 = -Infinity
    const n = (row.length - 5) / 2
    for (let i = 5; i < row.length; i += 2) {
      const a = row[i] / 10, l = row[i + 1] / 10
      sa += a; sl += l
      if (l < l0) l0 = l
      if (l > l1) l1 = l
    }
    if (Math.hypot(sa / n - targetA, sl / n - targetL) <= 30) return { l0, l1 }
  }
  return null
}

describe('open NEC station fixes', () => {
  it('restores Union Station Garage (new-haven-union) clear of ex.boxes[0]', () => {
    const fixed = applyNecKitFixes('new-haven-union', loadKit('new-haven-union'))
    const bb = garageBounds(fixed, 120.2, 34.5, 9)
    expect(bb).not.toBeNull()
    expect(bb!.l0).toBeGreaterThanOrEqual(14.5)
  })

  it('restores Poughkeepsie Station Parking garage clear of ex.boxes[0] and removes Fallkill wedge', () => {
    const raw = loadKit('poughkeepsie')
    const fixed = applyNecKitFixes('poughkeepsie', raw)
    const bb = garageBounds(fixed, -55, -53, 8)
    expect(bb).not.toBeNull()
    expect(bb!.l1).toBeLessThanOrEqual(-26.5)
    expect(fixed.water.length).toBeLessThan(raw.water.length)
  })

  it('restores Albany-Rensselaer Amtrak Parking garage clear of heroBounds[0] and removes culverted Mill Creek', () => {
    const raw = loadKit('albany-rensselaer')
    const fixed = applyNecKitFixes('albany-rensselaer', raw)
    const bb = garageBounds(fixed, 3.8, 51.7, 8.5)
    expect(bb).not.toBeNull()
    expect(bb!.l0).toBeGreaterThanOrEqual(46.2)
    expect(fixed.water.length).toBeLessThan(raw.water.length)
  })

  it('deduplicates same-direction same-kind crossings in new-haven-union', () => {
    const g = loadStationRoadGraph('new-haven-union')
    for (let i = 0; i < g.crossings.length; i++) {
      for (let j = i + 1; j < g.crossings.length; j++) {
        const c1 = g.crossings[i], c2 = g.crossings[j]
        if (c1[4] !== c2[4]) continue
        const d = Math.hypot((c1[0] - c2[0]) / 10, (c1[1] - c2[1]) / 10)
        if (d > 8.5) continue
        let da = Math.abs(c1[2] - c2[2]) % 360
        if (da > 180) da = 360 - da
        expect(da).toBeGreaterThanOrEqual(15)
      }
    }
    // Preserve opposite-side crossings (~180 deg apart)
    expect(dedupeSameDirCrossings([[0, 0, 0, 30, 1], [0, 80, 180, 30, 1]])).toHaveLength(2)
  })

  it('keeps Poughkeepsie Main St rail bridge intact and sets Herrick St pier exclusion on albany-rensselaer', () => {
    const pouG = loadStationRoadGraph('poughkeepsie')
    const bridgeEdges = new Set(pouG.bridges.map((b: number[]) => b[0]))
    expect(bridgeEdges.has(1531)).toBe(true)
    expect(bridgeEdges.has(1212)).toBe(false)
    expect(bridgeEdges.has(1529)).toBe(false)
    expect(necExtraPierClearBoxes('albany-rensselaer')?.length).toBe(1)
    expect(necExtraPierClearBoxes('new-haven-union')).toBeNull()
  })
})
