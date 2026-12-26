import { useLayoutEffect, useRef, useState } from 'react'
import depot from './art/depot.webp'
import type { StationPortrait } from './stationPortraits'

type PortraitsModule = typeof import('./stationPortraits')

let portraitsMod: PortraitsModule | null = null
let portraitsPromise: Promise<PortraitsModule> | null = null

function loadPortraits(): Promise<PortraitsModule> {
  if (portraitsMod) return Promise.resolve(portraitsMod)
  portraitsPromise ??= import('./stationPortraits').then((m) => {
    portraitsMod = m
    return m
  })
  return portraitsPromise
}

/** The depot stays painted until the next image is decoded. Only the scenery fades. */
export function StationScene({ name }: { name?: string }) {
  const [photo, setPhoto] = useState<StationPortrait | undefined>(() =>
    portraitsMod ? portraitsMod.stationPortrait(name) : undefined
  )
  const { id, src, x } = photo ?? {}
  const fallback = useRef<HTMLImageElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const veil = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState<string>()

  useLayoutEffect(() => {
    let cancelled = false
    if (portraitsMod) {
      setPhoto(portraitsMod.stationPortrait(name))
      return
    }
    void loadPortraits().then((m) => {
      if (!cancelled) setPhoto(m.stationPortrait(name))
    })
    return () => {
      cancelled = true
    }
  }, [name])

  useLayoutEffect(() => {
    const host = frame.current!
    const mask = veil.current!
    const yard = fallback.current!
    let cancelled = false
    let animation: Animation | undefined

    async function fade(to: number, duration: number) {
      const opacity = Number(getComputedStyle(mask).opacity)
      if (opacity === to) return
      animation = mask.animate([{ opacity }, { opacity: to }], {
        duration: duration * Math.abs(to - opacity), easing: 'ease-in-out', fill: 'forwards'
      })
      await animation.finished
      mask.style.opacity = String(to)
      animation.cancel()
      animation = undefined
    }

    async function reveal(image?: HTMLImageElement) {
      if (cancelled) return
      // Keep a full black paint between the decoded layers, even on a cache hit.
      host.replaceChildren(...(image ? [image] : []))
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      if (cancelled) return
      await fade(0, 280)
    }

    async function present() {
      const current = host.firstElementChild as HTMLImageElement | null
      if (current && current.dataset.station === id) {
        await fade(0, 280)
      } else {
        const image = new Image()
        let decoded = false
        if (src && id) {
          image.alt = ''
          image.dataset.station = id
          image.style.objectPosition = `${x}% center`
          image.src = src
        }
        const next = src ? image.decode().then(() => { decoded = true }, () => {}) : undefined
        // On a quick change, reuse the first blackout. A slow or failed request
        // leaves the depot on screen instead of the previous stop.
        if (current) {
          await fade(1, 230)
          if (cancelled) return
          if (!decoded) await reveal()
        } else {
          await fade(0, 280)
        }
        await Promise.all([next, yard.decode().catch(() => {})])
        if (cancelled || !decoded) return
        await fade(1, 230)
        if (cancelled) return
        await reveal(image)
      }
      if (!cancelled) setVisible(id)
    }

    setVisible(undefined)
    void present().catch(error => {
      if (!cancelled) throw error
    })
    return () => {
      cancelled = true
      if (animation) {
        mask.style.opacity = getComputedStyle(mask).opacity
        animation.cancel()
      }
    }
  }, [id, src, x])

  const ready = !!photo && visible === id
  return (
    <>
      <div className="station-scene" data-station={id} data-ready={ready} aria-hidden="true">
        <img className="station-depot" ref={fallback} src={depot} alt="" fetchPriority="high" />
        <div className="station-portrait" ref={frame} />
        <div className="station-blackout" ref={veil} />
      </div>
      {ready && (
        <a href={`/station-photos/#${id}`} className="photo-byline" target="_blank" rel="noopener noreferrer"
          aria-label={`Art credits for ${name} (new tab)`}>Art credits ↗</a>
      )}
    </>
  )
}
