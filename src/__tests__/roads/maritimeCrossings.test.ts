import { expect, it } from 'vitest'
import { loadScapes } from '../../world/legScape'
import { buildCrossing } from '../../world/stations/legCrossings'
import { newAcc, ROAD_MARK_CODE } from '../../world/stations/StationKitGeometry'
import { CROSSINGS as JACKMAN } from '../../generated/lines/jackman-me-saint-georges-qc/crossings'
import { CROSSINGS } from '../../generated/lines/waterville-me-jackman-me/crossings'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { WorldSpline } from '../../world/WorldSpline'
import { decodeCrossings } from '../../world/crossings'

it('keeps the six Bingham residential streets across the line without a cliff at the rails', () => {
  const crossings = decodeCrossings(CROSSINGS).filter(c => c.kind === 'level')
  // Owens, Rollins, Sidney, Meadow, Murray and West, in survey metres.
  for (const at of [65298, 65502, 65592, 65708, 65824, 65925]) {
    const road = crossings.find(c => Math.abs(c.points[c.mid].past - at) < 2)
    expect(road, `missing road at ${at} m`).toBeDefined()
    const points = road!.points
    expect(Math.min(...points.map(p => p.lat))).toBeLessThan(-10)
    expect(Math.max(...points.map(p => p.lat))).toBeGreaterThan(14)
    expect(points[road!.mid].h).toBe(0)
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]
      // Allow a decimetre of vertical and half a metre of horizontal rounding.
      expect(Math.abs(b.h - a.h)).toBeLessThanOrEqual(.10 * (b.run - a.run + .5) + .1)
    }
  }
})

it('carries Pierce Hill and Wallingford roads across the rail gap between their mapped approaches', () => {
  const roads = decodeCrossings(CROSSINGS)
  for (const at of [69320, 108408]) {
    const crossing = roads.find(c => c.kind === 'level' && Math.abs(c.points[c.mid].past - at) < 1)
    expect(crossing, `missing crossing at ${at} m`).toBeDefined()
    const { points, mid } = crossing!
    expect(points[mid].h).toBe(0)
    const ends = [points[0].lat, points.at(-1)!.lat]
    expect(Math.min(...ends)).toBeLessThan(-11)
    expect(Math.max(...ends)).toBeGreaterThan(14)
  }
})

it('keeps Water Street and the bend in Whitcomb Lane connected across both tracks', () => {
  const roads = decodeCrossings(CROSSINGS)
  for (const [m, left, right] of [[28847, -39, 39], [71600, -55, 23]]) {
    const crossing = roads.find(c => c.kind === 'level' && Math.abs(c.points[c.mid].past - m) < 1)
    expect(crossing, `missing crossing at ${m} m`).toBeDefined()
    const { points, mid } = crossing!
    expect(points[0].lat).toBeLessThanOrEqual(left)
    expect(points.at(-1)!.lat).toBeGreaterThanOrEqual(right)
    expect(points[mid].h).toBe(0)
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]
      expect(Math.abs(a.h - b.h)).toBeLessThanOrEqual(0.1 * (b.run - a.run) + 0.1)
    }
  }
})

it('joins both Main Street approaches across the double track leaving Jackman', () => {
  const road = decodeCrossings(JACKMAN).find(c => c.kind === 'level' && Math.abs(c.points[c.mid].past - 452) < 2)
  expect(road?.cls).toBe(1)
  expect(road!.points[0].lat).toBeLessThan(-15)
  expect(road!.points.at(-1)!.lat).toBeGreaterThan(15)

  // Both ends must have room to return to the street before the join.
  const { points, lo, hi } = road!
  expect(points[lo].run).toBeGreaterThanOrEqual(8)
  expect(points.at(-1)!.run - points[hi].run).toBeGreaterThanOrEqual(8)

  // Compare with the mapped Main Street segment in the straight station
  // frame. The departure spline has already turned by the crossing.
  const stop = getStationStopS(getStationIndexById('jackman-me'))
  const spline = new WorldSpline(stop)
  const origin = spline.sampleLocal(stop)
  const forward = origin.tangent.clone().setY(0).normalize()
  for (const p of road!.points) {
    const q = spline.sampleLocal(stop + p.past)
    const offset = q.worldPos.clone().addScaledVector(q.flatLeft, -p.lat).sub(origin.worldPos)
    const left = offset.dot(origin.flatLeft)
    const street = 454.6 - (left - 29.8) * (454.6 - 386.1) / (230.4 - 29.8)
    // The crossing format quantizes each horizontal coordinate to 0.5 m.
    expect(Math.abs(offset.dot(forward) - street)).toBeLessThan(.5)
    expect(p.h).toBe(0)
  }
})

it('continues the Jackman double yellow and both asphalt edges from the cut station mesh', async () => {
  await loadScapes()
  const road = decodeCrossings(JACKMAN).find(c => c.kind === 'level' && Math.abs(c.points[c.mid].past - 452) < 2)!
  const stop = getStationStopS(getStationIndexById('jackman-me'))
  const spline = new WorldSpline(stop), origin = spline.sampleLocal(stop)
  const forward = origin.tangent.clone().setY(0).normalize()
  const acc = newAcc()
  buildCrossing(acc, road, [road], {
    anchor: origin.worldPos, track2: () => 4.2, ground: () => origin.worldPos.y - .4, dryM: -Infinity,
    world: (past, lat) => {
      const q = spline.sampleLocal(stop + past)
      return q.worldPos.clone().addScaledVector(q.flatLeft, -lat)
    },
    railY: past => spline.sampleLocal(stop + past).worldPos.y
  })

  // Measured in the station frame from Jackman's decoded roads_near mesh.
  // The paint shader uses metres across the street and along it.
  const pavement = []
  for (let i = 0; i < acc.pos.length / 3; i++) {
    if (acc.tint[4 * i + 3] * 255 !== ROAD_MARK_CODE + 1) continue
    const p = origin.worldPos.clone().fromArray(acc.pos, 3 * i)
    const offset = acc.span[2 * i], run = acc.span[2 * i + 1]
    const t = (run - 56.8) / (85.2 - 56.8)
    expect(Math.abs(p.dot(origin.flatLeft) - (79.312 - 26.956 * t + offset * 1.042 / 3.3))).toBeLessThan(.025)
    expect(Math.abs(p.dot(forward) - (438.1495 + 8.9725 * t + offset * 3.1365 / 3.3))).toBeLessThan(.025)
    pavement.push({ run, offset, y: p.y })
  }
  for (const [run, y] of [[56.8, .1655], [85.2, -.1892]]) {
    for (const edge of [-3.3, 3.3]) {
      expect(pavement.some(p => Math.abs(p.run - run) < .025 && Math.abs(p.offset - edge) < .01 && Math.abs(p.y - y) < .01)).toBe(true)
    }
  }
})
