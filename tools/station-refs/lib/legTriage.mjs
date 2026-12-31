/**
 * Pure systemic triage & batch-repair worklist library for inter-station leg scans.
 * Parses per-leg Finder/fault JSON (graded or ungraded), `pass1.json`, and `run.log`
 * to cluster root-cause multipliers and emit P0-first impact-ranked worklists.
 */
import { gradeRow, levelOfCheck } from './faults.mjs'
import { STREET_CLASSES } from './streets.mjs'

export const ENDPOINT_WINDOW_KM = 5
export const CONTEXT_WINDOW_KM = 0.15

/** Map numeric street class index (0..16) to readable OSM highway name. */
export function streetClassName(cls) {
  const idx = Number(cls)
  if (!Number.isInteger(idx) || idx < 0 || idx >= STREET_CLASSES.length) return `unknown-${cls}`
  return STREET_CLASSES[idx]
}

/** Ensures a fault row carries `level`, `deg`, and `status` (grades ungraded rows via faults.mjs). */
export function ensureGradedRow(row) {
  if (row && (row.level === 'P0' || row.level === 'P1' || row.level === 'P2')) return row
  return gradeRow(row)
}

function parseStreetClass(what) {
  const m = /\bclass\s+(\d+)\b/i.exec(String(what ?? ''))
  return m ? Number(m[1]) : null
}

function parseGradePct(what) {
  const m = /\bclimbs\s+(\d+(?:\.\d+)?)\s*%/i.exec(String(what ?? ''))
  return m ? Number(m[1]) : null
}

function lengthBand(size) {
  const s = Math.abs(Number(size) || 0)
  if (s < 30) return '<30m'
  if (s < 100) return '30-100m'
  if (s < 300) return '100-300m'
  return '>=300m'
}

function distanceBand(right) {
  const d = Math.abs(Number(right) || 0)
  if (d < 10) return '<10m'
  if (d < 25) return '10-25m'
  if (d < 50) return '25-50m'
  return '>=50m'
}

function heightBand(size, edges) {
  const h = Math.abs(Number(size) || 0)
  for (const [limit, label] of edges) {
    if (h < limit) return label
  }
  return `>=${edges[edges.length - 1][0]}m`
}

function gradeBand(pct) {
  if (!Number.isFinite(pct)) return 'unknown'
  if (pct < 50) return '<50%'
  if (pct < 100) return '50-100%'
  if (pct < 200) return '100-200%'
  return '>=200%'
}

function thingType(what) {
  const w = String(what ?? '').toLowerCase()
  if (w.includes('house')) return 'house'
  if (w.includes('pier') || w.includes('wall') || w.includes('mast')) return 'pier-wall-mast'
  if (w.includes('edge of a street') || w.includes('street')) return 'street-edge'
  return 'other'
}

function nearAnyKm(km, list, windowKm = CONTEXT_WINDOW_KM) {
  if (!Number.isFinite(km) || !list.length) return false
  for (const other of list) {
    if (Math.abs(other - km) <= windowKm) return true
  }
  return false
}

/**
 * Computes systemic subtype & root-cause cluster key for a single graded fault row.
 */
export function classifyFaultRow(row, ctx = {}) {
  const kind = row.kind
  const what = String(row.what ?? '')
  const cls = parseStreetClass(what)
  const clsTag = cls !== null ? `cls${cls}:${streetClassName(cls)}` : 'cls?'
  const distTag = distanceBand(row.right)
  const legKm = ctx.legKm ?? null
  const nearEndpoint =
    Number.isFinite(row.km) && (row.km <= ENDPOINT_WINDOW_KM || (Number.isFinite(legKm) && legKm - row.km <= ENDPOINT_WINDOW_KM))

  if (kind === 'street-gap') {
    let emitter = 'other'
    if (what.includes('are on the map and not drawn')) emitter = 'unrendered-road'
    else if (what.includes('are missing between two ends')) emitter = 'disconnected-ends'

    const tags = []
    if (nearAnyKm(row.km, ctx.bridgeKms ?? [])) tags.push('bridge')
    if (nearAnyKm(row.km, ctx.seamKms ?? [])) tags.push('seam')
    if (nearAnyKm(row.km, ctx.airKms ?? [])) tags.push('elevated')
    if (nearEndpoint) tags.push('endpoint')

    const lenTag = lengthBand(row.size)
    return {
      kind,
      subtype: emitter,
      streetClass: cls,
      streetClassName: cls !== null ? streetClassName(cls) : null,
      lengthBand: lenTag,
      distanceBand: distTag,
      contextTags: tags,
      clusterKey: `street-gap|${emitter}|${clsTag}|len:${lenTag}|dist:${distTag}`,
      summary: `street-gap (${emitter}) on ${clsTag}, length ${lenTag}, ${distTag} from rail`,
      hint:
        emitter === 'unrendered-road'
          ? 'OSM road present in towns.roads.roads but missing from drawn LegRoads mesh (check LegRoads filtering, clipping, or tile window).'
          : emitter === 'disconnected-ends'
            ? 'Two aligned road ends have a missing segment between them (check road graph splitting or crossing handoff).'
            : 'Inspect street-gap emitter message.'
    }
  }

  if (kind === 'bridge-end-in-air') {
    const gapTag = heightBand(row.size, [
      [5, '2.5-5m'],
      [10, '5-10m'],
      [25, '10-25m']
    ])
    return {
      kind,
      subtype: `gap:${gapTag}`,
      streetClass: cls,
      streetClassName: cls !== null ? streetClassName(cls) : null,
      heightBand: gapTag,
      distanceBand: distTag,
      contextTags: nearEndpoint ? ['endpoint'] : [],
      clusterKey: `bridge-end-in-air|gap:${gapTag}|${clsTag}`,
      summary: `bridge-end-in-air (${gapTag} drop) on ${clsTag}`,
      hint: 'Verify whether overpass ramp exists or abutments/approach embankments are missing behind deck endpoint.'
    }
  }

  if (kind === 'street-in-air') {
    const hTag = heightBand(row.size, [
      [5, '<5m'],
      [15, '5-15m'],
      [50, '15-50m']
    ])
    return {
      kind,
      subtype: `hang:${hTag}`,
      streetClass: cls,
      streetClassName: cls !== null ? streetClassName(cls) : null,
      heightBand: hTag,
      distanceBand: distTag,
      contextTags: nearAnyKm(row.km, ctx.bridgeKms ?? []) ? ['bridge'] : [],
      clusterKey: `street-in-air|hang:${hTag}|${clsTag}`,
      summary: `street-in-air (${hTag} over land) on ${clsTag}`,
      hint:
        hTag === '>=50m'
          ? 'Severe DEM/bridge height mismatch (check DEM voids, cliff spikes, or viaduct deck flag).'
          : 'Check ground sampling / embankment support / missing bridge deck flag.'
    }
  }

  if (kind === 'street-too-steep') {
    const pct = parseGradePct(what)
    const gTag = gradeBand(pct)
    return {
      kind,
      subtype: `grade:${gTag}`,
      streetClass: cls,
      streetClassName: cls !== null ? streetClassName(cls) : null,
      gradeBand: gTag,
      distanceBand: distTag,
      contextTags: nearEndpoint ? ['endpoint'] : [],
      clusterKey: `street-too-steep|grade:${gTag}|${clsTag}`,
      summary: `street-too-steep (${gTag} grade) on ${clsTag}`,
      hint: 'Check jointY leveling, road-to-terrain projection, or steep DEM cliff along road.'
    }
  }

  if (kind === 'thing-in-train') {
    const tt = thingType(what)
    return {
      kind,
      subtype: tt,
      streetClass: cls,
      streetClassName: cls !== null ? streetClassName(cls) : null,
      distanceBand: distTag,
      contextTags: [],
      clusterKey: `thing-in-train|${tt}`,
      summary: `thing-in-train (${tt}) encroaching track clearance envelope`,
      hint:
        tt === 'house'
          ? 'Building footprint intrudes onto rail clearance — widen rail clearance exclusion in legtowns.py.'
          : tt === 'pier-wall-mast'
            ? 'Bridge pier/wall/mast inside rail envelope — fix crossing pier offset or clearance rule.'
            : 'Road edge overlaps rail envelope — check crossing/parallel road clipping.'
    }
  }

  return {
    kind,
    subtype: cls !== null ? clsTag : 'general',
    streetClass: cls,
    streetClassName: cls !== null ? streetClassName(cls) : null,
    distanceBand: distTag,
    contextTags: nearEndpoint ? ['endpoint'] : [],
    clusterKey: cls !== null ? `${kind}|${clsTag}` : `${kind}|general`,
    summary: cls !== null ? `${kind} on ${clsTag}` : kind,
    hint: 'Group fix at builder/generator layer for this defect kind.'
  }
}

function parseFailureEntry(entry) {
  if (typeof entry === 'string') {
    const clean = entry.replace(/^\*\*P[012]\*\*\s*/i, '').trim()
    const bracket = /^\[([^\]]+)\]\s*(.*)$/.exec(clean)
    if (bracket) {
      return { check: bracket[1].trim(), msg: bracket[2].trim(), level: levelOfCheck(bracket[1].trim()) }
    }
    const colon = /^([^:]+):\s*(.*)$/.exec(clean)
    if (colon) {
      const checkCandidate = colon[1].trim()
      const known = levelOfCheck(checkCandidate)
      const explicitLvl = /^\*\*P([012])\*\*/i.exec(entry)?.[1]
      return { check: checkCandidate, msg: colon[2].trim(), level: explicitLvl ? `P${explicitLvl}` : known }
    }
    return { check: '', msg: clean, level: 'P1' }
  }
  const msg = String(entry?.message ?? entry?.detail ?? entry?.summary ?? '')
  const check = String(entry?.check ?? '')
  const level = entry?.level === 'P0' || entry?.level === 'P1' || entry?.level === 'P2' ? entry.level : levelOfCheck(check)
  return { check, msg, level }
}

/**
 * Extracts explicit structural P0/P1 blockers from `pass1.json`, optional `summaryFailedChecks`, and optional `run.log`.
 */
export function extractStructuralBlockers(legId, pass1 = null, runLog = '', summaryFailedChecks = []) {
  const blockers = []
  const seen = new Set()
  const addBlocker = ({ check, msg, level }) => {
    const dedupeKey = `${check}|${msg}`
    if (seen.has(dedupeKey)) return
    seen.add(dedupeKey)

    let blockerKind = 'check-failure'
    let count = 1
    if (/dem void/i.test(msg) || /void cell/i.test(msg)) {
      blockerKind = 'dem-void'
      const cm = /(\d+)\s+DEM\s+void/i.exec(msg)
      if (cm) count = Number(cm[1])
    } else if (/bearing/i.test(check) || /travelBearingDeg/i.test(msg) || /diverges/i.test(msg)) {
      blockerKind = 'bearing-mismatch'
    } else if (/the line moved|run with --fetch/i.test(msg) || /rail heights/i.test(check)) {
      blockerKind = 'rail-heights-moved'
    } else if (/skipDeadEndService|mappedRiverBridges|gradeSeparatedRoadsOnly|buildingTags|roads\.widths/i.test(msg)) {
      blockerKind = 'pre-bake-config'
    } else if (/tunnel/i.test(check)) {
      blockerKind = 'urban-tunnel-cover'
    } else if (/hero glb/i.test(check)) {
      blockerKind = 'hero-glb-materials'
    } else if (/windowed suspects/i.test(check) && /thing-in-train/i.test(msg)) {
      blockerKind = 'thing-in-train-gate'
    }

    blockers.push({
      legId,
      kind: blockerKind,
      level,
      check: check || blockerKind,
      count,
      message: msg
    })
  }

  for (const f of Array.isArray(pass1?.failures) ? pass1.failures : []) {
    addBlocker(parseFailureEntry(f))
  }
  for (const f of Array.isArray(summaryFailedChecks) ? summaryFailedChecks : []) {
    if (typeof f === 'string' && /ERR_MODULE_NOT_FOUND/i.test(f)) continue // handled below from runLog
    addBlocker(parseFailureEntry(f))
  }

  // Also check `pass1.checks` map in case failures weren't duplicated into `failures[]`.
  if (!pass1?.failures?.length && pass1?.checks && typeof pass1.checks === 'object') {
    for (const [check, entry] of Object.entries(pass1.checks)) {
      if (entry?.status !== 'FAIL') continue
      addBlocker({ check, msg: String(entry.summary ?? entry.detail ?? `${check} failed`), level: levelOfCheck(check) })
    }
  }

  if (runLog && /ERR_MODULE_NOT_FOUND/i.test(runLog)) {
    const m = /ERR_MODULE_NOT_FOUND[\s\S]{0,240}/.exec(runLog)
    blockers.push({
      legId,
      kind: 'pass1-esm-error',
      level: 'P0',
      check: 'verifyPass1 ESM load',
      count: 1,
      message: m ? m[0].replace(/\s+/g, ' ').trim() : 'ERR_MODULE_NOT_FOUND during verifyPass1.mjs'
    })
  }

  return blockers
}

function bumpLevel(target, level) {
  if (level === 'P0') target.p0++
  else if (level === 'P1') target.p1++
  else target.p2++
  target.total++
}

function compareSeverity(a, b) {
  const rank = { P0: 0, P1: 1, P2: 2 }
  return (rank[a] ?? 9) - (rank[b] ?? 9)
}

/**
 * Main pure triage engine.
 * @param {Array<{ id: string, corridor?: string, from?: string, to?: string, legKm?: number, rows: object[], pass1?: object|null, runLog?: string }>} legs
 * @param {{ fault?: string|null, corridor?: string|null, top?: number }} options
 */
export function triageLegsData(legs, { fault = null, corridor = null, top = 25 } = {}) {
  const corridorNorm = corridor ? String(corridor).trim().toLowerCase() : null
  const faultNorm = fault ? String(fault).trim().toLowerCase() : null

  const filteredLegs = corridorNorm
    ? legs.filter((l) => String(l.corridor ?? '').toLowerCase().includes(corridorNorm))
    : legs

  const clusters = new Map()
  const thingInTrain = []
  const structuralBlockers = []
  const streetGapBreakdown = {
    total: 0,
    p0: 0,
    p1: 0,
    p2: 0,
    byEmitter: {},
    byClass: {},
    byLengthBand: {},
    byDistanceBand: {},
    byContext: {}
  }
  const bridgeEndBreakdown = { total: 0, p0: 0, p1: 0, p2: 0, byHeightBand: {} }
  const totals = { legs: filteredLegs.length, p0: 0, p1: 0, p2: 0, total: 0, ungradedConverted: 0 }

  for (const leg of filteredLegs) {
    structuralBlockers.push(
      ...extractStructuralBlockers(leg.id, leg.pass1 ?? null, leg.runLog ?? '', leg.summaryFailedChecks ?? [])
    )

    const graded = (leg.rows ?? []).map((raw) => {
      if (!(raw.level === 'P0' || raw.level === 'P1' || raw.level === 'P2')) totals.ungradedConverted++
      return ensureGradedRow(raw)
    })

    const ctx = {
      legKm: Number.isFinite(leg.legKm) ? leg.legKm : null,
      bridgeKms: graded.filter((r) => r.kind === 'bridge-end-in-air' || r.kind === 'bridge-as-bank').map((r) => r.km).filter(Number.isFinite),
      seamKms: graded.filter((r) => r.kind === 'land-seam' || r.kind === 'land-step').map((r) => r.km).filter(Number.isFinite),
      airKms: graded.filter((r) => r.kind === 'street-in-air').map((r) => r.km).filter(Number.isFinite)
    }

    for (const row of graded) {
      if (faultNorm && row.kind.toLowerCase() !== faultNorm) continue
      bumpLevel(totals, row.level)

      const info = classifyFaultRow(row, ctx)

      if (row.kind === 'street-gap') {
        bumpLevel(streetGapBreakdown, row.level)
        const inc = (map, k) => {
          map[k] ??= { p0: 0, p1: 0, p2: 0, total: 0 }
          bumpLevel(map[k], row.level)
        }
        inc(streetGapBreakdown.byEmitter, info.subtype)
        inc(streetGapBreakdown.byClass, info.streetClass !== null ? `${info.streetClass}:${info.streetClassName}` : 'unknown')
        inc(streetGapBreakdown.byLengthBand, info.lengthBand)
        inc(streetGapBreakdown.byDistanceBand, info.distanceBand)
        if (!info.contextTags.length) inc(streetGapBreakdown.byContext, 'none')
        else for (const t of info.contextTags) inc(streetGapBreakdown.byContext, t)
      }

      if (row.kind === 'bridge-end-in-air') {
        bumpLevel(bridgeEndBreakdown, row.level)
        bridgeEndBreakdown.byHeightBand[info.heightBand] ??= { p0: 0, p1: 0, p2: 0, total: 0 }
        bumpLevel(bridgeEndBreakdown.byHeightBand[info.heightBand], row.level)
      }

      if (row.kind === 'thing-in-train') {
        thingInTrain.push({
          legId: leg.id,
          corridor: leg.corridor ?? null,
          level: row.level,
          subtype: info.subtype,
          km: Number.isFinite(row.km) ? Number(row.km.toFixed(3)) : null,
          rightM: Number.isFinite(row.right) ? row.right : null,
          lat: Number.isFinite(row.lat) ? Number(row.lat.toFixed(6)) : null,
          lon: Number.isFinite(row.lon) ? Number(row.lon.toFixed(6)) : null,
          size: Number.isFinite(row.size) ? Number(row.size.toFixed(2)) : null,
          what: String(row.what ?? '')
        })
      }

      let cluster = clusters.get(info.clusterKey)
      if (!cluster) {
        cluster = {
          clusterKey: info.clusterKey,
          kind: info.kind,
          subtype: info.subtype,
          summary: info.summary,
          hint: info.hint,
          p0: 0,
          p1: 0,
          p2: 0,
          total: 0,
          legs: new Map(),
          contextCounts: {},
          samples: []
        }
        clusters.set(info.clusterKey, cluster)
      }
      bumpLevel(cluster, row.level)
      for (const t of info.contextTags) cluster.contextCounts[t] = (cluster.contextCounts[t] ?? 0) + 1
      cluster.legs.set(leg.id, (cluster.legs.get(leg.id) ?? 0) + 1)
      if (cluster.samples.length < 3 || (row.level === 'P0' && cluster.samples.some((s) => s.level !== 'P0'))) {
        cluster.samples.push({
          legId: leg.id,
          level: row.level,
          km: Number.isFinite(row.km) ? Number(row.km.toFixed(3)) : null,
          rightM: Number.isFinite(row.right) ? row.right : null,
          deg: row.deg ?? null,
          size: Number.isFinite(row.size) ? Number(row.size.toFixed(1)) : null,
          lat: Number.isFinite(row.lat) ? Number(row.lat.toFixed(5)) : null,
          lon: Number.isFinite(row.lon) ? Number(row.lon.toFixed(5)) : null,
          what: String(row.what ?? '')
        })
        cluster.samples.sort((a, b) => compareSeverity(a.level, b.level) || (b.size ?? 0) - (a.size ?? 0))
        if (cluster.samples.length > 3) cluster.samples.length = 3
      }
    }
  }

  // Sort clusters strictly P0-first, then P1, then P2, then total, then leg breadth.
  const rankedClusters = [...clusters.values()]
    .map((c) => {
      const legsRanked = [...c.legs.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([legId, count]) => ({ legId, count }))
      const impactScore = c.p0 * 10000 + c.p1 * 100 + c.p2
      return {
        clusterKey: c.clusterKey,
        kind: c.kind,
        subtype: c.subtype,
        summary: c.summary,
        hint: c.hint,
        p0: c.p0,
        p1: c.p1,
        p2: c.p2,
        total: c.total,
        impactScore,
        affectedLegCount: legsRanked.length,
        topLegs: legsRanked.slice(0, 5),
        contextCounts: c.contextCounts,
        samples: c.samples
      }
    })
    .sort((a, b) => b.p0 - a.p0 || b.p1 - a.p1 || b.p2 - a.p2 || b.affectedLegCount - a.affectedLegCount || a.clusterKey.localeCompare(b.clusterKey))

  thingInTrain.sort((a, b) => a.legId.localeCompare(b.legId) || (a.km ?? 0) - (b.km ?? 0))
  structuralBlockers.sort((a, b) => compareSeverity(a.level, b.level) || a.kind.localeCompare(b.kind) || a.legId.localeCompare(b.legId))

  const limit = Number.isFinite(top) && top > 0 ? Math.floor(top) : rankedClusters.length

  return {
    filters: { fault: fault ?? null, corridor: corridor ?? null, top: limit },
    totals,
    structuralBlockers,
    streetGapBreakdown,
    bridgeEndBreakdown,
    thingInTrain,
    clusterCount: rankedClusters.length,
    worklist: rankedClusters.slice(0, limit)
  }
}

function fmtCountsTable(obj, labelHeader) {
  const rows = Object.entries(obj ?? {}).sort((a, b) => b[1].p0 - a[1].p0 || b[1].p1 - a[1].p1 || b[1].total - a[1].total)
  if (!rows.length) return '_None_\n'
  return [
    `| ${labelHeader} | P0 | P1 | P2 | Total |`,
    '| --- | ---: | ---: | ---: | ---: |',
    ...rows.map(([k, v]) => `| \`${k}\` | ${v.p0} | ${v.p1} | ${v.p2} | ${v.total} |`)
  ].join('\n')
}

/** Renders the triage output as a compact, actionable Markdown worklist. */
export function renderTriageMarkdown(report, { sourceLabel = 'scan' } = {}) {
  const lines = [
    `# Inter-Station Leg Triage & Batch-Repair Worklist`,
    '',
    `- **Source:** \`${sourceLabel}\``,
    `- **Filters:** fault=${report.filters.fault ?? 'all'}, corridor=${report.filters.corridor ?? 'all'}, top=${report.filters.top}`,
    `- **Legs analyzed:** ${report.totals.legs}`,
    `- **Fault totals:** **P0: ${report.totals.p0}** | P1: ${report.totals.p1} | P2: ${report.totals.p2} | Total: ${report.totals.total}` +
      (report.totals.ungradedConverted ? ` (${report.totals.ungradedConverted} rows graded on-the-fly via \`faults.mjs\`)` : ''),
    `- **Systemic clusters:** ${report.clusterCount} (showing top ${report.worklist.length})`,
    ''
  ]

  lines.push('## Structural Blockers (Pass-1 / Terrain / Bearing / ESM)', '')
  const p0Blockers = report.structuralBlockers.filter((b) => b.level === 'P0')
  if (!report.structuralBlockers.length) {
    lines.push('_None_', '')
  } else {
    lines.push(`P0 structural blockers: **${p0Blockers.length}** (total check failures: ${report.structuralBlockers.length})`, '')
    lines.push('| Level | Leg | Blocker Kind | Check | Detail |')
    lines.push('| :---: | --- | --- | --- | --- |')
    for (const b of report.structuralBlockers) {
      lines.push(`| ${b.level} | \`${b.legId}\` | \`${b.kind}\` | ${b.check} | ${b.message.replaceAll('|', '\\|')} |`)
    }
    lines.push('')
  }

  if (report.streetGapBreakdown.total > 0) {
    lines.push('## `street-gap` Systemic Breakdown', '')
    lines.push(
      `Total: **P0 ${report.streetGapBreakdown.p0}** / P1 ${report.streetGapBreakdown.p1} / P2 ${report.streetGapBreakdown.p2} (${report.streetGapBreakdown.total} total)`,
      ''
    )
    lines.push('### By Emitter', '', fmtCountsTable(report.streetGapBreakdown.byEmitter, 'Emitter'), '')
    lines.push('### By Road Class', '', fmtCountsTable(report.streetGapBreakdown.byClass, 'Class'), '')
    lines.push('### By Gap Length', '', fmtCountsTable(report.streetGapBreakdown.byLengthBand, 'Length'), '')
    lines.push('### By Distance from Rail', '', fmtCountsTable(report.streetGapBreakdown.byDistanceBand, '|right|'), '')
    lines.push('### By Nearby Context (±150 m / ±5 km endpoint)', '', fmtCountsTable(report.streetGapBreakdown.byContext, 'Context'), '')
  }

  if (report.bridgeEndBreakdown.total > 0) {
    lines.push('## `bridge-end-in-air` Breakdown by Drop Height', '')
    lines.push(fmtCountsTable(report.bridgeEndBreakdown.byHeightBand, 'Drop Height'), '')
  }

  if (report.thingInTrain.length > 0) {
    lines.push(`## \`thing-in-train\` P0 Sites (${report.thingInTrain.length})`, '')
    lines.push('| Leg | Type | km | right (m) | WGS84 (lat, lon) | Detail |')
    lines.push('| --- | --- | ---: | ---: | --- | --- |')
    for (const t of report.thingInTrain) {
      const coords = t.lat !== null && t.lon !== null ? `\`${t.lat},${t.lon}\`` : '?'
      lines.push(`| \`${t.legId}\` | \`${t.subtype}\` | ${t.km ?? '?'} | ${t.rightM ?? '?'} | ${coords} | ${t.what.replaceAll('|', '\\|')} |`)
    }
    lines.push('')
  }

  lines.push(`## Impact-Ranked Batch Repair Worklist (Top ${report.worklist.length})`, '')
  lines.push('| # | P0 | P1 | P2 | Legs | Cluster | Action Hint | Top Legs |')
  lines.push('| ---: | ---: | ---: | ---: | ---: | --- | --- | --- |')
  report.worklist.forEach((c, idx) => {
    const topLegs = c.topLegs.map((l) => `\`${l.legId}\` (${l.count})`).join(', ')
    lines.push(
      `| ${idx + 1} | **${c.p0}** | ${c.p1} | ${c.p2} | ${c.affectedLegCount} | ${c.summary} | ${c.hint} | ${topLegs} |`
    )
  })
  lines.push('')

  return lines.join('\n')
}
