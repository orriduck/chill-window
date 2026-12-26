import { IconJournal } from './HudIcons'
import React, { useRef, useState } from 'react'
import { useTrainStore } from '../store/trainStore'
import { formatLatLon, formatUtcOffset } from '../world/GlobalRailNetwork'
import { getCarInteriorSpec } from '../train-interior/CarInteriorSpec'
import {
  addTravelJournalEntry,
  deleteTravelJournalEntry,
  loadTravelJournalEntries,
  type TravelJournalEntry
} from '../train-interior/travelJournal'
import { formatClock12, formatTemperatureC, formatWeatherLabel } from './nordicFormat'
import { useDialogFocus } from './useDialogFocus'

/**
 * Lazy-loaded Travel Journal modal.
 * Passengers leave personal travel notes (`留言`) automatically stamped with the live
 * station, real IANA local time, coordinates, weather, and active carriage.
 * Zero station/biome/time/weather override controls (preserves Zero-Switch Immersion UX).
 */
export const TravelJournalModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const dialogRef = useRef<HTMLDivElement>(null)
  useDialogFocus(dialogRef, true, onClose)
  const activeCarriage = useTrainStore((s) => s.activeCarriage)
  const stationPhase = useTrainStore((s) => s.stationPhase)
  const currentStationName = useTrainStore((s) => s.currentStationName)
  const nextStationName = useTrainStore((s) => s.nextStationName)
  const timeOfDay = useTrainStore((s) => s.timeOfDay)
  const night = useTrainStore((s) => s.daylightFactor < 0.25)
  const localTimeLabel = useTrainStore((s) => s.localTimeLabel)
  const localZoneLabel = useTrainStore((s) => s.localZoneLabel)
  const ianaTimeZone = useTrainStore((s) => s.ianaTimeZone)
  const timezoneOffsetHours = useTrainStore((s) => s.timezoneOffsetHours)
  const latitudeDeg = useTrainStore((s) => s.latitudeDeg)
  const longitudeDeg = useTrainStore((s) => s.longitudeDeg)
  const weather = useTrainStore((s) => s.weather)
  const temperatureC = useTrainStore((s) => s.temperatureC)
  const showToast = useTrainStore((s) => s.showToast)

  const [entries, setEntries] = useState<TravelJournalEntry[]>(() => loadTravelJournalEntries())
  const [draft, setDraft] = useState('')

  const stationStamp =
    stationPhase === 'dwelling' && currentStationName ? currentStationName : nextStationName
  const timeStamp = localTimeLabel || formatClock12(timeOfDay)
  const zoneStamp = localZoneLabel || formatUtcOffset(timezoneOffsetHours)
  const coordsStamp = formatLatLon(latitudeDeg, longitudeDeg)
  const weatherStamp = `${formatWeatherLabel(weather)} · ${formatTemperatureC(temperatureC)}`
  const train = useTrainStore(s => s.playerTrain)
  const carriageTitle = getCarInteriorSpec(activeCarriage, train).title

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft.trim()) return
    const { entry, entries: updated } = addTravelJournalEntry({
      text: draft,
      stationName: stationStamp,
      localTimeLabel: timeStamp,
      localZoneLabel: zoneStamp,
      ianaTimeZone,
      latitudeDeg,
      longitudeDeg,
      weather,
      temperatureC,
      carriageTitle
    })
    if (entry) {
      setEntries(updated)
      setDraft('')
      showToast(`Note stamped · ${stationStamp}`)
    }
  }

  const handleDelete = (id: string) => {
    const updated = deleteTravelJournalEntry(id)
    setEntries(updated)
  }

  return (
    <div
      ref={dialogRef}
      className="atlas-backdrop journal-backdrop"
      data-light={night ? 'night' : 'day'}
      role="dialog"
      aria-modal="true"
      aria-label="Travel Journal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="nordic-sheet journal-modal">
        <div className="drawer-header">
          <span className="sign-category"><IconJournal size={24} /></span>
          <div>
            <div className="nordic-eyebrow">{carriageTitle}</div>
            <h3 className="drawer-title">Travel Journal</h3>
          </div>
          <button
            type="button"
            className="nordic-close-btn"
            onClick={onClose}
            aria-label="Close Travel Journal"
          >
            ×
          </button>
        </div>

        <div className="journal-stamp-bar" aria-label="Live journey stamp">
          <div className="journal-stamp-cell">
            <span className="nordic-eyebrow">{stationPhase === 'dwelling' ? 'At platform' : 'Next station'}</span>
            <span className="journal-stamp-val">{stationStamp}</span>
          </div>
          <div className="journal-stamp-cell">
            <span className="nordic-eyebrow">Local Time ({ianaTimeZone})</span>
            <span className="journal-stamp-val">
              {timeStamp} · {zoneStamp}
            </span>
          </div>
          <div className="journal-stamp-cell">
            <span className="nordic-eyebrow">Coordinates</span>
            <span className="journal-stamp-val">{coordsStamp}</span>
          </div>
          <div className="journal-stamp-cell">
            <span className="nordic-eyebrow">Weather</span>
            <span className="journal-stamp-val">{weatherStamp}</span>
          </div>
        </div>

        <form className="journal-compose" onSubmit={handleSubmit}>
          <textarea
            className="journal-textarea"
            rows={3}
            maxLength={600}
            value={draft}
            data-dialog-initial-focus
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a note…"
            aria-label="Write a Travel Journal note"
          />
          <div className="journal-compose-foot">
            <span className="journal-hint">
              Includes your journey details
            </span>
            <button
              type="submit"
              className="journal-save-btn"
              disabled={!draft.trim()}
            >
              Stamp Note
            </button>
          </div>
        </form>

        <div className="journal-entries" aria-label="Saved journal notes">
          {entries.length === 0 ? (
            <div className="journal-empty">
              <strong>No notes yet</strong>Notes stay in this carriage.
            </div>
          ) : (
            entries.map((entry) => (
              <article key={entry.id} className="journal-entry-card" data-journal-entry-id={entry.id}>
                <div className="journal-entry-meta">
                  <span className="journal-entry-station">{entry.stationName}</span>
                  <span className="editorial-dot">·</span>
                  <span>
                    {entry.localTimeLabel} {entry.localZoneLabel}
                  </span>
                  <span className="editorial-dot">·</span>
                  <span>{formatLatLon(entry.latitudeDeg, entry.longitudeDeg)}</span>
                  <span className="editorial-dot">·</span>
                  <span>
                    {formatWeatherLabel(entry.weather)} {formatTemperatureC(entry.temperatureC)}
                  </span>
                  <button
                    type="button"
                    className="journal-delete-btn"
                    onClick={() => handleDelete(entry.id)}
                    aria-label="Delete note"
                  >
                    Remove
                  </button>
                </div>
                <p className="journal-entry-body">{entry.text}</p>
                <div className="journal-entry-car">{entry.carriageTitle}</div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
