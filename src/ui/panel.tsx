import { useEffect, useState, type ComponentType, type ReactNode } from 'react'

/**
 * A menu panel in its own file. `load` fetches it ahead of the click. When the file cannot be had,
 * the drawer closes and the next click tries again; the ride is never touched.
 */
export function panel<P extends object>(fetchPanel: () => Promise<ComponentType<P>>) {
  let Loaded: ComponentType<P> | undefined
  let pending: Promise<void> | undefined
  const load = () => pending ??= fetchPanel().then(
    (component) => { Loaded = component },
    () => { pending = undefined }
  )
  function Panel({ fallback = null, ...rest }: P & { fallback?: ReactNode }) {
    const props = rest as unknown as P
    const [, redraw] = useState(0)
    const onClose = (props as { onClose?: () => void }).onClose
    useEffect(() => {
      if (Loaded) return
      let live = true
      void load().then(() => {
        if (!live) return
        if (Loaded) redraw((n) => n + 1)
        else onClose?.()
      })
      return () => { live = false }
    }, [onClose])
    return Loaded ? <Loaded {...props} /> : fallback
  }
  return { Panel, load }
}
