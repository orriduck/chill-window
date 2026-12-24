import { useEffect, useRef, type RefObject } from 'react'
import type { MapView } from './worldMapData'
import { parallelNear } from './worldProjection'

const MOVE_MS = 900
/** Dots and labels are this much smaller where the whole route is in view, and full size from this many times closer. */
const FAR_SIZE = 0.9
const FULL_SIZE_ZOOM = 10
const WHOLE_MAP = 1000
/** A move between two far places first goes back this share of the way between them. */
const BACK_OFF = 0.7

interface Camera {
  x: number
  y: number
  /** Map units per screen pixel. */
  k: number
  turn: number
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2)

/**
 * Moves the map to `view` and keeps it in view when the panel changes size. `world` is the group that moves and turns
 * inside the SVG. The SVG gets `--k` and `--turn`, which give dots and labels a steady size and keep them upright.
 * Each path with `data-parallel` (its radius) gets the part of that parallel in view.
 */
export function useMapView(ref: RefObject<SVGSVGElement | null>, world: RefObject<SVGGElement | null>, view: MapView): void {
  const camera = useRef<Camera | null>(null)
  const viewRef = useRef(view)
  viewRef.current = view
  const size = useRef({ w: 0, h: 0 })

  const show = useRef((next: Camera) => {
    const svg = ref.current, { w, h } = size.current
    if (!svg) return
    camera.current = next
    const zoom = Math.min(1, Math.max(0, Math.log(WHOLE_MAP / w / next.k) / Math.log(FULL_SIZE_ZOOM)))
    svg.setAttribute('viewBox', `${(-next.k * w) / 2} ${(-next.k * h) / 2} ${next.k * w} ${next.k * h}`)
    world.current?.setAttribute('transform', `rotate(${next.turn}) translate(${-next.x} ${-next.y})`)
    const reach = (next.k * Math.hypot(w, h)) / 2
    for (const path of svg.querySelectorAll<SVGPathElement>('[data-parallel]'))
      path.setAttribute('d', parallelNear(Number(path.dataset.parallel), next, reach))
    svg.style.setProperty('--k', String(next.k * (FAR_SIZE + (1 - FAR_SIZE) * zoom)))
    svg.style.setProperty('--turn', `${-next.turn}deg`)
  }).current

  const fit = useRef((): Camera => {
    const { x, y, w, h, turn } = viewRef.current
    return { x, y, turn, k: Math.max(w / size.current.w, h / size.current.h) }
  }).current

  useEffect(() => {
    const svg = ref.current
    if (!svg) return
    const observer = new ResizeObserver(([{ contentRect }]) => {
      size.current = { w: contentRect.width, h: contentRect.height }
      if (contentRect.width && contentRect.height) show(fit())
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [ref, show, fit])

  useEffect(() => {
    const from = camera.current
    if (!from || !size.current.w) return
    const to = fit()
    // The short way round.
    from.turn += 360 * Math.round((to.turn - from.turn) / 360)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return show(to)
    const grow = to.k / from.k, zooms = Math.max(grow, 1 / grow) > 1.5
    const back = (Math.hypot(to.x - from.x, to.y - from.y) / size.current.w) * (zooms ? 0 : BACK_OFF)
    let frame = 0, start = 0
    const step = (now: number) => {
      start ||= now
      const t = Math.min(1, (now - start) / MOVE_MS), e = ease(t), k = from.k * grow ** e
      const u = zooms ? (k - from.k) / (to.k - from.k) : e
      show(t === 1 ? to : {
        x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u,
        k: k + back * Math.sin(Math.PI * e), turn: from.turn + (to.turn - from.turn) * e
      })
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [view, show, fit])
}
