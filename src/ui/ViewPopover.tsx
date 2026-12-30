import React, { useRef } from 'react'
import { useTrainStore, type CameraMode } from '../store/trainStore'
import { IconExteriorTrain, IconRecenter, IconSeatSwitch, IconWindowView } from './HudIcons'
import { SelectedShape } from './SelectedShape'
import { CarriageChips } from './CarriageChips'
import { IconClose } from './PanelIcons'
import { useDialogFocus } from './useDialogFocus'

const VIEW_OPTIONS: readonly {
  id: CameraMode
  label: string
  Icon: React.FC<{ size?: number }>
}[] = [
  { id: 'window', label: 'Window', Icon: IconWindowView },
  { id: 'exterior', label: 'Exterior', Icon: IconExteriorTrain }
] as const

export const ViewPopover: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const dialogRef = useRef<HTMLDivElement>(null)
  const activeDrawer = useTrainStore((s) => s.activeDrawer)
  useDialogFocus(dialogRef, activeDrawer === 'view', onClose)

  const cameraMode = useTrainStore((s) => s.cameraMode)
  const activeSeatIndex = useTrainStore((s) => s.activeSeatIndex)
  const seatLabels = useTrainStore((s) => s.seatLabels)
  const menu = useTrainStore((s) => s.seatMenuIndices)
  const seatCount = menu.length
  const cameraPannedAway = useTrainStore((s) => s.cameraPannedAway)
  const setCameraMode = useTrainStore((s) => s.setCameraMode)
  const actions = useTrainStore((s) => s.actions)

  const inWindow = cameraMode === 'window'
  const showSeat = inWindow && seatCount > 1
  const showRecenter = inWindow && cameraPannedAway

  return (
    <div
      ref={dialogRef}
      className="nordic-sheet view-drawer compact-drawer solari-popover solari-popover-view"
      role="dialog"
      aria-label="Viewpoint Menu"
    >
      <div className="compact-drawer-bar">
        <span className="sign-category"><IconWindowView size={23} /></span>
        <span className="popover-title">Viewpoint</span>
        <button type="button" className="compact-close-btn" onClick={onClose} aria-label="Close View">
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
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={label}
              data-camera-mode={id}
              data-pick={id}
              data-dialog-initial-focus={active ? true : undefined}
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
            {seatCount > 1 && menu.map(index => (
              <button
                key={index}
                type="button"
                className="popover-list-btn"
                aria-pressed={activeSeatIndex === index}
                data-seat-index={index}
                data-pick={index}
                onClick={() => {
                  if (index !== activeSeatIndex) actions.setSeatIndex?.(index)
                  onClose()
                }}
              >
                <IconSeatSwitch size={14} />
                <span className="popover-list-text">{seatLabels[index]}</span>
                {activeSeatIndex === index && <span aria-hidden="true">✓</span>}
              </button>
            ))}
            {showRecenter && (
              <button
                type="button"
                className="popover-list-btn"
                onClick={() => {
                  actions.resetCamera?.()
                  onClose()
                }}
                aria-label="Recenter"
              >
                <IconRecenter size={14} />
                <span className="popover-list-text">Recenter</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="fold" data-open={inWindow} inert={!inWindow}>
        <div>
          <div className="compact-divider" />
          <CarriageChips />
        </div>
      </div>

      <div className="fold" data-open={!inWindow} inert={inWindow}>
        <div>
          <div className="compact-divider" />
          <div className="popover-hint-row">
            <span className="popover-hint-text">Drag or ← / → to orbit · Double-click to reset</span>
          </div>
        </div>
      </div>
    </div>
  )
}
