import React, { memo, useEffect, useMemo, useRef, useState } from 'react'
import { GLOBAL_LEGS, GLOBAL_STATIONS, GLOBAL_STATION_COUNT } from '../world/GlobalRailNetwork'
import { OPEN_STATION_COUNT, headingFrom, isStationOpen } from '../world/openStations'
import { formatLegMinutes } from './nordicFormat'
import type { TravelDirection } from '../core/travelDirection'

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
function journeyToward(stationIndex: number, heading: TravelDirection): string {
  const previous = (stationIndex + GLOBAL_STATION_COUNT - 1) % GLOBAL_STATION_COUNT
  const next = GLOBAL_STATIONS[(stationIndex + heading + GLOBAL_STATION_COUNT) % GLOBAL_STATION_COUNT]
  const leg = GLOBAL_LEGS[heading === 1 ? stationIndex : previous]
  return `${heading === 1 ? 'To' : 'Back to'} ${next.name} · ${leg.realDistanceKm.toLocaleString('en-US')} km · ${formatLegMinutes(leg.estimatedMinutes)}`
}

const ROWS = GLOBAL_STATIONS.map((st) => {
  const previous = (st.index + GLOBAL_STATION_COUNT - 1) % GLOBAL_STATION_COUNT
  const heading = headingFrom(st.index, 1)
  return {
    st,
    numStr: String(st.stationNumber).padStart(3, '0'),
    localSuffix: st.localName !== st.name && /[^\x00-\x7F]/.test(st.localName) ? st.localName : null,
    journey: isStationOpen(st.index)
      ? journeyToward(st.index, heading)
      : `From ${GLOBAL_STATIONS[previous].name} · ${st.realDistanceKm.toLocaleString('en-US')} km · ${formatLegMinutes(st.estimatedMinutes)}`,
    searchable: normalize(`${st.name} ${st.localName} ${st.country} ${String(st.stationNumber).padStart(3, '0')}`)
  }
})

export function filterTimetableRows(query: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  return ROWS.filter((row) => words.every((word) => row.searchable.includes(word)))
}

type Row = (typeof ROWS)[number]

/** Neighbours in one state, open or closed, in travel order. */
function runsOf(rows: readonly Row[]): { open: boolean; rows: Row[] }[] {
  const runs: { open: boolean; rows: Row[] }[] = []
  for (const row of rows) {
    const open = isStationOpen(row.st.index), last = runs[runs.length - 1]
    if (last?.open === open) last.rows.push(row)
    else runs.push({ open, rows: [row] })
  }
  return runs
}

export function timetableKeyIndex(key: string, index: number, count: number): number | null {
  if (!count) return null
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  if (key === 'ArrowDown') return Math.min(count - 1, index + 1)
  if (key === 'ArrowUp') return Math.max(0, index - 1)
  if (key === 'PageDown') return Math.min(count - 1, index + 5)
  if (key === 'PageUp') return Math.max(0, index - 5)
  return null
}

/** A station directory: browsing never moves the train; activating a row selects it. */
export const AtlasTimetable = memo(function AtlasTimetable({
  highlightedIndex, selectedIndex, selectedHeading, stationPhase, visitedSet, onSelect
}: {
  highlightedIndex: number
  /** The rider's choice, before the start. */
  selectedIndex: number | null
  selectedHeading?: TravelDirection
  stationPhase: string
  visitedSet: ReadonlySet<string>
  onSelect?: (stationIndex: number) => void
}) {
  const [query, setQuery] = useState('')
  const [focusedIndex, setFocusedIndex] = useState(highlightedIndex)
  const [unfolded, setUnfolded] = useState<ReadonlySet<number>>(new Set())
  const listRef = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => filterTimetableRows(query), [query])
  const runs = useMemo(() => runsOf(rows), [rows])
  const openRows = useMemo(() => rows.filter((row) => isStationOpen(row.st.index)), [rows])
  const tabStopIndex = openRows.some((row) => row.st.index === focusedIndex) ? focusedIndex : openRows[0]?.st.index

  const rowOf = (index: number) => listRef.current?.querySelector<HTMLElement>(`[data-station-index="${index}"]`)
  useEffect(() => {
    rowOf(highlightedIndex)?.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior })
  }, [highlightedIndex])
  useEffect(() => {
    if (selectedIndex !== null) rowOf(selectedIndex)?.scrollIntoView({ block: 'nearest', behavior: 'instant' as ScrollBehavior })
  }, [selectedIndex])

  const toggle = (first: number) => setUnfolded((was) => {
    const next = new Set(was)
    if (!next.delete(first)) next.add(first)
    return next
  })

  const onListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const targetStationIndex = Number((event.target as HTMLElement).closest('[data-station-index]')?.getAttribute('data-station-index'))
    const index = openRows.findIndex((row) => row.st.index === targetStationIndex)
    if (index < 0) return
    const next = timetableKeyIndex(event.key, index, openRows.length)
    if (next === null) return
    event.preventDefault()
    const stationIndex = openRows[next].st.index
    setFocusedIndex(stationIndex)
    listRef.current?.querySelector<HTMLElement>(`[data-station-index="${stationIndex}"]`)?.focus()
  }

  const rowButton = ({ st, numStr, localSuffix, journey }: Row) => {
    if (st.index === selectedIndex && selectedHeading !== undefined) journey = journeyToward(st.index, selectedHeading)
    const isHighlighted = st.index === highlightedIndex
    const isSelected = st.index === (selectedIndex ?? highlightedIndex)
    return (
      <button type="button" key={st.id}
        className={`atlas-row ${st.isAnchorHub ? 'is-anchor-hub' : 'is-intermediate-stop'} ${isSelected ? 'active' : ''}`}
        data-station-row={st.id} data-station-index={st.index}
        data-anchor-hub={st.isAnchorHub ? 'true' : undefined}
        tabIndex={st.index === tabStopIndex ? 0 : -1}
        disabled={!isStationOpen(st.index)}
        aria-pressed={st.index === selectedIndex}
        aria-current={isHighlighted ? 'location' : undefined}
        aria-label={`Select ${st.name}, ${st.country}`}
        onFocus={() => setFocusedIndex(st.index)}
        onClick={() => onSelect?.(st.index)}>
        <span className="atlas-row-num">{numStr}</span>
        <span className="atlas-row-info">
          <span className="atlas-row-top">
            <span className="atlas-row-title">{st.name}</span>
            {isHighlighted && <span className="atlas-live-tag">{stationPhase === 'dwelling' ? 'At platform' : 'Next stop'}</span>}
          </span>
          {localSuffix && <span className="atlas-row-local">{localSuffix}</span>}
          <span className="atlas-row-sub">{st.country} · {st.operator}</span>
          <span className="atlas-leg-meta">{journey}</span>
          {visitedSet.has(st.id) && <span className="atlas-stamp-badge">Visited</span>}
        </span>
      </button>
    )
  }

  return (
    <section className="atlas-timetable-col" aria-label="Planetary Timetable">
      <div className="atlas-timetable-head">
        <h4>Timetable</h4>
      </div>
      <label className="atlas-search">
        <span>Find a station or country</span>
        <input type="search" value={query} placeholder="Station or country" autoComplete="off"
          onChange={(event) => setQuery(event.target.value)} />
      </label>
      <p className="atlas-list-hint" aria-live="polite">
        {query ? `${rows.length} matching ${rows.length === 1 ? 'station' : 'stations'}` : `${OPEN_STATION_COUNT} of ${GLOBAL_STATION_COUNT} stations open`}
      </p>
      <div ref={listRef} className="atlas-list atlas-station-list atlas-station-scroll" onKeyDown={onListKeyDown}>
        {rows.length === 0 && <p className="atlas-empty"><strong>No stations found</strong>Try a country or local name.</p>}
        {runs.map((run) => {
          const first = run.rows[0], last = run.rows[run.rows.length - 1]
          if (run.open || query) return run.rows.map(rowButton)
          const shown = unfolded.has(first.st.index)
          return (
            <div key={`closed-${first.st.id}`} className="atlas-closed-run">
              <button type="button" className="atlas-closed-toggle" data-closed-toggle aria-expanded={shown} onClick={() => toggle(first.st.index)}>
                {first === last ? first.numStr : `${first.numStr}–${last.numStr}`} · Not open yet
                <span>{shown ? 'Hide' : 'Show'} {run.rows.length}</span>
              </button>
              {shown && run.rows.map(rowButton)}
            </div>
          )
        })}
      </div>
    </section>
  )
})
