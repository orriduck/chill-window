import React from 'react'
import { useTrainStore, type RenderQualityTier } from '../store/trainStore'
import { CABIN_THEME_LIST } from '../train/cabinThemes'
import { CABIN_PROP_CATALOG } from '../train/cabinProps'
import { RADIO_CHANNELS } from '../audio/Soundscape'
import { FOCUS_PRESET_MINUTES, formatFocusCountdown } from '../systems/focusJourney'
import { formatLatLon, formatUtcOffset } from '../world/GlobalRailNetwork'
import {
  CARRIAGE_OPTIONS,
  KEYBIND_HINTS,
  formatClock12,
  formatTemperatureC,
  formatWeatherLabel
} from './nordicFormat'

/**
 * Featherweight Display Clarity popover (strictly read-only planetary climate telemetry;
 * zero manual time-of-day or weather override controls!).
 */
export const TimeLightPopover: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const timeOfDay = useTrainStore((s) => s.timeOfDay)
  const timezoneOffsetHours = useTrainStore((s) => s.timezoneOffsetHours)
  const weather = useTrainStore((s) => s.weather)
  const temperatureC = useTrainStore((s) => s.temperatureC)
  const latitudeDeg = useTrainStore((s) => s.latitudeDeg)
  const longitudeDeg = useTrainStore((s) => s.longitudeDeg)
  const activeLandformLabel = useTrainStore((s) => s.activeLandformLabel)
  const renderQuality = useTrainStore((s) => s.renderQuality)
  const setRenderQuality = useTrainStore((s) => s.setRenderQuality)

  return (
    <div className="nordic-sheet time-popover" role="dialog" aria-label="Display Clarity">
      <div className="drawer-header">
        <div>
          <div className="nordic-eyebrow">Live Conditions</div>
          <h3 className="drawer-title">Display Clarity</h3>
        </div>
        <button className="nordic-close-btn" onClick={onClose} aria-label="Close Display Clarity">
          ×
        </button>
      </div>

      <div className="drawer-section">
        <div className="drawer-section-head">
          <span className="nordic-eyebrow">Local Solar</span>
          <span className="drawer-readout">
            {formatClock12(timeOfDay)} {formatUtcOffset(timezoneOffsetHours)}
          </span>
        </div>
        <div className="drawer-section-head">
          <span className="nordic-eyebrow">Regional Weather</span>
          <span className="drawer-readout">
            {formatWeatherLabel(weather)} · {formatTemperatureC(temperatureC)}
          </span>
        </div>
        <div className="drawer-section-head">
          <span className="nordic-eyebrow">Position</span>
          <span className="drawer-readout">{formatLatLon(latitudeDeg, longitudeDeg)}</span>
        </div>
        <div className="drawer-section-head">
          <span className="nordic-eyebrow">Terrain</span>
          <span className="drawer-readout">{activeLandformLabel}</span>
        </div>
      </div>

      <div className="drawer-section">
        <div className="drawer-section-head">
          <span className="nordic-eyebrow">Render Clarity</span>
          {renderQuality === 'ultra' &&
            typeof window !== 'undefined' &&
            (window.devicePixelRatio || 1) < 1.95 && (
              <span className="clarity-cap-whisper">
                Capped by screen ({(window.devicePixelRatio || 1).toFixed(1)}×)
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
    </div>
  )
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
    <div className="nordic-sheet sound-drawer" role="dialog" aria-label="Soundscape and Cabin Radio">
      <div className="drawer-header">
        <div>
          <div className="nordic-eyebrow">Web Audio</div>
          <h3 className="drawer-title">Sound &amp; Radio</h3>
        </div>
        <button className="nordic-close-btn" onClick={onClose} aria-label="Close Sound">
          ×
        </button>
      </div>

      <div className="menu-list">
        <button
          className="menu-row"
          onClick={() => actions.toggleAudio?.()}
          aria-pressed={!audioMuted}
        >
          <span>Master Audio</span>
          <span className={`menu-row-meta ${!audioMuted ? 'on' : ''}`}>
            {audioMuted ? 'Muted' : 'Active'}
          </span>
        </button>
      </div>

      <div className="drawer-section">
        <div className="drawer-section-head">
          <span className="nordic-eyebrow">Rails &amp; Weather</span>
          <span className="drawer-readout">{Math.round(railsVolume * 100)}%</span>
        </div>
        <input
          className="nordic-slider"
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={railsVolume}
          aria-label="Rails and Weather Volume"
          onChange={(e) => setRailsVolume(parseFloat(e.target.value))}
        />
      </div>

      <div className="drawer-section">
        <div className="drawer-section-head">
          <span className="nordic-eyebrow">Cabin Radio</span>
          <span className="drawer-readout">{Math.round(radioVolume * 100)}%</span>
        </div>
        <input
          className="nordic-slider"
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={radioVolume}
          aria-label="Cabin Radio Volume"
          onChange={(e) => setRadioVolume(parseFloat(e.target.value))}
        />
        <div className="radio-channel-list" role="radiogroup" aria-label="Cabin Radio Channel">
          {RADIO_CHANNELS.map((ch) => (
            <button
              key={ch.id}
              role="radio"
              aria-checked={radioChannel === ch.id}
              className={`radio-channel-btn ${radioChannel === ch.id ? 'active' : ''}`}
              onClick={() => actions.setRadioChannel?.(ch.id)}
            >
              <span className="radio-channel-name">{ch.label}</span>
              <span className="radio-channel-tag">{ch.tagline}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export const MenuSheet: React.FC<{ onClose: () => void; onOpenAtlas: () => void }> = ({
  onClose,
  onOpenAtlas
}) => {
  const activeCarriage = useTrainStore((s) => s.activeCarriage)
  const cabinTheme = useTrainStore((s) => s.cabinTheme)
  const enabledProps = useTrainStore((s) => s.enabledProps)
  const cabinLampsOn = useTrainStore((s) => s.cabinLampsOn)
  const stoveLit = useTrainStore((s) => s.stoveLit)
  const curtainsClosed = useTrainStore((s) => s.curtainsClosed)
  const targetCruiseKmh = useTrainStore((s) => s.targetCruiseKmh)
  const focusJourney = useTrainStore((s) => s.focusJourney)
  const actions = useTrainStore((s) => s.actions)

  const setActiveCarriage = useTrainStore((s) => s.setActiveCarriage)
  const setCabinTheme = useTrainStore((s) => s.setCabinTheme)
  const toggleCabinProp = useTrainStore((s) => s.toggleCabinProp)
  const setCabinLampsOn = useTrainStore((s) => s.setCabinLampsOn)
  const setStoveLit = useTrainStore((s) => s.setStoveLit)
  const setCurtainsClosed = useTrainStore((s) => s.setCurtainsClosed)
  const setTargetCruiseKmh = useTrainStore((s) => s.setTargetCruiseKmh)
  const startFocus = useTrainStore((s) => s.startFocus)
  const stopFocus = useTrainStore((s) => s.stopFocus)

  return (
    <div className="nordic-sheet menu-drawer" role="dialog" aria-label="Carriage and Journey Menu">
      <div className="drawer-header">
        <div>
          <div className="nordic-eyebrow">Global Rail Express</div>
          <h3 className="drawer-title">Living Cabin</h3>
        </div>
        <button className="nordic-close-btn" onClick={onClose} aria-label="Close Menu">
          ×
        </button>
      </div>

      <div className="drawer-section">
        <span className="nordic-eyebrow">Active Carriage</span>
        <div className="text-option-row">
          {CARRIAGE_OPTIONS.map((c) => (
            <button
              key={c.id}
              className={`nordic-link ${activeCarriage === c.id ? 'active' : ''}`}
              onClick={() => setActiveCarriage(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="drawer-section">
        <span className="nordic-eyebrow">Interior Theme</span>
        <div className="text-option-row">
          {CABIN_THEME_LIST.map((t) => (
            <button
              key={t.id}
              className={`nordic-link ${cabinTheme === t.id ? 'active' : ''}`}
              onClick={() => setCabinTheme(t.id)}
              title={t.subtitle}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="drawer-section">
        <span className="nordic-eyebrow">Cozy Props</span>
        <div className="text-option-row props-row">
          {CABIN_PROP_CATALOG.map((p) => {
            const on = enabledProps.includes(p.id)
            return (
              <button
                key={p.id}
                className={`nordic-link ${on ? 'active' : ''}`}
                aria-pressed={on}
                onClick={() => toggleCabinProp(p.id)}
              >
                {p.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="menu-list">
        <button
          className="menu-row"
          onClick={() => setCabinLampsOn(!cabinLampsOn)}
          aria-pressed={cabinLampsOn}
        >
          <span>Cabin Lamps</span>
          <span className={`menu-row-meta ${cabinLampsOn ? 'on' : ''}`}>
            {cabinLampsOn ? 'On' : 'Off'}
          </span>
        </button>

        <button
          className="menu-row"
          onClick={() => setStoveLit(!stoveLit)}
          aria-pressed={stoveLit}
        >
          <span>Parlor Stove</span>
          <span className={`menu-row-meta ${stoveLit ? 'on' : ''}`}>
            {stoveLit ? 'Lit' : 'Off'}
          </span>
        </button>

        <button
          className="menu-row"
          onClick={() => setCurtainsClosed(!curtainsClosed)}
          aria-pressed={curtainsClosed}
        >
          <span>Linen Curtains</span>
          <span className={`menu-row-meta ${curtainsClosed ? 'on' : ''}`}>
            {curtainsClosed ? 'Drawn' : 'Open'}
          </span>
        </button>

        <button className="menu-row" onClick={onOpenAtlas}>
          <span>Global Rail Atlas</span>
          <span className="menu-row-meta">12 Stations</span>
        </button>

        <button
          className="menu-row"
          onClick={() => {
            actions.resetCamera?.()
            onClose()
          }}
        >
          <span>Reset Camera</span>
          <span className="menu-row-meta">R</span>
        </button>
      </div>

      <div className="drawer-section">
        <div className="drawer-section-head">
          <span className="nordic-eyebrow">Focus Journey</span>
          <span className="drawer-readout">
            {focusJourney.active ? formatFocusCountdown(focusJourney.remainingSec) : 'Off'}
          </span>
        </div>
        <div className="text-option-row">
          {FOCUS_PRESET_MINUTES.map((mins) => (
            <button
              key={mins}
              className={`nordic-link ${
                focusJourney.active && focusJourney.durationSec === mins * 60 ? 'active' : ''
              }`}
              onClick={() => startFocus(mins)}
            >
              {mins}m
            </button>
          ))}
          {focusJourney.active && (
            <button className="nordic-link" onClick={() => stopFocus()}>
              Stop
            </button>
          )}
        </div>
      </div>

      <div className="drawer-section">
        <div className="drawer-section-head">
          <span className="nordic-eyebrow">Cruise Speed</span>
          <span className="drawer-readout">{targetCruiseKmh} km/h</span>
        </div>
        <input
          className="nordic-slider"
          type="range"
          min={30}
          max={140}
          step={5}
          value={targetCruiseKmh}
          aria-label="Target Cruise Speed"
          onChange={(e) => setTargetCruiseKmh(parseFloat(e.target.value))}
        />
      </div>

      <div className="drawer-section">
        <span className="nordic-eyebrow">Shortcuts</span>
        <div className="keybind-grid">
          {KEYBIND_HINTS.map(([kbd, desc]) => (
            <div key={kbd} className="keybind-item">
              <span className="keybind-kbd">{kbd}</span>
              <span className="keybind-desc">{desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
