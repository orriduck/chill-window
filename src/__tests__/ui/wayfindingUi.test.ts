import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AtlasTimetable, filterTimetableRows } from '../../ui/AtlasTimetable'
import { StandbyOverlay, type StandbyOverlayProps } from '../../ui/StandbyOverlay'
import { formatClock24, formatSolariEta } from '../../ui/nordicFormat'
import { GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'

const standby: StandbyOverlayProps = {
  visible: true, timeOfDay: 22.5, localZoneLabel: 'CET', currentCountry: 'Switzerland', currentRegionId: 'alps',
  stationPhase: 'cruising', stationHold: false, dwellRemainingSec: 13, nextStationName: 'Sargans',
  nextStationDistanceM: 22_000, nextStationEtaSec: 840, currentStationName: null,
  audioMuted: false, backgroundAudioEnabled: true, onToggleBackgroundAudio: () => {}, onResume: () => {}
}

describe('24-hour civil time', () => {
  it('displays every exact civil minute without floating-point underflow', () => {
    for (let hour = 0; hour < 24; hour++) {
      for (let minute = 0; minute < 60; minute++) {
        expect(formatClock24(hour + minute / 60)).toBe(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`)
      }
    }
  })

  it('wraps midnight and retains the previous minute before its boundary', () => {
    expect(formatClock24(24 + 1 / 60)).toBe('00:01')
    expect(formatClock24(-1 / 60)).toBe('23:59')
    expect(formatClock24(1 / 60 - 0.001 / 3600)).toBe('00:00')
    const html = renderToStaticMarkup(React.createElement(StandbyOverlay, { ...standby, timeOfDay: 1 / 60 }))
    expect(html).toContain('00:01')
  })
})

describe('wayfinding station directory', () => {
  it('names the open departure from Providence and the return from La Malbaie', () => {
    const providence = GLOBAL_STATIONS.findIndex(st => st.id === 'providence')
    const html = renderToStaticMarkup(React.createElement(AtlasTimetable, {
      highlightedIndex: providence, selectedIndex: providence, stationPhase: 'dwelling', visitedSet: new Set<string>()
    }))
    const row = (id: string) => html.match(new RegExp(`<button[^>]*data-station-row="${id}"[\\s\\S]*?</button>`))?.[0]
    expect(row('providence')).toContain('To Boston South Station')
    expect(row('providence')).not.toContain('End of route')
    expect(row('brunswick')).toContain('To Waterville')
    expect(row('saint-georges-qc')).toContain('To Québec City')
    expect(row('quebec-city')).toContain('To La Malbaie')
    expect(row('la-malbaie')).toContain('To Tadoussac')
    expect(row('sept-iles')).toContain('To Oreway')
    expect(row('oreway')).toContain('To Emeril Junction')
    expect(row('emeril-junction')).toContain('To Menihek')
    expect(row('menihek')).toContain('To Schefferville')
    expect(row('schefferville')).toContain('To Kuujjuaq')
    expect(row('kuujjuaq')).toContain('To Kangirsuk')
    expect(row('sisimiut')).toContain('To Kangerlussuaq')
    expect(row('tasiilaq')).toContain('Back to Skjoldungen')
  })

  it('finds countries and local names, ignoring accents and case without changing route order', () => {
    const zurich = filterTimetableRows(' ZURICH ')
    expect(zurich.map(({ st }) => st.id)).toContain('zurich-hb')
    const swiss = filterTimetableRows('Switzerland')
    expect(swiss.length).toBeGreaterThan(1)
    expect(swiss.every(({ st }) => st.country.includes('Switzerland'))).toBe(true)
    expect(filterTimetableRows('not-a-station-xyz')).toEqual([])
    const local = GLOBAL_STATIONS.find((st) => st.localName !== st.name && /[^\x00-\x7F]/.test(st.localName))!
    expect(filterTimetableRows(local.localName).some(({ st }) => st.id === local.id)).toBe(true)
    expect(filterTimetableRows('').map(({ st }) => st.index)).toEqual(GLOBAL_STATIONS.map((st) => st.index))
  })
})

describe('standby presentation and telemetry', () => {
  it('shows local time, country and a labelled ETA, and distinguishes departure and hold', () => {
    const html = renderToStaticMarkup(React.createElement(StandbyOverlay, standby))
    expect(html).toContain('22:30')
    expect(html).toContain('Switzerland')
    expect(html).toContain('Next station')
    expect(html).toContain('aria-label="ETA ')
    expect(html).toContain('aria-label="Local time 22:30')
    expect(html).toContain('aria-modal="true"')
    expect(html).toContain('aria-label="Background audio: On')
    const dwelling = renderToStaticMarkup(React.createElement(StandbyOverlay, { ...standby, stationPhase: 'dwelling', currentStationName: 'Zürich HB' }))
    expect(dwelling).toContain('Departs in')
    expect(dwelling).toContain('0:13')
    const held = renderToStaticMarkup(React.createElement(StandbyOverlay, { ...standby, stationPhase: 'dwelling', stationHold: true }))
    expect(held).toContain('At platform')
    expect(held).toContain('HOLD')
  })

  it('keeps the background sound preference On while making a muted ride explicit', () => {
    const html = renderToStaticMarkup(React.createElement(StandbyOverlay, { ...standby, audioMuted: true }))
    expect(html).toContain('aria-label="Background audio: On')
    expect(html).toContain('title="Background audio: On (sound muted)"')
    expect(html).not.toContain('>Ride muted<')
    expect(html).toContain('aria-pressed="true"')
    expect(renderToStaticMarkup(React.createElement(StandbyOverlay, { ...standby, visible: false }))).toBe('')
  })
})

describe('journey ETA', () => {
  it('formats ETA and held-platform status', () => {
    expect(
      formatSolariEta({
        phase: 'cruising',
        hold: false,
        dwellRemainingSec: 0,
        nextStationName: 'Sargans',
        nextStationDistanceM: 12_000,
        nextStationEtaSec: 18 * 60,
        currentStationName: null
      })
    ).toEqual({ name: 'Sargans', eta: 'ETA 18m', atStation: false })

    expect(
      formatSolariEta({
        phase: 'cruising',
        hold: false,
        dwellRemainingSec: 0,
        nextStationName: 'Innsbruck Hbf',
        nextStationDistanceM: 90_000,
        nextStationEtaSec: 74 * 60,
        currentStationName: null
      })
    ).toEqual({ name: 'Innsbruck Hbf', eta: 'ETA 1h 14m', atStation: false })

    expect(
      formatSolariEta({
        phase: 'dwelling',
        hold: true,
        dwellRemainingSec: 12,
        nextStationName: 'Zürich HB',
        nextStationDistanceM: 0,
        nextStationEtaSec: 0,
        currentStationName: 'Zürich HB'
      })
    ).toEqual({ name: 'Zürich HB', eta: 'Held', atStation: true })
  })
})


it.each([-1, 1] as const)('keeps the selected timetable departure consistent with direction %s', selectedHeading => {
  const stationIndex = GLOBAL_STATIONS.findIndex(st => st.id === 'sargans')
  const html = renderToStaticMarkup(React.createElement(AtlasTimetable, {
    highlightedIndex: 0, selectedIndex: stationIndex, selectedHeading,
    stationPhase: 'dwelling', visitedSet: new Set<string>()
  }))
  const row = html.match(/data-station-row="sargans"[\s\S]*?<\/button>/)![0]
  expect(row).toContain(selectedHeading === -1 ? 'Back to Zürich HB' : 'To Innsbruck Hbf')
  expect(row).not.toContain(selectedHeading === -1 ? 'To Innsbruck Hbf' : 'Back to Zürich HB')
})
