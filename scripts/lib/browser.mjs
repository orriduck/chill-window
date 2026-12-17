import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

export function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium'
  ].filter(Boolean)
  for (const p of candidates) {
    if (existsSync(p)) return p
  }
  return undefined
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`Preview server did not become ready at ${url}`)
}

export async function startPreview(port) {
  const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], {
    stdio: ['ignore', 'pipe', 'pipe']
  })
  const url = `http://127.0.0.1:${port}/`
  try {
    await waitForServer(url)
  } catch (err) {
    server.kill('SIGTERM')
    throw err
  }
  const query = process.env.CHILL_PAGE_QUERY?.replace(/^\?/, '')
  return { url: query ? `${url}?${query}` : url, stop: () => server.kill('SIGTERM') }
}

export async function launchWebGpuBrowser({ width = 1280, height = 800, dpr = 1.5, unthrottled = false, extraArgs = [] } = {}) {
  const executablePath = findChromeExecutable()
  if (!executablePath) {
    throw new Error('No Chrome found. Install Google Chrome or set CHROME_PATH to a WebGPU-capable Chrome binary.')
  }
  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: [
      '--enable-unsafe-webgpu',
      '--enable-features=Vulkan,UseSkiaRenderer',
      '--use-gl=angle',
      ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
      '--ignore-gpu-blocklist',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      `--window-size=${width},${height}`,
      ...(unthrottled ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
      ...extraArgs
    ]
  })
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr })
  return { browser, context }
}

export async function waitForEngine(page, timeout = 45000) {
  await page.waitForFunction(
    () => Boolean(window.__CHILL_WINDOW_ENGINE__ && document.querySelector('.hud-shell')),
    null,
    { timeout }
  )
  await enterRide(page)
}

/** Clicks through the entry choice (continue / start ride) that follows the loading curtain. */
export async function enterRide(page, timeout = 20000) {
  const btn = page.locator('[data-entry-action="continue"]')
  await btn.waitFor({ state: 'visible', timeout })
  await btn.click()
}

export async function waitFrames(page, count = 8) {
  await page.evaluate(
    (n) =>
      new Promise((res) => {
        let i = 0
        const step = () => {
          if (++i >= n) res()
          else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    count
  )
}
