import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AtlasTimetable, filterTimetableRows, timetableKeyIndex } from '../ui/AtlasTimetable'
import { GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { computeDitherColor } from '../ui/DitherBackground'
import { StandbyEntry } from '../ui/StandbyEntry'
import { StandbyOverlay, type StandbyOverlayProps } from '../ui/StandbyOverlay'
import { SolariBlock } from '../ui/SolariBar'
import { formatClock24 } from '../ui/nordicFormat'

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

  it('browses to route endpoints without wrapping or turning Enter/Space into navigation', () => {
    expect(timetableKeyIndex('ArrowUp', 0, 190)).toBe(0)
    expect(timetableKeyIndex('ArrowDown', 189, 190)).toBe(189)
    expect(timetableKeyIndex('End', 3, 190)).toBe(189)
    expect(timetableKeyIndex('Home', 189, 190)).toBe(0)
    expect(timetableKeyIndex('PageDown', 188, 190)).toBe(189)
    expect(timetableKeyIndex('Enter', 3, 190)).toBeNull()
    expect(timetableKeyIndex(' ', 3, 190)).toBeNull()
    expect(timetableKeyIndex('End', 0, 0)).toBeNull()
  })

  it('exposes native boarding buttons, a single tab stop and the correct current location', () => {
    const html = renderToStaticMarkup(React.createElement(AtlasTimetable, {
      highlightedIndex: 1, stationPhase: 'cruising', visitedSet: new Set(['zurich-hb'])
    }))
    expect((html.match(/data-station-row=/g) ?? []).length).toBe(GLOBAL_STATIONS.length)
    expect((html.match(/tabindex="0"/g) ?? []).length).toBe(1)
    expect((html.match(/aria-current="location"/g) ?? []).length).toBe(1)
    expect(html).toContain('type="search"')
    expect(html).toContain('From Basel SBB')
    expect(html).toContain('Next stop')
    expect(html).toContain('Visited')
  })
})

describe('standby presentation and telemetry', () => {
  it('omits the standby entry when the host has no pause hook', () => {
    expect(renderToStaticMarkup(React.createElement(StandbyEntry))).toBe('')
    expect(renderToStaticMarkup(React.createElement(StandbyEntry, { onEnter: () => {} }))).toContain('Standby view')
  })

  it('shows local time, country and a labelled ETA, and distinguishes departure and hold', () => {
    const html = renderToStaticMarkup(React.createElement(StandbyOverlay, standby))
    expect(html).toContain('22:30')
    expect(html).toContain('Switzerland')
    expect(html).toContain('Next station')
    expect(html).toContain('aria-label="ETA ')
    expect(html).toContain('aria-label="Local time 22:30')
    expect(html).not.toMatch(/>(ETA|Local time|Sound On|Ride muted)</)
    expect(html).toContain('aria-modal="true"')
    expect(html).toContain('aria-label="Background audio: On')
    expect(html).toContain('data-dialog-initial-focus="true"')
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
    expect(html).not.toContain('standby-btn is-on')
    expect(renderToStaticMarkup(React.createElement(StandbyOverlay, { ...standby, visible: false }))).toBe('')
  })

  it('offers telemetry details as a keyboard and touch operable button', () => {
    const html = renderToStaticMarkup(React.createElement(SolariBlock, {
      id: 'time', flipKey: '22:30', icon: null, compactValue: '22:30', expandLabel: 'CET', ariaLabel: 'Local time 22:30 CET'
    }))
    expect(html.startsWith('<button')).toBe(true)
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('aria-controls="wayfind-detail-time"')
    expect(html).toContain('Local time 22:30 CET')
  })
})

it('keeps the cobalt light field continuous across adjacent palette stops', () => {
  for (const stop of [1 / 3, 2 / 3]) {
    const before = computeDitherColor(stop - 0.001, 0, 1, 2)
    const after = computeDitherColor(stop, 0.001, 1, 2)
    expect(Math.max(...after.map((channel, i) => Math.abs(channel - before[i])))).toBeLessThanOrEqual(1)
    expect(after[2]).toBeGreaterThan(after[1])
    expect(after[1]).toBeGreaterThan(after[0])
  }
})
