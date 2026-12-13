import './styles/tokens.css'
import './styles/base.css'
import './styles/hud.css'
import './styles/overlays.css'

import React from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { Engine } from './core/Engine'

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
  void engine.init().catch((err) => {
    console.error('[Chill Window] Engine boot error:', err)
  })
}
