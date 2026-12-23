import { useLayoutEffect, useRef } from 'react'

/** Eases an element from its last width to the new one when its content changes. */
export function useWidthEase<T extends HTMLElement>(content: string) {
  const ref = useRef<T>(null)
  const last = useRef<number | null>(null)
  useLayoutEffect(() => {
    const element = ref.current!
    const from = last.current
    const to = element.getBoundingClientRect().width
    last.current = to
    if (from && to && from !== to && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      element.animate([{ width: `${from}px` }, { width: `${to}px` }], { duration: 320, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    }
    const resize = new ResizeObserver(() => { last.current = element.getBoundingClientRect().width })
    resize.observe(element)
    return () => resize.disconnect()
  }, [content])
  return ref
}
