import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { SOUTH_S } from '../../world/boston/BostonService'
import { portlandGeometry } from '../../world/boston/portland/geometry'
import { PortlandRoute, portlandStationSites } from '../../world/boston/portland/route'
import { portlandTowns } from '../../world/boston/portland/towns'
import { TOWNS as COAST } from '../../world/boston/portland/towns/coast'
import { ROADS as COAST_ROADS } from '../../world/boston/portland/towns/coastRoads'
import { TOWNS as NORTH } from '../../world/boston/portland/towns/north'
import { ROADS as NORTH_ROADS } from '../../world/boston/portland/towns/northRoads'
import { TOWNS as WEST } from '../../world/boston/portland/towns/west'
import { ROADS as WEST_ROADS } from '../../world/boston/portland/towns/westRoads'
import LOTS from '../../world/boston/portland/cityLots.json'
import HOUSES from '../../world/boston/portland/cityHouses.json'
import { decodeCityHouses, type CityHouseRow } from '../../world/stations/cityHouses'
import { decodeCityLots, decodeTrees, type CityLotRow } from '../../world/stations/cityLots'
import { LegTowns, decodeTowns, type TownHouse } from '../../world/stations/LegTowns'
import { decodeRoads, roadsBetween } from '../../world/stations/legRoads'
import { HouseFootprints, legHousesNear, setLegHouses } from '../../world/stations/houseFootprints'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'

const legs = [['west', WEST], ['north', NORTH], ['coast', COAST]] as const
const drawn = (houses: TownHouse[]) => houses.filter(h => h.lengthM > 0)

/** Back Bay lies over the line, from Dartmouth Street to Dalton Street: streets and houses cross the bed there. */
const onCover = (leg: string, past: number) => leg === 'west' && past < -1_890 && past > -2_850

describe('real towns beside the line Boston–Portland', () => {
  it.each(legs)('keeps every house of the %s leg off both tracks and in order', (leg, data) => {
    const all = decodeTowns(data), houses = drawn(all)
    expect(all.every((h, i) => i === 0 || h.past >= all[i - 1].past)).toBe(true)
    // One step of the turn moves a corner of the longest house by less than 1 m.
    const inside = houses.filter(h => !onCover(leg, h.past) && Math.abs(h.lateralM) - (Math.abs(Math.sin(h.turn)) * h.lengthM + Math.abs(Math.cos(h.turn)) * h.widthM) / 2 < (h.lateralM > 0 ? 12 : 8))
    expect(inside.slice(0, 3)).toEqual([])
  })

  it.each(legs)('places the towns of the %s leg at their stations', (leg, data) => {
    const houses = drawn(decodeTowns(data)), sites = portlandStationSites.filter(site => (site.coast ? 'coast' : site.leg) === leg && site.pack)
    if (leg === 'coast') expect(sites.map(s => s.pack)).toEqual(['r2-freeport', 'r2-brunswick'])
    else expect(sites.length).toBeGreaterThan(leg === 'west' ? 1 : 10)
    const near = sites.map(site => houses.filter(h => Math.abs(h.past + site.d) < 1000).length)
    // Wells lies in the woods, and the map has few houses there.
    expect(sites.filter((site, i) => near[i] < 60).map(site => site.pack)).toEqual(leg === 'north' ? ['r2-wells'] : [])
  })

  it.each([['west', WEST_ROADS], ['north', NORTH_ROADS], ['coast', COAST_ROADS]] as const)('ends every street of the %s leg before the bed, and leaves the streets of a station to the station', (leg, data) => {
    const all = decodeRoads(data), sites = portlandStationSites.filter(s => (s.coast ? 'coast' : s.leg) === leg && s.groundFit)
    expect(all.roads.length).toBeGreaterThan(leg === 'north' ? 5000 : 500)
    const faults: string[] = []
    for (const road of all.roads.filter(r => !r.bridge)) for (const [i, [past, side]] of road.points.entries()) {
      if (onCover(leg, past)) continue
      if (Math.abs(side) - road.halfM < (side > 0 ? 10 : 6)) faults.push(`bed ${past} ${side}`)
      if (i > 0 && Math.sign(side) !== Math.sign(road.points[i - 1][1])) faults.push(`crosses ${past}`)
      // On the west arm the plan of a station gives way street by street.
      if (leg !== 'west' && sites.some(site => Math.abs(past + site.d) < 320 && Math.abs(side) < 130)) faults.push(`station ${past} ${side}`)
    }
    expect(faults.slice(0, 5)).toEqual([])
    const [from, to] = leg === 'coast' ? [185_000, 186_000] : leg === 'west' ? [-4_000, -3_000] : [20_000, 21_000], near = roadsBetween(all, from, to)
    expect(new Set(near)).toEqual(new Set(all.roads.filter(road => road.from < to && road.to >= from)))
  })

  it('fills the land over the Back Bay tunnel, with no tree or parked car inside a building', () => {
    const same = (d: number) => d
    const houses = decodeCityHouses(HOUSES.west as unknown as CityHouseRow[], same), trees = decodeTrees(LOTS.trees.west)
    const cars = decodeCityLots(LOTS.west as unknown as CityLotRow[], same).flatMap(lot => lot.cars ?? [])
    expect(Math.max(...houses.filter(h => h.past > 1_890 && h.past < 2_850).map(h => h.high))).toBeGreaterThan(200)
    const inside = (x: number, z: number) => houses.some(({ low, xs, zs }) => low === 0 && xs.reduce((odd, ax, i) => {
      const j = (i + 1) % xs.length
      return zs[i] > z !== zs[j] > z && x < ax + (xs[j] - ax) * (z - zs[i]) / (zs[j] - zs[i]) ? !odd : odd
    }, false))
    const faults = [trees, cars].map(list => list.filter((x, i) => i % 3 === 0 && inside(x, list[i + 1])).length)
    expect(trees.length / 3).toBeGreaterThan(1_000)
    expect(faults).toEqual([0, 0])
  })

  it('carries Memorial Drive over the Grand Junction on one continuous span', async () => {
    const { line, toGame } = portlandTowns('north')(SOUTH_S)
    await line.loadCrossings!()
    const centre = toGame(6409 - 2 * portlandGeometry.stop)
    const decks = line.registeredCrossings!().filter(c => c.kind === 'over' && Math.abs(c.points[c.mid].past - centre) < 20)
    expect(decks).toHaveLength(1)
    const deck = decks[0]
    expect(deck.points[deck.lo].lat).toBeLessThan(-13)
    expect(deck.points[deck.hi].lat).toBeGreaterThan(17)
    expect(deck.legs).toEqual([])
    expect(Math.min(...deck.points.slice(deck.lo, deck.hi + 1).map(p => p.h))).toBeGreaterThan(6.5)
  })

  it('draws nearly all the houses of Haverhill on its slopes, and its streets on the land', () => {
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
    const allRoads = decodeRoads(NORTH_ROADS, toGame)
    expect(allRoads.roads.some(r => r.bridge)).toBe(true)
    const groundRoads = { ...allRoads, roads: allRoads.roads.filter(r => !r.bridge) }
    const towns = new LegTowns(spline, surface, new THREE.MeshStandardNodeMaterial(), new THREE.MeshStandardNodeMaterial(), () => ({ leg: 'north', place, on: fn => fn(), serves: () => true }))
    Object.assign(towns, { line, houses, roads: groundRoads })
    towns.update(at, 1, 60_000)
    let vertices = 0
    const heights: number[] = []
    towns.group.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      const p = o.geometry.getAttribute('position'), up = o.geometry.getAttribute('normal'), at = o.parent!.position
      if (!o.name.startsWith('LegRoads')) { vertices += p.count; return }
      for (let i = 0; i < p.count; i += 97) {
        // The foot of a wall under a street lies in the land.
        if (up.getY(i) < 0.9) continue
        const land = surface.evaluateWorldSurface(p.getX(i) + at.x + spline.originOffset.x, p.getZ(i) + at.z + spline.originOffset.z)
        if (Math.abs(land.lateralM) < 180) heights.push(p.getY(i) + at.y + spline.originOffset.y - surface.sampleRing0TriangleHeight(land.nearestS, land.lateralM).y)
      }
    })
    expect(heights.length).toBeGreaterThan(20)
    expect(Math.min(...heights)).toBeGreaterThan(0.1)
    // On a slope the outer edge of a level street stands on a wall.
    expect(Math.max(...heights)).toBeLessThan(3.5)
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
