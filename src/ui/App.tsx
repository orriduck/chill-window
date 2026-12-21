import React, { Suspense, lazy, useEffect, useState } from 'react'
import { resolveMutedPreviewMode, useTrainStore, type JumpLoading } from '../store/trainStore'
import { DepartureBoard } from './DepartureBoard'
import { formatCompactEta } from './nordicFormat'
import { ViewpointFadeOverlay } from './ViewpointFadeOverlay'
import { DitherBackground } from './DitherBackground'
import { SolariBar } from './SolariBar'
import { StandbyOverlay } from './StandbyOverlay'
import { StandbyEntry } from './StandbyEntry'
import { APP_VERSION_TAG } from '../core/assetVersion'
import { scheduleIdleWork } from '../core/mobileCompat'
import { resolveShortcutAction } from './keyboardShortcuts'
import { IconExteriorTrain, IconNextStop, IconRouteAtlas } from './HudIcons'

const loadRouteAtlasModal = () =>
  import('./RouteAtlasModal').then((m) => ({ default: m.RouteAtlasModal }))

const LazyRouteAtlasModal = lazy(loadRouteAtlasModal)

const LazyViewPopover = lazy(() => import('./ViewPopover').then((m) => ({ default: m.ViewPopover })))
const LazyMenuSheet = lazy(() => import('./NordicDrawers').then((m) => ({ default: m.MenuSheet })))
const LazySoundPopover = lazy(() => import('./SoundPopover').then((m) => ({ default: m.SoundPopover })))
const LazyTravelJournalModal = lazy(() =>
  import('./TravelJournalModal').then((m) => ({ default: m.TravelJournalModal }))
)

interface EditorialLoadingCurtainProps {
  title?: string
  subtitle?: string
  loadingProgress: number
  loadingStage: string
  detail?: string
  choosing: boolean
  revealing: boolean
  hasSavedRide: boolean
  journey?: React.ComponentProps<typeof DepartureBoard>
  showVersionTag?: boolean
  onContinue: () => void
  onChooseStation: () => void
}

const EditorialLoadingCurtain: React.FC<EditorialLoadingCurtainProps> = ({
  title = 'Chill Window',
  subtitle = 'The infinite global train travel experience',
  loadingProgress,
  loadingStage,
  detail,
  choosing,
  revealing,
  hasSavedRide,
  journey,
  showVersionTag = true,
  onContinue,
  onChooseStation
}) => {
  const clampedPct = choosing ? 100 : Math.max(0, Math.min(100, Math.round(loadingProgress)))

  return (
    <div
      className={`loading-screen ${choosing ? 'is-choosing' : ''} ${revealing ? 'is-revealing' : ''}`}
      role={choosing ? 'dialog' : 'status'}
      aria-live="polite"
      aria-label={choosing ? 'Start your ride' : undefined}
      aria-hidden={revealing}
      inert={revealing}
    >
      <DitherBackground active={!revealing} pixelSize={4} variant="start" />
      <div className="dither-arch-grid" aria-hidden="true" />
      <div className="dither-vignette" aria-hidden="true" />

      <div className="loading-centerpiece">
        <header className="departure-header">
          <span className="sign-category"><IconExteriorTrain size={32} /></span>
          <div>
            <h1 className="loading-title">{showVersionTag ? title : 'Chill Window'}</h1>
            {subtitle && <p className="loading-subtitle">{subtitle}</p>}
          </div>
          {showVersionTag && (
            <a href="/about" className="start-version-tag" data-testid="start-version"
              title="About & Licenses" aria-label={`Chill Window ${APP_VERSION_TAG} — About & Licenses`}>
              {APP_VERSION_TAG}
            </a>
          )}
        </header>
        {journey && (choosing || revealing) ? (
          <DepartureBoard {...journey} />
        ) : (
          <div className="departure-board">
            <div className="departure-location">
              <span className="departure-phase">{showVersionTag ? 'Preparing your ride' : 'Boarding at'}</span>
              <span className={showVersionTag ? 'departure-name loading-stage' : 'departure-name'}>
                {showVersionTag ? loadingStage : title}
              </span>
            </div>
          </div>
        )}

        <div className="loading-stage-swap">
          {!choosing && (
            <div className="loading-meter-wrap">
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
                <span className="loading-stage-pill">{showVersionTag ? 'Loading' : loadingStage}</span>
                <span className="loading-pct">{clampedPct}%</span>
              </div>
              {detail && <div className="loading-detail">{detail}</div>}
            </div>
          )}

          {choosing && (
            <div className="entry-choice">
              <button
                className="entry-btn entry-btn-primary"
                data-entry-action="continue"
                onClick={onContinue}
                autoFocus
              >
                <span>{hasSavedRide ? 'Continue ride' : 'Start ride'}</span>
                <IconNextStop size={32} />
              </button>
              <button
                className="entry-btn entry-btn-quiet"
                data-entry-action="choose-station"
                onClick={onChooseStation}
              >
                <span>Choose a station</span>
                <IconRouteAtlas size={32} />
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
  const activeCarriage = useTrainStore((s) => s.activeCarriage)
  const timeOfDay = useTrainStore((s) => s.timeOfDay)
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
  const nextStationEtaSec = useTrainStore((s) => s.nextStationEtaSec)
  const currentStationName = useTrainStore((s) => s.currentStationName)
  const audioMuted = useTrainStore((s) => s.audioMuted)
  const radioChannel = useTrainStore((s) => s.radioChannel)
  const activeDrawer = useTrainStore((s) => s.activeDrawer)
  const toastMessage = useTrainStore((s) => s.toastMessage)
  const hoveredInteractable = useTrainStore((s) => s.hoveredInteractable)
  const carriageTransitionActive = useTrainStore((s) => s.carriageTransitionActive)
  const viewpointFadeActive = useTrainStore((s) => s.viewpointFadeActive)
  const activeViewpointProfile = useTrainStore((s) => s.activeViewpointProfile)
  const backgroundPaused = useTrainStore((s) => s.backgroundPaused)
  const backgroundAudioEnabled = useTrainStore((s) => s.backgroundAudioEnabled)
  const streamingStatus = useTrainStore((s) => s.streamingStatus)
  const actions = useTrainStore((s) => s.actions)

  const setActiveDrawer = useTrainStore((s) => s.setActiveDrawer)
  const toggleDrawer = useTrainStore((s) => s.toggleDrawer)
  const toggleDebugMode = useTrainStore((s) => s.toggleDebugMode)
  const showToast = useTrainStore((s) => s.showToast)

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
    return scheduleIdleWork(
      () => {
        void loadRouteAtlasModal().catch(() => undefined)
      },
      { timeoutMs: 2500, fallbackDelayMs: 800 }
    )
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

  if (bootError) {
    return (
      <div className="loading-screen" role="alert" aria-live="assertive">
        <DitherBackground active={false} pixelSize={4} />
        <div className="dither-vignette" aria-hidden="true" />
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

  const bottomScrimOpacity = Math.min(0.82, Math.max(0.42, daylightFactor * snowCover * 0.72 + 0.34))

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

  const activePopover =
    activeDrawer === 'view' ? (
      <Suspense fallback={null}>
        <LazyViewPopover onClose={() => setActiveDrawer('none')} />
      </Suspense>
    ) : activeDrawer === 'sound' ? (
      <Suspense fallback={null}>
        <LazySoundPopover onClose={() => setActiveDrawer('none')} />
      </Suspense>
    ) : activeDrawer === 'menu' ? (
      <Suspense fallback={null}>
        <div className="wayfind-options-stack">
          <LazyMenuSheet onClose={() => setActiveDrawer('none')} />
          <StandbyEntry onEnter={actions.enterStandby ? () => {
            setActiveDrawer('none')
            actions.enterStandby?.()
          } : undefined} />
        </div>
      </Suspense>
    ) : null

  return (
    <>
      {ready && (
        <div className={`hud-shell ${entering ? 'is-entered' : 'is-waiting'}`} inert={!entering || backgroundPaused}>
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

          {/* Top-left minimal monochrome streaming loader — strictly visible while station/scenery assets load */}
          {streamingStatus?.active && (
            <div
              className="streaming-loader"
              role="status"
              aria-live="polite"
              data-testid="streaming-loader"
            >
              <svg
                className="streaming-loader-ring"
                width="16"
                height="16"
                viewBox="0 0 16 16"
                aria-hidden="true"
              >
                <circle
                  cx="8"
                  cy="8"
                  r="5.5"
                  fill="none"
                  stroke="rgba(244, 244, 240, 0.20)"
                  strokeWidth="2.1"
                />
                <path
                  d="M8 2.5 A5.5 5.5 0 0 1 13.5 8"
                  fill="none"
                  stroke="var(--signal-amber)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
              <span className="streaming-loader-label">
                {streamingStatus.label}
              </span>
            </div>
          )}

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

          {/* Journey telemetry and controls share one sign. */}
          <div className="hud-bottom">
            <SolariBar
              timeOfDay={timeOfDay}
              localZoneLabel={localZoneLabel}
              daylightFactor={daylightFactor}
              weather={weather}
              temperatureC={temperatureC}
              currentCountry={currentCountry}
              currentRegionId={currentRegionId}
              stationPhase={stationPhase}
              stationHold={stationHold}
              dwellRemainingSec={dwellRemainingSec}
              nextStationName={nextStationName}
              nextStationDistanceM={nextStationDistanceM}
              nextStationEtaSec={nextStationEtaSec}
              currentStationName={currentStationName}
              speedKmh={speedKmh}
              cameraMode={cameraMode}
              activeCarriage={activeCarriage}
              audioMuted={audioMuted}
              radioChannel={radioChannel}
              activeDrawer={activeDrawer}
              debugMode={debugMode}
              onToggleDrawer={toggleDrawer}
              popoverSlot={activePopover}
            />
          </div>
        </div>
      )}

      {ready && entered && (
        <StandbyOverlay
          visible={backgroundPaused}
          timeOfDay={timeOfDay}
          localZoneLabel={localZoneLabel}
          currentCountry={currentCountry}
          currentRegionId={currentRegionId}
          stationPhase={stationPhase}
          stationHold={stationHold}
          dwellRemainingSec={dwellRemainingSec}
          nextStationName={nextStationName}
          nextStationDistanceM={nextStationDistanceM}
          nextStationEtaSec={nextStationEtaSec}
          currentStationName={currentStationName}
          audioMuted={audioMuted}
          backgroundAudioEnabled={backgroundAudioEnabled}
          onToggleBackgroundAudio={() => actions.toggleBackgroundAudio?.()}
          onResume={() => {
            actions.resumeFromStandby?.()
            window.requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-solari-block="options"]')?.focus({ preventScroll: true }))
          }}
        />
      )}

      {!showLoadingCurtain && jumpCurtain && (
        <EditorialLoadingCurtain
          title={jumpCurtain.stationName}
          subtitle={undefined}
          loadingProgress={jumpRevealing ? 100 : jumpCurtain.progress}
          loadingStage={jumpCurtain.stage}
          detail={jumpCurtain.detail}
          choosing={false}
          revealing={jumpRevealing}
          hasSavedRide={hasSavedRide}
          showVersionTag={false}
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
          journey={{
            station: stationPhase === 'dwelling' ? currentStationName ?? nextStationName : nextStationName,
            atStation: stationPhase === 'dwelling',
            event: stationPhase === 'dwelling' ? (stationHold ? 'Departure' : 'Departs in') : 'ETA',
            countdown: formatCompactEta({ phase: stationPhase, hold: stationHold, dwellRemainingSec, nextStationDistanceM, nextStationEtaSec }),
            country: currentCountry, regionId: currentRegionId, timeOfDay, zone: localZoneLabel
          }}
          showVersionTag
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
