import React from 'react'
import { useTrainStore, type CarriageId, type RenderQualityTier } from '../store/trainStore'
import { APP_VERSION_TAG } from '../core/assetVersion'
import { CABIN_PROP_CATALOG } from '../train/cabinThemes'
import type { CabinPropId } from '../train/cabinThemes'
import { IconDepart, IconHold, IconJournal, IconRouteAtlas } from './HudIcons'
import {
  IconCarBistro,
  IconCarDeluxe,
  IconCarLounge,
  IconCarSleeper,
  IconClose,
  IconPropLamp,
  IconPropLaptop,
  IconPropPlant,
  IconPropSpeaker,
  IconPropThrow
} from './PanelIcons'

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

/**
 * Monochrome Options Popover anchored above Block 8 of the bottom Solari bar:
 * - Route Atlas & Travel Journal modals
 * - Station dwell actions (Hold / Depart) strictly while stopped at a platform
 * - 4 carriage chips (`02`, `04`, `05`, `07`) & 6 cabin prop toggles
 * - Developer controls (`Display Clarity` & `Cruise Speed`) strictly gated behind `?debug=1` / `Shift+Alt+D`
 * - Discreet `/about` link & version tag
 */
export const MenuSheet: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const activeCarriage = useTrainStore((s) => s.activeCarriage)
  const enabledProps = useTrainStore((s) => s.enabledProps)
  const stationPhase = useTrainStore((s) => s.stationPhase)
  const stationHold = useTrainStore((s) => s.stationHold)
  const debugMode = useTrainStore((s) => s.debugMode)
  const renderQuality = useTrainStore((s) => s.renderQuality)
  const targetCruiseKmh = useTrainStore((s) => s.targetCruiseKmh)
  const actions = useTrainStore((s) => s.actions)

  const setActiveCarriage = useTrainStore((s) => s.setActiveCarriage)
  const setActiveDrawer = useTrainStore((s) => s.setActiveDrawer)
  const toggleCabinProp = useTrainStore((s) => s.toggleCabinProp)
  const setRenderQuality = useTrainStore((s) => s.setRenderQuality)
  const setTargetCruiseKmh = useTrainStore((s) => s.setTargetCruiseKmh)

  const showDwellActions = stationPhase === 'dwelling'

  return (
    <div
      className="nordic-sheet menu-drawer compact-drawer solari-popover solari-popover-options"
      role="dialog"
      aria-label="Options Menu"
    >
      <div className="compact-drawer-bar">
        <span className="popover-title">Options</span>
        <button className="compact-close-btn" onClick={onClose} aria-label="Close Menu">
          <IconClose size={14} />
        </button>
      </div>

      <div className="popover-action-list">
        <button
          className="popover-list-btn"
          onClick={() => setActiveDrawer('route')}
          aria-label="Route Atlas"
        >
          <IconRouteAtlas size={14} />
          <span className="popover-list-text">Route Atlas &amp; Timetable</span>
        </button>
        <button
          className="popover-list-btn"
          onClick={() => setActiveDrawer('journal')}
          aria-label="Travel Journal"
        >
          <IconJournal size={14} />
          <span className="popover-list-text">Travel Journal</span>
        </button>
      </div>

      {showDwellActions && (
        <>
          <div className="compact-divider" />
          <div className="popover-dwell-row">
            <button
              className={`popover-choice-btn ${stationHold ? 'active' : ''}`}
              onClick={() => actions.toggleStationHold?.()}
              aria-label={stationHold ? 'Release Hold' : 'Hold at Station'}
              aria-pressed={stationHold}
            >
              <IconHold size={14} />
              <span className="popover-choice-label">{stationHold ? 'Held' : 'Hold'}</span>
            </button>
            <button
              className="popover-choice-btn"
              onClick={() => actions.departNow?.()}
              aria-label="Depart Station"
            >
              <IconDepart size={14} />
              <span className="popover-choice-label">Depart</span>
            </button>
          </div>
        </>
      )}

      <div className="compact-divider" />

      <div className="popover-section-label">Carriage</div>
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

      <div className="compact-divider" />

      <div className="popover-section-label">Cabin Objects</div>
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

      <div className="compact-divider" />
      <div className="compact-footer-row">
        <a href="/about" className="compact-about-link">About &amp; Licenses</a>
        <a
          href="/about"
          className="compact-version-badge"
          data-testid="app-version"
          title="About & Licenses"
          aria-label={`About & Licenses (${APP_VERSION_TAG})`}
        >
          {APP_VERSION_TAG}
        </a>
      </div>
    </div>
  )
}
