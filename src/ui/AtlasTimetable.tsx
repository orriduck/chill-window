import React, { memo, useEffect, useMemo, useRef, useState } from 'react'
import { GLOBAL_STATIONS, GLOBAL_STATION_COUNT } from '../world/GlobalRailNetwork'
import { formatLegMinutes } from './nordicFormat'

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const ROWS = GLOBAL_STATIONS.map((st) => ({
  st,
  numStr: String(st.stationNumber).padStart(3, '0'),
  localSuffix: st.localName !== st.name && /[^\x00-\x7F]/.test(st.localName) ? st.localName : null,
  previous: GLOBAL_STATIONS[(st.index + GLOBAL_STATION_COUNT - 1) % GLOBAL_STATION_COUNT].name,
  legMeta: `${st.realDistanceKm.toLocaleString('en-US')} km · ${formatLegMinutes(st.estimatedMinutes)}`,
  searchable: normalize(`${st.name} ${st.localName} ${st.country} ${String(st.stationNumber).padStart(3, '0')}`)
}))

export function filterTimetableRows(query: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  return ROWS.filter((row) => words.every((word) => row.searchable.includes(word)))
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

/** A station directory: browsing never moves the train; activating a row prepares its platform. */
export const AtlasTimetable = memo(function AtlasTimetable({
  highlightedIndex, stationPhase, visitedSet, onSelect, bostonDeparture
}: {
  bostonDeparture?: boolean
  highlightedIndex: number
  stationPhase: string
  visitedSet: ReadonlySet<string>
  onSelect?: (stationIndex: number) => void
}) {
  const [query, setQuery] = useState('')
  const [focusedIndex, setFocusedIndex] = useState(highlightedIndex)
  const listRef = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => filterTimetableRows(query), [query])
  const tabStopIndex = rows.some((row) => row.st.index === focusedIndex) ? focusedIndex : rows[0]?.st.index

  useEffect(() => {
    const row = listRef.current?.querySelector<HTMLElement>(`[data-station-index="${highlightedIndex}"]`)
    row?.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior })
  }, [highlightedIndex])

  const onListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const targetStationIndex = Number((event.target as HTMLElement).closest('[data-station-index]')?.getAttribute('data-station-index'))
    const index = rows.findIndex((row) => row.st.index === targetStationIndex)
    if (index < 0) return
    const next = timetableKeyIndex(event.key, index, rows.length)
    if (next === null) return
    event.preventDefault()
    const stationIndex = rows[next].st.index
    setFocusedIndex(stationIndex)
    listRef.current?.querySelector<HTMLElement>(`[data-station-index="${stationIndex}"]`)?.focus()
  }

  return (
    <section className="atlas-timetable-col" aria-label="Planetary Timetable">
      <div className="atlas-timetable-head">
        <h4>Timetable</h4>
        {bostonDeparture && <span>Boston South → Worcester → Portland</span>}
      </div>
      <label className="atlas-search">
        <span>Find a station or country</span>
        <input type="search" value={query} placeholder="Station or country" autoComplete="off"
          onChange={(event) => setQuery(event.target.value)} />
      </label>
      <p className="atlas-list-hint" aria-live="polite">
        {query ? `${rows.length} matching ${rows.length === 1 ? 'station' : 'stations'}` : 'Select a station'}
      </p>
      <div ref={listRef} className="atlas-list atlas-station-list atlas-station-scroll" onKeyDown={onListKeyDown}>
        {rows.length === 0 && <p className="atlas-empty"><strong>No stations found</strong>Try a country or local name.</p>}
        {rows.map(({ st, numStr, localSuffix, previous, legMeta }) => {
          const isHighlighted = st.index === highlightedIndex
          return (
            <button type="button" key={st.id}
              className={`atlas-row ${st.isAnchorHub ? 'is-anchor-hub' : 'is-intermediate-stop'} ${isHighlighted ? 'active' : ''}`}
              data-station-row={st.id} data-station-index={st.index}
              data-anchor-hub={st.isAnchorHub ? 'true' : undefined}
              tabIndex={st.index === tabStopIndex ? 0 : -1}
              aria-current={isHighlighted ? 'location' : undefined}
              aria-label={`Select ${st.name}, ${st.country}`}
              onFocus={() => setFocusedIndex(st.index)}
              onClick={() => onSelect?.(st.index)}>
              <span className="atlas-row-num">{numStr}</span>
              <span className="atlas-row-info">
                <span className="atlas-row-top">
                  <span className="atlas-row-title">{st.name}</span>
                  {isHighlighted && <span className="atlas-live-tag">{bostonDeparture ? 'Origin' : stationPhase === 'dwelling' ? 'At platform' : 'Next stop'}</span>}
                </span>
                {localSuffix && <span className="atlas-row-local">{localSuffix}</span>}
                <span className="atlas-row-sub">{st.country} · {st.operator}</span>
                <span className="atlas-leg-meta">{st.id === 'boston-south'
                  ? 'Track 4 · Worcester → Portland'
                  : st.id === 'portland-me' ? 'Separate departure · Board here'
                  : st.id === 'providence' ? 'End of route · Choose another station'
                  : `From ${previous} · ${legMeta}`}</span>
                {visitedSet.has(st.id) && <span className="atlas-stamp-badge">Visited</span>}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
})
