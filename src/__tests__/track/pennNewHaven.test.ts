import { beforeAll, describe, expect, it } from 'vitest'
import { GLOBAL_LEGS, GLOBAL_STATIONS, LEG_GRID_M, getStationStopS, sampleGlobalLocation, sceneryS } from '../../world/GlobalRailNetwork'
import { isRideOpen, isStationOpen, sectionAhead } from '../../world/openStations'
import { gamePast, surveyPast, surveyedLines } from '../../world/surveyedRail'
import { applyLegScape, legLakeOverStop, legScapeCover, loadScapes } from '../../world/legScape'
import { riverSpot } from '../../world/rivers'
import { evaluateElevation, isSurveyedCover, surveyedTunnelFactor } from '../../world/WorldSpline'

const denver = GLOBAL_STATIONS.findIndex((s) => s.id === 'denver-union')
const fortMorgan = GLOBAL_STATIONS.findIndex((s) => s.id === 'fort-morgan')
const mccook = GLOBAL_STATIONS.findIndex((s) => s.id === 'mccook')
const hastings = GLOBAL_STATIONS.findIndex((s) => s.id === 'hastings-ne')
const lincoln = GLOBAL_STATIONS.findIndex((s) => s.id === 'lincoln-ne')
const omaha = GLOBAL_STATIONS.findIndex((s) => s.id === 'omaha')
const osceola = GLOBAL_STATIONS.findIndex((s) => s.id === 'osceola')
const galesburg = GLOBAL_STATIONS.findIndex((s) => s.id === 'galesburg')
const chicago = GLOBAL_STATIONS.findIndex((s) => s.id === 'chicago-union')
const southBend = GLOBAL_STATIONS.findIndex((s) => s.id === 'south-bend')
const toledo = GLOBAL_STATIONS.findIndex((s) => s.id === 'toledo')
const cleveland = GLOBAL_STATIONS.findIndex((s) => s.id === 'cleveland')
const erie = GLOBAL_STATIONS.findIndex((s) => s.id === 'erie')
const buffalo = GLOBAL_STATIONS.findIndex((s) => s.id === 'buffalo-depew')
const rochester = GLOBAL_STATIONS.findIndex((s) => s.id === 'rochester')
const syracuse = GLOBAL_STATIONS.findIndex((s) => s.id === 'syracuse')
const albany = GLOBAL_STATIONS.findIndex((s) => s.id === 'albany-rensselaer')
const poughkeepsie = GLOBAL_STATIONS.findIndex((s) => s.id === 'poughkeepsie')
const penn = GLOBAL_STATIONS.findIndex((s) => s.id === 'new-york-penn')
const haven = GLOBAL_STATIONS.findIndex((s) => s.id === 'new-haven-union')
const providence = GLOBAL_STATIONS.findIndex((s) => s.id === 'providence')
const boston = GLOBAL_STATIONS.findIndex((s) => s.id === 'boston-south')
const portland = GLOBAL_STATIONS.findIndex((s) => s.id === 'portland-me')
const brunswick = GLOBAL_STATIONS.findIndex(s => s.id === 'brunswick')
const freeport = GLOBAL_STATIONS.findIndex(s => s.id === 'freeport')
const waterville = GLOBAL_STATIONS.findIndex(s => s.id === 'waterville-me')
const jackman = GLOBAL_STATIONS.findIndex(s => s.id === 'jackman-me')
const kuujjuaq = GLOBAL_STATIONS.findIndex(s => s.id === 'kuujjuaq')
const schefferville = GLOBAL_STATIONS.findIndex(s => s.id === 'schefferville')
const menihek = GLOBAL_STATIONS.findIndex(s => s.id === 'menihek')
const emeril = GLOBAL_STATIONS.findIndex(s => s.id === 'emeril-junction')
const oreway = GLOBAL_STATIONS.findIndex(s => s.id === 'oreway')
const septIles = GLOBAL_STATIONS.findIndex(s => s.id === 'sept-iles')
const portCartier = GLOBAL_STATIONS.findIndex(s => s.id === 'port-cartier')
const baieComeau = GLOBAL_STATIONS.findIndex(s => s.id === 'baie-comeau')
const tadoussac = GLOBAL_STATIONS.findIndex(s => s.id === 'tadoussac')
const malbaie = GLOBAL_STATIONS.findIndex(s => s.id === 'la-malbaie')
const quebec = GLOBAL_STATIONS.findIndex(s => s.id === 'quebec-city')
const saintGeorges = GLOBAL_STATIONS.findIndex(s => s.id === 'saint-georges-qc')
const stop = getStationStopS(penn + 1)

describe('Toledo to Providence via Cleveland, Erie, Buffalo-Depew, Rochester, Syracuse, Albany-Rensselaer, Poughkeepsie, Penn and New Haven', () => {
  beforeAll(loadScapes)
  it('offers both directions and keeps unfinished legs closed', () => {
    expect(sectionAhead(denver, 1)).toEqual([denver, fortMorgan, mccook, hastings, lincoln, omaha, osceola, galesburg, chicago, southBend, toledo, cleveland, erie, buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(fortMorgan, 1)).toEqual([fortMorgan, mccook, hastings, lincoln, omaha, osceola, galesburg, chicago, southBend, toledo, cleveland, erie, buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(mccook, 1)).toEqual([mccook, hastings, lincoln, omaha, osceola, galesburg, chicago, southBend, toledo, cleveland, erie, buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(hastings, 1)).toEqual([hastings, lincoln, omaha, osceola, galesburg, chicago, southBend, toledo, cleveland, erie, buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(lincoln, 1)).toEqual([lincoln, omaha, osceola, galesburg, chicago, southBend, toledo, cleveland, erie, buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(omaha, 1)).toEqual([omaha, osceola, galesburg, chicago, southBend, toledo, cleveland, erie, buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(osceola, 1)).toEqual([osceola, galesburg, chicago, southBend, toledo, cleveland, erie, buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(galesburg, 1)).toEqual([galesburg, chicago, southBend, toledo, cleveland, erie, buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(chicago, 1)).toEqual([chicago, southBend, toledo, cleveland, erie, buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(southBend, 1)).toEqual([southBend, toledo, cleveland, erie, buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(toledo, 1)).toEqual([toledo, cleveland, erie, buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(cleveland, 1)).toEqual([cleveland, erie, buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(erie, 1)).toEqual([erie, buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(buffalo, 1)).toEqual([buffalo, rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(rochester, 1)).toEqual([rochester, syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(syracuse, 1)).toEqual([syracuse, albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(albany, 1)).toEqual([albany, poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(poughkeepsie, 1)).toEqual([poughkeepsie, penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(penn, 1)).toEqual([penn, haven, providence, boston, portland, freeport, brunswick, waterville, jackman, saintGeorges, quebec, malbaie, tadoussac, baieComeau, portCartier, septIles, oreway, emeril, menihek, schefferville, kuujjuaq])
    expect(sectionAhead(haven, -1)).toEqual([haven, penn, poughkeepsie, albany, syracuse, rochester, buffalo, erie, cleveland, toledo, southBend, chicago, galesburg, osceola, omaha, lincoln, hastings, mccook, fortMorgan, denver])
    expect(isStationOpen(denver - 1)).toBe(false)
    expect(sectionAhead(providence, -1)).toEqual([providence, haven, penn, poughkeepsie, albany, syracuse, rochester, buffalo, erie, cleveland, toledo, southBend, chicago, galesburg, osceola, omaha, lincoln, hastings, mccook, fortMorgan, denver])
    expect(sectionAhead(portland, -1)).toEqual([portland, boston, providence, haven, penn, poughkeepsie, albany, syracuse, rochester, buffalo, erie, cleveland, toledo, southBend, chicago, galesburg, osceola, omaha, lincoln, hastings, mccook, fortMorgan, denver])
    expect(sectionAhead(freeport, -1)).toEqual([freeport, portland, boston, providence, haven, penn, poughkeepsie, albany, syracuse, rochester, buffalo, erie, cleveland, toledo, southBend, chicago, galesburg, osceola, omaha, lincoln, hastings, mccook, fortMorgan, denver])
    expect(sectionAhead(brunswick, -1)).toEqual([brunswick, freeport, portland, boston, providence, haven, penn, poughkeepsie, albany, syracuse, rochester, buffalo, erie, cleveland, toledo, southBend, chicago, galesburg, osceola, omaha, lincoln, hastings, mccook, fortMorgan, denver])
    expect(sectionAhead(waterville, -1)).toEqual([waterville, brunswick, freeport, portland, boston, providence, haven, penn, poughkeepsie, albany, syracuse, rochester, buffalo, erie, cleveland, toledo, southBend, chicago, galesburg, osceola, omaha, lincoln, hastings, mccook, fortMorgan, denver])
    expect(sectionAhead(jackman, -1)).toEqual([jackman, waterville, brunswick, freeport, portland, boston, providence, haven, penn, poughkeepsie, albany, syracuse, rochester, buffalo, erie, cleveland, toledo, southBend, chicago, galesburg, osceola, omaha, lincoln, hastings, mccook, fortMorgan, denver])
    expect(sectionAhead(quebec, -1)).toEqual([quebec, saintGeorges, jackman, waterville, brunswick, freeport, portland, boston, providence, haven, penn, poughkeepsie, albany, syracuse, rochester, buffalo, erie, cleveland, toledo, southBend, chicago, galesburg, osceola, omaha, lincoln, hastings, mccook, fortMorgan, denver])
    expect(isStationOpen(kuujjuaq + 1)).toBe(false)
    expect(isRideOpen(getStationStopS(toledo + 1) + 40_000)).toBe(true)
    expect(isRideOpen(getStationStopS(cleveland + 1) + 40_000)).toBe(true)
    expect(isRideOpen(getStationStopS(erie + 1) + 40_000)).toBe(true)
    expect(isRideOpen(getStationStopS(buffalo + 1) + 40_000)).toBe(true)
    expect(isRideOpen(getStationStopS(rochester + 1) + 40_000)).toBe(true)
    expect(isRideOpen(getStationStopS(syracuse + 1) + 40_000)).toBe(true)
    expect(isRideOpen(getStationStopS(albany + 1) + 40_000)).toBe(true)
    expect(isRideOpen(getStationStopS(poughkeepsie + 1) + 40_000)).toBe(true)
    expect(isRideOpen(stop + 40_000)).toBe(true)
    expect(isRideOpen(getStationStopS(haven + 1) + 1_000)).toBe(true)
    expect(isRideOpen(getStationStopS(boston + 1) + 1_000)).toBe(true)
    expect(isRideOpen(getStationStopS(portland + 1) + 1_000)).toBe(true)
    expect(isRideOpen(getStationStopS(freeport + 1) + 1_000)).toBe(true)
    expect(isRideOpen(getStationStopS(brunswick + 1) + 1_000)).toBe(true)
    expect(isRideOpen(getStationStopS(waterville + 1) + 1_000)).toBe(true)
    expect(isRideOpen(getStationStopS(jackman + 1) + 1_000)).toBe(true)
    expect(isRideOpen(getStationStopS(quebec + 1) + 1_000)).toBe(true)
    expect(isRideOpen(getStationStopS(malbaie + 1) + 1_000)).toBe(true)
    expect(isRideOpen(getStationStopS(emeril + 1) + 1_000)).toBe(true)
    expect(isRideOpen(getStationStopS(menihek + 1) + 1_000)).toBe(true)
    expect(isRideOpen(getStationStopS(schefferville + 1) + 1_000)).toBe(true)
    expect(isRideOpen(getStationStopS(kuujjuaq + 1) + 1_000)).toBe(false)
  })

  it('keeps survey distances without shortening the Boston approach', async () => {
    await loadScapes()
    for (const [from, survey] of [['toledo', 172_021], ['cleveland', 152_302], ['erie', 149_106], ['buffalo-depew', 97_907], ['rochester', 128_413], ['syracuse', 240_204], ['albany-rensselaer', 110_106], ['poughkeepsie', 116_959], ['new-york-penn', 120_774], ['new-haven-union', 182_019]] as const) {
      const l = surveyedLines().find(({ line }) => line.from === from)!
      expect(l.line.legM).toBe(survey)
      expect(Math.abs(l.lengthM - survey)).toBeLessThanOrEqual(LEG_GRID_M / 2)
      expect(surveyPast(l, l.lengthM)).toBe(survey)
      expect(gamePast(l, survey)).toBeCloseTo(l.lengthM, 5)
      for (const m of [500, 55_500, 83_220, l.lengthM - 1]) {
        expect(gamePast(l, surveyPast(l, m))).toBeCloseTo(m, 5)
      }
      for (const d of [0, 500, 2_000]) {
        expect(sceneryS(l.stopS + d) - sceneryS(l.stopS)).toBe(d)
        expect(sceneryS(l.stopS + l.lengthM) - sceneryS(l.stopS + l.lengthM - d)).toBe(d)
      }
    }
    const onward = GLOBAL_LEGS[providence]
    expect(Math.abs(onward.lengthM - 69_942)).toBeLessThanOrEqual(LEG_GRID_M / 2)
  })

  it('places the riverbed below water on both sides at the four wide crossings and keeps the rails dry', async () => {
    await loadScapes()
    for (const [station, rivers] of [[penn, [11_563, 101_798]], [haven, [55_869, 83_539]]] as const) {
      const base = getStationStopS(station + 1)
      for (const m of rivers) {
        const s = base + gamePast(surveyedLines().find(l => l.stopS === base)!, m), relative = legLakeOverStop(s)
        expect(relative).toBeTypeOf('number')
        const water = evaluateElevation(base) + relative!, rail = evaluateElevation(s)
        expect(rail).toBeGreaterThan(water)
        for (const side of [-90, 90]) {
          expect(legScapeCover(s, side)?.lake).toBe(true)
          expect(applyLegScape(rail - 0.6, s, side, rail, 0, 0, 0)).toBeLessThan(water)
        }
      }
    }
    const nh = surveyedLines().find(l => l.line.from === 'new-haven-union')!
    const quay = nh.stopS + gamePast(nh, 81_792)
    expect(legScapeCover(quay, -90)?.lake).toBe(false)
    expect(legScapeCover(quay, 90)?.lake).toBe(true)
  })

  it('keeps dry land above each estuary and mapped water below its surface after smoothing', async () => {
    await loadScapes()
    for (const l of surveyedLines().filter(({ line }) => line.from === 'albany-rensselaer' || line.from === 'poughkeepsie' || line.from === 'new-york-penn' || line.from === 'new-haven-union')) {
      const { line, stopS } = l
      const { lakes, offsets, startM, stepM } = line.scape!
      for (const [a, b, over] of lakes) {
        const water = evaluateElevation(stopS) + over
        const errors: number[][] = []
        for (let m = startM; m <= b; m += stepM) {
          if (m < a) continue
          const s = stopS + gamePast(l, m), rail = evaluateElevation(s)
          if (rail <= water) errors.push([m, 0])
          for (const off of offsets) {
            if (off < 32 || off > 750) continue
            for (const side of [-off, off]) {
              if (riverSpot(s, side)) continue
              const ground = applyLegScape(rail - 0.6, s, side, rail, 0, 0, 0)
              if ((ground < water) !== legScapeCover(s, side)?.lake) errors.push([m, side])
            }
          }
        }
        expect(errors, line.id).toEqual([])
      }
    }
  })

  it('leaves the platforms to the station pack and the mapped bore to the line', () => {
    for (const m of [0, 120, 320]) expect(surveyedTunnelFactor(stop + m)).toBe(0)
    for (const m of [385, 705, 2_000, 3_980]) expect(isSurveyedCover(stop + m)).toBe(true)
    expect(surveyedTunnelFactor(stop + 4_030)).toBe(0)
  })

  it('transitions timezone cleanly between Mountain (-7) and Central (-6) across the fort-morgan-mccook leg', () => {
    const fmStop = getStationStopS(fortMorgan + 1)
    const mcStop = getStationStopS(mccook + 1)
    const westLoc = sampleGlobalLocation(fmStop + 10_000)
    const eastLoc = sampleGlobalLocation(mcStop - 10_000)
    expect(westLoc.activeCountry).toBe('USA')
    expect(eastLoc.activeCountry).toBe('USA')
    expect(westLoc.ianaTimeZone).toBe('America/Denver')
    expect(westLoc.timezoneOffsetHours).toBe(-7)
    expect(eastLoc.ianaTimeZone).toBe('America/Chicago')
    expect(eastLoc.timezoneOffsetHours).toBe(-6)
    expect(isRideOpen(fmStop + 40_000)).toBe(true)
  })
})
