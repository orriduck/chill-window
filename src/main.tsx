import './styles/tokens.css'
import './styles/base.css'
import './styles/hud.css'
import './styles/overlays.css'

import React from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { Engine } from './core/Engine'
import { BOOT_ERROR_MESSAGE, buildBootErrorDiagnostics } from './core/bootDiagnostics'
import { useTrainStore } from './store/trainStore'

window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('cw-chunk-reload') ?? 0)
  if (Date.now() - last < 10_000) return
  sessionStorage.setItem('cw-chunk-reload', String(Date.now()))
  event.preventDefault()
  location.reload()
})

const uiRootEl = document.getElementById('ui-root')
if (uiRootEl) {
  createRoot(uiRootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  )
}

const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement | null
if (canvas) {
  const engine = new Engine(canvas)
  const disposeOnHide = () => engine.dispose()
  window.addEventListener('pagehide', disposeOnHide, { once: true })
  void engine.init().catch((err) => {
    console.error('[Chill Window] Engine boot error:', err)
    const state = useTrainStore.getState()
    const diagnostics = buildBootErrorDiagnostics({
      err,
      backend: engine.getBootBackend(),
      stage: state.loadingStage
    })
    state.setBootError(BOOT_ERROR_MESSAGE, diagnostics)
  })
}
