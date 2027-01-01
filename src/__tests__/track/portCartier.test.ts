import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MEASURED_LINES } from '../../generated/lines'
import { GLOBAL_LEGS, getGlobalStationById, getStationPlatformSide, LEG_GRID_M } from '../../world/GlobalRailNetwork'
import { isRideOpen, sectionAhead } from '../../world/openStations'

const line = MEASURED_LINES.find(l => l.id === 'baie-comeau-port-cartier')!
const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'baie-comeau')!

describe('Baie-Comeau to Port-Cartier', () => {
  it('lets riders travel either way and resume on the North Shore approach', () => {
    expect(leg.toStationId).toBe('port-cartier')
    const { fromStationIndex: a, toStationIndex: b } = leg
    expect(sectionAhead(a, 1)?.slice(0, 2)).toEqual([a, b])
    expect(sectionAhead(b, -1)?.slice(0, 2)).toEqual([b, a])
    expect(isRideOpen(leg.endS - 500)).toBe(true)
    expect(Math.abs(leg.lengthM - line.legM!)).toBeLessThan(LEG_GRID_M)
  })

  it('descends to the ore port without exceeding the 18 per mille design grade', async () => {
    const { cm } = await line.loadProfile!()
    const rise = getGlobalStationById(line.to).elevationM - getGlobalStationById(line.from).elevationM
    expect(cm.at(-1)! - cm[0]).toBeCloseTo(rise * 100, -1)
    expect(Math.max(...cm.slice(1).map((h, i) => Math.abs(h - cm[i])))).toBeLessThanOrEqual(181)
  })

  it('carries the train across the Pentecôte meanders and the Dominique on bridges', async () => {
    const [{ bridges }, rivers] = await Promise.all([line.loadProfile!(), line.loadRivers!()])
    const crossings: number[] = []
    for (const river of rivers) {
      for (let i = 4; i < river.length; i += 2) {
        if (river[i - 2] * river[i] >= 0) continue
        const s = (river[i - 3] + river[i - 1]) / 2
        if ((s > 93000 && s < 95000) || (s > 142500 && s < 142800)) crossings.push(s)
      }
    }
    expect(crossings).toHaveLength(4)
    for (const s of crossings) expect(bridges.some(([a, b]) => a <= s && s <= b)).toBe(true)
  })

  it('returns to land between the Pentecôte and Riverin valleys', async () => {
    const { bridges, tunnels } = await line.loadProfile!()
    expect([...bridges, ...tunnels].some(([a, b]) => a <= 97000 && b >= 97000)).toBe(false)
  })

  it('keeps the hall path connected to the port service road on the platform side', () => {
    const kit = JSON.parse(readFileSync('public/stations/port-cartier.json', 'utf8'))
    expect(getStationPlatformSide(leg.toStationIndex + 1)).toBe(-1)
    // Station frame in decimetres. Interpolate the street at the hall door, along = 0.
    const pathEnd = -767
    const connected = kit.roads.some(([, , half, ...p]: number[]) => {
      for (let j = 2; j < p.length; j += 2) {
        if (p[j] * p[j - 2] > 0 || p[j] === p[j - 2]) continue
        const left = p[j - 1] - p[j - 2] * (p[j + 1] - p[j - 1]) / (p[j] - p[j - 2])
        if (Math.abs(left - pathEnd) <= half) return true
      }
      return false
    })
    expect(connected).toBe(true)
  })
})
