/**
 * Single source of truth for deployed asset & HUD version cache-busting.
 * `__APP_VERSION__` is injected at build time from `package.json` via `vite.config.ts`.
 */
export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__.length > 0 ? __APP_VERSION__ : '2.1.0'

export const APP_VERSION_TAG = `v${APP_VERSION}`

/**
 * Append `?v=<APP_VERSION>` (idempotently) to static `/models/*` and `/textures/*` URLs so
 * returning browsers never serve stale 1-year `immutable`-cached GLB/WebP assets across deploys.
 */
export function withAssetVersion(rawUrl: string): string {
  if (!rawUrl || rawUrl.startsWith('blob:') || rawUrl.startsWith('data:')) {
    return rawUrl
  }
  const [pathPart, queryPart] = rawUrl.split('?')
  if (queryPart) {
    const params = new URLSearchParams(queryPart)
    if (!params.has('v')) {
      params.set('v', APP_VERSION)
    }
    return `${pathPart}?${params.toString()}`
  }
  return `${pathPart}?v=${APP_VERSION}`
}

/**
 * Strip query parameters from an asset URL for local filesystem path or extension checks.
 */
export function stripAssetQuery(rawUrl: string): string {
  const idx = rawUrl.indexOf('?')
  return idx >= 0 ? rawUrl.slice(0, idx) : rawUrl
}
