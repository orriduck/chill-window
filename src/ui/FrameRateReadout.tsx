import React, { useEffect, useRef } from 'react'

/** The frame rate that the ride chose on this machine. It writes its text outside React. */
export const FrameRateReadout: React.FC = () => {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const update = () => {
      const rate = window.__CHILL_WINDOW_ENGINE__?.getFrameRate()
      if (rate && ref.current) ref.current.textContent = `${rate.realFps} of ${rate.stepFps ?? 'all'} fps · ${rate.screenHz} Hz screen`
    }
    update()
    const timer = window.setInterval(update, 500)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <div className="developer-control">
      <div className="drawer-section-head">
        <span className="developer-label">Frame Rate</span>
        <span ref={ref} className="drawer-readout" data-testid="debug-frame-rate" />
      </div>
    </div>
  )
}
