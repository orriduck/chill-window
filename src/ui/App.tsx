import React, { useEffect, useState } from 'react'
import { useTrainStore, type CameraMode } from '../store/trainStore'
import { MenuSheet, SoundPopover, TimeLightPopover } from './NordicDrawers'
import { RouteAtlasModal } from './RouteAtlasModal'
import { formatFocusCountdown } from '../systems/focusJourney'
import {
  formatEtaShort,
  formatSolarWeatherReadout,
  formatStationStatus
} from './nordicFormat'

const VIEW_MODES: readonly { id: CameraMode; label: string }[] = [
  { id: 'window', label: 'Window' },
  { id: 'cabin', label: 'Cabin' },
  { id: 'exterior', label: 'Exterior' },
  { id: 'platform', label: 'Platform' }
] as const

export const App: React.FC = () => {
  const ready = useTrainStore((s) => s.ready)
  const bootError = useTrainStore((s) => s.bootError)
  const loadingStatus = useTrainStore((s) => s.loadingStatus)
  const cameraMode = useTrainStore((s) => s.cameraMode)
  const activeSeatLabel = useTrainStore((s) => s.activeSeatLabel)
  const seatCount = useTrainStore((s) => s.seatCount)
  const timeOfDay = useTrainStore((s) => s.timeOfDay)
  const timezoneOffsetHours = useTrainStore((s) => s.timezoneOffsetHours)
  const daylightFactor = useTrainStore((s) => s.daylightFactor)
  const snowCover = useTrainStore((s) => s.snowCover)
  const weather = useTrainStore((s) => s.weather)
  const temperatureC = useTrainStore((s) => s.temperatureC)
  const speedKmh = useTrainStore((s) => s.speedKmh)
  const stationPhase = useTrainStore((s) => s.stationPhase)
  const stationHold = useTrainStore((s) => s.stationHold)
  const dwellRemainingSec = useTrainStore((s) => s.dwellRemainingSec)
  const currentBiomeName = useTrainStore((s) => s.currentBiomeName)
  const activeLandformLabel = useTrainStore((s) => s.activeLandformLabel)
  const nextStationName = useTrainStore((s) => s.nextStationName)
  const nextStationDistanceM = useTrainStore((s) => s.nextStationDistanceM)
  const nextStationEtaSec = useTrainStore((s) => s.nextStationEtaSec)
  const currentStationName = useTrainStore((s) => s.currentStationName)
  const audioMuted = useTrainStore((s) => s.audioMuted)
  const focusJourney = useTrainStore((s) => s.focusJourney)
  const activeDrawer = useTrainStore((s) => s.activeDrawer)
  const toastMessage = useTrainStore((s) => s.toastMessage)
  const biomeIlluminatedUntil = useTrainStore((s) => s.biomeIlluminatedUntil)
  const hoveredInteractable = useTrainStore((s) => s.hoveredInteractable)
  const carriageTransitionActive = useTrainStore((s) => s.carriageTransitionActive)
  const actions = useTrainStore((s) => s.actions)

  const setCameraMode = useTrainStore((s) => s.setCameraMode)
  const setActiveDrawer = useTrainStore((s) => s.setActiveDrawer)
  const toggleDrawer = useTrainStore((s) => s.toggleDrawer)
  const showToast = useTrainStore((s) => s.showToast)

  const [placeIlluminated, setPlaceIlluminated] = useState(false)

  useEffect(() => {
    if (!toastMessage) return
    const timer = window.setTimeout(() => showToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toastMessage, showToast])

  useEffect(() => {
    const remainingMs = biomeIlluminatedUntil - Date.now()
    if (remainingMs <= 0) {
      setPlaceIlluminated(false)
      return
    }
    setPlaceIlluminated(true)
    const timer = window.setTimeout(() => setPlaceIlluminated(false), remainingMs)
    return () => window.clearTimeout(timer)
  }, [biomeIlluminatedUntil])

  if (bootError) {
    return (
      <div className="loading-screen" role="alert" aria-live="assertive">
        <div className="nordic-sheet boot-error-card">
          <div className="loading-sub">Renderer Unavailable</div>
          <h1 className="loading-title">Chill Window</h1>
          <p className="boot-error-detail">{bootError}</p>
          <button
            className="boot-retry-btn"
            onClick={() => window.location.reload()}
          >
            Retry Journey
          </button>
        </div>
      </div>
    )
  }

  if (!ready) {
    return (
      <div className="loading-screen" role="status" aria-live="polite">
        <div className="loading-sub">Global Scenic Railway</div>
        <h1 className="loading-title">Chill Window</h1>
        <div className="loading-progress">{loadingStatus}</div>
      </div>
    )
  }

  const topScrimOpacity = Math.min(1, Math.max(0.18, daylightFactor * snowCover))
  const bottomScrimOpacity = Math.min(1, Math.max(0.42, daylightFactor * snowCover))
  const stationInfo = formatStationStatus({
    phase: stationPhase,
    hold: stationHold,
    dwellRemainingSec,
    nextStationName,
    nextStationDistanceM,
    currentStationName
  })

  const placeTitle =
    stationPhase === 'dwelling' && currentStationName
      ? currentStationName
      : activeLandformLabel

  const showHoverTag =
    hoveredInteractable !== null && (cameraMode === 'window' || cameraMode === 'cabin')
  const hoverTagX = hoveredInteractable
    ? Math.min(
        (typeof window !== 'undefined' ? window.innerWidth : 1440) - 210,
        Math.max(18, hoveredInteractable.screenX + 14)
      )
    : 0
  const hoverTagY = hoveredInteractable
    ? Math.max(18, hoveredInteractable.screenY - 28)
    : 0

  return (
    <div className="hud-shell">
      <div
        className={`carriage-transition-veil ${carriageTransitionActive ? 'active' : ''}`}
        aria-hidden="true"
      />
      {showHoverTag && hoveredInteractable && (
        <div
          className="diegetic-hover-tag"
          style={{ left: `${hoverTagX}px`, top: `${hoverTagY}px` }}
          aria-live="off"
        >
          <span className="diegetic-hover-label">{hoveredInteractable.label}</span>
          {hoveredInteractable.stateText && (
            <>
              <span className="diegetic-hover-dot">·</span>
              <span className="diegetic-hover-state">{hoveredInteractable.stateText}</span>
            </>
          )}
        </div>
      )}
      <div className="hud-edge-scrim hud-edge-scrim-top" style={{ opacity: topScrimOpacity }} />
      <div className="hud-edge-scrim hud-edge-scrim-bottom" style={{ opacity: bottomScrimOpacity }} />
      {toastMessage && <div className="toast-banner">{toastMessage}</div>}

      {activeDrawer === 'route' && (
        <RouteAtlasModal onClose={() => setActiveDrawer('none')} />
      )}

      {/* Top Row: Pure Borderless Floating Editorial Typography */}
      <div className="hud-top">
        <div className={`place-whisper ${placeIlluminated ? 'illuminated' : ''}`}>
          <span className="place-eyebrow">{currentBiomeName}</span>
          <span className="place-title">{placeTitle}</span>
        </div>

        <div className="top-right-wrap">
          <button
            className={`time-trigger ${activeDrawer === 'time' ? 'active' : ''}`}
            onClick={() => toggleDrawer('time')}
            aria-expanded={activeDrawer === 'time'}
          >
            <span className="time-trigger-clock">
              {formatSolarWeatherReadout(timeOfDay, timezoneOffsetHours, weather, temperatureC)}
            </span>
            <span className="time-trigger-meta">Display Clarity</span>
          </button>

          {activeDrawer === 'time' && (
            <TimeLightPopover onClose={() => setActiveDrawer('none')} />
          )}
        </div>
      </div>

      {/* Bottom Row: Speed | View Switcher + Dwelling Action | Route / Sound / Menu */}
      <div className="hud-bottom">
        <div className="speed-cluster">
          <div className="station-whisper">
            <span>{stationInfo.primary}</span>
            <span className="editorial-dot">·</span>
            <span className="station-whisper-accent">{stationInfo.detail}</span>
          </div>
          <div className="speed-readout-row">
            <span className="speed-num">{speedKmh}</span>
            <span className="speed-unit">KM/H</span>
            {focusJourney.active && (
              <span className="focus-whisper">
                FOCUS · {formatFocusCountdown(focusJourney.remainingSec)}
              </span>
            )}
          </div>
        </div>

        <div className="center-nav-wrap">
          <div
            className={`contextual-station-row ${
              activeDrawer === 'menu' || activeDrawer === 'sound' ? 'drawer-hidden' : ''
            }`}
          >
            {stationPhase === 'dwelling' ? (
              <>
                <button
                  className={`editorial-btn subtle ${stationHold ? 'active' : ''}`}
                  onClick={() => actions.toggleStationHold?.()}
                >
                  {stationHold ? 'Held' : 'Hold'}
                </button>
                <span className="editorial-dot">·</span>
                <button
                  className="editorial-btn subtle"
                  onClick={() => actions.departNow?.()}
                >
                  Depart
                </button>
                {cameraMode === 'window' && seatCount > 1 && (
                  <>
                    <span className="editorial-dot">·</span>
                    <button
                      className="editorial-btn subtle"
                      onClick={() => actions.cycleSeat?.(1)}
                      title="Switch seat ([ / ])"
                    >
                      Seat · {activeSeatLabel}
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                <span className="eta-whisper" aria-live="off">
                  Next Stop · {formatEtaShort(nextStationEtaSec)}
                </span>
                {cameraMode === 'window' && seatCount > 1 && (
                  <>
                    <span className="editorial-dot">·</span>
                    <button
                      className="editorial-btn subtle"
                      onClick={() => actions.cycleSeat?.(1)}
                      title="Switch seat ([ / ])"
                    >
                      Seat · {activeSeatLabel}
                    </button>
                  </>
                )}
              </>
            )}
          </div>

          <div className="view-switcher-row" role="tablist" aria-label="Camera Views">
            {VIEW_MODES.map((vm, idx) => (
              <React.Fragment key={vm.id}>
                {idx > 0 && <span className="editorial-dot">·</span>}
                <button
                  role="tab"
                  aria-selected={cameraMode === vm.id}
                  className={`editorial-btn ${cameraMode === vm.id ? 'active' : ''}`}
                  onClick={() => setCameraMode(vm.id)}
                >
                  {vm.label}
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="bottom-right-wrap">
          {activeDrawer === 'sound' && (
            <SoundPopover onClose={() => setActiveDrawer('none')} />
          )}
          {activeDrawer === 'menu' && (
            <MenuSheet
              onClose={() => setActiveDrawer('none')}
              onOpenAtlas={() => setActiveDrawer('route')}
            />
          )}

          <div
            className={`whisper-links ${
              activeDrawer === 'menu' || activeDrawer === 'sound' || activeDrawer === 'route'
                ? 'open'
                : ''
            }`}
          >
            <button
              className={`whisper-link ${activeDrawer === 'route' ? 'active' : ''}`}
              onClick={() => toggleDrawer('route')}
              aria-expanded={activeDrawer === 'route'}
            >
              Route
            </button>
            <span className="editorial-dot">·</span>
            <button
              className={`whisper-link ${
                activeDrawer === 'sound' || !audioMuted ? 'active' : ''
              }`}
              onClick={() => toggleDrawer('sound')}
              aria-expanded={activeDrawer === 'sound'}
            >
              {audioMuted ? 'Sound' : 'Sound On'}
            </button>
            <span className="editorial-dot">·</span>
            <button
              className={`whisper-link ${activeDrawer === 'menu' ? 'active' : ''}`}
              onClick={() => toggleDrawer('menu')}
              aria-expanded={activeDrawer === 'menu'}
            >
              Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
