import React, { useCallback, useEffect, useRef, useState } from 'react'
import { resolveMutedPreviewMode, useTrainStore, type ActiveDrawer, type JumpLoading } from '../store/trainStore'
import { FlipValue } from './FlipValue'
import { DepartureBoard, type DepartureBoardProps } from './DepartureBoard'
import { ViewpointFadeOverlay } from './ViewpointFadeOverlay'
const DitherBackground = React.lazy(() => import('./DitherBackground').then(m => ({ default: m.DitherBackground })))
import { StationBoarding } from './StationBoarding'
import { StationScene } from './StationScene'
import { APP_VERSION_TAG } from '../core/assetVersion'
import { scheduleIdleWork } from '../core/mobileCompat'
import { resolveShortcutAction } from './keyboardShortcuts'
import { keepRideCode } from '../core/appVersion'
import { panel } from './panel'
import { DrawerStage } from './DrawerStage'

const solariBar = panel(() => import('./SolariBar').then((m) => m.SolariBar))
const standby = panel(() => import('./StandbyOverlay').then((m) => m.StandbyOverlay))
const atlas = panel(() => import('./RouteAtlasModal').then((m) => m.RouteAtlasModal))
const view = panel(() => import('./ViewPopover').then((m) => m.ViewPopover))
const menu = panel(() => import('./NordicDrawers').then((m) => m.MenuSheet))
const sound = panel(() => import('./SoundPopover').then((m) => m.SoundPopover))
const journal = panel(() => import('./TravelJournalModal').then((m) => m.TravelJournalModal))

interface EditorialLoadingCurtainProps {
  boardingStation?: string
  debugMode: boolean
  loadingProgress: number
  loadingStage: string
  detail?: string
  children?: React.ReactNode
  browsing: boolean
  choosing: boolean
  waiting: boolean
  revealing: boolean
  hasSavedRide: boolean
  journey?: DepartureBoardProps
  onContinue: () => void
  onChooseStation: () => void
}

const EditorialLoadingCurtain: React.FC<EditorialLoadingCurtainProps> = ({
  boardingStation,
  debugMode,
  loadingProgress,
  loadingStage,
  detail,
  children,
  browsing,
  choosing,
  waiting,
  revealing,
  hasSavedRide,
  journey,
  onContinue,
  onChooseStation
}) => {
  const entry = journey && (choosing || revealing)

  return (
    <div
      className={`loading-screen ${choosing ? 'is-choosing' : ''} ${revealing ? 'is-revealing' : ''}`}
      role={children ? undefined : choosing ? 'dialog' : 'status'}
      aria-live="polite"
      aria-label={children ? undefined : choosing ? 'Start your ride' : 'Preparing your ride'}
      aria-hidden={revealing || browsing}
      inert={revealing || browsing}
    >
      <StationScene name={entry ? journey.station : boardingStation} />
      <div className="loading-centerpiece">
        <header className="departure-header">
          <h1 className="loading-title">Chill Window</h1>
          {journey && (
            <a href="/about" className="start-version-tag" data-testid="start-version"
              title="About & Licenses" aria-label={`Chill Window ${APP_VERSION_TAG} — About & Licenses`}>
              {APP_VERSION_TAG}
            </a>
          )}
        </header>

        {/* Keep boot probes available without announcing compiler events to passengers. */}
        {!revealing && (
          <div className="loading-diagnostics" hidden={!debugMode} aria-hidden="true">
            <span className="loading-stage-pill">{loadingStage}</span>
            {detail && <div className="loading-detail">{detail}</div>}
          </div>
        )}

        {children ?? (journey && (entry || waiting) && (
          <div className="entry-ready">
            <DepartureBoard {...journey} primary={hasSavedRide ? 'Continue ride' : 'Start ride'}
              loading={entry ? undefined : loadingProgress} onContinue={onContinue} onChooseStation={onChooseStation} />
          </div>
        ))}
      </div>
    </div>
  )
}

export const App: React.FC = () => {
  const ready = useTrainStore((s) => s.ready)
  const trainReady = useTrainStore((s) => s.trainReady)
  const bootError = useTrainStore((s) => s.bootError)
  const bootStationName = useTrainStore((s) => s.bootStationName)
  const entryKnown = useTrainStore((s) => s.entryKnown)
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
  const serviceEnded = useTrainStore(s => s.serviceEnded)
  const stationHold = useTrainStore((s) => s.stationHold)
  const dwellRemainingSec = useTrainStore((s) => s.dwellRemainingSec)
  const currentCountry = useTrainStore((s) => s.currentCountry)
  const currentRegionId = useTrainStore((s) => s.currentRegionId)
  const hasSavedRide = useTrainStore((s) => s.hasSavedRide)
  const nextStationName = useTrainStore((s) => s.nextStationName)
  const nextStationDistanceM = useTrainStore((s) => s.nextStationDistanceM)
  const nextStationEtaSec = useTrainStore((s) => s.nextStationEtaSec)
  const currentStationName = useTrainStore((s) => s.currentStationName)
  const audioMuted = useTrainStore((s) => s.railsVolume < 0.01 && (!s.radioChannel || s.radioVolume < 0.01))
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
  const legLoadingPercent = useTrainStore((s) => s.legLoadingPercent)
  const actions = useTrainStore((s) => s.actions)

  const setActiveDrawer = useTrainStore((s) => s.setActiveDrawer)
  const toggleDrawer = useTrainStore((s) => s.toggleDrawer)
  const toggleDebugMode = useTrainStore((s) => s.toggleDebugMode)
  const showToast = useTrainStore((s) => s.showToast)

  const closeDrawer = useCallback(() => setActiveDrawer('none'), [setActiveDrawer])

  const lastStreamingLabel = useRef('')
  const isStreaming = Boolean(streamingStatus?.active) || legLoadingPercent !== null
  const activeStreamingLabel = streamingStatus?.active
    ? streamingStatus.label
    : legLoadingPercent !== null
      ? `Loading ${legLoadingPercent}%`
      : ''
  if (isStreaming && activeStreamingLabel) {
    lastStreamingLabel.current = activeStreamingLabel
  }
  const hasDockContent = isStreaming || Boolean(toastMessage)
  // The row keeps its last reading while it slides away, so that the text can fade with it.
  const toast = useRef({ text: '', run: 0, on: false }).current
  if (toastMessage) {
    if (!toast.on) toast.run++
    toast.text = toastMessage
  }
  toast.on = Boolean(toastMessage)
  const showsLoader = useRef(false)
  if (hasDockContent) showsLoader.current = isStreaming

  const [entered, setEntered] = useState(false)
  const [showLoadingCurtain, setShowLoadingCurtain] = useState(true)
  const [jumpCurtain, setJumpCurtain] = useState<JumpLoading | null>(null)
  const [browsing, setBrowsing] = useState(false)
  const [boardWhenReady, setBoardWhenReady] = useState<number | null>(null)
  const committed = useRef(false)
  // The engine publishes jumpLoading synchronously, before moving the train.
  // Cover this very first render too, then retain the last progress during reveal.
  const jump = jumpLoading ?? jumpCurtain

  function startRide() {
    if (committed.current || browsing || jumpLoading) return
    committed.current = true
    const audio = { muted: resolveMutedPreviewMode() }
    if (ready && trainReady) actions.enterRide?.(audio)
    else actions.primeAudio?.(audio)
    setEntered(true)
  }

  function boardSelectedStation() {
    if (!jumpLoading) return
    if (jumpLoading.progress < 100 || !trainReady) {
      actions.primeAudio?.({ muted: resolveMutedPreviewMode() })
      setBoardWhenReady(jumpLoading.request)
      return
    }
    if (!actions.boardStation?.(jumpLoading.request)) return
    committed.current = true
    setJumpCurtain(jumpLoading)
    setShowLoadingCurtain(false)
    setEntered(true)
  }

  function cancelSelection() {
    if (!jumpLoading || !actions.cancelStation?.(jumpLoading.request)) return
    if (entered) setJumpCurtain(jumpLoading)
    else closeDirectory()
  }

  function closeDirectory() {
    setBrowsing(false)
    // Touch browsers need an explicit return target after the curtain loses inert.
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>('.is-choosing .entry-picker')?.focus({ preventScroll: true })
    })
  }

  // A click made while the place still loads takes effect as soon as it is ready.
  useEffect(() => {
    if (jumpLoading?.progress === 100 && trainReady && jumpLoading.request === boardWhenReady) boardSelectedStation()
  })
  useEffect(() => {
    if (ready && trainReady && entered) actions.enterRide?.({ muted: resolveMutedPreviewMode() })
  }, [ready, trainReady, entered, actions])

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
    if (!entryKnown) return
    return scheduleIdleWork(
      () => { for (const { load } of [solariBar, standby, atlas, view, sound, menu, journal]) void load() },
      { timeoutMs: 1000, fallbackDelayMs: 300 }
    )
  }, [entryKnown])

  const entering = ready && trainReady && entered
  useEffect(() => entering ? keepRideCode() : undefined, [entering])
  useEffect(() => {
    if (!entering) {
      setShowLoadingCurtain(true)
      return
    }
    const timer = window.setTimeout(() => setShowLoadingCurtain(false), 720)
    return () => window.clearTimeout(timer)
  }, [entering])

  useEffect(() => {
    if (!jumpCurtain) return
    const timer = window.setTimeout(() => setJumpCurtain(null), 720)
    return () => window.clearTimeout(timer)
  }, [jumpCurtain])

  useEffect(() => {
    if (!toastMessage) return
    const timer = window.setTimeout(() => showToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toastMessage, showToast])

  if (bootError) {
    return (
      <div className="loading-screen" role="alert" aria-live="assertive">
        <DitherBackground active={false} pixelSize={4} />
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

  const showHoverTag = hoveredInteractable !== null && cameraMode === 'window' && activeDrawer === 'none'
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1440
  const hoverTagX = hoveredInteractable
    ? Math.min(Math.max(12, viewportW - 196), Math.max(12, hoveredInteractable.screenX + 14))
    : 0
  const hoverTagY = hoveredInteractable
    ? Math.max(18, hoveredInteractable.screenY - 28)
    : 0

  const popover = (drawer: ActiveDrawer) =>
    drawer === 'view' ? (
      <view.Panel onClose={closeDrawer} />
    ) : drawer === 'sound' ? (
      <sound.Panel onClose={closeDrawer} />
    ) : drawer === 'menu' ? (
      <div className="wayfind-options-stack">
        <menu.Panel onClose={closeDrawer} />
      </div>
    ) : null

  return (
    <>
      {ready && (
        <div className={`hud-shell ${entering ? 'is-entered' : 'is-waiting'}`} inert={!entering || backgroundPaused || !!jumpLoading}>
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
            className="hud-edge-scrim hud-edge-scrim-bottom"
            style={{ opacity: bottomScrimOpacity }}
            aria-hidden="true"
          />

          {activeDrawer === 'route' && <atlas.Panel onClose={closeDrawer} />}
          {activeDrawer === 'journal' && <journal.Panel onClose={closeDrawer} />}

          {/* Journey telemetry and controls share one sign, with a full-width collapsible row flush on top. */}
          <div className="hud-bottom" data-has-dock={hasDockContent ? 'true' : undefined}>
            <div className="hud-bar-unit">
              <div
                className={`hud-dock-row${hasDockContent ? ' is-expanded' : ''}`}
                aria-hidden={!hasDockContent}
                data-testid="hud-dock-row"
              >
                <div className="hud-dock-inner">
                  <div className="hud-dock-strip">
                    {/* Collapsible streaming loader — full-width row flush above the bottom bar */}
                    <div
                      className={`streaming-loader${showsLoader.current ? ' is-visible' : toast.text ? ' is-suppressed' : ''}`}
                      role="status"
                      aria-live="polite"
                      aria-hidden={!isStreaming}
                      data-testid="streaming-loader"
                    >
                      <svg
                        className="streaming-loader-ring"
                        width="13"
                        height="13"
                        viewBox="0 0 16 16"
                        aria-hidden="true"
                      >
                        <circle
                          cx="8"
                          cy="8"
                          r="5.5"
                          fill="none"
                          stroke="rgba(255, 255, 255, 0.24)"
                          strokeWidth="2.1"
                        />
                        <path
                          d="M8 2.5 A5.5 5.5 0 0 1 13.5 8"
                          fill="none"
                          stroke="var(--dock-amber)"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span className="streaming-loader-label">
                        {isStreaming ? activeStreamingLabel : lastStreamingLabel.current}
                      </span>
                    </div>
                    {toast.text && (
                      <div className={`toast-banner${toastMessage ? ' is-visible' : ''}`} role="status" aria-live="polite"
                        aria-hidden={!toastMessage} data-testid="toast-banner">
                        <FlipValue key={toast.run} flipKey={toast.text} className="toast-text" fade>{toast.text}</FlipValue>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <solariBar.Panel
                timeOfDay={timeOfDay}
                localZoneLabel={localZoneLabel}
                daylightFactor={daylightFactor}
                weather={weather}
                temperatureC={temperatureC}
                currentCountry={currentCountry}
                currentRegionId={currentRegionId}
                stationPhase={stationPhase}
                serviceEnded={serviceEnded}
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
                popoverSlot={<DrawerStage drawer={activeDrawer}>{popover}</DrawerStage>}
              />
            </div>
          </div>
        </div>
      )}

      {ready && entered && (
        <standby.Panel
          visible={backgroundPaused && !jumpLoading}
          timeOfDay={timeOfDay}
          localZoneLabel={localZoneLabel}
          currentCountry={currentCountry}
          currentRegionId={currentRegionId}
          stationPhase={stationPhase}
          serviceEnded={serviceEnded}
          stationHold={stationHold}
          dwellRemainingSec={dwellRemainingSec}
          nextStationName={nextStationName}
          nextStationDistanceM={nextStationDistanceM}
          nextStationEtaSec={nextStationEtaSec}
          currentStationName={currentStationName}
          audioMuted={audioMuted}
          backgroundAudioEnabled={backgroundAudioEnabled}
          onToggleBackgroundAudio={() => actions.toggleBackgroundAudio?.()}
          onChooseStation={() => {
            actions.resumeFromStandby?.()
            setActiveDrawer('route')
          }}
          onResume={() => {
            actions.resumeFromStandby?.()
            window.requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-solari-block="options"]')?.focus({ preventScroll: true }))
          }}
        />
      )}

      {(showLoadingCurtain || jump) && (
        <EditorialLoadingCurtain
          boardingStation={jump?.stationName ?? bootStationName}
          loadingProgress={jump ? (jumpLoading ? jump.progress : 100) : loadingProgress}
          loadingStage={jump?.stage ?? loadingStage}
          detail={jump ? jump.detail : (loadingStage === 'TSL PIPELINES' || loadingStage === 'STATION SURROUNDINGS' ? loadingStatus : undefined)}
          browsing={browsing}
          choosing={entryKnown && !entered && !jump}
          waiting={entered && !ready}
          revealing={jump ? !jumpLoading : entering}
          hasSavedRide={hasSavedRide}
          journey={jump ? undefined : {
            station: stationPhase === 'dwelling' ? currentStationName ?? nextStationName : nextStationName,
            atStation: stationPhase === 'dwelling',
            country: currentCountry,
            regionId: currentRegionId
          }}
          debugMode={debugMode}
          onContinue={startRide}
          onChooseStation={() => setBrowsing(true)}
        >
          {jump && <StationBoarding key={jump.request} selection={jump}
            boarding={jump.request === boardWhenReady}
            onBoard={boardSelectedStation} onCancel={cancelSelection} />}
        </EditorialLoadingCurtain>
      )}
      {browsing && (
        <atlas.Panel onClose={closeDirectory} onSelect={(index) => {
          actions.prepareStation?.(index)
          setBrowsing(false)
        }} fallback={<button className="entry-atlas-cancel" onClick={closeDirectory}
          autoFocus onKeyDown={(event) => { if (event.key === 'Escape') closeDirectory() }}>Cancel</button>} />
      )}
    </>
  )
}
