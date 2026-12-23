import React from 'react'
import { moveToCarriage } from './cabinMove'
import { useTrainStore, type CameraMode, type CarriageId } from '../store/trainStore'
import { IconExteriorTrain, IconRecenter, IconSeatSwitch, IconWindowView } from './HudIcons'
import { SelectedShape } from './SelectedShape'
import { IconCarBistro, IconCarDeluxe, IconCarLounge, IconCarSleeper, IconClose } from './PanelIcons'

const VIEW_OPTIONS: readonly {
  id: CameraMode
  label: string
  Icon: React.FC<{ size?: number }>
}[] = [
  { id: 'window', label: 'Window', Icon: IconWindowView },
  { id: 'exterior', label: 'Exterior', Icon: IconExteriorTrain }
] as const

const CARRIAGE_QUICK_OPTIONS: readonly {
  id: CarriageId
  code: string
  name: string
  Icon: React.FC<{ size?: number }>
}[] = [
  { id: 'lounge', code: '02', name: '1st Class', Icon: IconCarLounge },
  { id: 'sleeper', code: '04', name: 'Sleeper', Icon: IconCarSleeper },
  { id: 'deluxe', code: '05', name: 'Deluxe', Icon: IconCarDeluxe },
  { id: 'bistro', code: '07', name: 'Bistro', Icon: IconCarBistro }
] as const

export const ViewPopover: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const cameraMode = useTrainStore((s) => s.cameraMode)
  const activeSeatIndex = useTrainStore((s) => s.activeSeatIndex)
  const seatLabels = useTrainStore((s) => s.seatLabels)
  const seatCount = useTrainStore((s) => s.seatCount)
  const cameraPannedAway = useTrainStore((s) => s.cameraPannedAway)
  const activeCarriage = useTrainStore((s) => s.activeCarriage)
  const setCameraMode = useTrainStore((s) => s.setCameraMode)
  const actions = useTrainStore((s) => s.actions)

  const showSeat = cameraMode === 'window' && seatCount > 1
  const showRecenter = cameraMode === 'window' && cameraPannedAway

  return (
    <div
      className="nordic-sheet view-drawer compact-drawer solari-popover solari-popover-view"
      role="dialog"
      aria-label="Viewpoint Menu"
      style={{ maxHeight: 'min(72dvh, 510px)', overflowY: 'auto' }}
    >
      <div className="compact-drawer-bar">
        <span className="sign-category"><IconWindowView size={23} /></span>
        <span className="popover-title">Viewpoint</span>
        <button className="compact-close-btn" onClick={onClose} aria-label="Close View">
          <IconClose size={14} />
        </button>
      </div>

      <div className="view-mode-grid view-switcher-row" role="tablist" aria-label="Camera Views">
        <SelectedShape value={cameraMode} />
        {VIEW_OPTIONS.map(({ id, label, Icon }) => {
          const active = cameraMode === id
          return (
            <button
              key={id}
              role="tab"
              aria-selected={active}
              aria-label={label}
              data-camera-mode={id}
              data-pick={id}
              className={`popover-choice-btn ${active ? 'active' : ''}`}
              onClick={() => setCameraMode(id)}
            >
              <Icon size={15} />
              <span className="popover-choice-label">{label}</span>
            </button>
          )
        })}
      </div>

      <div className="fold" data-open={showSeat || showRecenter} inert={!showSeat && !showRecenter}>
        <div>
          <div className="compact-divider" />
          <div className="popover-action-list">
            {seatCount > 1 && <SelectedShape value={String(activeSeatIndex)} />}
            {seatCount > 1 && seatLabels.map((label, index) => (
              <button
                key={index}
                className="popover-list-btn"
                aria-pressed={activeSeatIndex === index}
                data-seat-index={index}
                data-pick={index}
                onClick={() => {
                  if (index !== activeSeatIndex) actions.setSeatIndex?.(index)
                  onClose()
                }}
                style={{ minHeight: 44 }}
              >
                <IconSeatSwitch size={14} />
                <span className="popover-list-text">{label}</span>
                {activeSeatIndex === index && <span aria-hidden="true">✓</span>}
              </button>
            ))}
            {showRecenter && (
              <button
                className="popover-list-btn"
                onClick={() => actions.resetCamera?.()}
                aria-label="Recenter"
              >
                <IconRecenter size={14} />
                <span className="popover-list-text">Recenter</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="compact-divider" />

      <div className="popover-section-label">Carriage</div>
      <div className="compact-carriage-grid" role="radiogroup" aria-label="Switch Carriage">
        <SelectedShape value={activeCarriage} />
        {CARRIAGE_QUICK_OPTIONS.map(({ id, code, name, Icon }) => (
          <button
            key={id}
            role="radio"
            aria-checked={activeCarriage === id}
            aria-label={`Car ${code} · ${name}`}
            title={`Car ${code} · ${name}`}
            data-carriage={id}
            data-pick={id}
            className={`compact-car-chip ${activeCarriage === id ? 'active' : ''}`}
            onClick={() => moveToCarriage(id)}
          >
            <Icon size={14} />
            <span className="compact-car-code">{code}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
