import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseGeneratedAssetHashes } from '../generate-asset-hashes.mjs'
import { parseHeadersFile } from './check-release.mjs'

export const DEFAULT_URL = 'https://chill-window.orriduck.workers.dev'

export function findScriptUrls(html) {
  const urls = new Set()
  for (const m of html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="(\/assets\/[^"]+\.js)"/g)) urls.add(m[1])
  return [...urls]
}

export function findChunkRefs(js) {
  const refs = new Set()
  for (const m of js.matchAll(/["'`(/]((?:\.\.?\/|\/assets\/)?[\w.-]+-[\w-]{8,}\.js)["'`)]/g)) {
    const name = m[1].split('/').pop()
    refs.add(`/assets/${name}`)
  }
  return [...refs]
}

export const normalizeHeader = (v) => (v ?? '').toLowerCase().replace(/\s+/g, ' ').trim()

const get = (url) => fetch(url, { cache: 'no-store', headers: { 'cache-control': 'no-cache' } })

export async function crawlBundle(base, html, limit = 80) {
  const queue = findScriptUrls(html)
  const seen = new Set(queue)
  const bodies = new Map()
  while (queue.length && bodies.size < limit) {
    const path = queue.shift()
    const res = await get(new URL(path, base))
    if (!res.ok) throw new Error(`${path} returned ${res.status}`)
    const js = await res.text()
    bodies.set(path, js)
    for (const ref of findChunkRefs(js)) {
      if (!seen.has(ref)) {
        seen.add(ref)
        queue.push(ref)
      }
    }
  }
  return bodies
}

export async function smokeOnce(base, root) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const rules = parseHeadersFile(readFileSync(join(root, 'public/_headers'), 'utf8'))
  const checks = []
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail })

  const indexRes = await get(new URL('/', base))
  const html = await indexRes.text()
  add('GET / returns 200', indexRes.ok, `${indexRes.status}`)

  const bundle = await crawlBundle(base, html)
  const needle = JSON.stringify(pkg.version)
  const hit = [...bundle].find(([, js]) => js.includes(needle))
  add(
    `Live JS embeds package version ${pkg.version}`,
    hit,
    hit ? `found in ${hit[0]} (${bundle.size} chunks scanned)` : `not found in ${bundle.size} chunks: ${[...bundle.keys()].slice(0, 4).join(', ')}`
  )

  const hashes = parseGeneratedAssetHashes(root) ?? {}
  const pick = (prefix) => Object.entries(hashes).find(([k]) => k.startsWith(prefix))
  const targets = [['/', '/', indexRes]]
  const entry = findScriptUrls(html)[0]
  if (entry) targets.push([entry, '/assets/*'])
  for (const prefix of ['/models/', '/textures/']) {
    const found = pick(prefix)
    if (found) targets.push([`${found[0]}?h=${found[1]}`, `${prefix}*`])
    else add(`Manifest lists a ${prefix} asset`, false, 'src/generated/assetHashes.ts has none')
  }
  for (const [path, rule, cached] of targets) {
    const res = cached ?? (await get(new URL(path, base)))
    if (!cached) await res.arrayBuffer()
    const want = normalizeHeader(rules.get(rule)?.['cache-control'])
    const got = normalizeHeader(res.headers.get('cache-control'))
    add(
      `${path} returns 200 with _headers ${rule} Cache-Control`,
      res.status === 200 && want && got === want,
      `${res.status}, cache-control: ${got || '(none)'}${got === want ? '' : ` (want ${want})`}`
    )
  }
  return { ok: checks.every((c) => c.ok), checks }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  const base = process.argv[2] || process.env.SMOKE_URL || DEFAULT_URL
  const attempts = Number(process.env.SMOKE_ATTEMPTS ?? 12)
  const delayMs = Number(process.env.SMOKE_DELAY_MS ?? 10000)
  let report
  for (let i = 1; i <= attempts; i++) {
    try {
      report = await smokeOnce(base, process.cwd())
    } catch (err) {
      report = { ok: false, checks: [{ name: 'Fetch live site', ok: false, detail: err.message }] }
    }
    if (report.ok || i === attempts) break
    console.log(`Attempt ${i}/${attempts} not green yet; retrying in ${delayMs / 1000}s`)
    await new Promise((r) => setTimeout(r, delayMs))
  }
  console.log(`\nChill Window deploy smoke check: ${base}`)
  console.log('==========================================')
  for (const c of report.checks) console.log(`[${c.ok ? 'PASS' : 'FAIL'}] ${c.name}: ${c.detail}`)
  if (!report.ok) {
    console.error('\nDeploy smoke check FAILED.')
    process.exit(1)
  }
  console.log('\nDeploy smoke check PASSED.')
}
