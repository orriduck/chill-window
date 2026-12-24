import React from 'react'
import { getCarInteriorSpec, SELECTABLE_CAR_INTERIOR_SPECS } from '../train-interior/CarInteriorSpec'
import { useTrainStore } from '../store/trainStore'
import { moveToCarriage } from './cabinMove'
import { IconCarBistro, IconCarDeluxe, IconCarLounge, IconCarSleeper } from './PanelIcons'
import { SelectedShape } from './SelectedShape'

export const CarriageChips: React.FC = () => {
  const train = useTrainStore(s => s.playerTrain)
  const activeCarriage = useTrainStore((s) => s.activeCarriage)
  return (
    <>
      <div className="popover-section-label" aria-live="polite">
        {getCarInteriorSpec(activeCarriage, train).title}
      </div>
      <div className="compact-carriage-grid" role="radiogroup" aria-label="Carriage">
        <SelectedShape value={activeCarriage} />
        {SELECTABLE_CAR_INTERIOR_SPECS.map(({ id, carNumber }) => {
          const code = String(carNumber).padStart(2, '0')
          const { title: label, imagined } = getCarInteriorSpec(id, train)
          const Icon = id === 'deluxe' ? IconCarDeluxe : id === 'bistro' ? IconCarBistro
            : id === 'sleeper' || id === 'couchette' ? IconCarSleeper : IconCarLounge
          return (
            <button
              key={code}
              role="radio"
              aria-checked={activeCarriage === id}
              aria-label={label}
              title={label}
              data-tip={label}
              data-carriage={id}
              data-pick={id}
              className={`compact-car-chip ${activeCarriage === id ? 'active' : ''}`}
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
