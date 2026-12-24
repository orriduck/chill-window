import { useId, useRef, useState } from 'react'
import { PLAYER_TRAINS } from '../rolling-stock/playerFleet'
import { useTrainStore } from '../store/trainStore'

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
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        event.stopPropagation()
        const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-train]'))
        const index = items.findIndex(item => item === event.target)
        const step = event.key === 'ArrowDown' ? 1 : -1
        const from = index < 0 && step < 0 ? 0 : index
        const next = items[(from + step + items.length) % items.length]
        if (open) next.focus()
        else {
          setOpen(true)
          requestAnimationFrame(() => next.focus())
        }
      } else if (open && event.key === 'Escape') {
        event.stopPropagation()
        event.nativeEvent.stopImmediatePropagation()
        close()
      }
    }} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }}>
      <button className="train-choice" ref={trigger} type="button" aria-expanded={open}
        aria-controls={list} aria-label={'Choose train · ' + current.name} onClick={() => setOpen(!open)}>
        <strong>{current.name}</strong>
        <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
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
            <span><strong>{train.name}</strong><small>{train.operator}</small></span>
            {selected === train.id && <span aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
