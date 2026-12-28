import { digest, makeTask } from './audit.mjs'

// RFC 4180 quoting, including commas, escaped quotes and newlines inside a field.
export function readCSV(text) {
  const rows = [], row = []; let field = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++ } else quoted = !quoted
    } else if (!quoted && (c === ',' || c === '\n')) {
      row.push(field.replace(/\r$/, '')); field = ''
      if (c === '\n') { rows.push(row.splice(0)); }
    } else field += c
  }
  if (quoted) throw new Error('Unclosed CSV quote')
  if (field || row.length) { row.push(field.replace(/\r$/, '')); rows.push(row) }
  const header = rows.shift()
  if (!header?.includes('sampleId') || !header.includes('side')) throw new Error('CSV requires sampleId and side')
  return rows.filter(r => r.some(Boolean)).map(r => {
    if (r.length !== header.length) throw new Error('CSV row width differs from header')
    return Object.fromEntries(header.map((name, i) => [name, r[i]]))
  })
}
const box = b => Array.isArray(b) ? b : b && [b.x, b.y, b.w ?? b.width, b.h ?? b.height]
const category = value => {
  if (/投影错觉|projection|illusion/.test(value)) return 'projection-illusion'
  if (/净空|承托|穿插|接缝|隧道|边界|物理/.test(value)) return 'physical-conflict'
  if (/地标|导向|辨识/.test(value)) return 'landmark-recognition'
  if (/丰富|tourist/.test(value)) return 'tourist-richness'
  if (/细节|材质|质感/.test(value)) return 'detail'
  return 'other'
}

export function adoptReviews(plan, captures, rows, sourceFindings, role, reviewer) {
  const reviews = new Map(), errors = []
  for (const row of rows) {
    const capture = captures.captures.find(c => c.sampleId === row.sampleId && c.side === row.side)
    const hash = row.sha256 ?? row.imageSha256
    if (!capture || row.revision !== plan.revision || hash !== capture.imageSha256 || !row.originalImage?.endsWith(capture.file)) { errors.push(`${row.sampleId}/${row.side}: image/revision mismatch`); continue }
    const pack = plan.packages.find(p => p.sampleIds.includes(row.sampleId))
    if (!pack) { errors.push(`${row.sampleId}: no package`); continue }
    if (!reviews.has(pack.id)) reviews.set(pack.id, { schemaVersion: 1, task: makeTask(plan, pack.id, role, reviewer), entries: [] })
    const originals = sourceFindings.filter(f => f.sampleId === row.sampleId && f.side === row.side)
    const inspection = row.inspection ?? row.method ?? ''
    const inspected = Boolean(row.conclusion) && !/未目检|unreviewed/i.test(row.conclusion)
    const sourceDate = row.reviewedAt ?? originals[0]?.reviewedAt ?? sourceFindings.find(f => f.reviewedAt)?.reviewedAt ?? null
    const findings = originals.map(f => ({
      id: f.id, category: category(f.category), severity: f.severity === 'P3' ? 'P2' : f.severity, confidence: typeof f.confidence === 'string' ? f.confidence : 'low',
      causeKey: f.causeKey ?? `external:${f.id}`, object: f.object ?? f.title ?? f.id, box: box(f.bbox),
      impact: f.passengerImpact ?? f.impact, recommendation: f.recommendation,
      evidence: `${f.visibleEvidence ?? ''} ${f.pendingScope ?? f.verificationScope?.pending ?? ''}`.trim(),
      // An imported review, even if named “independent”, never becomes a final verdict automatically.
      verdict: 'needs-recheck', crossChecks: (f.evidence ?? []).filter(e => e.sampleId !== f.sampleId || e.side !== f.side).map(e => ({ sampleId: e.sampleId, side: e.side, imageSha256: e.imageSha256 ?? e.sha256, note: e.note ?? 'External supporting image; inspect independence before deciding' })),
      external: { id: f.id, severity: f.severity, category: f.category, confidence: f.confidence, roles: f.roles ?? f.role, status: f.status, referenceLinks: f.referenceLinks ?? [] }
    }))
    reviews.get(pack.id).entries.push({ sampleId: row.sampleId, side: row.side, file: capture.file, imageSha256: hash, visuallyInspected: inspected, checkedAt: sourceDate,
      status: 'needs-recheck', summary: row.conclusion || 'External row has no inspection conclusion', findings,
      inspectionLevel: /原图|展开/.test(inspection) ? 'original' : 'thumbnail',
      external: { sourceRevision: row.revision, inspection, hudStatus: row.hudStatus, actualHUD: row.photoHUD ?? row.actualHud, independentEvidenceGroup: row.evidenceGroup ?? row.independentEvidenceGroup, checkedAtSource: row.reviewedAt ? 'CSV row' : 'same batch finding timestamp' }
    })
  }
  return { schemaVersion: 1, importSummary: { inputRows: rows.length, inputFindings: sourceFindings.length, importedRows: [...reviews.values()].reduce((n, r) => n + r.entries.length, 0), errors }, reviews: [...reviews.values()] }
}

const textHUD = text => String(text ?? '').replaceAll('\u00a0', ' ').replace(/\s+/g, ' ').trim()
export function adoptCorrections(captures, input, checkedAt, reviewer) {
  const output = []
  for (const row of input) {
    const pair = captures.captures.filter(c => c.sampleId === row.id)
    for (const c of pair) {
      const isAffected = c.side === row.side
      const stale = isAffected && /pixels stale/i.test(row.pixelStatus)
      const correct = /visually verified correct/i.test(row.pixelStatus)
      if (!row.verifiedBy || !row.evidence?.some(e => e.side === c.side && e.file === c.file)) continue
      const observed = isAffected ? row.pixelReadout : c.hud
      output.push({ sampleId: c.sampleId, side: c.side, imageSha256: c.imageSha256, anomaly: 'hud-disagreement', recorded: c.hud,
        observed, expected: row.expected, pixelStatus: stale ? 'stale' : correct || !isAffected && textHUD(c.hud) === textHUD(row.expected) ? 'correct' : 'unknown',
        visuallyVerified: true, reviewer, checkedAt, note: `${row.pixelStatus}; ${row.verifiedBy}; raw records preserved`, sourceDigest: digest(row) })
    }
  }
  return output
}
