import React, { Suspense, lazy, useEffect, useState } from 'react'
import { resolveMutedPreviewMode, useTrainStore, type CameraMode, type JumpLoading } from '../store/trainStore'
import { PlaceLine, PlacePanel } from './PlacePanel'
import { ViewpointFadeOverlay } from './ViewpointFadeOverlay'
import type { RegionId } from '../world/regions/RegionSpec'
import { APP_VERSION_TAG } from '../core/assetVersion'
import { resolveShortcutAction } from './keyboardShortcuts'
import {
  formatClock24,
  formatNextStop
} from './nordicFormat'
import {
  IconAudio,
  IconAudioMuted,
  IconCabinMenu,
  IconDepart,
  IconExteriorTrain,
  IconHold,
  IconJournal,
  IconNextStop,
  IconRecenter,
  IconRouteAtlas,
  IconSeatSwitch,
  IconWeatherClear,
  IconWeatherMist,
  IconWeatherNight,
  IconWeatherRain,
  IconWeatherSnow,
  IconWindowView
} from './HudIcons'

const loadRouteAtlasModal = () =>
  import('./RouteAtlasModal').then((m) => ({ default: m.RouteAtlasModal }))

const LazyRouteAtlasModal = lazy(loadRouteAtlasModal)

const LazyMenuSheet = lazy(() => import('./NordicDrawers').then((m) => ({ default: m.MenuSheet })))
const LazySoundPopover = lazy(() => import('./SoundPopover').then((m) => ({ default: m.SoundPopover })))
const LazyTravelJournalModal = lazy(() =>
  import('./TravelJournalModal').then((m) => ({ default: m.TravelJournalModal }))
)

const VIEW_MODES: readonly {
  id: CameraMode
  label: string
  shortcut: string
  Icon: React.FC<{ size?: number }>
}[] = [
  { id: 'window', label: 'Window', shortcut: '1', Icon: IconWindowView },
  { id: 'exterior', label: 'Exterior', shortcut: '2', Icon: IconExteriorTrain }
] as const

const DIAL_TICKS = Array.from({ length: 12 }, (_, idx) => idx)
const DIAL_RADIUS = 26
const DIAL_CIRCUMFERENCE = 2 * Math.PI * DIAL_RADIUS

interface EditorialLoadingCurtainProps {
  title?: string
  loadingProgress: number
  loadingStage: string
  detail?: string
  choosing: boolean
  revealing: boolean
  hasSavedRide: boolean
  country: string
  regionId: RegionId
  onContinue: () => void
  onChooseStation: () => void
}

const EditorialLoadingCurtain: React.FC<EditorialLoadingCurtainProps> = ({
  title = 'Chill Window',
  loadingProgress,
  loadingStage,
  detail,
  choosing,
  revealing,
  hasSavedRide,
  country,
  regionId,
  onContinue,
  onChooseStation
}) => {
  const clampedPct = choosing ? 100 : Math.max(0, Math.min(100, Math.round(loadingProgress)))
  const strokeOffset = DIAL_CIRCUMFERENCE * (1 - clampedPct / 100)

  return (
    <div
      className={`loading-screen ${choosing ? 'is-choosing' : ''} ${revealing ? 'is-revealing' : ''}`}
      role={choosing ? 'dialog' : 'status'}
      aria-live="polite"
      aria-label={choosing ? 'Start your ride' : undefined}
      aria-hidden={revealing}
    >
      <div className="loading-carpet" aria-hidden="true" />
      <div className="loading-grain" aria-hidden="true" />

      <div className="loading-centerpiece">
        <div className="loading-dial-wrap" aria-hidden="true">
          <svg
            viewBox="0 0 68 68"
            className="loading-dial-svg"
            width="68"
            height="68"
          >
            <circle
              cx="34"
              cy="34"
              r={DIAL_RADIUS}
              fill="none"
              stroke="rgba(246, 243, 236, 0.14)"
              strokeWidth="0.9"
            />
            {DIAL_TICKS.map((idx) => {
              const angle = (idx / 12) * Math.PI * 2 - Math.PI / 2
              const isCardinal = idx % 3 === 0
              const r0 = isCardinal ? 21.5 : 23.2
              const r1 = 26
              return (
                <line
                  key={idx}
                  x1={34 + Math.cos(angle) * r0}
                  y1={34 + Math.sin(angle) * r0}
                  x2={34 + Math.cos(angle) * r1}
                  y2={34 + Math.sin(angle) * r1}
                  stroke={
                    idx === 0
                      ? 'rgba(214, 11, 34, 0.92)'
                      : isCardinal
                        ? 'rgba(246, 243, 236, 0.46)'
                        : 'rgba(246, 243, 236, 0.22)'
                  }
                  strokeWidth={isCardinal ? '1.15' : '0.8'}
                />
              )
            })}
            <circle
              cx="34"
              cy="34"
              r={DIAL_RADIUS}
              fill="none"
              stroke="#d9a55c"
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeDasharray={DIAL_CIRCUMFERENCE}
              strokeDashoffset={strokeOffset}
              transform="rotate(-90 34 34)"
              className="loading-dial-arc"
            />
            <g className="loading-dial-hand">
              <line
                x1="34"
                y1="34"
                x2="34"
                y2="13.5"
                stroke="rgba(246, 243, 236, 0.72)"
                strokeWidth="0.9"
                strokeLinecap="round"
              />
              <circle cx="34" cy="14" r="2.1" fill="#d60b22" />
            </g>
            <circle cx="34" cy="34" r="1.8" fill="#f6f3ec" />
          </svg>
        </div>

        <h1 className="loading-title">{title}</h1>

        <div className="loading-stage-swap">
          <div className="loading-meter-wrap" aria-hidden={choosing}>
            <div
              className="loading-meter-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={clampedPct}
              aria-label="Loading progress"
            >
              <div
                className="loading-meter-fill"
                style={{ width: `${clampedPct}%` }}
              />
            </div>
            <div className="loading-meter-meta">
              <span className="loading-stage-pill">{loadingStage}</span>
              <span className="loading-pct">{clampedPct}%</span>
            </div>
            {detail && <div className="loading-detail">{detail}</div>}
          </div>

          {choosing && (
            <div className="entry-choice">
              <button
                className="entry-btn entry-btn-primary"
                data-entry-action="continue"
                onClick={onContinue}
                autoFocus
              >
                <span className="entry-btn-label">
                  <IconDepart size={14} />
                  {hasSavedRide ? 'Continue ride' : 'Start ride'}
                </span>
                <PlaceLine country={country} regionId={regionId} />
              </button>
              <button
                className="entry-btn entry-btn-quiet"
                data-entry-action="choose-station"
                onClick={onChooseStation}
              >
                <IconRouteAtlas size={14} />
                Choose a station
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export const App: React.FC = () => {
  const ready = useTrainStore((s) => s.ready)
  const bootError = useTrainStore((s) => s.bootError)
  const loadingStage = useTrainStore((s) => s.loadingStage)
  const loadingProgress = useTrainStore((s) => s.loadingProgress)
  const loadingStatus = useTrainStore((s) => s.loadingStatus)
  const jumpLoading = useTrainStore((s) => s.jumpLoading)
  const debugMode = useTrainStore((s) => s.debugMode)
  const cameraMode = useTrainStore((s) => s.cameraMode)
  const activeSeatLabel = useTrainStore((s) => s.activeSeatLabel)
  const seatCount = useTrainStore((s) => s.seatCount)
  const cameraPannedAway = useTrainStore((s) => s.cameraPannedAway)
  const timeOfDay = useTrainStore((s) => s.timeOfDay)
  const localTimeLabel = useTrainStore((s) => s.localTimeLabel)
  const localZoneLabel = useTrainStore((s) => s.localZoneLabel)
  const daylightFactor = useTrainStore((s) => s.daylightFactor)
  const snowCover = useTrainStore((s) => s.snowCover)
  const weather = useTrainStore((s) => s.weather)
  const temperatureC = useTrainStore((s) => s.temperatureC)
  const speedKmh = useTrainStore((s) => s.speedKmh)
  const stationPhase = useTrainStore((s) => s.stationPhase)
  const stationHold = useTrainStore((s) => s.stationHold)
  const dwellRemainingSec = useTrainStore((s) => s.dwellRemainingSec)
  const currentCountry = useTrainStore((s) => s.currentCountry)
  const currentRegionId = useTrainStore((s) => s.currentRegionId)
  const hasSavedRide = useTrainStore((s) => s.hasSavedRide)
  const nextStationName = useTrainStore((s) => s.nextStationName)
  const nextStationDistanceM = useTrainStore((s) => s.nextStationDistanceM)
  const currentStationName = useTrainStore((s) => s.currentStationName)
  const audioMuted = useTrainStore((s) => s.audioMuted)
  const activeDrawer = useTrainStore((s) => s.activeDrawer)
  const toastMessage = useTrainStore((s) => s.toastMessage)
  const biomeIlluminatedUntil = useTrainStore((s) => s.biomeIlluminatedUntil)
  const hoveredInteractable = useTrainStore((s) => s.hoveredInteractable)
  const carriageTransitionActive = useTrainStore((s) => s.carriageTransitionActive)
  const viewpointFadeActive = useTrainStore((s) => s.viewpointFadeActive)
  const activeViewpointProfile = useTrainStore((s) => s.activeViewpointProfile)
  const actions = useTrainStore((s) => s.actions)

  const setCameraMode = useTrainStore((s) => s.setCameraMode)
  const setActiveDrawer = useTrainStore((s) => s.setActiveDrawer)
  const toggleDrawer = useTrainStore((s) => s.toggleDrawer)
  const toggleDebugMode = useTrainStore((s) => s.toggleDebugMode)
  const showToast = useTrainStore((s) => s.showToast)

  const [placeIlluminated, setPlaceIlluminated] = useState(false)
  const [entered, setEntered] = useState(false)
  const [showLoadingCurtain, setShowLoadingCurtain] = useState(true)
  const [jumpCurtain, setJumpCurtain] = useState<JumpLoading | null>(null)
  const [jumpRevealing, setJumpRevealing] = useState(false)

  // Local developer convenience shortcut: Shift+Alt+D toggles hidden debug controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (resolveShortcutAction(e) === 'toggle-developer') {
        e.preventDefault()
        const next = !useTrainStore.getState().debugMode
        toggleDebugMode()
        showToast(next ? 'Developer mode enabled' : 'Developer mode hidden')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleDebugMode, showToast])

  useEffect(() => {
    if (!ready) return
    // Warm the lazy Route Atlas chunk during idle time so first open never stalls on chunk parse/eval (0 KB in initial bundle).
    const idleApi = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof idleApi.requestIdleCallback === 'function') {
      const id = idleApi.requestIdleCallback(() => {
        void loadRouteAtlasModal().catch(() => undefined)
      }, { timeout: 2500 })
      return () => idleApi.cancelIdleCallback?.(id)
    }
    const timer = window.setTimeout(() => {
      void loadRouteAtlasModal().catch(() => undefined)
    }, 800)
    return () => window.clearTimeout(timer)
  }, [ready])

  const entering = ready && entered
  useEffect(() => {
    if (!entering) {
      setShowLoadingCurtain(true)
      return
    }
    const timer = window.setTimeout(() => setShowLoadingCurtain(false), 720)
    return () => window.clearTimeout(timer)
  }, [entering])

  useEffect(() => {
    if (jumpLoading) {
      setJumpCurtain(jumpLoading)
      setJumpRevealing(false)
      return
    }
    setJumpRevealing(true)
    const timer = window.setTimeout(() => setJumpCurtain(null), 720)
    return () => window.clearTimeout(timer)
  }, [jumpLoading])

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
          <div className="loading-eyebrow">Renderer Unavailable</div>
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

  // Soft restrained top scrim stays legible over BOTH bright snow and white Nightjet Mini Cabin walls
  const topScrimOpacity = Math.min(1, Math.max(0.84, 0.84 + daylightFactor * snowCover * 0.16))
  const bottomScrimOpacity = Math.min(1, Math.max(0.56, daylightFactor * snowCover))
  const nextStop = formatNextStop({
    phase: stationPhase,
    hold: stationHold,
    dwellRemainingSec,
    nextStationName,
    nextStationDistanceM,
    currentStationName
  })

  const WeatherIcon =
    weather === 'snow'
      ? IconWeatherSnow
      : weather === 'rain'
        ? IconWeatherRain
        : weather === 'mist'
          ? IconWeatherMist
          : daylightFactor < 0.25
            ? IconWeatherNight
            : IconWeatherClear
  const clockLabel = formatClock24(timeOfDay)
  const tempLabel = `${Math.round(temperatureC)}°`
  const weatherAria = `${localTimeLabel || clockLabel} ${localZoneLabel}, ${weather}, ${Math.round(temperatureC)} °C`

  const showHoverTag = hoveredInteractable !== null && cameraMode === 'window'
  const hoverTagX = hoveredInteractable
    ? Math.min(
        (typeof window !== 'undefined' ? window.innerWidth : 1440) - 210,
        Math.max(18, hoveredInteractable.screenX + 14)
      )
    : 0
  const hoverTagY = hoveredInteractable
    ? Math.max(18, hoveredInteractable.screenY - 28)
    : 0

  const showSeatAction = cameraMode === 'window' && seatCount > 1
  const showRecenterAction = cameraMode === 'window' && cameraPannedAway
  const showDwellActions = stationPhase === 'dwelling'
  const hasCenterExtras = showSeatAction || showRecenterAction || showDwellActions

  return (
    <>
      {ready && (
        <div className={`hud-shell ${entering ? 'is-entered' : 'is-waiting'}`}>
          <div
            className={`carriage-transition-veil ${carriageTransitionActive ? 'active' : ''}`}
            aria-hidden="true"
          />
          <ViewpointFadeOverlay active={viewpointFadeActive} profileId={activeViewpointProfile} />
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
          <div
            className="hud-edge-scrim hud-edge-scrim-top"
            style={{ opacity: topScrimOpacity }}
            aria-hidden="true"
          />
          <div
            className="hud-edge-scrim hud-edge-scrim-bottom"
            style={{ opacity: bottomScrimOpacity }}
            aria-hidden="true"
          />
          {toastMessage && <div className="toast-banner">{toastMessage}</div>}

          {activeDrawer === 'route' && (
            <Suspense fallback={null}>
              <LazyRouteAtlasModal onClose={() => setActiveDrawer('none')} />
            </Suspense>
          )}

          {activeDrawer === 'journal' && (
            <Suspense fallback={null}>
              <LazyTravelJournalModal onClose={() => setActiveDrawer('none')} />
            </Suspense>
          )}

          {/* Top Row: Country & Region | Local Time & Weather */}
          <div className="hud-top">
            <PlacePanel
              country={currentCountry}
              regionId={currentRegionId}
              illuminated={placeIlluminated}
            />

            <div className="top-right-wrap">
              <div className="solar-weather-whisper" aria-label={weatherAria} title={weatherAria}>
                <span className="solar-weather-clock">
                  <WeatherIcon size={14} />
                  <span>{clockLabel}</span>
                  <span className="solar-weather-temp">{tempLabel}</span>
                </span>
                {debugMode && <span className="debug-corner-tag">Developer Mode</span>}
              </div>
            </div>
          </div>

          {/* Bottom Row: Next Stop + Speed | Camera & Seat Bar | 4 Icon Actions */}
          <div className="hud-bottom">
            <div className="speed-cluster">
              <div
                className="station-whisper"
                aria-label={nextStop.atStation ? `At ${nextStop.name}` : `Next stop ${nextStop.name}`}
              >
                {!nextStop.atStation && <IconNextStop size={12} />}
                <span className="station-whisper-name">{nextStop.name}</span>
                <span className="station-whisper-accent">{nextStop.detail}</span>
              </div>
              <div className="speed-readout-row">
                <span className="speed-num">{speedKmh}</span>
                <span className="speed-unit">km/h</span>
                <a
                  href="/about"
                  className="hud-version-tag"
                  data-testid="app-version"
                  title="About & Licenses"
                  aria-label={`About & Licenses (${APP_VERSION_TAG})`}
                >
                  {APP_VERSION_TAG}
                </a>
              </div>
            </div>

            <div className="center-nav-wrap">
              <div className="hud-icon-pill-group">
                <div className="view-switcher-row" role="tablist" aria-label="Camera Views">
                  {VIEW_MODES.map(({ id, label, shortcut, Icon }) => (
                    <button
                      key={id}
                      role="tab"
                      aria-selected={cameraMode === id}
                      aria-label={label}
                      title={`${label} (${shortcut})`}
                      data-tip={`${label} (${shortcut})`}
                      data-camera-mode={id}
                      className={`hud-icon-btn ${cameraMode === id ? 'active' : ''}`}
                      onClick={() => setCameraMode(id)}
                    >
                      <Icon size={16} />
                    </button>
                  ))}
                </div>

                {hasCenterExtras && <span className="hud-pill-divider" aria-hidden="true" />}

                {showSeatAction && (
                  <button
                    className="hud-icon-btn"
                    onClick={() => actions.cycleSeat?.(1)}
                    aria-label={`Switch Seat: ${activeSeatLabel}`}
                    title={`${activeSeatLabel} ([ / ])`}
                    data-tip={activeSeatLabel}
                  >
                    <IconSeatSwitch size={16} />
                  </button>
                )}

                {showRecenterAction && (
                  <button
                    className="hud-icon-btn active-subtle"
                    onClick={() => actions.resetCamera?.()}
                    aria-label="Recenter Camera"
                    title="Recenter (R)"
                    data-tip="Recenter (R)"
                  >
                    <IconRecenter size={15} />
                  </button>
                )}

                {showDwellActions && (
                  <>
                    <button
                      className={`hud-icon-btn ${stationHold ? 'active' : ''}`}
                      onClick={() => actions.toggleStationHold?.()}
                      aria-label={stationHold ? 'Release Hold' : 'Hold at Station'}
                      aria-pressed={stationHold}
                      title={stationHold ? 'Held at Station' : 'Hold at Station'}
                      data-tip={stationHold ? 'Held' : 'Hold'}
                    >
                      <IconHold size={15} />
                    </button>
                    <button
                      className="hud-icon-btn"
                      onClick={() => actions.departNow?.()}
                      aria-label="Depart Station"
                      title="Depart Now"
                      data-tip="Depart"
                    >
                      <IconDepart size={15} />
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="bottom-right-wrap">
              {activeDrawer === 'sound' && (
                <Suspense fallback={null}>
                  <LazySoundPopover onClose={() => setActiveDrawer('none')} />
                </Suspense>
              )}
              {activeDrawer === 'menu' && (
                <Suspense fallback={null}>
                  <LazyMenuSheet onClose={() => setActiveDrawer('none')} />
                </Suspense>
              )}

              <div
                className={`hud-icon-pill-group hud-right-actions ${
                  activeDrawer !== 'none' ? 'open' : ''
                }`}
              >
                <button
                  className={`hud-icon-btn ${activeDrawer === 'route' ? 'active' : ''}`}
                  onClick={() => toggleDrawer('route')}
                  aria-expanded={activeDrawer === 'route'}
                  aria-label="Route Atlas"
                  title="Route Atlas"
                  data-tip="Route Atlas"
                >
                  <IconRouteAtlas size={16} />
                </button>
                <button
                  className={`hud-icon-btn ${
                    activeDrawer === 'sound' || !audioMuted ? 'active' : ''
                  }`}
                  onClick={() => toggleDrawer('sound')}
                  aria-expanded={activeDrawer === 'sound'}
                  aria-label={audioMuted ? 'Sound (Muted)' : 'Sound (Active)'}
                  title={audioMuted ? 'Sound · Muted (M)' : 'Sound · Active (M)'}
                  data-tip={audioMuted ? 'Sound (Off)' : 'Sound (On)'}
                >
                  {audioMuted ? <IconAudioMuted size={16} /> : <IconAudio size={16} />}
                </button>
                <button
                  className={`hud-icon-btn ${activeDrawer === 'journal' ? 'active' : ''}`}
                  onClick={() => toggleDrawer('journal')}
                  aria-expanded={activeDrawer === 'journal'}
                  aria-label="Travel Journal"
                  title="Travel Journal"
                  data-tip="Travel Journal"
                >
                  <IconJournal size={16} />
                </button>
                <button
                  className={`hud-icon-btn ${activeDrawer === 'menu' ? 'active' : ''}`}
                  onClick={() => toggleDrawer('menu')}
                  aria-expanded={activeDrawer === 'menu'}
                  aria-label="Cabin Menu"
                  title="Cabin Menu"
                  data-tip="Cabin Menu"
                >
                  <IconCabinMenu size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {!showLoadingCurtain && jumpCurtain && (
        <EditorialLoadingCurtain
          title={jumpCurtain.stationName}
          loadingProgress={jumpRevealing ? 100 : jumpCurtain.progress}
          loadingStage={jumpCurtain.stage}
          detail={jumpCurtain.detail}
          choosing={false}
          revealing={jumpRevealing}
          hasSavedRide={hasSavedRide}
          country={currentCountry}
          regionId={currentRegionId}
          onContinue={() => {}}
          onChooseStation={() => {}}
        />
      )}

      {showLoadingCurtain && (
        <EditorialLoadingCurtain
          loadingProgress={loadingProgress}
          loadingStage={loadingStage}
          detail={loadingStage === 'TSL PIPELINES' || loadingStage === 'STATION SURROUNDINGS' ? loadingStatus : undefined}
          choosing={ready && !entered}
          revealing={entering}
          hasSavedRide={hasSavedRide}
          country={currentCountry}
          regionId={currentRegionId}
          onContinue={() => {
            setEntered(true)
            actions.enterRide?.({ muted: resolveMutedPreviewMode() })
          }}
          onChooseStation={() => {
            setEntered(true)
            actions.enterRide?.({ muted: resolveMutedPreviewMode() })
            setActiveDrawer('route')
          }}
        />
      )}
    </>
  )
}
