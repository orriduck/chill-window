import { describe, expect, it } from 'vitest'
import { StationMotion } from '../../stations/StationMotion'
import {
  GLOBAL_LEGS,
  STATION_STOP_START_SEC,
  STATION_ZONE_INNER_M,
  STATION_ZONE_KMH,
  STATION_ZONE_OUTER_M,
  getStationStopS,
  legRunSeconds,
  stationZoneCapKmh
} from '../../world/GlobalRailNetwork'

function runLeg(stationIndex: number, dt: number) {
  const m = new StationMotion(0)
  m.startAtStationDwell(stationIndex, 0.05)
  const from = getStationStopS(stationIndex)
  const to = getStationStopS(stationIndex + 1)
  const samples: { s: number; v: number }[] = []
  let t = 0
  let worstAccel = 0
  let prev = 0
  while (t < 20_000) {
    const ev = m.step(dt)
    t += dt
    if (!ev.arrivedAtStation) worstAccel = Math.max(worstAccel, Math.abs(m.speedMs - prev) / dt)
    prev = m.speedMs
    samples.push({ s: m.s, v: m.speedMs * 3.6 })
    if (ev.arrivedAtStation) break
  }
  return { from, to, samples, t, worstAccel }
}

describe('station speed zone', () => {
  it('blends smoothly from line speed to 60 km/h between 10 km and 5 km of every stop', () => {
    expect(stationZoneCapKmh(400, 80_000)).toBeCloseTo(STATION_ZONE_KMH, 6)
    expect(stationZoneCapKmh(STATION_ZONE_INNER_M, 80_000)).toBeCloseTo(STATION_ZONE_KMH, 6)
    expect(stationZoneCapKmh(STATION_ZONE_OUTER_M, 80_000)).toBeGreaterThan(199)
    let prev = stationZoneCapKmh(0, 80_000)
    for (let d = 50; d <= 12_000; d += 50) {
      const v = stationZoneCapKmh(d, 80_000)
      expect(v).toBeGreaterThanOrEqual(prev - 1e-9)
      expect(v - prev).toBeLessThan(2.2)
      prev = v
    }
  })

  it('runs a whole leg at 60 km/h near both stops with no speed jumps, and the timetable matches the run', () => {
    const idx = GLOBAL_LEGS.findIndex((l) => l.lengthM > 60_000 && l.lengthM < 140_000)
    const { from, to, samples, t, worstAccel } = runLeg(idx + 1, 1 / 45)
    expect(worstAccel).toBeLessThan(1.25)
    const at = (pred: (s: number) => boolean) => samples.filter((p) => pred(p.s)).map((p) => p.v)
    const leaving = at((s) => s - from > 400 && s - from < STATION_ZONE_INNER_M)
    const arriving = at((s) => to - s > 1_700 && to - s < STATION_ZONE_INNER_M)
    expect(Math.max(...leaving)).toBeLessThan(STATION_ZONE_KMH + 4)
    expect(Math.min(...leaving.slice(leaving.length >> 1))).toBeGreaterThan(STATION_ZONE_KMH - 3)
    expect(Math.max(...arriving)).toBeLessThan(STATION_ZONE_KMH + 3)
    expect(Math.min(...arriving)).toBeGreaterThan(STATION_ZONE_KMH - 4)
    const open = at((s) => s - from > STATION_ZONE_OUTER_M + 2_000 && to - s > STATION_ZONE_OUTER_M + 3_000)
    expect(open.reduce((a, b) => a + b, 0) / open.length).toBeGreaterThan(160)
    const leg = GLOBAL_LEGS[idx]
    const estimateSec = legRunSeconds(leg.lengthM, 0, leg.lengthM, 180) + STATION_STOP_START_SEC
    expect(Math.abs(t - estimateSec) / t).toBeLessThan(0.1)
    expect(leg.estimatedMinutes).toBe(Math.round(estimateSec / 60))
  }, 60_000)
})
