import React from 'react'
import { useTrainStore, type RenderQualityTier } from '../store/trainStore'
import { CABIN_THEME_LIST } from '../train/cabinThemes'
import { CABIN_PROP_CATALOG } from '../train/cabinProps'
import { RADIO_CHANNELS } from '../audio/radioChannels'
import { FOCUS_PRESET_MINUTES, formatFocusCountdown } from '../systems/focusJourney'
import { CARRIAGE_OPTIONS } from './nordicFormat'

export const SoundPopover: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const audioMuted = useTrainStore((s) => s.audioMuted)
  const railsVolume = useTrainStore((s) => s.railsVolume)
  const radioVolume = useTrainStore((s) => s.radioVolume)
  const radioChannel = useTrainStore((s) => s.radioChannel)
  const actions = useTrainStore((s) => s.actions)

  const setRailsVolume = useTrainStore((s) => s.setRailsVolume)
  const setRadioVolume = useTrainStore((s) => s.setRadioVolume)

  return (
    <div className="nordic-sheet sound-drawer" role="dialog" aria-label="Soundscape and Focus Music">
      <div className="drawer-header">
        <div>
          <div className="nordic-eyebrow">Web Audio</div>
          <h3 className="drawer-title">Sound &amp; Focus</h3>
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
          <span className="nordic-eyebrow">Rails &amp; Environment</span>
          <span className="drawer-readout">{Math.round(railsVolume * 100)}%</span>
        </div>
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
      </div>

      <div className="drawer-section">
        <div className="drawer-section-head">
          <span className="nordic-eyebrow">Focus Music</span>
          <span className="drawer-readout">{Math.round(radioVolume * 100)}%</span>
        </div>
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
        <div className="radio-channel-list" role="radiogroup" aria-label="Focus Music Channel">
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

/**
 * Streamlined Passenger Cabin Drawer:
 * Strictly 4 serene sections (Carriage, Atmosphere, Cabin Props, Focus Journey)
 * plus a whisper-quiet 1-line diegetic hint. Developer controls (`Display Clarity` &
 * `Cruise Speed`) are gated exclusively behind `?debug=1` or `Shift+Alt+D`.
 */
export const MenuSheet: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const activeCarriage = useTrainStore((s) => s.activeCarriage)
  const cabinTheme = useTrainStore((s) => s.cabinTheme)
  const enabledProps = useTrainStore((s) => s.enabledProps)
  const focusJourney = useTrainStore((s) => s.focusJourney)
  const debugMode = useTrainStore((s) => s.debugMode)
  const renderQuality = useTrainStore((s) => s.renderQuality)
  const targetCruiseKmh = useTrainStore((s) => s.targetCruiseKmh)

  const setActiveCarriage = useTrainStore((s) => s.setActiveCarriage)
  const setCabinTheme = useTrainStore((s) => s.setCabinTheme)
  const toggleCabinProp = useTrainStore((s) => s.toggleCabinProp)
  const startFocus = useTrainStore((s) => s.startFocus)
  const stopFocus = useTrainStore((s) => s.stopFocus)
  const setActiveDrawer = useTrainStore((s) => s.setActiveDrawer)
  const setRenderQuality = useTrainStore((s) => s.setRenderQuality)
  const setTargetCruiseKmh = useTrainStore((s) => s.setTargetCruiseKmh)

  return (
    <div className="nordic-sheet menu-drawer" role="dialog" aria-label="Living Cabin Menu">
      <div className="drawer-header">
        <div>
          <div className="nordic-eyebrow">16-Car SBB Giruno</div>
          <h3 className="drawer-title">Living Cabin</h3>
        </div>
        <button className="nordic-close-btn" onClick={onClose} aria-label="Close Menu">
          ×
        </button>
      </div>

      <div className="drawer-section">
        <span className="nordic-eyebrow">Carriage</span>
        <div className="text-option-row carriage-option-row">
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
        <span className="nordic-eyebrow">Atmosphere</span>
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
        <div className="drawer-section-head">
          <span className="nordic-eyebrow">Cabin Props</span>
          <button
            className="nordic-link active"
            onClick={() => setActiveDrawer('journal')}
          >
            Open Travel Journal
          </button>
        </div>
        <div className="props-pill-grid">
          {CABIN_PROP_CATALOG.map((p) => {
            const on = enabledProps.includes(p.id)
            return (
              <button
                key={p.id}
                className={`prop-pill ${on ? 'active' : ''}`}
                aria-pressed={on}
                onClick={() => toggleCabinProp(p.id)}
              >
                {p.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="drawer-section">
        <div className="drawer-section-head">
          <span className="nordic-eyebrow">Focus Journey</span>
          <span className="drawer-readout">
            {focusJourney.active ? formatFocusCountdown(focusJourney.remainingSec) : 'Off'}
          </span>
        </div>
        <div className="text-option-row focus-option-row">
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

      <div className="drawer-footer-hint">
        Click lights, blinds, curtains, doors, coffee &amp; journal directly · [ / ] seat · R recenter
      </div>
    </div>
  )
}
