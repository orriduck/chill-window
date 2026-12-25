/**
 * Full-loop headless world audit (docs/LANDSCAPE_PLAN.md 4.2): every `--step` metres over the 1:1 loop,
 * plus every bridge and tunnel, at the fixed audit seed. No GPU. Weekly in CI, or locally:
 *
 *   npm run audit:loop                         # whole loop, every 2 km
 *   npm run audit:loop -- --region jiangnan    # one region (its legs and borders)
 *   npm run audit:loop -- --leg sargans        # the leg that starts at this station
 *   npm run audit:loop -- --step 10000 --limit 200
 *   npm run audit:loop -- --part 2/6           # one sixth of the samples, to run six at the same time
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { loadSourceModules } from './lib/ssr.mjs'

function parseArgs(argv) {
  const opts = { step: 2000, region: null, leg: null, part: [1, 1], limit: Infinity, out: resolve('.verify/audit-loop.json') }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--step') opts.step = Number(argv[++i]) || opts.step
    else if (argv[i] === '--region') opts.region = argv[++i]
    else if (argv[i] === '--leg') opts.leg = argv[++i]
    else if (argv[i] === '--part') opts.part = argv[++i].split('/').map(Number)
    else if (argv[i] === '--limit') opts.limit = Number(argv[++i]) || opts.limit
    else if (argv[i] === '--out') opts.out = resolve(argv[++i])
  }
  return opts
}

async function loadModules() {
  const { server, modules } = await loadSourceModules([
    '/src/world/GlobalRailNetwork.ts',
    '/src/world/regions/RegionWorldAudit.ts',
    '/src/world/regions/RegionTransects.ts',
    '/src/world/regions/LegStructures.ts'
  ])
  const [net, audit, transects, structures] = modules
  return { server, net, audit, transects, structures }
}

async function run() {
  const opts = parseArgs(process.argv.slice(2))
  const { server, net, audit, transects, structures } = await loadModules()
  const t0 = Date.now()
  const failures = [], closed = []
  const counts = { samples: 0, trees: 0, bridges: 0, tunnels: 0 }
  let minTrackClearance = Infinity
  let minDeckClearance = Infinity
  let minTunnelCover = Infinity
  const packsDir = resolve('public/packs')
  const packsIndex = join(packsDir, 'index.json')
  if (existsSync(packsIndex)) {
    const idx = JSON.parse(readFileSync(packsIndex, 'utf8'))
    for (const p of idx.packs) {
      const f = p.files?.track
      if (!f) continue
      const buf = readFileSync(join(packsDir, p.path, f.file))
      audit.setRealTrackLine(p.id, audit.decodeRealTrackBin(buf, { terminus: Boolean(f.terminus), inbound: f.inbound, outbound: f.outbound }))
    }
  }
  await audit.loadScapes()
  const rig = audit.createAuditRig()
  try {
    const legs = (opts.region ? transects.regionLegs(opts.region) : net.GLOBAL_LEGS).filter((l) => !opts.leg || l.fromStationId === opts.leg)
    if (legs.length === 0) throw new Error(`unknown region or leg "${opts.region ?? opts.leg}"`)
    const samples = []
    for (const leg of legs) {
      for (let s = leg.startS + opts.step * 0.5; s < leg.endS; s += opts.step) samples.push({ kind: 'tree', s, leg })
      for (const x of structures.legStructures(leg)) {
        // The hill of a short tunnel is at full height in its middle only.
        const at = x.openAt || x.endM - x.startM < 400 ? [0.5] : [0.1, 0.5, 0.9]
        for (const f of at) samples.push({ kind: x.kind, s: leg.startS + x.startM + (x.endM - x.startM) * f, leg, openAt: x.openAt })
      }
      for (const [a, b] of structures.bridgesWithoutOpening(leg)) closed.push(`${leg.fromStationId}→${leg.toStationId} @${Math.round(a)} m, ${Math.round(b - a)} m long`)
    }
    samples.sort((a, b) => a.s - b.s)
    const [part, parts] = opts.part, size = Math.ceil(samples.length / parts)
    const todo = samples.slice((part - 1) * size, part * size).slice(0, opts.limit)
    for (const [i, smp] of todo.entries()) {
      audit.settleAuditRig(rig, smp.s)
      const at = `leg ${smp.leg.fromStationId}→${smp.leg.toStationId} @${Math.round(smp.s - smp.leg.startS)} m`
      counts.samples++
      if (smp.kind === 'tunnel') {
        counts.tunnels++
        const cover = audit.tunnelCoverAt(rig, smp.s)
        minTunnelCover = Math.min(minTunnelCover, cover)
        const least = audit.minCoverAt(smp.s)
        if (cover < least) failures.push(`${at}: tunnel cover ${cover.toFixed(2)} m < ${least}`)
        continue
      }
      if (smp.kind === 'bridge') {
        counts.bridges++
        const clear = audit.deckClearanceAt(rig, smp.s, smp.openAt && ((lat) => smp.leg.startS + smp.openAt(lat)))
        minDeckClearance = Math.min(minDeckClearance, clear)
        if (clear < audit.MIN_DECK_CLEARANCE_M) failures.push(`${at}: terrain ${clear.toFixed(2)} m below deck < ${audit.MIN_DECK_CLEARANCE_M}`)
      }
      const a = audit.auditTrees(rig, smp.s)
      counts.trees += a.checkedTrees
      minTrackClearance = Math.min(minTrackClearance, a.trackClearanceM)
      if (a.floatingTreeCount || a.outOfTerrainBoundsTrees) failures.push(`${at}: floating=${a.floatingTreeCount} oob=${a.outOfTerrainBoundsTrees} maxGap=${a.maxTreeGapM}`)
      if (a.trackClearanceM < audit.MIN_TREE_TRACK_CLEARANCE_M) failures.push(`${at}: tree ${a.trackClearanceM.toFixed(1)} m from the track`)
      if ((i + 1) % 500 === 0) console.log(`[audit-loop] ${i + 1}/${todo.length} samples, ${failures.length} failures, ${Math.round((Date.now() - t0) / 1000)} s`)
    }
  } finally {
    rig.dispose()
    await server.close()
  }
  const report = {
    timestamp: new Date().toISOString(),
    region: opts.region ?? 'all',
    leg: opts.leg ?? 'all',
    part: opts.part.join('/'),
    stepM: opts.step,
    seconds: Math.round((Date.now() - t0) / 1000),
    ...counts,
    minTrackClearanceM: Number.isFinite(minTrackClearance) ? Math.round(minTrackClearance * 10) / 10 : null,
    minDeckClearanceM: Number.isFinite(minDeckClearance) ? Math.round(minDeckClearance * 100) / 100 : null,
    minTunnelCoverM: Number.isFinite(minTunnelCover) ? Math.round(minTunnelCover * 100) / 100 : null,
    failures,
    bridgesWithoutOpening: closed
  }
  mkdirSync(dirname(opts.out), { recursive: true })
  writeFileSync(opts.out, JSON.stringify(report, null, 2))
  console.log(
    `[audit-loop] ${counts.samples} samples (${counts.bridges} bridge, ${counts.tunnels} tunnel), ${counts.trees} trees checked in ${report.seconds} s; ` +
      `min track clearance ${report.minTrackClearanceM} m, deck ${report.minDeckClearanceM} m, tunnel cover ${report.minTunnelCoverM} m -> ${opts.out}`
  )
  if (closed.length) console.log(`[audit-loop] note: nothing is mapped under ${closed.length} surveyed bridges, so the game draws no opening there (list in the report)`)
  if (failures.length) {
    console.error(`[audit-loop] FAILED (${failures.length}):\n  - ${failures.slice(0, 40).join('\n  - ')}`)
    process.exitCode = 1
  } else {
    console.log('[audit-loop] PASSED')
  }
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
