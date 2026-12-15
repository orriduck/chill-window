import React from 'react'
import { useTrainStore, type CarriageId, type RenderQualityTier } from '../store/trainStore'
import { CABIN_PROP_CATALOG } from '../train/cabinThemes'
import type { CabinPropId } from '../train/cabinThemes'
import { RADIO_CHANNELS, type RadioChannelId } from '../audio/radioChannels'
import { FOCUS_PRESET_MINUTES, formatFocusCountdown } from '../systems/focusJourney'
import {
  IconAudio,
  IconAudioMuted,
  IconCarBistro,
  IconCarDeluxe,
  IconCarLounge,
  IconCarSleeper,
  IconClose,
  IconJournal,
  IconMusic,
  IconPropLamp,
  IconPropLaptop,
  IconPropPlant,
  IconPropSpeaker,
  IconPropThrow,
  IconRails,
  IconTimer
} from './HudIcons'

const CARRIAGE_CHIPS: readonly {
  id: CarriageId
  code: string
  label: string
  Icon: React.FC<{ size?: number }>
}[] = [
  { id: 'lounge', code: '02', label: 'Car 02 · 1st Class', Icon: IconCarLounge },
  { id: 'sleeper', code: '04', label: 'Car 04 · Nightjet Sleeper', Icon: IconCarSleeper },
  { id: 'deluxe', code: '05', label: 'Car 05 · Deluxe Suite', Icon: IconCarDeluxe },
  { id: 'bistro', code: '07', label: 'Car 07 · SBB Restaurant', Icon: IconCarBistro }
] as const

const PROP_ICON_MAP: Record<CabinPropId, React.FC<{ size?: number }>> = {
  gramophone: IconPropSpeaker,
  sketchbook: IconJournal,
  blanket: IconPropThrow,
  lantern: IconPropLamp,
  fern: IconPropPlant,
  spyglass: IconPropLaptop
}

const RADIO_SHORT_LABELS: Record<RadioChannelId, string> = {
  'felt-piano': 'Piano',
  'alpine-rhodes': 'Rhodes',
  'nocturne-strings': 'Strings',
  'minimalist-pulse': 'Pulse'
}

export const SoundPopover: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const audioMuted = useTrainStore((s) => s.audioMuted)
  const railsVolume = useTrainStore((s) => s.railsVolume)
  const radioVolume = useTrainStore((s) => s.radioVolume)
  const radioChannel = useTrainStore((s) => s.radioChannel)
  const actions = useTrainStore((s) => s.actions)

  const setRailsVolume = useTrainStore((s) => s.setRailsVolume)
  const setRadioVolume = useTrainStore((s) => s.setRadioVolume)

  return (
    <div className="nordic-sheet sound-drawer compact-drawer" role="dialog" aria-label="Sound and Focus Music">
      <div className="compact-drawer-bar">
        <button
          className={`compact-toggle-chip ${!audioMuted ? 'active' : ''}`}
          onClick={() => actions.toggleAudio?.()}
          aria-pressed={!audioMuted}
          aria-label={audioMuted ? 'Unmute Audio' : 'Mute Audio'}
          title={audioMuted ? 'Audio Muted (M)' : 'Audio Active (M)'}
        >
          {audioMuted ? <IconAudioMuted size={15} /> : <IconAudio size={15} />}
          <span>{audioMuted ? 'Off' : 'On'}</span>
        </button>
        <button className="compact-close-btn" onClick={onClose} aria-label="Close Sound">
          <IconClose size={14} />
        </button>
      </div>

      <div className="compact-slider-row">
        <span className="compact-row-icon" title="Rails & Environment">
          <IconRails size={15} />
        </span>
        <input
          className="nordic-slider"
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={railsVolume}
          aria-label="Rails and Environment Volume"
          onChange={(e) => setRailsVolume(parseFloat(e.target.value))}
        />
        <span className="compact-slider-pct">{Math.round(railsVolume * 100)}</span>
      </div>

      <div className="compact-slider-row">
        <span className="compact-row-icon" title="Focus Music">
          <IconMusic size={15} />
        </span>
        <input
          className="nordic-slider"
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={radioVolume}
          aria-label="Focus Music Volume"
          onChange={(e) => setRadioVolume(parseFloat(e.target.value))}
        />
        <span className="compact-slider-pct">{Math.round(radioVolume * 100)}</span>
      </div>

      <div className="compact-radio-grid" role="radiogroup" aria-label="Focus Music Channel">
        {RADIO_CHANNELS.map((ch) => (
          <button
            key={ch.id}
            role="radio"
            aria-checked={radioChannel === ch.id}
            aria-label={ch.label}
            title={`${ch.label} · ${ch.tagline}`}
            className={`compact-chip-btn ${radioChannel === ch.id ? 'active' : ''}`}
            onClick={() => actions.setRadioChannel?.(ch.id)}
          >
            {RADIO_SHORT_LABELS[ch.id]}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * Compact Icon-First Cabin Drawer:
 * - 4 compact carriage chips (`02`, `04`, `05`, `07` with carriage icons & hover tooltips)
 * - 6 compact prop toggle icons (Speaker, Journal, Throw, Lamp, Plant, Laptop)
 * - Compact Focus Timer row (`Off · 15 · 25 · 45 · 60`)
 * - Single canonical interior style (zero multi-theme switcher, zero verbose text clutter).
 * - Developer controls (`Display Clarity` & `Cruise Speed`) remain strictly gated behind `?debug=1` / `Shift+Alt+D`.
 */
export const MenuSheet: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const activeCarriage = useTrainStore((s) => s.activeCarriage)
  const enabledProps = useTrainStore((s) => s.enabledProps)
  const focusJourney = useTrainStore((s) => s.focusJourney)
  const debugMode = useTrainStore((s) => s.debugMode)
  const renderQuality = useTrainStore((s) => s.renderQuality)
  const targetCruiseKmh = useTrainStore((s) => s.targetCruiseKmh)

  const setActiveCarriage = useTrainStore((s) => s.setActiveCarriage)
  const toggleCabinProp = useTrainStore((s) => s.toggleCabinProp)
  const startFocus = useTrainStore((s) => s.startFocus)
  const stopFocus = useTrainStore((s) => s.stopFocus)
  const setRenderQuality = useTrainStore((s) => s.setRenderQuality)
  const setTargetCruiseKmh = useTrainStore((s) => s.setTargetCruiseKmh)

  return (
    <div className="nordic-sheet menu-drawer compact-drawer" role="dialog" aria-label="Cabin Menu">
      <div className="compact-drawer-bar">
        <div className="compact-carriage-grid" role="radiogroup" aria-label="Carriage">
          {CARRIAGE_CHIPS.map(({ id, code, label, Icon }) => (
            <button
              key={id}
              role="radio"
              aria-checked={activeCarriage === id}
              aria-label={label}
              title={label}
              data-tip={label}
              data-carriage={id}
              className={`compact-car-chip ${activeCarriage === id ? 'active' : ''}`}
              onClick={() => setActiveCarriage(id)}
            >
              <Icon size={15} />
              <span className="compact-car-code">{code}</span>
            </button>
          ))}
        </div>
        <button className="compact-close-btn" onClick={onClose} aria-label="Close Menu">
          <IconClose size={14} />
        </button>
      </div>

      <div className="compact-divider" />

      <div className="compact-prop-row" role="group" aria-label="Cabin Props">
        {CABIN_PROP_CATALOG.map((p) => {
          const on = enabledProps.includes(p.id)
          const PropIcon = PROP_ICON_MAP[p.id]
          return (
            <button
              key={p.id}
              className={`compact-prop-icon ${on ? 'active' : ''}`}
              aria-pressed={on}
              aria-label={p.label}
              title={p.label}
              data-tip={p.label}
              data-prop-id={p.id}
              onClick={() => toggleCabinProp(p.id)}
            >
              <PropIcon size={15} />
            </button>
          )
        })}
      </div>

      <div className="compact-divider" />

      <div className="compact-focus-row" role="group" aria-label="Focus Timer">
        <span className="compact-row-icon" title="Focus Timer">
          <IconTimer size={14} />
        </span>
        <button
          className={`compact-time-chip ${!focusJourney.active ? 'active' : ''}`}
          aria-pressed={!focusJourney.active}
          aria-label="Focus Off"
          onClick={() => stopFocus()}
        >
          Off
        </button>
        {FOCUS_PRESET_MINUTES.map((mins) => {
          const isCurrent = focusJourney.active && focusJourney.durationSec === mins * 60
          return (
            <button
              key={mins}
              className={`compact-time-chip ${isCurrent ? 'active' : ''}`}
              aria-pressed={isCurrent}
              aria-label={`Focus ${mins} minutes`}
              onClick={() => startFocus(mins)}
            >
              {mins}
            </button>
          )
        })}
        {focusJourney.active && (
          <span className="compact-focus-live">
            {formatFocusCountdown(focusJourney.remainingSec)}
          </span>
        )}
      </div>

      {debugMode && (
        <div className="drawer-section developer-section" data-testid="developer-section">
          <div className="drawer-section-head">
            <span className="nordic-eyebrow developer-eyebrow">Developer</span>
            <span className="developer-badge">Debug</span>
          </div>

          <div className="developer-control">
            <div className="drawer-section-head">
              <span className="developer-label">Display Clarity</span>
              {renderQuality === 'ultra' &&
                typeof window !== 'undefined' &&
                (window.devicePixelRatio || 1) < 1.95 && (
                  <span className="clarity-cap-whisper">
                    Capped ({(window.devicePixelRatio || 1).toFixed(1)}×)
                  </span>
                )}
            </div>
            <div className="text-option-row">
              {(
                [
                  ['eco', '1.0×'],
                  ['high', '1.5×'],
                  ['ultra', '2.0×']
                ] as [RenderQualityTier, string][]
              ).map(([qKey, label]) => (
                <button
                  key={qKey}
                  className={`nordic-link ${renderQuality === qKey ? 'active' : ''}`}
                  onClick={() => setRenderQuality(qKey)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="developer-control">
            <div className="drawer-section-head">
              <span className="developer-label">Cruise Speed</span>
              <span className="drawer-readout">{targetCruiseKmh} km/h</span>
            </div>
            <input
              className="nordic-slider"
              type="range"
              min={60}
              max={200}
              step={5}
              value={targetCruiseKmh}
              aria-label="Target Cruise Speed"
              onChange={(e) => setTargetCruiseKmh(parseFloat(e.target.value))}
            />
          </div>
        </div>
      )}
    </div>
  )
}
