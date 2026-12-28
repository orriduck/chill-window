import { describe, expect, it } from 'vitest'
import { MEASURED_LINES } from '../../generated/lines'
import { applyPortlandCrossings, crossingAt, crossingsOf, decodeCrossings, registerPortlandCrossings, type CrossingData } from '../../world/crossings'
import { loadScapes } from '../../world/legScape'
import { gamePast, surveyedLines } from '../../world/surveyedRail'
import { CROSSINGS as COAST_CROSSINGS } from '../../world/boston/portland/towns/coastCrossings'
import { CROSSINGS as NORTH_CROSSINGS } from '../../world/boston/portland/towns/northCrossings'
import { portlandGeometry } from '../../world/boston/portland/geometry'
import { PortlandRoute } from '../../world/boston/portland/route'
import { SOUTH_S } from '../../world/boston/BostonService'
import { buildCrossing } from '../../world/stations/legCrossings'
import { newAcc } from '../../world/stations/StationKitGeometry'

const TRACK2_M = 4.2
const CAR_HALF_M = 1.7
const WIRE_M = 5.65
const PORTLAND_LEAD_M = 8_000
const toGame = (m: number) => m + PORTLAND_LEAD_M

describe('Northeast Corridor and Maine coast rail-road crossings', () => {
  it.each([
    ['coast', COAST_CROSSINGS, { minOver: 14, minUnder: 1, minLevel: 38 }],
    ['north', NORTH_CROSSINGS, { minOver: 95, minUnder: 30, minLevel: 75 }]
  ] as [leg: 'coast' | 'north', data: CrossingData, bounds: { minOver: number; minUnder: number; minLevel: number }][])(
    'connects every real OSM %s crossing across both sides of the rail with safe clearances',
    (leg, data, bounds) => {
      const list = registerPortlandCrossings(leg, data, toGame)
      const over = list.filter((c) => c.kind === 'over')
      const under = list.filter((c) => c.kind === 'under')
      const level = list.filter((c) => c.kind === 'level')
      expect(over.length).toBeGreaterThanOrEqual(bounds.minOver)
      expect(under.length).toBeGreaterThanOrEqual(bounds.minUnder)
      expect(level.length).toBeGreaterThanOrEqual(bounds.minLevel)

      const faults: string[] = []
      const place = {
        world: (past: number, lat: number) => ({ x: lat, z: -past }),
        railY: () => 0,
        track2: () => TRACK2_M,
        ground: (x: number, z: number) => applyPortlandCrossings(-0.6, leg, -z, x, 0),
        anchor: { x: 0, y: 0, z: 0 },
        dryM: -Infinity,
        steelBridges: true,
        electrified: false
      }

      for (const c of list) {
        const at = `${leg} ${c.kind} at ${Math.round(c.points[c.mid].past - PORTLAND_LEAD_M)} m`
        const lats = c.points.map((p) => p.lat)
        if (Math.min(...lats) > -5 || Math.max(...lats) < 5) faults.push(`${at} stops short of crossing both sides`)
        if (c.kind === 'over' && c.points[c.mid].h < 6.7) faults.push(`${at} bridge clearance too low (${c.points[c.mid].h.toFixed(1)} m)`)
        if (c.kind === 'under' && c.points[c.mid].h > -3.3) faults.push(`${at} underpass headroom too low (${c.points[c.mid].h.toFixed(1)} m)`)
        const acc = newAcc()
        buildCrossing(acc, c, list, place)
        if (acc.pos.some((val) => !Number.isFinite(val))) {
          faults.push(`${at} emitted non-finite vertex position`)
          continue
        }
        for (let i = 0; i < acc.pos.length; i += 3) {
          const x = acc.pos[i], y = acc.pos[i + 1]
          if (Math.min(Math.abs(x), Math.abs(x - TRACK2_M)) < CAR_HALF_M && y > 0.05 && y < WIRE_M + 0.1) {
            faults.push(`${at} intrudes into train envelope at x=${x.toFixed(2)}, y=${y.toFixed(2)}`)
            break
          }
        }
        if (c.kind === 'under') {
          for (const lat of [-4, 2, 8]) {
            const st = crossingAt(c, lat)
            const gy = applyPortlandCrossings(-0.6, leg, st.past, lat, 0)
            if (gy > st.h + 0.05) faults.push(`${at} terrain blocks underpass at lat=${lat}`)
          }
        }
      }
      expect(faults.slice(0, 10)).toEqual([])
    }
  )

  it('connects Freeport overbridges, level crossings, and Portland Park Ave underpass', () => {
    const list = decodeCrossings(COAST_CROSSINGS)
    const has = (kind: string, approxS: number) => list.some((c) => c.kind === kind && Math.abs(c.points[c.mid].past - approxS) < 25)
    // Portland Park Ave underpass
    expect(has('under', 182482)).toBe(true)
    // Freeport corridor: Desert Rd, Hunter Rd, I-295 NB/SB, Main St US-1, West St, Bow St, School St, East St
    expect(has('over', 210272)).toBe(true)
    expect(has('level', 211232)).toBe(true)
    expect(has('over', 211549)).toBe(true)
    expect(has('over', 211567)).toBe(true)
    expect(has('over', 212047)).toBe(true)
    expect(has('level', 212361)).toBe(true)
    expect(has('level', 212822)).toBe(true)
    expect(has('level', 212986)).toBe(true)
    expect(has('level', 213462)).toBe(true)
    // Brunswick corridor: Hillside Rd, Stanwood St, Spring St, Union St, Maine St
    expect(has('over', 222563)).toBe(true)
    expect(has('level', 225636)).toBe(true)
    expect(has('over', 226000)).toBe(true)
    expect(has('level', 226342)).toBe(true)
    expect(has('level', 226659)).toBe(true)
  })

  it('connects CT Shore Line level crossings, Canton/Blackstone viaduct underpasses, and Penn-NH approaches', async () => {
    await loadScapes()
    const nhpLine = surveyedLines().find((l) => l.line.id === 'new-haven-providence')!
    const nhp = crossingsOf(nhpLine.line.crossings)
    expect(nhp.filter((c) => c.kind === 'level').length).toBeGreaterThanOrEqual(10)
    expect(nhp.some((c) => c.kind === 'level' && Math.abs(c.points[c.mid].past - gamePast(nhpLine, 81791)) < 25)).toBe(true)

    const pbLine = surveyedLines().find((l) => l.line.id === 'providence-boston')!
    const pb = crossingsOf(pbLine.line.crossings)
    expect(pb.some((c) => c.kind === 'under' && Math.abs(c.points[c.mid].past - gamePast(pbLine, 8107)) < 25)).toBe(true)
    expect(pb.some((c) => c.kind === 'under' && Math.abs(c.points[c.mid].past - gamePast(pbLine, 45324)) < 25)).toBe(true)
    expect(pb.some((c) => c.kind === 'over' && Math.abs(c.points[c.mid].past - gamePast(pbLine, 64011)) < 25)).toBe(true)

    const pnh = crossingsOf(MEASURED_LINES.find((l) => l.id === 'penn-new-haven')!.crossings)
    expect(pnh.filter((c) => c.kind === 'over').length).toBeGreaterThanOrEqual(134)
    expect(pnh.filter((c) => c.kind === 'under').length).toBeGreaterThanOrEqual(170)
    // New Haven approach crossings (110–118.6 km)
    expect(pnh.some((c) => c.kind === 'over' && c.points[c.mid].past > 118_000)).toBe(true)
    expect(pnh.some((c) => c.kind === 'under' && c.points[c.mid].past > 114_000)).toBe(true)
  })

  it('builds US MUTCD grade crossing hardware flush with the deck panels and clear of the tracks', () => {
    const level = decodeCrossings(COAST_CROSSINGS).find((c) => c.kind === 'level' && Math.abs(c.points[c.mid].past - 212986) < 20)!
    expect(level).toBeDefined()
    const acc = newAcc()
    buildCrossing(acc, level, [level], {
      world: (past, lat) => ({ x: lat, z: -past }),
      railY: () => 0,
      track2: () => TRACK2_M,
      ground: () => -0.2,
      anchor: { x: 0, y: 0, z: 0 },
      dryM: -Infinity,
      steelBridges: true,
      electrified: false
    })
    // Verify high crossbuck (> 3 m), twin red warning lamps (red tint near y = 2.0..2.5), and flush approach pavement meeting panel edge (-2.2 m & +6.4 m)
    let maxY = -Infinity, redLampVerts = 0, nearLeftEdge = false, nearRightEdge = false
    for (let i = 0; i < acc.pos.length; i += 3) {
      const x = acc.pos[i], y = acc.pos[i + 1]
      const vi = i / 3
      const r = acc.tint[vi * 4], g = acc.tint[vi * 4 + 1], b = acc.tint[vi * 4 + 2]
      maxY = Math.max(maxY, y)
      if (y > 1.8 && y < 2.6 && r > 0.65 && g < 0.25 && b < 0.25) redLampVerts++
      if (Math.abs(x - -2.2) < 0.25 && y < 0.05 && y > -0.2) nearLeftEdge = true
      if (Math.abs(x - (TRACK2_M + 2.2)) < 0.25 && y < 0.05 && y > -0.2) nearRightEdge = true
    }
    expect(maxY).toBeGreaterThan(3.4)
    expect(redLampVerts).toBeGreaterThanOrEqual(8)
    expect(nearLeftEdge).toBe(true)
    expect(nearRightEdge).toBe(true)
  })

  it('keeps the Dover station pad from dropping off a cliff beside the river bridge', () => {
    const route = new PortlandRoute()
    route.leg = 'north'
    const bank = portlandGeometry.toe - 110_642.87
    const ground = (offset: number) => {
      route.distance = bank + offset
      return route.stationSurface(SOUTH_S - route.distance, 40, 20, 20)
    }
    for (let m = 20; m <= 48; m += 2) {
      expect(Math.abs(ground(m + 6) - ground(m))).toBeLessThan(4)
    }
  })

  it('carves PortlandRoute stationSurface across the full width of Park Ave underpass', () => {
    registerPortlandCrossings('coast', COAST_CROSSINGS, toGame)
    const d = portlandGeometry.junction - 890.5
    const s = SOUTH_S - d
    const trackElev = portlandGeometry.coastPosition(d).y
    const route = new PortlandRoute()
    route.leg = 'west'
    route.distance = d
    for (const lat of [-18, -10, -4, 0, 4, 10, 18]) {
      const groundY = route.stationSurface(s, lat, trackElev, trackElev - 1.5)
      expect(groundY, `Park Ave terrain at lat=${lat} must stay below rail bridge`).toBeLessThan(trackElev - 4.2)
    }
  })

  it('keeps long sloped viaduct abutments and piers below the local rail grade', async () => {
    await loadScapes()
    const pbLine = surveyedLines().find((l) => l.line.id === 'providence-boston')!
    const pb = crossingsOf(pbLine.line.crossings)
    const neponset = pb.find((c) => c.kind === 'under' && Math.abs(c.points[c.mid].past - gamePast(pbLine, 45324)) < 25)!
    expect(neponset).toBeDefined()
    const midPast = neponset.points[neponset.mid].past
    const railYAt = (past: number) => -(past - midPast) * 0.015 // steep 1.5% downhill slope across a 200 m viaduct
    const acc = newAcc()
    buildCrossing(acc, neponset, pb, {
      world: (past, lat) => ({ x: lat, z: -past }),
      railY: railYAt,
      track2: () => TRACK2_M,
      ground: () => -10,
      anchor: { x: 0, y: 0, z: 0 },
      dryM: -Infinity,
      steelBridges: true
    })
    for (let i = 0; i < acc.pos.length; i += 3) {
      const x = acc.pos[i], y = acc.pos[i + 1], past = -acc.pos[i + 2]
      if (Math.min(Math.abs(x), Math.abs(x - TRACK2_M)) < CAR_HALF_M) {
        expect(y, `viaduct vertex at past=${past.toFixed(1)} must stay below local railY`).toBeLessThan(railYAt(past) - 0.5)
      }
    }

    const withBridge = newAcc()
    buildCrossing(withBridge, neponset, [neponset], {
      world: (past, lat) => ({ x: lat, z: -past }),
      railY: railYAt,
      track2: () => TRACK2_M,
      ground: () => -10,
      anchor: { x: 0, y: 0, z: 0 },
      dryM: -Infinity,
      steelBridges: true
    })
    const suppressed = newAcc()
    buildCrossing(suppressed, neponset, [neponset], {
      world: (past, lat) => ({ x: lat, z: -past }),
      railY: railYAt,
      track2: () => TRACK2_M,
      ground: () => -10,
      anchor: { x: 0, y: 0, z: 0 },
      dryM: -Infinity,
      steelBridges: true,
      skipLineBridge: true
    })
    expect(suppressed.pos.length).toBeLessThan(withBridge.pos.length)
  })
})
