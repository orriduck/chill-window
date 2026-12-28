import React, { useEffect, useRef } from 'react'
import { useTrainStore } from '../store/trainStore'

export function formatRailDistance(metres: number): string {
  const m = Math.max(0, Math.round(metres))
  return m < 1000 ? `${m} m` : `${(m / 1000).toFixed(3)} km`
}

/** Own the changing text outside React; the route map never subscribes to this clock. */
export const DebugJourneyReadout: React.FC = () => {
  const ref = useRef<HTMLOutputElement>(null)
  useEffect(() => {
    const update = () => {
      const state = useTrainStore.getState()
      const motion = window.__CHILL_WINDOW_ENGINE__?.getMotionDiagnostics()
      if (!ref.current || !motion) return
      const at = motion.phase === 'dwelling' && motion.currentStation
      const station = at || motion.nextStation
      const distance = at ? 0 : motion.distanceToNextStationM
      ref.current.textContent = `${at ? 'At' : 'To'} ${station.name} · ${formatRailDistance(distance).replace(' ', '\u00a0')}`
      ref.current.dataset.station = station.stationId
      ref.current.dataset.distanceM = String(distance)
      ref.current.title = `${at ? 'Reference coach at' : 'Remaining rail path to'} ${station.name} (${station.stationId}); stop anchor, including reversals and branch paths. ${state.bostonDeparture ? 'Boston branch' : 'Main line'}.`
    }
    update()
    const timer = window.setInterval(update, 250)
    return () => window.clearInterval(timer)
  }, [])
  return <output ref={ref} className="debug-rail-distance" data-testid="debug-rail-distance" aria-label="Rail distance to named stop" />
}
