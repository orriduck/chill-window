import { beforeAll, describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { onGreatBridge } from '../../world/regions/LegStructures'
import {
  mastLegsClear,
  nearStationKitTrack,
  setBesideTracks,
  setStationKitTracksFor
} from '../../world/stations/stationKits'

describe('EU bridge, pier & catenary clearances', () => {
  beforeAll(loadScapes)

  it('suppresses open-line guardrails across the full Trisanna great bridge including approaches (SE-SUP-013-RAIL)', () => {
    const stopS = getStationStopS(getStationIndexById('sargans'))
    const leg = legLineAt(stopS + 90_000, 0)!
    const b = leg.line.greatBridges![0]
    const midS = stopS + leg.toGame(b.midM)
    const startS = midS - b.spanM / 2 - b.beforeM
    const endS = midS + b.spanM / 2 + b.afterM

    expect(endS - startS).toBe(b.spanM + b.beforeM + b.afterM)
    // Every 4 m guardrail knot strictly inside the bridge deck + approaches must be excluded.
    let insideCount = 0
    for (let s = Math.ceil(startS / 4) * 4; s <= Math.floor(endS / 4) * 4; s += 4) {
      expect(onGreatBridge(s)).toBe(true)
      insideCount++
    }
    expect(insideCount).toBe(53)
    // Knots just outside the deck must remain allowed.
    expect(onGreatBridge(Math.floor(startS / 4) * 4)).toBe(false)
    expect(onGreatBridge(Math.ceil(endS / 4) * 4)).toBe(false)
    expect(onGreatBridge(midS - b.spanM / 2 - b.beforeM - 5)).toBe(false)
    expect(onGreatBridge(midS + b.spanM / 2 + b.afterM + 5)).toBe(false)
  })

  it('rejects double-track catenary portals when either leg hits a mapped adjacent track (SE-ZRH-002)', () => {
    const key = 'test-zrh-002'
    try {
      // Simulate adjacent track 6 at lat = +6.463 m (0.587 m from right mast leg at +7.05 m).
      setBesideTracks(key, new Map([[121, [6.463]], [122, [6.463]]]))
      expect(mastLegsClear(1215)).toBe(false)
      // Simulate adjacent track near left mast leg at -2.85 m.
      setBesideTracks(key, new Map([[200, [-2.5]]]))
      expect(mastLegsClear(2005)).toBe(false)
      // Clear open-line section.
      expect(mastLegsClear(5000)).toBe(true)
      // Widened Track 2 at s=1215 (lat = 7.635 m, only 0.585 m from right mast leg at +7.05 m).
      expect(mastLegsClear(5000, 7.635)).toBe(false)
      // Standard double-track spacing (4.20 m) clears the +7.05 m leg by 2.85 m.
      expect(mastLegsClear(5000, 4.2)).toBe(true)
    } finally {
      setBesideTracks(key, null)
    }
  })

  it('rejects bridge piers within 2.1 m of any mapped station-kit track segment (SE-ZRH-001)', () => {
    const key = 'test-zrh-001'
    try {
      setStationKitTracksFor(key, (wx, wz, clearM) => Math.hypot(wx - 10.926, wz + 614.684) < clearM)
      // 0.327 m from track 1071 centerline: blocked.
      expect(nearStationKitTrack(11.254, -614.684, 2.1)).toBe(true)
      // 2.5 m from track centerline: clear.
      expect(nearStationKitTrack(13.5, -614.684, 2.1)).toBe(false)
    } finally {
      setStationKitTracksFor(key, null)
    }
  })
})
