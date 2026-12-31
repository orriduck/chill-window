import { describe, expect, it } from 'vitest'
import { GLOBAL_LEGS } from '../../world/GlobalRailNetwork'
import { placeParts } from '../../ui/currentPlace'

const from = (id: string) => GLOBAL_LEGS.findIndex((leg) => leg.fromStationId === id)
const at = (station: string, latDeg: number, lonDeg: number, region = 'US Northeast', country = 'USA') =>
  placeParts({ legIndex: from(station), latDeg, lonDeg, region, country }).join(', ')

describe('place in the info bar', () => {
  it('names the town where the train is, not the next or the last station', () => {
    expect(at('boston-south', 42.35024, -71.05594)).toBe('Boston, Massachusetts, United States')
    expect(at('boston-south', 42.36001, -71.09615)).toBe('Cambridge, Massachusetts, United States')
    expect(at('boston-south', 42.5024, -71.07582)).toBe('Wakefield, Massachusetts, United States')
    expect(at('boston-south', 43.6533, -70.2914)).toBe('Portland, Maine, United States')
  })

  it('names only the state between two known towns of one state', () => {
    expect(at('boston-south', 42.6, -71.165)).toBe('Massachusetts, United States')
    expect(at('denver-union', 40.0, -104.4)).toBe('Colorado, United States')
  })

  it('names only the region where the state is not known', () => {
    expect(at('boston-south', 42.87, -71.02)).toBe('US Northeast, United States')
    expect(at('waterville-me', 45.2, -69.95)).toBe('Maine, United States')
    expect(at('jackman-me', 45.9, -70.4, 'Maritimes', 'Canada')).toBe('Maritimes, Canada')
  })

  it('writes a name once', () => {
    expect(at('zurich-hb', 47.378, 8.54, 'Alps', 'Switzerland')).toBe('Zürich, Switzerland')
  })
})
