import { lazy, Suspense } from 'react'
const TrainPicker = lazy(() => import('./TrainPicker').then(m => ({ default: m.TrainPicker })))
import { useEffect, useRef } from 'react'
import { useTrainStore, type JumpLoading } from '../store/trainStore'
import { useDialogFocus } from './useDialogFocus'
import { IconNextStop } from './HudIcons'
import { LoadingCell } from './LoadingCell'
import { useWidthEase } from './useWidthEase'
import { TimeBlock, WeatherBlock } from './SolariBlock'

/** Preparation can complete on its own. Only the board button commits a ride; an early click waits for the rest. */
export function StationBoarding({ selection, boarding = false, onCancel, onBoard }: {
  selection: JumpLoading
  boarding?: boolean
  onCancel: () => void
  onBoard: () => void
}) {
  const weather = useTrainStore(s => s.weather)
  const temperature = useTrainStore(s => s.temperatureC)
  const time = useTrainStore(s => s.timeOfDay)
  const zone = useTrainStore(s => s.localZoneLabel)
  const daylight = useTrainStore(s => s.daylightFactor)
  const ready = selection.progress === 100
  const dialog = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLButtonElement>(null)
  useDialogFocus(dialog, true, onCancel)
  useEffect(() => {
    if (ready && !dialog.current?.querySelector('.train-picker [aria-expanded="true"]')) board.current?.focus({ preventScroll: true })
  }, [ready])

  const unavailable = selection.stage === 'Terminal unavailable'
  const choice = useWidthEase<HTMLDivElement>(ready ? 'ready' : unavailable ? 'unavailable' : 'loading')

  return (
    <div ref={dialog} className="solari-bar-anchor departure-anchor boarding-panel" data-light="day" role="dialog" aria-modal="true"
      aria-label={selection.stationName} onKeyDown={event => {
        event.stopPropagation()
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
      }}>
      <div className="solari-bar departure-board">
        <div className="journey-sign departure-sign">
          <strong className="boarding-name" data-long={selection.stationName.length > 20 || undefined}>
            {selection.stationName}
            {selection.toward && <span className="boarding-toward">Toward {selection.toward}</span>}
          </strong>
        </div>
        {!unavailable && !boarding && <Suspense fallback={<div className="train-picker" />}><TrainPicker /></Suspense>}
        <div className="entry-choice" ref={choice}>
          {ready ? (
            <div className="boarding-conditions">
              <TimeBlock timeOfDay={time} localZoneLabel={zone} />
              <WeatherBlock weather={weather} temperatureC={temperature} daylightFactor={daylight} />
            </div>
          ) : unavailable ? (
            <div className="solari-block boarding-status" role="alert">Track 4 unavailable. Cancel to keep your ride.</div>
          ) : (
            <LoadingCell label="Preparing" name="Preparing station" progress={selection.progress} />
          )}
          <button type="button" className="solari-block" data-entry-action="cancel" onClick={onCancel}>Cancel</button>
          <button type="button" className="solari-block entry-btn-primary" ref={board} data-entry-action="board"
            disabled={boarding || unavailable} onClick={event => { if (event.detail <= 1) onBoard() }}>
            Board train<IconNextStop size={17} />
          </button>
        </div>
      </div>
    </div>
  )
}
