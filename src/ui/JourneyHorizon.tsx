import { memo, useEffect, useRef } from 'react'
import landscape from './art/evening-crossing.svg?no-inline'

/** Keep the illustration in one coordinate system, including the track and its two cuttings. */
export const JourneyHorizon = memo(function JourneyHorizon() {
  const horizon = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const scene = horizon.current!
    const screen = scene.parentElement!
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const foreground = scene.querySelector<SVGSVGElement>('.crossing-pines')!
    let pointer: number | null = null
    let origin = 0
    let pull = 0
    let timer = 0
    let limit = 0

    const release = () => {
      window.clearTimeout(timer)
      pointer = null
      pull = 0
      delete scene.dataset.pulling
      scene.style.removeProperty('--pull')
    }
    const sync = () => {
      release()
      limit = Math.min(70, scene.clientHeight * 0.09)
      scene.toggleAttribute('data-paused', document.hidden)
      // In a short or zoomed viewport, leave vertical scrolling to the browser.
      screen.toggleAttribute('data-pannable', !motion.matches && limit > 0 && screen.scrollHeight <= screen.clientHeight)
    }
    const move = (distance: number) => {
      pull = distance
      scene.dataset.pulling = 'true'
      scene.style.setProperty('--pull', (limit * Math.tanh(distance * 0.38 / limit)) + 'px')
    }
    const start = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return
      if ((event.target as Element).closest('button, a')) return
      // A scenery drag should not take Enter away from the focused ride action.
      if (event.pointerType === 'mouse') event.preventDefault()
      if (!screen.hasAttribute('data-pannable')) return
      window.clearTimeout(timer)
      // Re-grabbing during the spring starts at the visible tree line.
      const y = new DOMMatrixReadOnly(getComputedStyle(foreground).transform).m42
      origin = event.clientY - limit * Math.atanh(Math.max(-0.99, Math.min(0.99, y / limit))) / 0.38
      pointer = event.pointerId
      screen.setPointerCapture(pointer)
      move(event.clientY - origin)
    }
    const drag = (event: PointerEvent) => {
      if (event.pointerId === pointer) move(event.clientY - origin)
    }
    const end = (event: PointerEvent) => {
      if (event.pointerId === pointer) release()
    }
    const scroll = (event: WheelEvent) => {
      if (pointer !== null || event.ctrlKey || !screen.hasAttribute('data-pannable')) return
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
      const amount = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? screen.clientHeight : 1)
      move(Math.max(-400, Math.min(400, pull - amount)))
      window.clearTimeout(timer)
      timer = window.setTimeout(release, 95)
    }

    const observer = new ResizeObserver(sync)
    observer.observe(screen)
    const content = scene.nextElementSibling
    if (content) observer.observe(content)
    sync()
    const controller = new AbortController()
    const options = { signal: controller.signal, passive: true }
    screen.addEventListener('pointerdown', start, { signal: controller.signal })
    screen.addEventListener('pointermove', drag, options)
    screen.addEventListener('pointerup', end, options)
    screen.addEventListener('pointercancel', end, options)
    screen.addEventListener('lostpointercapture', end, options)
    screen.addEventListener('wheel', scroll, options)
    document.addEventListener('visibilitychange', sync, options)
    window.addEventListener('blur', release, options)
    motion.addEventListener('change', sync, options)
    return () => {
      controller.abort()
      observer.disconnect()
      release()
      screen.removeAttribute('data-pannable')
    }
  }, [])

  return (
    <div ref={horizon} className="journey-horizon" aria-hidden="true">
      <div className="crossing-art">
        <svg viewBox="0 0 1600 900"><use href={landscape + '#sunset'} /></svg>
        <svg viewBox="0 0 1600 900" className="crossing-peaks"><use href={landscape + '#peaks'} /></svg>
        <div className="crossing-rail">
          <svg viewBox="0 0 1600 900"><use href={landscape + '#viaduct'} /></svg>
          <svg viewBox="939 475 226 14" className="crossing-train"><use href={landscape + '#express'} /></svg>
          <svg viewBox="0 0 1600 900"><use href={landscape + '#banks'} /></svg>
        </div>
        <svg viewBox="0 0 1600 900" className="crossing-pines"><use href={landscape + '#pines'} /></svg>
      </div>
    </div>
  )
})
