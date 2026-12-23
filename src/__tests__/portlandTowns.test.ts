import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { SOUTH_S } from '../world/boston/BostonService'
import { PortlandRoute, portlandStationSites } from '../world/boston/portland/route'
import { portlandTowns } from '../world/boston/portland/towns'
import { TOWNS as NORTH } from '../world/boston/portland/towns/north'
import { TOWNS as WEST } from '../world/boston/portland/towns/west'
import { LegTowns, decodeTowns, type TownHouse } from '../world/stations/LegTowns'
import { HouseFootprints, legHousesNear, setLegHouses } from '../world/stations/houseFootprints'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { WorldSpline } from '../world/WorldSpline'

const legs = [['worcester', WEST], ['north', NORTH]] as const
const drawn = (houses: TownHouse[]) => houses.filter(h => h.lengthM > 0)

describe('real towns beside the line Boston–Portland', () => {
  it.each(legs)('keeps every house of the %s leg off both tracks and in order', (_, data) => {
    const all = decodeTowns(data), houses = drawn(all)
    expect(all.every((h, i) => i === 0 || h.past >= all[i - 1].past)).toBe(true)
    // One step of the turn moves a corner of the longest house by less than 1 m.
    const inside = houses.filter(h => Math.abs(h.lateralM) - (Math.abs(Math.sin(h.turn)) * h.lengthM + Math.abs(Math.cos(h.turn)) * h.widthM) / 2 < (h.lateralM > 0 ? 12 : 8))
    expect(inside.slice(0, 3)).toEqual([])
  })

  it.each(legs)('places the towns of the %s leg at their stations', (leg, data) => {
    const houses = drawn(decodeTowns(data)), sites = portlandStationSites.filter(site => site.leg === leg && site.pack)
    expect(sites.length).toBeGreaterThan(10)
    const near = sites.map(site => houses.filter(h => Math.abs(h.past + site.d) < 1000).length)
    // Wells lies in the woods, and the map has few houses there.
    expect(sites.filter((site, i) => near[i] < 60).map(site => site.pack)).toEqual(leg === 'north' ? ['r2-wells'] : [])
  })

  it('leaves the ground of a station to the station', () => {
    const doubled: string[] = []
    for (const [leg, data] of legs) {
      const houses = drawn(decodeTowns(data))
      for (const site of portlandStationSites.filter(s => s.leg === leg && s.groundFit)) doubled.push(...houses.filter(h => Math.abs(h.past + site.d) < 180 && Math.abs(h.lateralM) + h.lengthM / 2 < 125).map(h => `${site.pack} ${h.lateralM}`))
    }
    expect(doubled).toEqual([])
  })

  it('draws nearly all the houses of Haverhill on its slopes', () => {
    const site = portlandStationSites.find(s => s.pack === 'r2-haverhill')!, at = SOUTH_S - site.d + 600
    const spline = new WorldSpline(at)
    spline.bostonDeparture = true
    spline.portland = new PortlandRoute()
    spline.portland.leg = 'north'
    spline.recenterOriginImmediate(at)
    const surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(at)
    const place = portlandTowns('north'), { line, past, toGame } = place(at)
    const houses = decodeTowns(NORTH).map(h => ({ ...h, past: toGame(h.past) })).filter(h => Math.abs(h.past - past) < 400)
    const towns = new LegTowns(spline, surface, new THREE.MeshStandardNodeMaterial(), () => place)
    Object.assign(towns, { line, houses })
    towns.update(at, 1, 60_000)
    let vertices = 0
    towns.group.traverse(o => { if (o instanceof THREE.Mesh) vertices += o.geometry.getAttribute('position').count })
    expect(houses.length).toBeGreaterThan(100)
    expect(vertices / houses.length).toBeGreaterThan(24)
    towns.dispose()
  }, 60_000)

  it('keeps trees off the houses of the towns and of the stations', () => {
    const square = (x: number) => { const f = new HouseFootprints(); f.addTown([x, 0, x + 30, 0, x + 30, 30, x, 30], 900); return f }
    const town = square(0), stop = square(200)
    setLegHouses(() => town)
    setLegHouses(() => stop, null, 'stops')
    const both = legHousesNear(0, 1)!
    expect([10, 210, 100].map(x => both.near(x, 10, 0))).toEqual([true, true, false])
    expect(both.cover!(25, 25)).toBeGreaterThan(0)
    expect(both.cover!(600, 25)).toBe(0)
    setLegHouses(null)
    expect(legHousesNear(0, 1)!.near(210, 10, 0)).toBe(true)
    setLegHouses(null, null, 'stops')
    expect(legHousesNear(0, 1)).toBeNull()
  })
})
