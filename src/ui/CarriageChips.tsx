import React from 'react'
import { useTrainStore, type CarriageId } from '../store/trainStore'
import { moveToCarriage } from './cabinMove'
import { IconCarBistro, IconCarDeluxe, IconCarLounge, IconCarSleeper } from './PanelIcons'
import { SelectedShape } from './SelectedShape'

/** The coaches in train order. One without an `id` has no interior yet. */
const COACHES: readonly { id?: CarriageId; code: string; name: string; Icon: React.FC<{ size?: number }> }[] = [
  { id: 'deluxe', code: '01', name: 'Deluxe Suite', Icon: IconCarDeluxe },
  { id: 'sleeper', code: '02', name: 'Private Sleeper', Icon: IconCarSleeper },
  { code: '03', name: 'Standard Sleeper', Icon: IconCarSleeper },
  { code: '04', name: 'Standard Sleeper', Icon: IconCarSleeper },
  { id: 'bistro', code: '05', name: 'SBB Restaurant', Icon: IconCarBistro },
  { id: 'lounge', code: '06', name: '1st Class', Icon: IconCarLounge },
  { code: '07', name: '2nd Class', Icon: IconCarLounge },
  { code: '08', name: '2nd Class', Icon: IconCarLounge }
]

export const CarriageChips: React.FC = () => {
  const activeCarriage = useTrainStore((s) => s.activeCarriage)
  return (
    <>
      <div className="popover-section-label">Carriage</div>
      <div className="compact-carriage-grid" role="radiogroup" aria-label="Carriage">
        <SelectedShape value={activeCarriage} />
        {COACHES.map(({ id, code, name, Icon }) => {
          const label = `Car ${code} · ${name}${id ? '' : ', not open yet'}`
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
              disabled={!id}
              onClick={() => id && moveToCarriage(id)}
            >
              <Icon size={15} />
              <span className="compact-car-code">{code}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}
