import React from 'react'
import {
  useTrainStore,
  type RenderQualityTier,
  type WeatherPreset
} from '../store/trainStore'
import { BIOME_REGISTRY } from '../world/BiomeRegistry'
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
              ['Night', 22.4]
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

export const MenuSheet: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const activeCarriage = useTrainStore((s) => s.activeCarriage)
  const currentBiomeId = useTrainStore((s) => s.currentBiomeId)
  const cabinLampsOn = useTrainStore((s) => s.cabinLampsOn)
  const stoveLit = useTrainStore((s) => s.stoveLit)
  const curtainsClosed = useTrainStore((s) => s.curtainsClosed)
  const targetCruiseKmh = useTrainStore((s) => s.targetCruiseKmh)
  const audioMuted = useTrainStore((s) => s.audioMuted)
  const masterVolume = useTrainStore((s) => s.masterVolume)
  const actions = useTrainStore((s) => s.actions)

  const setActiveCarriage = useTrainStore((s) => s.setActiveCarriage)
  const setCabinLampsOn = useTrainStore((s) => s.setCabinLampsOn)
  const setStoveLit = useTrainStore((s) => s.setStoveLit)
  const setCurtainsClosed = useTrainStore((s) => s.setCurtainsClosed)
  const setTargetCruiseKmh = useTrainStore((s) => s.setTargetCruiseKmh)
  const setMasterVolume = useTrainStore((s) => s.setMasterVolume)

  return (
    <div className="nordic-sheet menu-drawer" role="dialog" aria-label="Carriage and Journey Menu">
      <div className="drawer-header">
        <div>
          <div className="nordic-eyebrow">Nordic Express</div>
          <h3 className="drawer-title">Carriage &amp; Cabin</h3>
        </div>
        <button className="nordic-close-btn" onClick={onClose} aria-label="Close Menu">
          ×
        </button>
      </div>

      <div className="drawer-section">
        <span className="nordic-eyebrow">Global Route</span>
        <div className="text-option-row">
          {BIOME_REGISTRY.map((b) => (
            <button
              key={b.id}
              className={`nordic-link ${currentBiomeId === b.id ? 'active' : ''}`}
              onClick={() => {
                actions.jumpToBiome?.(b.id)
                onClose()
              }}
            >
              {b.shortLabel}
            </button>
          ))}
        </div>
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

      {!audioMuted && (
        <div className="drawer-section">
          <div className="drawer-section-head">
            <span className="nordic-eyebrow">Sound Volume</span>
            <span className="drawer-readout">{Math.round(masterVolume * 100)}%</span>
          </div>
          <input
            className="nordic-slider"
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={masterVolume}
            aria-label="Sound Volume"
            onChange={(e) => setMasterVolume(parseFloat(e.target.value))}
          />
        </div>
      )}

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
