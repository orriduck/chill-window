import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { computeAssetHashes, parseGeneratedAssetHashes } from '../generate-asset-hashes.mjs'

export function parseHeadersFile(raw) {
  const rules = new Map()
  let current = null
  for (const line of raw.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    if (!/^\s/.test(line)) {
      current = line.trim()
      rules.set(current, {})
      continue
    }
    if (!current) continue
    if (line.trim().startsWith('!')) {
      rules.get(current)[line.trim().toLowerCase().replace(/^!\s*/, '! ')] = ''
      continue
    }
    const idx = line.indexOf(':')
    if (idx < 0) continue
    rules.get(current)[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim()
  }
  return rules
}

function listFiles(dir, ext) {
  if (!existsSync(dir)) return []
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listFiles(p, ext))
    else if (p.endsWith(ext)) out.push(p)
  }
  return out
}

export function evaluateRelease(rootDir = process.cwd()) {
  const root = resolve(rootDir)
  const dist = join(root, 'dist')
  const checks = []
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail })
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

  const indexPath = join(dist, 'index.html')
  if (!existsSync(indexPath)) {
    add('dist/index.html exists', false, 'Run `npm run build` first')
    return { ok: false, checks }
  }
  const indexHtml = readFileSync(indexPath, 'utf8')
  const entryScripts = [...indexHtml.matchAll(/src="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1])
  const unhashedEntries = entryScripts.filter((s) => !/-[A-Za-z0-9_-]{8,}\.js$/.test(s))
  add(
    'index.html loads content-hashed JS entry chunks',
    entryScripts.length > 0 && unhashedEntries.length === 0,
    entryScripts.length === 0 ? 'no /assets/*.js entry found' : unhashedEntries.length ? `unhashed: ${unhashedEntries.join(', ')}` : entryScripts.join(', ')
  )

  const headersPath = join(dist, '_headers')
  const rules = existsSync(headersPath) ? parseHeadersFile(readFileSync(headersPath, 'utf8')) : new Map()
  const cc = (path) => (rules.get(path)?.['cache-control'] ?? '').toLowerCase()
  const revalidateBad = ['/', '/index.html'].filter((p) => !(cc(p).includes('max-age=0') && cc(p).includes('must-revalidate')))
  add(
    'HTML shell always revalidates (index.html never served stale)',
    revalidateBad.length === 0,
    revalidateBad.length ? `missing max-age=0, must-revalidate on ${revalidateBad.join(', ')}` : '/ and /index.html: max-age=0, must-revalidate'
  )
  const immutableBad = ['/assets/*', '/models/*', '/textures/*', '/audio/*'].filter((p) => !cc(p).includes('immutable'))
  add(
    'Hashed assets, models, textures and audio cached immutable',
    immutableBad.length === 0,
    immutableBad.length ? `not immutable: ${immutableBad.join(', ')}` : '/assets/*, /models/*, /textures/*, /audio/* immutable'
  )

  const packsImmutable = cc('/packs/*').includes('immutable')
  const indexNoCache = cc('/packs/index.json') === 'no-cache' && rules.get('/packs/index.json')?.['! cache-control'] !== undefined
  add(
    'Station packs cached immutable, pack index revalidates',
    packsImmutable && indexNoCache && existsSync(join(dist, 'packs/index.json')),
    `/packs/* ${cc('/packs/*') || 'unset'}; /packs/index.json ${cc('/packs/index.json') || 'unset'} (detaches the /packs/* value); dist/packs/index.json ${existsSync(join(dist, 'packs/index.json')) ? 'present' : 'missing'}`
  )

  const live = computeAssetHashes(root)
  const generated = parseGeneratedAssetHashes(root) ?? {}
  const drift = Object.keys(live).filter((k) => generated[k] !== live[k])
  const stale = Object.keys(generated).filter((k) => !(k in live))
  add(
    'Asset hash manifest matches public/ content',
    drift.length === 0 && stale.length === 0,
    drift.length || stale.length
      ? `drift: ${[...drift, ...stale].slice(0, 6).join(', ')}`
      : `${Object.keys(live).length} GLB/KTX2/asset files hashed`
  )

  const shippedBad = Object.entries(live).filter(([rel, h]) => {
    const p = join(dist, rel)
    return !existsSync(p) || createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, h.length) !== h
  })
  add(
    'Every GLB/KTX2/asset in dist/ matches its manifest hash',
    shippedBad.length === 0,
    shippedBad.length ? `missing or stale: ${shippedBad.slice(0, 6).map(([k]) => k).join(', ')}` : `${Object.keys(live).length} files byte-identical`
  )

  const jsFiles = listFiles(join(dist, 'assets'), '.js')
  const bundle = jsFiles.map((f) => readFileSync(f, 'utf8')).join('\n')
  const missingInBundle = Object.entries(live).filter(([k, h]) => !bundle.includes(k) || !bundle.includes(h))
  add(
    'Shipped JS carries the current ?h=<sha256> for every asset',
    jsFiles.length > 0 && missingInBundle.length === 0,
    missingInBundle.length ? `stale or missing in bundle: ${missingInBundle.slice(0, 6).map(([k]) => k).join(', ')}` : `${Object.keys(live).length} hashes embedded`
  )

  add(
    `Shipped JS embeds package version ${pkg.version}`,
    bundle.includes(JSON.stringify(pkg.version)),
    bundle.includes(JSON.stringify(pkg.version)) ? `found "${pkg.version}"` : `"${pkg.version}" not found in dist/assets/*.js`
  )

  const app = readFileSync(join(root, 'src/ui/App.tsx'), 'utf8')
  const drawers = readFileSync(join(root, 'src/ui/NordicDrawers.tsx'), 'utf8')
  const hasHudBottom = app.includes('className="hud-bottom"') && app.includes('<menu.Panel')
  const hasMenuVersionTag = /data-testid="app-version"[^>]*>\s*\{APP_VERSION_TAG\}/.test(drawers)
  add(
    'Version tag renders inside the Options menu',
    hasHudBottom && hasMenuVersionTag,
    'src/ui/NordicDrawers.tsx MenuSheet > [data-testid=app-version] = {APP_VERSION_TAG}'
  )

  return { ok: checks.every((c) => c.ok), checks }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  const report = evaluateRelease(process.cwd())
  console.log('\nChill Window Release Guard (static)')
  console.log('===================================')
  for (const c of report.checks) console.log(`[${c.ok ? 'PASS' : 'FAIL'}] ${c.name}: ${c.detail}`)
  if (!report.ok) {
    console.error('\nRelease guard FAILED.')
    process.exit(1)
  }
  console.log('\nRelease guard PASSED.')
}
