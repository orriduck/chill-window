import React, { useRef, useState } from 'react'
import { getCarInteriorSpec, SELECTABLE_CAR_INTERIOR_SPECS } from '../train-interior/CarInteriorSpec'
import { useTrainStore, type CarriageId } from '../store/trainStore'
import { moveToCarriage } from './cabinMove'
import { IconCarBistro, IconCarDeluxe, IconCarLounge, IconCarSleeper } from './PanelIcons'
import { SelectedShape } from './SelectedShape'

export const CarriageChips: React.FC = () => {
  const train = useTrainStore(s => s.playerTrain)
  const activeCarriage = useTrainStore((s) => s.activeCarriage)
  const [previewId, setPreviewId] = useState<CarriageId | null>(null)
  const groupRef = useRef<HTMLDivElement>(null)

  const shownSpec = getCarInteriorSpec(previewId ?? activeCarriage, train)
  const hasVariant = SELECTABLE_CAR_INTERIOR_SPECS.some(({ id }) => getCarInteriorSpec(id, train).imagined)

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const key = event.key
    let step = 0
    if (key === 'ArrowRight') step = 1
    else if (key === 'ArrowLeft') step = -1
    else if (key === 'ArrowDown') step = 4
    else if (key === 'ArrowUp') step = -4
    else return

    const radios = Array.from(groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)') ?? [])
    if (radios.length === 0) return
    const currentIdx = radios.indexOf(event.target as HTMLButtonElement)
    if (currentIdx < 0) return
    event.preventDefault()
    const nextIdx = (currentIdx + step + radios.length) % radios.length
    radios[nextIdx].focus({ preventScroll: true })
  }

  return (
    <>
      <div className="popover-section-label carriage-section-head" aria-live="polite">
        <span className="carriage-section-title">{shownSpec.title}</span>
        {hasVariant && <span className="carriage-variant-hint">* Variant</span>}
      </div>
      <div
        ref={groupRef}
        className="compact-carriage-grid"
        role="radiogroup"
        aria-label="Carriage"
        onKeyDown={handleKeyDown}
        onMouseLeave={() => setPreviewId(null)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPreviewId(null)
        }}
      >
        <SelectedShape value={activeCarriage} />
        {SELECTABLE_CAR_INTERIOR_SPECS.map(({ id, carNumber }) => {
          const code = String(carNumber).padStart(2, '0')
          const { title: label, imagined, floorZoning } = getCarInteriorSpec(id, train)
          const selected = activeCarriage === id
          const Icon = floorZoning === 'corridor-carpet-vestibule-terrazzo' ? IconCarSleeper
            : id === 'deluxe' ? IconCarDeluxe : id === 'bistro' ? IconCarBistro : IconCarLounge
          return (
            <button
              key={code}
              type="button"
              role="radio"
              tabIndex={selected ? 0 : -1}
              aria-checked={selected}
              aria-label={imagined ? `${label} (modeled variant)` : label}
              title={label}
              data-tip={label}
              data-carriage={id}
              data-pick={id}
              className={`compact-car-chip ${selected ? 'active' : ''}`}
              onMouseEnter={() => setPreviewId(id)}
              onFocus={() => setPreviewId(id)}
              onClick={() => moveToCarriage(id)}
            >
              <Icon size={15} />
              <span className="compact-car-code">{code}{imagined && <sup aria-hidden="true">*</sup>}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}
