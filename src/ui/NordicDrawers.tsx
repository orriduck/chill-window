import React, { useRef } from 'react'
import { useTrainStore, type RenderQualityTier } from '../store/trainStore'
import { APP_VERSION_TAG } from '../core/assetVersion'
import { IconCabinMenu, IconDepart, IconHold, IconJournal, IconRouteAtlas } from './HudIcons'
import { CarriageChips } from './CarriageChips'
import { IconClose } from './PanelIcons'
import { useDialogFocus } from './useDialogFocus'

/**
 * Monochrome Options Popover anchored above Block 8 of the bottom Solari bar:
 * - Itinerary & Travel Journal modals
 * - Station dwell actions (Hold / Depart) strictly while stopped at a platform
 * - The eight coaches; those without an interior are disabled
 * - Developer controls (`Display Clarity` & `Cruise Speed`) strictly gated behind `?debug=1` / `Shift+Alt+D`
 * - Discreet `/about` link & version tag
 */
export const MenuSheet: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const dialogRef = useRef<HTMLDivElement>(null)
  const activeDrawer = useTrainStore((s) => s.activeDrawer)
  useDialogFocus(dialogRef, activeDrawer === 'menu', onClose)

  const stationPhase = useTrainStore((s) => s.stationPhase)
  const stationHold = useTrainStore((s) => s.stationHold)
  const legLoading = useTrainStore((s) => s.legLoadingPercent)
  const debugMode = useTrainStore((s) => s.debugMode)
  const debugCabinHidden = useTrainStore((s) => s.debugCabinHidden)
  const renderQuality = useTrainStore((s) => s.renderQuality)
  const targetCruiseKmh = useTrainStore((s) => s.targetCruiseKmh)
  const actions = useTrainStore((s) => s.actions)

  const setActiveDrawer = useTrainStore((s) => s.setActiveDrawer)
  const setRenderQuality = useTrainStore((s) => s.setRenderQuality)
  const setTargetCruiseKmh = useTrainStore((s) => s.setTargetCruiseKmh)

  const serviceEnded = useTrainStore(s => s.serviceEnded)
  const showDwellActions = stationPhase === 'dwelling' && !serviceEnded

  return (
    <div
      ref={dialogRef}
      className="nordic-sheet menu-drawer compact-drawer solari-popover solari-popover-options"
      role="dialog"
      aria-label="Options Menu"
    >
      <div className="compact-drawer-bar">
        <span className="sign-category"><IconCabinMenu size={23} /></span>
        <span className="popover-title">Options</span>
        <button type="button" className="compact-close-btn" onClick={onClose} aria-label="Close Menu">
          <IconClose size={14} />
        </button>
      </div>

      <div className="menu-actions">
        <button
          type="button"
          className="popover-choice-btn"
          data-dialog-initial-focus
          onClick={() => setActiveDrawer('route')}
          aria-label="Itinerary"
        >
          <IconRouteAtlas size={14} />
          <span>{serviceEnded ? 'Choose station' : 'Itinerary'}</span>
        </button>
        <button
          className="popover-choice-btn"
          onClick={() => setActiveDrawer('journal')}
          aria-label="Travel Journal"
        >
          <IconJournal size={14} />
          <span>Journal</span>
        </button>
        {showDwellActions && (
          <>
            <button
              className={`popover-choice-btn ${stationHold ? 'active' : ''}`}
              onClick={() => actions.toggleStationHold?.()}
              aria-label={stationHold ? 'Release Hold' : 'Hold at Station'}
              aria-pressed={stationHold}
            >
              <IconHold size={14} />
              <span key={String(stationHold)} className="popover-choice-label swap-in">{stationHold ? 'Held' : 'Hold'}</span>
            </button>
            <button
              className={`popover-choice-btn ${legLoading === null ? '' : 'loading-cell'}`}
              style={{ '--load': `${legLoading}%` } as React.CSSProperties}
              onClick={() => actions.departNow?.()}
              disabled={legLoading !== null}
              aria-label={legLoading === null ? 'Depart Station' : `Depart Station, loading the next leg, ${legLoading}%`}
            >
              <IconDepart size={14} />
              <span key={String(legLoading === null)} className="popover-choice-label swap-in">{legLoading === null ? 'Depart' : `${legLoading}%`}</span>
            </button>
          </>
        )}
      </div>

      <div className="compact-divider" />

      <CarriageChips />

      {debugMode && (
        <div className="drawer-section developer-section" data-testid="developer-section">
          <div className="drawer-section-head">
            <span className="nordic-eyebrow developer-eyebrow">Developer</span>
            <span className="developer-badge">Debug</span>
          </div>

          <button
            type="button"
            className="popover-choice-btn debug-cabin-toggle"
            aria-label="Hide cabin for inspection"
            aria-pressed={debugCabinHidden}
            onClick={() => useTrainStore.setState({ debugCabinHidden: !debugCabinHidden })}
          >
            {debugCabinHidden ? 'Show cabin' : 'Hide cabin'}
          </button>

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
