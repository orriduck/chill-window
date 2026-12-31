import { useLayoutEffect, useRef } from 'react'

const MIN_TYPE_PX = 11

/**
 * Sizes the station sign to its full text. The text gets its final width at once and never wraps on the way;
 * CSS moves the sign to `--sign-width`. Without room for one line the text takes two, then smaller type.
 */
export function useSignWidth<T extends HTMLElement>(text: string) {
  const sign = useRef<T>(null)
  const sizer = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const button = sign.current!
    const probe = sizer.current!
    const bar = button.closest<HTMLElement>('.solari-bar')!
    const anchor = bar.closest<HTMLElement>('.solari-bar-anchor')!
    const unit = anchor.closest<HTMLElement>('.hud-bar-unit')
    const place = anchor.closest<HTMLElement>('.hud-bottom') ?? anchor.parentElement!
    const fit = () => {
      const css = getComputedStyle(button)
      const name = button.querySelector<HTMLElement>('.journey-carousel-name')!
      const width = button.getBoundingClientRect().width
      const extra = width - name.getBoundingClientRect().width
      const fixed = css.flexGrow !== '0'
      const maxUnitWidth = unit ? parseFloat(getComputedStyle(unit).maxWidth) : NaN
      const available = Number.isFinite(maxUnitWidth) ? Math.min(place.clientWidth, maxUnitWidth) : place.clientWidth
      const room = Math.floor(fixed ? width - extra : available - (bar.getBoundingClientRect().width - width) - extra)
      probe.style.fontSize = ''
      let size = parseFloat(getComputedStyle(probe).fontSize)
      let lines = 1
      let wide = 0
      for (; ; size--) {
        probe.style.fontSize = `${size}px`
        probe.style.width = 'max-content'
        probe.style.whiteSpace = 'nowrap'
        wide = Math.ceil(probe.getBoundingClientRect().width)
        lines = 1
        if (wide <= room) break
        probe.style.width = `${room}px`
        probe.style.whiteSpace = 'normal'
        lines = 2
        wide = room
        if ((probe.offsetHeight <= size * 2.4 && probe.scrollWidth <= room) || size <= MIN_TYPE_PX) break
      }
      const first = !button.style.getPropertyValue('--sign-width')
      if (first) button.style.transition = 'none'
      button.dataset.lines = String(lines)
      button.style.setProperty('--sign-type', `${size}px`)
      button.style.setProperty('--sign-text', `${fixed ? room : wide}px`)
      button.style.setProperty('--sign-width', `${wide + extra}px`)
      if (first) {
        void button.offsetWidth
        button.style.transition = ''
      }
    }
    fit()
    const resize = new ResizeObserver(fit)
    resize.observe(place)
    let live = true
    void document.fonts?.ready.then(() => { if (live) fit() })
    return () => {
      live = false
      resize.disconnect()
    }
  }, [text])
  return { sign, sizer }
}
