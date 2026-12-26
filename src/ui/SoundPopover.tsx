import React, { useRef } from 'react'
import { useTrainStore } from '../store/trainStore'
import { RADIO_CHANNELS } from '../audio/radioChannels'
import { SelectedShape } from './SelectedShape'
import { IconClose, IconMusic, IconRails } from './PanelIcons'
import { useDialogFocus } from './useDialogFocus'

export const SoundPopover: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const dialogRef = useRef<HTMLDivElement>(null)
  const activeDrawer = useTrainStore((s) => s.activeDrawer)
  useDialogFocus(dialogRef, activeDrawer === 'sound', onClose)

  const railsVolume = useTrainStore((s) => s.railsVolume)
  const radioVolume = useTrainStore((s) => s.radioVolume)
  const radioChannel = useTrainStore((s) => s.radioChannel)
  const actions = useTrainStore((s) => s.actions)

  const setRailsVolume = useTrainStore((s) => s.setRailsVolume)
  const setRadioVolume = useTrainStore((s) => s.setRadioVolume)

  return (
    <div
      ref={dialogRef}
      className="nordic-sheet sound-drawer compact-drawer solari-popover solari-popover-audio"
      role="dialog"
      aria-label="Sound and Music"
    >
      <div className="compact-drawer-bar">
        <span className="sign-category"><IconMusic size={23} /></span>
        <span className="popover-title">Sound</span>
        <button type="button" className="compact-close-btn" onClick={onClose} aria-label="Close Sound">
          <IconClose size={14} />
        </button>
      </div>

      <div className="compact-slider-row">
        <span className="compact-row-icon" aria-hidden="true">
          <IconRails size={15} />
        </span>
        <span className="compact-slider-label" aria-hidden="true">Rails</span>
        <input
          className="nordic-slider"
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={railsVolume}
          data-dialog-initial-focus
          aria-valuetext={`${Math.round(railsVolume * 100)}%`}
          aria-label="Rails and Environment Volume"
          onChange={(e) => setRailsVolume(parseFloat(e.target.value))}
        />
        <span className="compact-slider-pct">{Math.round(railsVolume * 100)}%</span>
      </div>

      <div className="compact-slider-row">
        <span className="compact-row-icon" aria-hidden="true">
          <IconMusic size={15} />
        </span>
        <span className="compact-slider-label" aria-hidden="true">Music</span>
        <input
          className="nordic-slider"
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={radioVolume}
          aria-valuetext={`${Math.round(radioVolume * 100)}%`}
          aria-label="Background Music Volume"
          onChange={(e) => setRadioVolume(parseFloat(e.target.value))}
        />
        <span className="compact-slider-pct">{Math.round(radioVolume * 100)}%</span>
      </div>

      <div className="compact-divider" />

      <div className="popover-section-label">Background Music</div>
      <div
        className={`compact-radio-grid${RADIO_CHANNELS.length === 1 ? ' is-single' : ''}`}
        role="group"
        aria-label="Background Music"
      >
        <SelectedShape value={radioChannel} />
        {RADIO_CHANNELS.map((ch) => {
          const on = radioChannel === ch.id
          return (
            <button
              key={ch.id}
              type="button"
              aria-pressed={on}
              aria-label={ch.label}
              title={`${ch.label} · ${ch.tagline}`}
              data-track={ch.id}
              data-pick={ch.id}
              className={`compact-chip-btn compact-track-btn ${on ? 'active' : ''}`}
              onClick={() => actions.toggleBackgroundTrack?.(ch.id)}
            >
              <IconMusic size={14} />
              <span className="compact-track-name">{ch.shortLabel}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
