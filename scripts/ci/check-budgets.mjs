import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { computeAssetHashes, parseGeneratedAssetHashes } from '../generate-asset-hashes.mjs'
import { evaluateAssetClasses } from './check-asset-classes.mjs'
import { evaluateInteriors } from './check-interiors.mjs'
import { evaluatePacks } from './check-packs.mjs'
import { evaluateRegions } from './check-regions.mjs'
import { evaluateStationHeroes } from './check-station-heroes.mjs'

export const BUDGET_LIMITS = {
  maxInitialJsRawBytes: 3.0 * 1024 * 1024, // 3.0 MB
  maxInitialJsGzipBytes: 550 * 1024, // 550 KB
  requiredWave1Models: [
    'train/giruno-power.glb',
    'train/coach-lounge.glb',
    'train/coach-sleeper.glb',
    'train/coach-deluxe.glb',
    'train/coach-cafe.glb',
    'interior/armchair.glb',
    'interior/lounge-table.glb',
    'interior/bistro-bench.glb',
    'interior/sleeper-berth.glb',
    'interior/sleeper-minicabin.glb',
    'interior/sleeper-deluxe.glb',
    'interior/table-lamp.glb',
    'interior/tea-service.glb',
    'interior/cafe-counter.glb',
    'interior/cafe-stool.glb',
    'interior/curtain-panel.glb',
    'interior/prop-gramophone.glb',
    'interior/prop-sketchbook.glb',
    'interior/prop-lantern.glb',
    'interior/prop-fern.glb',
    'interior/prop-spyglass.glb',
    'interior/prop-blanket.glb'
  ],
  requiredWave2Models: [
    'stations/station-house.glb',
    'stations/station-canopy-bay.glb',
    'stations/station-european-stone.glb',
    'stations/canopy-european-arch.glb',
    'stations/station-metro-terminal.glb',
    'stations/canopy-metro-modern.glb',
    'stations/station-eastasian-modern.glb',
    'stations/canopy-eastasian.glb',
    'stations/station-arctic-modern.glb',
    'stations/canopy-arctic-modern.glb',
    'stations/station-bench.glb',
    'stations/luggage-cart.glb',
    'stations/passenger-a.glb',
    'stations/passenger-b.glb',
    'stations/passenger-c.glb',
    'world/chalet-a.glb',
    'world/chalet-b.glb',
    'world/city-block-a.glb',
    'world/city-block-b.glb',
    'world/city-block-c.glb',
    'world/boathouse.glb',
    'world/lighthouse.glb',
    'world/observatory.glb',
    'world/tunnel-portal.glb',
    'world/level-crossing.glb',
    'world/boulder-crag-a.glb',
    'world/boulder-crag-b.glb',
    'world/nordic-car.glb',
    'world/marsh-reeds.glb',
    'world/cable-stayed-pylon.glb',
    'trees/nordic-spruce.glb',
    'trees/scots-pine.glb',
    'trees/autumn-maple.glb',
    'trees/silver-birch.glb',
    'trees/tundra-pine.glb',
    'trees/riparian-willow.glb'
  ],
  requiredFoliageTextures: [
    'foliage_conifer_albedo.ktx2',
    'foliage_conifer_normal.ktx2',
    'foliage_conifer_roughness.ktx2',
    'foliage_birch_albedo.ktx2',
    'foliage_birch_normal.ktx2',
    'foliage_birch_roughness.ktx2',
    'foliage_maple_albedo.ktx2',
    'foliage_maple_normal.ktx2',
    'foliage_maple_roughness.ktx2',
    'bark_conifer_albedo.ktx2',
    'bark_conifer_normal.ktx2',
    'bark_birch_albedo.ktx2',
    'bark_birch_normal.ktx2',
    'bark_maple_albedo.ktx2',
    'bark_maple_normal.ktx2'
  ],
  requiredPbrTextures: [
    'brushed-aluminum_albedo.ktx2',
    'brushed-aluminum_normal.ktx2',
    'brushed-aluminum_roughness.ktx2',
    'mineral-composite_albedo.ktx2',
    'mineral-composite_normal.ktx2',
    'mineral-composite_roughness.ktx2',
    'kvadrat-wool_albedo.ktx2',
    'kvadrat-wool_normal.ktx2',
    'kvadrat-wool_roughness.ktx2',
    'sbb-dotted-fabric_albedo.ktx2',
    'sbb-dotted-fabric_normal.ktx2',
    'sbb-dotted-fabric_roughness.ktx2',
    'perforated-ceiling_albedo.ktx2',
    'perforated-ceiling_normal.ktx2',
    'perforated-ceiling_roughness.ktx2',
    'scandi-oak_albedo.ktx2',
    'scandi-oak_normal.ktx2',
    'scandi-oak_roughness.ktx2',
    'smoked-walnut_albedo.ktx2',
    'smoked-walnut_normal.ktx2',
    'smoked-walnut_roughness.ktx2',
    'ashlar-stone_albedo.ktx2',
    'ashlar-stone_normal.ktx2',
    'ashlar-stone_roughness.ktx2',
    'arch-concrete_albedo.ktx2',
    'arch-concrete_normal.ktx2',
    'arch-concrete_roughness.ktx2',
    'platform-deck_albedo.ktx2',
    'platform-deck_normal.ktx2',
    'platform-deck_roughness.ktx2',
    'alpine-granite_albedo.ktx2',
    'alpine-granite_normal.ktx2',
    'alpine-granite_roughness.ktx2',
    'snow-sastrugi_albedo.ktx2',
    'snow-sastrugi_normal.ktx2',
    'snow-sastrugi_roughness.ktx2'
  ],
  requiredGroundTextures: [
    'gray-rocks_albedo.ktx2',
    'gray-rocks_normal.ktx2',
    'gray-rocks_roughness.ktx2',
    'gravel-ground_albedo.ktx2',
    'gravel-ground_normal.ktx2',
    'gravel-ground_roughness.ktx2',
    'forest-ground_albedo.ktx2',
    'forest-ground_normal.ktx2',
    'forest-ground_roughness.ktx2',
    'road-asphalt_albedo.ktx2',
    'road-asphalt_normal.ktx2',
    'road-asphalt_roughness.ktx2',
    'meadow-grass_albedo.ktx2',
    'meadow-grass_normal.ktx2',
    'meadow-grass_roughness.ktx2'
  ],
  forbiddenPackages: [
    'howler',
    '@types/howler',
    '@react-three/drei',
    '@react-three/fiber',
    'three-stdlib',
    '@dgreenheck/ez-tree',
    'tailwindcss'
  ],
  forbiddenDistPatterns: [
    { label: 'howler', pattern: /\bHowl\b|\bHowler\b|howler\.js/i },
    { label: 'Google Fonts CDN', pattern: /fonts\.googleapis\.com|fonts\.gstatic\.com/i }
  ]
}

function walkFiles(dir) {
  const out = []
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...walkFiles(full))
    } else if (entry.isFile()) {
      out.push(full)
    }
  }
  return out
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }
  return `${(bytes / 1024).toFixed(1)} KB`
}

export function parseJsonc(raw) {
  let out = ''
  let inString = false
  let escaped = false
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]
    const next = raw[i + 1]
    if (inString) {
      out += ch
      if (escaped) {
        escaped = false
      } else if (ch === '\\') {
        escaped = true
      } else if (ch === '"') {
        inString = false
      }
      continue
    }
    if (ch === '"') {
      inString = true
      out += ch
      continue
    }
    if (ch === '/' && next === '/') {
      while (i < raw.length && raw[i] !== '\n') i++
      out += '\n'
      continue
    }
    if (ch === '/' && next === '*') {
      i += 2
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++
      i++
      continue
    }
    out += ch
  }
  return JSON.parse(out)
}

export async function evaluateBudgets(rootDir = process.cwd()) {
  const root = resolve(rootDir)
  const checks = []
  const addCheck = (name, ok, detail) => {
    checks.push({ name, ok, detail })
  }

  // 1. package.json dependency hygiene
  const pkgPath = join(root, 'package.json')
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  const allDeps = {
    ...(pkg.dependencies || {}),
    ...(pkg.devDependencies || {})
  }
  const foundForbiddenPkgs = BUDGET_LIMITS.forbiddenPackages.filter((p) => p in allDeps)
  addCheck(
    'package.json dependency hygiene',
    foundForbiddenPkgs.length === 0,
    foundForbiddenPkgs.length === 0
      ? '0 retired/forbidden packages'
      : `Found forbidden packages: ${foundForbiddenPkgs.join(', ')}`
  )

  // 2. Zero legacy GLSL ShaderMaterial in src/
  const srcFiles = walkFiles(join(root, 'src')).filter(
    (f) => (f.endsWith('.ts') || f.endsWith('.tsx')) && !f.includes('__tests__')
  )
  const legacyShaderHits = []
  for (const file of srcFiles) {
    const text = readFileSync(file, 'utf8')
    if (/\bnew\s+(?:THREE\.)?(?:Raw)?ShaderMaterial\b/.test(text)) {
      legacyShaderHits.push(file.replace(root + '/', ''))
    }
  }
  addCheck(
    'pure WebGPU/TSL shader hygiene',
    legacyShaderHits.length === 0,
    legacyShaderHits.length === 0
      ? `0 legacy ShaderMaterial uses across ${srcFiles.length} source files`
      : `Found legacy ShaderMaterial in: ${legacyShaderHits.join(', ')}`
  )

  // 3. Required dist/ artifacts
  const distDir = join(root, 'dist')
  const distAssetsDir = join(distDir, 'assets')
  const indexHtmlPath = join(distDir, 'index.html')
  const headersPath = join(distDir, '_headers')
  const faviconSvgPath = join(distDir, 'favicon.svg')
  const faviconPngPath = join(distDir, 'favicon-32.png')
  const appleTouchIconPath = join(distDir, 'apple-touch-icon.png')

  addCheck(
    'dist required artifacts',
    existsSync(indexHtmlPath) &&
      existsSync(headersPath) &&
      existsSync(faviconSvgPath) &&
      existsSync(faviconPngPath) &&
      existsSync(appleTouchIconPath),
    `index.html=${existsSync(indexHtmlPath)}, _headers=${existsSync(headersPath)}, favicon.svg=${existsSync(faviconSvgPath)}, favicon-32.png=${existsSync(faviconPngPath)}, apple-touch-icon.png=${existsSync(appleTouchIconPath)}`
  )

  // 4. Initial JS bundle budget
  let initialJsRawBytes = 0
  let initialJsGzipBytes = 0
  const initialJsChunks = []
  const leakedPatterns = []

  if (existsSync(indexHtmlPath)) {
    const html = readFileSync(indexHtmlPath, 'utf8')
    for (const { label, pattern } of BUDGET_LIMITS.forbiddenDistPatterns) {
      if (pattern.test(html)) {
        leakedPatterns.push(`${label} in dist/index.html`)
      }
    }
    const hrefMatches = [...html.matchAll(/(?:src|href)="\/assets\/([^"]+\.js)"/g)]
    const uniqueChunkNames = [...new Set(hrefMatches.map((m) => m[1]))]
    for (const chunkName of uniqueChunkNames) {
      const full = join(distAssetsDir, chunkName)
      if (!existsSync(full)) continue
      const buf = readFileSync(full)
      const gz = gzipSync(buf, { level: 6 })
      initialJsRawBytes += buf.byteLength
      initialJsGzipBytes += gz.byteLength
      initialJsChunks.push({ name: chunkName, rawBytes: buf.byteLength, gzipBytes: gz.byteLength })
    }
  }

  const distAssetNames = existsSync(distAssetsDir) ? readdirSync(distAssetsDir) : []
  for (const name of distAssetNames.filter((n) => n.endsWith('.js') || n.endsWith('.css'))) {
    const text = readFileSync(join(distAssetsDir, name), 'utf8')
    for (const { label, pattern } of BUDGET_LIMITS.forbiddenDistPatterns) {
      if (pattern.test(text)) {
        leakedPatterns.push(`${label} in dist/assets/${name}`)
      }
    }
  }

  addCheck(
    'initial JS bundle budget',
    initialJsChunks.length > 0 &&
      initialJsRawBytes <= BUDGET_LIMITS.maxInitialJsRawBytes &&
      initialJsGzipBytes <= BUDGET_LIMITS.maxInitialJsGzipBytes,
    `${formatBytes(initialJsRawBytes)} raw / ${formatBytes(initialJsGzipBytes)} gzip across ${initialJsChunks.length} initial chunks (limits <= ${formatBytes(BUDGET_LIMITS.maxInitialJsRawBytes)} raw, <= ${formatBytes(BUDGET_LIMITS.maxInitialJsGzipBytes)} gzip)`
  )

  addCheck(
    'dist retired library & CDN font scan',
    leakedPatterns.length === 0,
    leakedPatterns.length === 0
      ? `0 forbidden patterns across dist/index.html and ${distAssetNames.length} assets`
      : `Found forbidden patterns: ${leakedPatterns.join('; ')}`
  )

  // 5. Public Blender GLB asset presence (Wave 1 + Wave 2). Sizes: check-asset-classes.mjs
  const modelsDir = join(root, 'public', 'models')
  const glbCount = walkFiles(modelsDir).filter((f) => f.endsWith('.glb')).length
  const allRequiredModels = [
    ...BUDGET_LIMITS.requiredWave1Models,
    ...BUDGET_LIMITS.requiredWave2Models
  ]
  const missingModels = allRequiredModels.filter((rel) => !existsSync(join(modelsDir, rel)))
  addCheck(
    'Wave 1 + Wave 2 Blender GLB assets',
    missingModels.length === 0,
    missingModels.length === 0
      ? `${glbCount} GLBs`
      : `Missing required GLBs: ${missingModels.join(', ')}`
  )

  // 5b. Foliage & Bark KTX2 PBR atlases
  const foliageDir = join(root, 'public', 'textures', 'foliage')
  const missingFoliage = BUDGET_LIMITS.requiredFoliageTextures.filter(
    (rel) => !existsSync(join(foliageDir, rel))
  )
  let foliageBytes = 0
  for (const rel of BUDGET_LIMITS.requiredFoliageTextures) {
    const p = join(foliageDir, rel)
    if (existsSync(p)) foliageBytes += readFileSync(p).byteLength
  }
  addCheck(
    'Botanical foliage & bark KTX2 PBR textures',
    missingFoliage.length === 0,
    missingFoliage.length === 0
      ? `${BUDGET_LIMITS.requiredFoliageTextures.length} KTX2 maps totaling ${formatBytes(foliageBytes)}`
      : `Missing foliage textures: ${missingFoliage.join(', ')}`
  )

  // 5c. Shared High-Resolution KTX2 PBR Material Library
  const pbrDir = join(root, 'public', 'textures', 'pbr')
  const missingPbr = BUDGET_LIMITS.requiredPbrTextures.filter(
    (rel) => !existsSync(join(pbrDir, rel))
  )
  let pbrBytes = 0
  for (const rel of BUDGET_LIMITS.requiredPbrTextures) {
    const p = join(pbrDir, rel)
    if (existsSync(p)) pbrBytes += readFileSync(p).byteLength
  }
  addCheck(
    'Shared KTX2 PBR library',
    missingPbr.length === 0,
    missingPbr.length === 0
      ? `${BUDGET_LIMITS.requiredPbrTextures.length} KTX2 PBR maps (${formatBytes(pbrBytes)})`
      : `Missing PBR textures: ${missingPbr.join(', ')}`
  )

  // 5d. Shared Real-Scan Ground, Road & Grass KTX2 PBR library
  const groundDir = join(root, 'public', 'textures', 'ground')
  const missingGround = BUDGET_LIMITS.requiredGroundTextures.filter(
    (rel) => !existsSync(join(groundDir, rel))
  )
  let groundBytes = 0
  for (const rel of BUDGET_LIMITS.requiredGroundTextures) {
    const p = join(groundDir, rel)
    if (existsSync(p)) groundBytes += readFileSync(p).byteLength
  }
  addCheck(
    'Shared KTX2 ground, road & grass scans',
    missingGround.length === 0,
    missingGround.length === 0
      ? `${BUDGET_LIMITS.requiredGroundTextures.length} KTX2 ground maps (${formatBytes(groundBytes)})`
      : `Missing ground textures: ${missingGround.join(', ')}`
  )

  // 6. wrangler.jsonc validity
  const wranglerPath = join(root, 'wrangler.jsonc')
  let wranglerOk = false
  let wranglerDetail = 'missing wrangler.jsonc'
  if (existsSync(wranglerPath)) {
    try {
      const cfg = parseJsonc(readFileSync(wranglerPath, 'utf8'))
      wranglerOk =
        cfg.name === 'chill-window' &&
        cfg.account_id === '0bb660503c9b55a8038e1095dc0644d7' &&
        typeof cfg.compatibility_date === 'string' &&
        cfg.workers_dev === true &&
        cfg.assets?.directory === './dist' &&
        cfg.main === './worker/index.js' &&
        cfg.assets?.not_found_handling === 'none' &&
        cfg.assets?.html_handling === 'auto-trailing-slash'
      wranglerDetail = `name=${cfg.name}, assets.directory=${cfg.assets?.directory}, main=${cfg.main}, not_found=${cfg.assets?.not_found_handling}, html_handling=${cfg.assets?.html_handling}`
    } catch (err) {
      wranglerDetail = `invalid JSONC: ${err instanceof Error ? err.message : String(err)}`
    }
  }
  addCheck('wrangler.jsonc Cloudflare Workers Static Assets config', wranglerOk, wranglerDetail)

  // 7. Per-file SHA-256 asset hash manifest freshness (`src/generated/assetHashes.ts`)
  const expectedHashes = computeAssetHashes(root)
  const generatedHashes = parseGeneratedAssetHashes(root)
  const hashDriftIssues = []
  if (!generatedHashes) {
    hashDriftIssues.push('missing src/generated/assetHashes.ts (run npm run assets:hashes)')
  } else {
    for (const [assetUrl, expectedDigest] of Object.entries(expectedHashes)) {
      if (!(assetUrl in generatedHashes)) {
        hashDriftIssues.push(`missing hash entry for ${assetUrl}`)
      } else if (generatedHashes[assetUrl] !== expectedDigest) {
        hashDriftIssues.push(
          `stale hash for ${assetUrl}: manifest=${generatedHashes[assetUrl]} vs disk=${expectedDigest}`
        )
      }
    }
    for (const assetUrl of Object.keys(generatedHashes)) {
      if (!(assetUrl in expectedHashes)) {
        hashDriftIssues.push(`orphaned hash entry for deleted file ${assetUrl}`)
      }
    }
  }
  addCheck(
    'Per-file SHA-256 asset hash manifest freshness',
    hashDriftIssues.length === 0,
    hashDriftIssues.length === 0
      ? `${Object.keys(expectedHashes).length} GLB, KTX2 & static assets match live on-disk SHA-256 digests`
      : hashDriftIssues.slice(0, 6).join('; ') +
          (hashDriftIssues.length > 6 ? ` (+${hashDriftIssues.length - 6} more)` : '')
  )

  // 8. Zero unhashed static `/models/*`, `/textures/*` or `/audio/*` asset URLs bypassing `withAssetVersion()`
  const unhashedUrlHits = []
  const staticAssetUrlRe = /(['"`])(\/(?:models|textures|audio)\/[^'"`\s]+?\.(?:glb|webp|ktx2|mp3|m4a|ogg|opus))\1/g
  for (const file of srcFiles) {
    const relFile = file.replace(root + '/', '')
    if (relFile === 'src/generated/assetHashes.ts' || relFile === 'src/core/assetVersion.ts') {
      continue
    }
    const text = readFileSync(file, 'utf8')
    let m
    staticAssetUrlRe.lastIndex = 0
    while ((m = staticAssetUrlRe.exec(text)) !== null) {
      const prefix = text.slice(Math.max(0, m.index - 40), m.index)
      if (!/withAssetVersion\s*\(\s*$/.test(prefix)) {
        unhashedUrlHits.push(`${relFile}: ${m[2]}`)
      }
    }
  }
  addCheck(
    'Zero unhashed static /models/*, /textures/* or /audio/* URLs in src/',
    unhashedUrlHits.length === 0,
    unhashedUrlHits.length === 0
      ? `0 raw static asset URLs bypassing withAssetVersion() across ${srcFiles.length} source files`
      : `Found unhashed static URLs: ${unhashedUrlHits.join(', ')}`
  )

  // 9. Static GLB interior socket, ground-contact & duplicate-submesh CI gate
  const interiorReport = evaluateInteriors(root)
  for (const ic of interiorReport.checks) {
    addCheck(`Interior GLB · ${ic.name}`, ic.ok, ic.detail)
  }

  // 10. Per-region lazy asset budgets, boot-set exclusion and region GLB socket gate
  for (const rc of evaluateRegions(root).checks) {
    addCheck(`Region assets · ${rc.name}`, rc.ok, rc.detail)
  }

  for (const ac of evaluateAssetClasses(root).checks) {
    addCheck(`Asset classes · ${ac.name}`, ac.ok, ac.detail)
  }

  for (const pc of evaluatePacks(root).checks) {
    addCheck(`Station packs · ${pc.name}`, pc.ok, pc.detail)
  }

  for (const hc of (await evaluateStationHeroes(root)).checks) {
    addCheck(`Station heroes · ${hc.name}`, hc.ok, hc.detail)
  }

  const ok = checks.every((c) => c.ok)
  return {
    ok,
    checks,
    metrics: {
      initialJsRawBytes,
      initialJsGzipBytes,
      initialJsChunks,
      glbCount,
      pbrBytes
    }
  }
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  const report = await evaluateBudgets(process.cwd())
  console.log('\nChill Window 2.0 CI Asset & Bundle Budget Gate')
  console.log('==============================================')
  for (const check of report.checks) {
    const icon = check.ok ? 'PASS' : 'FAIL'
    console.log(`[${icon}] ${check.name}: ${check.detail}`)
  }
  console.log('')
  if (!report.ok) {
    console.error('Budget gate FAILED.')
    process.exit(1)
  }
  console.log('All CI asset & bundle budgets PASSED.')
}
