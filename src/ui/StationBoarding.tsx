import { useEffect, useRef } from 'react'
import { useTrainStore, type JumpLoading } from '../store/trainStore'
import { useDialogFocus } from './useDialogFocus'
import { JourneyValue } from './JourneyValue'
import { formatClock24, formatTemperatureC, formatWeatherLabel } from './nordicFormat'

/** Preparation can complete on its own. Only a new gesture on the ready board commits a ride. */
export function StationBoarding({ selection, onCancel, onBoard }: {
  selection: JumpLoading
  onCancel: () => void
  onBoard: () => void
}) {
  const weather = useTrainStore(s => s.weather)
  const temperature = useTrainStore(s => s.temperatureC)
  const time = useTrainStore(s => s.timeOfDay)
  const zone = useTrainStore(s => s.localZoneLabel)
  const ready = selection.progress === 100
  const dialog = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLButtonElement>(null)
  useDialogFocus(dialog, true, onCancel)
  useEffect(() => {
    if (ready) board.current?.focus({ preventScroll: true })
  }, [ready])

  return (
    <div ref={dialog} className="boarding-panel" role="dialog" aria-modal="true"
      aria-label={selection.stationName} onKeyDown={event => {
        event.stopPropagation()
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
      }}>
      <div className="boarding-place">
        <strong>{selection.stationName}</strong>
        {ready ? (
          <span className="boarding-conditions">
            <JourneyValue value={formatClock24(time)} /> {zone} · {formatWeatherLabel(weather)} {formatTemperatureC(temperature)}
          </span>
        ) : selection.stage === 'Terminal unavailable' ? (
          <span role="alert">Track 4 unavailable. Cancel to keep your ride.</span>
        ) : (
          <span role="progressbar" aria-label="Preparing station" aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={selection.progress}>Preparing · {selection.progress}%</span>
        )}
      </div>
      <div className="boarding-actions">
        <button type="button" data-entry-action="cancel" onClick={onCancel}>Cancel</button>
        <button type="button" ref={board} data-entry-action="board" disabled={!ready}
          onClick={event => { if (event.detail <= 1) onBoard() }}>Board train</button>
      </div>
    </div>
  )
}
