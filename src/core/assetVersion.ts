import { ASSET_HASHES } from '../generated/assetHashes'

export { ASSET_HASHES }

/**
 * Single source of truth for deployed HUD version & automatic per-file SHA-256 asset cache-busting.
 * `__APP_VERSION__` is injected at build time from `package.json` via `vite.config.ts`.
 * `ASSET_HASHES` is auto-generated from live file contents by `scripts/generate-asset-hashes.mjs`.
 */
export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__.length > 0 ? __APP_VERSION__ : '2.4.100'

export const APP_VERSION_TAG = `v${APP_VERSION}`

/**
 * Look up the deterministic 8-char SHA-256 content hash for a static `/models/*` or `/textures/*` path.
 */
export function getAssetHash(rawUrl: string): string | undefined {
  if (!rawUrl) return undefined
  const pathPart = stripAssetQuery(rawUrl)
  return ASSET_HASHES[pathPart]
}

/**
 * Append per-file `?h=<8-char-sha256>` (idempotently) for any known static `/models/*` or
 * `/textures/*` asset in `ASSET_HASHES`, falling back to `?v=<APP_VERSION>` only for unknown
 * dynamic paths. Changing a single vertex in a Blender GLB or pixel in a WebP texture
 * automatically busts `immutable` browser/CDN caches for that exact file while keeping all
 * unchanged assets cached for 1 year.
 */
export function withAssetVersion(rawUrl: string): string {
  if (!rawUrl || rawUrl.startsWith('blob:') || rawUrl.startsWith('data:')) {
    return rawUrl
  }
  const [pathPart, queryPart] = rawUrl.split('?')
  const hash = ASSET_HASHES[pathPart]
  if (hash) {
    if (queryPart) {
      const params = new URLSearchParams(queryPart)
      if (!params.has('h')) {
        params.set('h', hash)
      }
      return `${pathPart}?${params.toString()}`
    }
    return `${pathPart}?h=${hash}`
  }

  if (queryPart) {
    const params = new URLSearchParams(queryPart)
    if (!params.has('v') && !params.has('h')) {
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
