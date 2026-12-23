import { useEffect, useState, type ReactNode } from 'react'
import type { ActiveDrawer } from '../store/trainStore'

const LEAVE_MS = 180

/** Keeps the last panel on screen while it leaves. Opening it again meanwhile turns the same motion around. */
export function DrawerStage({ drawer, children }: { drawer: ActiveDrawer; children: (drawer: ActiveDrawer) => ReactNode }) {
  const [last, setLast] = useState(drawer)
  if (drawer !== 'none' && drawer !== last) setLast(drawer)
  const shown = drawer === 'none' ? last : drawer
  const leaving = drawer === 'none' && last !== 'none'
  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(() => setLast('none'), LEAVE_MS)
    return () => window.clearTimeout(timer)
  }, [leaving])
  return <div className="drawer-stage" data-leaving={leaving} inert={leaving}>{children(shown)}</div>
}
