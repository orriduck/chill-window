/**
 * Pure, SSR-safe mobile & WebGL 2 fallback compatibility policies.
 * Keeps desktop WebGPU quality 100% untouched while preventing iOS Safari / mobile WebKit
 * Jetsam OOM kills, multi-minute WebGL 2 shader warmup stalls, and viewport/safe-area clipping.
 */

export const MOBILE_VIEWPORT_BREAKPOINT_PX = 1024

export interface ViewportSize {
  width: number
  height: number
}

export interface ViewportWindowLike {
  innerWidth?: number
  innerHeight?: number
  visualViewport?: {
    width?: number
    height?: number
  } | null
}

export interface AudioContextWindowLike {
  AudioContext?: typeof AudioContext
  webkitAudioContext?: typeof AudioContext
}

export interface IdleWindowLike {
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number
  cancelIdleCallback?: (id: number) => void
  setTimeout: typeof setTimeout
  clearTimeout: typeof clearTimeout
}

export interface HandheldNavigatorLike {
  userAgent?: string
  userAgentData?: {
    mobile?: boolean
  } | null
}

const HANDHELD_PHONE_UA_RE = /\b(iPhone|iPod|Android.*Mobile|Windows Phone)\b/i

/** True on phones and narrow tablets (`<= 1024px`). */
export function isCompactMobileViewport(width: number): boolean {
  return Number.isFinite(width) && width <= MOBILE_VIEWPORT_BREAKPOINT_PX
}

/**
 * Best-effort phone detection via UA-CH (`userAgentData.mobile`) or explicit phone UA tokens.
 * Does NOT rely on `pointer: coarse`, touch count, or viewport width alone so narrow desktop
 * windows and touch-screen laptops stay on the desktop path.
 * Caveats: UA/UA-CH can be spoofed or vary across browsers; iPad and iPhone "Request Desktop
 * Website" (`Macintosh`) are intentionally NOT matched and safely remain on `warmup=true`.
 */
export function isHandheldMobileDevice(
  nav: HandheldNavigatorLike | undefined = typeof navigator !== 'undefined' ? navigator : undefined
): boolean {
  if (!nav) return false
  if (nav.userAgentData?.mobile === true) return true
  const ua = typeof nav.userAgent === 'string' ? nav.userAgent : ''
  return ua.length > 0 && HANDHELD_PHONE_UA_RE.test(ua)
}

/**
 * Resolve the visible CSS viewport dimensions accurately across desktop and mobile Safari.
 * On iOS Safari, `window.visualViewport` tracks the true dynamic viewport when the bottom
 * address bar expands or collapses, avoiding the `100vh` vertical stretch bug.
 */
export function resolveViewportSize(
  win: ViewportWindowLike | undefined = typeof window !== 'undefined' ? window : undefined
): ViewportSize {
  if (!win) return { width: 1280, height: 720 }
  const vvW = win.visualViewport?.width
  const vvH = win.visualViewport?.height
  const rawW = typeof vvW === 'number' && Number.isFinite(vvW) && vvW > 0 ? vvW : win.innerWidth ?? 1280
  const rawH = typeof vvH === 'number' && Number.isFinite(vvH) && vvH > 0 ? vvH : win.innerHeight ?? 720
  return {
    width: Math.max(1, Math.round(rawW)),
    height: Math.max(1, Math.round(rawH))
  }
}

/**
 * Only enable 4x MSAA post-processing on non-Retina desktop WebGPU displays (`dpr < 1.5`).
 * Mobile devices and WebGL 2 fallback skip 4x multisample RGBA16F renderbuffers and use
 * crisp FXAA + Bloom instead, cutting GPU VRAM and boosting mobile frame rate.
 */
export function shouldUseMsaaPostProcess(opts: {
  dpr: number
  viewportWidth: number
  isWebGPU: boolean
}): boolean {
  return opts.isWebGPU && !isCompactMobileViewport(opts.viewportWidth) && opts.dpr < 1.5
}

/**
 * Enable hardware swapchain antialias on desktop or WebGPU; disable redundant WebGL 2
 * multisample swapchain on mobile viewports where post-process FXAA handles AA.
 */
export function shouldUseCanvasAntialias(opts: {
  hasWebGPUAdapter: boolean
  viewportWidth: number
}): boolean {
  return opts.hasWebGPUAdapter || !isCompactMobileViewport(opts.viewportWidth)
}

/**
 * Full ~350-pipeline boot precompilation (all 4 carriages + 19 deferred global GLBs + shadow pass)
 * runs on desktop WebGPU (including narrow desktop windows `<= 1024px` and touch-screen laptops).
 * On WebGL 2 fallback, or on compact handheld phones running WebGPU (`<= 1024px` AND
 * `isHandheldMobileDevice()`), skipping full warmup cuts boot pipeline count and GPU RSS spikes
 * while keeping TreeJS, DPR, and canvas antialias unchanged.
 * Caveats: UA/UA-CH can be spoofed or vary; iPad and iPhone "Request Desktop Website" safely
 * remain on `warmup=true`.
 */
export function shouldRunFullBootPipelineWarmup(opts: {
  isWebGPU: boolean
  viewportWidth: number
  isHandheld?: boolean
}): boolean {
  if (!opts.isWebGPU) return false
  const isHandheld = opts.isHandheld ?? isHandheldMobileDevice()
  return !(isCompactMobileViewport(opts.viewportWidth) && isHandheld)
}

/**
 * Cap Basis Universal KTX2 transcoder workers to prevent Safari WebAssembly memory bloat.
 * Each Basis worker allocates ~32–48 MB of WASM linear memory; capping to 1 on mobile/WebGL 2
 * slashes peak WASM memory from ~340 MB down to ~45 MB while keeping desktop fast.
 */
export function resolveKtx2WorkerLimit(opts: {
  viewportWidth: number
  isWebGPU: boolean
}): number {
  if (!opts.isWebGPU || isCompactMobileViewport(opts.viewportWidth)) return 1
  return 2
}

/**
 * Choose terrain PBR DataArrayTexture resolution: full 1024 on desktop WebGPU,
 * 512 on mobile or WebGL 2 fallback (4x less CPU+GPU texture memory and 4x faster boot pack).
 */
export function resolveTerrainArraySize(opts: {
  viewportWidth: number
  isWebGPU: boolean
}): 512 | 1024 {
  if (!opts.isWebGPU || isCompactMobileViewport(opts.viewportWidth)) return 512
  return 1024
}

/** Resolve Web Audio constructor with `webkitAudioContext` fallback for older iOS WebKit. */
export function resolveAudioContextConstructor(
  win?: AudioContextWindowLike
): (typeof AudioContext) | null {
  if (win !== undefined) {
    return win.AudioContext ?? win.webkitAudioContext ?? null
  }
  if (typeof window === 'undefined') return null
  const w = window as unknown as AudioContextWindowLike
  return w.AudioContext ?? w.webkitAudioContext ?? (typeof AudioContext !== 'undefined' ? AudioContext : null)
}

/**
 * iOS Safari transitions AudioContext to `'interrupted'` (not `'suspended'`) when backgrounded
 * or interrupted by a system notification/call. Both states must call `ctx.resume()`.
 */
export function shouldResumeAudioContextState(state: string): boolean {
  return state === 'suspended' || state === 'interrupted'
}

/**
 * Safari (including iOS 17 Safari) does not implement `window.requestIdleCallback`.
 * Runs work during idle time when available, with a clean `setTimeout` fallback and cancel handle.
 */
export function scheduleIdleWork(
  cb: () => void,
  opts: { timeoutMs?: number; fallbackDelayMs?: number; win?: IdleWindowLike } = {}
): () => void {
  const timeoutMs = opts.timeoutMs ?? 2500
  const fallbackDelayMs = opts.fallbackDelayMs ?? 800
  const win = opts.win ?? (typeof window !== 'undefined' ? (window as unknown as IdleWindowLike) : undefined)
  if (!win) return () => {}
  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(cb, { timeout: timeoutMs })
    return () => {
      win.cancelIdleCallback?.(id)
    }
  }
  const timer = win.setTimeout(cb, fallbackDelayMs)
  return () => {
    win.clearTimeout(timer)
  }
}
