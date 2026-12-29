import { readinessProblems, townStateProblems } from './readiness.mjs'
import { eyeEvidence, eyePoseProblems } from './eye.mjs'
import { createHash } from 'node:crypto'
import { readFileSync, realpathSync } from 'node:fs'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { planCorridorSegments } from '../station-refs/planSegments.mjs'

export const ROLES = ['finder', 'ref', 'verifier']
const SIDES = ['left', 'right']
const HUBS = ['new-york-penn', 'chicago-union', 'boston-south', 'zurich-hb', 'denver-union', 'innsbruck-hbf', 'salzburg-hbf']
export const digest = value => createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex')
const requireValue = (condition, message) => { if (!condition) throw new Error(message) }
const finite = Number.isFinite
const nonempty = value => typeof value === 'string' && value.trim().length > 0
const unique = values => [...new Set(values)]
const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const stateOK = state => state && revisionOK(state.revision) && revisionOK(state.tree) && sha(state.workingDiffSha256) && sha(state.packIndexSha256)
const revisionOK = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)
const contentState = state => state && Object.fromEntries(['revision', 'tree', 'workingDiffSha256', 'packIndexSha256'].map(key => [key, state[key]]))
const metre = sample => sample.pathOffsetM ?? sample.metres
const pointKey = sample => [sample.kind, sample.leg, sample.to, sample.heading ?? (sample.back ? 'return' : 'out'), Math.round(metre(sample))].join(':')
const hudText = value => String(value ?? '').replaceAll('\u00a0', ' ').replace(/\s+/g, ' ').trim()
const frameKey = (id, side) => `${id}/${side}`

export function imagePath(root, file) {
  requireValue(nonempty(file) && !isAbsolute(file) && !file.includes('\\'), 'Image must use a relative POSIX path')
  const base = realpathSync(root), path = realpathSync(resolve(base, file))
  requireValue(!relative(base, path).split(sep).includes('..'), `Image escapes its root: ${file}`)
  return path
}

export function repositoryInputs(root, revision) {
  const corridor = planCorridorSegments(root)
  const stations = unique(corridor.legs.flatMap(l => [l.from, l.to]).concat(corridor.missingOpenLegs.flatMap(l => [l.from, l.to])))
    .map(id => ({ id, name: id, open: true }))
  const legs = corridor.legs.map(l => ({ fromStationId: l.from, toStationId: l.to, lengthM: l.legM }))
  const windows = corridor.legs.flatMap(l => l.segments.map(s => ({ id: s.id, leg: l.from, to: l.to, kind: 'main', fromM: s.startKm * 1000, toM: s.endKm * 1000, inspectFromM: s.inspectFromKm * 1000, inspectToM: s.inspectToKm * 1000, lateralHalfKm: s.lateralHalfKm })))
  const samples = corridor.legs.flatMap(l => {
    const positions = [0, 250, 750, 1500, 2500, 5000, l.legM - 5000, l.legM - 2500, l.legM - 1500, l.legM - 750, l.legM - 250, l.legM]
    for (let m = 10000; m < l.legM; m += 5000) positions.push(m)
    return unique(positions.filter(m => m >= 0 && m <= l.legM).map(Math.round)).sort((a, b) => a - b).flatMap(m => [1, -1].map(heading => ({
      id: `${l.id}-${m}-${heading === 1 ? 'out' : 'return'}`, kind: 'main', leg: l.from, to: l.to, metres: m, pathOffsetM: m,
      heading, anchorStation: l.from, anchorDistanceM: m, sides: SIDES, reasons: ['planning-grid'],
      windowIds: windows.filter(w => w.leg === l.from && w.to === l.to && m >= w.fromM - 0.501 && m <= w.toM + 0.501).map(w => w.id)
    })))
  })
  return { inventory: { revision, stations, legs, windows, branches: [], missingOpenLegs: corridor.missingOpenLegs, specialCoverage: 'Branch/turnback samples need an explicit inventory; main-loop grid does not cover them.' }, samples }
}

export function makePlan(inventory, inputSamples, prioritySamples = []) {
  requireValue(revisionOK(inventory.revision), 'inventory.revision must be a full Git SHA')
  requireValue(Array.isArray(inventory.stations) && Array.isArray(inventory.windows) && Array.isArray(inputSamples), 'Expected inventory stations/windows and a sample array')
  const round6 = value => Math.round(value * 1e6) / 1e6
  const nearStation = distance => round6(distance) >= 0 && round6(distance) <= 5000
  // The explicit open route order is independent of geographic station array indices.
  const nextStops = new Map()
  for (const section of inventory.sections ?? []) for (let i = 0; i < section.length - 1; i++) {
    const ends = nextStops.get(section[i]) ?? new Set(); ends.add(section[i + 1]); nextStops.set(section[i], ends)
  }
  const branchGroups = new Map(), branchCoverageGaps = []
  for (const branch of inventory.branches ?? []) {
    const group = branchGroups.get(branch.anchor) ?? { anchor: branch.anchor, lengthM: 0, to: null }
    group.lengthM += Math.abs(branch.maxD - branch.minD)
    const ends = nextStops.get(branch.anchor)
    group.to = branch.toStationId ?? (ends?.size === 1 ? [...ends][0] : null)
    branchGroups.set(branch.anchor, group)
  }
  for (const group of branchGroups.values()) if (!group.to || !finite(group.lengthM)) branchCoverageGaps.push(`Unresolved branch endpoints/length for ${group.anchor}; provide explicit open sections and branch minD/maxD`)
  const windows = inventory.windows.map(w => {
    const branch = (inventory.branches ?? []).find(b => b.id === w.leg)
    return branch && w.coordinate !== 'pathOffsetM' && finite(branch.maxD) ? { ...w, fromM: branch.maxD - w.toM, toM: branch.maxD - w.fromM, sourceFromD: w.fromM, sourceToD: w.toM, coordinate: 'pathOffsetM' } : w
  })
  const byPoint = new Map(), aliases = new Map()
  for (const input of inputSamples) {
    const branch = (inventory.branches ?? []).find(b => b.id === input.leg)
    const sample = branch ? { ...input, to: input.to ?? branchGroups.get(branch.anchor)?.to ?? branch.anchor, heading: input.heading ?? null, branchDirectionLocal: branch.direction } : input
    requireValue(nonempty(sample.id) && nonempty(sample.kind) && nonempty(sample.leg) && nonempty(sample.to) && finite(metre(sample)) && ([1, -1].includes(sample.heading) || branch && sample.heading === null && typeof sample.back === 'boolean'), 'Invalid sample location/direction')
    const key = pointKey(sample)
    requireValue(!aliases.has(sample.id) || aliases.get(sample.id) === key, `Sample ID has conflicting locations: ${sample.id}`)
    aliases.set(sample.id, key)
    const old = byPoint.get(key)
    if (old) { old.aliases = unique([...old.aliases, sample.id]); old.windowIds = unique([...old.windowIds, ...sample.windowIds ?? []]); continue }
    byPoint.set(key, { ...sample, pathOffsetM: metre(sample), anchorStation: sample.anchorStation ?? sample.leg, anchorDistanceM: sample.anchorDistanceM ?? metre(sample), aliases: [sample.id], sides: SIDES, windowIds: sample.windowIds ?? [] })
  }
  const samples = [...byPoint.values()]
  const packages = []
  const priority = new Map(prioritySamples.filter(s => s.priorityStation).map(s => [s.id, s.priorityStation]))
  for (const station of inventory.stations.filter(s => s.open)) {
    const legs = (inventory.legs ?? []).filter(l => l.fromStationId === station.id || l.toStationId === station.id)
    const selected = samples.filter(s => {
      if (s.kind === 'main') return legs.some(l => l.fromStationId === s.leg && l.toStationId === s.to && nearStation(l.fromStationId === station.id ? metre(s) : l.lengthM - metre(s)))
      const branch = (inventory.branches ?? []).find(b => b.id === s.leg), group = branchGroups.get(branch?.anchor)
      if (!group || !finite(s.anchorDistanceM)) return false
      return station.id === group.anchor && nearStation(s.anchorDistanceM) || station.id === group.to && nearStation(group.lengthM - s.anchorDistanceM)
    })
    packages.push({ id: `station:${station.id}`, kind: 'station', priority: HUBS.includes(station.id) || [...priority.values()].includes(station.id) || station.tier === 'hub' ? 0 : 1, station: station.id, label: station.name ?? station.id, sampleIds: selected.map(s => s.id), note: 'Departure/arrival static review; not proof of a moving 2-minute ride.' })
  }
  for (const w of windows) {
    requireValue(nonempty(w.id) && finite(w.fromM) && finite(w.toM) && w.toM > w.fromM, 'Invalid corridor window')
    const last = !windows.some(other => other.kind === w.kind && other.leg === w.leg && other.to === w.to && other.fromM >= w.toM && other.id !== w.id)
    const selected = samples.filter(s => s.kind === w.kind && s.leg === w.leg && (w.kind !== 'main' || s.to === w.to) && (round6(metre(s)) >= round6(w.fromM) && (round6(metre(s)) < round6(w.toM) || last && round6(metre(s)) <= round6(w.toM) + (w.kind === 'main' ? 0.501 : 0))))
    packages.push({ id: `segment:${w.id}`, kind: w.kind === 'main' ? 'segment' : 'special', priority: w.kind === 'main' ? 2 : 3, label: w.id, coordinate: 'pathOffsetM', sourceFromD: w.sourceFromD, sourceToD: w.sourceToD, fromM: w.fromM, toM: w.toM, lateralHalfKm: w.lateralHalfKm ?? 2.5, sampleIds: selected.map(s => s.id) })
  }
  for (const branch of inventory.branches ?? []) {
    const selected = samples.filter(s => s.kind === branch.id || s.leg === branch.id)
    if (!packages.some(p => p.kind === 'special' && selected.some(s => p.sampleIds.includes(s.id)))) packages.push({ id: `special:${branch.id}`, kind: 'special', priority: 3, label: branch.id, sampleIds: selected.map(s => s.id) })
  }
  requireValue(new Set(packages.map(p => p.id)).size === packages.length, 'Duplicate package ID')
  return { schemaVersion: 1, revision: inventory.revision, sourceState: inventory.sourceState ?? null, roles: ROLES, samples, packages: packages.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id)), branchCoverageGaps, missingOpenLegs: inventory.missingOpenLegs ?? [], specialCoverage: inventory.specialCoverage ?? null }
}

function captureProblems(record, frame, sample) {
  const issues = [...readinessProblems({ ...frame, sourceState: record.sourceState }), ...townStateProblems(record.settled?.scene?.townStates, { sourceState: record.sourceState, referenceS: record.settled?.scene?.referenceS, branchD: record.located?.d }).map(i => `scene-${i}`)], settled = record.settled, submitted = frame.submitted
  const check = (ok, text) => { if (!ok) issues.push(text) }
  check(record.qualified === true && Array.isArray(record.errors) && record.errors.length === 0, 'capture-unqualified')
  check(settled?.scene?.ready === true, 'scene-proof-missing-or-unready')
  check(settled?.backend === 'WebGPU' && settled.legReady === true && settled.chunksLoading === false, 'resources-not-ready')
  check(Array.isArray(settled?.kits) && settled.kits.every(k => k.state === 'ready' && k.reveal >= 0.99), 'kit-not-ready')
  check(Array.isArray(settled?.towns) && settled.towns.every(t => t.pending === 0 && t.jobs === 0 && t.revealing === 0), 'towns-not-ready')
  check(frame.kitState?.pending === false && frame.kitState.progress >= 0.99, 'frame-kit-not-ready')
  check(frame.profile?.cameraMode === 'window' && frame.visual?.cameraMode === 'window' && frame.cabinOff === true && frame.profile?.fadeActive === false, 'not-passenger-window-cabin-only')
  issues.push(...eyePoseProblems(eyeEvidence(frame)))
  check(nonempty(frame.readout) && finite(frame.carRailS) && [1, -1].includes(frame.heading) , 'hud-or-direction-missing')
  check(finite(submitted?.frame) && finite(settled?.frame) && finite(record.located?.frame) && submitted.frame > Math.max(settled.frame, record.located.frame) && frame.frame >= submitted.frame && submitted.serial > 0 && nonempty(submitted.camera), 'stale-render-frame')
  const dir = submitted?.direction, wanted = frame.wanted, tangent = frame.tangent
  const vector = v => Array.isArray(v) && v.length === 3 && v.every(finite) && Math.hypot(v[0], v[2]) > 0.5
  check(vector(dir) && vector(wanted) && vector(tangent), 'camera-direction-missing')
  if (vector(dir) && vector(wanted) && vector(tangent)) {
    const dot = (dir[0] * wanted[0] + dir[2] * wanted[2]) / (Math.hypot(dir[0], dir[2]) * Math.hypot(wanted[0], wanted[2]))
    const cross = (tangent[2] * dir[0] - tangent[0] * dir[2]) * frame.heading
    check(dot > 0.99 && (frame.side === 'left' ? cross > 0 : cross < 0), 'wrong-submitted-side')
  }
  return issues
}

export function importCaptures(plan, records, imagesRoot, previous = null) {
  if (previous) requireValue(previous.planDigest === digest(plan), 'Previous captures belong to another plan')
  const known = new Map(plan.samples.flatMap(s => s.aliases.map(id => [id, s])))
  const captures = [], rejected = []
  let sourceState = plan.sourceState
  for (const record of records) {
    const sample = known.get(record.sample?.id)
    if (!sample) { rejected.push({ sampleId: record.sample?.id ?? '?', scope: 'supplemental-not-in-plan', frames: (record.frames ?? []).map(f => ({ side: f.side, file: f.file, sha256: f.sha256, issues: readinessProblems(f) })), issues: ['unknown-sample'] }); continue }
    if (!sourceState && record.revision === plan.revision) sourceState = record.sourceState
    for (const frame of record.frames ?? []) {
      const issues = captureProblems(record, frame, sample)
      if (record.revision !== plan.revision || record.sourceState?.revision !== plan.revision) issues.push('wrong-revision')
      if (!stateOK(record.sourceState) || !sourceState || digest(contentState(record.sourceState)) !== digest(contentState(sourceState))) issues.push('wrong-source-state')
      if (pointKey({ ...record.sample, to: record.sample.to ?? sample.to, heading: record.sample.heading ?? sample.heading }) !== pointKey(sample) || record.sample.back !== sample.back) issues.push('wrong-location')
      if (!SIDES.includes(frame.side)) issues.push('wrong-side')
      let imageSha256 = null
      try { imageSha256 = digest(readFileSync(imagePath(imagesRoot, frame.file))) } catch { issues.push('image-missing-or-unsafe') }
      if (!sha(frame.sha256) || imageSha256 !== frame.sha256) issues.push('image-hash-mismatch')
      const captureNamespace = record.sourceState?.captureRunId ?? String(record.lockInode ?? record.batch ?? record.created)
      const previous = captures.filter(c => c.sampleId === sample.id && c.captureNamespace === captureNamespace).at(-1)
      if (previous && frame.side !== previous.side && (frame.submitted?.frame <= previous.submittedFrame || frame.submitted?.serial <= previous.serial)) issues.push('stale-side-switch')
      const anomalies = []
      if (finite(sample.s) && finite(frame.motion?.s) && Math.abs(sample.s - frame.motion.s) > 0.001) anomalies.push('planned-position-normalized')
      if (sample.heading !== null && frame.heading !== sample.heading) anomalies.push('planned-direction-normalized')
      captures.push({ eyeProof: eyeEvidence(frame), plannedS: sample.s, actualS: frame.motion?.s, sceneTownStates: record.settled?.scene?.townStates, sceneTownContext: { sourceState: record.sourceState, referenceS: record.settled?.scene?.referenceS, branchD: record.located?.d }, sceneReady: record.settled?.scene?.ready, readiness: { sourceState: record.sourceState, routeLeg: frame.routeLeg, branchD: frame.branchD, motion: { s: frame.motion?.s }, submitted: { worldReadyProof: frame.submitted?.worldReadyProof }, hudAfterScreenshot: frame.hudAfterScreenshot, readout: frame.readout, heading: frame.heading }, usedPackIds: record.settled?.kits?.map(k => k.id), captureNamespace, recordDigest: digest(record), anomalies, plannedHeading: sample.heading, plannedTraversal: sample.back ?? null, poseKey: digest([Math.round(frame.carRailS * 100), frame.pose?.slice(0, 3).map(v => Math.round(v * 100)), Math.round(frame.eyeAboveRail * 100), Math.round(frame.fov * 100), frame.submitted?.direction?.map(v => Math.round(v * 100)), sample.kind === 'branch' ? frame.branchD : null]), sampleId: sample.id, side: frame.side, file: frame.file, imageSha256, revision: record.revision, sourceState: record.sourceState, submittedFrame: frame.submitted?.frame, serial: frame.submitted?.serial, hud: frame.readout, anchorStation: sample.anchorStation, anchorDistanceM: sample.anchorDistanceM, pathOffsetM: sample.pathOffsetM, heading: frame.heading, carRailS: frame.carRailS, eyeAboveRail: frame.eyeAboveRail, seat: frame.seatLabel, direction: frame.submitted?.direction, fov: frame.fov, issues: unique(issues) })
    }
  }
  for (const c of captures) {
    const opposite = captures.find(o => o.sampleId === c.sampleId && o.side !== c.side)
    if (opposite && opposite.hud !== c.hud) c.anomalies.push('hud-disagreement')
    if (captures.some(o => o.sampleId !== c.sampleId && o.poseKey === c.poseKey)) c.anomalies.push('repeated-standing-pose')
  }
  const byImage = new Map()
  for (const c of captures) {
    if (!c.imageSha256 || c.issues.length) continue
    const keys = byImage.get(c.imageSha256) ?? new Set(); keys.add(frameKey(c.sampleId, c.side)); byImage.set(c.imageSha256, keys)
  }
  for (const c of captures) if (byImage.get(c.imageSha256)?.size > 1) {
    if (captures.some(other => other.imageSha256 === c.imageSha256 && other.poseKey !== c.poseKey)) c.issues.push('duplicate-image')
    else c.anomalies.push('shared-identical-view')
  }
  const chosen = new Map()
  for (const c of captures) {
    const key = frameKey(c.sampleId, c.side), old = chosen.get(key)
    // A failed retry must not silently replace valid evidence; invalidations are explicit.
    if (!old || old.issues.length || !c.issues.length) {
      if (old) rejected.push({ sampleId: old.sampleId, side: old.side, imageSha256: old.imageSha256, recordDigest: old.recordDigest, scope: 'superseded-capture', issues: old.issues })
      chosen.set(key, c)
    }
    else rejected.push({ sampleId: c.sampleId, side: c.side, issues: c.issues })
  }
  return { schemaVersion: 1, revision: plan.revision, planDigest: digest(plan), sourceState, captures: [...chosen.values()], rejected, invalidations: previous?.invalidations ?? [] }
}

export function makeTask(plan, packageId, role, reviewer) {
  const pack = plan.packages.find(p => p.id === packageId)
  requireValue(pack && ROLES.includes(role) && /^[a-zA-Z0-9_-]+$/.test(reviewer), 'Expected existing package, finder|ref|verifier, and a simple reviewer ID')
  return { schemaVersion: 1, revision: plan.revision, planDigest: digest(plan), packageId, role, reviewer, sampleIds: pack.sampleIds }
}

export function reviewTemplate(plan, captures, task) {
  requireValue(captures.planDigest === digest(plan) && task.planDigest === digest(plan), 'Plan changed; recreate import/task')
  return { schemaVersion: 1, task, entries: task.sampleIds.flatMap(sampleId => SIDES.map(side => {
    const c = captures.captures.find(c => c.sampleId === sampleId && c.side === side)
    return { sampleId, side, file: c?.file ?? null, imageSha256: c?.imageSha256 ?? null, visuallyInspected: false, checkedAt: null, status: 'unreviewed', summary: '', findings: [] }
  })) }
}

const CATEGORIES = ['physical-conflict', 'projection-illusion', 'tourist-richness', 'landmark-recognition', 'detail', 'resource', 'other']
function findingProblems(finding) {
  const issues = []
  if (!nonempty(finding.id) || !CATEGORIES.includes(finding.category) || !['P0', 'P1', 'P2'].includes(finding.severity) || !['high', 'medium', 'low'].includes(finding.confidence)) issues.push('finding-classification')
  for (const field of ['causeKey', 'object', 'impact', 'recommendation', 'evidence']) if (!nonempty(finding[field])) issues.push(`finding-${field}`)
  const b = finding.box
  if (!Array.isArray(b) || b.length !== 4 || !b.every(finite) || b[0] < 0 || b[1] < 0 || b[2] <= 0 || b[3] <= 0 || b[0] + b[2] > 1 || b[1] + b[3] > 1) issues.push('finding-normalized-box')
  if (!['needs-recheck', 'confirmed', 'dismissed'].includes(finding.verdict)) issues.push('finding-verdict')
  if (!Array.isArray(finding.crossChecks)) issues.push('finding-crosschecks')
  return issues
}

export function summarize(plan, captures, reviews, imagesRoot, corrections = []) {
  requireValue(captures.planDigest === digest(plan) && captures.revision === plan.revision, 'Captures belong to another plan/revision')
  const samples = new Map(plan.samples.map(s => [s.id, s])), evidence = new Map(), gaps = [], badReviews = [], inspected = new Map(), findings = [], declared = new Map()
  for (const c of captures.captures) {
    const legacyEye = { seatLabel: c.seat, fov: c.fov, eyeAboveRail: c.eyeAboveRail }
    let eyeIssues = eyePoseProblems(c.eyeProof ?? legacyEye)
    // A stripped legacy ledger cannot establish which original eye input failed.
    // Ask for raw reimport instead of repeating its reference-height pose verdict.
    if (!c.eyeProof && (eyeIssues.length || c.issues.some(i => i.startsWith('eye-')))) eyeIssues = ['eye-proof-reimport-required']
    const issues = unique([...c.issues.filter(i => !i.startsWith('eye-')), ...eyeIssues, ...townStateProblems(c.sceneTownStates, c.sceneTownContext).map(i => `scene-${i}`), ...(c.sceneReady === true ? [] : ['scene-proof-missing-or-unready']), ...readinessProblems(c.readiness ?? {})])
    try { if (digest(readFileSync(imagePath(imagesRoot, c.file))) !== c.imageSha256) issues.push('image-changed') } catch { issues.push('image-missing-or-unsafe') }
    if (captures.invalidations.some(i => i.sampleId === c.sampleId && i.side === c.side && (!i.imageSha256 || i.imageSha256 === c.imageSha256))) issues.push('invalidated-retake')
    const acceptedCorrections = corrections.filter(x => x.sampleId === c.sampleId && x.side === c.side && x.imageSha256 === c.imageSha256 && x.visuallyVerified === true && nonempty(x.reviewer) && nonempty(x.note) && nonempty(x.observed) && nonempty(x.checkedAt) && finite(Date.parse(x.checkedAt)) && ['hud-disagreement', 'planned-direction-normalized'].includes(x.anomaly) && (x.anomaly !== 'hud-disagreement' || x.pixelStatus === 'correct' && nonempty(x.expected) && hudText(x.observed) === hudText(x.expected)) && x.recorded === (x.anomaly === 'hud-disagreement' ? c.hud : String(c.plannedHeading)))
    if (corrections.some(x => x.sampleId === c.sampleId && x.side === c.side && x.imageSha256 === c.imageSha256 && x.pixelStatus === 'stale')) issues.push('hud-pixels-stale')
    for (const anomaly of c.anomalies ?? []) if (!['repeated-standing-pose', 'shared-identical-view'].includes(anomaly) && !acceptedCorrections.some(x => x.anomaly === anomaly)) issues.push(anomaly)
    evidence.set(frameKey(c.sampleId, c.side), { ...c, corrections: acceptedCorrections, issues })
  }
  for (const review of reviews) {
    const t = review.task
    let expected
    try { expected = t && makeTask(plan, t.packageId, t.role, t.reviewer) } catch { expected = null }
    if (!t || !expected || digest(t) !== digest(expected)) { badReviews.push('Review task does not match this plan'); continue }
    if (!Array.isArray(review.entries)) { badReviews.push(`${t.reviewer}: missing entries`); continue }
    for (const entry of review.entries) {
      const key = frameKey(entry.sampleId, entry.side), c = evidence.get(key)
      if (entry.visuallyInspected !== true && entry.status === 'unreviewed' && t.sampleIds.includes(entry.sampleId) && SIDES.includes(entry.side)) continue
      if (!t.sampleIds.includes(entry.sampleId) || !SIDES.includes(entry.side) || !c || entry.imageSha256 !== c.imageSha256 || entry.file !== c.file) { badReviews.push(`${t.reviewer}: ${key}: evidence mismatch`); continue }
      if (entry.visuallyInspected === true) {
        const people = declared.get(key) ?? new Set(); people.add(t.reviewer); declared.set(key, people)
      }
      if (entry.visuallyInspected !== true || !nonempty(entry.checkedAt) || !finite(Date.parse(entry.checkedAt)) || !['reviewed', 'needs-recheck', 'decided'].includes(entry.status) || !nonempty(entry.summary)) continue
      const errors = (entry.findings ?? []).flatMap(findingProblems)
      if (errors.length) { badReviews.push(`${t.reviewer}: ${key}: ${unique(errors).join(', ')}`); continue }
      for (const f of entry.findings ?? []) if (!findings.some(old => old.sampleId === entry.sampleId && old.side === entry.side && old.id === f.id && old.reviewer === t.reviewer && old.role === t.role)) findings.push({ ...f, sampleId: entry.sampleId, side: entry.side, imageSha256: c.imageSha256, file: c.file, role: t.role, reviewer: t.reviewer, location: samples.get(entry.sampleId), capture: c })
      if (c.issues.length) continue
      const item = { ...entry, role: t.role, reviewer: t.reviewer, packageId: t.packageId }
      const list = inspected.get(key) ?? []
      // Overlapping station/segment tasks are observations of the same image, never extra coverage.
      if (list.some(r => r.reviewer === t.reviewer && r.role === t.role && digest({ ...r, packageId: '' }) !== digest({ ...item, packageId: '' }))) { badReviews.push(`${t.reviewer}: ${key}: conflicting duplicate review`); continue }
      if (!list.some(r => r.reviewer === t.reviewer && r.role === t.role)) list.push(item)
      inspected.set(key, list)
    }
  }
  const metrics = { declaredReviewed: declared.size, reviewOverlap: [...declared.values()].filter(people => people.size > 1).length, plannedIds: plan.samples.reduce((n, s) => n + s.aliases.length * 2, 0), planned: plan.samples.length * 2, independentImages: 0, independentViews: 0, captured: 0, reviewed: 0, needsRecheck: 0, decided: 0 }
  const validImages = new Set(), validPoses = new Set()
  const states = new Map()
  for (const s of plan.samples) for (const side of SIDES) {
    const key = frameKey(s.id, side), c = evidence.get(key), rows = inspected.get(key) ?? []
    const reasons = !c ? ['missing-side'] : [...c.issues]
    const valid = c && reasons.length === 0
    if (valid) { metrics.captured++; validImages.add(c.imageSha256); validPoses.add(c.poseKey) }
    const seen = valid && rows.length > 0
    if (seen) metrics.reviewed++
    const independent = rows.some(f => f.role === 'finder' && rows.some(r => r.role === 'ref' && r.reviewer !== f.reviewer && rows.some(v => v.role === 'verifier' && v.status === 'decided' && v.reviewer !== f.reviewer && v.reviewer !== r.reviewer)))
    const complete = seen && independent && !rows.some(r => r.status === 'needs-recheck')
    if (complete) metrics.decided++
    if (seen && !complete) metrics.needsRecheck++
    if (valid) for (const role of ROLES) if (!rows.some(r => r.role === role)) reasons.push(`unreviewed:${role}`)
    if (seen && !complete) reasons.push('independent-decision-pending')
    if (reasons.length) gaps.push({ sampleId: s.id, side, anchorStation: s.anchorStation, anchorDistanceM: s.anchorDistanceM, pathOffsetM: s.pathOffsetM, heading: s.heading, windowIds: s.windowIds, reasons: unique(reasons) })
    states.set(key, { captured: Boolean(valid), reviewed: Boolean(seen), decided: Boolean(complete) })
  }
  metrics.independentImages = validImages.size
  metrics.independentViews = validPoses.size
  // A local observation joins a cause only when a checked neighbor/side actually connects it.
  const checksFor = f => (f.crossChecks ?? []).filter(x => {
    const other = evidence.get(frameKey(x.sampleId, x.side)), here = samples.get(f.sampleId), there = samples.get(x.sampleId)
    return nonempty(x.note) && other && other.issues.length === 0 && other.imageSha256 === x.imageSha256 && other.imageSha256 !== f.imageSha256 && other.poseKey !== f.capture.poseKey && here?.leg === there?.leg && here?.kind === there?.kind && Math.abs(here.pathOffsetM - there.pathOffsetM) <= 1000.501
  })
  const cause = f => `${f.location.kind}:${f.location.leg}:${f.category}:${f.object}:${f.causeKey}`
  const checkedFindings = findings.map(f => ({ ...f, crossChecks: checksFor(f) }))
  const groups = new Map()
  for (const f of checkedFindings) {
    const corroborated = f.crossChecks.length > 0
    const peer = checkedFindings.find(o => cause(o) === cause(f) && o.crossChecks.length &&
      (o.sampleId === f.sampleId && o.side === f.side || o.crossChecks.some(x => x.sampleId === f.sampleId && x.side === f.side)))
    const confirmed = f.verdict !== 'needs-recheck' && f.role === 'verifier' && corroborated && states.get(frameKey(f.sampleId, f.side))?.decided
    const key = corroborated || peer ? cause(f) : `${f.sampleId}:${f.side}:${f.id}`
    const group = groups.get(key) ?? { key, category: f.category, severity: f.severity, observations: [], verdict: 'needs-recheck' }
    if (f.severity < group.severity) group.severity = f.severity
    if (confirmed) {
      if (group.verdict !== 'needs-recheck' && group.verdict !== f.verdict) group.disputed = true
      group.verdict = f.verdict
    }
    group.observations.push({ ...f, corroborated })
    groups.set(key, group)
  }
  for (const group of groups.values()) if (group.disputed) group.verdict = 'needs-recheck'
  const packages = plan.packages.map(p => ({ ...p, directionCounts: { out: p.sampleIds.filter(id => { const s = samples.get(id); return s.kind === 'main' ? s.heading === 1 : s.back === false }).length, return: p.sampleIds.filter(id => { const s = samples.get(id); return s.kind === 'main' ? s.heading === -1 : s.back === true }).length }, planned: p.sampleIds.length * 2, captured: p.sampleIds.reduce((n, id) => n + SIDES.filter(side => states.get(frameKey(id, side))?.captured).length, 0), decided: p.sampleIds.reduce((n, id) => n + SIDES.filter(side => states.get(frameKey(id, side))?.decided).length, 0) }))
  const reviewConflicts = []
  for (let i = 0; i < findings.length; i++) for (const other of findings.slice(i + 1)) {
    const f = findings[i], a = f.box, b = other.box
    if (f.sampleId === other.sampleId && f.side === other.side && f.reviewer !== other.reviewer && (f.severity !== other.severity || f.category !== other.category || f.verdict !== other.verdict) && Math.min(a[0] + a[2], b[0] + b[2]) > Math.max(a[0], b[0]) && Math.min(a[1] + a[3], b[1] + b[3]) > Math.max(a[1], b[1])) reviewConflicts.push({ sampleId: f.sampleId, side: f.side, findings: [f.id, other.id], reviewers: [f.reviewer, other.reviewer], reason: 'Overlapping boxes with different classification, severity or verdict; reconcile before deciding.' })
  }
  const unresolved = [...groups.values()].filter(g => g.verdict === 'needs-recheck').length
  return { schemaVersion: 1, revision: plan.revision, compatibility: captures.compatibility ?? null, metrics, packages, gaps, declaredCoverageGaps: gaps.filter(g => declared.has(frameKey(g.sampleId, g.side))), reviewConflicts, anomalies: [...evidence.values()].filter(c => c.anomalies?.length).map(c => ({ sampleId: c.sampleId, side: c.side, plannedS: c.plannedS, actualS: c.actualS, plannedHeading: c.plannedHeading, heading: c.heading, hud: c.hud, anomalies: c.anomalies, corrections: c.corrections })), findings: [...groups.values()], badReviews, rejected: captures.rejected, branchCoverageGaps: plan.branchCoverageGaps, missingOpenLegs: plan.missingOpenLegs, specialCoverage: plan.specialCoverage, complete: metrics.decided === metrics.planned && metrics.planned > 0 && !packages.some(p => p.planned === 0) && !badReviews.length && !unresolved && !reviewConflicts.length && !plan.branchCoverageGaps.length && !plan.missingOpenLegs.length && !plan.specialCoverage }
}

const cell = value => String(value ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ')
export function markdown(report, imagePrefix = '') {
  const lines = ['# Desktop WINDOW review', '', `Revision: ${report.revision}`, '', `Review coverage: ${report.complete ? 'COMPLETE' : 'INCOMPLETE'} (this is not landscape acceptance)`, '', `Declared inspected sides ${report.metrics.declaredReviewed}, cross-reviewer overlap ${report.metrics.reviewOverlap}; these include limited thumbnail reviews and are not approvals. Plan ID sides ${report.metrics.plannedIds}; unique planned point sides ${report.metrics.planned}; independent images ${report.metrics.independentImages}; independent poses ${report.metrics.independentViews}. Unique image sides: planned ${report.metrics.planned}, captured ${report.metrics.captured}, inspected ${report.metrics.reviewed}, pending decision ${report.metrics.needsRecheck}, decided ${report.metrics.decided}. Package totals overlap; never add them.`, '', '| Priority/package | Location | Planned sides | Captured | Decided | Planned out/return |', '| --- | --- | ---: | ---: | ---: | --- |']
  for (const p of report.packages) lines.push(`| ${p.priority}: ${cell(p.id)} | ${cell(p.station ?? `${p.fromM ?? '?'}–${p.toM ?? '?'} m, ±${p.lateralHalfKm ?? '?'} km`)} | ${p.planned} | ${p.captured} | ${p.decided} | ${p.directionCounts.out}/${p.directionCounts.return} |`)
  if (report.compatibility) lines.push('', `Fingerprint bridge: ${report.compatibility.indexProofDigest} / ${report.compatibility.byteProofDigest}; ${report.compatibility.scope}`, '')
  lines.push('', '## Coverage gaps / retakes', '', '| Sample/side | Anchor / path m / heading | Reasons |', '| --- | --- | --- |')
  for (const g of report.gaps) lines.push(`| ${cell(g.sampleId)}/${g.side} | ${cell(g.anchorStation)} ${g.anchorDistanceM} m / ${g.pathOffsetM} / ${g.heading} | ${g.reasons.join(', ')} |`)
  for (const p of report.packages.filter(p => !p.planned)) lines.push(`| ${cell(p.id)} | no samples | missing-package |`)
  for (const leg of report.missingOpenLegs) lines.push(`| ${cell(leg.from)} → ${cell(leg.to)} | no measured leg | missing-open-leg |`)
  for (const gap of report.branchCoverageGaps) lines.push(`| branch | unresolved path | ${cell(gap)} |`)
  if (report.specialCoverage) lines.push('', report.specialCoverage)
  lines.push('', '## Capture anomalies / corrections', '')
  for (const a of report.anomalies) lines.push(`- ${cell(a.sampleId)}/${a.side}: ${a.anomalies.join(', ')}; planned heading ${a.plannedHeading}, actual ${a.heading}; planned s ${a.plannedS}, actual s ${a.actualS}; recorded HUD ${cell(a.hud)}; corrections ${cell(JSON.stringify(a.corrections))}.`)
  lines.push('', '## Findings by cause', '')
  for (const group of report.findings) {
    lines.push(`### ${cell(group.key)} — ${group.severity} / ${group.verdict}`, '')
    for (const o of group.observations) lines.push(`- ${cell(o.reviewer)} (${o.role}): ${cell(o.sampleId)}/${o.side}; ${cell(o.location.anchorStation)} ${o.location.anchorDistanceM} m, path ${o.location.pathOffsetM} m, planned heading ${o.location.heading}, actual ${o.capture.heading}, traversal ${o.location.back ?? 'main'}; HUD: ${cell(o.capture.hud)}; image: [${cell(o.file)}](${encodeURI(`${imagePrefix ? `${imagePrefix}/` : ''}${o.file}`)}), SHA256 ${o.imageSha256}; box ${JSON.stringify(o.box)}; ${o.confidence}; impact: ${cell(o.impact)}; evidence: ${cell(o.evidence)}; suggestion: ${cell(o.recommendation)}; evidence issues: ${cell(o.capture.issues.join(', '))}; cross-checks: ${cell(JSON.stringify(o.crossChecks))}.`)
    lines.push('')
  }
  lines.push('## Cross-role conflicts', '', ...report.reviewConflicts.map(c => `- ${cell(c.sampleId)}/${c.side}: ${cell(c.findings.join(' / '))}; ${cell(c.reason)}`), '')
  lines.push('## Input/review errors', '', ...(report.importErrors ?? []).map(e => `- ${cell(e)}`), ...report.badReviews.map(e => `- ${cell(e)}`), ...report.rejected.map(e => `- ${cell(e.sampleId)}: ${cell(e.issues.join(', '))}`), '')
  return lines.join('\n')
}
