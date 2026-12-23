import { useLayoutEffect, useRef } from 'react'

/** The filled shape behind the chosen item of a group. It slides to the next choice, from wherever it is. */
export function SelectedShape({ value }: { value: string | null }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const shape = ref.current!
    const group = shape.parentElement!
    const place = () => {
      const item = value === null ? null : group.querySelector<HTMLElement>(`[data-pick="${value}"]`)
      if (item) {
        const appears = shape.dataset.on !== 'true'
        if (appears) shape.style.transitionProperty = 'opacity'
        shape.style.transform = `translate(${item.offsetLeft}px, ${item.offsetTop}px)`
        shape.style.width = `${item.offsetWidth}px`
        shape.style.height = `${item.offsetHeight}px`
        if (appears) {
          void shape.offsetWidth
          shape.style.transitionProperty = ''
        }
      }
      shape.dataset.on = String(!!item)
    }
    place()
    const resize = new ResizeObserver(place)
    resize.observe(group)
    return () => resize.disconnect()
  }, [value])
  return <span ref={ref} className="selected-shape" aria-hidden="true" />
}
