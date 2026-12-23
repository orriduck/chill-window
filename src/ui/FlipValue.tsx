import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

// A change owns its animation. Cancellation never queues a previous reading for replay.
function advance(node: HTMLElement, from: Keyframe, finish?: () => void, ...to: Keyframe[]) {
  // A tab can be suspended between the CSS colour change and the first motion frame.
  const settleTone = () => {
    for (const effect of node.closest('[data-weather]')?.getAnimations?.({ subtree: true }) ?? []) {
      if ('transitionProperty' in effect) effect.finish()
    }
  }
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  if (!motion || motion.matches || document.hidden || node.closest('[inert]') || !node.animate) {
    settleTone()
    finish?.()
    return
  }
  const animation = node.animate([from, ...(to.length ? to : [{ transform: 'translateY(0)', opacity: 1 }])], {
    duration: 320,
    easing: 'cubic-bezier(.22, 1, .36, 1)'
  })
  const settle = () => {
    settleTone()
    animation.finish()
  }
  const release = () => {
    document.removeEventListener('visibilitychange', settle)
    motion.removeEventListener('change', settle)
  }
  document.addEventListener('visibilitychange', settle)
  motion.addEventListener('change', settle)
  animation.onfinish = () => {
    release()
    finish?.()
  }
  return () => {
    release()
    animation.onfinish = null
    animation.cancel()
  }
}

/** Keep the NumberFlow elements mounted when their instrument changes context. */
export function useReadingChange<T extends HTMLElement>(context?: string) {
  const ref = useRef<T>(null)
  const previous = useRef(context)
  useLayoutEffect(() => {
    const changed = previous.current !== context
    previous.current = context
    if (changed && context && ref.current) {
      return advance(ref.current, { transform: 'translateY(0.36em)', opacity: 0.32 })
    }
  }, [context])
  return ref
}

interface FlipValueProps {
  flipKey: string
  children: ReactNode
  className?: string
  fade?: boolean
}

/** Text moves up by one masked line. Only the incoming face participates in layout. */
export function FlipValue({ flipKey, children, className = '', fade = false }: FlipValueProps) {
  const track = useRef<HTMLSpanElement>(null)
  const last = useRef({ key: flipKey, children })
  const [outgoing, setOutgoing] = useState<typeof last.current | null>(null)

  useLayoutEffect(() => {
    if (last.current.key !== flipKey) setOutgoing(last.current)
    last.current = { key: flipKey, children }
  }, [flipKey, children])

  useLayoutEffect(() => {
    if (!outgoing || !track.current) return
    if (fade) {
      const [before, after] = track.current.children
      const leave = advance(before as HTMLElement, { opacity: 1 }, undefined, { opacity: 0, offset: 0.6 }, { opacity: 0 })
      const enter = advance(after as HTMLElement, { opacity: 0 }, () => setOutgoing(null), { opacity: 0, offset: 0.6 }, { opacity: 1 })
      return () => { leave?.(); enter?.() }
    }
    return advance(track.current, { transform: 'translateY(100%)', opacity: 1 }, () => setOutgoing(null))
  }, [outgoing, fade])

  return (
    <span className={`solari-text-stage ${className}`}>
      <span ref={track} className="solari-text-track">
        {outgoing && <span className="solari-text-face is-leaving" aria-hidden="true">{outgoing.children}</span>}
        <span className="solari-text-face">{children}</span>
      </span>
    </span>
  )
}
