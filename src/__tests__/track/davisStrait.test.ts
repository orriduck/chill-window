import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three/webgpu'
import { GlobalClimateClock } from '../../atmosphere/GlobalClimateClock'
import { GLOBAL_LEGS, GLOBAL_LOOP_LENGTH_M, sampleGlobalLocation } from '../../world/GlobalRailNetwork'
import { sampleBorderCrossingAtS } from '../../world/borderCrossing'
import { isStationOpen } from '../../world/openStations'
import { crossingMatrices, vaultCollar } from '../../world/polar/DavisCrossing'
import { DAVIS_DIVE_PLAN, ISLAND, VAULT, davisHalfBore } from '../../world/polar/davisDesign'
import { stationPanoramaShapes } from '../../world/stations/StationPanorama'
import { decodeStationKitTerrain } from '../../world/stations/stationKits'
import { computeTunnelStyle, evaluateElevation, evaluateTrack2LateralOffset, WorldSpline } from '../../world/WorldSpline'

const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'qikiqtarjuaq')!
const seam = 275986
const map = (m: number) => crossingMatrices(new WorldSpline(leg.startS + m), leg.startS, m)
const at = (frame: Matrix4, x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(frame)

it('keeps the customs and elevated platforms open, level and aligned with both tracks', () => {
  for (const [index, s, y] of [[leg.fromStationIndex, leg.startS, 12], [leg.toStationIndex, leg.endS, 26]]) {
    expect(isStationOpen(index)).toBe(true)
    for (const d of [-196, -94, 0, 8]) {
      expect(evaluateElevation(s + d)).toBe(y)
      expect(evaluateTrack2LateralOffset(s + d)).toBeCloseTo(4.2)
    }
  }
  const west = map(0), east = map(leg.lengthM)
  expect(at(west.get('customs')![0], 0, 0, -102).distanceTo(at(west.get('fence')![0], 0, 0, 0))).toBeLessThan(0.01)
  expect(at(east.get('station')![0], 0, 0, -108).distanceTo(at(east.get('span')![0], 0, 0, 12))).toBeLessThan(0.01)
  expect(at(east.get('lot')![0], 9.9, -9.94, 20.76).y).toBeCloseTo(16.06)
})

it('changes country and opens the breaker at the silver joint between the two glazes in either direction', () => {
  for (const s of [leg.startS + seam, leg.startS + seam + GLOBAL_LOOP_LENGTH_M]) {
    expect(sampleGlobalLocation(s - 1)).toMatchObject({ activeCountry: 'Canada', ianaTimeZone: 'America/Iqaluit' })
    const here = sampleGlobalLocation(s)
    expect(here).toMatchObject({ activeCountry: 'Greenland', ianaTimeZone: 'America/Nuuk' })
    expect(here.lat).toBeCloseTo(67.35866667, 6)
    expect(here.lon).toBeCloseTo(-57.87252778, 6)
    for (const dir of [1, -1] as const) {
      expect(sampleBorderCrossingAtS(s - dir * 121, dir).powerFactor).toBe(1)
      expect(sampleBorderCrossingAtS(s, dir).powerFactor).toBe(0)
      expect(sampleBorderCrossingAtS(s + dir * 121, dir).powerFactor).toBe(1)
    }
  }
  const parts = map(seam), ring = parts.get('seam')![0]
  for (const [part, end] of [['maple', 12], ['sun', -12]] as const) {
    expect(at(ring, 0, 0, end).distanceTo(at(parts.get(part)![0], 0, 0, -end / 4))).toBeLessThan(0.002)
  }
})

it('dives early after brief coastal bridges, meets both curved island decks, and keeps the bore under the sea', () => {
  expect(DAVIS_DIVE_PLAN.westTipM).toBe(10_000)
  expect(DAVIS_DIVE_PLAN.westPortalM).toBe(11_260)
  expect(leg.tunnelRangeInLeg).toEqual([DAVIS_DIVE_PLAN.westPortalM, DAVIS_DIVE_PLAN.eastPortalM])
  expect(leg.lengthM - DAVIS_DIVE_PLAN.eastPortalM).toBeLessThan(12_000)

  for (const side of [-1, 1]) {
    const halfBore = davisHalfBore(side)
    const tip = seam + side * (halfBore + ISLAND)
    const line = new WorldSpline(leg.startS + tip)
    const island = crossingMatrices(line, leg.startS, tip).get('island')![0]
    let worst = 0
    for (let run = 0; run <= 780; run += 2) {
      const m = tip - side * run * 2.5
      const p = line.sampleLocal(leg.startS + m)
      const target = p.pos.clone().addScaledVector(p.flatRight, 2.1)
      const f = run < 60 ? run * run / 120 : run > 720 ? 720 - (780 - run) ** 2 / 120 : run - 30
      const centre = at(island, -12 * Math.cos(Math.PI * run / 780), 16.63 - 0.035 * f, 390 - run)
      worst = Math.max(worst, centre.distanceTo(target))
    }
    expect(worst).toBeLessThan(0.25)
  }
  let grade = 0
  for (let m = 0; m < leg.lengthM; m += 20) {
    const s = leg.startS + m
    grade = Math.max(grade, Math.abs(evaluateElevation(s + 20) - evaluateElevation(s)) / 20)
  }
  for (const mouth of [DAVIS_DIVE_PLAN.westMouthM, DAVIS_DIVE_PLAN.eastMouthM]) {
    for (let m = mouth - 2500; m <= mouth + 2500; m += 4) {
      const s = leg.startS + m
      grade = Math.max(grade, Math.abs(evaluateElevation(s + 4) - evaluateElevation(s)) / 4)
    }
  }
  for (const m of [DAVIS_DIVE_PLAN.westMouthM + 50, DAVIS_DIVE_PLAN.westMouthM + 10_000, seam, DAVIS_DIVE_PLAN.eastMouthM - 10_000, DAVIS_DIVE_PLAN.eastMouthM - 50]) {
    const s = leg.startS + m
    expect(computeTunnelStyle(s)).toBe('subsea')
    expect(evaluateElevation(s)).toBeLessThan(-8.5)
  }
  expect(evaluateElevation(leg.startS + seam)).toBeCloseTo(-80.57, 2)
  expect(DAVIS_DIVE_PLAN.westMouthM - DAVIS_DIVE_PLAN.westPortalM).toBe(VAULT)
  expect(grade).toBeLessThan(0.01401)
})

it('seals both vault crowns without cutting into either train envelope', () => {
  const collar = new Mesh(vaultCollar(), new MeshBasicMaterial({ side: DoubleSide }))
  for (const side of [-1, 1]) {
    const mouth = seam + side * davisHalfBore(side)
    const frame = map(mouth).get('collar')![0]
    const through = (x: number, height: number) => {
      const start = at(frame, x, height, side * 2)
      const end = at(frame, x, height, -side * 2)
      return new Raycaster(start, end.sub(start).normalize()).intersectObject(collar).length
    }
    collar.matrixAutoUpdate = false
    collar.matrixWorld.copy(frame)
    for (const x of [-3.72, 3.72]) expect(through(x, 5.6 + 0.58)).toBe(0)
    expect(through(0, 8.3)).toBeGreaterThan(0)
    expect(through(6.5, 3)).toBeGreaterThan(0)
  }
  collar.geometry.dispose()
  collar.material.dispose()
})

it('retains ground snow through the Arctic corridor on a clear July day', () => {
  const clock = new GlobalClimateClock({ initialWeather: 'clear', clockProvider: () => Date.UTC(2026, 6, 1, 16) })
  const arctic = GLOBAL_LEGS.slice(GLOBAL_LEGS.findIndex(l => l.fromStationId === 'kangirsuk'), leg.index + 1)
  for (const s of [...arctic.map(l => l.startS), leg.endS, leg.startS + GLOBAL_LOOP_LENGTH_M]) {
    const snapshot = clock.step(0, sampleGlobalLocation(s))
    expect(snapshot.seasonSnow).toBeGreaterThan(0.35)
    expect(snapshot.season.grassDormant).toBe(1)
  }
})

it('ray-marches a smooth Qikiqtarjuaq horizon without isolated conical DEM spires', () => {
  const kit = JSON.parse(readFileSync('public/stations/qikiqtarjuaq.json', 'utf8'))
  const dem = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/qikiqtarjuaq.terrain.json', 'utf8')))
  const data = stationPanoramaShapes(kit, { fx: 0, fz: 1, lx: -1, lz: 0, travelBearingDeg: kit.travelBearingDeg ?? 0 }, dem)
  const stepCols = Math.round(data.terrain.length / 180)
  let maxBinJump = 0
  for (let i = 0; i < data.terrain.length; i += stepCols) {
    const next = (i + stepCols) % data.terrain.length
    maxBinJump = Math.max(maxBinJump, Math.abs(data.terrain[next] - data.terrain[i]))
  }
  expect(maxBinJump).toBeLessThan(1.5)
})
