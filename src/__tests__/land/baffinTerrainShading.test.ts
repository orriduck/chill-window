import { describe, expect, it } from 'vitest'
import { CANADIAN_ARCTIC_STATIONS, canadianArcticWeight } from '../../world/polar/baffinTerrainShading'
import { hasOverheadLine } from '../../world/electrification'
import { GLOBAL_STATIONS, getStationStopS } from '../../world/GlobalRailNetwork'

const stopAt = (id: string, offsetM = 0): number => {
  const idx = GLOBAL_STATIONS.findIndex((st) => st.id === id)
  if (idx < 0) throw new Error(`Missing station ${id}`)
  return getStationStopS(idx + 1) + offsetM
}

describe('Northern Canada Arctic terrain & electrification', () => {
  it('activates canadianArcticWeight strictly on Northern Canada stations and stays 0 on Greenland / North Atlantic', () => {
    for (const id of ['kangirsuk', 'quaqtaq-portal', 'kimmirut', 'iqaluit', 'pangnirtung', 'qikiqtarjuaq']) {
      expect(CANADIAN_ARCTIC_STATIONS.has(id)).toBe(true)
      expect(canadianArcticWeight(id, id, 0.5)).toBe(1)
    }
    for (const id of ['sisimiut', 'nuuk-greenland', 'tasiilaq', 'reykjavik', 'torshavn', 'lerwick', 'boston-south']) {
      expect(CANADIAN_ARCTIC_STATIONS.has(id)).toBe(false)
      expect(canadianArcticWeight(id, id, 0.5)).toBe(0)
    }
    expect(canadianArcticWeight('qikiqtarjuaq', 'sisimiut', 0)).toBe(1)
    expect(canadianArcticWeight('qikiqtarjuaq', 'sisimiut', 1)).toBe(0)
  })

  it('keeps overhead electrification active across Hudson Strait, Baffin Island, and Davis Strait', () => {
    expect(hasOverheadLine(stopAt('quaqtaq-portal', 47_950))).toBe(true)
    expect(hasOverheadLine(stopAt('quaqtaq-portal', 212_500))).toBe(true)
    expect(hasOverheadLine(stopAt('iqaluit', 1000))).toBe(true)
    expect(hasOverheadLine(stopAt('pangnirtung', 1000))).toBe(true)
    expect(hasOverheadLine(stopAt('qikiqtarjuaq', 4000))).toBe(true)
    expect(hasOverheadLine(stopAt('jackman-me', 20_000))).toBe(false)
  })
})
