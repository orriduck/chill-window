import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { CACHE_DIR } from './paths.mjs'

export const USER_AGENT = 'chill-window-station-refs/1.0 (open-source scenic railway art reference tool)'

const lastCallByHost = new Map()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function pace(host, minGapMs) {
  const last = lastCallByHost.get(host) ?? 0
  const wait = last + minGapMs - Date.now()
  if (wait > 0) await sleep(wait)
  lastCallByHost.set(host, Date.now())
}

export function cachePath(kind, key, ext = 'json') {
  const safe = key.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80)
  const hash = createHash('sha1').update(key).digest('hex').slice(0, 10)
  return join(CACHE_DIR, kind, `${safe}-${hash}.${ext}`)
}

export function readCache(path) {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined
}

export function writeCache(path, value) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(value))
}

/**
 * GET or POST JSON with a generic User-Agent, a minimum gap per host, and retries with backoff.
 * Returns { ok, status, json, error }.
 */
export async function fetchJson(url, { method = 'GET', body, headers = {}, minGapMs = 1000, retries = 3, timeoutMs = 60000 } = {}) {
  const host = new URL(url).host
  let lastError = ''
  for (let attempt = 0; attempt <= retries; attempt++) {
    await pace(host, minGapMs)
    try {
      const res = await fetch(url, {
        method,
        body,
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...headers },
        signal: AbortSignal.timeout(timeoutMs)
      })
      const text = await res.text()
      if (res.ok) {
        try {
          return { ok: true, status: res.status, json: JSON.parse(text) }
        } catch {
          lastError = `non-JSON body (${text.slice(0, 80).replace(/\s+/g, ' ')})`
        }
      } else {
        lastError = `HTTP ${res.status} ${text.slice(0, 120).replace(/\s+/g, ' ')}`
        if (res.status >= 400 && res.status < 429 && res.status !== 408) return { ok: false, status: res.status, error: lastError }
        if (res.status === 429 && attempt < retries) {
          const after = Number(res.headers.get('retry-after'))
          await sleep(Math.max(Number.isFinite(after) ? after * 1000 : 0, 30000 * 2 ** attempt))
          continue
        }
      }
    } catch (err) {
      lastError = String(err?.message ?? err)
    }
    if (attempt < retries) await sleep(Math.min(60000, 4000 * 2 ** attempt))
  }
  return { ok: false, status: 0, error: lastError }
}

export async function cachedJson(kind, key, url, opts = {}) {
  const path = cachePath(kind, key)
  const hit = readCache(path)
  if (hit !== undefined) return { ok: true, json: hit, cached: true }
  const res = await fetchJson(url, opts)
  if (res.ok) writeCache(path, res.json)
  return res
}
