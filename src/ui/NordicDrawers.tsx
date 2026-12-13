import React from 'react'
import {
  useTrainStore,
  type RenderQualityTier,
  type WeatherPreset
} from '../store/trainStore'
import { CABIN_THEME_LIST } from '../train/cabinThemes'
import { CABIN_PROP_CATALOG } from '../train/cabinProps'
import { RADIO_CHANNELS } from '../audio/Soundscape'
import { FOCUS_PRESET_MINUTES, formatFocusCountdown } from '../systems/focusJourney'
import { CARRIAGE_OPTIONS, KEYBIND_HINTS, formatClock12 } from './nordicFormat'

export const TimeLightPopover: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const timeOfDay = useTrainStore((s) => s.timeOfDay)
  const autoTimeCycle = useTrainStore((s) => s.autoTimeCycle)
  const weather = useTrainStore((s) => s.weather)
  const renderQuality = useTrainStore((s) => s.renderQuality)

  const setTimeOfDay = useTrainStore((s) => s.setTimeOfDay)
  const setAutoTimeCycle = useTrainStore((s) => s.setAutoTimeCycle)
  const setWeather = useTrainStore((s) => s.setWeather)
  const setRenderQuality = useTrainStore((s) => s.setRenderQuality)

  return (
    <div className="nordic-sheet time-popover" role="dialog" aria-label="Time and Light">
      <div className="drawer-header">
        <div>
          <div className="nordic-eyebrow">Atmosphere</div>
          <h3 className="drawer-title">Time &amp; Weather</h3>
        </div>
        <button className="nordic-close-btn" onClick={onClose} aria-label="Close Time and Weather">
          ×
        </button>
      </div>

      <div className="drawer-section">
        <div className="drawer-section-head">
          <span className="nordic-eyebrow">Solar Time</span>
          <span className="drawer-readout">{formatClock12(timeOfDay)}</span>
        </div>
        <input
          className="nordic-slider"
          type="range"
          min={0}
          max={24}
          step={0.05}
          value={timeOfDay}
          aria-label="Time of Day"
          onChange={(e) => setTimeOfDay(parseFloat(e.target.value))}
        />
        <div className="text-option-row">
          {(
            [
              ['Dawn', 6.5],
              ['Noon', 12.4],
              ['Golden', 16.67],
              ['Night', 22.6]
            ] as const
          ).map(([label, hr]) => (
            <button
              key={label}
              className={`nordic-link ${Math.abs(timeOfDay - hr) < 0.85 ? 'active' : ''}`}
              onClick={() => setTimeOfDay(hr)}
            >
              {label}
            </button>
          ))}
          <button
            className={`nordic-link ${autoTimeCycle ? 'active' : ''}`}
            onClick={() => setAutoTimeCycle(!autoTimeCycle)}
          >
            {autoTimeCycle ? 'Flow' : 'Still'}
          </button>
        </div>
      </div>

      <div className="drawer-section">
        <span className="nordic-eyebrow">Weather</span>
        <div className="text-option-row">
          {(
            [
              ['clear', 'Clear'],
              ['snow', 'Snow'],
              ['rain', 'Rain'],
              ['mist', 'Mist']
            ] as [WeatherPreset, string][]
          ).map(([wKey, label]) => (
            <button
              key={wKey}
              className={`nordic-link ${weather === wKey ? 'active' : ''}`}
              onClick={() => setWeather(wKey)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="drawer-section">
        <span className="nordic-eyebrow">Clarity</span>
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
          <div className="nordic-eyebrow">Nordic Express</div>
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
          <span>Global Route Atlas</span>
          <span className="menu-row-meta">5 Biomes</span>
        </button>

        <button
          className="menu-row"
          onClick={() => {
            actions.approachNextStation?.()
            onClose()
          }}
        >
          <span>Approach Next Stop</span>
          <span className="menu-row-meta">Jump</span>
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
