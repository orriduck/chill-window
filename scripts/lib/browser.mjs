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

/** Appends `?mute=1` (preserving existing query parameters) unless `mute` is already set. */
export function withMutedQuery(rawUrl, { muted = true } = {}) {
  const u = new URL(rawUrl)
  if (muted && !u.searchParams.has('mute')) u.searchParams.set('mute', '1')
  return u.toString()
}

export function buildWebGpuLaunchArgs({
  width = 1280,
  height = 800,
  unthrottled = false,
  muted = true,
  extraArgs = []
} = {}) {
  const args = [
    '--enable-unsafe-webgpu',
    '--enable-features=Vulkan,UseSkiaRenderer',
    '--use-gl=angle',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    ...(muted ? ['--mute-audio'] : []),
    `--window-size=${width},${height}`,
    ...(unthrottled ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
    ...extraArgs
  ]
  return [...new Set(args)]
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

export async function startPreview(port, { muted = true } = {}) {
  const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], {
    stdio: ['ignore', 'pipe', 'pipe']
  })
  const baseUrl = `http://127.0.0.1:${port}/`, gone = new Promise((_, fail) => server.once('exit', () => fail(new Error(`Preview stopped: port ${port} is taken, or dist is missing`))))
  gone.catch(() => {})
  try {
    await Promise.race([waitForServer(baseUrl), gone])
  } catch (err) {
    server.kill('SIGTERM')
    throw err
  }
  const u = new URL(baseUrl)
  const query = process.env.CHILL_PAGE_QUERY?.replace(/^\?/, '')
  if (query) {
    for (const [k, v] of new URLSearchParams(query)) u.searchParams.set(k, v)
  }
  return { url: withMutedQuery(u.toString(), { muted }), stop: () => server.kill('SIGTERM') }
}

export async function launchWebGpuBrowser({
  width = 1280,
  height = 800,
  dpr = 1.5,
  unthrottled = false,
  muted = true,
  headless = true,
  extraArgs = []
} = {}) {
  const executablePath = findChromeExecutable()
  if (!executablePath) {
    throw new Error('No Chrome found. Install Google Chrome or set CHROME_PATH to a WebGPU-capable Chrome binary.')
  }
  const browser = await chromium.launch({
    headless,
    executablePath,
    args: buildWebGpuLaunchArgs({ width, height, unthrottled, muted, extraArgs })
  })
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr })
  return { browser, context }
}

export async function readAudioMuteState(page) {
  return page.evaluate(() => {
    const e = window.__CHILL_WINDOW_ENGINE__
    const diag = e?.getAudioDiagnostics?.() ?? null
    const vis = e?.getVisualDiagnostics?.() ?? null
    return {
      audioMuted: vis?.audioMuted ?? null,
      running: diag?.running ?? null,
      muted: diag?.muted ?? null,
      contextState: diag?.contextState ?? null
    }
  })
}

export async function assertAudioMuted(page, label = 'preview') {
  const state = await readAudioMuteState(page)
  const unlocked =
    state.audioMuted === false ||
    state.running === true ||
    state.muted === false ||
    (state.contextState !== null && state.contextState !== 'uninitialized')
  if (unlocked) {
    throw new Error(`${label}: Web Audio unlocked during muted preview (${JSON.stringify(state)})`)
  }
  return state
}

export async function waitForEngine(page, timeout = 45000, { muted = true } = {}) {
  await page.waitForFunction(
    () => Boolean(window.__CHILL_WINDOW_ENGINE__ && document.querySelector('.hud-shell')),
    null,
    { timeout }
  )
  await enterRide(page, 20000, { muted })
}

/** Clicks through the entry choice (continue / start ride) that follows the loading curtain. */
export async function enterRide(page, timeout = 20000, { muted = true } = {}) {
  const btn = page.locator('[data-entry-action="continue"]')
  await btn.waitFor({ state: 'visible', timeout })
  await btn.click()
  if (muted) await assertAudioMuted(page, 'enterRide')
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
