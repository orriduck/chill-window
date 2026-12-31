import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { syncAboutPage } from './generate-about-page.mjs'
import { checkSkillsStatic } from './ci/check-skill-loop.mjs'

export const DOC_FILES = ['README.md', 'AGENTS.md', 'CONTRIBUTING.md']

export const SCRIPT_DESCRIPTIONS = {
  predev: 'Bake station packs before the dev server',
  dev: 'Vite dev server',
  prebuild: 'Bake station packs into public/packs/ before the bundle',
  build: 'Production Vite bundle (regenerates the asset hash manifest)',
  preview: 'Serve the production bundle locally',
  typecheck: 'TypeScript strict check',
  test: 'Vitest unit suite, including the rendering-stability benchmark (no GPU)',
  'test:ci': 'Only the core behaviour tests, as CI runs them',
  'test:areas': 'The core tests plus the groups of your changed files (`-- --list` only prints them)',
  'check:budgets': 'Bundle, GLB, texture, asset-hash, interior GLB and station pack budgets',
  'check:heights': 'Rail height of every open leg against the real ground (`-- --fetch` reads that ground again)',
  'check:packs': 'Station pack gate: index present, files match hashes and sources, per-pack size cap',
  'check:station-heroes': 'Static GLB gate for Pack v2 sculpted hero stations: meshopt, 0 embedded images, sockets, Track 1/2 clearance and platform contact',
  'packs:bake': 'Bake content-hashed station packs (public/packs/) and print the size report',
  'check:interiors': 'Static GLB socket, ground-contact and duplicate-mesh gate',
  'check:regions': 'Per-region lazy asset budgets, boot-set exclusion and region GLB socket / footprint gate',
  'check:skills': 'Domain skill validator: core sections, repo path hygiene and bloat cap',
  'test:changed': 'Run only Vitest tests affected by current git changes',
  'check:release': 'Static release guard on dist/: cache-busting headers, shipped asset hashes, visible version',
  'smoke:deploy': 'Post-deploy check of the live Worker: version in shipped JS, 200s and _headers cache headers',
  'smoke:live': 'Local real-time WebGPU load of the live site (`-- --preview` for dist/): passes once the loading screen clears and a non-black frame renders',
  'docs:sync': 'Regenerate the marked README.md / AGENTS.md / CONTRIBUTING.md sections from code',
  'docs:check': 'Fail when README.md / AGENTS.md / CONTRIBUTING.md drift from code',
  'version:bump': 'Auto-increment the patch version (`major.feature.openStations.patch`) in package.json, package-lock.json and synced docs (--dry-run to preview)',
  'merge:pr': 'Rebase onto origin/main, auto-bump patch version, sync docs, verify release gates and fast-forward push to main (--dry-run / --no-push)',
  'verify:release': 'One-command release guard: every gate plus the WebGPU player baseline, visual and region checks (`-- --ci` skips the browser)',
  'verify:player': 'WebGPU player baseline: every car, seat and camera view, asset hashes, version tag (local GPU)',
  'verify:visual': 'WebGPU visual check: 8 reference shots, ground contact, cruise FPS / draw calls / triangles, GPU leaks, HUD click-through (local GPU)',
  'verify:regions': 'WebGPU region shot pack: 12 fixed shots per audited region, frame budgets, ground contact, baseline image diff (local GPU)',
  'verify:route-stability': 'WebGPU route run through city, mountains, approaches and open country in two countries: frame-time stability at the 45 fps cap (local GPU)',
  'score:landscape': 'Landscape acceptance scorecard for a station: 7 dimensions 0-4, horizon sweep, matched photos, judge pack (local GPU)',
  'score:frame-share': 'Frame share per class along the route (object-ID render) and the scorecard causes ranked by share x gap (local GPU)',
  'score:open-line': 'Open-line scorecard: near ground and trees from the seat and window vs matched photos, per class from the object-ID mask (local GPU)',
  'verify:stations': 'Station shot pack, per-ring cost (--rings), approach/dwell/departure run (--approach) and OSM layout check (--layout) (local GPU)',
  'verify:horizon': 'Far horizon audit: 8 bearings at five stations, parked and moving; fails when a shot has no full 360-degree ring; --strip writes a 360-degree strip (local GPU)',
  'probe:zurich': 'Zurich HB cold start: ready time, station buildings shown at entry, no main-thread block or long frame after entry (local GPU; needs a build)',
  'probe:boot': 'Loading-screen stage timings, main-thread blocks in the TSL pipelines stage, per-group pipeline warmup log (local GPU; needs a build)',
  'probe:ride': 'Rides into stations from 2.6 km out: frames over budget, long tasks, render pipelines built inside a frame (local GPU; needs a build)',
  'review:regions': 'Blind region review pack: shuffled shots, separate answer key, AI pre-check prompt and scorer (local GPU)',
  'review:ab': 'Blind A/B pack: plan, capture per checkout, one page with a separate answer key, scorer (local GPU)',
  'soak:borders': 'Border soak: real-time border crossings and a 3-minute hub hold, heap / GPU growth and slow frames (local GPU)',
  'soak:ride': 'Long-ride soak: camera shake vs ride time (--mode quick) and a real-time ride with heap / GPU growth (--mode soak) (local GPU)',
  'audit:loop': 'Full-loop headless world audit every 2 km: floating trees, track clearance, bridge decks, tunnel cover (weekly CI)',
  'audit:scene': 'Programmatic scene defect & curb-anchor audit across station kits and 3D road levels (--station <id> | --all)',
  'bench:lighting': 'Fixed-scene lighting benchmark: frame time, draw calls and a reference image (local GPU)',
  'probe:shadows': 'Shadow flicker probe: frame-to-frame shadow change and shadow-map renders per second on fixed stretches (local GPU)',
  'verify:stability': 'Fixed-view temporal stability gate: full-frame flicker on fixed stretches with wind frozen, including a multi-track station; fails above a 2% spike (local GPU)',
  'refs:stations': 'Station reference pipeline: manifest, 5 km OSM rings with visibility and cost estimates, open photo / street / 3D links, station cards, runtime kits (`-- osm|visual|cards|kit|status`)',
  'ref:fetch': 'Fetch and stitch Esri World Imagery north-up reference tiles with exact Web Mercator / WGS84 framing metadata (`--lat/--lon | --bbox | --station`)',
  'ref:compare': 'Render a self-contained tabbed dark-card three-way comparison HTML (real satellite + before + after + optional oblique closeups) from a JSON manifest',
  'legs:triage': 'Cluster systemic root causes across inter-station leg scans and emit a P0-first impact-ranked batch repair worklist (Markdown + JSON)',
  'assets:hashes': 'Regenerate src/generated/assetHashes.ts',
  'assets:build': 'Rebuild Blender GLBs, KTX2 PBR maps and foliage textures',
  'assets:optimize': 'Meshopt / dedup / prune every GLB',
  'assets:horizons': 'Fill the colour under transparent horizon band texels (no dark fringe)',
}

export const RETIRED = [
  {
    name: 'CABIN dollhouse cutaway camera mode',
    note: 'migrated to `window`',
    guard: { file: 'src/store/trainStore.ts', absent: /export type CameraMode =[^\n]*'cabin'/ }
  },
  {
    name: 'Platform camera view',
    note: 'removed in v2.4.89',
    guard: { file: 'src/store/trainStore.ts', absent: /export type CameraMode =[^\n]*'platform'/ }
  },
  {
    name: 'Focus Journey timer',
    note: 'removed in v2.1.2; focus comes from the ride itself',
    guard: { missingFile: 'src/systems/focusJourney.ts' }
  },
  {
    name: 'Manual biome / time-of-day / weather controls',
    note: 'zero-switch immersion; the Itinerary only boards a clicked station'
  },
  {
    name: 'Synthetic accelerated day/night cycle',
    note: 'real UTC wall clock and astronomical sun position'
  },
  {
    name: 'Scaled 72 km loop',
    note: 'replaced by the true 1:1 real-distance circuit'
  },
  { name: '`howler`', note: 'pure native Web Audio', guard: { dependency: 'howler' } },
  { name: '`@react-three/*`', note: 'plain Three.js WebGPU', guard: { dependency: /^@react-three\// } },
  { name: '`three-stdlib`', note: 'three/addons', guard: { dependency: 'three-stdlib' } },
  { name: '`tailwindcss`', note: 'plain CSS tokens', guard: { dependency: 'tailwindcss' } }
]

const fmtInt = (n) => Math.round(n).toLocaleString('en-US')

function countFiles(dir, ext) {
  if (!existsSync(dir)) return 0
  let n = 0
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry)
    if (statSync(p).isDirectory()) n += countFiles(p, ext)
    else if (p.endsWith(ext)) n++
  }
  return n
}

async function loadModules(root) {
  const { createServer } = await import('vite')
  const server = await createServer({
    configFile: false,
    root,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    define: { __APP_VERSION__: JSON.stringify('docs') }
  })
  try {
    const [net, consist, interiors, shortcuts, regions, regionSampler] = await Promise.all([
      server.ssrLoadModule('/src/world/GlobalRailNetwork.ts'),
      server.ssrLoadModule('/src/train/TrainConsist.ts'),
      server.ssrLoadModule('/src/train-interior/CarInteriorSpec.ts'),
      server.ssrLoadModule('/src/ui/keyboardShortcuts.ts'),
      server.ssrLoadModule('/src/world/regions/RegionRegistry.ts'),
      server.ssrLoadModule('/src/world/regions/RegionSampler.ts')
    ])
    return { net, consist, interiors, shortcuts, regions, regionSampler }
  } finally {
    await server.close()
  }
}

export async function collectFacts(root = process.cwd()) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const { net, consist, interiors, shortcuts, regions, regionSampler } = await loadModules(root)
  const legs = net.GLOBAL_LEGS
  const isWild = (i) => legs[(i + legs.length) % legs.length].legKind === 'wilderness-overland'
  const wildernessRuns = legs.filter((_l, i) => isWild(i) && isWild(i + 1) && !isWild(i - 1)).length
  const runs = regionSampler.getRegionStationRuns()
  return {
    pkg,
    inline: {
      version: pkg.version,
      'station-count': String(net.GLOBAL_STATION_COUNT),
      'circuit-km': fmtInt(net.GLOBAL_REAL_CIRCUIT_KM),
      'hub-count': String(net.GLOBAL_ANCHOR_HUBS.length),
      'intermediate-count': String(net.GLOBAL_STATION_COUNT - net.GLOBAL_ANCHOR_HUBS.length),
      'subsea-tunnel-count': String(legs.filter((l) => l.legKind === 'subsea-tunnel').length),
      'wilderness-corridor-count': String(wildernessRuns),
      'region-count': String(regions.REGION_SPECS.length),
      'art-region-count': String(regions.REGION_SPECS.filter((r) => r.art).length),
      'car-count': String(consist.COACH_COUNT),
      'consist-length-m': String(Math.round(consist.CONSIST_TOTAL_LENGTH_M)),
      'interior-count': String(interiors.SELECTABLE_CAR_INTERIOR_SPECS.length),
      'glb-count': String(countFiles(join(root, 'public/models'), '.glb')),
      'texture-count': String(countFiles(join(root, 'public/textures'), '.webp'))
    },
    hubs: net.GLOBAL_ANCHOR_HUBS.map((h) => ({ name: h.name, country: h.country })),
    regions: regions.REGION_SPECS.map((r) => ({
      id: r.id,
      name: r.name,
      wave: r.wave,
      art: r.art,
      stations: runs[r.id].map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', ')
    })),
    interiors: interiors.SELECTABLE_CAR_INTERIOR_SPECS.map((s) => ({
      title: s.title,
      id: s.id,
      seatCount: s.seatCount
    })),
    shortcuts: shortcuts.SHORTCUT_ROWS.map((r) => ({ keys: r.keys, effect: r.effect }))
  }
}

export function renderBlocks(facts) {
  const scriptNames = Object.keys(facts.pkg.scripts ?? {})
  const wranglerCmd = 'npx wrangler deploy --dry-run'
  const width = Math.max(wranglerCmd.length, ...scriptNames.map((n) => `npm run ${n}`.length)) + 2
  return {
    hubs: facts.hubs.map((h) => `- ${h.name} (${h.country})`).join('\n'),
    regions: [
      '| Region | Id | Stations | Art wave | Own art |',
      '| --- | --- | --- | --- | --- |',
      ...facts.regions.map((r) => `| ${r.name} | \`${r.id}\` | ${r.stations} | ${r.wave} | ${r.art ? 'yes' : 'no'} |`)
    ].join('\n'),
    interiors: facts.interiors
      .map((c) => `- **${c.title}** (\`${c.id}\`, ${c.seatCount} camera seats)`)
      .join('\n'),
    shortcuts: [
      '| Key / Action | Effect |',
      '| --- | --- |',
      ...facts.shortcuts.map((r) => `| ${r.keys} | ${r.effect} |`)
    ].join('\n'),
    scripts: [
      '```bash',
      ...scriptNames.map((n) => `${`npm run ${n}`.padEnd(width)}# ${SCRIPT_DESCRIPTIONS[n] ?? ''}`.trimEnd()),
      wranglerCmd.padEnd(width) + '# Verify Cloudflare Workers Static Assets packaging',
      '```'
    ].join('\n'),
    retired: RETIRED.map((r) => `- ${r.name} — ${r.note}`).join('\n')
  }
}

const MARKER_RE = /<!-- docs:begin ([a-z0-9-]+) -->([\s\S]*?)<!-- docs:end \1 -->/g

export function applyDocBlocks(text, inline, blocks) {
  const unknown = []
  const out = text.replace(MARKER_RE, (_m, name, body) => {
    const multiline = body.startsWith('\n')
    let value
    if (multiline && name in blocks) value = `\n${blocks[name]}\n`
    else if (!multiline && name in inline) value = inline[name]
    else {
      unknown.push(name)
      return _m
    }
    return `<!-- docs:begin ${name} -->${value}<!-- docs:end ${name} -->`
  })
  return { text: out, unknown }
}

export function checkFactGuards(root, pkg) {
  const problems = []
  const scriptNames = Object.keys(pkg.scripts ?? {})
  for (const n of scriptNames) {
    if (!SCRIPT_DESCRIPTIONS[n]) problems.push(`npm script "${n}" has no entry in SCRIPT_DESCRIPTIONS (scripts/docs-sync.mjs)`)
  }
  for (const n of Object.keys(SCRIPT_DESCRIPTIONS)) {
    if (!scriptNames.includes(n)) problems.push(`SCRIPT_DESCRIPTIONS lists "${n}" but package.json has no such script`)
  }
  const deps = Object.keys({ ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) })
  for (const r of RETIRED) {
    const g = r.guard
    if (!g) continue
    if (g.dependency) {
      const hit = deps.find((d) => (typeof g.dependency === 'string' ? d === g.dependency : g.dependency.test(d)))
      if (hit) problems.push(`retired "${r.name}" is back in package.json (${hit})`)
    }
    if (g.missingFile && existsSync(join(root, g.missingFile))) {
      problems.push(`retired "${r.name}" is back: ${g.missingFile} exists`)
    }
    if (g.file && g.absent && existsSync(join(root, g.file)) && g.absent.test(readFileSync(join(root, g.file), 'utf8'))) {
      problems.push(`retired "${r.name}" is back in ${g.file}`)
    }
  }
  return problems
}

export async function syncDocs(root = process.cwd(), { check = false } = {}) {
  const facts = await collectFacts(root)
  const blocks = renderBlocks(facts)
  const problems = checkFactGuards(root, facts.pkg)
  const changed = []
  for (const file of DOC_FILES) {
    const path = join(root, file)
    const before = readFileSync(path, 'utf8')
    const { text, unknown } = applyDocBlocks(before, facts.inline, blocks)
    for (const name of unknown) problems.push(`${file}: unknown docs marker "${name}"`)
    if (text !== before) {
      changed.push(file)
      if (!check) writeFileSync(path, text)
    }
  }
  const about = syncAboutPage(root, { check })
  if (about.changed) changed.push('public/about/index.html')
  if (check) {
    const skills = checkSkillsStatic(root)
    for (const w of skills.warnings) console.warn(`[docs] skill warn: ${w}`)
    for (const e of skills.errors) problems.push(`skill loop: ${e}`)
  }
  return { changed, problems, facts }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  const check = process.argv.includes('--check')
  const root = process.cwd()
  const { changed, problems } = await syncDocs(root, { check })
  for (const p of problems) console.error(`[docs] ${p}`)
  if (check && changed.length > 0) {
    console.error(`[docs] ${changed.map((f) => relative(root, join(root, f))).join(', ')} out of date. Run: npm run docs:sync`)
  } else if (!check) {
    console.log(changed.length ? `[docs] updated ${changed.join(', ')}` : '[docs] already up to date')
  } else {
    console.log('[docs] README.md, AGENTS.md, CONTRIBUTING.md and public/about/index.html match the code')
  }
  if (problems.length > 0 || (check && changed.length > 0)) process.exit(1)
}
