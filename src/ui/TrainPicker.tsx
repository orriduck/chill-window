import { useId, useRef, useState } from 'react'
import { PLAYER_TRAINS } from '../rolling-stock/playerFleet'
import { useTrainStore } from '../store/trainStore'

type Train = typeof PLAYER_TRAINS[number]

function TrainBadge({ train }: { train: Train }) {
  return (
    <span aria-hidden="true" className="train-badge" style={{ borderColor: train.stripe }}>
      {train.badge}
    </span>
  )
}

/** A choice stays on the departure board until Start or Board commits it. */
export function TrainPicker() {
  const selected = useTrainStore(s => s.playerTrain)
  const current = PLAYER_TRAINS.find(t => t.id === selected)!
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useId()
  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  return (
    <div className="train-picker" onKeyDownCapture={event => {
      if (open && event.key === 'Escape') {
        event.stopPropagation()
        event.nativeEvent.stopImmediatePropagation()
        close()
      }
    }} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }}>
      <button className="train-choice" ref={trigger} type="button" aria-expanded={open}
        aria-controls={list} aria-label={'Choose train · ' + current.name} onClick={() => setOpen(!open)}>
        <TrainBadge train={current} />
        <strong>{current.name}</strong>
        <span className="train-operator">{current.operator}</span>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 10l5-5 5 5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      <div id={list} role="group" aria-label="Trains" hidden={!open}>
        {PLAYER_TRAINS.map(train => (
          <button key={train.id} type="button" className="train-choice" aria-pressed={selected === train.id}
            data-train={train.id} onMouseDown={event => event.preventDefault()} onClick={() => {
              useTrainStore.setState({ playerTrain: train.id })
              close()
            }}>
            <TrainBadge train={train} />
            <span><strong>{train.name}</strong><small>{train.operator}</small></span>
            {selected === train.id && <span aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
